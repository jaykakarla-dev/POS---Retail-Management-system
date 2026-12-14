import { describe, expect, it } from 'vitest';
import {
  aggregateTaxBreakdown,
  calculateLineItem,
  calculatePlywoodPricing,
  computeBearingDeg,
  estimateDeliveryEta,
  haversineDistanceKm,
  smoothGpsFix,
} from '../calculations.js';

describe('Retail POS calculations', () => {
  it('computes line item taxes, discount, and MRP savings accurately', () => {
    const res = calculateLineItem({
      mrp: 250,
      unitPrice: 200,
      qty: 3,
      discountAmt: 50,
      taxRate: 12,
      pricesIncludeTax: false,
    });
    expect(res.grossAmount).toBe(600);
    expect(res.netAmount).toBe(550);
    expect(res.taxAmt).toBe(66);
    expect(res.lineTotal).toBe(616);
    expect(res.mrpSavings).toBe(200); // 750 - 550
  });

  it('computes tax-inclusive line breakdown without penny drift', () => {
    const res = calculateLineItem({
      mrp: 118,
      unitPrice: 118,
      qty: 1,
      taxRate: 18,
      pricesIncludeTax: true,
    });
    expect(res.taxableValue).toBe(100);
    expect(res.taxAmt).toBe(18);
    expect(res.lineTotal).toBe(118);
  });

  it('aggregates CGST/SGST tax slabs cleanly', () => {
    const slabs = aggregateTaxBreakdown([
      { taxableValue: 100, taxRate: 5, taxAmt: 5 },
      { taxableValue: 200, taxRate: 5, taxAmt: 10 },
      { taxableValue: 100, taxRate: 18, taxAmt: 18 },
    ]);
    expect(slabs).toEqual([
      { taxRate: 5, taxableValue: 300, cgstAmt: 7.5, sgstAmt: 7.5, totalTax: 15 },
      { taxRate: 18, taxableValue: 100, cgstAmt: 9, sgstAmt: 9, totalTax: 18 },
    ]);
  });

  it('calculates plywood sheet area and proportional price', () => {
    const ply = calculatePlywoodPricing(
      {
        price: 3200,
        dimensions: { lengthFt: 8, widthFt: 4, thicknessMm: 18, sqftPerUnit: 32 },
      },
      4
    );
    expect(ply.totalSqft).toBe(128);
    expect(ply.unitPricePerSqft).toBe(100);
    expect(ply.totalAmount).toBe(12800);
  });
});

describe('Accurate GPS tracking math', () => {
  it('computes accurate Haversine distance and compass bearing', () => {
    const dist = haversineDistanceKm(12.9716, 77.5946, 12.9352, 77.6245);
    expect(dist).toBeGreaterThan(4.5);
    expect(dist).toBeLessThan(6.0);

    const bearing = computeBearingDeg(12.9716, 77.5946, 12.9352, 77.6245);
    expect(bearing).toBeGreaterThan(120);
    expect(bearing).toBeLessThan(165);
  });

  it('rejects extreme outlier teleports and low-accuracy fixes', () => {
    const prev = {
      lat: 12.9716,
      lng: 77.5946,
      accuracyMeters: 6,
      speedKmh: 28,
      headingDeg: 90,
      recordedAt: new Date(Date.now() - 5000).toISOString(),
    };

    const lowAcc = smoothGpsFix(prev, {
      lat: 12.972,
      lng: 77.595,
      accuracyMeters: 420,
      recordedAt: new Date().toISOString(),
    });
    expect(lowAcc.accepted).toBe(false);

    const teleport = smoothGpsFix(prev, {
      lat: 13.5,
      lng: 77.9,
      accuracyMeters: 10,
      recordedAt: new Date().toISOString(),
    });
    expect(teleport.accepted).toBe(false);
  });

  it('estimates realistic road ETA from coordinates and speed', () => {
    const eta = estimateDeliveryEta(12.9716, 77.5946, 12.95, 77.61, 30);
    expect(eta.distanceKm).toBeGreaterThan(2);
    expect(eta.etaMinutes).toBeGreaterThanOrEqual(4);
  });
});
