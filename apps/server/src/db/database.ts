import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function createDatabase(dbPath?: string): DatabaseSync {
  const resolvedPath =
    dbPath ?? process.env.AURELIA_DB_PATH ?? path.resolve(process.cwd(), 'data', 'aurelia.db');

  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  migrate(db);
  return db;
}

export function withTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback failure if already aborted
    }
    throw err;
  }
}

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
  }
}

function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS stores (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL,
      vertical TEXT NOT NULL,
      currency_symbol TEXT NOT NULL DEFAULT '₹',
      tax_label TEXT NOT NULL DEFAULT 'GST',
      tax_id TEXT NOT NULL,
      license_no TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      primary_color TEXT NOT NULL,
      accent_color TEXT NOT NULL,
      logo_url TEXT,
      receipt_footer TEXT NOT NULL,
      receipt_width TEXT NOT NULL DEFAULT '80mm',
      features_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      role TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      store_id TEXT,
      driver_id TEXT,
      staff_code TEXT,
      loyalty_points INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#047857',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      UNIQUE(store_id, name)
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      sku TEXT NOT NULL,
      barcode TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL,
      unit TEXT NOT NULL,
      mrp REAL NOT NULL,
      price REAL NOT NULL,
      cost_price REAL NOT NULL,
      tax_rate REAL NOT NULL DEFAULT 0,
      hsn_code TEXT NOT NULL DEFAULT '',
      stock_qty REAL NOT NULL DEFAULT 0,
      reorder_level REAL NOT NULL DEFAULT 10,
      track_serial INTEGER NOT NULL DEFAULT 0,
      track_batch INTEGER NOT NULL DEFAULT 0,
      batch_no TEXT,
      expiry_date TEXT,
      dimensions_json TEXT,
      specs_json TEXT,
      gallery_json TEXT,
      model_3d_url TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      UNIQUE(store_id, sku)
    );
    CREATE INDEX IF NOT EXISTS idx_products_store ON products(store_id);
    CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(store_id, barcode);

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      gstin TEXT,
      loyalty_points INTEGER NOT NULL DEFAULT 0,
      credit_balance REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id TEXT PRIMARY KEY,
      store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      gstin TEXT NOT NULL DEFAULT '',
      payment_terms_days INTEGER NOT NULL DEFAULT 30,
      rating REAL NOT NULL DEFAULT 4.8,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      po_number TEXT NOT NULL UNIQUE,
      store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      vendor_id TEXT NOT NULL REFERENCES vendors(id),
      vendor_name TEXT NOT NULL,
      status TEXT NOT NULL,
      order_date TEXT NOT NULL,
      expected_date TEXT NOT NULL,
      received_date TEXT,
      subtotal REAL NOT NULL,
      tax_total REAL NOT NULL,
      grand_total REAL NOT NULL,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id TEXT PRIMARY KEY,
      po_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id),
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      unit TEXT NOT NULL,
      ordered_qty REAL NOT NULL,
      received_qty REAL NOT NULL DEFAULT 0,
      unit_cost REAL NOT NULL,
      tax_rate REAL NOT NULL,
      line_total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      order_number TEXT NOT NULL UNIQUE,
      store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      channel TEXT NOT NULL,
      customer_id TEXT,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      customer_gstin TEXT,
      delivery_address TEXT,
      delivery_lat REAL,
      delivery_lng REAL,
      requires_delivery INTEGER NOT NULL DEFAULT 0,
      cashier_name TEXT NOT NULL DEFAULT 'Online Checkout',
      register_id TEXT NOT NULL DEFAULT 'WEB-01',
      status TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'PAID',
      payments_breakdown_json TEXT,
      subtotal REAL NOT NULL,
      item_discount_total REAL NOT NULL DEFAULT 0,
      cart_discount REAL NOT NULL DEFAULT 0,
      tax_total REAL NOT NULL,
      delivery_fee REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL,
      total_mrp_savings REAL NOT NULL DEFAULT 0,
      loyalty_points_earned INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_orders_store ON orders(store_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS order_items (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id),
      sku TEXT NOT NULL,
      barcode TEXT NOT NULL,
      name TEXT NOT NULL,
      hsn_code TEXT NOT NULL DEFAULT '',
      unit TEXT NOT NULL,
      qty REAL NOT NULL,
      mrp REAL NOT NULL,
      unit_price REAL NOT NULL,
      discount_amt REAL NOT NULL DEFAULT 0,
      tax_rate REAL NOT NULL,
      tax_amt REAL NOT NULL,
      line_total REAL NOT NULL,
      serial_no TEXT,
      batch_no TEXT,
      expiry_date TEXT,
      dimension_summary TEXT
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      vehicle_type TEXT NOT NULL,
      vehicle_no TEXT NOT NULL,
      is_online INTEGER NOT NULL DEFAULT 1,
      current_lat REAL NOT NULL,
      current_lng REAL NOT NULL,
      accuracy_meters REAL NOT NULL DEFAULT 5.0,
      speed_kmh REAL NOT NULL DEFAULT 0,
      heading_deg REAL NOT NULL DEFAULT 0,
      last_seen_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id TEXT PRIMARY KEY,
      order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
      order_number TEXT NOT NULL,
      store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      store_name TEXT NOT NULL,
      driver_id TEXT NOT NULL REFERENCES drivers(id),
      driver_name TEXT NOT NULL,
      driver_phone TEXT NOT NULL,
      vehicle_no TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      status TEXT NOT NULL,
      origin_lat REAL NOT NULL,
      origin_lng REAL NOT NULL,
      dest_lat REAL NOT NULL,
      dest_lng REAL NOT NULL,
      current_lat REAL NOT NULL,
      current_lng REAL NOT NULL,
      accuracy_meters REAL NOT NULL DEFAULT 5.0,
      speed_kmh REAL NOT NULL DEFAULT 0,
      heading_deg REAL NOT NULL DEFAULT 0,
      distance_remaining_km REAL NOT NULL DEFAULT 0,
      eta_minutes INTEGER NOT NULL DEFAULT 15,
      pickup_otp TEXT NOT NULL DEFAULT '1234',
      otp_code TEXT NOT NULL,
      rider_payout REAL NOT NULL DEFAULT 55,
      payment_status TEXT NOT NULL DEFAULT 'PAID',
      amount_to_collect REAL NOT NULL DEFAULT 0,
      collected_method TEXT,
      collected_ref TEXT,
      accepted_at TEXT,
      picked_up_at TEXT,
      pod_notes TEXT,
      pod_signed_by TEXT,
      assigned_at TEXT NOT NULL,
      delivered_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS delivery_gps_points (
      id TEXT PRIMARY KEY,
      delivery_id TEXT NOT NULL REFERENCES deliveries(id) ON DELETE CASCADE,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      accuracy_meters REAL NOT NULL,
      speed_kmh REAL NOT NULL,
      heading_deg REAL NOT NULL,
      recorded_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_gps_delivery ON delivery_gps_points(delivery_id, recorded_at);

    CREATE TABLE IF NOT EXISTS inventory_movements (
      id TEXT PRIMARY KEY,
      store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      product_name TEXT NOT NULL,
      sku TEXT NOT NULL,
      type TEXT NOT NULL,
      delta_qty REAL NOT NULL,
      balance_after REAL NOT NULL,
      reference_id TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pos_shifts (
      id TEXT PRIMARY KEY,
      store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      register_id TEXT NOT NULL,
      cashier_name TEXT NOT NULL,
      opened_at TEXT NOT NULL,
      closed_at TEXT,
      opening_cash REAL NOT NULL,
      expected_cash REAL NOT NULL,
      actual_cash REAL,
      total_sales REAL NOT NULL DEFAULT 0,
      order_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'OPEN'
    );
  `);

  // Safe column migrations for any existing DB files
  ensureColumn(db, 'products', 'gallery_json', 'TEXT');
  ensureColumn(db, 'products', 'model_3d_url', 'TEXT');
  ensureColumn(db, 'orders', 'payment_status', "TEXT NOT NULL DEFAULT 'PAID'");
  ensureColumn(db, 'deliveries', 'pickup_otp', "TEXT NOT NULL DEFAULT '1234'");
  ensureColumn(db, 'deliveries', 'rider_payout', 'REAL NOT NULL DEFAULT 55');
  ensureColumn(db, 'deliveries', 'payment_status', "TEXT NOT NULL DEFAULT 'PAID'");
  ensureColumn(db, 'deliveries', 'amount_to_collect', 'REAL NOT NULL DEFAULT 0');
  ensureColumn(db, 'deliveries', 'collected_method', 'TEXT');
  ensureColumn(db, 'deliveries', 'collected_ref', 'TEXT');
  ensureColumn(db, 'deliveries', 'accepted_at', 'TEXT');
  ensureColumn(db, 'deliveries', 'picked_up_at', 'TEXT');
}
