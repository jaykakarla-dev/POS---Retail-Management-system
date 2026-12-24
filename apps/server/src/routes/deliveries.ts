import { requireRole } from './auth.js';
import { Router, type RequestHandler } from 'express';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { estimateDeliveryEta, smoothGpsFix } from '@aurelia/shared';
import { withTransaction } from '../db/database.js';
import { mapDeliveryRow, mapDriverRow, mapGpsPointRow } from '../db/mappers.js';
import type { RealtimeHub } from '../ws/hub.js';

export function createDeliveriesRouter(db: DatabaseSync, hub: RealtimeHub): Router {
  const router = Router();

  router.get('/drivers', requireRole(db, 'DRIVER', 'POS_CASHIER', 'STORE_MANAGER'), (_req, res) => {
    const rows = db.prepare('SELECT * FROM drivers ORDER BY name ASC').all() as Array<Record<string, unknown>>;
    res.json({ drivers: rows.map(mapDriverRow) });
  });

  router.patch('/drivers/:id/status', requireRole(db, 'DRIVER'), (req, res) => {
    if (req.params.id !== res.locals.user.driverId) {
      res.status(403).json({ error: 'Select your own driver profile' });
      return;
    }
    const schema = z.object({ isOnline: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid driver status payload' });
      return;
    }
    db.prepare('UPDATE drivers SET is_online = ?, last_seen_at = ? WHERE id = ?').run(
      parsed.data.isOnline ? 1 : 0,
      new Date().toISOString(),
      req.params.id
    );
    const row = db.prepare('SELECT * FROM drivers WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Driver not found' });
      return;
    }
    res.json({ driver: mapDriverRow(row) });
  });

  router.get('/deliveries', requireRole(db, 'POS_CASHIER', 'STORE_MANAGER', 'DRIVER'), (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId) : null;
    const driverId = req.query.driverId ? String(req.query.driverId) : null;
    const orderId = req.query.orderId ? String(req.query.orderId) : null;

    if (res.locals.user.role === 'DRIVER' && (!driverId || driverId !== res.locals.user.driverId)) {
      res.status(403).json({ error: 'Select your own delivery queue' });
      return;
    }
    let sql = `
      SELECT d.*, s.vertical as store_vertical, o.grand_total as order_grand_total,
             (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = d.order_id) as order_items_count
      FROM deliveries d
      LEFT JOIN orders o ON o.id = d.order_id
      LEFT JOIN stores s ON s.id = d.store_id
      WHERE 1=1
    `;
    const params: string[] = [];
    if (storeId) {
      sql += ' AND d.store_id = ?';
      params.push(storeId);
    }
    if (driverId) {
      sql += ' AND d.driver_id = ?';
      params.push(driverId);
    }
    if (orderId) {
      sql += ' AND (d.order_id = ? OR d.order_number = ?)';
      params.push(orderId, orderId);
    }
    sql += ' ORDER BY d.updated_at DESC LIMIT 60';

    const rows = db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    const deliveries = rows.map((row) => {
      const pts = (
        db
          .prepare('SELECT * FROM delivery_gps_points WHERE delivery_id = ? ORDER BY recorded_at ASC LIMIT 200')
          .all(String(row.id)) as Array<Record<string, unknown>>
      ).map(mapGpsPointRow);
      return mapDeliveryRow(row, pts);
    });

    res.json({ deliveries });
  });

  router.get('/deliveries/:id', requireRole(db, 'CUSTOMER', 'POS_CASHIER', 'STORE_MANAGER'), (req, res) => {
    const row = db
      .prepare(`
        SELECT d.*, s.vertical as store_vertical, o.grand_total as order_grand_total,
               (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = d.order_id) as order_items_count
        FROM deliveries d
        LEFT JOIN orders o ON o.id = d.order_id
        LEFT JOIN stores s ON s.id = d.store_id
        WHERE d.id = ? OR d.order_id = ? OR d.order_number = ?
      `)
      .get(req.params.id, req.params.id, req.params.id) as Record<string, unknown> | undefined;
    if (!row || (res.locals.user.role === 'CUSTOMER' && !db.prepare(
      'SELECT 1 FROM order_accounts WHERE order_id = ? AND user_id = ?'
    ).get(String(row.order_id), res.locals.user.id))) {
      res.status(404).json({ error: 'Delivery not found' });
      return;
    }

    const pts = (
      db
        .prepare('SELECT * FROM delivery_gps_points WHERE delivery_id = ? ORDER BY recorded_at ASC LIMIT 300')
        .all(String(row.id)) as Array<Record<string, unknown>>
    ).map(mapGpsPointRow);

    const delivery = mapDeliveryRow(row, pts);
    if (res.locals.user.role === 'CUSTOMER') {
      delivery.pickupOtp = '';
      delivery.riderPayout = 0;
      delivery.collectedRef = null;
    }
    res.json({ delivery });
  });

  const staff = requireRole(db, 'POS_CASHIER', 'STORE_MANAGER');
  const rider = requireRole(db, 'DRIVER');
  const assigned: RequestHandler = (req, res, next) => {
    const assignment = db.prepare('SELECT id FROM deliveries WHERE id = ? AND driver_id = ?')
      .get(String(req.params.id), res.locals.user.driverId);
    if (!assignment) {
      res.status(404).json({ error: 'Delivery not found in your queue' });
      return;
    }
    next();
  };

  router.post('/deliveries/:id/assign', staff, (req, res) => {
    const schema = z.object({ driverId: z.string().min(1) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid driver assignment' });
      return;
    }
    const driver = db.prepare('SELECT * FROM drivers WHERE id = ?').get(parsed.data.driverId) as
      | Record<string, unknown>
      | undefined;
    if (!driver) {
      res.status(404).json({ error: 'Driver not found' });
      return;
    }

    const now = new Date().toISOString();
    const info = db
      .prepare(`
        UPDATE deliveries SET
          driver_id = ?, driver_name = ?, driver_phone = ?, vehicle_no = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        String(driver.id),
        String(driver.name),
        String(driver.phone),
        String(driver.vehicle_no),
        now,
        req.params.id
      );

    if (info.changes === 0) {
      res.status(404).json({ error: 'Delivery not found' });
      return;
    }

    const updated = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(req.params.id) as Record<string, unknown>;
    const delivery = mapDeliveryRow(updated);
    hub.broadcast(`delivery:${delivery.id}`, 'delivery:updated', delivery);
    hub.broadcast(`store:${delivery.storeId}`, 'delivery:updated', delivery);
    res.json({ delivery });
  });

  router.post('/deliveries/:id/status', staff, (req, res) => {
    const schema = z.object({
      status: z.enum(['ASSIGNED', 'ACCEPTED', 'PICKED_UP', 'IN_TRANSIT', 'ARRIVING', 'DELIVERED', 'DECLINED', 'FAILED']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }

    const now = new Date().toISOString();
    const row = withTransaction(db, () => {
      const existing = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(req.params.id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) return null;

      db.prepare('UPDATE deliveries SET status = ?, updated_at = ? WHERE id = ?').run(
        parsed.data.status,
        now,
        req.params.id
      );

      const orderStatus =
        parsed.data.status === 'PICKED_UP'
          ? 'DISPATCHED'
          : parsed.data.status === 'IN_TRANSIT' || parsed.data.status === 'ARRIVING'
            ? 'IN_TRANSIT'
            : parsed.data.status === 'DELIVERED'
              ? 'DELIVERED'
              : 'CONFIRMED';

      db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(orderStatus, String(existing.order_id));
      return db.prepare('SELECT * FROM deliveries WHERE id = ?').get(req.params.id) as Record<string, unknown>;
    });

    if (!row) {
      res.status(404).json({ error: 'Delivery not found' });
      return;
    }
    const delivery = mapDeliveryRow(row);
    hub.broadcast(`delivery:${delivery.id}`, 'delivery:updated', delivery);
    hub.broadcast(`store:${delivery.storeId}`, 'delivery:updated', delivery);
    res.json({ delivery });
  });

  // High-accuracy GPS location ping with server-side Kalman smoothing & outlier rejection
  router.post('/deliveries/:id/location', rider, assigned, (req, res) => {
    const schema = z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      accuracyMeters: z.number().positive().default(8),
      speedKmh: z.number().nonnegative().optional(),
      headingDeg: z.number().min(0).max(360).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid GPS coordinates', details: parsed.error.flatten() });
      return;
    }

    const delRow = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!delRow) {
      res.status(404).json({ error: 'Delivery not found' });
      return;
    }

    const lastPtRow = db
      .prepare('SELECT * FROM delivery_gps_points WHERE delivery_id = ? ORDER BY recorded_at DESC LIMIT 1')
      .get(req.params.id) as Record<string, unknown> | undefined;

    const now = new Date().toISOString();
    const prevPt = lastPtRow ? mapGpsPointRow(lastPtRow) : null;
    const smoothed = smoothGpsFix(prevPt, { ...parsed.data, recordedAt: now });

    if (!smoothed.accepted) {
      res.status(200).json({
        accepted: false,
        reason: smoothed.reason,
        delivery: mapDeliveryRow(delRow),
      });
      return;
    }

    const eta = estimateDeliveryEta(
      smoothed.lat,
      smoothed.lng,
      Number(delRow.dest_lat),
      Number(delRow.dest_lng),
      smoothed.speedKmh
    );
    const nextStatus =
      delRow.status === 'ASSIGNED' || delRow.status === 'PICKED_UP'
        ? eta.distanceKm <= 0.35
          ? 'ARRIVING'
          : 'IN_TRANSIT'
        : delRow.status === 'IN_TRANSIT' && eta.distanceKm <= 0.35
          ? 'ARRIVING'
          : String(delRow.status);

    const updated = withTransaction(db, () => {
      db.prepare(`
        INSERT INTO delivery_gps_points (id, delivery_id, lat, lng, accuracy_meters, speed_kmh, heading_deg, recorded_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `gps-${crypto.randomBytes(5).toString('hex')}`,
        req.params.id,
        smoothed.lat,
        smoothed.lng,
        smoothed.accuracyMeters,
        smoothed.speedKmh,
        smoothed.headingDeg,
        now
      );

      db.prepare(`
        UPDATE deliveries SET
          status = ?, current_lat = ?, current_lng = ?, accuracy_meters = ?,
          speed_kmh = ?, heading_deg = ?, distance_remaining_km = ?, eta_minutes = ?, updated_at = ?
        WHERE id = ?
      `).run(
        nextStatus,
        smoothed.lat,
        smoothed.lng,
        smoothed.accuracyMeters,
        smoothed.speedKmh,
        smoothed.headingDeg,
        eta.distanceKm,
        eta.etaMinutes,
        now,
        req.params.id
      );

      db.prepare(`
        UPDATE drivers SET
          current_lat = ?, current_lng = ?, accuracy_meters = ?, speed_kmh = ?, heading_deg = ?, last_seen_at = ?
        WHERE id = ?
      `).run(
        smoothed.lat,
        smoothed.lng,
        smoothed.accuracyMeters,
        smoothed.speedKmh,
        smoothed.headingDeg,
        now,
        String(delRow.driver_id)
      );

      if (nextStatus === 'IN_TRANSIT' || nextStatus === 'ARRIVING') {
        db.prepare('UPDATE orders SET status = ? WHERE id = ?').run('IN_TRANSIT', String(delRow.order_id));
      }

      return db.prepare('SELECT * FROM deliveries WHERE id = ?').get(req.params.id) as Record<string, unknown>;
    });

    const pts = (
      db
        .prepare('SELECT * FROM delivery_gps_points WHERE delivery_id = ? ORDER BY recorded_at ASC LIMIT 300')
        .all(req.params.id) as Array<Record<string, unknown>>
    ).map(mapGpsPointRow);

    const delivery = mapDeliveryRow(updated, pts);
    hub.broadcast(`delivery:${delivery.id}`, 'delivery:gps', delivery);
    hub.broadcast(`store:${delivery.storeId}`, 'delivery:gps', delivery);

    res.json({ accepted: true, delivery });
  });

  // Rider accepts a delivery assignment
  router.post('/deliveries/:id/accept', rider, assigned, (req, res) => {
    const now = new Date().toISOString();
    const info = db
      .prepare(`UPDATE deliveries SET status = 'ACCEPTED', accepted_at = ?, updated_at = ? WHERE id = ?`)
      .run(now, now, req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Delivery not found' });
      return;
    }
    const row = db
      .prepare('SELECT d.*, s.vertical as store_vertical FROM deliveries d LEFT JOIN stores s ON s.id = d.store_id WHERE d.id = ?')
      .get(req.params.id) as Record<string, unknown>;
    const delivery = mapDeliveryRow(row);
    hub.broadcast(`delivery:${delivery.id}`, 'delivery:updated', delivery);
    hub.broadcast(`store:${delivery.storeId}`, 'delivery:updated', delivery);
    res.json({ delivery });
  });

  // Rider enters Store/Supermarket/Warehouse Pickup OTP & confirms "Yes, product taken"
  router.post('/deliveries/:id/pickup', rider, assigned, (req, res) => {
    const schema = z.object({
      pickupOtp: z.string().min(4).max(8),
      confirmedTaken: z.boolean().refine((v) => v === true, 'Must confirm product taken from store/warehouse'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter Store/Warehouse Pickup OTP and confirm product taken' });
      return;
    }

    const delRow = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!delRow) {
      res.status(404).json({ error: 'Delivery not found' });
      return;
    }
    if (String(delRow.pickup_otp) !== parsed.data.pickupOtp.trim()) {
      res.status(400).json({ error: 'Invalid Store / Warehouse Pickup OTP' });
      return;
    }

    const now = new Date().toISOString();
    const updated = withTransaction(db, () => {
      db.prepare(`
        UPDATE deliveries SET
          status = 'PICKED_UP',
          accepted_at = COALESCE(accepted_at, ?),
          picked_up_at = ?,
          updated_at = ?
        WHERE id = ?
      `).run(now, now, now, req.params.id);

      db.prepare(`UPDATE orders SET status = 'DISPATCHED' WHERE id = ?`).run(String(delRow.order_id));
      return db
        .prepare('SELECT d.*, s.vertical as store_vertical FROM deliveries d LEFT JOIN stores s ON s.id = d.store_id WHERE d.id = ?')
        .get(req.params.id) as Record<string, unknown>;
    });

    const delivery = mapDeliveryRow(updated);
    hub.broadcast(`delivery:${delivery.id}`, 'delivery:updated', delivery);
    hub.broadcast(`store:${delivery.storeId}`, 'delivery:updated', delivery);
    res.json({ delivery });
  });

  // Complete delivery with Customer OTP + optional COD Payment Collection & Order Close
  router.post('/deliveries/:id/complete', rider, assigned, (req, res) => {
    const schema = z.object({
      otpCode: z.string().min(4).max(8),
      podSignedBy: z.string().min(1).default('Customer'),
      podNotes: z.string().max(300).default('Handed over safely at doorstep'),
      collectedMethod: z.enum(['CASH', 'UPI', 'PREPAID']).optional(),
      collectedRef: z.string().max(80).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Proof-of-Delivery payload' });
      return;
    }

    const delRow = db.prepare('SELECT * FROM deliveries WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!delRow) {
      res.status(404).json({ error: 'Delivery not found' });
      return;
    }
    if (String(delRow.otp_code) !== parsed.data.otpCode.trim()) {
      res.status(400).json({ error: 'Invalid customer delivery OTP code' });
      return;
    }

    const needsPayment = Number(delRow.amount_to_collect ?? 0) > 0 && String(delRow.payment_status) === 'COD_PENDING';
    if (needsPayment && (!parsed.data.collectedMethod || parsed.data.collectedMethod === 'PREPAID')) {
      res.status(400).json({
        error: `Collect pending COD payment (${delRow.amount_to_collect}) via CASH or UPI before closing order`,
      });
      return;
    }

    const finalMethod = needsPayment ? parsed.data.collectedMethod! : 'PREPAID';
    const now = new Date().toISOString();
    const updated = withTransaction(db, () => {
      db.prepare(`
        UPDATE deliveries SET
          status = 'DELIVERED', current_lat = dest_lat, current_lng = dest_lng,
          distance_remaining_km = 0, eta_minutes = 0, speed_kmh = 0,
          payment_status = 'PAID', collected_method = ?, collected_ref = ?,
          pod_signed_by = ?, pod_notes = ?, delivered_at = ?, updated_at = ?
        WHERE id = ?
      `).run(
        finalMethod,
        parsed.data.collectedRef ?? (finalMethod === 'CASH' ? 'CASH-ON-DELIVERY' : 'UPI-RIDER-COLLECT'),
        parsed.data.podSignedBy,
        parsed.data.podNotes,
        now,
        now,
        req.params.id
      );

      db.prepare(`UPDATE orders SET status = 'DELIVERED', payment_status = 'PAID' WHERE id = ?`).run(
        String(delRow.order_id)
      );
      return db
        .prepare('SELECT d.*, s.vertical as store_vertical FROM deliveries d LEFT JOIN stores s ON s.id = d.store_id WHERE d.id = ?')
        .get(req.params.id) as Record<string, unknown>;
    });

    const delivery = mapDeliveryRow(updated);
    hub.broadcast(`delivery:${delivery.id}`, 'delivery:updated', delivery);
    hub.broadcast(`store:${delivery.storeId}`, 'delivery:updated', delivery);
    res.json({ delivery });
  });

  return router;
}
