import http from 'node:http';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import cors from 'cors';
import express from 'express';
import { createDatabase } from './db/database.js';
import { seedInitialData } from './db/seed.js';
import { createAuthRouter, requireRole } from './routes/auth.js';
import { createDeliveriesRouter } from './routes/deliveries.js';
import { createErpRouter } from './routes/erp.js';
import { createOrdersRouter } from './routes/orders.js';
import { createProductsRouter } from './routes/products.js';
import { createStoresRouter } from './routes/stores.js';
import { RealtimeHub } from './ws/hub.js';

export interface AppInstance {
  app: express.Express;
  server: http.Server;
  db: DatabaseSync;
  hub: RealtimeHub;
}

export function createAureliaApp(options?: {
  dbPath?: string;
  uploadsDir?: string;
  webDistDir?: string;
}): AppInstance {
  const db = createDatabase(options?.dbPath);
  seedInitialData(db);

  const uploadsDir =
    options?.uploadsDir ?? path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });

  const app = express();
  const server = http.createServer(app);
  const hub = new RealtimeHub(server);

  app.use(cors());
  app.use(express.json({ limit: '5mb' }));
  app.use('/uploads', express.static(uploadsDir, {
    setHeaders(res) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    },
  }));

  app.get('/api/health', (_req, res) => {
    const storeCount = (db.prepare('SELECT COUNT(*) as c FROM stores').get() as { c: number }).c;
    const productCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number }).c;
    res.json({
      status: 'ok',
      service: 'AureliaPOS Retail OS API',
      stores: storeCount,
      products: productCount,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', createAuthRouter(db));
  const staff = requireRole(db, 'POS_CASHIER', 'STORE_MANAGER');
  app.use(['/api/vendors', '/api/purchase-orders', '/api/inventory', '/api/analytics'], staff);
  app.use(['/api/stores', '/api/categories', '/api/products', '/api/uploads'], (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    return staff(req, res, next);
  });
  app.use('/api/stores', createStoresRouter(db));
  app.use('/api', createProductsRouter(db, uploadsDir));
  app.use('/api', createErpRouter(db, hub));
  app.use('/api', createOrdersRouter(db, hub));
  app.use('/api', createDeliveriesRouter(db, hub));

  // Serve built frontend in production / standalone build mode
  const webDist =
    options?.webDistDir ?? fileURLToPath(new URL('../../web/dist/', import.meta.url));
  if (fs.existsSync(webDist)) {
    app.use(express.static(webDist, {
      setHeaders(res, filename) {
        if (filename.endsWith('index.html') || filename.endsWith('sw.js')) res.setHeader('Cache-Control', 'no-cache');
      },
    }));
    app.get(/^(?!\/api|\/uploads|\/ws).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  return { app, server, db, hub };
}
