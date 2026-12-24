import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from '@aurelia/shared';
import { storeCart } from '../lib/useStoreCart';

const storage = new Map<string, string>();
const item = { storeId: 's', id: 'p', isActive: true, stockQty: 10, price: 100 } as Product;
const read = (cart: ReturnType<typeof storeCart>) => cart.hydrate(cart.snapshot());

beforeEach(() => {
  storage.clear();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('saved shopping carts', () => {
  it('stores IDs and quantities only and rehydrates with updated products', () => {
    const first = storeCart('s', 'alice', [item]);
    first.setCart([{ product: item, qty: 3, dimensionSummary: 'old' }]);
    first.setCart(prev => prev.map(row => ({ ...row, qty: row.qty + 1 })));
    expect([...storage.values()]).toEqual(['[{"id":"p","qty":4}]']);
    const fresh = { ...item, stockQty: 2, price: 260, dimensions: { lengthFt: 8, widthFt: 4 } };
    expect(read(storeCart('s', 'alice', [fresh]))).toEqual([
      { product: fresh, qty: 2, dimensionSummary: expect.stringContaining('64 sq.ft') },
    ]);
  });

  it('isolates account and store switches, delayed checkout and sign out', () => {
    const a = storeCart('s', 'alice', [item]);
    const b = storeCart('s', 'bob', [item]);
    const other = { ...item, storeId: 'other' };
    const c = storeCart('other', 'alice', [other]);
    a.setCart([{ product: item, qty: 1 }]);
    expect(read(b)).toEqual([]);
    expect(read(c)).toEqual([]);
    b.setCart([{ product: item, qty: 2 }]);
    c.setCart([{ product: other, qty: 3 }]);
    const guest = storeCart('s', undefined, [item]);
    guest.setCart([]);
    expect(read(guest)).toEqual([]);
    expect(read(storeCart('s', 'alice', [item]))[0].qty).toBe(1);
    a.setCart([]);
    expect(read(a)).toEqual([]);
    expect(read(b)[0].qty).toBe(2);
    expect(read(c)[0].qty).toBe(3);
  });

  it('does not overwrite the pending cart while products load or use stale inventory', () => {
    const original = storeCart('s', 'alice', [item]);
    original.setCart([{ product: item, qty: 6 }]);
    const loading = storeCart('s', 'alice', []);
    loading.setCart(prev => prev);
    expect(read(loading)).toEqual([]);
    for (const changed of [{ stockQty: 0 }, { isActive: false }, { storeId: 'other' }, { id: 'removed' }]) {
      expect(read(storeCart('s', 'alice', [{ ...item, ...changed }]))).toEqual([]);
    }
    expect(read(original)[0].qty).toBe(6);
  });

  it('ignores malformed snapshots, duplicates and invalid quantities', () => {
    const cart = storeCart('s', 'alice', [item]);
    for (const raw of ['{', '{}', '[null,42]', '[{"id":"p","qty":-1}]', '[{"id":"p","qty":"9"}]']) {
      expect(cart.hydrate(raw)).toEqual([]);
    }
    expect(cart.hydrate('[{"id":"p","qty":1},{"id":"p","qty":7}]')).toHaveLength(1);
  });
});
