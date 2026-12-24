import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { BarChart3, ChevronDown, LayoutGrid, Monitor, Navigation, PackageCheck, Receipt, ScanLine, Smartphone, Store, X } from 'lucide-react';
import { BrandMark } from './brand/AureliaBrand';
import { useStore } from '../context/StoreContext';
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
  return <NavLink to="/" className="wordmark" aria-label="AureliaPOS home"><BrandMark size={36}/><span>Aurelia<b>POS</b></span></NavLink>;
}

export function AppLinks({ compact = false }: { compact?: boolean }) {
  const [open,setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  useEffect(() => { setOpen(false); }, [location]);
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('pointerdown',outside);
    return () => document.removeEventListener('pointerdown',outside);
  },[open]);
  return <nav className={'app-links '+(compact?'compact':'')} aria-label="Workspaces">
    {pages.slice(compact?1:0,compact?3:4).map(({to,icon:Icon,label})=>
      <NavLink key={to} to={to}><Icon size={16}/>{label}</NavLink>)}
    <div ref={root} className="app-toggle" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setOpen(false)}}
      onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}}}>
      <button ref={trigger} aria-expanded={open} onClick={()=>setOpen(!open)}><LayoutGrid size={16}/>All apps {open?<X size={14}/>:<ChevronDown size={14}/>}</button>
      {open && <div className="app-panel">{pages.map(({to,label,icon:Icon,desc})=>
        <NavLink key={to} to={to} onClick={()=>setOpen(false)}><Icon size={20}/><span>{label}<small>{desc}</small></span></NavLink>)}</div>}
    </div>
  </nav>
}

export const WorkspaceShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {pathname} = useLocation();
  const {error,refreshStores,refreshProducts,activeStore} = useStore();
  useEffect(() => {window.scrollTo(0,0)},[pathname]);
  return <div className="retail-workspace" data-route={pathname}>
    {pathname!=='/' && pathname!=='/customer-view' &&
      <header className="workspace-nav no-print"><Wordmark/><AppLinks/></header>}
    {pathname==='/customer-view' && <div className="pole-menu no-print"><AppLinks compact/></div>}
    {error && <div role="alert" className="bg-red-50 text-red-900 p-3 text-center text-sm">{error} <button className="underline" onClick={()=>activeStore?refreshProducts():refreshStores()}>Retry</button></div>}
    {children}
  </div>
};
