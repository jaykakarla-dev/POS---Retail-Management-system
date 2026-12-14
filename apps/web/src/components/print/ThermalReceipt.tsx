import React from 'react';
import type { Order, PurchaseOrder, StoreProfile } from '@aurelia/shared';
import { BarcodeSvg, QrSvg } from './BarcodeSvg';

export function formatMoney(amount: number, currency = '₹'): string {
  return `${currency}${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export const ThermalReceipt: React.FC<{
  order: Order;
  store: StoreProfile;
  widthMode?: '80mm' | '58mm';
}> = ({ order, store, widthMode = store.receiptWidth || '80mm' }) => {
  const cur = store.currencySymbol || '₹';
  const totalQty = order.items.reduce((acc, i) => acc + i.qty, 0);
  const paperClass =
    widthMode === '58mm'
      ? 'receipt-paper-58mm w-[260px] text-[10px]'
      : 'receipt-paper-80mm w-[340px] text-[11px]';

  const qrData = `${window.location.origin}/customer-app?track=${encodeURIComponent(order.orderNumber)}`;

  return (
    <div
      className={`${paperClass} mx-auto bg-white text-black font-mono leading-snug p-4 border border-slate-300 shadow-sm`}
    >
      {/* Store Header */}
      <div className="text-center border-b border-dashed border-black pb-2.5">
        <div className="inline-flex items-center justify-center w-9 h-9 rounded-lg border-2 border-black mb-1.5 font-heading font-extrabold text-sm">
          {store.name.slice(0, 2).toUpperCase()}
        </div>
        <div className="text-sm font-bold tracking-tight uppercase">{store.name}</div>
        <div className="text-[10px] mt-0.5">{store.address}</div>
        <div className="text-[10px]">{store.city} · Tel: {store.phone}</div>
        <div className="text-[10px] font-semibold mt-1">
          {store.taxLabel}IN: {store.taxId}
        </div>
        {store.licenseNo && (
          <div className="text-[9.5px]">LIC: {store.licenseNo}</div>
        )}
      </div>

      {/* Invoice Metadata */}
      <div className="py-2 border-b border-dashed border-black space-y-0.5 text-[10px]">
        <div className="text-center font-bold tracking-wider uppercase mb-1">
          *** TAX INVOICE / POS BILL ***
        </div>
        <div className="flex justify-between">
          <span>Bill No:</span>
          <span className="font-bold">{order.orderNumber}</span>
        </div>
        <div className="flex justify-between">
          <span>Date:</span>
          <span>{new Date(order.createdAt).toLocaleString('en-IN')}</span>
        </div>
        <div className="flex justify-between">
          <span>Reg / Cashier:</span>
          <span>{order.registerId} / {order.cashierName}</span>
        </div>
        <div className="flex justify-between">
          <span>Customer:</span>
          <span className="font-semibold truncate max-w-[175px] text-right">
            {order.customerName}
          </span>
        </div>
        {order.customerPhone && (
          <div className="flex justify-between">
            <span>Phone:</span>
            <span>{order.customerPhone}</span>
          </div>
        )}
        {order.customerGstin && (
          <div className="flex justify-between">
            <span>Cust GSTIN:</span>
            <span>{order.customerGstin}</span>
          </div>
        )}
      </div>

      {/* Long Itemized Bill Rows */}
      <div className="py-1.5 border-b border-dashed border-black">
        <div className="grid grid-cols-12 font-bold border-b border-black pb-1 mb-1 text-[9.5px] uppercase">
          <div className="col-span-6">Item / HSN</div>
          <div className="col-span-2 text-right">Qty</div>
          <div className="col-span-2 text-right">Rate</div>
          <div className="col-span-2 text-right">Amt</div>
        </div>

        <div className="divide-y divide-dotted divide-slate-400">
          {order.items.map((item, idx) => (
            <div key={item.id} className="py-1 break-inside-avoid">
              <div className="font-semibold text-black leading-tight">
                {idx + 1}. {item.name}
              </div>
              <div className="grid grid-cols-12 text-[9.5px] text-slate-800 mt-0.5 items-baseline">
                <div className="col-span-6 truncate">
                  {item.hsnCode ? `HSN:${item.hsnCode} ` : ''}
                  {item.taxRate > 0 ? `@${item.taxRate}%` : '@0%'}
                  {item.mrp > item.unitPrice ? ` MRP:${item.mrp}` : ''}
                </div>
                <div className="col-span-2 text-right">
                  {item.qty}
                  <span className="text-[8.5px] ml-0.5">{item.unit}</span>
                </div>
                <div className="col-span-2 text-right">{item.unitPrice.toFixed(0)}</div>
                <div className="col-span-2 text-right font-bold">
                  {item.lineTotal.toFixed(2)}
                </div>
              </div>
              {item.dimensionSummary && (
                <div className="text-[9px] text-slate-700 mt-0.5">
                  Spec: {item.dimensionSummary}
                </div>
              )}
              {item.serialNo && (
                <div className="text-[9px] text-slate-700 mt-0.5">
                  S/N: {item.serialNo}
                </div>
              )}
              {item.batchNo && (
                <div className="text-[9px] text-slate-700 mt-0.5">
                  Batch: {item.batchNo} {item.expiryDate ? `Exp:${item.expiryDate}` : ''}
                </div>
              )}
              {item.discountAmt > 0 && (
                <div className="text-[9px] text-right font-medium">
                  Item Disc: -{formatMoney(item.discountAmt, cur)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Totals & Quantity Count */}
      <div className="py-2 border-b border-dashed border-black space-y-1 text-[10px]">
        <div className="flex justify-between font-semibold">
          <span>Items: {order.items.length} | Total Qty: {totalQty}</span>
          <span>Sub: {formatMoney(order.subtotal, cur)}</span>
        </div>
        <div className="flex justify-between">
          <span>Taxable Value:</span>
          <span>{formatMoney(order.subtotal, cur)}</span>
        </div>
        <div className="flex justify-between">
          <span>Total {store.taxLabel}:</span>
          <span>{formatMoney(order.taxTotal, cur)}</span>
        </div>
        {order.itemDiscountTotal + order.cartDiscount > 0 && (
          <div className="flex justify-between font-semibold">
            <span>Bill Discount:</span>
            <span>-{formatMoney(order.itemDiscountTotal + order.cartDiscount, cur)}</span>
          </div>
        )}
        {order.deliveryFee > 0 && (
          <div className="flex justify-between">
            <span>Delivery / Handling:</span>
            <span>{formatMoney(order.deliveryFee, cur)}</span>
          </div>
        )}
        <div className="flex justify-between text-sm font-extrabold border-t border-b border-black py-1.5 mt-1">
          <span>NET PAYABLE</span>
          <span>{formatMoney(order.grandTotal, cur)}</span>
        </div>
      </div>

      {/* Supermarket MRP Savings Banner */}
      {order.totalMrpSavings > 0 && (
        <div className="my-2 border-2 border-black py-1.5 px-2 text-center font-bold text-[10.5px] tracking-tight">
          *** YOU SAVED {formatMoney(order.totalMrpSavings, cur)} TODAY ***
        </div>
      )}

      {/* GST / Tax Slab Breakup Table */}
      {order.taxBreakdown && order.taxBreakdown.length > 0 && (
        <div className="py-1.5 border-b border-dashed border-black text-[9px]">
          <div className="font-bold uppercase text-center mb-1">
            {store.taxLabel} Summary Breakup
          </div>
          <div className="grid grid-cols-5 font-bold border-b border-black pb-0.5">
            <span>Slab</span>
            <span className="text-right">Taxable</span>
            <span className="text-right">CGST</span>
            <span className="text-right">SGST</span>
            <span className="text-right">Tax</span>
          </div>
          {order.taxBreakdown.map((t) => (
            <div key={t.taxRate} className="grid grid-cols-5 py-0.5">
              <span>{t.taxRate}%</span>
              <span className="text-right">{t.taxableValue.toFixed(2)}</span>
              <span className="text-right">{t.cgstAmt.toFixed(2)}</span>
              <span className="text-right">{t.sgstAmt.toFixed(2)}</span>
              <span className="text-right font-semibold">{t.totalTax.toFixed(2)}</span>
            </div>
          ))}
        </div>
      )}

      {/* Tender Breakdown */}
      <div className="py-2 border-b border-dashed border-black text-[10px] space-y-0.5">
        <div className="flex justify-between font-bold">
          <span>Payment Mode:</span>
          <span>{order.paymentMethod}</span>
        </div>
        {order.paymentsBreakdown?.cashTendered !== undefined && (
          <>
            <div className="flex justify-between">
              <span>Cash Tendered:</span>
              <span>{formatMoney(order.paymentsBreakdown.cashTendered, cur)}</span>
            </div>
            <div className="flex justify-between">
              <span>Change Returned:</span>
              <span>{formatMoney(order.paymentsBreakdown.changeDue ?? 0, cur)}</span>
            </div>
          </>
        )}
        {order.paymentsBreakdown?.cardLast4 && (
          <div className="flex justify-between">
            <span>Card Ref:</span>
            <span>**** {order.paymentsBreakdown.cardLast4}</span>
          </div>
        )}
        {order.paymentsBreakdown?.upiRef && (
          <div className="flex justify-between">
            <span>UPI Ref:</span>
            <span>{order.paymentsBreakdown.upiRef}</span>
          </div>
        )}
        {order.loyaltyPointsEarned > 0 && (
          <div className="flex justify-between font-semibold">
            <span>Loyalty Points Earned:</span>
            <span>+{order.loyaltyPointsEarned} pts</span>
          </div>
        )}
      </div>

      {/* Barcode & QR Verification */}
      <div className="pt-2.5 flex flex-col items-center gap-2 text-center">
        <BarcodeSvg value={order.orderNumber} height={38} />
        <div className="flex items-center gap-2.5 mt-1">
          <QrSvg value={qrData} size={68} />
          <div className="text-left text-[9px] max-w-[140px]">
            <div className="font-bold">Scan for Digital Receipt</div>
            <div>& Live Delivery GPS Tracking</div>
          </div>
        </div>
        <p className="text-[9px] text-slate-700 mt-1.5 leading-tight">
          {store.receiptFooter}
        </p>
        <div className="text-[9px] font-bold tracking-widest uppercase pt-1">
          THANK YOU · VISIT AGAIN
        </div>
        <div className="text-[8px] text-slate-500">Powered by AureliaPOS Retail OS</div>
      </div>
    </div>
  );
};

export const A4TaxInvoice: React.FC<{
  order: Order;
  store: StoreProfile;
}> = ({ order, store }) => {
  const cur = store.currencySymbol || '₹';
  return (
    <div className="a4-print-sheet max-w-3xl mx-auto bg-white text-slate-900 p-8 border border-slate-300 shadow-sm text-xs">
      <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
        <div>
          <h2 className="font-heading text-2xl font-bold text-slate-900">{store.name}</h2>
          <p className="text-slate-600 mt-1">{store.address}, {store.city}</p>
          <p className="text-slate-600">Phone: {store.phone} · Email: {store.email}</p>
          <p className="font-mono font-semibold mt-1">
            {store.taxLabel}IN: {store.taxId} {store.licenseNo ? `· ${store.licenseNo}` : ''}
          </p>
        </div>
        <div className="text-right">
          <div className="inline-block bg-slate-900 text-white font-mono px-3 py-1 text-xs font-bold tracking-wider uppercase rounded">
            TAX INVOICE
          </div>
          <div className="font-mono font-bold text-base mt-2">{order.orderNumber}</div>
          <div className="text-slate-600">{new Date(order.createdAt).toLocaleString('en-IN')}</div>
          <div className="text-slate-600">Channel: {order.channel} · Reg: {order.registerId}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6 py-4 border-b border-slate-200">
        <div>
          <div className="text-[11px] font-bold uppercase text-slate-500">Billed To</div>
          <div className="font-bold text-sm mt-0.5">{order.customerName}</div>
          {order.customerPhone && <div>Phone: {order.customerPhone}</div>}
          {order.customerGstin && <div className="font-mono">GSTIN: {order.customerGstin}</div>}
          {order.deliveryAddress && <div className="text-slate-600 mt-1">{order.deliveryAddress}</div>}
        </div>
        <div className="text-right">
          <div className="text-[11px] font-bold uppercase text-slate-500">Payment Summary</div>
          <div className="font-semibold mt-0.5">Method: {order.paymentMethod}</div>
          <div>Cashier: {order.cashierName}</div>
          <div>Status: {order.status}</div>
        </div>
      </div>

      <table className="w-full mt-4 border-collapse">
        <thead>
          <tr className="bg-slate-100 border-y border-slate-300 text-left font-bold">
            <th className="py-2 px-2">#</th>
            <th className="py-2 px-2">Item & Specifications</th>
            <th className="py-2 px-2">HSN</th>
            <th className="py-2 px-2 text-right">Qty</th>
            <th className="py-2 px-2 text-right">Rate</th>
            <th className="py-2 px-2 text-right">Tax</th>
            <th className="py-2 px-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {order.items.map((item, i) => (
            <tr key={item.id}>
              <td className="py-2 px-2 font-mono">{i + 1}</td>
              <td className="py-2 px-2">
                <div className="font-semibold">{item.name}</div>
                <div className="text-[10px] text-slate-500 font-mono">SKU: {item.sku}</div>
                {item.dimensionSummary && (
                  <div className="text-[10px] text-slate-700">{item.dimensionSummary}</div>
                )}
                {item.serialNo && <div className="text-[10px] text-slate-700">S/N: {item.serialNo}</div>}
              </td>
              <td className="py-2 px-2 font-mono">{item.hsnCode || '-'}</td>
              <td className="py-2 px-2 text-right font-mono">{item.qty} {item.unit}</td>
              <td className="py-2 px-2 text-right font-mono">{formatMoney(item.unitPrice, cur)}</td>
              <td className="py-2 px-2 text-right font-mono">{item.taxRate}% ({formatMoney(item.taxAmt, cur)})</td>
              <td className="py-2 px-2 text-right font-mono font-bold">{formatMoney(item.lineTotal, cur)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-6 flex justify-between items-start gap-6 pt-4 border-t border-slate-300">
        <div className="flex items-center gap-3">
          <QrSvg value={`${window.location.origin}/customer-app?track=${order.orderNumber}`} size={76} />
          <div className="text-[11px] text-slate-600 max-w-xs">
            <div className="font-bold text-slate-900">Verified Digital Invoice</div>
            <div>{store.receiptFooter}</div>
          </div>
        </div>
        <div className="w-64 space-y-1.5 font-mono">
          <div className="flex justify-between">
            <span>Subtotal (Taxable):</span>
            <span>{formatMoney(order.subtotal, cur)}</span>
          </div>
          <div className="flex justify-between">
            <span>Total Tax:</span>
            <span>{formatMoney(order.taxTotal, cur)}</span>
          </div>
          {order.deliveryFee > 0 && (
            <div className="flex justify-between">
              <span>Delivery Fee:</span>
              <span>{formatMoney(order.deliveryFee, cur)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold border-t-2 border-slate-900 pt-2">
            <span>Grand Total:</span>
            <span>{formatMoney(order.grandTotal, cur)}</span>
          </div>
          {order.totalMrpSavings > 0 && (
            <div className="text-right text-emerald-700 font-semibold">
              Total Customer Savings: {formatMoney(order.totalMrpSavings, cur)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const PurchaseOrderPrint: React.FC<{
  po: PurchaseOrder;
  store: StoreProfile;
}> = ({ po, store }) => {
  const cur = store.currencySymbol || '₹';
  return (
    <div className="a4-print-sheet max-w-3xl mx-auto bg-white text-slate-900 p-8 border border-slate-300 shadow-sm text-xs">
      <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-emerald-700">Purchase Order</div>
          <h2 className="font-heading text-2xl font-bold mt-1">{store.name}</h2>
          <p className="text-slate-600">{store.address}, {store.city}</p>
          <p className="font-mono">{store.taxLabel}IN: {store.taxId}</p>
        </div>
        <div className="text-right font-mono">
          <div className="text-lg font-bold">{po.poNumber}</div>
          <div>Status: {po.status}</div>
          <div>Order Date: {new Date(po.orderDate).toLocaleDateString('en-IN')}</div>
          <div>Expected: {new Date(po.expectedDate).toLocaleDateString('en-IN')}</div>
        </div>
      </div>

      <div className="py-4 border-b border-slate-200">
        <div className="text-[11px] font-bold uppercase text-slate-500">Supplier / Vendor</div>
        <div className="font-bold text-sm mt-0.5">{po.vendorName}</div>
        {po.notes && <div className="text-slate-600 mt-1">Notes: {po.notes}</div>}
      </div>

      <table className="w-full mt-4 border-collapse">
        <thead>
          <tr className="bg-slate-100 border-y border-slate-300 text-left font-bold">
            <th className="py-2 px-2">SKU</th>
            <th className="py-2 px-2">Product</th>
            <th className="py-2 px-2 text-right">Ordered</th>
            <th className="py-2 px-2 text-right">Received</th>
            <th className="py-2 px-2 text-right">Unit Cost</th>
            <th className="py-2 px-2 text-right">Tax</th>
            <th className="py-2 px-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {po.items.map((item) => (
            <tr key={item.id}>
              <td className="py-2 px-2 font-mono">{item.sku}</td>
              <td className="py-2 px-2 font-semibold">{item.productName}</td>
              <td className="py-2 px-2 text-right font-mono">{item.orderedQty} {item.unit}</td>
              <td className="py-2 px-2 text-right font-mono">{item.receivedQty} {item.unit}</td>
              <td className="py-2 px-2 text-right font-mono">{formatMoney(item.unitCost, cur)}</td>
              <td className="py-2 px-2 text-right font-mono">{item.taxRate}%</td>
              <td className="py-2 px-2 text-right font-mono font-bold">{formatMoney(item.lineTotal, cur)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-6 flex justify-end font-mono">
        <div className="w-64 space-y-1.5">
          <div className="flex justify-between">
            <span>Subtotal:</span>
            <span>{formatMoney(po.subtotal, cur)}</span>
          </div>
          <div className="flex justify-between">
            <span>Tax Total:</span>
            <span>{formatMoney(po.taxTotal, cur)}</span>
          </div>
          <div className="flex justify-between text-base font-bold border-t-2 border-slate-900 pt-2">
            <span>PO Grand Total:</span>
            <span>{formatMoney(po.grandTotal, cur)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
