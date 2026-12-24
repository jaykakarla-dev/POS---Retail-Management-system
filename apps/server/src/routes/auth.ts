import { Router, type Request, type RequestHandler } from 'express';
import { withTransaction } from '../db/database.js';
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
  if (!salt || !key || !/^[a-f0-9]{128}$/i.test(key)) return false;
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

export function authenticatedUser(db: DatabaseSync, req: Request): AuthUser | null {
  const match = /^Bearer ([a-f0-9]{48})$/i.exec(req.headers.authorization ?? '');
  if (!match) return null;
  const row = db.prepare(`
    SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id AND s.role = u.role
    WHERE s.token = ? AND s.expires_at > ?
  `).get(match[1], new Date().toISOString());
  return row ? mapUserRow(row) : null;
}

export function requireRole(db: DatabaseSync, ...roles: UserRole[]): RequestHandler {
  return (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const user = authenticatedUser(db, req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in again' });
      return;
    }
    if (!roles.includes(user.role)) {
      res.status(403).json({ error: 'This action is unavailable for your role' });
      return;
    }
    res.locals.user = user;
    next();
  };
}

export function createAuthRouter(db: DatabaseSync): Router {
  const router = Router();

  router.use('/auth', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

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
      name: z.string().trim().min(2).max(100),
      email: z.string().trim().email().max(254),
      phone: z.string().trim().min(5).max(30).regex(/^[+\d() .-]+$/).refine(phone => phone.replace(/\D/g, '').length >= 5),
      password: z.string().min(8).max(100),
      storeId: z.string().optional(),
      address: z.string().max(500).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.path[0] === 'password' ? 'Choose a password with 8 to 100 characters.' : 'Check your name, email and phone number.', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    if (!db.prepare('SELECT 1 FROM stores WHERE id = ?').get(d.storeId ?? 'freshmart')) {
      res.status(400).json({ error: 'Unknown registration store' });
      return;
    }
    const emailLower = d.email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ? OR phone = ?').get(emailLower, d.phone.trim());
    if (existing) {
      res.status(409).json({ error: 'Account already exists with this email or phone' });
      return;
    }

    const userId = `usr-${crypto.randomBytes(5).toString('hex')}`;
    const now = new Date().toISOString();
    const hash = hashPassword(d.password);

    const result = withTransaction(db, () => {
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
      return { token, user };
    });
    res.status(201).json(result);
  });

  // Bound failed attempts and memory for this single-process demo.
  const failures = new Map<string, { count: number; until: number }>();
  router.post('/auth/login', (req, res) => {
    const schema = z.object({
      identifier: z.string().trim().min(2).max(254), // email, phone, or staffCode
      password: z.string().min(1).max(100),
      expectedRole: z.enum(['CUSTOMER', 'POS_CASHIER', 'STORE_MANAGER', 'DRIVER']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter login credentials' });
      return;
    }

    const ident = parsed.data.identifier.trim().toLowerCase();
    const key = JSON.stringify([req.ip, ident]);
    const now = Date.now();
    const previous = failures.get(key);
    if (previous && previous.until <= now) failures.delete(key);
    const attempts = failures.get(key);
    if (attempts && attempts.count >= 8) {
      const wait = Math.ceil((attempts.until - now) / 1000);
      res.set('Retry-After', String(wait)).status(429).json({ error: 'Too many attempts. Try again in ' + wait + ' seconds.' });
      return;
    }
    const row = db
      .prepare(`
        SELECT * FROM users
        WHERE lower(email) = ? OR lower(phone) = ? OR lower(COALESCE(staff_code, '')) = ?
      `)
      .get(ident, ident, ident) as Record<string, unknown> | undefined;

    if (!row || !verifyPassword(parsed.data.password, String(row.password_hash))) {
      if (!attempts && failures.size >= 2000) failures.delete(failures.keys().next().value!);
      failures.set(key, { count: (attempts?.count ?? 0) + 1, until: attempts?.until ?? now + 60_000 });
      res.status(401).json({ error: 'Check your sign-in details and try again.' });
      return;
    }

    failures.delete(key);
    const role = String(row.role) as UserRole;
    if (parsed.data.expectedRole) {
      const allowedPosRoles =
        parsed.data.expectedRole === 'POS_CASHIER' &&
        (role === 'POS_CASHIER' || role === 'STORE_MANAGER');
      if (!allowedPosRoles && role !== parsed.data.expectedRole) {
        res.status(403).json({
          error: 'This account belongs to a different portal. Choose the right sign-in page.',
        });
        return;
      }
    }

    const user = mapUserRow(row);
    const token = issueSession(user);
    res.json({ token, user });
  });

  router.get('/auth/me', (req, res) => {
    const user = authenticatedUser(db, req);
    if (!user) {
      res.status(401).json({ error: 'Please sign in again' });
      return;
    }
    res.json({ user });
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
