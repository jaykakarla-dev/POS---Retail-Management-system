import './surfaces.css';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, QrCode, Radio, ShieldCheck, Sparkles } from 'lucide-react';
import type { PosCustomerDisplayState } from '@aurelia/shared';
import { useStore } from '../context/StoreContext';
import { api } from '../lib/api';
import { useRealtimeChannel } from '../hooks/useRealtime';
import { BrandMark } from '../components/brand/AureliaBrand';
import { QrSvg } from '../components/print/BarcodeSvg';
import { formatMoney } from '../components/print/ThermalReceipt';

export const CustomerViewPage: React.FC = () => {
  const { stores, activeStore, setActiveStoreId } = useStore();
  const [snapshot, setDisplay] = useState<PosCustomerDisplayState | null>(null);

  const display = snapshot?.storeId === activeStore?.id ? snapshot : null;

  useEffect(() => {
    let current = true;
    if (!activeStore) return;
    api
      .getCustomerDisplay(activeStore.id)
      .then(({display: initial}) => {
        if (current) setDisplay(prev => prev && prev.storeId === activeStore.id &&
          (!initial || prev.updatedAt >= initial.updatedAt) ? prev : initial);
      })
      .catch(() => {});
    return () => { current = false; };
  }, [activeStore]);

  const { connected } = useRealtimeChannel(
    activeStore ? [`customer-view:${activeStore.id}`] : [],
    (msg) => {
      if (msg.type === 'customer-view:update' && msg.payload) {
        const next = msg.payload as PosCustomerDisplayState;
        if (next.storeId === activeStore?.id) setDisplay(next);
      }
    }
  );

  if (!activeStore) return null;
  const cur = activeStore.currencySymbol || '₹';

  return (
    <div className="counter-display min-h-screen bg-slate-950 text-white flex flex-col">
      {/* Top Pole Display Bar */}
      <header className="px-4 sm:px-6 py-3 sm:py-4 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3">
          <BrandMark variant="pos" size={44} />
          <div>
            <div className="text-xs font-mono text-emerald-400 uppercase tracking-widest">
              AureliaPOS · Checkout
            </div>
            <h1 className="font-heading text-xl font-bold">{activeStore.name}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full sm:w-auto">
          <select
            value={activeStore.id}
            onChange={(e) => setActiveStoreId(e.target.value)}
            aria-label="Customer View Store"
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-semibold max-w-full min-w-0"
          >
            {stores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono ${
              connected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            {connected ? 'POS Synced Live' : 'Reconnecting...'}
          </span>

          <Link
            to="/pos"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to POS
          </Link>
        </div>
      </header>

      {/* Main Customer Display Canvas */}
      <main className="flex-1 grid lg:grid-cols-12 gap-4 sm:gap-6 p-4 sm:p-6 pb-20 xl:pb-6 max-w-7xl w-full mx-auto">
        {/* Left: Live Scanned Items Stream */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-slate-800">
            <div>
              <h2 className="font-heading text-lg font-bold">
                {display?.customerName ? `Welcome, ${display.customerName}` : 'Welcome to Checkout'}
              </h2>
              <p className="text-xs text-slate-400">
                Register {display?.registerId ?? 'REG-01'} · Cashier {display?.cashierName ?? 'On Duty'}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-bold uppercase tracking-wider">
              {display?.status ?? 'IDLE'}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto py-4 space-y-3 max-h-[500px]">
            {!display || display.items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center py-10 text-center">
                <Sparkles className="w-12 h-12 text-emerald-400 mb-3" />
                <div className="font-heading text-2xl font-bold text-white">
                  Ready to scan
                </div>
                <p className="text-sm text-slate-400 mt-1 max-w-sm">
                  Your items, savings and taxes will appear here as the cashier scans.
                </p>
              </div>
            ) : (
              display.items.map((item, idx) => (
                <div
                  key={`${item.productId}-${idx}`}
                  className="flex items-center justify-between gap-4 rounded-2xl bg-slate-800/70 border border-slate-700/60 px-4 py-3"
                >
                  <div>
                    <div className="font-semibold text-sm text-white">
                      {idx + 1}. {item.name}
                    </div>
                    <div className="text-xs font-mono text-slate-400 mt-0.5">
                      {item.qty} {item.unit} × {formatMoney(item.unitPrice, cur)}
                      {item.mrp > item.unitPrice && (
                        <span className="ml-2 line-through text-slate-500">
                          MRP {formatMoney(item.mrp, cur)}
                        </span>
                      )}
                    </div>
                    {item.dimensionSummary && (
                      <div className="text-[11px] font-mono text-amber-300 mt-0.5">
                        {item.dimensionSummary}
                      </div>
                    )}
                  </div>
                  <div className="font-mono font-bold text-base text-emerald-300">
                    {formatMoney(item.lineTotal, cur)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Grand Total, Savings, Payment QR */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <div className="bg-gradient-to-br from-emerald-900 to-slate-900 border border-emerald-700/40 rounded-3xl p-6 space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Subtotal (Taxable)</span>
                <span className="font-mono">{formatMoney(display?.subtotal ?? 0, cur)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>{activeStore.taxLabel} Taxes</span>
                <span className="font-mono">{formatMoney(display?.taxTotal ?? 0, cur)}</span>
              </div>
              {(display?.totalMrpSavings ?? 0) > 0 && (
                <div className="flex justify-between items-center rounded-xl bg-emerald-500/20 border border-emerald-400/30 px-3 py-2 text-emerald-200 font-bold">
                  <span>Your Instant Savings</span>
                  <span className="font-mono text-base">
                    {formatMoney(display?.totalMrpSavings ?? 0, cur)}
                  </span>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-white/15 flex items-baseline justify-between">
              <span className="font-heading text-lg font-bold text-slate-200">{display?.status === 'COMPLETED' ? 'TOTAL PAID' : 'TOTAL DUE'}</span>
              <span className="font-heading text-4xl font-extrabold font-mono text-white">
                {formatMoney(display?.grandTotal ?? 0, cur)}
              </span>
            </div>
          </div>

          {/* Dynamic Payment QR or Thank-You Confirmation */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 flex-1 flex flex-col items-center justify-center text-center">
            {display?.status === 'COMPLETED' && display.lastCompletedOrder ? (
              <div className="space-y-3">
                <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
                <div className="font-heading text-2xl font-bold">Payment Received!</div>
                <p className="text-xs text-slate-300 font-mono">
                  Bill {display.lastCompletedOrder.orderNumber} · +{display.loyaltyPoints} Loyalty Pts
                </p>
                <div className="pt-2">
                  <QrSvg
                    value={`${window.location.origin}/customer-app?track=${encodeURIComponent(display.lastCompletedOrder.id)}`}
                    size={130}
                  />
                </div>
                <p className="text-xs text-slate-400">Scan to view your digital bill</p>
              </div>
            ) : display?.status === 'PAYMENT' && display.paymentMethod === 'UPI' && display.upiQrPayload && display.grandTotal > 0 ? (
              <div className="space-y-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                  <QrCode className="w-4 h-4" />
                  Scan & Pay via UPI
                </div>
                <QrSvg
                  value={display.upiQrPayload}
                  size={164}
                />
                <div className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  Confirm the total before paying
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <ShieldCheck className="w-10 h-10 text-emerald-300 mx-auto" />
                <h2 className="text-xl font-semibold">{display?.status === 'PAYMENT' ? 'Pay at the counter' : 'Payment'}</h2>
                <p className="text-sm text-slate-300">{display?.status === 'PAYMENT' ? 'Follow the cashier’s instructions.' : 'Payment details will appear when checkout begins.'}</p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
