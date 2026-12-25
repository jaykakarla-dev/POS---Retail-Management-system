import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createAureliaApp } from '../app.js';

const app = createAureliaApp({ dbPath: ':memory:' });
let api: string;

beforeAll(async () => {
  await new Promise<void>(resolve => app.server.listen(0, '127.0.0.1', resolve));
  api = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port + '/api/';
});
afterAll(async () => {
  app.hub.close();
  await new Promise<void>(resolve => app.server.close(() => resolve()));
  app.db.close();
});

async function login(identifier: string, password = 'customer123') {
  const result = await fetch(api + 'auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  expect(result.status).toBe(200);
  const { token } = await result.json() as { token: string };
  return { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' };
}

describe('Retail session boundaries', () => {
  it('protects credentials and throttles repeated failures without blocking other logins', async () => {
    const submit = (identifier: string, password: string) => fetch(api + 'auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, expectedRole: 'CUSTOMER' }),
    });
    for (let i = 0; i < 8; i++) expect((await submit('unknown@example.org', 'wrong')).status).toBe(401);
    const limited = await submit('UNKNOWN@example.org', 'wrong');
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0);
    const wrongRole = await submit('POS-01', '1234');
    expect(wrongRole.status).toBe(403);
    expect(wrongRole.headers.get('cache-control')).toBe('no-store');
    expect(await wrongRole.json()).not.toHaveProperty('token');
    await login('POS-01', '1234');
  });

  it('rejects short passwords for new customer accounts', async () => {
    const result = await fetch(api + 'auth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test User', email: 'example@example.org', phone: '1234567890', password: '1234' }),
    });
    expect(result.status).toBe(400);
    expect(await result.json()).toMatchObject({ error: expect.stringContaining('password') });
  });

  it('restricts history by account and store and invalidates a signed-out session', async () => {
    const headers = await login('ananya@aureliapos.io');
    const history = api + 'customer/history?storeId=';
    const response = await fetch(history + 'freshmart', { headers });
    expect(response.headers.get('cache-control')).toBe('no-store');
    const feed = await response.json() as { orders: {id: string}[], deliveries: { pickupOtp: string }[] };
    expect(feed.orders.map(o => o.id).sort()).toEqual(['ord-fm-live-002', 'ord-fm-long-001']);
    expect(feed.deliveries).toHaveLength(1);
    const profile = api + 'customer/history';
    expect((await fetch(profile)).status).toBe(401);
    expect(await (await fetch(profile, { headers })).json()).toEqual(feed);
    expect((await fetch(profile + '?storeId=', { headers })).status).toBe(400);
    expect(feed.deliveries[0].pickupOtp).toBe('');
    expect(await (await fetch(history + 'timbercraft', { headers })).json()).toEqual({ orders: [], deliveries: [] });
    expect((await fetch(api + 'orders/ord-fm-cod-004', { headers })).status).toBe(404);
    expect((await fetch(api + 'deliveries/del-003', { headers })).status).toBe(404);
    expect((await fetch(api + 'customers', { headers })).status).toBe(403);
    expect((await fetch(api + 'orders', { headers })).status).toBe(403);
    await fetch(api + 'auth/logout', { method: 'POST', headers });
    expect((await fetch(history + 'freshmart', { headers })).status).toBe(401);
  });

  it('limits assignments and delivery changes to the assigned driver', async () => {
    const headers = await login('RDR-02', '2222');
    expect((await fetch(api + 'deliveries?driverId=drv-01', { headers })).status).toBe(403);
    expect((await fetch(api + 'deliveries/del-003/accept', { headers, method: 'POST' })).status).toBe(404);
    expect((await fetch(api + 'deliveries/del-003/accept', { method: 'POST' })).status).toBe(401);
    expect((await fetch(api + 'deliveries/del-003/assign', { headers, method: 'POST' })).status).toBe(403);
  });

  it('rejects ineligible price changes and cross-store customer records', async () => {
    const payload = { storeId: 'freshmart', items: [{ productId: 'sample', qty: 1 }] };
    const customer = await login('ananya@aureliapos.io');
    const staff = await login('POS-01', '1234');
    const submit = (headers: HeadersInit, fields: object) => fetch(api + 'orders', {
      method: 'POST', headers, body: JSON.stringify({ ...payload, ...fields }),
    });
    expect((await submit(staff, {channel: 'WEB'})).status).toBe(403);
    expect((await submit(customer, {channel: 'POS'})).status).toBe(403);
    expect(await (await submit(customer, {channel: 'WEB', cartDiscount: 1})).json()).toMatchObject({
      error: expect.stringContaining('store prices'),
    });
    expect(await (await submit(staff, {channel: 'POS', customerId: 'cust-03'})).json()).toMatchObject({
      error: expect.stringContaining('active store'),
    });
  });
});
