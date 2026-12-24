import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, ArrowUpRight, ChevronDown, LayoutGrid, Package, X } from 'lucide-react';
import type { Product } from '@aurelia/shared';
import { useStore } from '../context/StoreContext';
import { formatMoney } from './print/ThermalReceipt';
import './category-menu.css';

interface CategoryMenuProps {
  names: string[];
  selected: string;
  choose: (name: string) => void;
  inspect: (product: Product) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CategoryMenu({ names, selected, choose, inspect, open, onOpenChange }: CategoryMenuProps) {
  const { activeStore, products } = useStore();
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width:900px)').matches);
  const [category, setCategory] = useState('');
  const [productId, setProductId] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const pinned = useRef(true);
  const closing = useRef(false);
  const focusAfterOpen = useRef(false);
  const timer = useRef<number>(undefined);
  const hover = useRef<number>(undefined);
  const groups = useMemo(() => {
    const grouped = new Map<string, Product[]>();
    for (const name of names) if (name !== 'All') grouped.set(name, []);
    for (const product of products) grouped.get(product.category)?.push(product);
    return grouped;
  }, [products, names]);
  useEffect(() => {
    if (open && focusAfterOpen.current && groups.size) {
      focusAfterOpen.current = false;
      panel.current?.querySelector<HTMLButtonElement>('.catalog-tile')?.focus();
    }
  }, [open,groups]);
  const items = groups.get(category);
  const preview = items?.find((item) => item.id === productId) ?? items?.[0];
  const price = (product: Product) => formatMoney(product.price, activeStore?.currencySymbol || '₹');

  function show(name: string) {
    clearTimeout(hover.current);
    if (category !== name) {
      setCategory(name);
      setProductId('');
    }
  }
  function close(restoreFocus = false) {
    if (closing.current) return;
    closing.current = true;
    clearTimeout(timer.current);
    clearTimeout(hover.current);
    if (restoreFocus && !mobile) trigger.current?.focus({ preventScroll: true });
    onOpenChange(false);
  }
  function filter(name: string) {
    if (!mobile) trigger.current?.focus({ preventScroll: true });
    choose(name);
  }
  function view(item: Product) {
    close(true);
    inspect(item);
  }

  useEffect(() => {
    const media = window.matchMedia('(max-width:900px)');
    const resize = () => setMobile(media.matches);
    media.addEventListener('change', resize);
    return () => media.removeEventListener('change', resize);
  }, []);
  useEffect(() => {
    if (!open) {
      closing.current = false;
      setCategory('');
      setProductId('');
      pinned.current = true;
    }
    const dialog = sheet.current;
    if (open && mobile) dialog?.showModal();
    return () => {
      clearTimeout(timer.current);
      clearTimeout(hover.current);
      dialog?.close();
    };
  }, [open, mobile]);

  useEffect(() => {
    if (!open || mobile) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        !event.target.closest('.shop-dock') &&
        !panel.current?.contains(event.target)
      )
        close();
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        close(true);
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, mobile, onOpenChange]);

  function move(event: KeyboardEvent<HTMLButtonElement>, selector: string, direction: number) {
    const buttons = Array.from(panel.current!.querySelectorAll<HTMLButtonElement>(selector));
    event.preventDefault();
    buttons[(buttons.indexOf(event.currentTarget) + direction + buttons.length) % buttons.length]?.focus();
  }
  function focusItem() {
    const first =
      panel.current?.querySelector<HTMLButtonElement>('.catalog-option') ??
      panel.current?.querySelector<HTMLButtonElement>('.catalog-filter');
    first?.focus();
  }

  const content = open && (
    <div className="catalog-inner" id="store-categories">
      <div className="catalog-heading">
        <h2>Categories</h2>
        <button type="button" className="catalog-all" onClick={() => filter('All')}>
          All products <ArrowRight size={16} />
        </button>
        <button
          type="button"
          className="catalog-close"
          aria-label="Close categories"
          onClick={() => close(true)}
        >
          <X size={19} />
        </button>
      </div>
      <div className="catalog-tiles">
        {Array.from(groups, ([name, list]) => (
          <button
            key={name}
            type="button"
            className="catalog-tile"
            aria-expanded={category === name}
            aria-current={selected === name ? 'true' : undefined}
            aria-controls={category === name ? 'catalog-options' : undefined}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'mouse') return;
              clearTimeout(hover.current);
              if (!category) show(name);
              else hover.current = window.setTimeout(() => show(name), 85);
            }}
            onPointerLeave={() => clearTimeout(hover.current)}
            onFocus={() => show(name)}
            onClick={(e) => {
              show(name);
              if (e.detail === 0) focusItem();
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                show(name);
                focusItem();
              }
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
                move(e, '.catalog-tile', e.key === 'ArrowLeft' ? -1 : 1);
            }}
          >
            {list.length ? (
              <span className="catalog-photo">
                <img src={list[0].imageUrl} alt="" aria-hidden="true" />
                <img src={list[0].imageUrl} alt="" />
              </span>
            ) : <Package size={26} />}
            <span>{name}</span>
          </button>
        ))}
      </div>
      {items && (
        <section key={category} id="catalog-options" className="catalog-options" aria-label={category}>
          <div className="catalog-list">
            <div className="catalog-subhead">
              <h3>
                {category} <small>({items.length})</small>
              </h3>
              <button
                type="button"
                className="catalog-filter"
                aria-label={'View all ' + category}
                onClick={() => filter(category)}
              >
                View all <ArrowRight size={15} />
              </button>
            </div>
            <div className="catalog-products">
              {items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="catalog-option"
                  data-active={preview === item}
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setProductId(item.id);
                  }}
                  onFocus={() => setProductId(item.id)}
                  onClick={() => view(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp' && item === items[0]) {
                      e.preventDefault();
                      panel.current
                        ?.querySelector<HTMLButtonElement>('.catalog-tile[aria-expanded=true]')
                        ?.focus();
                    } else if (['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(e.key)) {
                      move(e, '.catalog-option', ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1);
                    }
                  }}
                >
                  <span>{item.name}</span>
                  <b>{price(item)}</b>
                </button>
              ))}
              {!items.length && <p className="catalog-empty">No products in this category yet.</p>}
            </div>
          </div>
          {preview && (
            <button
              type="button"
              className="catalog-preview"
              onClick={() => view(preview)}
              aria-label={'View ' + preview.name}
            >
              <img key={preview.id} src={preview.imageUrl} alt={preview.name} />
              <span>{preview.name}</span>
              <ArrowUpRight size={18} />
            </button>
          )}
        </section>
      )}
    </div>
  );

  return (
    <div
      className="catalog-menu"
      ref={panel}
      onBlur={(event) => {
        if (
          open &&
          !mobile &&
          event.relatedTarget instanceof Element &&
          !event.relatedTarget.closest('.shop-dock') &&
          !event.currentTarget.contains(event.relatedTarget)
        )
          close();
      }}
      onPointerEnter={(event) => {
        clearTimeout(timer.current);
        if (!open && !mobile && event.pointerType === 'mouse')
          timer.current = window.setTimeout(() => {
            pinned.current = false;
            onOpenChange(true);
          }, 140);
      }}
      onPointerLeave={(event) => {
        clearTimeout(timer.current);
        if (
          open &&
          !mobile &&
          !pinned.current &&
          event.pointerType === 'mouse' &&
          !panel.current?.matches(':has(:focus-visible)')
        )
          timer.current = window.setTimeout(() => close(), 280);
      }}
    >
      <button
        type="button"
        className="catalog-launch"
        aria-expanded={open}
        ref={trigger}
        aria-controls={open ? 'store-categories' : undefined}
        onClick={() => {
          clearTimeout(timer.current);
          if (open && pinned.current) {
            close();
            return;
          }
          pinned.current = true;
          onOpenChange(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            pinned.current = true;
            if (open) panel.current?.querySelector<HTMLButtonElement>('.catalog-tile')?.focus();
            else {
              focusAfterOpen.current = true;
              onOpenChange(true);
            }
          }
        }}
      >
        <LayoutGrid size={17} /> Categories <ChevronDown size={15} />
      </button>
      {mobile ? (
        <dialog
          aria-label="Shop by category"
          className="catalog-sheet"
          ref={sheet}
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          {content}
        </dialog>
      ) : (
        open && <div className="catalog-popover">{content}</div>
      )}
    </div>
  );
}
