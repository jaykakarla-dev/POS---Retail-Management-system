import type { GpsPoint, Product, TaxSlabSummary } from './types.js';

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface LineCalcInput {
  mrp: number;
  unitPrice: number;
  qty: number;
  discountAmt?: number;
  taxRate: number;
  pricesIncludeTax?: boolean;
}

export interface LineCalcResult {
  grossAmount: number;
  discountAmt: number;
  netAmount: number;
  taxableValue: number;
  taxAmt: number;
  lineTotal: number;
  mrpSavings: number;
}

export function calculateLineItem(input: LineCalcInput): LineCalcResult {
  const qty = Math.max(0, input.qty);
  const grossAmount = round2(input.unitPrice * qty);
  const discountAmt = round2(Math.min(grossAmount, Math.max(0, input.discountAmt ?? 0)));
  const netAfterDisc = round2(grossAmount - discountAmt);

  let taxableValue: number;
  let taxAmt: number;
  let lineTotal: number;

  if (input.pricesIncludeTax) {
    taxableValue = round2(netAfterDisc / (1 + input.taxRate / 100));
    taxAmt = round2(netAfterDisc - taxableValue);
    lineTotal = netAfterDisc;
  } else {
    taxableValue = netAfterDisc;
    taxAmt = round2((taxableValue * input.taxRate) / 100);
    lineTotal = round2(taxableValue + taxAmt);
  }

  const mrpGross = round2(Math.max(input.mrp, input.unitPrice) * qty);
  const mrpSavings = round2(Math.max(0, mrpGross - netAfterDisc));

  return {
    grossAmount,
    discountAmt,
    netAmount: netAfterDisc,
    taxableValue,
    taxAmt,
    lineTotal,
    mrpSavings,
  };
}

export function aggregateTaxBreakdown(
  lines: Array<{ taxableValue: number; taxRate: number; taxAmt: number }>
): TaxSlabSummary[] {
  const byRate = new Map<number, { taxableValue: number; totalTax: number }>();
  for (const line of lines) {
    const existing = byRate.get(line.taxRate) ?? { taxableValue: 0, totalTax: 0 };
    existing.taxableValue = round2(existing.taxableValue + line.taxableValue);
    existing.totalTax = round2(existing.totalTax + line.taxAmt);
    byRate.set(line.taxRate, existing);
  }

  return Array.from(byRate.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([taxRate, agg]) => {
      const cgstAmt = round2(agg.totalTax / 2);
      const sgstAmt = round2(agg.totalTax - cgstAmt);
      return {
        taxRate,
        taxableValue: agg.taxableValue,
        cgstAmt,
        sgstAmt,
        totalTax: agg.totalTax,
      };
    });
}

export function calculatePlywoodPricing(
  product: Pick<Product, 'price' | 'dimensions'>,
  sheetCount: number,
  customLengthFt?: number,
  customWidthFt?: number
): { totalSqft: number; unitPricePerSqft: number; totalAmount: number; summary: string } {
  const len = customLengthFt ?? product.dimensions?.lengthFt ?? 8;
  const wid = customWidthFt ?? product.dimensions?.widthFt ?? 4;
  const thickness = product.dimensions?.thicknessMm ?? 18;
  const sqftPerSheet = round2(len * wid);
  const totalSqft = round2(sqftPerSheet * sheetCount);
  // If product unit is 'sheet', price is per sheet; convert proportionally if custom size
  const baseSqft = product.dimensions?.sqftPerUnit ?? 32;
  const pricePerSqft = round2(product.price / Math.max(1, baseSqft));
  const totalAmount = round2(totalSqft * pricePerSqft);
  return {
    totalSqft,
    unitPricePerSqft: pricePerSqft,
    totalAmount,
    summary: `${sheetCount}× (${len}×${wid}ft · ${thickness}mm · ${totalSqft} sq.ft)`,
  };
}

const EARTH_RADIUS_KM = 6371;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return round2(EARTH_RADIUS_KM * c);
}

export function computeBearingDeg(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const bearing = (toDeg(Math.atan2(y, x)) + 360) % 360;
  return Math.round(bearing);
}

export interface RawGpsFix {
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedKmh?: number;
  headingDeg?: number;
  recordedAt?: string;
}

export interface SmoothedGpsResult {
  accepted: boolean;
  reason?: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedKmh: number;
  headingDeg: number;
}

/**
 * Accuracy-weighted Kalman-style GPS smoothing with outlier & jitter rejection.
 * Rejects extreme poor-accuracy fixes (> 250m) when a valid recent fix exists,
 * and filters impossible GPS teleports (> 180 km/h urban courier cap).
 */
export function smoothGpsFix(
  prev: Pick<GpsPoint, 'lat' | 'lng' | 'accuracyMeters' | 'speedKmh' | 'headingDeg' | 'recordedAt'> | null,
  next: RawGpsFix
): SmoothedGpsResult {
  const accuracy = Math.max(1, next.accuracyMeters || 12);

  if (prev) {
    if (accuracy > 250 && prev.accuracyMeters <= 100) {
      return {
        accepted: false,
        reason: `Low GPS accuracy (${Math.round(accuracy)}m) discarded in favor of better fix`,
        lat: prev.lat,
        lng: prev.lng,
        accuracyMeters: prev.accuracyMeters,
        speedKmh: prev.speedKmh,
        headingDeg: prev.headingDeg,
      };
    }

    const distKm = haversineDistanceKm(prev.lat, prev.lng, next.lat, next.lng);
    const dtHours = Math.max(
      1 / 3600,
      ((next.recordedAt ? Date.parse(next.recordedAt) : Date.now()) - Date.parse(prev.recordedAt)) /
        3_600_000
    );
    const impliedSpeed = distKm / dtHours;

    // Reject impossible teleport glitches if jump > 0.5km at > 180 km/h
    if (distKm > 0.5 && impliedSpeed > 180) {
      return {
        accepted: false,
        reason: `Outlier jump rejected (${Math.round(impliedSpeed)} km/h)`,
        lat: prev.lat,
        lng: prev.lng,
        accuracyMeters: prev.accuracyMeters,
        speedKmh: prev.speedKmh,
        headingDeg: prev.headingDeg,
      };
    }

    // Ignore micro-jitter smaller than 25% of reported accuracy radius when stationary
    if (distKm * 1000 < Math.max(2, accuracy * 0.2) && (next.speedKmh ?? 0) < 2) {
      return {
        accepted: true,
        lat: prev.lat,
        lng: prev.lng,
        accuracyMeters: round2(accuracy),
        speedKmh: 0,
        headingDeg: prev.headingDeg,
      };
    }

    // Kalman gain weight based on relative variance (lower accuracy = tighter weight)
    const prevVar = Math.pow(Math.max(3, prev.accuracyMeters), 2);
    const nextVar = Math.pow(Math.max(3, accuracy), 2);
    const gain = Math.min(0.92, Math.max(0.25, prevVar / (prevVar + nextVar)));

    const smoothedLat = prev.lat + gain * (next.lat - prev.lat);
    const smoothedLng = prev.lng + gain * (next.lng - prev.lng);
    const heading =
      next.headingDeg !== undefined && !Number.isNaN(next.headingDeg)
        ? Math.round(next.headingDeg)
        : distKm > 0.005
          ? computeBearingDeg(prev.lat, prev.lng, smoothedLat, smoothedLng)
          : prev.headingDeg;
    const speed =
      next.speedKmh !== undefined && !Number.isNaN(next.speedKmh)
        ? round2(Math.max(0, next.speedKmh))
        : round2(Math.min(120, impliedSpeed));

    return {
      accepted: true,
      lat: Number(smoothedLat.toFixed(6)),
      lng: Number(smoothedLng.toFixed(6)),
      accuracyMeters: round2(accuracy),
      speedKmh: speed,
      headingDeg: heading,
    };
  }

  return {
    accepted: true,
    lat: Number(next.lat.toFixed(6)),
    lng: Number(next.lng.toFixed(6)),
    accuracyMeters: round2(accuracy),
    speedKmh: round2(Math.max(0, next.speedKmh ?? 0)),
    headingDeg: Math.round(next.headingDeg ?? 0),
  };
}

export function generateEan13Barcode(seedNumber?: number): string {
  const base12 = String(
    seedNumber ?? Math.floor(890100000000 + Math.random() * 899999999)
  )
    .replace(/\D/g, '')
    .padStart(12, '8')
    .slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(base12[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return `${base12}${checkDigit}`;
}

export function estimateDeliveryEta(
  currentLat: number,
  currentLng: number,
  destLat: number,
  destLng: number,
  currentSpeedKmh: number
): { distanceKm: number; etaMinutes: number } {
  const straightKm = haversineDistanceKm(currentLat, currentLng, destLat, destLng);
  // Apply realistic urban road winding factor of 1.24x
  const roadKm = round2(straightKm * 1.24);
  const effectiveSpeed = currentSpeedKmh >= 8 ? currentSpeedKmh : 26;
  const etaMinutes = roadKm < 0.08 ? 1 : Math.max(1, Math.round((roadKm / effectiveSpeed) * 60));
  return { distanceKm: roadKm, etaMinutes };
}
