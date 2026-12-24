import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import multer from 'multer';
import { z } from 'zod';
import { generateEan13Barcode } from '@aurelia/shared';
import { mapProductRow } from '../db/mappers.js';
import { renderProductSvg } from '../utils/productArt.js';

const productSchema = z.object({
  storeId: z.string().min(1),
  sku: z.string().min(1).max(60),
  barcode: z.string().min(1).max(60).optional(),
  name: z.string().min(2).max(160),
  category: z.string().min(1).max(80),
  description: z.string().max(600).default(''),
  imageUrl: z.string().optional(),
  galleryImages: z.array(z.string()).max(4).optional(),
  model3dUrl: z.string().nullable().optional(),
  unit: z.string().min(1).max(20).default('pcs'),
  mrp: z.number().nonnegative(),
  price: z.number().nonnegative(),
  costPrice: z.number().nonnegative().default(0),
  taxRate: z.number().min(0).max(50).default(0),
  hsnCode: z.string().max(20).default(''),
  stockQty: z.number().nonnegative().default(0),
  reorderLevel: z.number().nonnegative().default(10),
  trackSerial: z.boolean().default(false),
  trackBatch: z.boolean().default(false),
  batchNo: z.string().nullable().optional(),
  expiryDate: z.string().nullable().optional(),
  dimensions: z
    .object({
      lengthFt: z.number().positive().optional(),
      widthFt: z.number().positive().optional(),
      thicknessMm: z.number().positive().optional(),
      sqftPerUnit: z.number().positive().optional(),
    })
    .nullable()
    .optional(),
  specs: z.record(z.string(), z.string()).optional(),
});

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function createProductsRouter(db: DatabaseSync, uploadsDir: string): Router {
  const router = Router();
  fs.mkdirSync(uploadsDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.png';
      const safeExt = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.glb', '.gltf'].includes(ext)
        ? ext
        : '.png';
      cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${safeExt}`);
    },
  });

  const upload = multer({
    storage,
    limits: { fileSize: 15 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      if (file.mimetype.startsWith('image/') || ['.glb', '.gltf'].includes(ext)) {
        cb(null, true);
      } else {
        cb(new Error('Only image or 3D (.glb/.gltf) files are allowed'));
      }
    },
  });

  router.get('/assets/product-art', (req, res) => {
    const vertical = String(req.query.vertical ?? 'supermarket');
    const sku = String(req.query.sku ?? 'SKU');
    const category = String(req.query.category ?? 'Retail');
    const name = String(req.query.name ?? 'Product');
    const sideParam = String(req.query.side ?? 'front');
    const side = (['front', 'back', 'left', 'right'].includes(sideParam) ? sideParam : 'front') as
      | 'front'
      | 'back'
      | 'left'
      | 'right';
    const svg = renderProductSvg(vertical, sku, category, name, side);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(svg);
  });

  router.post('/uploads', upload.single('file'), (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'No image file uploaded' });
      return;
    }
    res.status(201).json({
      url: `/uploads/${req.file.filename}`,
      filename: req.file.filename,
      size: req.file.size,
      mimetype: req.file.mimetype,
    });
  });

  router.get('/products', (req, res) => {
    const storeId = req.query.storeId ? String(req.query.storeId) : null;
    const category = req.query.category ? String(req.query.category) : null;
    const search = req.query.search ? String(req.query.search).trim().toLowerCase() : null;
    const lowStockOnly = req.query.lowStockOnly === 'true';

    let sql = 'SELECT * FROM products WHERE is_active = 1';
    const params: unknown[] = [];

    if (storeId) {
      sql += ' AND store_id = ?';
      params.push(storeId);
    }
    if (category && category !== 'All') {
      sql += ' AND category = ?';
      params.push(category);
    }
    if (lowStockOnly) {
      sql += ' AND stock_qty <= reorder_level';
    }
    sql += ' ORDER BY category ASC, name ASC';

    const rows = db.prepare(sql).all(...(params as string[])) as Array<Record<string, unknown>>;
    let products = rows.map(mapProductRow);

    if (search) {
      products = products.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.sku.toLowerCase().includes(search) ||
          p.barcode.toLowerCase().includes(search) ||
          p.category.toLowerCase().includes(search)
      );
    }

    res.json({ products });
  });

  router.get('/products/csv-template', (_req, res) => {
    const csv = [
      'sku,barcode,name,category,unit,mrp,price,costPrice,taxRate,hsnCode,stockQty,reorderLevel,description',
      'NEW-101,8909990001011,Artisan Cold Brew Bottle 250ml,Beverages,bottle,150,125,85,12,22029990,40,10,Slow steeped 18-hour cold brew coffee',
      'NEW-102,8909990001028,Organic Quinoa Grain Pack 1kg,Staples & Grains,kg,420,349,260,5,10085000,30,8,Pre-washed white organic quinoa',
    ].join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="aurelia-products-template.csv"');
    res.send(csv);
  });

  router.post('/products', (req, res) => {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product data', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const storeRow = db.prepare('SELECT vertical FROM stores WHERE id = ?').get(d.storeId) as
      | { vertical: string }
      | undefined;
    if (!storeRow) {
      res.status(404).json({ error: 'Store not found' });
      return;
    }

    const id = `${d.storeId}-prod-${crypto.randomBytes(4).toString('hex')}`;
    const barcode = d.barcode && d.barcode.trim() ? d.barcode.trim() : generateEan13Barcode();
    const cleanedGallery = (d.galleryImages ?? []).map((u) => u.trim()).filter(Boolean).slice(0, 4);
    const primaryUrl = cleanedGallery[0] || (d.imageUrl && d.imageUrl.trim()) || '';
    const imageUrl =
      primaryUrl ||
      `/api/assets/product-art?${new URLSearchParams({
        vertical: storeRow.vertical,
        sku: d.sku,
        category: d.category,
        name: d.name,
      }).toString()}`;
    const galleryJson = cleanedGallery.length > 0 ? JSON.stringify(cleanedGallery) : null;
    const model3dUrl = d.model3dUrl && d.model3dUrl.trim() ? d.model3dUrl.trim() : null;

    const now = new Date().toISOString();
    try {
      db.prepare(`
        INSERT OR IGNORE INTO categories (id, store_id, name, description, color, sort_order, created_at)
        VALUES (?, ?, ?, '', '#047857', 99, ?)
      `).run(`cat-${crypto.randomBytes(4).toString('hex')}`, d.storeId, d.category.trim(), now);

      db.prepare(`
        INSERT INTO products (
          id, store_id, sku, barcode, name, category, description, image_url, unit,
          mrp, price, cost_price, tax_rate, hsn_code, stock_qty, reorder_level,
          track_serial, track_batch, batch_no, expiry_date, dimensions_json, specs_json,
          gallery_json, model_3d_url, is_active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      `).run(
        id,
        d.storeId,
        d.sku,
        barcode,
        d.name,
        d.category.trim(),
        d.description,
        imageUrl,
        d.unit,
        d.mrp,
        d.price,
        d.costPrice,
        d.taxRate,
        d.hsnCode,
        d.stockQty,
        d.reorderLevel,
        d.trackSerial ? 1 : 0,
        d.trackBatch ? 1 : 0,
        d.batchNo ?? null,
        d.expiryDate ?? null,
        d.dimensions ? JSON.stringify(d.dimensions) : null,
        d.specs ? JSON.stringify(d.specs) : null,
        galleryJson,
        model3dUrl,
        now
      );

      if (d.stockQty > 0) {
        db.prepare(`
          INSERT INTO inventory_movements (id, store_id, product_id, product_name, sku, type, delta_qty, balance_after, reference_id, note, created_at)
          VALUES (?, ?, ?, ?, ?, 'PO_RECEIPT', ?, ?, 'OPENING-STOCK', 'Initial product entry', ?)
        `).run(`inv-${crypto.randomBytes(4).toString('hex')}`, d.storeId, id, d.name, d.sku, d.stockQty, d.stockQty, now);
      }
    } catch (err) {
      res.status(409).json({
        error: 'Duplicate SKU or constraint error',
        detail: err instanceof Error ? err.message : String(err),
      });
      return;
    }

    const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({ product: mapProductRow(created) });
  });

  router.post('/products/bulk-csv', (req, res) => {
    const schema = z.object({
      storeId: z.string().min(1),
      csv: z.string().min(5),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid CSV upload payload' });
      return;
    }

    const { storeId, csv } = parsed.data;
    const storeRow = db.prepare('SELECT vertical FROM stores WHERE id = ?').get(storeId) as
      | { vertical: string }
      | undefined;
    if (!storeRow) {
      res.status(404).json({ error: 'Store not found' });
      return;
    }

    const lines = csv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      res.status(400).json({ error: 'CSV must include header row and at least one product row' });
      return;
    }

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const now = new Date().toISOString();
    let importedCount = 0;
    const errors: string[] = [];

    const insertStmt = db.prepare(`
      INSERT INTO products (
        id, store_id, sku, barcode, name, category, description, image_url, unit,
        mrp, price, cost_price, tax_rate, hsn_code, stock_qty, reorder_level,
        track_serial, track_batch, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 1, ?)
      ON CONFLICT(store_id, sku) DO UPDATE SET
        name = excluded.name,
        category = excluded.category,
        price = excluded.price,
        mrp = excluded.mrp,
        cost_price = excluded.cost_price,
        stock_qty = products.stock_qty + excluded.stock_qty
    `);

    for (let i = 1; i < lines.length; i++) {
      const vals = parseCsvLine(lines[i]);
      const record: Record<string, string> = {};
      headers.forEach((h, idx) => {
        record[h] = vals[idx] ?? '';
      });

      const sku = record.sku || `IMP-${Date.now()}-${i}`;
      const name = record.name;
      if (!name) {
        errors.push(`Row ${i + 1}: missing product name`);
        continue;
      }
      const price = Number(record.price || 0);
      const mrp = Number(record.mrp || price);
      const costPrice = Number(record.costprice || price * 0.75);
      const taxRate = Number(record.taxrate || 0);
      const stockQty = Number(record.stockqty || 0);
      const reorderLevel = Number(record.reorderlevel || 10);
      const category = record.category || 'General';
      const unit = record.unit || 'pcs';
      const barcode = record.barcode || `890${Math.floor(1000000000 + Math.random() * 8999999999)}`;
      const img = `/api/assets/product-art?${new URLSearchParams({
        vertical: storeRow.vertical,
        sku,
        category,
        name,
      }).toString()}`;

      insertStmt.run(
        `${storeId}-prod-${crypto.randomBytes(4).toString('hex')}`,
        storeId,
        sku,
        barcode,
        name,
        category,
        record.description || '',
        img,
        unit,
        mrp,
        price,
        costPrice,
        taxRate,
        record.hsncode || '',
        stockQty,
        reorderLevel,
        now
      );
      importedCount++;
    }

    res.status(201).json({ importedCount, errors });
  });

  router.patch('/products/:id', (req, res) => {
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }

    const parsed = productSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product update', details: parsed.error.flatten() });
      return;
    }

    const d = parsed.data;
    const cleanedGallery = d.galleryImages
      ? d.galleryImages.map((u) => u.trim()).filter(Boolean).slice(0, 4)
      : null;
    const primaryOverride = (cleanedGallery && cleanedGallery[0]) || d.imageUrl || null;
    db.prepare(`
      UPDATE products SET
        sku = COALESCE(?, sku),
        barcode = COALESCE(?, barcode),
        name = COALESCE(?, name),
        category = COALESCE(?, category),
        description = COALESCE(?, description),
        image_url = COALESCE(?, image_url),
        gallery_json = COALESCE(?, gallery_json),
        model_3d_url = CASE WHEN ? = 1 THEN ? ELSE model_3d_url END,
        unit = COALESCE(?, unit),
        mrp = COALESCE(?, mrp),
        price = COALESCE(?, price),
        cost_price = COALESCE(?, cost_price),
        tax_rate = COALESCE(?, tax_rate),
        hsn_code = COALESCE(?, hsn_code),
        stock_qty = COALESCE(?, stock_qty),
        reorder_level = COALESCE(?, reorder_level),
        batch_no = COALESCE(?, batch_no),
        expiry_date = COALESCE(?, expiry_date)
      WHERE id = ?
    `).run(
      d.sku ?? null,
      d.barcode ?? null,
      d.name ?? null,
      d.category ?? null,
      d.description ?? null,
      primaryOverride,
      cleanedGallery && cleanedGallery.length > 0 ? JSON.stringify(cleanedGallery) : null,
      d.model3dUrl !== undefined ? 1 : 0,
      d.model3dUrl ? d.model3dUrl.trim() : null,
      d.unit ?? null,
      d.mrp ?? null,
      d.price ?? null,
      d.costPrice ?? null,
      d.taxRate ?? null,
      d.hsnCode ?? null,
      d.stockQty ?? null,
      d.reorderLevel ?? null,
      d.batchNo ?? null,
      d.expiryDate ?? null,
      req.params.id
    );

    const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id) as Record<string, unknown>;
    res.json({ product: mapProductRow(updated) });
  });

  router.delete('/products/:id', (req, res) => {
    const info = db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(req.params.id);
    if (info.changes === 0) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    res.json({ deleted: true });
  });

  return router;
}
