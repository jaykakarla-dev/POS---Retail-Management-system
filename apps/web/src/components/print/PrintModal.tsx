import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileText, Printer, Receipt, X } from 'lucide-react';
import type { Order, PurchaseOrder, StoreProfile } from '@aurelia/shared';
import { A4TaxInvoice, PurchaseOrderPrint, ThermalReceipt, formatMoney } from './ThermalReceipt';

interface PrintBillModalProps {
  order?: Order | null;
  purchaseOrder?: PurchaseOrder | null;
  store: StoreProfile;
  onClose: () => void;
}

function buildPlainTextReceipt(order: Order, store: StoreProfile): string {
  const cur = store.currencySymbol || '₹';
  const line = '------------------------------------------------';
  const rows = [
    store.name.toUpperCase(),
    `${store.address}, ${store.city}`,
    `Tel: ${store.phone} | ${store.taxLabel}IN: ${store.taxId}`,
    line,
    `BILL NO : ${order.orderNumber}`,
    `DATE    : ${new Date(order.createdAt).toLocaleString('en-IN')}`,
    `CASHIER : ${order.cashierName} (${order.registerId})`,
    `CUSTOMER: ${order.customerName} ${order.customerPhone}`,
    line,
    'ITEM                           QTY    RATE   AMT',
    line,
    ...order.items.map(
      (i, idx) =>
        `${idx + 1}. ${i.name.slice(0, 42)}\n   ${i.qty} ${i.unit} x ${i.unitPrice.toFixed(2)} = ${i.lineTotal.toFixed(2)}`
    ),
    line,
    `SUBTOTAL  : ${formatMoney(order.subtotal, cur)}`,
    `TAX TOTAL : ${formatMoney(order.taxTotal, cur)}`,
    `NET TOTAL : ${formatMoney(order.grandTotal, cur)}`,
    order.totalMrpSavings > 0 ? `SAVED     : ${formatMoney(order.totalMrpSavings, cur)}` : '',
    line,
    store.receiptFooter,
    'THANK YOU! VISIT AGAIN.',
  ];
  return rows.filter(Boolean).join('\n');
}

export const PrintBillModal: React.FC<PrintBillModalProps> = ({
  order,
  purchaseOrder,
  store,
  onClose,
}) => {
  const [format, setFormat] = useState<'80mm' | '58mm' | 'a4'>(
    purchaseOrder ? 'a4' : store.receiptWidth || '80mm'
  );

  const printableRoot =
    typeof document !== 'undefined' ? document.getElementById('printable-bill-root') : null;

  const content = purchaseOrder ? (
    <PurchaseOrderPrint po={purchaseOrder} store={store} />
  ) : order ? (
    format === 'a4' ? (
      <A4TaxInvoice order={order} store={store} />
    ) : (
      <ThermalReceipt order={order} store={store} widthMode={format} />
    )
  ) : null;

  function handlePrint() {
    window.print();
  }

  function handleDownloadText() {
    if (!order) return;
    const text = buildPlainTextReceipt(order, store);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${order.orderNumber}-receipt.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!content) return null;

  return (
    <>
      {/* Isolated print root outside main app tree */}
      {printableRoot && createPortal(content, printableRoot)}

      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-2.5 sm:p-4 no-print"
        role="dialog"
        aria-modal="true"
        aria-label="Printable Document Preview"
      >
        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 sm:py-3.5 bg-slate-900 text-white">
            <div className="flex items-center gap-2.5">
              <Receipt className="w-5 h-5 text-emerald-400" />
              <div>
                <h3 className="font-heading font-bold text-sm">
                  {purchaseOrder
                    ? `Purchase Order ${purchaseOrder.poNumber}`
                    : `Supermarket / POS Receipt ${order?.orderNumber}`}
                </h3>
                <p className="text-xs text-slate-300">
                  {order
                    ? `${order.items.length} line items · Ready for 80mm / 58mm thermal or A4 print`
                    : 'Print-ready supplier Purchase Order'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {order && (
                <div className="inline-flex rounded-lg bg-slate-800 p-1 text-xs">
                  {(['80mm', '58mm', 'a4'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFormat(m)}
                      className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                        format === m
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {m === 'a4' ? 'A4 Invoice' : `${m} Thermal`}
                    </button>
                  ))}
                </div>
              )}

              {order && (
                <button
                  type="button"
                  onClick={handleDownloadText}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  ESC/POS TXT
                </button>
              )}

              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Bill
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close print preview"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overflow-x-auto bg-slate-100 p-3 sm:p-6">
            {order && order.items.length >= 15 && format !== 'a4' && (
              <div className="max-w-md mx-auto mb-3 flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Long supermarket receipt ({order.items.length} items) — continuous thermal roll CSS enabled.
                </span>
              </div>
            )}
            {content}
          </div>
        </div>
      </div>
    </>
  );
};
