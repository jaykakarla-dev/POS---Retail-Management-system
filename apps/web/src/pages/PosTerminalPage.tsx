import './register.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Barcode,
  Calculator,
  CheckCircle2,
  CreditCard,
  DollarSign,
  ExternalLink,
  FileText,
  Images,
  Layers,
  LogOut,
  Minus,
  Monitor,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Ruler,
  ScanLine,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  User,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Customer,
  Order,
  PaymentBreakdown,
  PaymentMethod,
  PosCartLineSync,
  PosCustomerDisplayState,
  PosShift,
  Product,
} from '@aurelia/shared';
import { calculateLineItem, calculatePlywoodPricing, round2 } from '@aurelia/shared';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { api } from '../lib/api';
import { useRealtimeChannel } from '../hooks/useRealtime';
import { PosLoginGate } from '../components/auth/AuthPanels';
import { BarcodeScannerModal } from '../components/barcodes/BarcodeScannerModal';
import { PrintBillModal } from '../components/print/PrintModal';
import { formatMoney } from '../components/print/ThermalReceipt';
import { ProductDetailModal } from '../components/products/ProductDetailModal';

interface PosLine {
  product: Product;
  qty: number;
  discountAmt: number;
  serialNo?: string;
  dimensionSummary?: string;
  customUnitPrice?: number;
}

interface HeldBill {
  id: string;
  label: string;
  customerId: string | null;
  customerName: string;
  customerPhone: string;
  customerGstin: string;
  cartDiscount: number;
  deliveryAddress: string;
  requiresDelivery: boolean;
  lines: PosLine[];
  savedAt: string;
}

export const PosTerminalPage: React.FC = () => {
  const { activeStore } = useStore();
  const { posSession } = useAuth();
  if (!posSession) return <PosLoginGate />;
  return <Register key={activeStore?.id} />;
};

const Register: React.FC = () => {
  const {
    stores,
    activeStore,
    products,
    categories: storeCategories,
    setActiveStoreId,
    refreshProducts,
  } = useStore();
  const { posSession, logoutRole } = useAuth();
  const [search, setSearch] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [savedCustomers, setSavedCustomers] = useState<Customer[]>([]);
  const [customerSavedNotice, setCustomerSavedNotice] = useState<string | null>(null);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [lines, setLines] = useState<PosLine[]>([]);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [cartDiscount, setCartDiscount] = useState(0);
  const [requiresDelivery, setRequiresDelivery] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState('45 Indiranagar 12th Main, Bengaluru');

  // Held Bills & Shifts & History
  const [heldBills, setHeldBills] = useState<HeldBill[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [activeShift, setActiveShift] = useState<PosShift | null>(null);
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [openingCash, setOpeningCash] = useState('5000');
  const [actualCash, setActualCash] = useState('');

  // Checkout Modal & Payment Tender
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [cashTendered, setCashTendered] = useState('');
  const [cardLast4, setCardLast4] = useState('4242');
  const [upiRef, setUpiRef] = useState('UPI-POS-882190');
  const [splitCash, setSplitCash] = useState('0');
  const [splitCard, setSplitCard] = useState('0');
  const [splitUpi, setSplitUpi] = useState('0');
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Vertical-specific modals (Plywood Sheet Calculator / Electronics Serial)
  const [plyCalcProduct, setPlyCalcProduct] = useState<Product | null>(null);
  const [plySheets, setPlySheets] = useState(2);
  const [plyLen, setPlyLen] = useState(8);
  const [plyWid, setPlyWid] = useState(4);

  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [justCompletedOrder, setJustCompletedOrder] = useState<Order | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const { sendWs } = useRealtimeChannel(
    activeStore ? [`customer-view:${activeStore.id}`] : [],
    () => {}
  );

  // Load recent orders, customers & shift when store changes
  useEffect(() => {
    if (!activeStore) return;
    api.getOrders(activeStore.id).then((r) => setRecentOrders(r.orders)).catch(() => {});
    api.getCustomers(activeStore.id).then((r) => setSavedCustomers(r.customers)).catch(() => {});
    api
      .getShifts(activeStore.id)
      .then((r) => setActiveShift(r.shifts.find((s) => s.status === 'OPEN') ?? null))
      .catch(() => {});
  }, [activeStore]);

  const categories = useMemo(
    () => [
      'All',
      ...Array.from(
        new Set([...storeCategories.map((c) => c.name), ...products.map((p) => p.category)])
      ),
    ],
    [storeCategories, products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, search]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let itemDiscountTotal = 0;
    let taxTotal = 0;
    let totalMrpSavings = 0;
    const displayLines: PosCartLineSync[] = [];

    for (const line of lines) {
      const unitPrice = line.customUnitPrice ?? line.product.price;
      const calc = calculateLineItem({
        mrp: Math.max(line.product.mrp, unitPrice),
        unitPrice,
        qty: line.qty,
        discountAmt: line.discountAmt,
        taxRate: line.product.taxRate,
      });
      subtotal = round2(subtotal + calc.taxableValue);
      itemDiscountTotal = round2(itemDiscountTotal + calc.discountAmt);
      taxTotal = round2(taxTotal + calc.taxAmt);
      totalMrpSavings = round2(totalMrpSavings + calc.mrpSavings);
      displayLines.push({
        productId: line.product.id,
        sku: line.product.sku,
        name: line.product.name,
        unit: line.product.unit,
        qty: line.qty,
        mrp: line.product.mrp,
        unitPrice,
        discountAmt: calc.discountAmt,
        taxRate: line.product.taxRate,
        lineTotal: calc.lineTotal,
        dimensionSummary: line.dimensionSummary,
        serialNo: line.serialNo,
      });
    }

    const deliveryFee = requiresDelivery && lines.length > 0 ? 45 : 0;
    const grandTotal = Math.max(0, round2(subtotal + taxTotal - cartDiscount + deliveryFee));
    const totalSav = round2(totalMrpSavings + cartDiscount);
    return {
      subtotal,
      itemDiscountTotal,
      taxTotal,
      deliveryFee,
      grandTotal,
      totalMrpSavings: totalSav,
      displayLines,
    };
  }, [lines, cartDiscount, requiresDelivery]);

  // Keyboard shortcuts for pro cashier speed
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (payModalOpen || printOrder || shiftModalOpen || scannerOpen || plyCalcProduct || detailProduct) return;
      if (e.key === 'F1') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'F2' && lines.length) {
        e.preventDefault();
        holdCurrentBill();
      } else if (e.key === 'F4' && lines.length > 0) {
        e.preventDefault();
        setCashTendered(String(totals.grandTotal));
        setPayModalOpen(true);
      } else if (e.key === 'F9' && recentOrders.length > 0) {
        e.preventDefault();
        setPrintOrder(recentOrders[0]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Sync live POS cart to Customer-Facing Pole Display via WebSocket + HTTP
  useEffect(() => {
    if (!activeStore || processing) return;
    // Preserve COMPLETED screen on Customer View until cashier starts scanning a new cart
    if (lines.length === 0 && justCompletedOrder) return;

    const payload: PosCustomerDisplayState = {
      storeId: activeStore.id,
      registerId: 'REG-01',
      cashierName: posSession?.user.name ?? activeShift?.cashierName ?? '',
      customerName,
      loyaltyPoints: Math.floor(totals.grandTotal / 100),
      status: payModalOpen ? 'PAYMENT' : lines.length > 0 ? 'SCANNING' : 'IDLE',
      items: totals.displayLines,
      subtotal: totals.subtotal,
      itemDiscountTotal: totals.itemDiscountTotal,
      cartDiscount,
      taxTotal: totals.taxTotal,
      grandTotal: totals.grandTotal,
      totalMrpSavings: totals.totalMrpSavings,
      paymentMethod,
      upiQrPayload: `upi://pay?pa=aurelia@icici&pn=${encodeURIComponent(
        activeStore.name
      )}&am=${totals.grandTotal.toFixed(2)}&cu=INR`,
      updatedAt: new Date().toISOString(),
    };
    const sent = sendWs('customer-view:sync', payload);
    if (!sent) {
      api.syncCustomerDisplay(activeStore.id, payload).catch(() => {});
    }
  }, [
    activeStore,
    activeShift?.cashierName,
    customerName,
    totals,
    cartDiscount,
    payModalOpen,
    lines.length,
    paymentMethod,
    processing,
    justCompletedOrder,
    sendWs,
  ]);

  function addProductToBill(product: Product, qty = 1) {
    setErrorMsg(null);
    setJustCompletedOrder(null);
    if (product.stockQty <= 0) {
      setErrorMsg(`${product.name} is out of stock.`);
      return;
    }

    if (activeStore?.vertical === 'plywood' && product.dimensions) {
      setPlyCalcProduct(product);
      setPlySheets(qty);
      setPlyLen(product.dimensions.lengthFt ?? 8);
      setPlyWid(product.dimensions.widthFt ?? 4);
      return;
    }

    setLines((prev) => {
      const idx = prev.findIndex((l) => l.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: Math.min(product.stockQty, next[idx].qty + qty) };
        return next;
      }
      return [
        ...prev,
        {
          product,
          qty: Math.min(product.stockQty, qty),
          discountAmt: 0,
          serialNo: product.trackSerial ? `SN-${Date.now().toString().slice(-6)}` : undefined,
        },
      ];
    });
  }

  function confirmPlywoodAdd() {
    if (!plyCalcProduct) return;
    const calc = calculatePlywoodPricing(plyCalcProduct, plySheets, plyLen, plyWid);
    const perSheetEffective = round2(calc.totalAmount / Math.max(1, plySheets));
    setLines((prev) => [
      ...prev,
      {
        product: plyCalcProduct,
        qty: plySheets,
        discountAmt: 0,
        dimensionSummary: calc.summary,
        customUnitPrice: perSheetEffective,
      },
    ]);
    setPlyCalcProduct(null);
  }

  function handleBarcodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exact = products.find(
      (p) => p.barcode.toLowerCase() === q || p.sku.toLowerCase() === q
    );
    if (exact) {
      addProductToBill(exact);
      setSearch('');
    } else if (filteredProducts.length === 1) {
      addProductToBill(filteredProducts[0]);
      setSearch('');
    }
  }

  function loadLongSupermarketDemoCart() {
    setJustCompletedOrder(null);
    const sample = products.filter(p => p.stockQty > 0).slice(0, 22);
    setCustomerId(null);
    setCustomerGstin('');
    setCartDiscount(0);
    setRequiresDelivery(false);
    setLines(
      sample.map((p, idx) => ({
        product: p,
        qty: Math.min(p.stockQty, idx % 4 === 0 ? 2 : 1),
        discountAmt: idx % 5 === 0 ? 10 : 0,
      }))
    );
    setCustomerName('Ananya Sharma');
    setCustomerPhone('+91 98450 11223');
  }

  function holdCurrentBill() {
    if (lines.length === 0) return;
    setHeldBills((prev) => [
      {
        id: `hold-${Date.now()}`,
        label: `Parked #${prev.length + 1} (${lines.length} items)`,
        customerId, customerName, customerPhone, customerGstin,
        cartDiscount, requiresDelivery, deliveryAddress,
        lines,
        savedAt: new Date().toLocaleTimeString('en-IN'),
      },
      ...prev,
    ]);
    setLines([]);
    setCartDiscount(0);
    setCustomerId(null);
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    setCustomerGstin('');
    setRequiresDelivery(false);
    setDeliveryAddress('');
  }

  function recallHeldBill(hb: HeldBill) {
    if (lines.length) holdCurrentBill();
    setLines(hb.lines);
    setCustomerPhone(hb.customerPhone);
    setCustomerGstin(hb.customerGstin);
    setCartDiscount(hb.cartDiscount);
    setDeliveryAddress(hb.deliveryAddress);
    setRequiresDelivery(hb.requiresDelivery);
    setCustomerId(hb.customerId);
    setCustomerName(hb.customerName);
    setHeldBills((prev) => prev.filter((x) => x.id !== hb.id));
  }

  async function completePosSale() {
    if (!activeStore || lines.length === 0) return;
    setProcessing(true);
    setErrorMsg(null);
    try {
      const cashTend = Number(cashTendered);
      if (paymentMethod === 'CASH' && cashTend < totals.grandTotal) {
        throw new Error('Cash received is less than the amount due.');
      }
      if (paymentMethod === 'SPLIT') {
        const parts = [splitCash, splitCard, splitUpi].map(Number);
        if (parts.some(v => v < 0) || round2(parts.reduce((sum, v) => sum + v, 0)) !== totals.grandTotal) {
          throw new Error('Enter non-negative amounts that add up to the amount due.');
        }
      }
      const breakdown: PaymentBreakdown =
        paymentMethod === 'CASH'
          ? {
              cash: totals.grandTotal,
              cashTendered: cashTend,
              changeDue: Math.max(0, round2(cashTend - totals.grandTotal)),
            }
          : paymentMethod === 'CARD'
            ? { card: totals.grandTotal, cardLast4 }
            : paymentMethod === 'UPI'
              ? { upi: totals.grandTotal, upiRef }
              : {
                  cash: Number(splitCash) || 0,
                  card: Number(splitCard) || 0,
                  upi: Number(splitUpi) || 0,
                };

      const { order } = await api.createOrder({
        storeId: activeStore.id,
        channel: 'POS',
        customerId,
        customerName,
        customerPhone,
        customerGstin: customerGstin || null,
        requiresDelivery,
        deliveryAddress: requiresDelivery ? deliveryAddress : null,
        cashierName: posSession?.user.name ?? activeShift?.cashierName ?? 'Kavya M.',
        registerId: 'REG-01',
        paymentMethod,
        paymentsBreakdown: breakdown,
        cartDiscount,
        deliveryFee: totals.deliveryFee,
        items: lines.map((l) => ({
          productId: l.product.id,
          qty: l.qty,
          discountAmt: l.discountAmt,
          serialNo: l.serialNo,
          dimensionSummary: l.dimensionSummary,
          customUnitPrice: l.customUnitPrice,
        })),
      });

      setJustCompletedOrder(order);
      setLines([]);
      setCartDiscount(0);
      setCustomerId(null);
      setCustomerName('Walk-in Customer');
      setCustomerPhone('');
      setCustomerGstin('');
      setRequiresDelivery(false);
      setDeliveryAddress('');
      setPayModalOpen(false);
      setPrintOrder(order);
      await refreshProducts();
      const [ords, shfts] = await Promise.all([
        api.getOrders(activeStore.id),
        api.getShifts(activeStore.id),
      ]);
      setRecentOrders(ords.orders);
      setActiveShift(shfts.shifts.find((s) => s.status === 'OPEN') ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'POS checkout failed');
    } finally {
      setProcessing(false);
    }
  }

  if (!posSession) return <PosLoginGate />;
  if (!activeStore) return null;
  const cur = activeStore.currencySymbol || '₹';

  return (
    <div className="register-shell flex flex-col">
      {/* POS Top Register Bar */}
      <div className="register-tools shrink-0 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={activeStore.id}
            onChange={(e) => {
              if ((lines.length || heldBills.length) && !window.confirm('Changing stores clears the current and held bills. Continue?')) return;
              setActiveStoreId(e.target.value);
              setLines([]);
              setSelectedCategory('All');
            }}
            aria-label="Active POS Store"
            className="max-w-full min-w-0 bg-slate-800 border border-slate-700 text-white text-xs font-semibold rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.vertical})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShiftModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-mono cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5 text-emerald-400" />
            {activeShift
              ? `Shift OPEN · Drawer ${formatMoney(activeShift.expectedCash, cur)}`
              : 'Open Cash Shift'}
          </button>

          <Link
            to="/customer-view"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition"
          >
            <Monitor className="w-3.5 h-3.5" />
            Customer display
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadLongSupermarketDemoCart}
            className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 px-3 py-1.5 text-xs font-bold text-white transition cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            Sample bill
          </button>

          {recentOrders[0] && (
            <button
              type="button"
              onClick={() => setPrintOrder(recentOrders[0])}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-400" />
              Last bill · F9
            </button>
          )}

          <div className="inline-flex items-center gap-2 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1 text-xs">
            <User className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-semibold text-white">{posSession.user.name}</span>
            <button
              type="button"
              onClick={() => logoutRole('pos')}
              className="inline-flex items-center gap-1 text-red-300 hover:text-red-200 font-bold ml-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </div>
      </div>

      {/* Main Split POS Terminal (Fixed viewport, zero outer scroll) */}
      <div className="flex-1 min-h-0 grid lg:grid-cols-12 gap-3 p-3 sm:p-4 max-w-[1600px] w-full mx-auto lg:overflow-hidden">
        {/* Left: Barcode Search, Categories & Smooth Scrollable Catalog */}
        <div className="lg:col-span-7 min-w-0 min-h-0 flex flex-col gap-2.5">
          <form onSubmit={handleBarcodeSubmit} className="shrink-0 flex gap-2">
            <div className="relative flex-1">
              <Barcode className="w-4 h-4 text-emerald-700 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products or scan a barcode · F1"
                aria-label="POS Barcode or Product Search"
                className="w-full pl-10 pr-4 py-2 rounded-xl bg-white border border-slate-300 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ScanLine className="w-4 h-4" />
              Scanner
            </button>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 cursor-pointer shrink-0"
            >
              Add
            </button>
          </form>

          {/* Categories */}
          <div className="register-filters shrink-0 flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white text-slate-700 border border-slate-200 hover:border-emerald-400'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Held Bills Bar */}
          {heldBills.length > 0 && (
            <div className="shrink-0 flex flex-wrap items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
              <span className="text-xs font-bold text-amber-900">Parked Bills:</span>
              {heldBills.map((hb) => (
                <button
                  key={hb.id}
                  type="button"
                  onClick={() => recallHeldBill(hb)}
                  className="inline-flex items-center gap-1 rounded-lg bg-white border border-amber-300 px-2.5 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-100 cursor-pointer"
                >
                  <PlayCircle className="w-3.5 h-3.5 text-amber-700" />
                  {hb.label} · {hb.savedAt}
                </button>
              ))}
            </div>
          )}

          {/* Product Quick-Tap Grid (Smooth Independent Scroll Container) */}
          <div className="register-shelf custom-scrollbar">
            {!filteredProducts.length && (
              <div className="col-span-full text-center py-10 text-slate-600 text-sm">
                No products found.
                <button type="button" className="ml-2 font-bold text-emerald-800" onClick={() => { setSearch(''); setSelectedCategory('All'); }}>Reset filters</button>
              </div>
            )}
            {filteredProducts.map(prod => (
              <article key={prod.id} className="register-product">
                <button type="button" className="register-add" onClick={() => addProductToBill(prod)}
                  aria-label={`Add ${prod.name} to bill`} disabled={prod.stockQty <= 0}>
                  <img src={prod.imageUrl} alt="" loading="lazy" />
                  <span className="flex justify-between text-[11px] text-slate-500">
                    {prod.sku}
                    <span className={prod.stockQty <= prod.reorderLevel ? 'text-orange-800' : 'text-emerald-800'}>
                      {prod.stockQty > 0 ? `${prod.stockQty} ${prod.unit}` : 'Sold out'}
                    </span>
                  </span>
                  <span className="line-clamp-2 font-semibold leading-snug">{prod.name}</span>
                  <span className="flex items-center gap-1.5 mt-auto pt-1">
                    <strong className="font-heading text-base text-emerald-900">{formatMoney(prod.price, cur)}</strong>
                    <span className="text-[10px] text-slate-500">+{prod.taxRate}% {activeStore.taxLabel}</span>
                    <Plus size={16} className="ml-auto text-emerald-700" />
                  </span>
                </button>
                <button type="button" aria-label={`View photos of ${prod.name}`} className="register-gallery" onClick={() => setDetailProduct(prod)}>
                  <Images size={16} />
                </button>
              </article>
            ))}
          </div>

          {/* Recent POS Bills History (Pinned cleanly below items grid) */}
          <div className="shrink-0 bg-white rounded-xl border border-slate-200 p-2.5">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-heading font-bold text-xs uppercase tracking-wider text-slate-600">
                Recent invoices
              </h3>
              <button
                type="button"
                onClick={() => api.getOrders(activeStore.id).then((r) => setRecentOrders(r.orders))}
                className="text-xs text-emerald-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {recentOrders.slice(0, 8).map((ord) => (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => setPrintOrder(ord)}
                  className="shrink-0 text-left rounded-lg border border-slate-200 hover:border-emerald-500 bg-slate-50 hover:bg-emerald-50 px-3 py-2 transition cursor-pointer"
                >
                  <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-slate-900">
                    <Receipt className="w-3.5 h-3.5 text-emerald-700" />
                    {ord.orderNumber}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {ord.items.length} items · {formatMoney(ord.grandTotal, cur)}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Active Bill Cart & Tender Controls (Non-scrolling outer pane) */}
        <div className="register-bill lg:col-span-5 min-w-0 min-h-0 bg-white rounded-2xl border border-slate-200 shadow-sm flex flex-col overflow-hidden">
          <div className="shrink-0 p-3.5 border-b border-slate-200 bg-slate-50 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-bold text-base text-slate-900 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-emerald-700" />
                Current bill <span className="bill-count">{lines.length}</span>
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={holdCurrentBill}
                  disabled={lines.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <PauseCircle className="w-3.5 h-3.5" /> Hold (F2)
                </button>
                <button
                  type="button"
                  onClick={() => setLines([])}
                  disabled={lines.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <select
                value={customerId ?? ''}
                onChange={(e) => {
                  const found = savedCustomers.find((c) => c.id === e.target.value);
                  setCustomerId(found?.id ?? null);
                  if (!found) {
                    setCustomerName('Walk-in Customer');
                    setCustomerPhone('');
                    setCustomerGstin('');
                  } else {
                    setCustomerName(found.name);
                    setCustomerPhone(found.phone);
                    setCustomerGstin(found.gstin ?? '');
                  }
                }}
                aria-label="Pick Saved Customer"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white font-medium truncate"
              >
                <option value="">Select saved customer ({savedCustomers.length}) or enter walk-in...</option>
                {savedCustomers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `(${c.phone})` : '(Walk-in)'}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={async () => {
                  if (!customerName.trim() || savingCustomer) return;
                  setSavingCustomer(true);
                  setErrorMsg(null);
                  try {
                    const { customer } = await api.createCustomer({
                      storeId: activeStore.id,
                      name: customerName.trim(),
                      phone: customerPhone.trim() || undefined,
                      gstin: customerGstin.trim() || null,
                    });
                    setSavedCustomers((prev) => [customer, ...prev.filter(c => c.id !== customer.id)]);
                    setCustomerId(customer.id);
                    setCustomerSavedNotice(`Saved "${customer.name}" to customer records!`);
                    window.setTimeout(() => setCustomerSavedNotice(null), 2500);
                  } catch (error) {
                    setErrorMsg(error instanceof Error ? error.message : 'Could not save customer.');
                  } finally {
                    setSavingCustomer(false);
                  }
                }}
                disabled={savingCustomer || !customerName.trim() || !!customerId}
                title="Save walk-in customer (phone optional)"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
                Save Record
              </button>
            </div>

            {customerSavedNotice && (
              <div className="text-[11px] font-semibold text-emerald-700">{customerSavedNotice}</div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                value={customerName}
                onChange={(e) => { setCustomerId(null); setCustomerName(e.target.value); }}
                placeholder="Customer Name"
                aria-label="Customer Name"
                className="min-w-0 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <input
                value={customerPhone}
                onChange={(e) => { setCustomerId(null); setCustomerPhone(e.target.value); }}
                placeholder="Mobile (optional)"
                aria-label="Customer Phone"
                className="min-w-0 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <input
                value={customerGstin}
                onChange={(e) => { setCustomerId(null); setCustomerGstin(e.target.value); }}
                placeholder="B2B GSTIN (opt)"
                aria-label="Customer GSTIN"
                className="min-w-0 w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white font-mono"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={requiresDelivery}
                onChange={(e) => setRequiresDelivery(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              <Truck className="w-3.5 h-3.5 text-orange-600" />
              Home delivery with GPS
            </label>
            {requiresDelivery && (
              <input
                value={deliveryAddress}
                onChange={(e) => setDeliveryAddress(e.target.value)}
                placeholder="Delivery destination address"
                className="w-full px-2.5 py-1.5 rounded-lg border border-orange-200 bg-orange-50/50 text-xs"
              />
            )}
          </div>

          {errorMsg && (
            <div className="shrink-0 mx-4 mt-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
              {errorMsg}
            </div>
          )}

          {/* Bill Line Items */}
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-slate-100 px-4">
            {lines.length === 0 ? (
              <div className="register-empty">
                <ShoppingBag size={32} />
                <strong>Ready for your first item</strong>
                Scan a barcode or select a product.
              </div>
            ) : (
              lines.map((line, idx) => {
                const unitPrice = line.customUnitPrice ?? line.product.price;
                const calc = calculateLineItem({
                  mrp: line.product.mrp,
                  unitPrice,
                  qty: line.qty,
                  discountAmt: line.discountAmt,
                  taxRate: line.product.taxRate,
                });
                return (
                  <div key={`${line.product.id}-${idx}`} className="py-2.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-slate-900">
                          {idx + 1}. {line.product.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {formatMoney(unitPrice, cur)}/{line.product.unit} · {line.product.taxRate}%{' '}
                          {activeStore.taxLabel}
                        </div>
                        {line.dimensionSummary && (
                          <div className="text-[10.5px] font-mono text-amber-800">
                            {line.dimensionSummary}
                          </div>
                        )}
                      </div>
                      <div className="text-right font-mono font-bold text-xs text-slate-900">
                        {formatMoney(calc.lineTotal, cur)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) =>
                              prev
                                .map((item, i) =>
                                  i === idx ? { ...item, qty: Math.max(0, round2(item.qty - 1)) } : item
                                )
                                .filter((x) => x.qty > 0)
                            )
                          }
                          aria-label={`Decrease ${line.product.name}`}
                          className="p-1.5 hover:bg-slate-200 rounded-l-lg cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <input
                          type="number"
                          step="0.25"
                          min="0.25"
                          aria-label={`Quantity of ${line.product.name}`}
                          value={line.qty}
                          onChange={(e) => {
                            const val = Math.max(0.25, Math.min(line.product.stockQty, Number(e.target.value) || 1));
                            setLines((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, qty: val } : item))
                            );
                          }}
                          className="w-12 text-center font-mono text-xs font-bold bg-transparent"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, qty: Math.min(item.product.stockQty, round2(item.qty + 1)) }
                                  : item
                              )
                            )
                          }
                          aria-label={`Increase ${line.product.name}`}
                          disabled={line.qty >= line.product.stockQty}
                          className="p-1.5 hover:bg-slate-200 rounded-r-lg cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      {line.product.trackSerial && (
                        <input
                          value={line.serialNo ?? ''}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, serialNo: e.target.value } : item
                              )
                            )
                          }
                          placeholder="Serial / IMEI"
                          className="px-2 py-1 rounded border border-blue-200 bg-blue-50/40 font-mono text-[10.5px] w-32"
                        />
                      )}

                      <div className="flex items-center gap-1 text-[11px]">
                        <span className="text-slate-500">Disc {cur}:</span>
                        <input
                          type="number"
                          min="0"
                          aria-label={`Discount for ${line.product.name}`}
                          value={line.discountAmt}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, discountAmt: Math.max(0, Number(e.target.value) || 0) } : item
                              )
                            )
                          }
                          className="w-14 px-1.5 py-0.5 rounded border border-slate-300 font-mono text-right text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Totals & Pay CTA */}
          <div className="register-totals shrink-0 p-3.5 border-t border-slate-200 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span>Taxable Subtotal</span>
              <span className="font-mono font-semibold">{formatMoney(totals.subtotal, cur)}</span>
            </div>
            <div className="flex justify-between">
              <span>{activeStore.taxLabel} Tax</span>
              <span className="font-mono font-semibold">{formatMoney(totals.taxTotal, cur)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span>Extra Bill Discount ({cur})</span>
              <input
                type="number"
                min="0"
                aria-label="Extra bill discount"
                value={cartDiscount}
                onChange={(e) => setCartDiscount(Math.max(0, Number(e.target.value) || 0))}
                className="w-20 px-2 py-1 rounded border border-slate-300 bg-white font-mono text-right text-xs"
              />
            </div>
            {totals.deliveryFee > 0 && <div className="flex justify-between"><span>Delivery fee</span><span>{formatMoney(totals.deliveryFee, cur)}</span></div>}
            {totals.totalMrpSavings > 0 && (
              <div className="flex justify-between text-emerald-700 font-bold">
                <span>Customer Savings Today</span>
                <span className="font-mono">-{formatMoney(totals.totalMrpSavings, cur)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-2 border-t border-slate-300">
              <span className="font-heading text-base font-bold text-slate-900">Total due</span>
              <span className="font-heading text-2xl font-extrabold text-emerald-800 font-mono">
                {formatMoney(totals.grandTotal, cur)}
              </span>
            </div>
            <button
              type="button"
              disabled={lines.length === 0}
              onClick={() => {
                setCashTendered(String(totals.grandTotal));
                setPayModalOpen(true);
              }}
              className="w-full py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white font-bold text-sm shadow transition cursor-pointer"
            >
              Checkout & print · F4
            </button>
          </div>
        </div>
      </div>

      {/* Plywood Sheet & Dimension Calculator Modal */}
      {plyCalcProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-bold text-base flex items-center gap-2">
                <Ruler className="w-5 h-5 text-amber-700" />
                Plywood Dimension & Sq.Ft Calculator
              </h3>
              <button
                type="button"
                onClick={() => setPlyCalcProduct(null)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm font-semibold text-slate-900">{plyCalcProduct.name}</div>
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Sheets</span>
                <input
                  type="number"
                  min="1"
                  value={plySheets}
                  onChange={(e) => setPlySheets(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Length (ft)</span>
                <input
                  type="number"
                  min="1"
                  value={plyLen}
                  onChange={(e) => setPlyLen(Math.max(1, Number(e.target.value) || 8))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Width (ft)</span>
                <input
                  type="number"
                  min="1"
                  value={plyWid}
                  onChange={(e) => setPlyWid(Math.max(1, Number(e.target.value) || 4))}
                  className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </label>
            </div>
            {(() => {
              const res = calculatePlywoodPricing(plyCalcProduct, plySheets, plyLen, plyWid);
              return (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs space-y-1">
                  <div className="font-mono font-bold text-amber-950">{res.summary}</div>
                  <div className="flex justify-between">
                    <span>Rate per sq.ft:</span>
                    <span className="font-mono font-semibold">{formatMoney(res.unitPricePerSqft, cur)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-slate-900">
                    <span>Calculated Taxable Amount:</span>
                    <span className="font-mono">{formatMoney(res.totalAmount, cur)}</span>
                  </div>
                </div>
              );
            })()}
            <button
              type="button"
              onClick={confirmPlywoodAdd}
              className="w-full py-2.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-sm cursor-pointer"
            >
              Add Calculated Sheets to Bill
            </button>
          </div>
        </div>
      )}

      {/* Tender & Payment Modal */}
      {payModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-bold text-lg text-slate-900">
                Complete Payment & Print
              </h3>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-center">
              <div className="text-xs font-semibold text-emerald-800">Amount Due</div>
              <div className="font-heading text-3xl font-extrabold text-emerald-950 font-mono">
                {formatMoney(totals.grandTotal, cur)}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 text-xs font-bold">
              {(
                [
                  { id: 'UPI', label: 'UPI QR', icon: FileText },
                  { id: 'CASH', label: 'Cash', icon: DollarSign },
                  { id: 'CARD', label: 'Card', icon: CreditCard },
                  { id: 'SPLIT', label: 'Split', icon: Calculator },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={`py-2.5 rounded-xl border flex flex-col items-center gap-1 cursor-pointer ${
                    paymentMethod === m.id
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  <m.icon className="w-4 h-4" />
                  {m.label}
                </button>
              ))}
            </div>

            {paymentMethod === 'CASH' && (
              <div className="space-y-2 text-xs">
                <label className="block font-semibold">Cash Tendered ({cur})</label>
                <input
                  type="number"
                  value={cashTendered}
                  onChange={(e) => setCashTendered(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm font-bold"
                />
                <div className="flex justify-between font-mono font-bold text-emerald-800 bg-slate-50 px-3 py-2 rounded-lg">
                  <span>Change Due:</span>
                  <span>
                    {formatMoney(Math.max(0, round2((Number(cashTendered) || 0) - totals.grandTotal)), cur)}
                  </span>
                </div>
              </div>
            )}

            {paymentMethod === 'CARD' && (
              <div className="text-xs space-y-1">
                <label className="font-semibold">Card Last 4 Digits</label>
                <input
                  value={cardLast4}
                  maxLength={4}
                  onChange={(e) => setCardLast4(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            )}

            {paymentMethod === 'UPI' && (
              <div className="text-xs space-y-1">
                <label className="font-semibold">UPI Transaction Reference</label>
                <input
                  value={upiRef}
                  onChange={(e) => setUpiRef(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            )}

            {paymentMethod === 'SPLIT' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <label>
                  Cash
                  <input
                    type="number"
                    value={splitCash}
                    onChange={(e) => setSplitCash(e.target.value)}
                    className="w-full mt-1 px-2 py-1.5 rounded border border-slate-300 font-mono"
                  />
                </label>
                <label>
                  Card
                  <input
                    type="number"
                    value={splitCard}
                    onChange={(e) => setSplitCard(e.target.value)}
                    className="w-full mt-1 px-2 py-1.5 rounded border border-slate-300 font-mono"
                  />
                </label>
                <label>
                  UPI
                  <input
                    type="number"
                    value={splitUpi}
                    onChange={(e) => setSplitUpi(e.target.value)}
                    className="w-full mt-1 px-2 py-1.5 rounded border border-slate-300 font-mono"
                  />
                </label>
              </div>
            )}

            {errorMsg && <div role="alert" className="text-sm text-red-800">{errorMsg}</div>}
            <button
              type="button"
              disabled={processing}
              onClick={completePosSale}
              className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {processing ? 'Finalizing Bill...' : 'Complete Sale & Open Printable Receipt'}
            </button>
          </div>
        </div>
      )}

      {/* Cash Drawer Shift Modal */}
      {shiftModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-bold text-base">Register Cash Shift & Z-Report</h3>
              <button
                type="button"
                onClick={() => setShiftModalOpen(false)}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {activeShift ? (
              <div className="space-y-3">
                <div className="bg-slate-50 rounded-xl p-3 space-y-1 font-mono">
                  <div>Cashier: {activeShift.cashierName}</div>
                  <div>Opening Float: {formatMoney(activeShift.openingCash, cur)}</div>
                  <div>Total Shift Sales: {formatMoney(activeShift.totalSales, cur)}</div>
                  <div className="font-bold text-emerald-800">
                    Expected Drawer Cash: {formatMoney(activeShift.expectedCash, cur)}
                  </div>
                </div>
                <label className="block font-semibold">
                  Counted Closing Cash ({cur})
                  <input
                    type="number"
                    value={actualCash}
                    onChange={(e) => setActualCash(e.target.value)}
                    placeholder={String(activeShift.expectedCash)}
                    className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    await api.closeShift(
                      activeShift.id,
                      Number(actualCash) || activeShift.expectedCash
                    );
                    setActiveShift(null);
                    setShiftModalOpen(false);
                  }}
                  className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold cursor-pointer"
                >
                  Close Shift & Generate Z-Report
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block font-semibold">
                  Opening Cash Float ({cur})
                  <input
                    type="number"
                    value={openingCash}
                    onChange={(e) => setOpeningCash(e.target.value)}
                    className="w-full mt-1 px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    const { shift } = await api.openShift({
                      storeId: activeStore.id,
                      registerId: 'REG-01',
                      cashierName: 'Kavya M.',
                      openingCash: Number(openingCash) || 0,
                    });
                    setActiveShift(shift);
                    setShiftModalOpen(false);
                  }}
                  className="w-full py-2.5 rounded-xl bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  Open Register Shift
                </button>
              </div>
            )}
          </div>
        </div>
      )}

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
          onAddToCart={addProductToBill}
          onClose={() => setDetailProduct(null)}
        />
      )}

      {scannerOpen && (
        <BarcodeScannerModal
          products={products}
          title="POS Barcode Scanner"
          subtitle="Scan product barcode to add directly to active bill"
          onScanMatched={(prod) => {
            addProductToBill(prod);
            setScannerOpen(false);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
};
