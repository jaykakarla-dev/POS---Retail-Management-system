import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Order, StoreProfile } from '@aurelia/shared';
import { ThermalReceipt } from '../components/print/ThermalReceipt';

// Provide minimal window shim for Node Vitest environment
if (typeof globalThis.window === 'undefined') {
  (globalThis as unknown as { window: { location: { origin: string } } }).window = {
    location: { origin: 'http://localhost:4000' },
  };
}

describe('Supermarket Long Thermal Receipt', () => {
  it('renders a 25-item supermarket thermal bill with tax slabs, MRP savings, and barcode', () => {
    const store: StoreProfile = {
      id: 'freshmart',
      slug: 'freshmart',
      name: 'FreshMart Hypermarket',
      tagline: 'Fresh groceries',
      vertical: 'supermarket',
      currencySymbol: '₹',
      taxLabel: 'GST',
      taxId: '29AABCF1042R1Z8',
      licenseNo: 'FSSAI-1122',
      address: '42 Indiranagar',
      city: 'Bengaluru',
      lat: 12.97,
      lng: 77.64,
      phone: '+91 80 4120 8800',
      email: 'orders@freshmart.io',
      primaryColor: '#047857',
      accentColor: '#EA580C',
      receiptFooter: 'Visit again!',
      receiptWidth: '80mm',
      features: {
        dimensionsCalculator: false,
        batchExpiry: true,
        serialTracking: false,
        weightScale: true,
        assemblyScheduling: false,
      },
      createdAt: new Date().toISOString(),
    };

    const items = Array.from({ length: 25 }, (_, i) => ({
      id: `oi-${i + 1}`,
      orderId: 'ord-1',
      productId: `p-${i + 1}`,
      sku: `FM-${1001 + i}`,
      barcode: `89010010000${i}`,
      name: `Supermarket Item #${i + 1}`,
      hsnCode: '10063020',
      unit: 'pcs',
      qty: 2,
      mrp: 150,
      unitPrice: 120,
      discountAmt: 0,
      taxRate: 5,
      taxAmt: 12,
      lineTotal: 252,
    }));

    const order: Order = {
      id: 'ord-1',
      orderNumber: 'INV-FM-2026-000999',
      storeId: 'freshmart',
      channel: 'POS',
      customerName: 'Ananya Sharma',
      customerPhone: '+91 98450 11223',
      requiresDelivery: false,
      cashierName: 'Kavya M.',
      registerId: 'REG-01',
      status: 'COMPLETED',
      paymentMethod: 'UPI',
      paymentStatus: 'PAID',
      paymentsBreakdown: { upi: 6300, upiRef: 'UPI-999' },
      subtotal: 6000,
      itemDiscountTotal: 0,
      cartDiscount: 0,
      taxTotal: 300,
      deliveryFee: 0,
      grandTotal: 6300,
      totalMrpSavings: 1500,
      loyaltyPointsEarned: 63,
      notes: '',
      createdAt: new Date().toISOString(),
      items,
      taxBreakdown: [{ taxRate: 5, taxableValue: 6000, cgstAmt: 150, sgstAmt: 150, totalTax: 300 }],
    };

    const html = renderToStaticMarkup(<ThermalReceipt order={order} store={store} widthMode="80mm" />);
    expect(html).toContain('FreshMart Hypermarket');
    expect(html).toContain('INV-FM-2026-000999');
    expect(html).toContain('25. Supermarket Item #25');
    expect(html).toContain('YOU SAVED');
    expect(html).toContain('GST Summary Breakup');
  });
});
