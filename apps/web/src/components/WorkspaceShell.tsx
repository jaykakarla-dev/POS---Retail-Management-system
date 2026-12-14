import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Check,
  ChevronDown,
  LayoutGrid,
  Menu,
  Monitor,
  Navigation,
  PackageCheck,
  Receipt,
  ScanLine,
  Smartphone,
  Store,
  Tag,
  X,
} from 'lucide-react';
import { BrandMark } from './brand/AureliaBrand';
import { useStore } from '../context/StoreContext';

type MobileDrawerMode = 'categories' | 'more' | null;

export const WorkspaceShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { stores, activeStore, products, categories, setActiveStoreId } = useStore();
  const location = useLocation();
  const navigate = useNavigate();
  const isPoleDisplay = location.pathname === '/customer-view';
  const [openDrawer, setOpenDrawer] = useState<MobileDrawerMode>(null);

  const activeCategoryParam =
    location.pathname === '/'
      ? new URLSearchParams(location.search).get('category') || 'All'
      : 'All';

  useEffect(() => {
    setOpenDrawer(null);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!openDrawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenDrawer(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openDrawer]);

  const navItems = [
    { to: '/', label: 'Customer Website', shortDesc: 'Storefront & Cart', icon: Store },
    { to: '/pos', label: 'POS Terminal', shortDesc: 'Counter Billing', icon: Receipt },
    { to: '/mobile-pos', label: 'Mobile POS App', shortDesc: 'Barcode Scanner', icon: ScanLine },
    { to: '/erp', label: 'ERP & POs', shortDesc: 'Stock, POs & Reports', icon: BarChart3 },
    { to: '/customer-view', label: 'Customer View', shortDesc: 'Live Pole Display', icon: Monitor },
    { to: '/customer-app', label: 'Customer App', shortDesc: 'Mobile Buyer App', icon: Smartphone },
    { to: '/delivery-app', label: 'Delivery GPS App', shortDesc: 'Rider OTP & GPS', icon: Navigation },
    { to: '/builds', label: 'Brand & Builds', shortDesc: 'Logo, Apps & Bundles', icon: PackageCheck },
  ];

  function toggleDrawer(mode: Exclude<MobileDrawerMode, null>) {
    setOpenDrawer((prev) => (prev === mode ? null : mode));
  }

  function handleSelectCategory(cat: string) {
    setOpenDrawer(null);
    if (cat === 'All') {
      navigate('/');
    } else {
      navigate(`/?category=${encodeURIComponent(cat)}`);
    }
  }

  const normalizedCategories = Array.from(
    new Set([...categories.map((c) => c.name), ...products.map((p) => p.category)])
  ).filter((name) => Boolean(name) && name.toLowerCase() !== 'all');

  return (
    <div className="min-h-dvh flex flex-col">
      {!isPoleDisplay && (
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 no-print">
          <div className="max-w-[1600px] mx-auto px-3 sm:px-4 lg:px-5 h-14 flex items-center justify-between gap-2 sm:gap-3">
            <NavLink to="/" className="flex items-center gap-2 shrink-0 min-w-0">
              <BrandMark variant="pos" size={32} />
              <div className="leading-tight min-w-0">
                <div className="font-heading font-extrabold text-sm text-slate-900">
                  Aurelia<span className="text-emerald-700">POS</span>
                </div>
                <div className="text-[10px] text-slate-500 font-medium truncate max-w-[115px] sm:max-w-[150px]">
                  {activeStore?.name ?? 'Retail OS'}
                </div>
              </div>
            </NavLink>

            {/* Desktop Full Header Navigation (>= xl) */}
            <nav
              aria-label="Platform Surfaces"
              className="hidden xl:flex items-center gap-1 py-1"
            >
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition shrink-0 ${
                      isActive
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`
                  }
                >
                  <item.icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>

            {/* Mobile & Tablet Compact Header Controls (< xl) */}
            <div className="flex xl:hidden items-center gap-1.5 shrink-0">
              {stores.length > 0 && (
                <label className="hidden sm:flex relative items-center min-w-0">
                  <span className="sr-only">Active Retail Store</span>
                  <select
                    aria-label="Select Active Store"
                    value={activeStore?.id ?? ''}
                    onChange={(e) => setActiveStoreId(e.target.value)}
                    className="appearance-none bg-slate-100 hover:bg-slate-200/80 text-slate-800 text-xs font-semibold rounded-lg pl-2.5 pr-6 py-2 max-w-[200px] truncate border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 pointer-events-none absolute right-2" />
                </label>
              )}

              <button
                type="button"
                onClick={() => toggleDrawer('categories')}
                aria-expanded={openDrawer === 'categories'}
                aria-label="Browse categories"
                className={`min-h-[40px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border transition-colors shrink-0 ${
                  openDrawer === 'categories'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Categories</span>
              </button>

              <button
                type="button"
                onClick={() => toggleDrawer('more')}
                aria-expanded={openDrawer === 'more'}
                aria-label="Open all pages menu"
                className={`min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 border transition-colors shrink-0 ${
                  openDrawer === 'more'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                }`}
              >
                {openDrawer === 'more' ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                <span className="hidden sm:inline">Pages</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Discrete Menu Shortcut on Kiosk Pole Display for Mobile & Tablet (< xl) */}
      {isPoleDisplay && (
        <button
          type="button"
          onClick={() => toggleDrawer('more')}
          className="xl:hidden fixed bottom-4 right-4 z-[46] no-print inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-slate-900/90 text-white text-xs font-semibold shadow-lg border border-slate-700 backdrop-blur"
        >
          <Menu className="w-4 h-4" />
          <span>Pages</span>
        </button>
      )}

      <div className={!isPoleDisplay ? 'flex-1 pb-16 xl:pb-0' : 'flex-1'}>{children}</div>

      {/* Expandable Wrap-Up Navigation Sheets for Mobile & Tablet (< xl) */}
      {openDrawer && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setOpenDrawer(null)}
            className="xl:hidden fixed inset-0 z-[45] bg-slate-900/45 backdrop-blur-[2px] no-print"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label={openDrawer === 'categories' ? 'Categories & Stores' : 'All Platform Pages'}
            className="xl:hidden fixed inset-x-0 bottom-16 z-[48] px-2.5 sm:px-4 pb-2.5 flex justify-center pointer-events-none no-print"
          >
            <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[72dvh] pointer-events-auto">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/90 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  {openDrawer === 'categories' ? (
                    <Tag className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <LayoutGrid className="w-4 h-4 text-emerald-700 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <h2 className="font-heading font-bold text-sm text-slate-900 truncate">
                      {openDrawer === 'categories'
                        ? `Categories · ${activeStore?.name ?? 'Store'}`
                        : 'All Platform Pages & Apps'}
                    </h2>
                    <p className="text-[11px] text-slate-500 truncate">
                      {openDrawer === 'categories'
                        ? 'Tap any category to filter and wrap menu'
                        : 'Switch between storefront, billing, ERP, and apps'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenDrawer(null)}
                  aria-label="Wrap navigation sheet"
                  className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-y-auto p-4 space-y-4">
                {openDrawer === 'categories' ? (
                  <>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Switch Store Vertical
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {stores.map((s) => {
                          const isCurrent = s.id === activeStore?.id;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setActiveStoreId(s.id)}
                              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-all ${
                                isCurrent
                                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                              }`}
                            >
                              {isCurrent && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                              <span>{s.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Product Categories ({normalizedCategories.length})
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectCategory('All')}
                          className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                            activeCategoryParam === 'All' && location.pathname === '/'
                              ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800'
                          }`}
                        >
                          All Categories
                        </button>
                        {normalizedCategories.map((cat) => {
                          const isActive =
                            location.pathname === '/' && activeCategoryParam === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => handleSelectCategory(cat)}
                              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                                isActive
                                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800'
                              }`}
                            >
                              {cat}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">Need POS, ERP, or Rider GPS?</span>
                      <button
                        type="button"
                        onClick={() => setOpenDrawer('more')}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold"
                      >
                        Show All Pages
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Platform Pages & Applications
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {navItems.map((item) => {
                          const Icon = item.icon;
                          const isActive =
                            item.to === '/'
                              ? location.pathname === '/'
                              : location.pathname.startsWith(item.to);
                          return (
                            <button
                              key={item.to}
                              type="button"
                              onClick={() => {
                                setOpenDrawer(null);
                                navigate(item.to);
                              }}
                              className={`min-h-[64px] p-3 rounded-xl border text-left transition-all flex flex-col justify-between gap-1.5 ${
                                isActive
                                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-md'
                                  : 'bg-white text-slate-800 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <Icon
                                  className={`w-4 h-4 ${
                                    isActive ? 'text-white' : 'text-emerald-700'
                                  }`}
                                />
                                {isActive && (
                                  <span className="text-[9px] font-bold uppercase tracking-wider bg-white/20 px-1.5 py-0.5 rounded">
                                    Active
                                  </span>
                                )}
                              </div>
                              <div>
                                <div className="text-xs font-bold leading-tight">{item.label}</div>
                                <div
                                  className={`text-[10px] leading-tight mt-0.5 ${
                                    isActive ? 'text-emerald-100' : 'text-slate-500'
                                  }`}
                                >
                                  {item.shortDesc}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-500">
                        Active Store: <strong className="text-slate-800">{activeStore?.name}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setOpenDrawer('categories')}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        <span>Browse Categories</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Fixed Mobile & Tablet Bottom Navigation Bar (< xl) */}
      {!isPoleDisplay && (
        <nav
          aria-label="Mobile Bottom Navigation"
          className="xl:hidden fixed bottom-0 inset-x-0 z-[46] bg-white/95 backdrop-blur-lg border-t border-slate-200 shadow-[0_-6px_24px_rgba(15,23,42,0.08)] pb-[env(safe-area-inset-bottom)] no-print"
        >
          <div className="max-w-2xl mx-auto grid grid-cols-5 h-16 px-1">
            <button
              type="button"
              onClick={() => {
                setOpenDrawer(null);
                navigate('/');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl mx-0.5 my-1 text-[11px] font-semibold transition-colors ${
                location.pathname === '/' && !openDrawer
                  ? 'text-emerald-700 bg-emerald-50'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Store className="w-4 h-4" />
              <span>Shop</span>
            </button>

            <button
              type="button"
              onClick={() => toggleDrawer('categories')}
              aria-expanded={openDrawer === 'categories'}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl mx-0.5 my-1 text-[11px] font-semibold transition-colors ${
                openDrawer === 'categories'
                  ? 'text-white bg-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>Categories</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenDrawer(null);
                navigate('/pos');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl mx-0.5 my-1 text-[11px] font-semibold transition-colors ${
                location.pathname.startsWith('/pos') && !openDrawer
                  ? 'text-emerald-700 bg-emerald-50'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt className="w-4 h-4" />
              <span>POS</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOpenDrawer(null);
                navigate('/erp');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl mx-0.5 my-1 text-[11px] font-semibold transition-colors ${
                location.pathname.startsWith('/erp') && !openDrawer
                  ? 'text-emerald-700 bg-emerald-50'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>ERP</span>
            </button>

            <button
              type="button"
              onClick={() => toggleDrawer('more')}
              aria-expanded={openDrawer === 'more'}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl mx-0.5 my-1 text-[11px] font-semibold transition-colors ${
                openDrawer === 'more' ||
                ['/mobile-pos', '/customer-app', '/delivery-app', '/builds'].some((p) =>
                  location.pathname.startsWith(p)
                )
                  ? openDrawer === 'more'
                    ? 'text-white bg-emerald-700 shadow-sm'
                    : 'text-emerald-700 bg-emerald-50'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {openDrawer === 'more' ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              <span>More</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
};
