import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { CategoryItem, Product, StoreProfile } from '@aurelia/shared';
import { api } from '../lib/api';

interface StoreContextValue {
  stores: StoreProfile[];
  activeStore: StoreProfile | null;
  products: Product[];
  categories: CategoryItem[];
  loading: boolean;
  catalogueLoading: boolean;
  error: string | null;
  setActiveStoreId: (id: string) => void;
  refreshStores: (selectId?: string) => Promise<void>;
  refreshProducts: () => Promise<void>;
  refreshCategories: () => Promise<void>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [stores, setStores] = useState<StoreProfile[]>([]);
  const [activeStoreId, setActiveStoreIdState] = useState<string>(
    () => localStorage.getItem('aurelia_active_store') || 'freshmart'
  );
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [catalogueLoading, setCatalogueLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Ignore responses from a previous store or an older refresh of this catalogue.
  const productRequest = useRef(0);
  const categoryRequest = useRef(0);
  const selectedStore = useRef(activeStoreId);
  const setActiveStoreId = useCallback((id: string) => {
    if (id !== selectedStore.current) {
      selectedStore.current = id;
      productRequest.current++;
      categoryRequest.current++;
      setCatalogueLoading(true);
      setProducts([]);
      setCategories([]);
      setError(null);
    }
    setActiveStoreIdState(id);
    localStorage.setItem('aurelia_active_store', id);
  }, []);

  const refreshStores = useCallback(
    async (selectId?: string) => {
      try {
        const { stores: list } = await api.getStores();
        setStores(list);
        if (selectId) {
          setActiveStoreId(selectId);
        } else if (list.length > 0 && !list.some((s) => s.id === activeStoreId)) {
          setActiveStoreId(list[0].id);
        }
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load stores');
      }
    },
    [activeStoreId, setActiveStoreId]
  );

  const activeStore = stores.find((s) => s.id === activeStoreId) ?? stores[0] ?? null;

  const refreshProducts = useCallback(async () => {
    if (!activeStore || activeStore.id !== selectedStore.current) return;
    const request = ++productRequest.current;
    setCatalogueLoading(true);
    try {
      const { products: list } = await api.getProducts({ storeId: activeStore.id });
      if (request !== productRequest.current) return;
      setProducts(list);
      setError(null);
    } catch (err) {
      if (request === productRequest.current) setError(err instanceof Error ? err.message : 'Failed to load products');
    } finally {
      if (request === productRequest.current) setCatalogueLoading(false);
    }
  }, [activeStore]);

  const refreshCategories = useCallback(async () => {
    if (!activeStore || activeStore.id !== selectedStore.current) return;
    const request = ++categoryRequest.current;
    try {
      const { categories: list } = await api.getCategories(activeStore.id);
      if (request === categoryRequest.current) setCategories(list);
    } catch {
      // keep existing categories
    }
  }, [activeStore]);

  useEffect(() => {
    setLoading(true);
    refreshStores().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeStore) {
      refreshProducts();
      refreshCategories();
    }
  }, [activeStore, refreshProducts, refreshCategories]);

  return (
    <StoreContext.Provider
      value={{
        stores,
        activeStore,
        products,
        categories,
        loading,
        catalogueLoading,
        error,
        setActiveStoreId,
        refreshStores,
        refreshProducts,
        refreshCategories,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
