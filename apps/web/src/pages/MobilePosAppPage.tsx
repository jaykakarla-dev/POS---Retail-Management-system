import { catalogueFilters } from '../lib/catalogue';
import './register.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Barcode,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  LogOut,
  Minus,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  ScanLine,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  Customer,
  Order,
  OrderItemInput,
  PaymentMethod,
  Product,
} from '@aurelia/shared';
import { calculateLineItem, round2 } from '@aurelia/shared';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { api } from '../lib/api';
import { useRealtimeChannel } from '../hooks/useRealtime';
import { PosLoginGate } from '../components/auth/AuthPanels';
import { BarcodeLabelPrintModal } from '../components/barcodes/BarcodeLabelPrintModal';
import { BarcodeScannerModal } from '../components/barcodes/BarcodeScannerModal';
import { BrandMark, SplashScreen } from '../components/brand/AureliaBrand';
import { PrintBillModal } from '../components/print/PrintModal';
import { formatMoney } from '../components/print/ThermalReceipt';
import { ProductDetailModal } from '../components/products/ProductDetailModal';

type MobilePosTab = 'scan' | 'catalog' | 'customers' | 'bills';

export const MobilePosAppPage: React.FC = () => {
  const { activeStore } = useStore();
  const { posSession } = useAuth();
  if (!posSession) return <PosLoginGate title="Mobile Ordering & Barcode POS Login" />;
  return <Handheld key={activeStore?.id + ':' + posSession?.user.id} />;
};

const Handheld: React.FC = () => {
  const {
    stores,
    activeStore,
    products,
    categories: storeCategories,
    setActiveStoreId,
    refreshProducts,
  } = useStore();
  const { posSession, logoutRole } = useAuth();

  const [showSplash, setShowSplash] = useState(true);
  const [tab, setTab] = useState<MobilePosTab>('scan');
  const [search, setSearch] = useState('');
  const [quickBarcode, setQuickBarcode] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [scannerOpen, setScannerOpen] = useState(false);

  const [cart, setCart] = useState<Array<{ product: Product; qty: number }>>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  // Walk-in or Selected Customer Record (Name required to save; Mobile Number optional)
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [walkinName, setWalkinName] = useState('');
  const [walkinPhone, setWalkinPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');

  // Standalone Customer Directory Quick-Add
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustAddress, setNewCustAddress] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');

  // Status & Modals
  const [submitting, setSubmitting] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [printLabelProduct, setPrintLabelProduct] = useState<Product | null | undefined>(undefined);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);

  const quickInputRef = useRef<HTMLInputElement | null>(null);

  async function loadMobilePosData(storeId: string) {
    try {
      const [custRes, ordRes] = await Promise.all([
        api.getCustomers(storeId),
        api.getOrders(storeId),
      ]);
      setCustomers(custRes.customers);
      setOrders(ordRes.orders);
    } catch {
      // ignore transient network errors on background refresh
    }
  }

  useEffect(() => {
    if (activeStore) {
      loadMobilePosData(activeStore.id);
    }
  }, [activeStore]);

  useRealtimeChannel(
    activeStore ? [`store:${activeStore.id}`] : [],
    (msg) => {
      if (!activeStore) return;
      if (msg.type === 'order:created' || msg.type === 'po:received') {
        loadMobilePosData(activeStore.id);
        refreshProducts();
      }
    }
  );

  function showBanner(msg: string) {
    setErrorMsg(null);
    setToast(msg);
  }

  const categories = useMemo(() => catalogueFilters(storeCategories, products), [storeCategories, products]);

  const filteredProducts = useMemo(() => {
    const q = tab === 'catalog' ? search.trim().toLowerCase() : '';
    return products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, search, tab]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    let grandTotal = 0;
    let totalCount = 0;
    for (const line of cart) {
      const calc = calculateLineItem({
        mrp: line.product.mrp,
        unitPrice: line.product.price,
        qty: line.qty,
        taxRate: line.product.taxRate,
      });
      subtotal = round2(subtotal + calc.taxableValue);
      taxTotal = round2(taxTotal + calc.taxAmt);
      grandTotal = round2(grandTotal + calc.lineTotal);
      totalCount += line.qty;
    }
    return { subtotal, taxTotal, grandTotal, totalCount };
  }, [cart]);

  if (!activeStore) {
    return <div className="p-8 text-center text-slate-500">Loading store profile...</div>;
  }

  if (!posSession) {
    return <PosLoginGate title="Mobile Ordering & Barcode POS Login" />;
  }

  const cur = activeStore.currencySymbol || '₹';

  function addProductToBill(product: Product, qty = 1) {
    const current = cart.find(c => c.product.id === product.id)?.qty ?? 0;
    if (current + qty > product.stockQty) {
      setErrorMsg(`Only ${product.stockQty} ${product.unit} available for ${product.name}.`);
      return;
    }
    setErrorMsg(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, qty: Math.min(product.stockQty, c.qty + qty) } : c
        );
      }
      return [{ product, qty }, ...prev];
    });
    showBanner(`Added ${product.name}`);
  }

  function handleQuickBarcodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    const code = quickBarcode.trim().toLowerCase();
    if (!code) return;
    const match = products.find(
      (p) =>
        p.barcode.toLowerCase() === code ||
        p.sku.toLowerCase() === code ||
        p.name.toLowerCase() === code
    );
    if (!match) {
      setErrorMsg(`No product found for barcode/SKU "${quickBarcode.trim()}"`);
      return;
    }
    addProductToBill(match);
    setQuickBarcode('');
    quickInputRef.current?.focus();
  }

  async function saveWalkinToRecords() {
    if (!activeStore) return;
    const trimmedName = walkinName.trim();
    if (!trimmedName) {
      setErrorMsg('Enter customer name to save record (mobile number is optional).');
      return;
    }
    setSavingCustomer(true);
    setErrorMsg(null);
    try {
      const { customer } = await api.createCustomer({
        storeId: activeStore.id,
        name: trimmedName,
        phone: walkinPhone.trim() || undefined,
      });
      setSelectedCustomerId(customer.id);
      await loadMobilePosData(activeStore.id);
      showBanner(
        customer.phone
          ? `Saved customer record: ${customer.name} (${customer.phone})`
          : `Saved walk-in record: ${customer.name}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save customer record');
    } finally {
      setSavingCustomer(false);
    }
  }

  async function handleDirectoryCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStore || !newCustName.trim()) return;
    setSavingCustomer(true);
    setErrorMsg(null);
    try {
      const { customer } = await api.createCustomer({
        storeId: activeStore.id,
        name: newCustName.trim(),
        phone: newCustPhone.trim() || undefined,
        address: newCustAddress.trim() || undefined,
      });
      setNewCustName('');
      setNewCustPhone('');
      setNewCustAddress('');
      await loadMobilePosData(activeStore.id);
      showBanner(`Customer "${customer.name}" added to store directory.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save customer');
    } finally {
      setSavingCustomer(false);
    }
  }

  async function handleCheckoutAndPrint() {
    if (!activeStore || cart.length === 0 || !posSession) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const items: OrderItemInput[] = cart.map((c) => ({
        productId: c.product.id,
        qty: c.qty,
      }));
      const finalName = walkinName.trim() || 'Walk-in Customer';
      const finalPhone = walkinPhone.trim();
      const { order } = await api.createOrder({
        storeId: activeStore.id,
        channel: 'POS',
        customerId: selectedCustomerId,
        customerName: finalName,
        customerPhone: finalPhone || undefined,
        cashierName: posSession.user.name,
        registerId: 'MOB-POS-01',
        paymentMethod,
        notes: 'Mobile Ordering & Barcode POS Checkout',
        items,
      });
      setCart([]);
      setSelectedCustomerId(null);
      setWalkinName('');
      setWalkinPhone('');
      setPrintOrder(order);
      showBanner(`Bill ${order.orderNumber} completed & ready to print!`);
      await Promise.all([refreshProducts(), loadMobilePosData(activeStore.id)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Mobile POS checkout failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="handheld-register">
      {showSplash && (
        <SplashScreen
          variant="pos"
          durationMs={750}
          onFinish={() => setShowSplash(false)}
        />
      )}

      {/* Handheld Mobile POS App Frame */}
      <div className="handheld-frame">
        {/* App Top Header */}
        <header className="bg-emerald-950 text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark variant="pos" size={32} />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                <ScanLine className="w-3 h-3" />
                Mobile POS · {posSession.user.name}
              </div>
              <select
                value={activeStore.id}
                onChange={(e) => {
                  if (cart.length && !window.confirm('Changing stores clears the current bill. Continue?')) return;
                  setCart([]);
                  setActiveStoreId(e.target.value);
                }}
                aria-label="Select Store"
                className="bg-transparent font-heading font-bold text-sm text-white focus:outline-none truncate max-w-[185px]"
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id} className="text-slate-900">
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowSplash(true)}
              title="Replay App Splash"
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => logoutRole('pos')}
              title="POS Staff Logout"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-red-600/80 text-[11px] font-semibold cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              Logout
            </button>
          </div>
        </header>

        {/* Inline Status Banners */}
        {(toast || errorMsg) && (
          <div role={errorMsg ? "alert" : "status"} className="px-3 pt-2 shrink-0">
            {errorMsg ? (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-1.5 text-[11px] font-semibold text-red-800 flex items-center justify-between gap-2">
                <span>{errorMsg}</span>
                <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
                  ×
                </button>
              </div>
            ) : (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-semibold text-emerald-900 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="truncate">{toast}</span>
              </div>
            )}
          </div>
        )}

        {/* Scrollable Screen Content */}
        <div key={tab} className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3.5 space-y-3">
          {tab === 'scan' && (
            <>
              {/* Hero Barcode Scan Action */}
              <div className="rounded-2xl bg-gradient-to-br from-emerald-800 to-slate-900 text-white p-3.5 space-y-2.5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-300 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      Quick entry
                    </div>
                    <h2 className="font-heading font-bold text-sm mt-0.5">
                      Scan to bill
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer shadow-xs shrink-0"
                  >
                    <ScanLine className="w-4 h-4" />
                    Camera Scan
                  </button>
                </div>

                <form onSubmit={handleQuickBarcodeSubmit} className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Barcode className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      ref={quickInputRef}
                      value={quickBarcode}
                      onChange={(e) => setQuickBarcode(e.target.value)}
                      placeholder="Scan or enter barcode / SKU..."
                      aria-label="Enter barcode or SKU"
                      className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-white text-slate-900 text-xs font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
                  >
                    Add
                  </button>
                </form>
              </div>

              {/* Walk-in Customer Details (Name + Optional Mobile Number) */}
              <details className="walkin-details bg-white rounded-2xl border border-slate-200 px-3">
                <summary className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700">
                  <Users size={16} className="text-emerald-700" />
                  <span className="truncate">{walkinName || 'Walk-in customer'}</span>
                  <span className="ml-auto text-emerald-800">{selectedCustomerId ? 'Saved' : 'Details'}</span>
                  <ChevronDown size={15} />
                </summary>
                <div className="space-y-2 pb-3">
                {customers.length > 0 && (
                  <select
                    value={selectedCustomerId ?? ''}
                    onChange={(e) => {
                      const picked = customers.find((c) => c.id === e.target.value);
                      if (picked) {
                        setSelectedCustomerId(picked.id);
                        setWalkinName(picked.name);
                        setWalkinPhone(picked.phone);
                      } else {
                        setSelectedCustomerId(null);
                        setWalkinName('');
                        setWalkinPhone('');
                      }
                    }}
                    aria-label="Select existing customer"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs"
                  >
                    <option value="">-- New Walk-in Customer --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.phone ? ` · ${c.phone}` : ' (Walk-in · Name only)'}
                      </option>
                    ))}
                  </select>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    value={walkinName}
                    onChange={(e) => {
                      setSelectedCustomerId(null);
                      setWalkinName(e.target.value);
                    }}
                    placeholder="Customer Name"
                    aria-label="Walk-in Customer Name"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                  <input
                    value={walkinPhone}
                    onChange={(e) => { setSelectedCustomerId(null); setWalkinPhone(e.target.value); }}
                    placeholder="Mobile (optional)"
                    aria-label="Walk-in Mobile Optional"
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-500">
                    Save name only or name + mobile to keep records.
                  </span>
                  <button
                    type="button"
                    disabled={savingCustomer || !walkinName.trim() || !!selectedCustomerId}
                    onClick={saveWalkinToRecords}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-[10.5px] font-bold cursor-pointer shrink-0"
                  >
                    <UserPlus className="w-3 h-3" />
                    Save Record
                  </button>
                </div>
                </div>
              </details>

              {/* Active Bill Cart Items */}
              <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-heading font-bold text-xs uppercase tracking-wider text-slate-700">
                    Current bill ({totals.totalCount} {totals.totalCount === 1 ? 'item' : 'items'})
                  </h3>
                  {cart.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCart([])}
                      className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                    >
                      Clear Bill
                    </button>
                  )}
                </div>

                {cart.length === 0 ? (
                  <div className="py-5 text-center text-xs text-slate-400">
                    Scan any barcode or tap a product below to start billing.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-48 overflow-y-auto custom-scrollbar">
                    {cart.map((c) => {
                      const line = calculateLineItem({
                        mrp: c.product.mrp,
                        unitPrice: c.product.price,
                        qty: c.qty,
                        taxRate: c.product.taxRate,
                      });
                      return (
                        <div
                          key={c.product.id}
                          className="py-2 flex flex-col gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">
                              {c.product.name}
                            </div>
                            <div className="text-[10.5px] font-mono text-slate-500">
                              {formatMoney(c.product.price, cur)} × {c.qty} · {c.product.barcode}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 justify-between">
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev
                                    .map((i) =>
                                      i.product.id === c.product.id ? { ...i, qty: i.qty - 1 } : i
                                    )
                                    .filter((i) => i.qty > 0)
                                )
                              }
                              aria-label={`Decrease ${c.product.name}`}
                              className="w-6 h-6 rounded bg-slate-100 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="font-mono font-bold w-5 text-center">{c.qty}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.map((i) =>
                                    i.product.id === c.product.id ? { ...i, qty: Math.min(i.product.stockQty, i.qty + 1) } : i
                                  )
                                )
                              }
                              aria-label={`Increase ${c.product.name}`}
                              disabled={c.qty >= c.product.stockQty}
                              className="w-6 h-6 rounded bg-emerald-100 text-emerald-900 flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                            <span className="font-mono font-bold text-slate-900 w-16 text-right">
                              {formatMoney(line.lineTotal, cur)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.filter((i) => i.product.id !== c.product.id)
                                )
                              }
                              aria-label={`Remove ${c.product.name}`}
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {cart.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 space-y-2.5 text-xs">
                    <div className="flex justify-between text-slate-500">
                      <span>Subtotal + GST</span>
                      <span className="font-mono">
                        {formatMoney(totals.subtotal, cur)} + {formatMoney(totals.taxTotal, cur)}
                      </span>
                    </div>
                    <div className="flex justify-between font-heading font-extrabold text-base text-slate-900">
                      <span>Net Payable</span>
                      <span className="font-mono text-emerald-800">
                        {formatMoney(totals.grandTotal, cur)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(['CASH', 'UPI', 'CARD'] as PaymentMethod[]).map((method) => (
                        <button
                          key={method}
                          type="button"
                          aria-pressed={paymentMethod === method}
                          onClick={() => setPaymentMethod(method)}
                          className={`py-1.5 rounded-lg font-bold border text-[11px] cursor-pointer ${
                            paymentMethod === method
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {method}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleCheckoutAndPrint}
                      className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                    >
                      <CreditCard className="w-4 h-4" />
                      {submitting
                        ? 'Completing Bill...'
                        : `Bill & Print (${formatMoney(totals.grandTotal, cur)})`}
                    </button>
                  </div>
                )}
              </div>

              {/* Quick Tap Shelf (Grouped by Category) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Quick picks
                  </span>
                  <span className="text-[11px] text-slate-400">{filteredProducts.length} SKUs</span>
                </div>
                <div className="flex gap-1.5 pb-1 overflow-x-auto custom-scrollbar">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                        selectedCategory === cat
                          ? 'bg-emerald-700 text-white'
                          : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {filteredProducts.slice(0, 8).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addProductToBill(p)}
                      className="bg-white rounded-xl border border-slate-200 hover:border-emerald-500 p-2 text-left transition cursor-pointer"
                    >
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className="w-full h-20 object-cover rounded-lg bg-slate-100 mb-1.5"
                      />
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        {p.barcode}
                      </div>
                      <div className="font-semibold text-xs text-slate-900 line-clamp-1 mt-0.5">
                        {p.name}
                      </div>
                      <div className="flex items-center justify-between mt-1.5">
                        <span className="font-mono font-bold text-xs text-emerald-800">
                          {formatMoney(p.price, cur)}
                        </span>
                        <span className="text-[10px] text-slate-500">{p.stockQty} left</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'catalog' && (
            <div className="space-y-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-label="Search catalog"
                  placeholder="Search catalog by name, barcode or SKU..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                />
              </div>
              <div className="flex gap-1.5 pb-1 overflow-x-auto custom-scrollbar">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="space-y-2">
                {filteredProducts.length === 0 && (
                  <button type="button" className="w-full text-center text-sm text-emerald-800" onClick={() => { setSelectedCategory('All'); setSearch(''); }}>No matches · Reset filters</button>
                )}
                {filteredProducts.map((p) => (
                  <div
                    key={p.id}
                    className="bg-white rounded-xl border border-slate-200 p-2.5 flex items-center gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => setDetailProduct(p)}
                      title={`View 4 photos of ${p.name}`}
                      className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className="w-12 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-xs text-slate-900 line-clamp-2">{p.name}</div>
                        <div className="text-[10.5px] font-mono text-slate-500">
                          {p.category} · 4 Photos · {p.stockQty} {p.unit}
                        </div>
                        <div className="font-mono font-bold text-xs text-emerald-800 mt-0.5">
                          {formatMoney(p.price, cur)}
                        </div>
                      </div>
                    </button>
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          addProductToBill(p);
                          setTab('scan');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        + Bill
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintLabelProduct(p)}
                        className="px-2 py-1 rounded-lg bg-slate-100 text-slate-700 text-[10px] font-semibold cursor-pointer"
                      >
                        Sticker
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'customers' && (
            <div className="space-y-3">
              <form
                onSubmit={handleDirectoryCreateCustomer}
                className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5 text-xs"
              >
                <div className="font-heading font-bold text-sm text-slate-900 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-emerald-700" />
                  Add Customer Record (Mobile Optional)
                </div>
                <p className="text-[11px] text-slate-500">
                  Save walk-in customers with Name + Mobile, or Name alone for fast record keeping.
                </p>
                <input
                  required
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="Customer Name (Required)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <input
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  placeholder="Mobile Number (Optional)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
                <input
                  value={newCustAddress}
                  onChange={(e) => setNewCustAddress(e.target.value)}
                  placeholder="Address / Notes (Optional)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
                <button
                  type="submit"
                  disabled={savingCustomer}
                  className="w-full py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                >
                  {savingCustomer ? 'Saving...' : 'Save Customer Record'}
                </button>
              </form>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Filter saved customers..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                />
              </div>

              <div className="space-y-2">
                {filteredCustomers.map((c) => (
                  <div
                    key={c.id}
                    className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{c.name}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {c.phone || 'Walk-in · No Mobile'} · {c.loyaltyPoints} pts
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCustomerId(c.id);
                        setWalkinName(c.name);
                        setWalkinPhone(c.phone);
                        setTab('scan');
                        showBanner(`Selected ${c.name} for billing`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      Bill Now
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'bills' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-heading font-bold text-sm text-slate-900">
                  Recent Store Bills ({orders.length})
                </h2>
                <button
                  type="button"
                  onClick={() => loadMobilePosData(activeStore.id)}
                  className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  Refresh
                </button>
              </div>
              {orders.map((o) => (
                <div
                  key={o.id}
                  className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-mono font-bold text-slate-900">{o.orderNumber}</div>
                    <div className="text-[11px] text-slate-500">
                      {o.customerName}
                      {o.customerPhone ? ` · ${o.customerPhone}` : ''} · {o.paymentMethod}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-emerald-800">
                      {formatMoney(o.grandTotal, cur)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPrintOrder(o)}
                      title="Print Bill"
                      className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* App Bottom Navigation */}
        <nav className="bg-white border-t border-slate-200 grid grid-cols-4 py-1.5 shrink-0">
          {[
            { id: 'scan' as MobilePosTab, label: 'Scan & Bill', icon: ScanLine },
            { id: 'catalog' as MobilePosTab, label: 'Catalog', icon: ShoppingBag },
            { id: 'customers' as MobilePosTab, label: 'Customers', icon: Users },
            { id: 'bills' as MobilePosTab, label: 'Bills', icon: Receipt },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => { setTab(item.id); setToast(null); setErrorMsg(null); }}
                className={`flex flex-col items-center justify-center py-1 text-[10px] font-bold cursor-pointer ${
                  active ? 'text-emerald-700' : 'text-slate-400'
                }`}
              >
                <div className="relative">
                  <Icon className="w-4 h-4" />
                  {item.id === 'scan' && totals.totalCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 bg-orange-600 text-white rounded-full text-[9px] w-4 h-4 flex items-center justify-center">
                      {totals.totalCount}
                    </span>
                  )}
                </div>
                <span className="mt-0.5">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {scannerOpen && (
        <BarcodeScannerModal
          products={products}
          title="Scan Barcode to Mobile Bill"
          subtitle="Scan camera barcode, USB/Bluetooth scanner, or tap a SKU to add it directly to your bill."
          onScanMatched={(matched) => {
            addProductToBill(matched);
            setScannerOpen(false);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}

      {printOrder && (
        <PrintBillModal
          order={printOrder}
          store={activeStore}
          onClose={() => setPrintOrder(null)}
        />
      )}

      {printLabelProduct !== undefined && (
        <BarcodeLabelPrintModal
          products={products}
          store={activeStore}
          initialProduct={printLabelProduct}
          onClose={() => setPrintLabelProduct(undefined)}
        />
      )}

      {detailProduct && (
        <ProductDetailModal
          product={detailProduct}
          store={activeStore}
          onAddToCart={(prod, qty) => {
            addProductToBill(prod, qty);
          }}
          onClose={() => setDetailProduct(null)}
        />
      )}
    </div>
  );
};
