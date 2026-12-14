import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Grid,
  Home,
  Images,
  LogIn,
  LogOut,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Printer,
  RotateCcw,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  User,
} from 'lucide-react';
import type { DeliveryAssignment, Order, Product } from '@aurelia/shared';
import { calculateLineItem, round2 } from '@aurelia/shared';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { api } from '../lib/api';
import { useRealtimeChannel } from '../hooks/useRealtime';
import { CustomerAuthModal } from '../components/auth/AuthPanels';
import { BrandMark, SplashScreen } from '../components/brand/AureliaBrand';
import { LiveGpsMap } from '../components/maps/LiveGpsMap';
import { PrintBillModal } from '../components/print/PrintModal';
import { formatMoney } from '../components/print/ThermalReceipt';
import { QrSvg } from '../components/print/BarcodeSvg';
import { ProductDetailModal } from '../components/products/ProductDetailModal';

type AppTab = 'home' | 'browse' | 'cart' | 'track' | 'wallet';

export const CustomerAppPage: React.FC = () => {
  const { stores, activeStore, products, categories: storeCategories, setActiveStoreId, refreshProducts } = useStore();
  const { customerSession, logoutRole } = useAuth();
  const [showSplash, setShowSplash] = useState(true);
  const [tab, setTab] = useState<AppTab>('home');
  const [browseCategory, setBrowseCategory] = useState('All');
  const [cart, setCart] = useState<Array<{ product: Product; qty: number }>>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryAssignment[]>([]);
  const [activeDelivery, setActiveDelivery] = useState<DeliveryAssignment | null>(null);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authPrompt, setAuthPrompt] = useState<string | null>(null);
  const [pendingAdd, setPendingAdd] = useState<{ product: Product; qty: number } | null>(null);

  const [customerName, setCustomerName] = useState(() => customerSession?.user.name ?? 'Ananya Sharma');
  const [customerPhone, setCustomerPhone] = useState(() => customerSession?.user.phone ?? '+91 98450 11223');
  const [address, setAddress] = useState('14 HAL 3rd Stage, Domlur, Bengaluru');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'COD'>('UPI');
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    if (customerSession) {
      setCustomerName(customerSession.user.name);
      setCustomerPhone(customerSession.user.phone);
    }
  }, [customerSession]);

  async function refreshCustomerFeed(storeId: string) {
    const [o, d] = await Promise.all([
      api.getOrders(storeId),
      api.getDeliveries({ storeId }),
    ]);
    setOrders(o.orders);
    setDeliveries(d.deliveries);
    if (d.deliveries[0]) {
      setActiveDelivery((prev) =>
        prev ? d.deliveries.find((x) => x.id === prev.id) ?? d.deliveries[0] : d.deliveries[0]
      );
    } else {
      setActiveDelivery(null);
    }
  }

  useEffect(() => {
    if (activeStore) {
      refreshCustomerFeed(activeStore.id).catch(() => {});
    }
  }, [activeStore]);

  useRealtimeChannel(
    [
      activeStore ? `store:${activeStore.id}` : '',
      activeDelivery ? `delivery:${activeDelivery.id}` : '',
    ].filter(Boolean),
    (msg) => {
      if ((msg.type === 'delivery:gps' || msg.type === 'delivery:updated') && msg.payload) {
        const d = msg.payload as DeliveryAssignment;
        setDeliveries((prev) => prev.map((item) => (item.id === d.id ? d : item)));
        setActiveDelivery((prev) => (prev && prev.id === d.id ? d : prev));
      }
    }
  );

  const browseCategories = useMemo(() => {
    const names = new Set<string>(['All', ...storeCategories.map((c) => c.name)]);
    for (const p of products) names.add(p.category);
    return Array.from(names);
  }, [storeCategories, products]);

  const browseProducts = useMemo(
    () => (browseCategory === 'All' ? products : products.filter((p) => p.category === browseCategory)),
    [products, browseCategory]
  );

  const cartSummary = useMemo(() => {
    let total = 0;
    let count = 0;
    for (const c of cart) {
      const calc = calculateLineItem({
        mrp: c.product.mrp,
        unitPrice: c.product.price,
        qty: c.qty,
        taxRate: c.product.taxRate,
      });
      total = round2(total + calc.lineTotal);
      count += c.qty;
    }
    return { total: round2(total + (cart.length > 0 ? 35 : 0)), count };
  }, [cart]);

  function applyAddItem(p: Product, addQty = 1) {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === p.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: Math.min(p.stockQty, next[idx].qty + addQty) };
        return next;
      }
      return [...prev, { product: p, qty: Math.min(p.stockQty, addQty) }];
    });
  }

  function addItem(p: Product, addQty = 1) {
    if (!customerSession) {
      setPendingAdd({ product: p, qty: addQty });
      setAuthPrompt('Please sign in or register before adding products.');
      setAuthModalOpen(true);
      return;
    }
    applyAddItem(p, addQty);
  }

  async function placeMobileOrder() {
    if (!activeStore || cart.length === 0) return;
    if (!customerSession) {
      setAuthPrompt('Please sign in to complete your order.');
      setAuthModalOpen(true);
      return;
    }
    setPlacing(true);
    try {
      const { deliveryId } = await api.createOrder({
        storeId: activeStore.id,
        channel: 'CUSTOMER_APP',
        customerName,
        customerPhone,
        deliveryAddress: address,
        deliveryLat: 12.9612,
        deliveryLng: 77.6387,
        requiresDelivery: true,
        paymentMethod,
        deliveryFee: 35,
        items: cart.map((c) => ({ productId: c.product.id, qty: c.qty })),
      });
      setCart([]);
      await Promise.all([refreshProducts(), refreshCustomerFeed(activeStore.id)]);
      if (deliveryId) {
        const { delivery } = await api.getDelivery(deliveryId);
        setActiveDelivery(delivery);
      }
      setTab('track');
    } finally {
      setPlacing(false);
    }
  }

  if (!activeStore) return null;
  const cur = activeStore.currencySymbol || '₹';

  return (
    <div className="min-h-dvh bg-slate-900 py-2 px-1.5 sm:py-4 sm:px-4 flex flex-col items-center">
      {showSplash && (
        <SplashScreen
          variant="customer"
          store={activeStore}
          durationMs={1200}
          onFinish={() => setShowSplash(false)}
        />
      )}

      {/* Mobile Device Viewport Shell */}
      <div className="w-full max-w-[430px] bg-slate-50 rounded-2xl sm:rounded-[34px] shadow-2xl border sm:border-[6px] border-slate-800 overflow-hidden flex flex-col min-h-[calc(100dvh-8.5rem)] sm:min-h-[700px] sm:max-h-[min(860px,calc(100dvh-5rem))] relative">
        {/* App Header */}
        <header className="bg-emerald-800 text-white px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark variant="customer" size={34} />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-200">
                Aurelia Shop App
              </div>
              <select
                value={activeStore.id}
                onChange={(e) => {
                  setActiveStoreId(e.target.value);
                  setCart([]);
                }}
                aria-label="Customer App Store"
                className="bg-transparent font-heading font-bold text-sm text-white focus:outline-none truncate max-w-[170px]"
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id} className="text-slate-900">
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {customerSession ? (
              <button
                type="button"
                onClick={() => {
                  setCart([]);
                  logoutRole('customer');
                }}
                title="Sign Out"
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold hover:bg-white/25 cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                Logout
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-full bg-white text-emerald-950 px-2.5 py-1 text-[10px] font-bold cursor-pointer"
              >
                <LogIn className="w-3 h-3" />
                Login
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSplash(true)}
              title="Replay App Splash Screen"
              className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </header>

        {/* Scrollable Screen Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === 'home' && (
            <>
              <div className="rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-900 text-white p-4">
                <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider bg-white/15 px-2 py-0.5 rounded-full">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  {customerSession ? `Hi, ${customerSession.user.name}` : 'Live Storefront Sync'}
                </div>
                <h2 className="font-heading text-xl font-bold mt-2">{activeStore.name}</h2>
                <p className="text-xs text-emerald-100 mt-1">{activeStore.tagline}</p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('browse')}
                    className="px-3.5 py-2 rounded-xl bg-white text-emerald-900 text-xs font-bold cursor-pointer"
                  >
                    Shop Catalog
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('track')}
                    className="px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Live GPS Track
                  </button>
                </div>
              </div>

              {activeDelivery && (
                <div
                  onClick={() => setTab('track')}
                  className="rounded-2xl bg-white border border-orange-200 p-3.5 shadow-xs cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-orange-700 flex items-center gap-1">
                      <Navigation className="w-3.5 h-3.5" />
                      Active Delivery · {activeDelivery.status}
                    </span>
                    <span className="font-mono font-bold text-slate-900">
                      ETA {activeDelivery.etaMinutes}m
                    </span>
                  </div>
                  <div className="text-xs text-slate-700 mt-1">
                    {activeDelivery.orderNumber} · Driver {activeDelivery.driverName} (OTP:{' '}
                    <span className="font-mono font-bold">{activeDelivery.otpCode}</span>)
                  </div>
                </div>
              )}

              <div>
                <h3 className="font-heading font-bold text-sm text-slate-900 mb-2">
                  Tap Any Item for 4-Photo Gallery
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  {products.slice(0, 6).map((p) => (
                    <div
                      key={p.id}
                      className="bg-white rounded-xl border border-slate-200 p-2.5 flex flex-col justify-between"
                    >
                      <button
                        type="button"
                        onClick={() => setDetailProduct(p)}
                        className="text-left cursor-pointer"
                      >
                        <div className="relative">
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            className="w-full h-24 rounded-lg object-cover"
                          />
                          <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-full bg-slate-900/80 text-white px-1.5 py-0.5 text-[9px] font-bold">
                            <Images className="w-2.5 h-2.5 text-emerald-400" />
                            {p.model3dUrl ? '3D · 4' : '4 Photos'}
                          </span>
                        </div>
                        <div className="font-semibold text-xs text-slate-900 mt-2 line-clamp-2">
                          {p.name}
                        </div>
                      </button>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="font-mono font-bold text-xs text-emerald-800">
                          {formatMoney(p.price, cur)}
                        </span>
                        <button
                          type="button"
                          onClick={() => addItem(p)}
                          className="p-1.5 rounded-lg bg-emerald-700 text-white cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'browse' && (
            <div className="space-y-3">
              <h2 className="font-heading font-bold text-base">Full Store Catalog (Tap for 4 Photos)</h2>
              <div className="flex flex-wrap gap-1.5 pb-1">
                {browseCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setBrowseCategory(cat)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      browseCategory === cat
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              {browseProducts.map((p) => (
                <div
                  key={p.id}
                  className="bg-white rounded-xl border border-slate-200 p-3 flex items-center gap-3"
                >
                  <button
                    type="button"
                    onClick={() => setDetailProduct(p)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      className="w-16 h-14 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-slate-900 truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {p.category} · 4 Photos
                      </div>
                      <div className="font-mono font-bold text-xs text-emerald-800 mt-0.5">
                        {formatMoney(p.price, cur)}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => addItem(p)}
                    className="px-3 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'cart' && (
            <div className="space-y-4">
              <h2 className="font-heading font-bold text-base">Mobile Checkout & Payment</h2>
              {cart.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  <ShoppingBag className="w-8 h-8 mx-auto mb-2 opacity-60" />
                  Cart is empty. Add items from Shop!
                </div>
              ) : (
                <>
                  <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                    {cart.map((c) => (
                      <div key={c.product.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{c.product.name}</div>
                          <div className="font-mono text-slate-500">
                            {formatMoney(c.product.price, cur)} × {c.qty}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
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
                            className="p-1.5 rounded bg-slate-100 cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="font-mono font-bold px-1">{c.qty}</span>
                          <button
                            type="button"
                            onClick={() => addItem(c.product)}
                            className="p-1.5 rounded bg-slate-100 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5 text-xs">
                    <input
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      placeholder="Your Name"
                    />
                    <input
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      placeholder="Phone"
                    />
                    <input
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      placeholder="Delivery Address"
                    />
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['UPI', 'CARD', 'COD'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPaymentMethod(m)}
                          className={`py-2 rounded-lg font-bold border cursor-pointer ${
                            paymentMethod === m
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                    <div className="flex justify-between font-bold text-sm pt-2">
                      <span>Total Payable (incl. delivery):</span>
                      <span className="font-mono text-emerald-800">
                        {formatMoney(cartSummary.total, cur)}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={placing}
                      onClick={placeMobileOrder}
                      className="w-full py-3 rounded-xl bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      {placing ? 'Dispatching...' : 'Confirm Order & Track GPS'}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'track' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading font-bold text-base">Live GPS Delivery Tracker</h2>
                {deliveries.length > 1 && (
                  <select
                    value={activeDelivery?.id ?? ''}
                    onChange={(e) =>
                      setActiveDelivery(deliveries.find((d) => d.id === e.target.value) ?? null)
                    }
                    className="text-xs border border-slate-300 rounded-lg px-2 py-1 bg-white"
                  >
                    {deliveries.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.orderNumber}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {activeDelivery ? (
                <>
                  <LiveGpsMap delivery={activeDelivery} heightClass="h-68" />
                  <div className="bg-white rounded-2xl border border-slate-200 p-3.5 text-xs space-y-2">
                    <div className="flex justify-between font-bold">
                      <span>Courier: {activeDelivery.driverName}</span>
                      <span className="text-emerald-700">{activeDelivery.status}</span>
                    </div>
                    <div className="text-slate-600 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-orange-600" />
                      {activeDelivery.deliveryAddress}
                    </div>
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 flex items-center justify-between">
                      <span className="font-semibold text-emerald-900">Share Customer Delivery OTP:</span>
                      <span className="font-mono text-base font-extrabold text-emerald-950">
                        {activeDelivery.otpCode}
                      </span>
                    </div>
                    {activeDelivery.paymentStatus === 'COD_PENDING' && (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 flex items-center justify-between text-amber-950 font-semibold">
                        <span>Pay on Delivery (Cash / UPI):</span>
                        <span className="font-mono font-bold">
                          {formatMoney(activeDelivery.amountToCollect, cur)}
                        </span>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  No active delivery for this store. Place an order in Cart to start live GPS tracking.
                </div>
              )}
            </div>
          )}

          {tab === 'wallet' && (
            <div className="space-y-4">
              <div className="bg-slate-900 text-white rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[10px] font-mono text-emerald-300 uppercase">
                    {customerSession ? 'Signed-In Customer' : 'Guest Session'}
                  </div>
                  <div className="font-heading text-lg font-bold">{customerName}</div>
                  <div className="text-xs text-slate-300 mt-1 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    {customerSession?.user.loyaltyPoints ?? 420} Loyalty Points
                  </div>
                  <div className="mt-2">
                    {customerSession ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCart([]);
                          logoutRole('customer');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/20 text-red-200 text-[11px] font-bold cursor-pointer"
                      >
                        <LogOut className="w-3 h-3" />
                        Sign Out
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAuthModalOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <LogIn className="w-3 h-3" />
                        Sign In / Register
                      </button>
                    )}
                  </div>
                </div>
                <QrSvg value={`AURELIA-LOYALTY:${customerPhone}`} size={68} />
              </div>

              <div>
                <h3 className="font-heading font-bold text-sm mb-2">Digital Bills & Receipts</h3>
                <div className="space-y-2">
                  {orders.slice(0, 6).map((ord) => (
                    <div
                      key={ord.id}
                      className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-mono font-bold text-slate-900">{ord.orderNumber}</div>
                        <div className="text-slate-500">
                          {ord.items.length} items · {formatMoney(ord.grandTotal, cur)} · {ord.paymentStatus}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPrintOrder(ord)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Bill
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom 5-Tab App Navigation (48px+ touch targets) */}
        <nav
          aria-label="Customer App Tabs"
          className="bg-white border-t border-slate-200 grid grid-cols-5 px-1 py-1.5 shrink-0"
        >
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'browse', label: 'Shop', icon: Grid },
              { id: 'cart', label: `Cart${cartSummary.count ? ` (${cartSummary.count})` : ''}`, icon: ShoppingCart },
              { id: 'track', label: 'GPS', icon: Navigation },
              { id: 'wallet', label: 'Account', icon: User },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl text-[10px] font-bold transition cursor-pointer ${
                tab === item.id ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <item.icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>

      {printOrder && (
        <PrintBillModal
          order={printOrder}
          store={activeStore}
          onClose={() => setPrintOrder(null)}
        />
      )}

      {detailProduct && (
        <ProductDetailModal
          product={detailProduct}
          store={activeStore}
          onAddToCart={(p, q) => addItem(p, q)}
          onClose={() => setDetailProduct(null)}
        />
      )}

      {authModalOpen && (
        <CustomerAuthModal
          storeId={activeStore.id}
          promptMessage={authPrompt}
          onSuccess={() => {
            if (pendingAdd) {
              applyAddItem(pendingAdd.product, pendingAdd.qty);
              setPendingAdd(null);
            }
            setAuthPrompt(null);
          }}
          onClose={() => {
            setAuthModalOpen(false);
            setAuthPrompt(null);
          }}
        />
      )}
    </div>
  );
};
