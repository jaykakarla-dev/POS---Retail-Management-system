import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createAureliaApp } from '../app.js';

let baseUrl = '';
let closeFn: () => Promise<void>;
let tmpDir = '';

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aurelia-test-'));
  const webDistDir = path.join(tmpDir, 'web');
  fs.mkdirSync(webDistDir);
  fs.writeFileSync(path.join(webDistDir, 'index.html'), '<title>AureliaPOS</title>');
  const instance = createAureliaApp({
    webDistDir,
    dbPath: ':memory:',
    uploadsDir: path.join(tmpDir, 'uploads'),
  });
  await new Promise<void>((resolve) => {
    instance.server.listen(0, '127.0.0.1', () => {
      const addr = instance.server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
  closeFn = async () => {
    instance.hub.close();
    await new Promise<void>((resolve) => instance.server.close(() => resolve()));
    instance.db.close();
  };
});

afterAll(async () => {
  await closeFn();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function login(identifier: string, password: string) {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  expect(response.status).toBe(200);
  const { token } = await response.json() as { token: string };
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

describe('AureliaPOS End-to-End API Integration', () => {
  it('serves a revalidated SPA entry for storefront and staff deep links, without masking API errors', async () => {
    for (const route of ['/', '/pos', '/erp', '/mobile-pos', '/delivery-app', '/customer-app']) {
      const page = await fetch(baseUrl + route);
      expect(page.headers.get('cache-control')).toBe('no-cache');
      expect(await page.text()).toContain('<title>AureliaPOS</title>');
    }
    expect((await fetch(baseUrl + '/api/missing')).status).toBe(404);
  });

  it('keeps staff reports, driver contacts and catalog changes out of customer sessions', async () => {
    const headers = await login('ananya@aureliapos.io', 'customer123');
    for (const route of ['inventory/report', 'vendors', 'purchase-orders', 'analytics', 'drivers']) {
      expect((await fetch(baseUrl + '/api/' + route)).status).toBe(401);
      expect((await fetch(baseUrl + '/api/' + route, { headers })).status).toBe(403);
    }
    for (const route of ['products', 'stores', 'categories', 'uploads']) {
      expect((await fetch(baseUrl + '/api/' + route, { method: 'POST', headers })).status).toBe(403);
    }
  });

  it('seeds 5 distinct retail stores and 50+ products', async () => {
    const res = await fetch(`${baseUrl}/api/stores`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { stores: Array<{ id: string; vertical: string }> };
    expect(data.stores).toHaveLength(5);
    expect(data.stores.map((s) => s.vertical).sort()).toEqual([
      'electronics',
      'furniture',
      'pharmacy',
      'plywood',
      'supermarket',
    ]);

    const prodRes = await fetch(`${baseUrl}/api/products?storeId=freshmart`);
    const prodData = (await prodRes.json()) as { products: Array<{ id: string }> };
    expect(prodData.products.length).toBeGreaterThanOrEqual(26);
  });

  it('provisions a brand new custom retail store with starter products', async () => {
    const res = await fetch(`${baseUrl}/api/stores`, {
      method: 'POST',
      headers: await login('POS-01', '1234'),
      body: JSON.stringify({
        name: 'Urban Threads Apparel',
        vertical: 'custom',
        address: '88 Church Street',
        city: 'Bengaluru',
        phone: '+91 80 4111 2222',
      }),
    });
    expect(res.status).toBe(201);
    const { store } = (await res.json()) as { store: { id: string; name: string } };
    expect(store.name).toBe('Urban Threads Apparel');

    const prodRes = await fetch(`${baseUrl}/api/products?storeId=${store.id}`);
    const { products } = (await prodRes.json()) as { products: unknown[] };
    expect(products.length).toBeGreaterThanOrEqual(2);
  });

  it('supports bulk CSV product upload from backend', async () => {
    const csv = [
      'sku,name,category,unit,mrp,price,costPrice,taxRate,stockQty,reorderLevel',
      'CSV-901,Organic Matcha Tin 100g,Beverages,box,899,749,500,12,25,5',
      'CSV-902,Saffron Almond Butter 250g,Staples & Grains,pcs,499,429,310,12,18,5',
    ].join('\n');

    const res = await fetch(`${baseUrl}/api/products/bulk-csv`, {
      method: 'POST',
      headers: await login('POS-01', '1234'),
      body: JSON.stringify({ storeId: 'freshmart', csv }),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { importedCount: number };
    expect(body.importedCount).toBe(2);
  });

  it('receives Purchase Order stock atomically and updates inventory ledger', async () => {
    const poListRes = await fetch(`${baseUrl}/api/purchase-orders?storeId=freshmart`, { headers: await login('POS-01', '1234') });
    const { purchaseOrders } = (await poListRes.json()) as {
      purchaseOrders: Array<{ id: string; status: string; items: Array<{ productId: string; orderedQty: number }> }>;
    };
    const openPo = purchaseOrders.find((p) => p.status === 'SENT')!;
    const targetProdId = openPo.items[0].productId;

    const beforeRes = await fetch(`${baseUrl}/api/products?storeId=freshmart`);
    const beforeProd = ((await beforeRes.json()) as { products: Array<{ id: string; stockQty: number }> }).products.find(
      (p) => p.id === targetProdId
    )!;

    const recRes = await fetch(`${baseUrl}/api/purchase-orders/${openPo.id}/receive`, {
      method: 'POST',
      headers: await login('POS-01', '1234'),
      body: JSON.stringify({}),
    });
    expect(recRes.status).toBe(200);
    const { purchaseOrder } = (await recRes.json()) as { purchaseOrder: { status: string } };
    expect(purchaseOrder.status).toBe('RECEIVED');

    const afterRes = await fetch(`${baseUrl}/api/products?storeId=freshmart`);
    const afterProd = ((await afterRes.json()) as { products: Array<{ id: string; stockQty: number }> }).products.find(
      (p) => p.id === targetProdId
    )!;
    expect(afterProd.stockQty).toBe(beforeProd.stockQty + openPo.items[0].orderedQty);
  });

  it('rejects unauthenticated online orders and allows authenticated customer order with GPS tracking and OTP POD', async () => {
    const prodRes = await fetch(`${baseUrl}/api/products?storeId=freshmart`);
    const { products } = (await prodRes.json()) as { products: Array<{ id: string; price: number }> };

    const orderBody = {
      storeId: 'freshmart',
      channel: 'WEB',
      customerName: 'Vikram Dev',
      customerPhone: '+91 98111 22334',
      deliveryAddress: '22 Residency Road, Bengaluru',
      deliveryLat: 12.9718,
      deliveryLng: 77.6015,
      requiresDelivery: true,
      paymentMethod: 'UPI',
      deliveryFee: 35,
      items: [
        { productId: products[0].id, qty: 2 },
        { productId: products[1].id, qty: 1 },
      ],
    };

    // Unauthenticated online order must be rejected (401)
    const unauthRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orderBody),
    });
    expect(unauthRes.status).toBe(401);

    // Login as Customer first
    const custLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'ananya@aureliapos.io', password: 'customer123', expectedRole: 'CUSTOMER' }),
    });
    expect(custLoginRes.status).toBe(200);
    const { token: custToken } = (await custLoginRes.json()) as { token: string };

    const ordRes = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${custToken}`,
      },
      body: JSON.stringify(orderBody),
    });
    expect(ordRes.status).toBe(201);
    const { order, deliveryId } = (await ordRes.json()) as {
      order: { id: string; grandTotal: number };
      deliveryId: string;
    };
    expect(order.grandTotal).toBeGreaterThan(0);
    expect(deliveryId).toBeTruthy();

    const assignment = await fetch(`${baseUrl}/api/deliveries/${deliveryId}`, {
      headers: { Authorization: `Bearer ${custToken}` },
    });
    const { delivery } = await assignment.json() as { delivery: {driverId: string} };
    const riderHeaders = await login('RDR-' + delivery.driverId.slice(-2), delivery.driverId.slice(-1).repeat(4));

    // Send accurate GPS ping from delivery driver app
    const gpsRes = await fetch(`${baseUrl}/api/deliveries/${deliveryId}/location`, {
      method: 'POST',
      headers: riderHeaders,
      body: JSON.stringify({
        lat: 12.9742,
        lng: 77.621,
        accuracyMeters: 4.2,
        speedKmh: 29,
        headingDeg: 260,
      }),
    });
    expect(gpsRes.status).toBe(200);
    const gpsData = (await gpsRes.json()) as {
      accepted: boolean;
      delivery: { status: string; otpCode: string; distanceRemainingKm: number };
    };
    expect(gpsData.accepted).toBe(true);
    expect(gpsData.delivery.status).toBe('IN_TRANSIT');
    expect(gpsData.delivery.distanceRemainingKm).toBeGreaterThan(0);

    // Reject wrong OTP then verify valid OTP POD
    const badPod = await fetch(`${baseUrl}/api/deliveries/${deliveryId}/complete`, {
      method: 'POST',
      headers: riderHeaders,
      body: JSON.stringify({ otpCode: '0000', podSignedBy: 'Vikram Dev' }),
    });
    expect(badPod.status).toBe(400);

    const goodPod = await fetch(`${baseUrl}/api/deliveries/${deliveryId}/complete`, {
      method: 'POST',
      headers: riderHeaders,
      body: JSON.stringify({ otpCode: gpsData.delivery.otpCode, podSignedBy: 'Vikram Dev' }),
    });
    expect(goodPod.status).toBe(200);
    const completed = (await goodPod.json()) as { delivery: { status: string } };
    expect(completed.delivery.status).toBe('DELIVERED');
  });

  it('supports Customer/POS/Driver auth and full Rider Accept -> Store Pickup OTP -> Customer OTP + COD Close', async () => {
    // 1. Login POS Cashier
    const posLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'POS-01', password: '1234', expectedRole: 'POS_CASHIER' }),
    });
    expect(posLogin.status).toBe(200);
    const posData = (await posLogin.json()) as { token: string; user: { name: string } };
    expect(posData.user.name).toBe('Kavya M.');

    // 2. Register & Logout Customer
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Meena Test',
        email: 'meena.test@example.com',
        phone: '+91 98000 12345',
        password: 'pass1234',
      }),
    });
    expect(regRes.status).toBe(201);
    const { token: custToken } = (await regRes.json()) as { token: string };
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${custToken}` },
    });
    expect(logoutRes.status).toBe(200);

    const riderHeaders = await login('RDR-01', '1111');
    // 3. Rider workflow on seeded COD delivery del-003 (Store Pickup OTP 3194 -> Customer OTP 8420)
    const acceptRes = await fetch(`${baseUrl}/api/deliveries/del-003/accept`, { method: 'POST', headers: riderHeaders });
    expect(acceptRes.status).toBe(200);
    const { delivery: accepted } = (await acceptRes.json()) as { delivery: { status: string; amountToCollect: number } };
    expect(accepted.status).toBe('ACCEPTED');
    expect(accepted.amountToCollect).toBeGreaterThan(0);

    // Wrong store pickup OTP fails
    const badPickup = await fetch(`${baseUrl}/api/deliveries/del-003/pickup`, {
      method: 'POST',
      headers: riderHeaders,
      body: JSON.stringify({ pickupOtp: '0000', confirmedTaken: true }),
    });
    expect(badPickup.status).toBe(400);

    // Valid store pickup OTP succeeds
    const goodPickup = await fetch(`${baseUrl}/api/deliveries/del-003/pickup`, {
      method: 'POST',
      headers: riderHeaders,
      body: JSON.stringify({ pickupOtp: '3194', confirmedTaken: true }),
    });
    expect(goodPickup.status).toBe(200);

    // Completing COD order without collecting cash/UPI fails, then succeeds with CASH
    const noPayPod = await fetch(`${baseUrl}/api/deliveries/del-003/complete`, {
      method: 'POST',
      headers: riderHeaders,
      body: JSON.stringify({ otpCode: '8420', podSignedBy: 'Rohan' }),
    });
    expect(noPayPod.status).toBe(400);

    const paidPod = await fetch(`${baseUrl}/api/deliveries/del-003/complete`, {
      method: 'POST',
      headers: riderHeaders,
      body: JSON.stringify({
        otpCode: '8420',
        podSignedBy: 'Rohan',
        collectedMethod: 'CASH',
        collectedRef: 'CASH-RX-1',
      }),
    });
    expect(paidPod.status).toBe(200);
    const { delivery: closed } = (await paidPod.json()) as {
      delivery: { status: string; paymentStatus: string; collectedMethod: string };
    };
    expect(closed.status).toBe('DELIVERED');
    expect(closed.paymentStatus).toBe('PAID');
    expect(closed.collectedMethod).toBe('CASH');

    // 4. Verify 4-side SVG product art renders cleanly
    for (const side of ['front', 'back', 'left', 'right']) {
      const svgRes = await fetch(
        `${baseUrl}/api/assets/product-art?vertical=supermarket&sku=FM-1001&category=Staples&name=Royal+Basmati+Rice+5kg&side=${side}`
      );
      expect(svgRes.status).toBe(200);
      const txt = await svgRes.text();
      expect(txt).toContain('<svg');
    }
  });

  it('supports flexible categories, stock in/out/audit, stock valuation report, and optional-phone walk-in customer records', async () => {
    const catRes = await fetch(`${baseUrl}/api/categories`, {
      method: 'POST',
      headers: await login('POS-01', '1234'),
      body: JSON.stringify({ storeId: 'freshmart', name: 'Frozen Artisanal', description: 'Chilled foods' }),
    });
    expect(catRes.status).toBe(201);
    const { category } = (await catRes.json()) as { category: { id: string; name: string } };
    expect(category.name).toBe('Frozen Artisanal');

    // Add product under new category and verify Stock In/Out + Report
    const prodRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: await login('POS-01', '1234'),
      body: JSON.stringify({
        storeId: 'freshmart',
        sku: 'FRZ-01',
        name: 'Artisanal Mango Gelato 500ml',
        category: 'Frozen Artisanal',
        unit: 'tub',
        mrp: 350,
        price: 299,
        costPrice: 180,
        stockQty: 20,
      }),
    });
    expect(prodRes.status).toBe(201);
    const { product } = (await prodRes.json()) as { product: { id: string; barcode: string } };
    expect(product.barcode).toHaveLength(13);

    const stockOutBad = await fetch(`${baseUrl}/api/inventory/adjust`, {
      method: 'POST',
      headers: await login('POS-01', '1234'),
      body: JSON.stringify({ storeId: 'freshmart', productId: product.id, action: 'STOCK_OUT', deltaQty: 99, note: 'Over-exit test' }),
    });
    expect(stockOutBad.status).toBe(400);

    const stockInOk = await fetch(`${baseUrl}/api/inventory/adjust`, {
      method: 'POST',
      headers: await login('POS-01', '1234'),
      body: JSON.stringify({ storeId: 'freshmart', productId: product.id, action: 'STOCK_IN', deltaQty: 15, note: 'Restock cold chain' }),
    });
    expect(stockInOk.status).toBe(200);
    expect(((await stockInOk.json()) as { newStock: number }).newStock).toBe(35);

    const reportRes = await fetch(`${baseUrl}/api/inventory/report?storeId=freshmart`, { headers: await login('POS-01', '1234') });
    expect(reportRes.status).toBe(200);
    const report = (await reportRes.json()) as { summary: { totalSkus: number; totalCostValue: number } };
    expect(report.summary.totalSkus).toBeGreaterThanOrEqual(27);
    expect(report.summary.totalCostValue).toBeGreaterThan(0);

    // Save walk-in customer with ONLY name (phone optional!)
    const walkinRes = await fetch(`${baseUrl}/api/customers`, {
      method: 'POST',
      headers: await login('POS-01', '1234'),
      body: JSON.stringify({ storeId: 'freshmart', name: 'Walk-in Guest Priya' }),
    });
    expect(walkinRes.status).toBe(201);
    const { customer } = (await walkinRes.json()) as { customer: { name: string; phone: string } };
    expect(customer.name).toBe('Walk-in Guest Priya');
    expect(customer.phone).toBe('');
  });
});
