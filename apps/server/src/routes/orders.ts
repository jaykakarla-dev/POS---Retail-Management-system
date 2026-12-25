import { authenticatedUser, requireRole } from './auth.js';
import { Router } from 'express';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  calculateLineItem,
  computeBearingDeg,
  estimateDeliveryEta,
  round2,
} from '@aurelia/shared';
import type { PosCustomerDisplayState } from '@aurelia/shared';
import { withTransaction } from '../db/database.js';
import { mapCustomerRow, mapDeliveryRow, mapGpsPointRow, mapOrderItemRow, mapOrderRow, mapShiftRow } from '../db/mappers.js';
import type { RealtimeHub } from '../ws/hub.js';

const createOrderSchema = z.object({
  storeId: z.string().min(1),
  channel: z.enum(['POS', 'WEB', 'CUSTOMER_APP']).default('POS'),
  customerId: z.string().nullable().optional(),
  customerName: z.string().min(1).default('Walk-in Customer'),
  customerPhone: z.string().default(''),
  customerGstin: z.string().nullable().optional(),
  deliveryAddress: z.string().nullable().optional(),
  deliveryLat: z.number().nullable().optional(),
  deliveryLng: z.number().nullable().optional(),
  requiresDelivery: z.boolean().default(false),
  cashierName: z.string().default('Cashier Desk'),
  registerId: z.string().default('REG-01'),
  paymentMethod: z.enum(['CASH', 'CARD', 'UPI', 'SPLIT', 'COD']).default('CASH'),
  paymentsBreakdown: z
    .object({
      cash: z.number().optional(),
      card: z.number().optional(),
      upi: z.number().optional(),
      cardLast4: z.string().optional(),
      upiRef: z.string().optional(),
      cashTendered: z.number().optional(),
      changeDue: z.number().optional(),
    })
    .nullable()
    .optional(),
  cartDiscount: z.number().nonnegative().default(0),
  deliveryFee: z.number().nonnegative().default(0),
  notes: z.string().default(''),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        qty: z.number().positive(),
        discountAmt: z.number().nonnegative().default(0),
        serialNo: z.string().optional(),
        batchNo: z.string().optional(),
        expiryDate: z.string().optional(),
        dimensionSummary: z.string().optional(),
        customUnitPrice: z.number().nonnegative().optional(),
      })
    )
    .min(1),
});

export function createOrdersRouter(db: DatabaseSync, hub: RealtimeHub): Router {
  const router = Router();
  const staff = requireRole(db, 'POS_CASHIER', 'STORE_MANAGER');

  // The delivery phone is editable. Only a session-owned order, never a phone
  // number or an unverified email, can identify the web customer who bought it.
  db.exec(`
    CREATE TABLE IF NOT EXISTS order_accounts (
      order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_order_accounts_user ON order_accounts(user_id);
    INSERT OR IGNORE INTO order_accounts(order_id, user_id)
    SELECT o.id, u.id FROM orders o JOIN users u
      ON ((o.id IN ('ord-fm-long-001','ord-fm-live-002') AND u.id = 'usr-cust-1')
        OR (o.id = 'ord-fm-cod-004' AND u.id = 'usr-cust-2'))
    WHERE o.store_id = 'freshmart' AND u.role = 'CUSTOMER';
  `);

  function hydrateOrder(row: Record<string, unknown>) {
    const items = (
      db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(String(row.id)) as Array<
        Record<string, unknown>
      >
    ).map(mapOrderItemRow);
    return mapOrderRow(row, items);
  }

  router.get('/customer/history', requireRole(db, 'CUSTOMER'), (req, res) => {
    const storeId = req.query.storeId ?? null;
    if (storeId !== null && (typeof storeId !== 'string' || !storeId.trim())) {
      res.status(400).json({ error: 'Select a store' });
      return;
    }
    const rows = db.prepare(`
      SELECT o.* FROM orders o JOIN order_accounts a ON a.order_id = o.id
      WHERE a.user_id = ? AND (? IS NULL OR o.store_id = ?) ORDER BY o.created_at DESC LIMIT 100
    `).all(res.locals.user.id, storeId, storeId);
    const trips = db.prepare(`
      SELECT d.*, s.vertical AS store_vertical, o.grand_total AS order_grand_total,
             (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = d.order_id) AS order_items_count
      FROM deliveries d JOIN orders o ON d.order_id = o.id AND d.store_id = o.store_id
      JOIN stores s ON s.id = o.store_id JOIN order_accounts a ON a.order_id = o.id
      WHERE a.user_id = ? AND (? IS NULL OR o.store_id = ?) ORDER BY d.updated_at DESC LIMIT 60
    `).all(res.locals.user.id, storeId, storeId);
    const points = db.prepare('SELECT * FROM delivery_gps_points WHERE delivery_id = ? ORDER BY recorded_at ASC LIMIT 200');
    const deliveries = trips.map(row => ({
      ...mapDeliveryRow(row, points.all(String(row.id)).map(mapGpsPointRow)),
      pickupOtp: '', riderPayout: 0, collectedRef: null,
    }));
    res.json({ orders: rows.map(hydrateOrder), deliveries });
  });

  router.get('/customers', staff, (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId) : null;
    const rows = (
      storeId
        ? db.prepare('SELECT * FROM customers WHERE store_id = ? ORDER BY name ASC').all(storeId)
        : db.prepare('SELECT * FROM customers ORDER BY name ASC').all()
    ) as Array<Record<string, unknown>>;
    res.json({ customers: rows.map(mapCustomerRow) });
  });

  // Save Walk-in or Repeat Customer Record (Name required; Mobile Number, Email, Address optional)
  router.post('/customers', staff, (req, res) => {
    const schema = z.object({
      storeId: z.string().min(1),
      name: z.string().min(1).max(120),
      phone: z.string().max(30).optional().default(''),
      email: z.string().max(120).optional().default(''),
      address: z.string().max(250).optional().default(''),
      gstin: z.string().max(30).nullable().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Customer name is required' });
      return;
    }
    const d = parsed.data;
    const id = `cust-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO customers (id, store_id, name, phone, email, address, lat, lng, gstin, loyalty_points, credit_balance, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 12.9716, 77.5946, ?, 0, 0, ?)
    `).run(id, d.storeId, d.name.trim(), d.phone.trim(), d.email.trim(), d.address.trim(), d.gstin ?? null, now);
    const row = db.prepare('SELECT * FROM customers WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ customer: mapCustomerRow(row) });
  });

  router.get('/orders', staff, (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId) : null;
    const channel = req.query.channel ? String(req.query.channel) : null;
    let sql = 'SELECT * FROM orders WHERE 1=1';
    const params: string[] = [];
    if (storeId) {
      sql += ' AND store_id = ?';
      params.push(storeId);
    }
    if (channel) {
      sql += ' AND channel = ?';
      params.push(channel);
    }
    sql += ' ORDER BY created_at DESC LIMIT 100';
    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    res.json({ orders: rows.map(hydrateOrder) });
  });

  router.get('/orders/:id', (req, res) => {
    const row = db
      .prepare('SELECT * FROM orders WHERE id = ? OR order_number = ?')
      .get(req.params.id, req.params.id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    res.set('Cache-Control', 'no-store');
    const user = authenticatedUser(db, req);
    const owner = user?.role === 'CUSTOMER' && db.prepare(
      'SELECT 1 FROM order_accounts WHERE order_id = ? AND user_id = ?'
    ).get(String(row.id), user.id);
    if (owner || user?.role === 'POS_CASHIER' || user?.role === 'STORE_MANAGER') {
      res.json({ order: hydrateOrder(row) });
      return;
    }
    // A printed counter QR links to the receipt by ID without account data.
    if (row.channel !== 'POS' || row.id !== req.params.id) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    res.json({ order: {
      ...hydrateOrder(row), customerName: 'Customer', customerPhone: '', customerGstin: null,
      customerId: null, deliveryAddress: null, deliveryLat: null, deliveryLng: null,
      paymentsBreakdown: null, notes: '',
    } });
  });

  router.post('/orders', (req, res) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid order payload', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const session = authenticatedUser(db, req);
    if (!session) {
      res.status(401).json({ error: 'Please sign in before checkout' });
      return;
    }

    if (d.channel !== 'POS') {
      if (session.role !== 'CUSTOMER') {
        res.status(403).json({ error: 'Customer account required for online checkout' });
        return;
      }
      if (d.customerId || d.cartDiscount || d.items.some(item => item.customUnitPrice !== undefined || item.discountAmt)) {
        res.status(400).json({ error: 'Online checkout uses store prices and your signed-in account' });
        return;
      }
      d.deliveryFee = d.requiresDelivery ? 35 : 0;
    } else {
      if (session.role !== 'POS_CASHIER' && session.role !== 'STORE_MANAGER') {
        res.status(403).json({ error: 'POS staff login required before checkout' });
        return;
      }
      if (d.customerId && !db.prepare('SELECT 1 FROM customers WHERE id = ? AND store_id = ?').get(d.customerId, d.storeId)) {
        res.status(400).json({ error: 'Choose a customer from the active store' });
        return;
      }
    }

    const store = db.prepare('SELECT * FROM stores WHERE id = ?').get(d.storeId) as
      | Record<string, unknown>
      | undefined;
    if (!store) {
      res.status(404).json({ error: 'Store not found' });
      return;
    }

    try {
      const result = withTransaction(db, () => {
        const orderId = `ord-${crypto.randomBytes(5).toString('hex')}`;
        const prefix = d.channel === 'POS' ? 'INV' : 'ORD';
        const storeCode = d.storeId.slice(0, 3).toUpperCase();
        const orderNumber = `${prefix}-${storeCode}-${Date.now().toString().slice(-6)}`;
        const now = new Date().toISOString();

        let subtotal = 0;
        let itemDiscountTotal = 0;
        let taxTotal = 0;
        let totalMrpSavings = 0;

        const computedItems: Array<{
          id: string;
          productId: string;
          sku: string;
          barcode: string;
          name: string;
          hsnCode: string;
          unit: string;
          qty: number;
          mrp: number;
          unitPrice: number;
          discountAmt: number;
          taxRate: number;
          taxAmt: number;
          lineTotal: number;
          serialNo: string | null;
          batchNo: string | null;
          expiryDate: string | null;
          dimensionSummary: string | null;
        }> = [];

        for (const reqItem of d.items) {
          const prod = db
            .prepare('SELECT * FROM products WHERE id = ? AND store_id = ?')
            .get(reqItem.productId, d.storeId) as Record<string, unknown> | undefined;
          if (!prod) {
            throw new Error(`Product ${reqItem.productId} not found in store ${d.storeId}`);
          }
          const avail = Number(prod.stock_qty);
          if (avail < reqItem.qty) {
            throw new Error(
              `Insufficient stock for "${String(prod.name)}": requested ${reqItem.qty}, available ${avail}`
            );
          }

          const unitPrice = reqItem.customUnitPrice ?? Number(prod.price);
          const mrp = Math.max(Number(prod.mrp), unitPrice);
          const taxRate = Number(prod.tax_rate);
          const calc = calculateLineItem({
            mrp,
            unitPrice,
            qty: reqItem.qty,
            discountAmt: reqItem.discountAmt,
            taxRate,
            pricesIncludeTax: false,
          });

          subtotal = round2(subtotal + calc.taxableValue);
          itemDiscountTotal = round2(itemDiscountTotal + calc.discountAmt);
          taxTotal = round2(taxTotal + calc.taxAmt);
          totalMrpSavings = round2(totalMrpSavings + calc.mrpSavings);

          // Decrement inventory
          const newStock = round2(avail - reqItem.qty);
          db.prepare('UPDATE products SET stock_qty = ? WHERE id = ?').run(newStock, reqItem.productId);
          db.prepare(`
            INSERT INTO inventory_movements (id, store_id, product_id, product_name, sku, type, delta_qty, balance_after, reference_id, note, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            `inv-${crypto.randomBytes(4).toString('hex')}`,
            d.storeId,
            reqItem.productId,
            String(prod.name),
            String(prod.sku),
            d.channel === 'POS' ? 'POS_SALE' : 'ONLINE_ORDER',
            -reqItem.qty,
            newStock,
            orderNumber,
            `${d.channel} order checkout`,
            now
          );

          computedItems.push({
            id: `oi-${crypto.randomBytes(4).toString('hex')}`,
            productId: reqItem.productId,
            sku: String(prod.sku),
            barcode: String(prod.barcode),
            name: String(prod.name),
            hsnCode: String(prod.hsn_code ?? ''),
            unit: String(prod.unit),
            qty: reqItem.qty,
            mrp,
            unitPrice,
            discountAmt: calc.discountAmt,
            taxRate,
            taxAmt: calc.taxAmt,
            lineTotal: calc.lineTotal,
            serialNo: reqItem.serialNo ?? null,
            batchNo: reqItem.batchNo ?? (prod.batch_no ? String(prod.batch_no) : null),
            expiryDate: reqItem.expiryDate ?? (prod.expiry_date ? String(prod.expiry_date) : null),
            dimensionSummary: reqItem.dimensionSummary ?? null,
          });
        }

        const totalMrpPlusCartDisc = round2(totalMrpSavings + d.cartDiscount);
        const deliveryFee = d.requiresDelivery ? d.deliveryFee : 0;
        const grandTotal = Math.max(0, round2(subtotal + taxTotal - d.cartDiscount + deliveryFee));
        const loyaltyPointsEarned = Math.floor(grandTotal / 100);
        const initialStatus = d.requiresDelivery ? 'CONFIRMED' : 'COMPLETED';
        const paymentStatus = d.paymentMethod === 'COD' ? 'COD_PENDING' : 'PAID';

        db.prepare(`
          INSERT INTO orders (
            id, order_number, store_id, channel, customer_id, customer_name, customer_phone,
            customer_gstin, delivery_address, delivery_lat, delivery_lng, requires_delivery,
            cashier_name, register_id, status, payment_method, payment_status, payments_breakdown_json,
            subtotal, item_discount_total, cart_discount, tax_total, delivery_fee, grand_total,
            total_mrp_savings, loyalty_points_earned, notes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          orderId,
          orderNumber,
          d.storeId,
          d.channel,
          d.customerId ?? null,
          d.customerName,
          d.customerPhone,
          d.customerGstin ?? null,
          d.deliveryAddress ?? null,
          d.deliveryLat ?? null,
          d.deliveryLng ?? null,
          d.requiresDelivery ? 1 : 0,
          d.cashierName,
          d.registerId,
          initialStatus,
          d.paymentMethod,
          paymentStatus,
          d.paymentsBreakdown ? JSON.stringify(d.paymentsBreakdown) : null,
          subtotal,
          itemDiscountTotal,
          d.cartDiscount,
          taxTotal,
          deliveryFee,
          grandTotal,
          totalMrpPlusCartDisc,
          loyaltyPointsEarned,
          d.notes,
          now
        );

        if (session.role === 'CUSTOMER') {
          db.prepare('INSERT INTO order_accounts(order_id, user_id) VALUES (?, ?)').run(orderId, session.id);
        }

        const insOrderItem = db.prepare(`
          INSERT INTO order_items (
            id, order_id, product_id, sku, barcode, name, hsn_code, unit, qty, mrp, unit_price,
            discount_amt, tax_rate, tax_amt, line_total, serial_no, batch_no, expiry_date, dimension_summary
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const ci of computedItems) {
          insOrderItem.run(
            ci.id,
            orderId,
            ci.productId,
            ci.sku,
            ci.barcode,
            ci.name,
            ci.hsnCode,
            ci.unit,
            ci.qty,
            ci.mrp,
            ci.unitPrice,
            ci.discountAmt,
            ci.taxRate,
            ci.taxAmt,
            ci.lineTotal,
            ci.serialNo,
            ci.batchNo,
            ci.expiryDate,
            ci.dimensionSummary
          );
        }

        if (d.customerId && loyaltyPointsEarned > 0) {
          db.prepare('UPDATE customers SET loyalty_points = loyalty_points + ? WHERE id = ?').run(
            loyaltyPointsEarned,
            d.customerId
          );
        }

        // Update open POS shift if POS order
        if (d.channel === 'POS') {
          const openShift = db
            .prepare(`SELECT * FROM pos_shifts WHERE store_id = ? AND status = 'OPEN' ORDER BY opened_at DESC LIMIT 1`)
            .get(d.storeId) as Record<string, unknown> | undefined;
          if (openShift) {
            const cashAdded =
              d.paymentMethod === 'CASH'
                ? grandTotal
                : d.paymentMethod === 'SPLIT'
                  ? Number(d.paymentsBreakdown?.cash ?? 0)
                  : 0;
            db.prepare(`
              UPDATE pos_shifts SET
                total_sales = total_sales + ?,
                expected_cash = expected_cash + ?,
                order_count = order_count + 1
              WHERE id = ?
            `).run(grandTotal, cashAdded, String(openShift.id));
          }
        }

        // Auto-create delivery assignment if delivery required!
        let createdDeliveryId: string | null = null;
        if (d.requiresDelivery) {
          const driver = db
            .prepare('SELECT * FROM drivers ORDER BY is_online DESC, last_seen_at DESC LIMIT 1')
            .get() as Record<string, unknown> | undefined;
          if (driver) {
            const originLat = Number(store.lat);
            const originLng = Number(store.lng);
            const destLat = d.deliveryLat ?? round2(originLat - 0.015);
            const destLng = d.deliveryLng ?? round2(originLng + 0.018);
            const eta = estimateDeliveryEta(originLat, originLng, destLat, destLng, 26);
            const brg = computeBearingDeg(originLat, originLng, destLat, destLng);
            const otp = String(crypto.randomInt(1000, 10000));
            const pickupOtp = String(crypto.randomInt(1000, 10000));
            const riderPayout = Math.max(45, Math.round(eta.distanceKm * 15 + 25));
            const amountToCollect = paymentStatus === 'COD_PENDING' ? grandTotal : 0;
            createdDeliveryId = `del-${crypto.randomBytes(4).toString('hex')}`;

            db.prepare(`
              INSERT INTO deliveries (
                id, order_id, order_number, store_id, store_name, driver_id, driver_name, driver_phone, vehicle_no,
                customer_name, customer_phone, delivery_address, status, origin_lat, origin_lng, dest_lat, dest_lng,
                current_lat, current_lng, accuracy_meters, speed_kmh, heading_deg, distance_remaining_km, eta_minutes,
                pickup_otp, otp_code, rider_payout, payment_status, amount_to_collect, assigned_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ASSIGNED', ?, ?, ?, ?, ?, ?, 4.5, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              createdDeliveryId,
              orderId,
              orderNumber,
              d.storeId,
              String(store.name),
              String(driver.id),
              String(driver.name),
              String(driver.phone),
              String(driver.vehicle_no),
              d.customerName,
              d.customerPhone || '+91 98000 00000',
              d.deliveryAddress || 'Customer Drop-off Address',
              originLat,
              originLng,
              destLat,
              destLng,
              originLat,
              originLng,
              brg,
              eta.distanceKm,
              eta.etaMinutes,
              pickupOtp,
              otp,
              riderPayout,
              paymentStatus,
              amountToCollect,
              now,
              now
            );
          }
        }

        const orderRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
        return { order: hydrateOrder(orderRow), deliveryId: createdDeliveryId };
      });

      hub.broadcast(`store:${d.storeId}`, 'order:created', { id: result.order.id, storeId: d.storeId });
      if (d.channel === 'POS') {
        const displayState: PosCustomerDisplayState = {
          storeId: d.storeId,
          registerId: d.registerId,
          cashierName: d.cashierName,
          customerName: d.customerName,
          loyaltyPoints: result.order.loyaltyPointsEarned,
          status: 'COMPLETED',
          items: result.order.items.map((i) => ({
            productId: i.productId,
            sku: i.sku,
            name: i.name,
            unit: i.unit,
            qty: i.qty,
            mrp: i.mrp,
            unitPrice: i.unitPrice,
            discountAmt: i.discountAmt,
            taxRate: i.taxRate,
            lineTotal: i.lineTotal,
            dimensionSummary: i.dimensionSummary ?? undefined,
            serialNo: i.serialNo ?? undefined,
          })),
          subtotal: result.order.subtotal,
          itemDiscountTotal: result.order.itemDiscountTotal,
          cartDiscount: result.order.cartDiscount,
          taxTotal: result.order.taxTotal,
          grandTotal: result.order.grandTotal,
          totalMrpSavings: result.order.totalMrpSavings,
          paymentMethod: result.order.paymentMethod,
          lastCompletedOrder: result.order,
          updatedAt: new Date().toISOString(),
        };
        hub.updateCustomerDisplay(displayState);
      }

      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Order creation failed' });
    }
  });

  // Live Customer Display sync endpoint (HTTP fallback + WebSocket broadcast)
  router.get('/customer-display/:storeId', (req, res) => {
    res.json({ display: hub.getCustomerDisplay(req.params.storeId) });
  });

  router.post('/customer-display/:storeId', staff, (req, res) => {
    const payload = req.body as PosCustomerDisplayState;
    hub.updateCustomerDisplay({ ...payload, storeId: req.params.storeId, updatedAt: new Date().toISOString() });
    res.json({ synced: true });
  });

  // POS Shifts (Cash Drawer Opening / Z-Report Closing)
  router.get('/shifts', staff, (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId) : null;
    const rows = (
      storeId
        ? db.prepare('SELECT * FROM pos_shifts WHERE store_id = ? ORDER BY opened_at DESC LIMIT 20').all(storeId)
        : db.prepare('SELECT * FROM pos_shifts ORDER BY opened_at DESC LIMIT 20').all()
    ) as Array<Record<string, unknown>>;
    res.json({ shifts: rows.map(mapShiftRow) });
  });

  router.post('/shifts/open', staff, (req, res) => {
    const schema = z.object({
      storeId: z.string().min(1),
      registerId: z.string().default('REG-01'),
      cashierName: z.string().min(1),
      openingCash: z.number().nonnegative(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid shift open payload' });
      return;
    }
    const d = parsed.data;
    const id = `shift-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO pos_shifts (id, store_id, register_id, cashier_name, opened_at, opening_cash, expected_cash, total_sales, order_count, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 'OPEN')
    `).run(id, d.storeId, d.registerId, d.cashierName, now, d.openingCash, d.openingCash);
    const row = db.prepare('SELECT * FROM pos_shifts WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ shift: mapShiftRow(row) });
  });

  router.post('/shifts/:id/close', staff, (req, res) => {
    const schema = z.object({ actualCash: z.number().nonnegative() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid actual cash amount' });
      return;
    }
    const now = new Date().toISOString();
    const info = db
      .prepare(`UPDATE pos_shifts SET status = 'CLOSED', closed_at = ?, actual_cash = ? WHERE id = ? AND status = 'OPEN'`)
      .run(now, parsed.data.actualCash, req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Open shift not found' });
      return;
    }
    const row = db.prepare('SELECT * FROM pos_shifts WHERE id = ?').get(req.params.id) as Record<string, unknown>;
    res.json({ shift: mapShiftRow(row) });
  });

  return router;
}
