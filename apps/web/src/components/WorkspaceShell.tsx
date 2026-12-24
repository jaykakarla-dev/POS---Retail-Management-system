import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ChevronDown,
  LayoutGrid,
  Menu,
  ArrowLeft,
  ChevronRight,
  Monitor,
  Navigation,
  PackageCheck,
  Receipt,
  ScanLine,
  Smartphone,
  Store,
  X,
} from 'lucide-react';
import { BrandMark } from './brand/AureliaBrand';
import { useStore } from '../context/StoreContext';
import { activeFilter, catalogueFilters } from '../lib/catalogue';
import './navigation.css';

const pages = [
  { to: '/', label: 'Storefront', desc: 'Browse & shop', icon: Store },
  { to: '/pos', label: 'POS terminal', desc: 'Counter billing', icon: Receipt },
  { to: '/erp', label: 'Back office', desc: 'ERP & inventory', icon: BarChart3 },
  { to: '/mobile-pos', label: 'Mobile POS', desc: 'Handheld billing', icon: ScanLine },
  { to: '/customer-view', label: 'Customer display', desc: 'Live register', icon: Monitor },
  { to: '/customer-app', label: 'Customer app', desc: 'Mobile shopping', icon: Smartphone },
  { to: '/delivery-app', label: 'Delivery app', desc: 'Dispatch & GPS', icon: Navigation },
  { to: '/builds', label: 'Brand & builds', desc: 'Icons & apps', icon: PackageCheck },
];

export function Wordmark() {
  return (
    <NavLink to="/" state={{ browseStore: true }} className="wordmark" aria-label="AureliaPOS home">
      <BrandMark size={36} />
      <span>
        Aurelia<b>POS</b>
      </span>
    </NavLink>
  );
}

export function MobileNavigation({storefront=false}:{storefront?:boolean}) {
  const location = useLocation();
  const navigate = useNavigate();
  const panel = useRef<HTMLDialogElement>(null);
  const { categories, products, activeStore } = useStore();
  const visible = location.hash === '#menu' || (!storefront && location.hash === '#categories');
  const [browse, setBrowse] = useState(false);
  const names = catalogueFilters(categories, products).slice(1);
  const selected = activeFilter(location.pathname, location.search);

  function dismiss() {
    if (location.state?.mobileMenu) navigate(-1);
    else navigate(location.pathname + location.search, { replace: true });
  }

  useEffect(() => {
    if (!visible) return;
    setBrowse(location.hash === '#categories');
    const dialog = panel.current!;
    dialog.showModal();
    return () => dialog.close();
  }, [visible, location.hash]);

  useEffect(() => {
    if (visible) panel.current?.querySelector<HTMLButtonElement>('header button')?.focus();
  }, [visible, browse]);

  return (
    <>
      {!storefront && <button
        className="mobile-nav-toggle"
        aria-haspopup="dialog"
        aria-expanded={visible}
        onClick={() => {
          setBrowse(false);
          navigate(location.pathname + location.search + '#menu', { state: { mobileMenu: true } });
        }}
      >
        <Menu size={19} /> Menu
      </button>}
      <dialog
        className="mobile-nav"
        ref={panel}
        aria-label={browse ? 'Product categories' : 'Main navigation'}
        onCancel={(e) => {
          e.preventDefault();
          if (browse) setBrowse(false);
          else dismiss();
        }}
        onClick={(e) => {
          if (e.target === panel.current) dismiss();
        }}
      >
        <div>
          <header>
            {browse && (
              <button aria-label="Back to apps" onClick={() => setBrowse(false)}>
                <ArrowLeft size={20} />
              </button>
            )}
            <h2>{browse ? 'Categories' : 'Menu'}</h2>
            <button aria-label="Close menu" onClick={dismiss}>
              <X size={21} />
            </button>
          </header>
          <div className="mobile-nav-body" key={String(browse)}>
            <p>{activeStore?.name}</p>
            {browse ? (
              <>
                <Link
                  state={{ browseStore: true }}
                  aria-current={selected === 'All' ? 'page' : undefined}
                  replace
                  to="/"
                >
                  <LayoutGrid size={20} />
                  All products
                  <ChevronRight size={16} />
                </Link>
                {names.map((name) => {
                  const item = products.find((p) => p.category === name);
                  return (
                    <Link
                      aria-current={selected === name ? 'page' : undefined}
                      key={name}
                      state={{ browseStore: true }}
                      replace
                      to={'/?category=' + encodeURIComponent(name)}
                    >
                      {item ? <img src={item.imageUrl} alt="" /> : <Store size={20} />}
                      {name}
                      <ChevronRight size={16} />
                    </Link>
                  );
                })}
              </>
            ) : (
              <>
                <button className="mobile-browse" onClick={() => storefront ? navigate(location.pathname+location.search+'#categories', {replace:true,state:{mobileMenu:true}}) : setBrowse(true)}>
                  <LayoutGrid size={20} />
                  Browse categories
                  <ChevronRight size={17} />
                </button>
                {pages.map(({ to, label, icon: Icon, desc }) => (
                  <NavLink key={to} state={{ browseStore: true }} to={to} replace>
                    <Icon size={20} />
                    <span>
                      {label}
                      <small>{desc}</small>
                    </span>
                    <ChevronRight size={16} />
                  </NavLink>
                ))}
              </>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}

export function AppLinks({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  useEffect(() => {
    setOpen(false);
  }, [location]);
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return (
    <nav className={'app-links ' + (compact ? 'compact' : '')} aria-label="Workspaces">
      <MobileNavigation />
      {pages.slice(compact ? 1 : 0, compact ? 3 : 4).map(({ to, icon: Icon, label }) => (
        <NavLink key={to} to={to}>
          <Icon size={16} />
          {label}
        </NavLink>
      ))}
      <div
        ref={root}
        className="app-toggle"
        onBlur={(e) => {
          if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false);
            trigger.current?.focus();
          }
        }}
      >
        <button ref={trigger} aria-expanded={open} onClick={() => setOpen(!open)}>
          <LayoutGrid size={16} />
          All apps {open ? <X size={14} /> : <ChevronDown size={14} />}
        </button>
        {open && (
          <div className="app-panel">
            {pages.map(({ to, label, icon: Icon, desc }) => (
              <NavLink key={to} to={to} onClick={() => setOpen(false)}>
                <Icon size={20} />
                <span>
                  {label}
                  <small>{desc}</small>
                </span>
              </NavLink>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}

export const WorkspaceShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const { error, refreshStores, refreshProducts, activeStore } = useStore();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="retail-workspace" data-route={pathname}>
      {pathname !== '/' && pathname !== '/customer-view' && (
        <header className="workspace-nav no-print">
          <Wordmark />
          <AppLinks />
        </header>
      )}
      {pathname === '/customer-view' && (
        <div className="pole-menu no-print">
          <AppLinks compact />
        </div>
      )}
      {error && (
        <div role="alert" className="bg-red-50 text-red-900 p-3 text-center text-sm">
          {error}{' '}
          <button className="underline" onClick={() => (activeStore ? refreshProducts() : refreshStores())}>
            Retry
          </button>
        </div>
      )}
      {children}
    </div>
  );
};
