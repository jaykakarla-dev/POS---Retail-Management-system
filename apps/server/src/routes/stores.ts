import { Router } from 'express';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { RETAIL_VERTICAL_TEMPLATES } from '@aurelia/shared';
import type { RetailVertical } from '@aurelia/shared';
import { withTransaction } from '../db/database.js';
import { mapStoreRow } from '../db/mappers.js';
import { seedStoreProducts } from '../db/seed.js';

const createStoreSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z.string().min(2).max(60).optional(),
  tagline: z.string().min(2).max(200).optional(),
  vertical: z.enum(['supermarket', 'plywood', 'furniture', 'electronics', 'pharmacy', 'custom']),
  currencySymbol: z.string().min(1).max(6).default('₹'),
  taxLabel: z.string().min(1).max(20).optional(),
  taxId: z.string().min(2).max(40).default('29AAACA0001R1Z5'),
  licenseNo: z.string().max(60).optional(),
  address: z.string().min(3).max(200),
  city: z.string().min(2).max(80).default('Bengaluru'),
  lat: z.number().min(-90).max(90).default(12.9716),
  lng: z.number().min(-180).max(180).default(77.5946),
  phone: z.string().min(5).max(30),
  email: z.string().email().optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  logoUrl: z.string().nullable().optional(),
  receiptFooter: z.string().max(400).optional(),
  receiptWidth: z.enum(['80mm', '58mm']).default('80mm'),
  seedStarterCatalog: z.boolean().default(true),
});

export function createStoresRouter(db: DatabaseSync): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const rows = db.prepare('SELECT * FROM stores ORDER BY created_at ASC').all() as Array<Record<string, unknown>>;
    res.json({ stores: rows.map(mapStoreRow) });
  });

  router.get('/vertical-templates', (_req, res) => {
    res.json({ templates: Object.values(RETAIL_VERTICAL_TEMPLATES) });
  });

  router.get('/:idOrSlug', (req, res) => {
    const row = db
      .prepare('SELECT * FROM stores WHERE id = ? OR slug = ?')
      .get(req.params.idOrSlug, req.params.idOrSlug) as Record<string, unknown> | undefined;
    if (!row) {
      res.status(404).json({ error: 'Store not found' });
      return;
    }
    res.json({ store: mapStoreRow(row) });
  });

  router.post('/', (req, res) => {
    const parsed = createStoreSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid store payload', details: parsed.error.flatten() });
      return;
    }
    const data = parsed.data;
    const tpl = RETAIL_VERTICAL_TEMPLATES[data.vertical as RetailVertical];
    const baseSlug = (data.slug ?? data.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const uniqueSuffix = crypto.randomBytes(2).toString('hex');
    const existing = db.prepare('SELECT id FROM stores WHERE slug = ? OR id = ?').get(baseSlug, baseSlug);
    const id = existing ? `${baseSlug}-${uniqueSuffix}` : baseSlug;
    const now = new Date().toISOString();

    const store = withTransaction(db, () => {
      db.prepare(`
        INSERT INTO stores (
          id, slug, name, tagline, vertical, currency_symbol, tax_label, tax_id,
          license_no, address, city, lat, lng, phone, email, primary_color, accent_color,
          logo_url, receipt_footer, receipt_width, features_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        id,
        data.name,
        data.tagline ?? tpl.subtitle,
        data.vertical,
        data.currencySymbol,
        data.taxLabel ?? tpl.defaultTaxLabel,
        data.taxId,
        data.licenseNo ?? '',
        data.address,
        data.city,
        data.lat,
        data.lng,
        data.phone,
        data.email ?? `hello@${id}.aureliapos.io`,
        data.primaryColor ?? tpl.defaultPrimaryColor,
        data.accentColor ?? tpl.defaultAccentColor,
        data.logoUrl ?? null,
        data.receiptFooter ?? tpl.defaultReceiptFooter,
        data.receiptWidth,
        JSON.stringify(tpl.defaultFeatures),
        now
      );

      if (data.seedStarterCatalog) {
        seedStoreProducts(db, id, data.vertical as RetailVertical, now);
      }

      // Create default supplier for the new store
      db.prepare(`
        INSERT INTO vendors (id, store_id, name, contact_person, phone, email, address, gstin, payment_terms_days, rating, created_at)
        VALUES (?, ?, ?, 'Procurement Desk', ?, ?, ?, '29AAACV0001Z1Z9', 15, 4.8, ?)
      `).run(
        `vnd-${id}-1`,
        id,
        `${data.name} Direct Supply Partner`,
        data.phone,
        `supply@${id}.aureliapos.io`,
        data.city,
        now
      );

      const created = db.prepare('SELECT * FROM stores WHERE id = ?').get(id) as Record<string, unknown>;
      return mapStoreRow(created);
    });

    res.status(201).json({ store });
  });

  router.patch('/:id', (req, res) => {
    const existing = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Store not found' });
      return;
    }

    const patchSchema = createStoreSchema.partial();
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    db.prepare(`
      UPDATE stores SET
        name = COALESCE(?, name),
        tagline = COALESCE(?, tagline),
        currency_symbol = COALESCE(?, currency_symbol),
        tax_id = COALESCE(?, tax_id),
        license_no = COALESCE(?, license_no),
        address = COALESCE(?, address),
        phone = COALESCE(?, phone),
        primary_color = COALESCE(?, primary_color),
        accent_color = COALESCE(?, accent_color),
        logo_url = COALESCE(?, logo_url),
        receipt_footer = COALESCE(?, receipt_footer),
        receipt_width = COALESCE(?, receipt_width)
      WHERE id = ?
    `).run(
      d.name ?? null,
      d.tagline ?? null,
      d.currencySymbol ?? null,
      d.taxId ?? null,
      d.licenseNo ?? null,
      d.address ?? null,
      d.phone ?? null,
      d.primaryColor ?? null,
      d.accentColor ?? null,
      d.logoUrl ?? null,
      d.receiptFooter ?? null,
      d.receiptWidth ?? null,
      req.params.id
    );

    const updated = db.prepare('SELECT * FROM stores WHERE id = ?').get(req.params.id) as Record<string, unknown>;
    res.json({ store: mapStoreRow(updated) });
  });

  return router;
}
