import React, { useState } from 'react';
import { CheckCircle2, Minus, Package, Plus, ShieldCheck, ShoppingBag, Tag, X } from 'lucide-react';
import type { Product, StoreProfile } from '@aurelia/shared';
import { calculatePlywoodPricing } from '@aurelia/shared';
import { Product3DViewer } from './Product3DViewer';
import { formatMoney } from '../print/ThermalReceipt';

export const ProductDetailModal: React.FC<{
  product: Product;
  store: StoreProfile;
  onAddToCart: (product: Product, qty: number) => void;
  onClose: () => void;
}> = ({ product, store, onAddToCart, onClose }) => {
  const [qty, setQty] = useState(1);
  const cur = store.currencySymbol || '₹';
  const discountPct =
    product.mrp > product.price
      ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
      : 0;
  const plyInfo =
    product.dimensions && store.vertical === 'plywood'
      ? calculatePlywoodPricing(product, qty)
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Product Gallery — ${product.name}`}
    >
      <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 sticky top-0 bg-white z-20">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 font-bold">
              {store.name} · SKU {product.sku}
            </div>
            <h2 className="font-heading text-lg font-extrabold text-slate-900">
              {product.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product detail"
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid lg:grid-cols-12 gap-4 sm:gap-6 p-4 sm:p-6">
          {/* Left: Interactive 3D & 4-Side Inspection */}
          <div className="lg:col-span-7">
            <Product3DViewer product={product} />
          </div>

          {/* Right: Specs, Pricing, Add to Cart */}
          <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                  {product.category}
                </span>
                {discountPct > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-600 text-white text-xs font-bold">
                    <Tag className="w-3 h-3" />
                    Save {discountPct}%
                  </span>
                )}
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
                <div className="flex items-baseline gap-2.5">
                  <span className="font-heading text-3xl font-extrabold text-slate-900">
                    {formatMoney(product.price, cur)}
                  </span>
                  <span className="text-xs text-slate-500">per {product.unit}</span>
                </div>
                {product.mrp > product.price && (
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    MRP <span className="line-through">{formatMoney(product.mrp, cur)}</span> ·{' '}
                    <span className="text-emerald-700 font-bold">
                      Save {formatMoney(product.mrp - product.price, cur)}
                    </span>
                  </div>
                )}
                <div className="mt-2 pt-2 border-t border-slate-200 text-[11px] font-mono text-slate-600 flex justify-between">
                  <span>HSN: {product.hsnCode || 'Standard'}</span>
                  <span>
                    {store.taxLabel}: {product.taxRate}%
                  </span>
                </div>
              </div>

              {/* Vertical Specifications */}
              <div className="rounded-2xl border border-slate-200 p-3.5 text-xs space-y-1.5">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-emerald-700" />
                  Product Specifications
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Barcode:</span>
                  <span className="font-mono font-semibold">{product.barcode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Availability:</span>
                  <span className="font-semibold text-emerald-700">
                    {product.stockQty > 0
                      ? `${product.stockQty} ${product.unit} in stock`
                      : 'Out of Stock'}
                  </span>
                </div>
                {plyInfo && (
                  <div className="pt-1 text-amber-900 font-mono font-semibold">
                    {plyInfo.summary} · {cur}
                    {plyInfo.unitPricePerSqft}/sq.ft
                  </div>
                )}
                {product.batchNo && (
                  <div className="flex justify-between font-mono">
                    <span className="text-slate-500">Batch / Exp:</span>
                    <span>
                      {product.batchNo} · {product.expiryDate}
                    </span>
                  </div>
                )}
                {product.specs &&
                  Object.entries(product.specs).map(([k, v]) => (
                    <div key={k} className="flex justify-between">
                      <span className="text-slate-500">{k}:</span>
                      <span className="font-semibold">{v}</span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="space-y-3 pt-3 border-t border-slate-200">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-slate-700">Select Quantity:</span>
                <div className="inline-flex items-center rounded-xl border border-slate-300 bg-white">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="p-2.5 hover:bg-slate-100 rounded-l-xl cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-4 font-mono font-bold text-sm">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(product.stockQty, q + 1))}
                    className="p-2.5 hover:bg-slate-100 rounded-r-xl cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={product.stockQty <= 0}
                onClick={() => {
                  onAddToCart(product, qty);
                  onClose();
                }}
                className="w-full py-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white font-bold text-sm flex items-center justify-center gap-2 shadow cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                Add {qty} {product.unit} to Cart · {formatMoney(product.price * qty, cur)}
              </button>

              <div className="flex items-center justify-center gap-4 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  Quality Inspected
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                  Live GPS Delivery
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
