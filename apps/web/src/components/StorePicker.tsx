import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, MapPin, X } from 'lucide-react';
import type { StoreProfile } from '@aurelia/shared';
import './store-picker.css';

type StorePickerProps = {
  stores: StoreProfile[];
  activeStore: StoreProfile;
  onSelect: (id: string) => void;
};

function locationText(store: StoreProfile) {
  return [store.city, store.address].filter(Boolean).join(' · ');
}

export function StorePicker({ stores, activeStore, onSelect }: StorePickerProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (!open) return;
    const selected = panel.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
    selected?.focus({ preventScroll: true });
    selected?.scrollIntoView({ block: 'nearest' });
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (!open) {
      setOpen(true);
      return;
    }
    const choices = Array.from(panel.current!.querySelectorAll<HTMLButtonElement>('.store-option'));
    if (!choices.length) return;
    const current = choices.indexOf(event.target as HTMLButtonElement);
    let index = current + (event.key === 'ArrowDown' ? 1 : -1);
    if (event.key === 'Home') index = 0;
    if (event.key === 'End') index = choices.length - 1;
    choices[(index + choices.length) % choices.length]?.focus();
  }

  return (
    <div
      className="shop-location store-picker"
      ref={root}
      onKeyDown={navigate}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button" ref={trigger} className="store-trigger"
        aria-label={'Select store location, ' + activeStore.name + ', ' + locationText(activeStore)}
        title={locationText(activeStore)}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(previous => !previous)}
      >
        <MapPin size={19} aria-hidden="true" />
        <span><strong>{activeStore.name}</strong><small>{locationText(activeStore)}</small></span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="store-popover" id={id} role="group" aria-label="Store locations" ref={panel}>
          <div className="store-picker-title">
            Select store location
            <button type="button" aria-label="Close store locations" onClick={close}>
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          {stores.map(store => {
            const selected = activeStore.id === store.id;
            return (
              <button
                type="button" key={store.id} className="store-option"
                aria-pressed={selected}
                onClick={() => {
                  close();
                  if (!selected) onSelect(store.id);
                }}
              >
                <span><strong>{store.name}</strong><small>{locationText(store)}</small></span>
                {selected && <Check size={19} aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
