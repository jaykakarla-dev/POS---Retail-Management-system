import { Router } from 'express';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { AuthUser, UserRole } from '@aurelia/shared';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
}

function mapUserRow(row: Record<string, unknown>): AuthUser {
  return {
    id: String(row.id),
    role: row.role as UserRole,
    name: String(row.name),
    email: String(row.email),
    phone: String(row.phone),
    storeId: row.store_id ? String(row.store_id) : null,
    driverId: row.driver_id ? String(row.driver_id) : null,
    staffCode: row.staff_code ? String(row.staff_code) : null,
    loyaltyPoints: Number(row.loyalty_points ?? 0),
  };
}

export function createAuthRouter(db: DatabaseSync): Router {
  const router = Router();

  function issueSession(user: AuthUser): string {
    const token = crypto.randomBytes(24).toString('hex');
    const now = new Date();
    const expires = new Date(now.getTime() + 7 * 86400_000);
    db.prepare(`
      INSERT INTO sessions (token, user_id, role, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(token, user.id, user.role, now.toISOString(), expires.toISOString());
    return token;
  }

  router.post('/auth/register', (req, res) => {
    const schema = z.object({
      name: z.string().min(2).max(100),
      email: z.string().email(),
      phone: z.string().min(5).max(30),
      password: z.string().min(4).max(100),
      storeId: z.string().optional(),
      address: z.string().optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid registration data', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const emailLower = d.email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ? OR phone = ?').get(emailLower, d.phone.trim());
    if (existing) {
      res.status(409).json({ error: 'Account already exists with this email or phone' });
      return;
    }

    const userId = `usr-${crypto.randomBytes(5).toString('hex')}`;
    const now = new Date().toISOString();
    const hash = hashPassword(d.password);

    db.prepare(`
      INSERT INTO users (id, role, name, email, phone, password_hash, store_id, loyalty_points, created_at)
      VALUES (?, 'CUSTOMER', ?, ?, ?, ?, ?, 100, ?)
    `).run(userId, d.name.trim(), emailLower, d.phone.trim(), hash, d.storeId ?? 'freshmart', now);

    // Also add customer profile record for active store
    db.prepare(`
      INSERT INTO customers (id, store_id, name, phone, email, address, lat, lng, loyalty_points, credit_balance, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 12.9612, 77.6387, 100, 0, ?)
    `).run(`cust-${crypto.randomBytes(4).toString('hex')}`, d.storeId ?? 'freshmart', d.name.trim(), d.phone.trim(), emailLower, d.address, now);

    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
    const user = mapUserRow(row);
    const token = issueSession(user);
    res.status(201).json({ token, user });
  });

  router.post('/auth/login', (req, res) => {
    const schema = z.object({
      identifier: z.string().min(2), // email, phone, or staffCode
      password: z.string().min(1),
      expectedRole: z.enum(['CUSTOMER', 'POS_CASHIER', 'STORE_MANAGER', 'DRIVER']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter login credentials' });
      return;
    }

    const ident = parsed.data.identifier.trim().toLowerCase();
    const row = db
      .prepare(`
        SELECT * FROM users
        WHERE lower(email) = ? OR lower(phone) = ? OR lower(COALESCE(staff_code, '')) = ?
      `)
      .get(ident, ident, ident) as Record<string, unknown> | undefined;

    if (!row || !verifyPassword(parsed.data.password, String(row.password_hash))) {
      res.status(401).json({ error: 'Invalid credentials or PIN' });
      return;
    }

    const role = String(row.role) as UserRole;
    if (parsed.data.expectedRole) {
      const allowedPosRoles =
        parsed.data.expectedRole === 'POS_CASHIER' &&
        (role === 'POS_CASHIER' || role === 'STORE_MANAGER');
      if (!allowedPosRoles && role !== parsed.data.expectedRole) {
        res.status(403).json({
          error: `This account (${role}) cannot sign into ${parsed.data.expectedRole} portal`,
        });
        return;
      }
    }

    const user = mapUserRow(row);
    const token = issueSession(user);
    res.json({ token, user });
  });

  router.get('/auth/me', (req, res) => {
    const authHeader = req.headers.authorization ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    const session = db
      .prepare('SELECT * FROM sessions WHERE token = ? AND expires_at > ?')
      .get(token, new Date().toISOString()) as { user_id: string } | undefined;
    if (!session) {
      res.status(401).json({ error: 'Session expired' });
      return;
    }
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id) as
      | Record<string, unknown>
      | undefined;
    if (!row) {
      res.status(401).json({ error: 'User not found' });
      return;
    }
    res.json({ user: mapUserRow(row) });
  });

  router.post('/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    res.json({ loggedOut: true });
  });

  return router;
}
