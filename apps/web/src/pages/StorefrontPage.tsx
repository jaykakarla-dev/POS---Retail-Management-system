import { StorePicker } from '../components/StorePicker';
import { BasketSummary } from '../components/BasketSummary';
import { useStoreCart } from '../lib/useStoreCart';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Wordmark, MobileNavigation } from '../components/WorkspaceShell';
import { CategoryMenu } from '../components/CategoryMenu';
import { FloatingCart } from '../components/FloatingCart';
import './storefront.css';
import './shop-nav.css';
import { catalogueFilters } from '../lib/catalogue';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  House, LayoutGrid, ListFilter, Menu, CheckCircle2,
  ChevronDown,
  Images,
  ArrowLeft,
  MapPin,
  Minus,
  Navigation,
  Package,
  Plus,
  Printer,
  ShoppingBag,
  ShoppingCart,
  ArrowRight, ChevronLeft, ChevronRight,
  Tag,
  Receipt,
  X,
} from 'lucide-react';
import type { DeliveryAssignment, Order, Product } from '@aurelia/shared';
import { calculateLineItem, calculatePlywoodPricing, round2 } from '@aurelia/shared';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { api } from '../lib/api';
import { useRealtimeChannel } from '../hooks/useRealtime';
import { CustomerAuthModal } from '../components/auth/AuthPanels';
import { LiveGpsMap } from '../components/maps/LiveGpsMap';
import { PrintBillModal } from '../components/print/PrintModal';
import { formatMoney } from '../components/print/ThermalReceipt';
import { ProductDetailModal } from '../components/products/ProductDetailModal';

interface CartEntry {
  product: Product;
  qty: number;
  dimensionSummary?: string;
}

const VERTICAL_BADGE: Record<string, string> = {
  supermarket: 'Supermarket & Grocery',
  plywood: 'Plywood & Hardware',
  furniture: 'Furniture & Decor',
  electronics: 'Electronics & Tech',
  pharmacy: 'Pharmacy & Wellness',
  custom: 'Custom Retail',
};

export const StorefrontPage: React.FC = () => {
  const {
    stores,
    activeStore,
    products,
    categories: storeCategories,
    catalogueLoading, error,
    setActiveStoreId,
    refreshProducts,
  } = useStore();
  const { customerSession, logoutRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('q') || '';
  const selectedCategory = searchParams.get('category') || 'All';
  const location = useLocation();
  const navigate = useNavigate();
  const categoriesOpen = location.hash === '#categories';
  const menuOpen = location.hash === '#menu';
  const listMode = searchParams.get('view') === 'products';
  function showCategories(open: boolean) {
    if (open === categoriesOpen) return;
    if (!open && location.state?.mobileMenu) navigate(-1);
    else navigate(location.pathname+location.search+(open?'#categories':''), {
      replace:!open || menuOpen,
      state:open?{mobileMenu:true}:null,
    });
  }
  function showPage(list: boolean) {
    navigate(list?'/?view=products':'/',{replace:categoriesOpen || menuOpen});
    window.scrollTo(0,0);
  }
  useEffect(() => {
    if (!location.hash && location.state?.browseStore) {
      window.scrollTo(0,0);
    }
  }, [location]);
  const [slide,setSlide] = useState(0);
  const [sort,setSort] = useState('featured');
  const [cart, setCart] = useStoreCart(activeStore?.id, customerSession?.user.id, products);
  const cartOpen = !!customerSession && location.hash === '#cart';
  const ordersModalOpen = !!customerSession && location.hash === '#orders';
  function setPanel(panel: 'cart' | 'orders', open: boolean) {
    if (open) {
      navigate(location.pathname + location.search + '#' + panel, { state: { shoppingPanel: true } });
    } else if (location.hash === '#' + panel) {
      if (location.state?.shoppingPanel) navigate(-1);
      else navigate(location.pathname + location.search, { replace: true });
    }
  }
  const setCartOpen = (open: boolean) => setPanel('cart', open);
  const setOrdersModalOpen = (open: boolean) => setPanel('orders', open);
  const [cartItemsExpanded, setCartItemsExpanded] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authPrompt, setAuthPrompt] = useState<string | null>(null);
  const [pendingAdd, setPendingAdd] = useState<{ product: Product; qty: number } | null>(null);
  const [confirmedAdd, setConfirmedAdd] = useState<{ product: Product; qty: number } | null>(null);
  useEffect(() => {
    if (!confirmedAdd || !customerSession || !products.length) return;
    const current = products.find(product => product.id === confirmedAdd.product.id);
    if (current && current.stockQty > 0) applyCartAddition(current, confirmedAdd.qty);
    setConfirmedAdd(null);
  }, [confirmedAdd, customerSession, products]);

  const [detailProduct, setDetailProduct] = useState<Product | null>(null);

  // Checkout state
  const [customerName, setCustomerName] = useState(() => customerSession?.user.name ?? '');
  const [customerPhone, setCustomerPhone] = useState(() => customerSession?.user.phone ?? '');

  useEffect(() => {
    setCustomerName(customerSession?.user.name ?? '');
    setCustomerPhone(customerSession?.user.phone ?? '');
    setDeliveryAddress(customerSession?.user.email === 'ananya@aureliapos.io'
      ? '14 HAL 3rd Stage, Domlur, Bengaluru' : '');
    if (!customerSession) {
      clearShoppingState();
      setConfirmedAdd(null);
      setPrintOrder(null);
    }
  }, [customerSession]);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryLat, setDeliveryLat] = useState(12.9612);
  const [deliveryLng, setDeliveryLng] = useState(77.6387);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'COD'>('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);

  // Orders & Live Tracking state
  const [checkoutError,setCheckoutError] = useState('');
  const [ordersError,setOrdersError] = useState('');
  const [fetchingOrders,setFetchingOrders] = useState(false);
  const [requestOrders,setRequestOrders] = useState(false);
  const cartPanel = useRef<HTMLDialogElement>(null);
  const ordersPanel = useRef<HTMLDialogElement>(null);
  const [customerTrips, setCustomerTrips] = useState<DeliveryAssignment[]>([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [trackedDelivery, setTrackedDelivery] = useState<DeliveryAssignment | null>(null);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);

  useEffect(() => {
    const panel = cartOpen ? cartPanel.current : ordersModalOpen ? ordersPanel.current : null;
    if (!panel) return;
    if (cartOpen) setCartItemsExpanded(true);
    panel.showModal();
    return () => panel.close();
  }, [cartOpen,ordersModalOpen]);

  // Live WebSocket updates for tracked delivery
  useRealtimeChannel(
    [
      activeStore ? `store:${activeStore.id}` : '',
      trackedDelivery ? `delivery:${trackedDelivery.id}` : '',
    ].filter(Boolean),
    (msg) => {
      if ((msg.type === 'delivery:gps' || msg.type === 'delivery:updated') && msg.payload) {
        const d = msg.payload as DeliveryAssignment;
        if (trackedDelivery && d.id === trackedDelivery.id) {
          setTrackedDelivery(d);
        }
      }
    }
  );

  const categories = useMemo(() => catalogueFilters(storeCategories, products), [storeCategories, products]);

  useEffect(() => {
    if (selectedCategory !== 'All' && categories.length > 1 && !categories.includes(selectedCategory)) {
      const next = new URLSearchParams(searchParams);
      next.delete('category');
      setSearchParams(next, { replace: true });
    }
  }, [activeStore?.id, categories, selectedCategory, searchParams, setSearchParams]);

  function handleSelectCategory(cat: string, list = true) {
    window.scrollTo(0,0);
    const next = new URLSearchParams();
    if (list) next.set('view','products');
    if (cat === 'All') {
      next.delete('category');
    } else {
      next.set('category', cat);
    }
    setSearchParams(next, { replace: categoriesOpen || menuOpen });
  }

  const filterStrip = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const strip = filterStrip.current;
    if (!strip) return;
    const measure = () => setOverflow(strip.scrollWidth > strip.parentElement!.clientWidth + 1);
    const observer = new ResizeObserver(measure);
    observer.observe(strip.parentElement!);
    for (const child of strip.children) observer.observe(child);
    measure();
    return () => observer.disconnect();
  }, [categories, activeStore]);
  function scrollFilters(direction: number) {
    const strip = filterStrip.current;
    if (strip) strip.scrollBy({ left: direction * strip.clientWidth * .85 });
  }
  useEffect(() => {
    const strip = filterStrip.current;
    const active = strip?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    if (strip && active) {
      const bounds = strip.getBoundingClientRect();
      const item = active.getBoundingClientRect();
      if (item.left < bounds.left || item.right > bounds.right) {
        strip.scrollLeft += item.left - bounds.left - (bounds.width - item.width) / 2;
      }
    }
  }, [selectedCategory, categories]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matches = products.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
    if (sort==='low') matches.sort((a,b)=>a.price-b.price);
    if (sort==='high') matches.sort((a,b)=>b.price-a.price);
    if (sort==='name') matches.sort((a,b)=>a.name.localeCompare(b.name));
    return matches;
  }, [products, selectedCategory, search,sort]);

  const cartSummary = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    let savings = 0;
    let totalCount = 0;
    for (const entry of cart) {
      const calc = calculateLineItem({
        mrp: entry.product.mrp,
        unitPrice: entry.product.price,
        qty: entry.qty,
        taxRate: entry.product.taxRate,
      });
      subtotal = round2(subtotal + calc.taxableValue);
      taxTotal = round2(taxTotal + calc.taxAmt);
      savings = round2(savings + calc.mrpSavings);
      totalCount += entry.qty;
    }
    const deliveryFee = cart.length > 0 ? 35 : 0;
    const grandTotal = round2(subtotal + taxTotal + deliveryFee);
    return { subtotal, taxTotal, savings, deliveryFee, grandTotal, totalCount };
  }, [cart]);

  function applyCartAddition(product: Product, addQty: number) {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        const nextQty = Math.min(product.stockQty, next[idx].qty + addQty);
        next[idx] = {
          ...next[idx],
          qty: nextQty,
          dimensionSummary:
            product.dimensions && activeStore?.vertical === 'plywood'
              ? calculatePlywoodPricing(product, nextQty).summary
              : next[idx].dimensionSummary,
        };
        return next;
      }
      const initialQty = Math.min(product.stockQty, addQty);
      return [
        ...prev,
        {
          product,
          qty: initialQty,
          dimensionSummary:
            product.dimensions && activeStore?.vertical === 'plywood'
              ? calculatePlywoodPricing(product, initialQty).summary
              : undefined,
        },
      ];
    });
  }

  function addToCart(product: Product, addQty = 1) {
    if (!customerSession) {
      setPendingAdd({ product, qty: addQty });
      setAuthPrompt('Please sign in or register before adding products to your cart.');
      setAuthModalOpen(true);
      return;
    }
    applyCartAddition(product, addQty);
  }

  function updateCartQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item;
          const nextQty = Math.min(item.product.stockQty, item.qty + delta);
          if (nextQty <= 0) return null;
          return {
            ...item,
            qty: nextQty,
            dimensionSummary:
              item.product.dimensions && activeStore?.vertical === 'plywood'
                ? calculatePlywoodPricing(item.product, nextQty).summary
                : item.dimensionSummary,
          };
        })
        .filter((x): x is CartEntry => x !== null)
    );
  }

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) { setCheckoutError('Location unavailable. Enter your delivery address.'); return; }
    setCheckoutError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDeliveryLat(Number(pos.coords.latitude.toFixed(6)));
        setDeliveryLng(Number(pos.coords.longitude.toFixed(6)));
        setDeliveryAddress(
          `Pinned GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
        );
      },
      () => {
        setCheckoutError('Could not access GPS. Check the delivery address before placing your order.');
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStore || cart.length === 0) return;
    if (!customerSession) {
      setAuthPrompt('Please sign in to place your order.');
      setAuthModalOpen(true);
      return;
    }
    if (!customerName.trim() || !customerPhone.trim() || !deliveryAddress.trim()) {
      setCheckoutError('Enter a name, phone and delivery address.');
      return;
    }
    setCheckoutError('');
    setSubmitting(true);
    setOrderNotice(null);
    try {
      const { order, deliveryId } = await api.createOrder({
        storeId: activeStore.id,
        channel: 'WEB',
        customerName,
        customerPhone,
        deliveryAddress,
        deliveryLat,
        deliveryLng,
        requiresDelivery: true,
        paymentMethod,
        deliveryFee: cartSummary.deliveryFee,
        items: cart.map((c) => ({
          productId: c.product.id,
          qty: c.qty,
          dimensionSummary: c.dimensionSummary,
        })),
      });
      setCart([]);
      setCartOpen(false);
      setOrderNotice(`Order ${order.orderNumber} placed! Live GPS delivery dispatched.`);
      await refreshProducts();
      setPrintOrder(order);
      if (deliveryId) {
        try {
          const { delivery } = await api.getDelivery(deliveryId);
          setTrackedDelivery(delivery);
        } catch {
          setOrderNotice(`Order ${order.orderNumber} placed. Open Orders to retry tracking.`);
        }
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setSubmitting(false);
    }
  }

  function openMyOrders() {
    if (!customerSession) {
      setRequestOrders(true);
      setAuthPrompt('Sign in to view your orders and bills.');
      setAuthModalOpen(true);
    } else setOrdersModalOpen(true);
  }

  useEffect(() => {
    if (!ordersModalOpen || !activeStore || !customerSession) return;
    let current = true;
    setOrdersError('');
    setFetchingOrders(true);
    setRecentOrders([]);
    setCustomerTrips([]);
    api.getCustomerHistory(activeStore.id, customerSession.token).then(({orders, deliveries})=>{
      if (current) {
        setRecentOrders(orders);
        setCustomerTrips(deliveries);
      }
    }).catch(()=>{if(current)setOrdersError('Could not load your orders. Please reopen Orders to retry.')})
      .finally(()=>{if(current)setFetchingOrders(false)});
    return ()=>{current=false};
  }, [ordersModalOpen,activeStore,customerSession]);

  if (!activeStore) {
    return error ? null : (
      <div className="catalogue-loading" role="status"><ShoppingBag /> Opening your store…</div>
    );
  }

  const cur = activeStore.currencySymbol || '₹';
  const featured = ['FM-1022','FM-1005','FM-1006'].map(sku=>products.find(p=>p.sku===sku)).filter((p):p is Product=>!!p);
  const slides = featured.length?featured:products.slice(0,4);
  const hero = slides[slide%slides.length];
  const home = !listMode && !search && selectedCategory==='All';
  const activeTab = menuOpen ? 'Menu' : categoriesOpen ? 'Categories' : home ? 'Home' : 'Products';
  function clearShoppingState(){
    setTrackedDelivery(null); setCustomerTrips([]); setSlide(0);
    setRecentOrders([]); setOrderNotice(null); setCheckoutError(''); setPendingAdd(null);
    setDeliveryAddress(''); setDeliveryLat(12.9612); setDeliveryLng(77.6387);
  }

  return (
    <div className="shop">
      <header className="shop-header no-print">
        <div className="shop-width mainbar">
          <Wordmark/>
          <StorePicker stores={stores} activeStore={activeStore} onSelect={id => {
            if (id === activeStore.id) return;
            setActiveStoreId(id);
            handleSelectCategory('All', false);
            clearShoppingState();
          }} />
          <CategoryMenu key={activeStore.id} names={categories} selected={selectedCategory} choose={handleSelectCategory}
            inspect={setDetailProduct} open={categoriesOpen} onOpenChange={showCategories}/>
          <div className="shop-actions">
            <button onClick={openMyOrders} aria-label="Track orders and bills"><Receipt size={19}/><span>Orders</span></button>
            {customerSession?<button title={customerSession.user.name} aria-label="Logout" onClick={()=>{clearShoppingState();logoutRole('customer')}}><span>Logout</span><ArrowRight size={18}/></button>:
              <button aria-label="Customer login or register" onClick={()=>setAuthModalOpen(true)}><ArrowLeft size={18}/><span>Sign in</span></button>}
          </div>
        </div>
      </header>
      <nav className="shop-dock no-print" aria-label="Shopping navigation">
        <button aria-current={activeTab==='Home'?'page':undefined} onClick={()=>showPage(false)}><House/>Home</button>
        <button data-catalog-toggle="true" aria-expanded={categoriesOpen} onClick={()=>showCategories(!categoriesOpen)}><LayoutGrid/>Categories</button>
        <button aria-current={activeTab==='Products'?'page':undefined} onClick={()=>showPage(true)}><ListFilter/>Products</button>
        <button aria-expanded={menuOpen} aria-haspopup="dialog" onClick={()=>navigate(location.pathname+location.search+'#menu',{replace:categoriesOpen,state:{mobileMenu:true}})}><Menu/>Menu</button>
      </nav>
      <MobileNavigation storefront inspect={setDetailProduct} onSearch={q => {
        setSearchParams({ view: 'products', q: q.trim() }, { replace: true });
        window.scrollTo(0, 0);
      }} />
      <BasketSummary cart={cart} currency={cur} onOpen={() => setCartOpen(true)} />
      <FloatingCart count={cartSummary.totalCount} onOpen={()=>setCartOpen(true)} bottomOffset={164}/>

      {home && hero && <section className="shop-width feature">
        <img key={hero.id} src={hero.imageUrl} alt={hero.name} fetchPriority="high"/>
        <div className="feature-copy">
          <small>{VERTICAL_BADGE[activeStore.vertical]} &nbsp; / &nbsp; {activeStore.city}</small>
          <h1>{activeStore.name}</h1>
          <p>{activeStore.tagline}</p>
          <button onClick={()=>handleSelectCategory(hero.category)}>Shop {hero.category} <ArrowRight size={18}/></button>
        </div>
        {slides.length>1 && <div className="slide-controls">
          <button aria-label="Previous feature" onClick={()=>setSlide((slide+slides.length-1)%slides.length)}><ChevronLeft size={18}/></button>
          <span>{slide%slides.length+1} / {slides.length}</span>
          <button aria-label="Next feature" onClick={()=>setSlide((slide+1)%slides.length)}><ChevronRight size={18}/></button>
        </div>}
      </section>}

      {orderNotice && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-4">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-50 border border-emerald-300 px-4 py-3 text-sm text-emerald-900">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>{orderNotice}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss order message" onClick={() => setOrderNotice(null)}
              className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Live Active GPS Banner if tracking */}
      {trackedDelivery && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 mt-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-700">
                  <Navigation className="w-4 h-4" />
                  Live Delivery GPS · {trackedDelivery.orderNumber}
                </div>
                <h2 className="font-heading text-lg font-bold text-slate-900 mt-0.5">
                  Courier {trackedDelivery.driverName} ({trackedDelivery.vehicleNo}) — {trackedDelivery.status}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setTrackedDelivery(null)}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg bg-slate-100 cursor-pointer"
              >
                Hide Map
              </button>
            </div>
            <LiveGpsMap delivery={trackedDelivery} heightClass="h-72" />
          </div>
        </section>
      )}

      {/* Main Catalog Area */}
      <main className="shop-width catalogue">
        <div className="catalogue-heading">
          <h2>{search?'Results for “' + search + '”':selectedCategory==='All'?'All products':selectedCategory} <small>{filteredProducts.length}</small></h2>
          <select aria-label="Sort products" value={sort} onChange={e=>setSort(e.target.value)}>
            <option value="featured">Featured</option><option value="low">Price ↑</option><option value="high">Price ↓</option><option value="name">Name A–Z</option>
          </select>
        </div>
        <div className="category-controls">
          {overflow && <button aria-label="Previous categories" onClick={() => scrollFilters(-1)}><ChevronLeft size={18} /></button>}
          <div ref={filterStrip} className="category-strip">
            {categories.map(cat=><button key={cat} aria-pressed={selectedCategory===cat} onClick={()=>handleSelectCategory(cat)}>{cat}</button>)}
          </div>
          {overflow && <button aria-label="More categories" onClick={() => scrollFilters(1)}><ChevronRight size={18} /></button>}
        </div>
        {/* Product Grid */}
        {catalogueLoading && !products.length ? (
          <div className="merch-grid" role="status" aria-label="Loading products">
            {[0,1,2,3].map(i => <div key={i} className="product-skeleton" />)}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
            <Package className="w-10 h-10 text-slate-400 mx-auto mb-3" />
            <h3 className="font-heading text-lg font-bold text-slate-800">No matching products</h3>
            <p className="text-sm text-slate-500 mt-1">
              <button className="underline" onClick={()=>handleSelectCategory('All')}>Clear filters and show all products</button>
            </p>
          </div>
        ) : (
          <div className="merch-grid">
            {filteredProducts.map((product) => {
              const inCart = cart.find((c) => c.product.id === product.id);
              const discountPct =
                product.mrp > product.price
                  ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
                  : 0;
              const plyPrice =
                product.dimensions && activeStore.vertical === 'plywood'
                  ? calculatePlywoodPricing(product, 1)
                  : null;

              return (
                <article
                  key={product.id}
                  className="group bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md hover:border-emerald-300 transition flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setDetailProduct(product)}
                    className="relative aspect-[10/7] w-full bg-slate-100 overflow-hidden text-left cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    aria-label={`View 4 photos of ${product.name}`}
                  >
                    <img
                      loading="lazy" src={product.imageUrl}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-300"
                    />
                    {discountPct > 0 && (
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-orange-600 text-white px-2.5 py-0.5 text-[11px] font-bold shadow-xs">
                        <Tag className="w-3 h-3" />
                        {discountPct}% OFF
                      </span>
                    )}
                    <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/85 text-white px-2 py-0.5 text-[10px] font-bold">
                      <Images className="w-3 h-3 text-emerald-400" />
                      {product.model3dUrl ? '4 Photos · 3D' : '4 Photos'}
                    </span>
                    <span
                      className={`absolute bottom-2.5 right-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-mono font-bold ${
                        product.stockQty <= product.reorderLevel
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : 'bg-white/95 text-slate-800 border border-slate-200'
                      }`}
                    >
                      {product.stockQty > 0 ? `${product.stockQty} ${product.unit} left` : 'Out of Stock'}
                    </span>
                  </button>

                  <div className="p-4 flex-1 flex flex-col">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                      {product.category}
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailProduct(product)}
                      className="text-left font-heading font-bold text-slate-900 hover:text-emerald-700 text-sm mt-1 line-clamp-2 cursor-pointer"
                    >
                      {product.name}
                    </button>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2 flex-1">
                      {product.description}
                    </p>

                    {/* Vertical Specs */}
                    {plyPrice && product.dimensions && (
                      <div className="mt-2 text-[11px] font-mono bg-amber-50 text-amber-900 border border-amber-200 rounded-lg px-2 py-1">
                        {product.dimensions.lengthFt}×{product.dimensions.widthFt}ft ·{' '}
                        {product.dimensions.thicknessMm}mm · {cur}
                        {plyPrice.unitPricePerSqft}/sq.ft
                      </div>
                    )}
                    {product.trackBatch && product.expiryDate && (
                      <div className="mt-2 text-[11px] font-mono bg-teal-50 text-teal-900 border border-teal-200 rounded-lg px-2 py-1">
                        Batch {product.batchNo} · Exp {product.expiryDate}
                      </div>
                    )}
                    {product.trackSerial && (
                      <div className="mt-2 text-[11px] font-mono bg-blue-50 text-blue-900 border border-blue-200 rounded-lg px-2 py-1">
                        Serial & Warranty Verified
                      </div>
                    )}

                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-heading text-lg font-extrabold text-slate-900">
                            {formatMoney(product.price, cur)}
                          </span>
                          <span className="text-[11px] text-slate-500">/{product.unit}</span>
                        </div>
                        {product.mrp > product.price && (
                          <div className="text-[11px] text-slate-400 line-through font-mono">
                            MRP {formatMoney(product.mrp, cur)}
                          </div>
                        )}
                      </div>

                      {inCart ? (
                        <div className="inline-flex items-center rounded-xl bg-emerald-700 text-white">
                          <button
                            type="button"
                            onClick={() => updateCartQty(product.id, -1)}
                            aria-label={`Decrease quantity of ${product.name}`}
                            className="p-2 hover:bg-emerald-800 rounded-l-xl cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 font-mono text-xs font-bold">{inCart.qty}</span>
                          <button
                            type="button"
                            disabled={inCart.qty>=product.stockQty} onClick={() => updateCartQty(product.id, 1)}
                            aria-label={`Increase quantity of ${product.name}`}
                            className="p-2 hover:bg-emerald-800 rounded-r-xl cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={product.stockQty <= 0}
                          onClick={() => addToCart(product)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white px-3.5 py-2 text-xs font-bold transition cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          Add
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      <footer className="shop-width shop-footer"><strong>{activeStore.name}</strong> · {activeStore.address} · {activeStore.taxLabel}IN {activeStore.taxId}</footer>
      {/* Animated Right-Side Checkout Cart Sidebar (Slides Right-to-Left + Wraps Cards Down Smoothly) */}
      <dialog ref={cartPanel} onCancel={()=>setCartOpen(false)}
        className="checkout-dialog no-print"
        aria-label="Shopping Cart Sidebar"
        onClick={(e) => {
          if (e.target === e.currentTarget) setCartOpen(false);
        }}
      >
        <aside
          className={`w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col transform transition-transform duration-300 ease-out ${
            cartOpen ? 'translate-x-0' : 'translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50/90 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-heading font-bold text-base sm:text-lg text-slate-900 truncate">
                  Your Cart ({cartSummary.totalCount})
                </h2>
                <p className="text-[11px] text-slate-500 truncate">{activeStore.name}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              aria-label="Close cart sidebar"
              className="min-w-[40px] min-h-[40px] rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar">
            {cart.length === 0 ? (
              <div className="text-center py-12 space-y-3 text-slate-500 text-sm">
                <p>Your cart is empty. Add items from {activeStore.name}.</p>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200 bg-slate-50/60 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setCartItemsExpanded((prev) => !prev)}
                    aria-expanded={cartItemsExpanded}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-slate-800 bg-slate-100/80 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <span>
                      Cart Items ({cart.length} {cart.length === 1 ? 'item' : 'items'}) ·{' '}
                      <span className="font-mono text-emerald-800">
                        {formatMoney(cartSummary.subtotal + cartSummary.taxTotal, cur)}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 transition-transform duration-300 ${
                        cartItemsExpanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <div inert={!cartItemsExpanded}
                    className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                      cartItemsExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="p-2.5 space-y-2.5">
                        {cart.map((entry) => {
                          const calc = calculateLineItem({
                            mrp: entry.product.mrp,
                            unitPrice: entry.product.price,
                            qty: entry.qty,
                            taxRate: entry.product.taxRate,
                          });
                          return (
                            <div
                              key={entry.product.id}
                              className="p-2.5 rounded-xl border border-slate-200 bg-white shadow-2xs flex flex-wrap sm:flex-nowrap items-center gap-3"
                            >
                              <img
                                src={entry.product.imageUrl}
                                alt={entry.product.name}
                                className="w-16 h-14 rounded-lg object-contain border border-slate-200 shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="font-semibold text-xs text-slate-900 leading-snug break-words">
                                  {entry.product.name}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {entry.product.category}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
                                  <span className="text-slate-600">
                                    {formatMoney(entry.product.price, cur)} × {entry.qty} {entry.product.unit}
                                  </span>
                                  <span className="font-bold text-emerald-800">
                                    = {formatMoney(calc.lineTotal, cur)}
                                  </span>
                                </div>
                                {entry.dimensionSummary && (
                                  <div className="text-[10px] font-mono text-amber-800 mt-0.5">
                                    {entry.dimensionSummary}
                                  </div>
                                )}
                              </div>
                              <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 ml-auto shrink-0">
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(entry.product.id, -1)}
                                  aria-label={`Remove one ${entry.product.name}`}
                                  className="p-1.5 hover:bg-slate-200/70 rounded-l-lg cursor-pointer"
                                >
                                  <Minus className="w-3.5 h-3.5" />
                                </button>
                                <span className="px-2 font-mono text-xs font-bold">{entry.qty}</span>
                                <button
                                  type="button"
                                  disabled={entry.qty>=entry.product.stockQty} onClick={() => updateCartQty(entry.product.id, 1)}
                                  aria-label={`Add one ${entry.product.name}`}
                                  className="p-1.5 hover:bg-slate-200/70 rounded-r-lg cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                <form id="store-checkout-form" onSubmit={handleCheckout} className="space-y-3 pt-2 border-t border-slate-200">
                  <h3 className="font-heading font-bold text-sm text-slate-900">
                    Delivery Details & GPS Drop-off
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      aria-label="Full name" autoComplete="name" placeholder="Full name"
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                    <input
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      aria-label="Phone" autoComplete="tel" type="tel" placeholder="Phone"
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    aria-label="Full delivery address" autoComplete="street-address" placeholder="Full delivery address"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                      {deliveryLat.toFixed(4)}, {deliveryLng.toFixed(4)}
                    </span>
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      className="text-emerald-700 font-semibold hover:underline cursor-pointer"
                    >
                      Use Browser GPS
                    </button>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-slate-700 mb-1.5">Payment Mode</div>
                    <div className="grid grid-cols-3 gap-2">
                      {(['UPI', 'CARD', 'COD'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          aria-pressed={paymentMethod===m} onClick={() => setPaymentMethod(m)}
                          className={`py-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                            paymentMethod === m
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                </form>
              </>
            )}
          </div>

          {cart.length > 0 && (
            <div className="border-t border-slate-200 p-4 sm:p-5 bg-slate-50 space-y-2 text-xs pb-[max(1rem,env(safe-area-inset-bottom))] shrink-0">
              <div className="flex justify-between">
                <span>Taxable Subtotal</span>
                <span className="font-mono">{formatMoney(cartSummary.subtotal, cur)}</span>
              </div>
              <div className="flex justify-between">
                <span>{activeStore.taxLabel} Tax</span>
                <span className="font-mono">{formatMoney(cartSummary.taxTotal, cur)}</span>
              </div>
              <div className="flex justify-between">
                <span>Express Delivery Fee</span>
                <span className="font-mono">{formatMoney(cartSummary.deliveryFee, cur)}</span>
              </div>
              {cartSummary.savings > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>MRP Savings</span>
                  <span className="font-mono">-{formatMoney(cartSummary.savings, cur)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total Payable</span>
                <span className="font-mono">{formatMoney(cartSummary.grandTotal, cur)}</span>
              </div>
              {checkoutError && <p role="alert" className="text-red-800 font-semibold">{checkoutError}</p>}
              <button
                type="submit"
                form="store-checkout-form"
                disabled={submitting}
                className="w-full mt-2 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm shadow transition cursor-pointer"
              >
                {submitting ? 'Confirming & Dispatching...' : 'Place Order & Track Live GPS'}
              </button>
            </div>
          )}
        </aside>
      </dialog>

      {/* Orders & Tracking Modal */}
      {ordersModalOpen && (
        <dialog aria-label="Your orders" ref={ordersPanel} onCancel={()=>setOrdersModalOpen(false)} className="orders-dialog">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 className="font-heading font-bold text-lg">
                Recent Orders & Printable Bills — {activeStore.name}
              </h2>
              <button
                type="button"
                aria-label="Close orders" onClick={() => setOrdersModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 divide-y divide-slate-200">
              {ordersError ? <p role="alert" className="text-red-800">{ordersError}</p> : fetchingOrders ? <p>Loading orders…</p> : !recentOrders.length && <p>No orders yet for this store.</p>}
              {recentOrders.map((ord) => (
                <div key={ord.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-slate-900">
                        {ord.orderNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        {ord.status}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        {ord.channel}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {ord.customerName} · {ord.items.length} items · {formatMoney(ord.grandTotal, cur)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {ord.requiresDelivery && (
                      <button
                        type="button"
                        onClick={()=>{
                          const delivery=customerTrips.find(trip=>trip.orderId===ord.id);
                          if (!delivery){setOrdersError('Tracking is not available for this order yet.');return}
                          setTrackedDelivery(delivery);setOrdersModalOpen(false);
                          window.scrollTo(0,0);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-50 text-orange-800 border border-orange-200 text-xs font-semibold hover:bg-orange-100 cursor-pointer"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Track GPS
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {setOrdersModalOpen(false);setPrintOrder(ord)}}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Print Bill
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </dialog>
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
          onAddToCart={(p, q) => addToCart(p, q)}
          onClose={() => setDetailProduct(null)}
        />
      )}

      {authModalOpen && (
        <CustomerAuthModal
          storeId={activeStore.id}
          promptMessage={authPrompt}
          onSuccess={() => {
            if (requestOrders) setOrdersModalOpen(true);
            setConfirmedAdd(pendingAdd);
            setAuthPrompt(null);
          }}
          onClose={() => {
            setAuthModalOpen(false); setPendingAdd(null); setRequestOrders(false);
            setAuthPrompt(null);
          }}
        />
      )}
    </div>
  );
};
