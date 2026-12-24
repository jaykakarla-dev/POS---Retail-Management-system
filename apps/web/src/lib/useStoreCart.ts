import { useMemo, useSyncExternalStore, type SetStateAction } from 'react';
import { calculatePlywoodPricing, type Product } from '@aurelia/shared';

export interface CartEntry {
  product: Product;
  qty: number;
  dimensionSummary?: string;
}

type CartUpdate = SetStateAction<CartEntry[]>;
const cartChanged = 'aurelia:cart-change';
const memory = new Map<string, string | null>();

function subscribe(refresh: () => void) {
  window.addEventListener('storage', refresh);
  window.addEventListener(cartChanged, refresh);
  return () => {
    window.removeEventListener('storage', refresh);
    window.removeEventListener(cartChanged, refresh);
  };
}

// Keep snapshots as strings so React can compare them without parsing on every render.
export function storeCart(storeId: string | undefined, userId: string | undefined, products: Product[]) {
  const key = storeId && userId ? 'aurelia:cart:v1:' + JSON.stringify([storeId, userId]) : null;
  const catalog = new Map(products
    .filter(p => p.storeId === storeId && p.isActive)
    .map(p => [p.id, p]));

  function snapshot(): string | null {
    if (!key) return null;
    if (memory.has(key)) return memory.get(key) ?? null;
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function hydrate(raw: string | null): CartEntry[] {
    if (!key || !raw || !catalog.size) return [];
    let rows: unknown;
    try {
      rows = JSON.parse(raw);
    } catch {
      return [];
    }
    if (!Array.isArray(rows)) return [];

    const cart: CartEntry[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      const product = catalog.get(row?.id);
      if (!product || seen.has(product.id) || !Number.isFinite(row.qty)) continue;
      const qty = Math.min(row.qty, product.stockQty);
      if (!Number.isFinite(qty) || qty <= 0) continue;
      seen.add(product.id);
      cart.push({
        product, qty,
        dimensionSummary: product.dimensions ? calculatePlywoodPricing(product, qty).summary : undefined,
      });
    }
    return cart;
  }

  function setCart(update: CartUpdate) {
    if (!key) return;
    // Loading an empty catalogue must never erase a saved cart. An explicit []
    // from checkout remains valid even if the catalogue has since been reset.
    const clear = Array.isArray(update) && update.length === 0;
    if (!clear && !catalog.size) return;
    const entries = typeof update === 'function' ? update(hydrate(snapshot())) : update;
    const items = entries.flatMap(({ product, qty }) => {
      const current = catalog.get(product.id);
      if (!current || product.storeId !== storeId || !Number.isFinite(qty) || qty <= 0 || current.stockQty <= 0) return [];
      return [{ id: current.id, qty: Math.min(qty, current.stockQty) }];
    });
    if (entries.length && !items.length) return;
    const value = items.length ? JSON.stringify(items) : null;
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
      memory.delete(key);
    } catch {
      // Storage can be unavailable in private browsing or at quota.
      memory.set(key, value);
    }
    window.dispatchEvent(new Event(cartChanged));
  }

  return { snapshot, hydrate, setCart };
}

export function useStoreCart(storeId: string | undefined, userId: string | undefined, products: Product[]) {
  const source = useMemo(() => storeCart(storeId, userId, products), [storeId, userId, products]);
  const raw = useSyncExternalStore(subscribe, source.snapshot, () => null);
  const cart = useMemo(() => source.hydrate(raw), [source, raw]);
  return [cart, source.setCart] as const;
}
