import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Barcode,
  ClipboardCheck,
  Download,
  FileText,
  Printer,
  RefreshCw,
  ScanLine,
  Search,
  X,
} from 'lucide-react';
import type {
  InventoryMovement,
  Product,
  StockReportRow,
  StockReportSummary,
  StoreProfile,
} from '@aurelia/shared';
import { api } from '../../lib/api';
import { BarcodeLabelPrintModal } from '../barcodes/BarcodeLabelPrintModal';
import { BarcodeScannerModal } from '../barcodes/BarcodeScannerModal';
import { formatMoney } from '../print/ThermalReceipt';

export const ErpInventoryReportsPanel: React.FC<{
  store: StoreProfile;
  products: Product[];
  movements: InventoryMovement[];
  onRefreshAll: () => Promise<void>;
  onScanUnknownBarcode: (barcode: string) => void;
}> = ({ store, products, movements, onRefreshAll, onScanUnknownBarcode }) => {
  const [summary, setSummary] = useState<StockReportSummary | null>(null);
  const [reportRows, setReportRows] = useState<StockReportRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'HEALTHY' | 'LOW' | 'OUT'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('All');

  // Stock Entry / Exit / Audit Form
  const [selectedProdId, setSelectedProdId] = useState<string>(products[0]?.id ?? '');
  const [action, setAction] = useState<'STOCK_IN' | 'STOCK_OUT' | 'AUDIT_SET'>('STOCK_IN');
  const [qtyInput, setQtyInput] = useState('10');
  const [refInput, setRefInput] = useState('');
  const [noteInput, setNoteInput] = useState('Warehouse stock entry');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errFeedback, setErrFeedback] = useState<string | null>(null);

  const [scannerOpen, setScannerOpen] = useState(false);
  const [printLabelsFor, setPrintLabelsFor] = useState<Product | null | undefined>(undefined);
  const [reportPrintOpen, setReportPrintOpen] = useState(false);

  const cur = store.currencySymbol || '₹';

  async function loadReport() {
    try {
      const data = await api.getInventoryReport(store.id);
      setSummary(data.summary);
      setReportRows(data.rows);
    } catch {
      setErrFeedback('Unable to refresh the stock report. Use Sync to retry.');
    }
  }

  useEffect(() => {
    loadReport();
    if (products[0] && !products.some((p) => p.id === selectedProdId)) {
      setSelectedProdId(products[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.id, products]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(reportRows.map((r) => r.category)))],
    [reportRows]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reportRows.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.sku.toLowerCase().includes(q) ||
        r.barcode.toLowerCase().includes(q)
      );
    });
  }, [reportRows, search, statusFilter, categoryFilter]);

  const activeProduct = products.find((p) => p.id === selectedProdId) ?? products[0];

  const projectedStock = useMemo(() => {
    if (!activeProduct) return 0;
    const val = Math.max(0, Number(qtyInput) || 0);
    if (action === 'AUDIT_SET') return val;
    if (action === 'STOCK_OUT') return Math.max(0, activeProduct.stockQty - val);
    return activeProduct.stockQty + val;
  }, [activeProduct, action, qtyInput]);

  async function handleStockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProduct) return;
    setSubmitting(true);
    setFeedback(null);
    setErrFeedback(null);
    const val = Number(qtyInput) || 0;
    try {
      const res = await api.adjustInventory({
        storeId: store.id,
        productId: activeProduct.id,
        action,
        deltaQty: action === 'AUDIT_SET' ? undefined : val,
        targetQty: action === 'AUDIT_SET' ? val : undefined,
        referenceId: refInput.trim() || undefined,
        note: noteInput.trim() || `${action} adjustment`,
      });
      setFeedback(
        `${activeProduct.name}: updated to ${res.newStock} ${activeProduct.unit} (${res.movement.deltaQty >= 0 ? `+${res.movement.deltaQty}` : res.movement.deltaQty})`
      );
      setRefInput('');
      await Promise.all([onRefreshAll(), loadReport()]);
    } catch (err) {
      setErrFeedback(err instanceof Error ? err.message : 'Stock adjustment failed');
    } finally {
      setSubmitting(false);
    }
  }

  function exportReportCsv() {
    const header = 'SKU,Barcode,Product Name,Category,Unit,Stock Qty,Reorder Level,Total In,Total Out,Cost Price,Selling Price,Cost Value,Retail Value,Potential Profit,Status';
    const lines = filteredRows.map(
      (r) =>
        `"${r.sku}","${r.barcode}","${r.name.replace(/"/g, '""')}","${r.category}","${r.unit}",${r.stockQty},${r.reorderLevel},${r.totalIn},${r.totalOut},${r.costPrice},${r.sellingPrice},${r.costValue},${r.retailValue},${r.potentialProfit},${r.status}`
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${store.slug}-inventory-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Stock Valuation & Audit Summary KPIs */}
      {summary && (
        <div className="erp-stock grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {[
            { label: 'Total SKUs', value: String(summary.totalSkus), sub: `${summary.totalUnits} total units` },
            { label: 'Cost Valuation', value: formatMoney(summary.totalCostValue, cur), sub: 'Capital tied in stock' },
            { label: 'Retail Valuation', value: formatMoney(summary.totalRetailValue, cur), sub: `Margin +${formatMoney(summary.totalPotentialProfit, cur)}` },
            { label: 'Total Stock Entered', value: `+${summary.totalUnitsIn}`, sub: 'All GRNs & Stock-In', tone: 'text-emerald-700' },
            { label: 'Total Stock Exited', value: `-${summary.totalUnitsOut}`, sub: 'POS, Online & Exits', tone: 'text-orange-700' },
            { label: 'Stock Alerts', value: `${summary.lowStockCount} Low / ${summary.outOfStockCount} Out`, sub: 'Needs restock', tone: summary.lowStockCount + summary.outOfStockCount > 0 ? 'text-red-700' : 'text-emerald-700' },
          ].map((k) => (
            <div key={k.label} className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs">
              <div className="text-[11px] font-semibold text-slate-500">{k.label}</div>
              <div className={`font-heading text-lg font-extrabold mt-0.5 ${k.tone ?? 'text-slate-900'}`}>
                {k.value}
              </div>
              <div className="text-[10.5px] text-slate-500">{k.sub}</div>
            </div>
          ))}
        </div>
      )}

      {/* Top Row: Stock In / Stock Out Form + Audit Ledger */}
      <div className="grid lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleStockSubmit}
          className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading font-bold text-sm text-slate-900">
                Adjust stock
              </h2>
              <p className="text-[11px] text-slate-500">
                Scan a product barcode or select SKU to enter, exit, or reconcile physical stock.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5 text-emerald-400" />
              Scan to Inventory
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                { id: 'STOCK_IN', label: 'Stock In (+)', icon: ArrowUpCircle, cls: 'bg-emerald-700 border-emerald-700 text-white' },
                { id: 'STOCK_OUT', label: 'Stock Out (-)', icon: ArrowDownCircle, cls: 'bg-orange-600 border-orange-600 text-white' },
                { id: 'AUDIT_SET', label: 'Audit Count', icon: ClipboardCheck, cls: 'bg-slate-900 border-slate-900 text-white' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                aria-pressed={action === opt.id}
                type="button"
                onClick={() => {
                  setAction(opt.id);
                  setNoteInput(
                    opt.id === 'STOCK_IN'
                      ? 'Warehouse stock entry'
                      : opt.id === 'STOCK_OUT'
                        ? 'Damaged / sample / vendor return exit'
                        : 'Physical cycle audit reconciliation'
                  );
                }}
                className={`py-2 px-2.5 rounded-lg border font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  action === opt.id ? opt.cls : 'bg-white border-slate-300 text-slate-700'
                }`}
              >
                <opt.icon className="w-3.5 h-3.5" />
                {opt.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1">
            <span className="font-semibold">Target Product</span>
            <select
              value={activeProduct?.id ?? ''}
              onChange={(e) => setSelectedProdId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — Curr: {p.stockQty} {p.unit}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="font-semibold">
                {action === 'AUDIT_SET' ? 'Physical Count' : 'Quantity'}
              </span>
              <input
                required
                type="number"
                step="0.25"
                min={action === 'AUDIT_SET' ? 0 : 0.25}
                max={action === 'STOCK_OUT' ? activeProduct?.stockQty : undefined}
                value={qtyInput}
                onChange={(e) => setQtyInput(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono font-bold"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold">Challan / Reference ID (optional)</span>
              <input
                value={refInput}
                onChange={(e) => setRefInput(e.target.value)}
                placeholder="e.g. CHL-882 or AUDIT-DEC"
                className="w-full px-2.5 py-2 rounded-lg border border-slate-300 font-mono"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="font-semibold">Audit Reason / Note</span>
            <input
              required
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-300"
            />
          </label>

          {activeProduct && (
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between font-mono text-[11px]">
              <span>
                Current: <b>{activeProduct.stockQty}</b> {activeProduct.unit}
              </span>
              <span>→</span>
              <span className="text-emerald-800 font-bold">
                New Stock: {projectedStock} {activeProduct.unit}
              </span>
            </div>
          )}

          {feedback && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-emerald-900 font-medium">
              {feedback}
            </div>
          )}
          {errFeedback && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-red-800 font-medium">
              {errFeedback}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !activeProduct}
            className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
          >
            {submitting ? 'Recording Audit Entry...' : 'Confirm & Record Stock Movement'}
          </button>
        </form>

        {/* Audit Trail Ledger */}
        <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-heading font-bold text-sm">
              Stock movements ({movements.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                onRefreshAll();
                loadReport();
              }}
              className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Sync
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto custom-scrollbar text-xs flex-1">
            {movements.map((m) => (
              <div key={m.id} className="py-2 flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900">{m.productName}</div>
                  <div className="text-[11px] text-slate-500">
                    {m.type} · {m.referenceId} · {new Date(m.createdAt).toLocaleString('en-IN')}
                  </div>
                  <div className="text-[10.5px] text-slate-400">{m.note}</div>
                </div>
                <div className="text-right font-mono shrink-0">
                  <div className={`font-bold ${m.deltaQty >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {m.deltaQty > 0 ? `+${m.deltaQty}` : m.deltaQty}
                  </div>
                  <div className="text-[10px] text-slate-500">Bal: {m.balanceAfter}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Full Inventory & Valuation Report Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-heading font-bold text-base text-slate-900">
              Stock valuation ({filteredRows.length} SKUs)
            </h3>
            <p className="text-xs text-slate-500">
              Complete per-item stock entry, exit, cost valuation, retail potential, and barcode sticker printing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search inventory"
                placeholder="Product, SKU or barcode"
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300"
              />
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by stock status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'HEALTHY' | 'LOW' | 'OUT')}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
            >
              <option value="ALL">All Status</option>
              <option value="HEALTHY">Healthy</option>
              <option value="LOW">Low Stock</option>
              <option value="OUT">Out of Stock</option>
            </select>

            <button
              type="button"
              onClick={() => setPrintLabelsFor(null)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
            >
              <Barcode className="w-3.5 h-3.5 text-emerald-400" />
              Print Barcode Stickers
            </button>

            <button
              type="button"
              onClick={() => setReportPrintOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-emerald-700" />
              Print Report
            </button>

            <button
              type="button"
              onClick={exportReportCsv}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto custom-scrollbar">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
              <tr>
                <th className="py-2.5 px-4">Product / SKU</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3 text-right">On Hand</th>
                <th className="py-2.5 px-3 text-right">In / Out</th>
                <th className="py-2.5 px-3 text-right">Cost Value</th>
                <th className="py-2.5 px-3 text-right">Retail Value</th>
                <th className="py-2.5 px-3 text-right">Profit</th>
                <th className="py-2.5 px-3">Audit</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!filteredRows.length && <tr><td colSpan={9} className="p-5 text-center text-slate-600">No matching products</td></tr>}
              {filteredRows.map((r) => {
                const prod = products.find((p) => p.id === r.productId);
                return (
                  <tr key={r.productId} className="hover:bg-slate-50">
                    <td className="py-2 px-4">
                      <div className="font-semibold text-slate-900">{r.name}</div>
                      <div className="font-mono text-[10.5px] text-slate-500">
                        {r.sku} · {r.barcode}
                      </div>
                    </td>
                    <td className="py-2 px-3">{r.category}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold">
                      {r.stockQty} {r.unit}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-[11px]">
                      <span className="text-emerald-700">+{r.totalIn}</span> /{' '}
                      <span className="text-orange-700">-{r.totalOut}</span>
                    </td>
                    <td className="py-2 px-3 text-right font-mono">{formatMoney(r.costValue, cur)}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatMoney(r.retailValue, cur)}</td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700">
                      +{formatMoney(r.potentialProfit, cur)}
                    </td>
                    <td className="py-2 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.status === 'OUT'
                            ? 'bg-red-100 text-red-800'
                            : r.status === 'LOW'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setSelectedProdId(r.productId)}
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-semibold cursor-pointer"
                        >
                          Adjust
                        </button>
                        {prod && (
                          <button
                            type="button"
                            onClick={() => setPrintLabelsFor(prod)}
                            title="Print Barcode Sticker"
                            className="p-1.5 rounded bg-slate-100 hover:bg-slate-900 hover:text-white cursor-pointer"
                          >
                            <Barcode className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {scannerOpen && (
        <BarcodeScannerModal
          products={products}
          title="Scan Product into Inventory"
          subtitle="Scan barcode to adjust stock or register a new SKU"
          allowUnknownBarcode
          onScanMatched={(prod) => {
            setSelectedProdId(prod.id);
            setScannerOpen(false);
            setFeedback(`Loaded "${prod.name}" for Stock In / Stock Out.`);
          }}
          onScanUnknown={(code) => {
            setScannerOpen(false);
            onScanUnknownBarcode(code);
          }}
          onClose={() => setScannerOpen(false)}
        />
      )}

      {printLabelsFor !== undefined && (
        <BarcodeLabelPrintModal
          products={products}
          store={store}
          initialProduct={printLabelsFor}
          onClose={() => setPrintLabelsFor(undefined)}
        />
      )}

      {reportPrintOpen && (
        <>
          {typeof document !== 'undefined' &&
            document.getElementById('printable-bill-root') &&
            createPortal(
              <div className="p-8 bg-white text-black font-sans text-xs">
                <div className="border-b-2 border-slate-900 pb-3 mb-4 flex justify-between items-start">
                  <div>
                    <h1 className="text-lg font-extrabold">{store.name} — Inventory & Stock Audit Report</h1>
                    <p className="text-slate-600">{store.address}, {store.city} · {store.taxLabel}IN: {store.taxId}</p>
                  </div>
                  <div className="text-right font-mono text-[11px]">
                    <div>Generated: {new Date().toLocaleString('en-IN')}</div>
                    <div>Filter: {categoryFilter} / {statusFilter}</div>
                  </div>
                </div>
                {summary && (
                  <div className="grid grid-cols-5 gap-2 mb-4 border border-slate-300 rounded p-2.5 bg-slate-50 font-mono text-[11px]">
                    <div>SKUs: <b>{summary.totalSkus}</b> ({summary.totalUnits} units)</div>
                    <div>In: <b>+{summary.totalUnitsIn}</b></div>
                    <div>Out: <b>-{summary.totalUnitsOut}</b></div>
                    <div>Cost Val: <b>{formatMoney(summary.totalCostValue, cur)}</b></div>
                    <div>Retail Val: <b>{formatMoney(summary.totalRetailValue, cur)}</b></div>
                  </div>
                )}
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b border-slate-400 text-left">
                      <th className="py-1.5 pr-2">SKU</th>
                      <th className="py-1.5 pr-2">Product</th>
                      <th className="py-1.5 pr-2">Category</th>
                      <th className="py-1.5 pr-2 text-right">Stock</th>
                      <th className="py-1.5 pr-2 text-right">In / Out</th>
                      <th className="py-1.5 pr-2 text-right">Cost Value</th>
                      <th className="py-1.5 pr-2 text-right">Retail Value</th>
                      <th className="py-1.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map((r) => (
                      <tr key={r.productId} className="border-b border-slate-200">
                        <td className="py-1 pr-2 font-mono">{r.sku}</td>
                        <td className="py-1 pr-2 font-medium">{r.name}</td>
                        <td className="py-1 pr-2">{r.category}</td>
                        <td className="py-1 pr-2 text-right font-mono">{r.stockQty} {r.unit}</td>
                        <td className="py-1 pr-2 text-right font-mono">+{r.totalIn} / -{r.totalOut}</td>
                        <td className="py-1 pr-2 text-right font-mono">{formatMoney(r.costValue, cur)}</td>
                        <td className="py-1 pr-2 text-right font-mono">{formatMoney(r.retailValue, cur)}</td>
                        <td className="py-1 text-right font-bold">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>,
              document.getElementById('printable-bill-root')!
            )}

          <div
            role="dialog"
            aria-modal="true"
            aria-label="Printable Stock Report Preview"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 no-print"
          >
            <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-emerald-400" />
                  <div>
                    <h3 className="font-heading font-bold text-sm">Stock Audit & Valuation Report Preview</h3>
                    <p className="text-[11px] text-slate-300">{filteredRows.length} SKUs ready for A4 print or PDF save</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Stock Report (A4)
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportPrintOpen(false)}
                    aria-label="Close stock report preview"
                    className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-6 overflow-y-auto custom-scrollbar bg-slate-100 text-xs">
                <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                  <div className="flex justify-between items-start border-b border-slate-200 pb-3">
                    <div>
                      <div className="font-heading font-extrabold text-base text-slate-900">{store.name} — Inventory Report</div>
                      <div className="text-slate-500">{store.address}, {store.city}</div>
                    </div>
                    <div className="text-right font-mono text-[11px] text-slate-500">
                      {categoryFilter} · {statusFilter} · {filteredRows.length} SKUs
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <tr>
                          <th className="py-2 px-2">SKU</th>
                          <th className="py-2 px-2">Product</th>
                          <th className="py-2 px-2 text-right">Stock</th>
                          <th className="py-2 px-2 text-right">In / Out</th>
                          <th className="py-2 px-2 text-right">Cost Value</th>
                          <th className="py-2 px-2 text-right">Retail Value</th>
                          <th className="py-2 px-2 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.map((r) => (
                          <tr key={r.productId}>
                            <td className="py-1.5 px-2 font-mono">{r.sku}</td>
                            <td className="py-1.5 px-2 font-medium">{r.name}</td>
                            <td className="py-1.5 px-2 text-right font-mono">{r.stockQty} {r.unit}</td>
                            <td className="py-1.5 px-2 text-right font-mono">+{r.totalIn} / -{r.totalOut}</td>
                            <td className="py-1.5 px-2 text-right font-mono">{formatMoney(r.costValue, cur)}</td>
                            <td className="py-1.5 px-2 text-right font-mono">{formatMoney(r.retailValue, cur)}</td>
                            <td className="py-1.5 px-2 text-right font-bold">{r.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
