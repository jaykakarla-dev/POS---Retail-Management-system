import { BasketSummary } from '../components/BasketSummary';
import { useStoreCart } from '../lib/useStoreCart';
import { FloatingCart } from '../components/FloatingCart';
import { catalogueFilters } from '../lib/catalogue';
import './surfaces.css';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import React, { useEffect, useMemo, useState, useRef } from 'react';
import {
  CheckCircle2,
  Grid,
  Home,
  Images,
  ArrowLeft,
  ArrowRight,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Printer,
  RotateCcw,
  ShoppingBag,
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
  const [params, setParams] = useSearchParams();
  const bill = params.get('track');
  const [showSplash, setShowSplash] = useState(false);
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const feedRequest = useRef(0);
  const location = useLocation();
  const navigate = useNavigate();
  const selected = location.hash.slice(1);
  const tab: AppTab = selected === 'browse' || selected === 'cart' || selected === 'track' || selected === 'wallet'
    ? selected : 'home';
  function setTab(next: AppTab) {
    if (next === tab) return;
    navigate(location.pathname + location.search + (next === 'home' ? '' : '#' + next), {
      replace: tab === 'cart',
      state: { customerTab: true },
    });
  }
  const [browseCategory, setBrowseCategory] = useState('All');
  const [cart, setCart] = useStoreCart(activeStore?.id, customerSession?.user.id, products);
  const [orders, setOrders] = useState<Order[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryAssignment[]>([]);
  const [activeDelivery, setActiveDelivery] = useState<DeliveryAssignment | null>(null);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [confirmedAdd, setConfirmedAdd] = useState<{ product: Product; qty: number } | null>(null);
  useEffect(() => {
    if (!confirmedAdd || !customerSession || !products.length) return;
    const current = products.find(product => product.id === confirmedAdd.product.id);
    if (current && current.stockQty > 0) applyAddItem(current, confirmedAdd.qty);
    setConfirmedAdd(null);
  }, [confirmedAdd, customerSession, products]);

  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authPrompt, setAuthPrompt] = useState<string | null>(null);
  const [pendingAdd, setPendingAdd] = useState<{ product: Product; qty: number } | null>(null);

  const [customerName, setCustomerName] = useState(() => customerSession?.user.name ?? '');
  const [customerPhone, setCustomerPhone] = useState(() => customerSession?.user.phone ?? '');
  const [address, setAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'COD'>('UPI');
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    if (!bill) return;
    let cancelled = false;
    api.getOrder(encodeURIComponent(bill)).then(({ order }) => {
      if (!cancelled) setPrintOrder(order);
    }).catch(() => { if (!cancelled) setNotice('This receipt is unavailable. Check the QR code on your bill.'); });
    return () => { cancelled = true; };
  }, [bill]);

  useEffect(() => {
    setCustomerName(customerSession?.user.name ?? '');
    setCustomerPhone(customerSession?.user.phone ?? '');
    setAddress(customerSession?.user.email === 'ananya@aureliapos.io'
      ? '14 HAL 3rd Stage, Domlur, Bengaluru' : '');
    if (!customerSession) {
      setPendingAdd(null);
      setPrintOrder(null);
    }
  }, [customerSession]);

  async function refreshCustomerFeed(storeId: string) {
    const request = ++feedRequest.current;
    if (!customerSession) return;
    const { orders: mine, deliveries: trips } = await api.getCustomerHistory(storeId, customerSession.token);
    if (feedRequest.current !== request) return;
    setOrders(mine);
    setDeliveries(trips);
    setActiveDelivery(prev => trips.find(trip => trip.id === prev?.id) ?? trips[0] ?? null);
  }

  useEffect(() => {
    setOrders([]);
    setDeliveries([]);
    setActiveDelivery(null);
    setNotice('');
    if (activeStore) {
      refreshCustomerFeed(activeStore.id).catch(() => setNotice('Could not refresh recent orders.'));
    }
    return () => { feedRequest.current++; };
  }, [activeStore?.id, customerSession?.user.id]);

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

  const browseCategories = useMemo(() => catalogueFilters(storeCategories, products), [storeCategories, products]);

  const browseProducts = useMemo(
    () => products.filter(p => (browseCategory === 'All' || p.category === browseCategory) &&
      [p.name, p.category, p.sku].some(text => text.toLowerCase().includes(query.trim().toLowerCase()))),
    [products, browseCategory, query]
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
    if (p.stockQty <= 0 || p.storeId !== activeStore?.id) return;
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
    if (!customerName.trim() || !customerPhone.trim() || !address.trim()) {
      setNotice('Enter your name, phone and delivery address.');
      return;
    }
    setNotice('');
    setPlacing(true);
    let placed = false;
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
      placed = true;
      setCart([]);
      setTab('track');
      await Promise.all([refreshProducts(), refreshCustomerFeed(activeStore.id)]);
      if (deliveryId) {
        const { delivery } = await api.getDelivery(deliveryId);
        setActiveDelivery(delivery);
      }
    } catch (error) {
      setNotice(placed ? 'Order placed. Tracking is temporarily unavailable.' :
        error instanceof Error ? error.message : 'Could not place this order. Please try again.');
    } finally {
      setPlacing(false);
    }
  }

  if (!activeStore) return null;
  const cur = activeStore.currencySymbol || '₹';

  return (
    <div className="customer-shop">
      {showSplash && (
        <SplashScreen
          variant="customer"
          store={activeStore}
          durationMs={1200}
          onFinish={() => setShowSplash(false)}
        />
      )}

      {/* Mobile Device Viewport Shell */}
      <div className="customer-phone">
        {/* App Header */}
        <header className="bg-emerald-800 text-white px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark variant="customer" size={34} />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-200">
                Aurelia Shop
              </div>
              <select
                value={activeStore.id}
                onChange={(e) => {
                  setActiveStoreId(e.target.value);
                  setBrowseCategory('All');
                  setQuery('');
                  setPendingAdd(null);
                }}
                aria-label="Customer App Store" disabled={placing}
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
                  setAddress('');
                  logoutRole('customer');
                }}
                title="Sign Out"
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold hover:bg-white/25 cursor-pointer"
              >
                <ArrowRight className="w-3 h-3" />
                Logout
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-full bg-white text-emerald-950 px-2.5 py-1 text-[10px] font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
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
        <div key={tab} className="shop-screen flex-1 overflow-y-auto p-4 space-y-4">
          {notice && <div role="alert" className="rounded-xl bg-rose-50 text-rose-900 p-3 text-sm">{notice}</div>}
          {tab === 'home' && (
            <>
              <div className="shop-welcome">
                {products[0] && <img src={products[0].imageUrl} alt="" />}
                <div className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider bg-white/15 px-2 py-0.5 rounded-full">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  {customerSession ? `Hi, ${customerSession.user.name}` : activeStore.city}
                </div>
                <h2 className="font-heading text-xl font-bold mt-2">{activeStore.name}</h2>
                <p className="text-xs text-emerald-100 mt-1">{activeStore.tagline}</p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('browse')}
                    className="px-3.5 py-2 rounded-xl bg-white text-emerald-900 text-xs font-bold cursor-pointer"
                  >
                    Shop all
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('track')}
                    className="px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Track order
                  </button>
                </div>
              </div>

              {activeDelivery && activeDelivery.status !== 'DELIVERED' && (
                <button
                  onClick={() => setTab('track')}
                  className="w-full text-left rounded-2xl bg-white border border-orange-200 p-3.5 shadow-xs cursor-pointer"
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
                </button>
              )}

              <div>
                <h3 className="font-heading font-bold text-sm text-slate-900 mb-2">
                  Featured products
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
                          aria-label={p.stockQty > 0 ? 'Add ' + p.name : p.name + ' sold out'}
                          disabled={p.stockQty <= 0}
                          onClick={() => addItem(p)}
                          className="p-1.5 rounded-lg bg-emerald-700 text-white cursor-pointer"
                        >
                          {p.stockQty > 0 ? <Plus className="w-4 h-4" /> : 'Sold out'}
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
              <h2 className="font-heading font-bold text-base">Shop products</h2>
              <input type="search" className="w-full rounded-xl px-3 border border-slate-300" value={query}
                placeholder="Search names, categories or SKUs" aria-label="Search products" onChange={e => setQuery(e.target.value)}/>
              <div className="flex overflow-x-auto gap-2 p-1 custom-scrollbar">
                {browseCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={browseCategory === cat} onClick={() => setBrowseCategory(cat)}
                    className={`shrink-0 whitespace-nowrap px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      browseCategory === cat
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              {!browseProducts.length && <p className="text-sm text-slate-600">No matching products in this category.</p>}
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
                      <div className="font-semibold text-xs text-slate-900 line-clamp-2">{p.name}</div>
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
                    aria-label={p.stockQty > 0 ? 'Add ' + p.name : p.name + ' sold out'}
                    disabled={p.stockQty <= 0}
                    onClick={() => addItem(p)}
                    className="px-3 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    {p.stockQty > 0 ? 'Add' : 'Sold out'}
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'cart' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading font-bold text-base">Your cart ({cartSummary.count})</h2>
                <button className="min-h-11 font-semibold text-sm text-emerald-800"
                  onClick={() => location.state?.customerTab ? navigate(-1) : setTab('browse')}>Back to shop</button>
              </div>
              {cart.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  <ShoppingBag className="w-8 h-8 mx-auto mb-2 opacity-60" />
                  <button onClick={() => setTab('browse')} className="text-emerald-800 underline">Your cart is empty. Browse products</button>
                </div>
              ) : (
                <>
                  <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
                    {cart.map((c) => (
                      <div key={c.product.id} className="p-3 flex items-center justify-between flex-wrap gap-2 text-xs">
                        <img src={c.product.imageUrl} alt="" className="w-11 h-11 rounded-lg object-contain" />
                        <div className="min-w-[90px] flex-1">
                          <div className="font-semibold break-words">{c.product.name}</div>
                          <div className="font-mono text-slate-500">
                            {formatMoney(c.product.price, cur)} × {c.qty}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={'Decrease ' + c.product.name}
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
                            aria-label={'Increase ' + c.product.name} disabled={c.qty >= c.product.stockQty}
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
                    <label htmlFor="mobile-name" className="block font-semibold">Recipient name</label>
                    <input id="mobile-name"
                      aria-label="Name" autoComplete="name" value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      placeholder="Your Name"
                    />
                    <label htmlFor="mobile-phone" className="block font-semibold">Phone</label>
                    <input id="mobile-phone"
                      type="tel" aria-label="Phone" autoComplete="tel" value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      placeholder="Phone"
                    />
                    <label htmlFor="mobile-address" className="block font-semibold">Delivery address</label>
                    <input id="mobile-address"
                      aria-label="Delivery address" autoComplete="street-address" value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                      placeholder="Delivery Address"
                    />
                    <p className="font-semibold">Payment method</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['UPI', 'CARD', 'COD'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          aria-pressed={paymentMethod === m} onClick={() => setPaymentMethod(m)}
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
                      <span>Total with delivery</span>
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
                <h2 className="font-heading font-bold text-base">Delivery tracking</h2>
                {deliveries.length > 1 && (
                  <select
                    aria-label="Select delivery" value={activeDelivery?.id ?? ''}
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
                  {customerSession ? 'No deliveries for this store.' : <button className="underline text-emerald-800" onClick={() => setAuthModalOpen(true)}>Sign in to track your orders</button>}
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
                  <div className="font-heading text-lg font-bold">{customerSession?.user.name ?? 'Welcome to Aurelia'}</div>
                  <div className="text-xs text-slate-300 mt-1 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    {customerSession ? (customerSession.user.loyaltyPoints ?? 0) + ' loyalty points' : 'Access your orders and receipts'}
                  </div>
                  <div className="mt-2">
                    {customerSession ? (
                      <button
                        type="button"
                        onClick={() => {
                          setAddress('');
                          logoutRole('customer');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/20 text-red-200 text-[11px] font-bold cursor-pointer"
                      >
                        <ArrowRight className="w-3 h-3" />
                        Sign Out
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAuthModalOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <ArrowLeft className="w-3 h-3" />
                        Sign In / Register
                      </button>
                    )}
                  </div>
                </div>
                {customerSession && <QrSvg value={`AURELIA-LOYALTY:${customerSession.user.phone}`} size={68} />}
              </div>

              <div>
                <h3 className="font-heading font-bold text-sm mb-2">Digital Bills & Receipts</h3>
                <div className="space-y-2">
                  {!orders.length && <p className="text-sm text-slate-600">No receipts to display.</p>}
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

        {tab !== 'cart' && !showSplash && !printOrder && (
          <BasketSummary cart={cart} currency={cur} customerApp onOpen={() => setTab('cart')} />
        )}
        {/* Bottom app navigation (48px+ touch targets) */}
        <nav
          aria-label="Customer App Tabs"
          className="bg-white border-t border-slate-200 grid grid-cols-4 px-1 py-1.5 shrink-0"
        >
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'browse', label: 'Shop', icon: Grid },
              { id: 'track', label: 'GPS', icon: Navigation },
              { id: 'wallet', label: 'Account', icon: User },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={tab===item.id ? 'page' : undefined} onClick={() => setTab(item.id)}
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

      <FloatingCart
        count={tab === 'cart' || printOrder || showSplash ? 0 : cartSummary.count}
        onOpen={() => setTab('cart')}
        bottomOffset={158}
      />

      {printOrder && (
        <PrintBillModal
          order={printOrder}
          store={stores.find(store => store.id === printOrder.storeId) ?? activeStore}
          onClose={() => {
            setPrintOrder(null);
            if (bill) setParams({}, {replace:true});
          }}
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
            setConfirmedAdd(pendingAdd);
            setAuthPrompt(null);
          }}
          onClose={() => {
            setPendingAdd(null);
            setAuthModalOpen(false);
            setAuthPrompt(null);
          }}
        />
      )}
    </div>
  );
};
