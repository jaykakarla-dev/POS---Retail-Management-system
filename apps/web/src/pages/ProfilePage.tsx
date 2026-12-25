import { ShoppingDock } from '../components/ShoppingDock';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ChevronRight, CircleUserRound, LogOut, Mail, MapPin, Package, Phone, Printer, RefreshCw, ShoppingBag } from 'lucide-react';
import type { AuthUser, DeliveryAssignment, Order } from '@aurelia/shared';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { api } from '../lib/api';
import { useStoreCart } from '../lib/useStoreCart';
import { Wordmark } from '../components/WorkspaceShell';
import { initials } from '../components/ProfileEntry';
import { CustomerAuthModal } from '../components/auth/AuthPanels';
import { LiveGpsMap } from '../components/maps/LiveGpsMap';
import { PrintBillModal } from '../components/print/PrintModal';
import { QrSvg } from '../components/print/BarcodeSvg';
import { formatMoney } from '../components/print/ThermalReceipt';
import './profile.css';

export function ProfilePage() {
  const { customerSession, checkingCustomer } = useAuth();
  const { activeStore } = useStore();
  const navigate = useNavigate();
  const { state } = useLocation();
  const home = state?.customerApp ? '/customer-app' : '/';
  const [login, setLogin] = useState(false);
  const goBack = () => state?.fromShop ? navigate(-1) : navigate(home, { replace: true });
  return (
    <><div className="account-page">
      <header className="no-print"><div>
        <Wordmark />
        <button onClick={goBack}><ArrowLeft size={17}/>Continue shopping</button>
      </div></header>
      {customerSession ? (
        <Account key={customerSession.token} user={customerSession.user} token={customerSession.token} home={home} />
      ) : checkingCustomer ? <p role="status" className="account-state">Opening profile…</p> : (
        <main className="account-state">
          <CircleUserRound size={50} />
          <h1>My profile</h1>
          <p>Sign in to see your orders, delivery updates and receipts.</p>
          <button onClick={() => setLogin(true)}>Sign in or register</button>
          {login && <CustomerAuthModal storeId={activeStore?.id} onClose={() => setLogin(false)} />}
        </main>
      )}
    </div>
      <ShoppingDock active="Profile" onProfile={() => {
        if (!customerSession) setLogin(true);
        else window.scrollTo(0, 0);
      }} onPage={products => navigate(state?.customerApp
        ? (products ? '/customer-app#browse' : '/customer-app')
        : (products ? '/?view=products' : '/'))} />
    </>
  );
}

function Account({ user, token, home }: { user: AuthUser; token: string; home: string }) {
  const { logoutRole } = useAuth();
  const { stores, activeStore, products } = useStore();
  const [cart] = useStoreCart(activeStore?.id, user.id, products);
  const navigate = useNavigate();
  const [history, setHistory] = useState<Awaited<ReturnType<typeof api.getCustomerHistory>>>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [receipt, setReceipt] = useState<Order | null>(null);
  const receiptStore = stores.find(store => store.id === receipt?.storeId);
  const [tracking, setTracking] = useState('');
  const [filter, setFilter] = useState('');
  useEffect(() => {
    let current = true;
    setHistory(undefined);
    setFailed(false);
    setTracking('');
    api.getCustomerHistory(filter || null, token)
      .then(data => { if (current) setHistory(data); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [filter, token, revision]);

  return (
    <main className="account-layout">
      <aside>
        <section className="account-card">
          <div className="account-cover"><span>My profile</span>
            <button onClick={() => { void logoutRole('customer'); navigate(home, { replace: true }); }}>
              <LogOut size={16}/> Logout
            </button>
          </div>
          <div className="account-person">
            <b aria-hidden="true">{initials(user.name)}</b>
            <h1>{user.name}</h1>
            <p><Mail size={16}/>{user.email}</p>
            {user.phone && <p><Phone size={16}/>{user.phone}</p>}
          </div>
          {user.phone && <div className="account-loyalty">
            <div><strong>{user.loyaltyPoints ?? 0}</strong> Loyalty points</div>
            <QrSvg value={'AURELIA-LOYALTY:' + user.phone} size={60} />
          </div>}
        </section>
        {cart.length > 0 && <button className="account-cart" onClick={() => navigate(home + '#cart')}>
          <ShoppingBag size={20}/><span>View cart · {cart.reduce((sum, item) => sum + item.qty, 0)}<small>{activeStore?.name}</small></span>
          <ChevronRight size={17}/>
        </button>}
      </aside>
      <section className="account-orders" aria-labelledby="order-heading">
        <div className="account-heading">
          <h2 id="order-heading">My orders</h2>
          <button aria-label="Refresh orders" onClick={() => setRevision(n => n + 1)}><RefreshCw size={18}/></button>
        </div>
        <div className="account-filters">
          <span>Order history</span>
          <select aria-label="Filter order history by store" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="">All stores</option>
            {stores.map(store => <option value={store.id} key={store.id}>{store.name}</option>)}
          </select>
        </div>
        {failed ? <div className="account-state" role="alert">
          <p>Orders couldn’t load. Check your connection or sign in again.</p>
          <button onClick={() => setRevision(n => n + 1)}>Try again</button>
        </div> : !history ? <p className="account-state" role="status">Loading your orders…</p> :
          !history.orders.length ? <div className="account-state">
            <Package size={38}/><h3>{filter ? 'No orders at this store' : 'No orders yet'}</h3>
            <p>Your purchases and receipts will appear here.</p>
          </div> : history.orders.map(order => {
            const store = stores.find(s => s.id === order.storeId);
            const trip = history.deliveries.find(d => d.orderId === order.id && d.storeId === order.storeId);
            const money = (value: number) => formatMoney(value, store?.currencySymbol || '₹');
            return (
              <details className="account-order" key={order.id}>
                <summary>
                  <div>
                    <span className="order-status">{(trip?.status || order.status).replaceAll('_', ' ')}</span>
                    <h3>{store?.name || order.storeId}</h3>
                    <small>{order.orderNumber} · {new Date(order.createdAt).toLocaleDateString('en-IN', {day:'numeric', month:'short',year:'numeric'})}</small>
                  </div>
                  <div className="order-amount"><strong>{money(order.grandTotal)}</strong>
                    <small>{order.items.length} {order.items.length === 1 ? 'item' : 'items'}</small>
                  </div>
                  <ChevronDown size={18}/>
                </summary>
                <div className="order-body">
                  {order.items.map(item => (
                    <div className="order-line" key={item.id}>
                      <div>{item.name}<small>{item.qty} {item.unit} × {money(item.unitPrice)}</small></div>
                      <b>{money(item.lineTotal)}</b>
                    </div>
                  ))}
                  {order.deliveryFee > 0 && <div className="order-line">Delivery <b>{money(order.deliveryFee)}</b></div>}
                  <div className="order-line order-total"><div>Total<small>{order.paymentMethod} · {order.paymentStatus}</small></div>
                    <strong>{money(order.grandTotal)}</strong>
                  </div>
                  <div className="order-tools">
                    {store && <button onClick={() => setReceipt(order)}><Printer size={16}/>View receipt</button>}
                    {trip && <button aria-expanded={tracking === trip.id} onClick={() => setTracking(tracking === trip.id ? '' : trip.id)}>
                      <MapPin size={16}/>{tracking === trip.id ? 'Hide tracking' : 'Track delivery'}
                    </button>}
                  </div>
                  {trip && tracking === trip.id && <Tracking trip={trip} token={token}/>}
                </div>
              </details>
            );
          })}
      </section>
      {receipt && receiptStore && <PrintBillModal order={receipt} store={receiptStore} onClose={() => setReceipt(null)}/>}
    </main>
  );
}

function Tracking({ trip, token }: { trip: DeliveryAssignment; token: string }) {
  const [delivery, setDelivery] = useState(trip);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let current = true;
    async function refresh() {
      try {
        const data = await api.getCustomerHistory(trip.storeId, token);
        const match = data.deliveries.find(d => d.id === trip.id && d.orderId === trip.orderId);
        if (current && match) { setDelivery(match); setStale(false); }
        else if (current) setStale(true);
      } catch { if (current) setStale(true); }
    }
    const timer = window.setInterval(refresh, 15000);
    return () => { current = false; clearInterval(timer); };
  }, [trip, token]);
  return <div className="profile-tracking">
    <p>{delivery.driverName} · {delivery.status.replaceAll('_', ' ')}</p>
    {stale && <p role="status">Showing the last available location.</p>}
    <LiveGpsMap delivery={delivery} heightClass="h-64" showTelemetry={false}/>
  </div>;
}
