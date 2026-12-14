import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Barcode, Printer, Tag, X } from 'lucide-react';
import type { Product, StoreProfile } from '@aurelia/shared';
import { BarcodeSvg } from '../print/BarcodeSvg';
import { formatMoney } from '../print/ThermalReceipt';

export const BarcodeLabelPrintModal: React.FC<{
  products: Product[];
  store: StoreProfile;
  initialProduct?: Product | null;
  onClose: () => void;
}> = ({ products, store, initialProduct, onClose }) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initialProduct ? [initialProduct.id] : products.slice(0, 4).map((p) => p.id)
  );
  const [copiesPerSku, setCopiesPerSku] = useState(2);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [layout, setLayout] = useState<'a4-grid' | 'thermal-roll'>('a4-grid');

  const cur = store.currencySymbol || '₹';
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  );

  const visibleProducts = useMemo(
    () =>
      categoryFilter === 'All'
        ? products
        : products.filter((p) => p.category === categoryFilter),
    [products, categoryFilter]
  );

  const labels = useMemo(() => {
    const selected = products.filter((p) => selectedIds.includes(p.id));
    const expanded: Product[] = [];
    for (const p of selected) {
      for (let c = 0; c < copiesPerSku; c++) {
        expanded.push(p);
      }
    }
    return expanded;
  }, [products, selectedIds, copiesPerSku]);

  const printableRoot =
    typeof document !== 'undefined' ? document.getElementById('printable-bill-root') : null;

  const stickerSheet = (
    <div
      className={
        layout === 'thermal-roll'
          ? 'receipt-paper-80mm mx-auto bg-white p-2 space-y-2'
          : 'a4-print-sheet max-w-4xl mx-auto bg-white p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 print:grid-cols-3 gap-3'
      }
    >
      {labels.map((p, idx) => (
        <div
          key={`${p.id}-${idx}`}
          className="border border-dashed border-slate-400 rounded-lg p-2.5 text-center bg-white text-black break-inside-avoid flex flex-col items-center justify-between"
        >
          <div className="text-[9px] font-bold uppercase tracking-wider text-slate-700 truncate max-w-full">
            {store.name} · {p.category}
          </div>
          <div className="font-heading font-bold text-[11px] text-black leading-tight line-clamp-2 my-1">
            {p.name}
          </div>
          <BarcodeSvg value={p.barcode} height={32} />
          <div className="w-full flex items-center justify-between text-[10px] font-mono font-bold mt-1 pt-1 border-t border-slate-200">
            <span>SKU: {p.sku}</span>
            <span>
              {formatMoney(p.price, cur)}/{p.unit}
            </span>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      {printableRoot && createPortal(stickerSheet, printableRoot)}

      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-2.5 sm:p-4 no-print"
        role="dialog"
        aria-modal="true"
        aria-label="Printable Barcode Labels"
      >
        <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200">
          <div className="bg-slate-900 text-white px-4 sm:px-5 py-3 sm:py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Barcode className="w-5 h-5 text-emerald-400" />
              <div>
                <h3 className="font-heading font-bold text-sm">
                  Printable Barcode Stickers & Category Labels
                </h3>
                <p className="text-[11px] text-slate-300">
                  {labels.length} stickers queued · Select products or entire category to print
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-800 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setLayout('a4-grid')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    layout === 'a4-grid' ? 'bg-emerald-600 text-white' : 'text-slate-300'
                  }`}
                >
                  A4 3-Col Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setLayout('thermal-roll')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    layout === 'thermal-roll' ? 'bg-emerald-600 text-white' : 'text-slate-300'
                  }`}
                >
                  Thermal Roll
                </button>
              </div>

              <button
                type="button"
                disabled={labels.length === 0}
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print {labels.length} Labels
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close barcode label modal"
                className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 grid lg:grid-cols-12 overflow-hidden">
            {/* Left Selector */}
            <div className="lg:col-span-4 border-r border-slate-200 p-4 flex flex-col gap-3 overflow-y-auto custom-scrollbar text-xs">
              <div className="flex items-center justify-between gap-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 font-semibold"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setSelectedIds(visibleProducts.map((p) => p.id))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                >
                  Select All
                </button>
              </div>

              <label className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                <span className="font-semibold flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5 text-emerald-700" />
                  Copies per SKU
                </span>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={copiesPerSku}
                  onChange={(e) => setCopiesPerSku(Math.max(1, Math.min(24, Number(e.target.value) || 1)))}
                  className="w-14 px-2 py-1 rounded border border-slate-300 font-mono text-center bg-white"
                />
              </label>

              <div className="space-y-1.5">
                {visibleProducts.map((p) => {
                  const checked = selectedIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer ${
                        checked ? 'border-emerald-600 bg-emerald-50/50' : 'border-slate-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            checked ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                          )
                        }
                        className="mt-0.5"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{p.name}</div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {p.barcode} · {formatMoney(p.price, cur)}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Right Live Sticker Preview */}
            <div className="lg:col-span-8 bg-slate-100 p-5 overflow-y-auto custom-scrollbar">
              {labels.length === 0 ? (
                <div className="py-20 text-center text-xs text-slate-500">
                  Select one or more products on the left to preview printable barcode labels.
                </div>
              ) : (
                stickerSheet
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
