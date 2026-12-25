import type {
  AuthUser,
  CategoryItem,
  Customer,
  DeliveryAssignment,
  DeliveryStatus,
  Driver,
  InventoryMovement,
  Order,
  OrderChannel,
  OrderItemInput,
  PaymentBreakdown,
  PaymentMethod,
  PosCustomerDisplayState,
  PosShift,
  Product,
  PurchaseOrder,
  RetailVertical,
  StockReportRow,
  StockReportSummary,
  StoreProfile,
  UserRole,
  Vendor,
} from '@aurelia/shared';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const staffRequest = /^\/api\/(vendors|purchase-orders|inventory|analytics)\b/.test(url) ||
    (init?.method && /^\/api\/(stores|categories|products|uploads)\b/.test(url));
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(staffRequest ? sessionHeaders('pos') : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

function sessionHeaders(slot: 'pos' | 'customer' | 'driver'): HeadersInit {
  try {
    const session = JSON.parse(localStorage.getItem('aurelia_auth_' + slot) || 'null');
    if (session?.token) return { Authorization: `Bearer ${session.token}` };
  } catch {
    // Treat corrupt or unavailable browser storage as signed out.
  }
  return {};
}

export const api = {
  // Auth
  registerCustomer: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    storeId?: string;
    address?: string;
  }) => request<{ token: string; user: AuthUser }>('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload: { identifier: string; password: string; expectedRole?: UserRole }) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  getMe: (token: string) =>
    request<{ user: AuthUser }>('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }),
  logout: (token: string) =>
    request<{ loggedOut: boolean }>('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),

  // Stores
  getStores: () => request<{ stores: StoreProfile[] }>('/api/stores'),
  createStore: (payload: {
    name: string;
    vertical: RetailVertical;
    tagline?: string;
    taxId?: string;
    licenseNo?: string;
    address: string;
    city?: string;
    phone: string;
    primaryColor?: string;
    accentColor?: string;
    receiptFooter?: string;
    receiptWidth?: '80mm' | '58mm';
    seedStarterCatalog?: boolean;
  }) => request<{ store: StoreProfile }>('/api/stores', { method: 'POST', body: JSON.stringify(payload) }),
  updateStore: (id: string, payload: Partial<StoreProfile>) =>
    request<{ store: StoreProfile }>(`/api/stores/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Products & Uploads
  getProducts: (params: { storeId?: string; category?: string; search?: string; lowStockOnly?: boolean }) => {
    const q = new URLSearchParams();
    if (params.storeId) q.set('storeId', params.storeId);
    if (params.category) q.set('category', params.category);
    if (params.search) q.set('search', params.search);
    if (params.lowStockOnly) q.set('lowStockOnly', 'true');
    return request<{ products: Product[] }>(`/api/products?${q.toString()}`);
  },
  createProduct: (payload: Partial<Product> & { storeId: string; sku: string; name: string; category: string; mrp: number; price: number }) =>
    request<{ product: Product }>('/api/products', { method: 'POST', body: JSON.stringify(payload) }),
  updateProduct: (id: string, payload: Partial<Product>) =>
    request<{ product: Product }>(`/api/products/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteProduct: (id: string) =>
    request<{ deleted: boolean }>(`/api/products/${id}`, { method: 'DELETE' }),
  bulkImportCsv: (storeId: string, csv: string) =>
    request<{ importedCount: number; errors: string[] }>('/api/products/bulk-csv', {
      method: 'POST',
      body: JSON.stringify({ storeId, csv }),
    }),
  uploadImage: async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return request<{ url: string; filename: string }>('/api/uploads', {
      method: 'POST',
      body: fd,
    });
  },

  getCustomerHistory: (storeId: string | null, token: string) =>
    request<{ orders: Order[]; deliveries: DeliveryAssignment[] }>(
      storeId === null ? '/api/customer/history' : `/api/customer/history?storeId=${encodeURIComponent(storeId)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    ),

  // Orders & POS
  getCustomers: (storeId?: string) =>
    request<{ customers: Customer[] }>(`/api/customers${storeId ? `?storeId=${encodeURIComponent(storeId)}` : ''}`, { headers: sessionHeaders('pos') }),
  createCustomer: (payload: {
    storeId: string;
    name: string;
    phone?: string;
    email?: string;
    address?: string;
    gstin?: string | null;
  }) => request<{ customer: Customer }>('/api/customers', { method: 'POST', headers: sessionHeaders('pos'), body: JSON.stringify(payload) }),
  getOrders: (storeId?: string) =>
    request<{ orders: Order[] }>(`/api/orders${storeId ? `?storeId=${encodeURIComponent(storeId)}` : ''}`, { headers: sessionHeaders('pos') }),
  getOrder: (id: string) => request<{ order: Order }>(`/api/orders/${id}`, { headers: sessionHeaders('customer') }),
  createOrder: (payload: {
    storeId: string;
    channel: OrderChannel;
    customerId?: string | null;
    customerName: string;
    customerPhone?: string;
    customerGstin?: string | null;
    deliveryAddress?: string | null;
    deliveryLat?: number | null;
    deliveryLng?: number | null;
    requiresDelivery?: boolean;
    cashierName?: string;
    registerId?: string;
    paymentMethod: PaymentMethod;
    paymentsBreakdown?: PaymentBreakdown | null;
    cartDiscount?: number;
    deliveryFee?: number;
    notes?: string;
    items: OrderItemInput[];
  }) => {
    return request<{ order: Order; deliveryId: string | null }>('/api/orders', {
      method: 'POST',
      headers: sessionHeaders(payload.channel === 'POS' ? 'pos' : 'customer'),
      body: JSON.stringify(payload),
    });
  },

  // Customer Display
  getCustomerDisplay: (storeId: string) =>
    request<{ display: PosCustomerDisplayState | null }>(`/api/customer-display/${storeId}`),
  syncCustomerDisplay: (storeId: string, state: PosCustomerDisplayState) =>
    request<{ synced: boolean }>(`/api/customer-display/${storeId}`, {
      headers: sessionHeaders('pos'),
      method: 'POST',
      body: JSON.stringify(state),
    }),

  // Shifts
  getShifts: (storeId: string) =>
    request<{ shifts: PosShift[] }>(`/api/shifts?storeId=${encodeURIComponent(storeId)}`, { headers: sessionHeaders('pos') }),
  openShift: (payload: { storeId: string; registerId: string; cashierName: string; openingCash: number }) =>
    request<{ shift: PosShift }>('/api/shifts/open', { method: 'POST', headers: sessionHeaders('pos'), body: JSON.stringify(payload) }),
  closeShift: (shiftId: string, actualCash: number) =>
    request<{ shift: PosShift }>(`/api/shifts/${shiftId}/close`, {
      headers: sessionHeaders('pos'),
      method: 'POST',
      body: JSON.stringify({ actualCash }),
    }),

  // Categories
  getCategories: (storeId?: string) =>
    request<{ categories: CategoryItem[] }>(
      `/api/categories${storeId ? `?storeId=${encodeURIComponent(storeId)}` : ''}`
    ),
  createCategory: (payload: { storeId: string; name: string; description?: string; color?: string }) =>
    request<{ category: CategoryItem }>('/api/categories', { method: 'POST', body: JSON.stringify(payload) }),
  updateCategory: (id: string, payload: { name: string; description?: string; color?: string }) =>
    request<{ updated: boolean; name: string }>(`/api/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteCategory: (id: string) =>
    request<{ deleted: boolean }>(`/api/categories/${id}`, { method: 'DELETE' }),

  // ERP: Vendors, POs, Inventory, Analytics
  getVendors: (storeId?: string) =>
    request<{ vendors: Vendor[] }>(`/api/vendors${storeId ? `?storeId=${encodeURIComponent(storeId)}` : ''}`),
  createVendor: (payload: { storeId: string; name: string; contactPerson: string; phone: string; email?: string; address?: string; gstin?: string }) =>
    request<{ vendor: Vendor }>('/api/vendors', { method: 'POST', body: JSON.stringify(payload) }),
  getPurchaseOrders: (storeId?: string) =>
    request<{ purchaseOrders: PurchaseOrder[] }>(
      `/api/purchase-orders${storeId ? `?storeId=${encodeURIComponent(storeId)}` : ''}`
    ),
  createPurchaseOrder: (payload: {
    storeId: string;
    vendorId: string;
    expectedDate?: string;
    notes?: string;
    items: Array<{ productId: string; orderedQty: number; unitCost: number }>;
  }) => request<{ purchaseOrder: PurchaseOrder }>('/api/purchase-orders', { method: 'POST', body: JSON.stringify(payload) }),
  receivePurchaseOrder: (poId: string, items?: Array<{ poItemId: string; receiveQty: number }>) =>
    request<{ purchaseOrder: PurchaseOrder }>(`/api/purchase-orders/${poId}/receive`, {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),
  getInventoryMovements: (storeId?: string) =>
    request<{ movements: InventoryMovement[] }>(
      `/api/inventory/movements${storeId ? `?storeId=${encodeURIComponent(storeId)}` : ''}`
    ),
  getInventoryReport: (storeId?: string) =>
    request<{ summary: StockReportSummary; rows: StockReportRow[] }>(
      `/api/inventory/report${storeId ? `?storeId=${encodeURIComponent(storeId)}` : ''}`
    ),
  adjustInventory: (payload: {
    storeId: string;
    productId: string;
    action?: 'STOCK_IN' | 'STOCK_OUT' | 'AUDIT_SET';
    deltaQty?: number;
    targetQty?: number;
    referenceId?: string;
    note: string;
  }) =>
    request<{ newStock: number; movement: InventoryMovement }>('/api/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getAnalytics: (storeId?: string) =>
    request<{
      kpis: {
        orderCount: number;
        totalRevenue: number;
        totalSavings: number;
        avgOrderValue: number;
        lowStockCount: number;
        productCount: number;
        inventoryValue: number;
        openPoCount: number;
        openPoValue: number;
        activeDeliveryCount: number;
      };
      byChannel: Array<{ channel: string; count: number; revenue: number }>;
      byPayment: Array<{ method: string; count: number; revenue: number }>;
    }>(`/api/analytics${storeId ? `?storeId=${encodeURIComponent(storeId)}` : ''}`),

  // Deliveries, Drivers & Rider Workflow
  getDrivers: (slot: 'driver' | 'pos' = 'pos') =>
    request<{ drivers: Driver[] }>('/api/drivers', { headers: sessionHeaders(slot) }),
  setDriverStatus: (driverId: string, isOnline: boolean) =>
    request<{ driver: Driver }>(`/api/drivers/${driverId}/status`, {
      headers: sessionHeaders('driver'),
      method: 'PATCH',
      body: JSON.stringify({ isOnline }),
    }),
  getDeliveries: (params?: { storeId?: string; driverId?: string; orderId?: string }) => {
    const q = new URLSearchParams();
    if (params?.storeId) q.set('storeId', params.storeId);
    if (params?.driverId) q.set('driverId', params.driverId);
    if (params?.orderId) q.set('orderId', params.orderId);
    return request<{ deliveries: DeliveryAssignment[] }>(`/api/deliveries?${q.toString()}`, { headers: sessionHeaders(params?.driverId ? 'driver' : 'pos') });
  },
  getDelivery: (idOrOrderId: string) =>
    request<{ delivery: DeliveryAssignment }>(`/api/deliveries/${encodeURIComponent(idOrOrderId)}`, { headers: sessionHeaders('customer') }),
  assignDeliveryDriver: (deliveryId: string, driverId: string) =>
    request<{ delivery: DeliveryAssignment }>(`/api/deliveries/${deliveryId}/assign`, {
      headers: sessionHeaders('pos'),
      method: 'POST',
      body: JSON.stringify({ driverId }),
    }),
  acceptDelivery: (deliveryId: string) =>
    request<{ delivery: DeliveryAssignment }>(`/api/deliveries/${deliveryId}/accept`, {
      headers: sessionHeaders('driver'),
      method: 'POST',
    }),
  confirmDeliveryPickup: (deliveryId: string, pickupOtp: string) =>
    request<{ delivery: DeliveryAssignment }>(`/api/deliveries/${deliveryId}/pickup`, {
      headers: sessionHeaders('driver'),
      method: 'POST',
      body: JSON.stringify({ pickupOtp, confirmedTaken: true }),
    }),
  updateDeliveryStatus: (deliveryId: string, status: DeliveryStatus) =>
    request<{ delivery: DeliveryAssignment }>(`/api/deliveries/${deliveryId}/status`, {
      headers: sessionHeaders('pos'),
      method: 'POST',
      body: JSON.stringify({ status }),
    }),
  postDeliveryGps: (
    deliveryId: string,
    coords: { lat: number; lng: number; accuracyMeters: number; speedKmh?: number; headingDeg?: number }
  ) =>
    request<{ accepted: boolean; reason?: string; delivery: DeliveryAssignment }>(
      `/api/deliveries/${deliveryId}/location`,
      { method: 'POST', headers: sessionHeaders('driver'), body: JSON.stringify(coords) }
    ),
  completeDelivery: (
    deliveryId: string,
    payload: {
      otpCode: string;
      podSignedBy: string;
      podNotes: string;
      collectedMethod?: 'CASH' | 'UPI' | 'PREPAID';
      collectedRef?: string;
    }
  ) =>
    request<{ delivery: DeliveryAssignment }>(`/api/deliveries/${deliveryId}/complete`, {
      headers: sessionHeaders('driver'),
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
