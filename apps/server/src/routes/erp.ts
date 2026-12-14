import { Router } from 'express';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { round2 } from '@aurelia/shared';
import { withTransaction } from '../db/database.js';
import {
  mapInventoryMovementRow,
  mapPurchaseOrderItemRow,
  mapPurchaseOrderRow,
  mapVendorRow,
} from '../db/mappers.js';
import type { RealtimeHub } from '../ws/hub.js';

export function createErpRouter(db: DatabaseSync, hub: RealtimeHub): Router {
  const router = Router();

  // --- Categories (Flexible Dynamic Product Categories) ---
  router.get('/categories', (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId) : null;
    const rows = (
      storeId
        ? db
            .prepare(`
              SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.store_id = c.store_id AND p.category = c.name AND p.is_active = 1) as product_count
              FROM categories c WHERE c.store_id = ? ORDER BY c.sort_order ASC, c.name ASC
            `)
            .all(storeId)
        : db
            .prepare(`
              SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.store_id = c.store_id AND p.category = c.name AND p.is_active = 1) as product_count
              FROM categories c ORDER BY c.sort_order ASC, c.name ASC
            `)
            .all()
    ) as Array<Record<string, unknown>>;

    res.json({
      categories: rows.map((r) => ({
        id: String(r.id),
        storeId: String(r.store_id),
        name: String(r.name),
        description: String(r.description ?? ''),
        color: String(r.color ?? '#047857'),
        productCount: Number(r.product_count ?? 0),
        createdAt: String(r.created_at),
      })),
    });
  });

  router.post('/categories', (req, res) => {
    const schema = z.object({
      storeId: z.string().min(1),
      name: z.string().min(2).max(80),
      description: z.string().max(240).default(''),
      color: z.string().default('#047857'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid category payload' });
      return;
    }
    const d = parsed.data;
    const id = `cat-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    try {
      db.prepare(`
        INSERT INTO categories (id, store_id, name, description, color, sort_order, created_at)
        VALUES (?, ?, ?, ?, ?, 99, ?)
      `).run(id, d.storeId, d.name.trim(), d.description, d.color, now);
    } catch {
      res.status(409).json({ error: `Category "${d.name.trim()}" already exists in this store` });
      return;
    }
    res.status(201).json({
      category: {
        id,
        storeId: d.storeId,
        name: d.name.trim(),
        description: d.description,
        color: d.color,
        productCount: 0,
        createdAt: now,
      },
    });
  });

  router.patch('/categories/:id', (req, res) => {
    const schema = z.object({
      name: z.string().min(2).max(80),
      description: z.string().max(240).optional(),
      color: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid category update' });
      return;
    }
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }

    const oldName = String(existing.name);
    const newName = parsed.data.name.trim();
    withTransaction(db, () => {
      db.prepare(
        'UPDATE categories SET name = ?, description = COALESCE(?, description), color = COALESCE(?, color) WHERE id = ?'
      ).run(newName, parsed.data.description ?? null, parsed.data.color ?? null, req.params.id);
      if (oldName !== newName) {
        db.prepare('UPDATE products SET category = ? WHERE store_id = ? AND category = ?').run(
          newName,
          String(existing.store_id),
          oldName
        );
      }
    });
    res.json({ updated: true, name: newName });
  });

  router.delete('/categories/:id', (req, res) => {
    const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    withTransaction(db, () => {
      db.prepare(`UPDATE products SET category = 'General' WHERE store_id = ? AND category = ?`).run(
        String(existing.store_id),
        String(existing.name)
      );
      db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
    });
    res.json({ deleted: true });
  });

  // --- Vendors ---
  router.get('/vendors', (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId) : null;
    const rows = (
      storeId
        ? db.prepare('SELECT * FROM vendors WHERE store_id = ? ORDER BY name ASC').all(storeId)
        : db.prepare('SELECT * FROM vendors ORDER BY name ASC').all()
    ) as Array<Record<string, unknown>>;
    res.json({ vendors: rows.map(mapVendorRow) });
  });

  router.post('/vendors', (req, res) => {
    const schema = z.object({
      storeId: z.string().min(1),
      name: z.string().min(2),
      contactPerson: z.string().min(2),
      phone: z.string().min(5),
      email: z.string().optional().default(''),
      address: z.string().optional().default(''),
      gstin: z.string().optional().default(''),
      paymentTermsDays: z.number().int().positive().default(30),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid vendor payload', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    const id = `vnd-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO vendors (id, store_id, name, contact_person, phone, email, address, gstin, payment_terms_days, rating, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 4.8, ?)
    `).run(id, d.storeId, d.name, d.contactPerson, d.phone, d.email, d.address, d.gstin, d.paymentTermsDays, now);

    const row = db.prepare('SELECT * FROM vendors WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ vendor: mapVendorRow(row) });
  });

  // --- Purchase Orders ---
  function hydratePo(row: Record<string, unknown>) {
    const items = (
      db.prepare('SELECT * FROM purchase_order_items WHERE po_id = ?').all(String(row.id)) as Array<
        Record<string, unknown>
      >
    ).map(mapPurchaseOrderItemRow);
    return mapPurchaseOrderRow(row, items);
  }

  router.get('/purchase-orders', (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId) : null;
    const rows = (
      storeId
        ? db
            .prepare('SELECT * FROM purchase_orders WHERE store_id = ? ORDER BY order_date DESC')
            .all(storeId)
        : db.prepare('SELECT * FROM purchase_orders ORDER BY order_date DESC').all()
    ) as Array<Record<string, unknown>>;
    res.json({ purchaseOrders: rows.map(hydratePo) });
  });

  router.post('/purchase-orders', (req, res) => {
    const schema = z.object({
      storeId: z.string().min(1),
      vendorId: z.string().min(1),
      expectedDate: z.string().optional(),
      notes: z.string().optional().default(''),
      status: z.enum(['DRAFT', 'SENT']).default('SENT'),
      items: z
        .array(
          z.object({
            productId: z.string().min(1),
            orderedQty: z.number().positive(),
            unitCost: z.number().nonnegative(),
          })
        )
        .min(1),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid PO payload', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const vendor = db.prepare('SELECT * FROM vendors WHERE id = ?').get(d.vendorId) as
      | Record<string, unknown>
      | undefined;
    if (!vendor) {
      res.status(404).json({ error: 'Vendor not found' });
      return;
    }

    const po = withTransaction(db, () => {
      const id = `po-${crypto.randomBytes(4).toString('hex')}`;
      const poNumber = `PO-${d.storeId.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-6)}`;
      const now = new Date().toISOString();
      const expected = d.expectedDate ?? new Date(Date.now() + 3 * 86400_000).toISOString();

      let subtotal = 0;
      let taxTotal = 0;
      const preparedItems: Array<{
        id: string;
        productId: string;
        sku: string;
        name: string;
        unit: string;
        orderedQty: number;
        unitCost: number;
        taxRate: number;
        lineTotal: number;
      }> = [];

      for (const item of d.items) {
        const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(item.productId) as
          | Record<string, unknown>
          | undefined;
        if (!prod) {
          throw new Error(`Product ${item.productId} not found`);
        }
        const sub = round2(item.orderedQty * item.unitCost);
        const taxRate = Number(prod.tax_rate);
        const taxAmt = round2((sub * taxRate) / 100);
        subtotal = round2(subtotal + sub);
        taxTotal = round2(taxTotal + taxAmt);
        preparedItems.push({
          id: `poi-${crypto.randomBytes(4).toString('hex')}`,
          productId: String(prod.id),
          sku: String(prod.sku),
          name: String(prod.name),
          unit: String(prod.unit),
          orderedQty: item.orderedQty,
          unitCost: item.unitCost,
          taxRate,
          lineTotal: round2(sub + taxAmt),
        });
      }

      const grandTotal = round2(subtotal + taxTotal);
      db.prepare(`
        INSERT INTO purchase_orders (id, po_number, store_id, vendor_id, vendor_name, status, order_date, expected_date, received_date, subtotal, tax_total, grand_total, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)
      `).run(
        id,
        poNumber,
        d.storeId,
        d.vendorId,
        String(vendor.name),
        d.status,
        now,
        expected,
        subtotal,
        taxTotal,
        grandTotal,
        d.notes
      );

      const insItem = db.prepare(`
        INSERT INTO purchase_order_items (id, po_id, product_id, sku, product_name, unit, ordered_qty, received_qty, unit_cost, tax_rate, line_total)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
      `);
      for (const pi of preparedItems) {
        insItem.run(pi.id, id, pi.productId, pi.sku, pi.name, pi.unit, pi.orderedQty, pi.unitCost, pi.taxRate, pi.lineTotal);
      }

      const row = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id) as Record<string, unknown>;
      return hydratePo(row);
    });

    hub.broadcast(`store:${d.storeId}`, 'po:created', po);
    res.status(201).json({ purchaseOrder: po });
  });

  // Goods Receipt Note (GRN): receive partial or full PO quantities into inventory atomically
  router.post('/purchase-orders/:id/receive', (req, res) => {
    const schema = z.object({
      items: z
        .array(
          z.object({
            poItemId: z.string().min(1),
            receiveQty: z.number().nonnegative(),
          })
        )
        .optional(),
    });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid receive payload' });
      return;
    }

    const poRow = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!poRow) {
      res.status(404).json({ error: 'Purchase Order not found' });
      return;
    }
    if (poRow.status === 'RECEIVED' || poRow.status === 'CANCELLED') {
      res.status(400).json({ error: `Purchase Order is already ${poRow.status}` });
      return;
    }

    const updatedPo = withTransaction(db, () => {
      const poItems = db
        .prepare('SELECT * FROM purchase_order_items WHERE po_id = ?')
        .all(req.params.id) as Array<Record<string, unknown>>;
      const now = new Date().toISOString();
      const customMap = new Map(
        (parsed.data.items ?? []).map((i) => [i.poItemId, i.receiveQty])
      );

      let allReceived = true;
      for (const poi of poItems) {
        const poiId = String(poi.id);
        const ordered = Number(poi.ordered_qty);
        const alreadyReceived = Number(poi.received_qty);
        const remaining = Math.max(0, round2(ordered - alreadyReceived));
        const delta = customMap.has(poiId)
          ? Math.min(remaining, customMap.get(poiId)!)
          : remaining;

        if (delta > 0) {
          const newRec = round2(alreadyReceived + delta);
          db.prepare('UPDATE purchase_order_items SET received_qty = ? WHERE id = ?').run(newRec, poiId);

          const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(String(poi.product_id)) as Record<string, unknown>;
          const newStock = round2(Number(prod.stock_qty) + delta);
          db.prepare('UPDATE products SET stock_qty = ?, cost_price = ? WHERE id = ?').run(
            newStock,
            Number(poi.unit_cost),
            String(poi.product_id)
          );

          db.prepare(`
            INSERT INTO inventory_movements (id, store_id, product_id, product_name, sku, type, delta_qty, balance_after, reference_id, note, created_at)
            VALUES (?, ?, ?, ?, ?, 'PO_RECEIPT', ?, ?, ?, ?, ?)
          `).run(
            `inv-${crypto.randomBytes(4).toString('hex')}`,
            String(poRow.store_id),
            String(poi.product_id),
            String(poi.product_name),
            String(poi.sku),
            delta,
            newStock,
            String(poRow.po_number),
            `GRN received from ${String(poRow.vendor_name)}`,
            now
          );
        }

        const finalRec = round2(alreadyReceived + delta);
        if (finalRec < ordered) {
          allReceived = false;
        }
      }

      const nextStatus = allReceived ? 'RECEIVED' : 'PARTIAL';
      db.prepare('UPDATE purchase_orders SET status = ?, received_date = ? WHERE id = ?').run(
        nextStatus,
        allReceived ? now : null,
        req.params.id
      );

      const refreshed = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(req.params.id) as Record<string, unknown>;
      return hydratePo(refreshed);
    });

    hub.broadcast(`store:${updatedPo.storeId}`, 'po:received', updatedPo);
    res.json({ purchaseOrder: updatedPo });
  });

  // --- Inventory Movements & Adjustments ---
  router.get('/inventory/movements', (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId) : null;
    const rows = (
      storeId
        ? db
            .prepare('SELECT * FROM inventory_movements WHERE store_id = ? ORDER BY created_at DESC LIMIT 100')
            .all(storeId)
        : db.prepare('SELECT * FROM inventory_movements ORDER BY created_at DESC LIMIT 100').all()
    ) as Array<Record<string, unknown>>;
    res.json({ movements: rows.map(mapInventoryMovementRow) });
  });

  router.post('/inventory/adjust', (req, res) => {
    const schema = z.object({
      storeId: z.string().min(1),
      productId: z.string().min(1),
      action: z.enum(['STOCK_IN', 'STOCK_OUT', 'AUDIT_SET']).optional(),
      deltaQty: z.number().optional(),
      targetQty: z.number().nonnegative().optional(),
      referenceId: z.string().max(60).optional(),
      note: z.string().min(2).max(200),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid stock adjustment payload', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    try {
      const result = withTransaction(db, () => {
        const prod = db.prepare('SELECT * FROM products WHERE id = ? AND store_id = ?').get(d.productId, d.storeId) as
          | Record<string, unknown>
          | undefined;
        if (!prod) return null;

        const currentStock = Number(prod.stock_qty);
        let actualDelta = 0;
        let newStock = currentStock;

        if (d.action === 'AUDIT_SET' && d.targetQty !== undefined) {
          newStock = round2(Math.max(0, d.targetQty));
          actualDelta = round2(newStock - currentStock);
        } else if (d.action === 'STOCK_OUT') {
          const outQty = Math.abs(d.deltaQty ?? 0);
          if (outQty <= 0) throw new Error('Exit quantity must be greater than 0');
          if (outQty > currentStock) {
            throw new Error(`Cannot exit ${outQty} ${String(prod.unit)}; only ${currentStock} available`);
          }
          actualDelta = -round2(outQty);
          newStock = round2(currentStock + actualDelta);
        } else {
          const delta = d.deltaQty ?? 0;
          if (delta === 0) throw new Error('Adjustment quantity cannot be zero');
          if (currentStock + delta < 0) {
            throw new Error(`Insufficient stock (${currentStock} available)`);
          }
          actualDelta = round2(delta);
          newStock = round2(currentStock + actualDelta);
        }

        db.prepare('UPDATE products SET stock_qty = ? WHERE id = ?').run(newStock, d.productId);

        const movId = `inv-${crypto.randomBytes(4).toString('hex')}`;
        const now = new Date().toISOString();
        const ref =
          d.referenceId ||
          (d.action === 'STOCK_IN'
            ? 'STOCK-ENTRY'
            : d.action === 'STOCK_OUT'
              ? 'STOCK-EXIT'
              : d.action === 'AUDIT_SET'
                ? 'AUDIT-COUNT'
                : 'MANUAL-ADJ');

        db.prepare(`
          INSERT INTO inventory_movements (id, store_id, product_id, product_name, sku, type, delta_qty, balance_after, reference_id, note, created_at)
          VALUES (?, ?, ?, ?, ?, 'ADJUSTMENT', ?, ?, ?, ?, ?)
        `).run(movId, d.storeId, d.productId, String(prod.name), String(prod.sku), actualDelta, newStock, ref, d.note, now);

        const movRow = db.prepare('SELECT * FROM inventory_movements WHERE id = ?').get(movId) as Record<string, unknown>;
        return { newStock, movement: mapInventoryMovementRow(movRow) };
      });

      if (!result) {
        res.status(404).json({ error: 'Product not found in store' });
        return;
      }
      hub.broadcast(`store:${d.storeId}`, 'inventory:updated', result);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Stock adjustment failed' });
    }
  });

  router.get('/inventory/report', (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId) : null;
    const prodRows = (
      storeId
        ? db.prepare('SELECT * FROM products WHERE store_id = ? AND is_active = 1 ORDER BY category ASC, name ASC').all(storeId)
        : db.prepare('SELECT * FROM products WHERE is_active = 1 ORDER BY category ASC, name ASC').all()
    ) as Array<Record<string, unknown>>;

    const movAggRows = (
      storeId
        ? db
            .prepare(`
              SELECT product_id,
                COALESCE(SUM(CASE WHEN delta_qty > 0 THEN delta_qty ELSE 0 END), 0) as total_in,
                COALESCE(SUM(CASE WHEN delta_qty < 0 THEN ABS(delta_qty) ELSE 0 END), 0) as total_out
              FROM inventory_movements WHERE store_id = ? GROUP BY product_id
            `)
            .all(storeId)
        : db
            .prepare(`
              SELECT product_id,
                COALESCE(SUM(CASE WHEN delta_qty > 0 THEN delta_qty ELSE 0 END), 0) as total_in,
                COALESCE(SUM(CASE WHEN delta_qty < 0 THEN ABS(delta_qty) ELSE 0 END), 0) as total_out
              FROM inventory_movements GROUP BY product_id
            `)
            .all()
    ) as Array<{ product_id: string; total_in: number; total_out: number }>;

    const movMap = new Map(movAggRows.map((m) => [m.product_id, m]));

    let totalUnits = 0;
    let totalCostValue = 0;
    let totalRetailValue = 0;
    let totalUnitsIn = 0;
    let totalUnitsOut = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;

    const rows = prodRows.map((p) => {
      const id = String(p.id);
      const stockQty = Number(p.stock_qty);
      const reorderLevel = Number(p.reorder_level);
      const costPrice = Number(p.cost_price);
      const sellingPrice = Number(p.price);
      const costValue = round2(stockQty * costPrice);
      const retailValue = round2(stockQty * sellingPrice);
      const potentialProfit = round2(retailValue - costValue);
      const agg = movMap.get(id) ?? { total_in: 0, total_out: 0 };
      const status: 'HEALTHY' | 'LOW' | 'OUT' =
        stockQty <= 0 ? 'OUT' : stockQty <= reorderLevel ? 'LOW' : 'HEALTHY';

      totalUnits = round2(totalUnits + stockQty);
      totalCostValue = round2(totalCostValue + costValue);
      totalRetailValue = round2(totalRetailValue + retailValue);
      totalUnitsIn = round2(totalUnitsIn + agg.total_in);
      totalUnitsOut = round2(totalUnitsOut + agg.total_out);
      if (status === 'OUT') outOfStockCount++;
      else if (status === 'LOW') lowStockCount++;

      return {
        productId: id,
        sku: String(p.sku),
        barcode: String(p.barcode),
        name: String(p.name),
        category: String(p.category),
        unit: String(p.unit),
        stockQty,
        reorderLevel,
        costPrice,
        sellingPrice,
        costValue,
        retailValue,
        potentialProfit,
        totalIn: round2(agg.total_in),
        totalOut: round2(agg.total_out),
        status,
      };
    });

    res.json({
      summary: {
        totalSkus: rows.length,
        totalUnits,
        totalCostValue,
        totalRetailValue,
        totalPotentialProfit: round2(totalRetailValue - totalCostValue),
        totalUnitsIn,
        totalUnitsOut,
        lowStockCount,
        outOfStockCount,
      },
      rows,
    });
  });

  // --- Analytics ---
  router.get('/analytics', (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId) : null;
    const whereStore = storeId ? 'WHERE store_id = ?' : '';
    const args = storeId ? [storeId] : [];

    const orderSummary = db
      .prepare(
        `SELECT COUNT(*) as orderCount, COALESCE(SUM(grand_total), 0) as totalRevenue, COALESCE(SUM(total_mrp_savings), 0) as totalSavings
         FROM orders ${whereStore} ${storeId ? 'AND' : 'WHERE'} status != 'CANCELLED'`
      )
      .get(...args) as { orderCount: number; totalRevenue: number; totalSavings: number };

    const lowStock = db
      .prepare(
        `SELECT COUNT(*) as lowStockCount FROM products ${whereStore} ${storeId ? 'AND' : 'WHERE'} is_active = 1 AND stock_qty <= reorder_level`
      )
      .get(...args) as { lowStockCount: number };

    const totalProducts = db
      .prepare(
        `SELECT COUNT(*) as productCount, COALESCE(SUM(stock_qty * cost_price), 0) as inventoryValue FROM products ${whereStore} ${storeId ? 'AND' : 'WHERE'} is_active = 1`
      )
      .get(...args) as { productCount: number; inventoryValue: number };

    const openPos = db
      .prepare(
        `SELECT COUNT(*) as openPoCount, COALESCE(SUM(grand_total), 0) as openPoValue FROM purchase_orders ${whereStore} ${storeId ? 'AND' : 'WHERE'} status IN ('DRAFT', 'SENT', 'PARTIAL')`
      )
      .get(...args) as { openPoCount: number; openPoValue: number };

    const activeDeliveries = db
      .prepare(
        `SELECT COUNT(*) as activeDeliveryCount FROM deliveries ${whereStore} ${storeId ? 'AND' : 'WHERE'} status IN ('ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'ARRIVING')`
      )
      .get(...args) as { activeDeliveryCount: number };

    const byChannel = db
      .prepare(
        `SELECT channel, COUNT(*) as count, COALESCE(SUM(grand_total), 0) as revenue FROM orders ${whereStore} ${storeId ? 'AND' : 'WHERE'} status != 'CANCELLED' GROUP BY channel`
      )
      .all(...args) as Array<{ channel: string; count: number; revenue: number }>;

    const byPayment = db
      .prepare(
        `SELECT payment_method as method, COUNT(*) as count, COALESCE(SUM(grand_total), 0) as revenue FROM orders ${whereStore} ${storeId ? 'AND' : 'WHERE'} status != 'CANCELLED' GROUP BY payment_method`
      )
      .all(...args) as Array<{ method: string; count: number; revenue: number }>;

    res.json({
      kpis: {
        orderCount: orderSummary.orderCount,
        totalRevenue: round2(orderSummary.totalRevenue),
        totalSavings: round2(orderSummary.totalSavings),
        avgOrderValue:
          orderSummary.orderCount > 0 ? round2(orderSummary.totalRevenue / orderSummary.orderCount) : 0,
        lowStockCount: lowStock.lowStockCount,
        productCount: totalProducts.productCount,
        inventoryValue: round2(totalProducts.inventoryValue),
        openPoCount: openPos.openPoCount,
        openPoValue: round2(openPos.openPoValue),
        activeDeliveryCount: activeDeliveries.activeDeliveryCount,
      },
      byChannel,
      byPayment,
    });
  });

  return router;
}
