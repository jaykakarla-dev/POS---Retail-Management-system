import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Monitor,
  Navigation,
  PackageCheck,
  Receipt,
  ScanLine,
  Smartphone,
  Store,
} from 'lucide-react';
import { BrandMark } from './brand/AureliaBrand';
import { useStore } from '../context/StoreContext';

export const WorkspaceShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeStore } = useStore();
  const location = useLocation();
  const isPoleDisplay = location.pathname === '/customer-view';

  const navItems = [
    { to: '/', label: 'Customer Website', icon: Store },
    { to: '/pos', label: 'POS Terminal', icon: Receipt },
    { to: '/mobile-pos', label: 'Mobile POS App', icon: ScanLine },
    { to: '/erp', label: 'ERP & POs', icon: BarChart3 },
    { to: '/customer-view', label: 'Customer View', icon: Monitor },
    { to: '/customer-app', label: 'Customer App', icon: Smartphone },
    { to: '/delivery-app', label: 'Delivery GPS App', icon: Navigation },
    { to: '/builds', label: 'Brand & Builds', icon: PackageCheck },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {!isPoleDisplay && (
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 no-print">
          <div className="max-w-[1600px] mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-3">
            <NavLink to="/" className="flex items-center gap-2.5 shrink-0">
              <BrandMark variant="pos" size={34} />
              <div className="leading-tight">
                <div className="font-heading font-extrabold text-sm text-slate-900">
                  Aurelia<span className="text-emerald-700">POS</span>
                </div>
                <div className="text-[10px] text-slate-500 font-medium truncate max-w-[140px]">
                  {activeStore?.name ?? 'Retail OS'}
                </div>
              </div>
            </NavLink>

            <nav
              aria-label="Platform Surfaces"
              className="flex items-center gap-1 overflow-x-auto py-1"
            >
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                      isActive
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`
                  }
                >
                  <item.icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        </header>
      )}
      <div className="flex-1">{children}</div>
    </div>
  );
};
