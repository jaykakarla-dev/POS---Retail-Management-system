import { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ArrowRight, ChevronDown, ChevronRight, LayoutGrid, Package, X } from 'lucide-react';
import type { Product } from '@aurelia/shared';
import { useStore } from '../context/StoreContext';
import { formatMoney } from './print/ThermalReceipt';

export function CategoryMenu({
  names,
  selected,
  choose,
  inspect,
}: {
  names: string[];
  selected: string;
  choose: (name: string) => void;
  inspect: (product: Product) => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const pinned = useRef(false);
  const mobile = () => matchMedia('(max-width:900px)').matches;
  function openMobile() {
    navigate(location.pathname + location.search + '#categories', { state: { mobileMenu: true } });
  }
  const { activeStore, products } = useStore();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState('');
  const [sku, setSku] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef<number>(undefined);
  const groups = names
    .filter((n) => n !== 'All')
    .map((name) => ({ name, items: products.filter((p) => p.category === name) }));
  const group =
    groups.find((g) => g.name === category) ?? groups.find((g) => g.name === selected) ?? groups[0];
  const preview = group?.items.find((p) => p.id === sku) ?? group?.items[0];
  const money = (p: Product) => formatMoney(p.price, activeStore?.currencySymbol || '₹');
  function show(name: string) {
    setCategory(name);
    setSku('');
  }
  function close() {
    pinned.current = false;
    clearTimeout(timer.current);
    setOpen(false);
    setCategory('');
    setSku('');
  }
  function filter(name: string) {
    close();
    choose(name);
    trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close();
        trigger.current?.focus();
      }
    };
    if (open) {
      document.addEventListener('pointerdown', outside);
      document.addEventListener('keydown', escape);
    }
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return (
    <div
      className="category-menu"
      ref={root}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close();
      }}
      onPointerEnter={(e) => {
        clearTimeout(timer.current);
        if (e.pointerType === 'mouse' && !open && !mobile())
          timer.current = window.setTimeout(() => setOpen(true), 130);
      }}
      onPointerLeave={(e) => {
        clearTimeout(timer.current);
        if (e.pointerType === 'mouse' && !root.current?.matches(':focus-visible, :has(:focus-visible)'))
          timer.current = window.setTimeout(close, 260);
      }}
    >
      <button
        ref={trigger}
        className="browse"
        aria-expanded={open}
        aria-controls={open ? 'departments' : undefined}
        onClick={() => {
          clearTimeout(timer.current);
          if (mobile()) {
            close();
            openMobile();
            return;
          }
          if (open && pinned.current) {
            close();
            return;
          }
          pinned.current = true;
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (mobile()) {
              openMobile();
              return;
            }
            pinned.current = true;
            setOpen(true);
            requestAnimationFrame(() =>
              root.current?.querySelector<HTMLButtonElement>('.department')?.focus()
            );
          }
        }}
      >
        <LayoutGrid size={18} /> Categories <ChevronDown size={15} />
      </button>
      {open && (
        <div id="departments" aria-label="Shop by category" className="departments">
          <div className="dept-list">
            <div className="menu-title">
              Shop by category{' '}
              <button
                aria-label="Close categories"
                onClick={() => {
                  close();
                  trigger.current?.focus();
                }}
              >
                <X size={18} />
              </button>
            </div>
            {groups.map(({ name, items }) => (
              <button
                key={name}
                className="department"
                data-preview={name === group?.name}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') show(name);
                }}
                onFocus={() => show(name)}
                onClick={() => filter(name)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight')
                    root.current?.querySelector<HTMLButtonElement>('.item-link')?.focus();
                  if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
                    e.preventDefault();
                    const rows = Array.from(root.current!.querySelectorAll<HTMLButtonElement>('.department'));
                    rows[
                      (rows.indexOf(e.currentTarget) + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) %
                        rows.length
                    ]?.focus();
                  }
                }}
              >
                {items[0] ? <img alt="" src={items[0].imageUrl} /> : <Package size={22} />}
                <span>{name}</span>
                <small>{items.length}</small>
                <ChevronRight size={16} />
              </button>
            ))}
            <button className="view-range" onClick={() => filter('All')}>
              All products <ArrowRight size={16} />
            </button>
          </div>
          {group && (
            <div className="dept-products">
              <div className="menu-title">{group.name}</div>
              {group.items.map((p) => (
                <button
                  key={p.id}
                  className="item-link"
                  data-preview={p === preview}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setSku(p.id);
                  }}
                  onFocus={() => setSku(p.id)}
                  onClick={() => {
                    close();
                    trigger.current?.focus({ preventScroll: true });
                    inspect(p);
                  }}
                >
                  <span>{p.name}</span>
                  <b>{money(p)}</b>
                </button>
              ))}
              {!preview && <p>New products will appear here.</p>}
              <button className="view-range" onClick={() => filter(group.name)}>
                View category <ArrowRight size={16} />
              </button>
            </div>
          )}
          {preview && (
            <button
              className="preview-tile"
              onClick={() => {
                close();
                trigger.current?.focus({ preventScroll: true });
                inspect(preview);
              }}
            >
              <img key={preview.id} src={preview.imageUrl} alt={preview.name} />
              <span>
                <small>Product spotlight</small>
                <strong>{preview.name}</strong>
                <b>
                  {money(preview)} <ArrowRight size={20} />
                </b>
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
