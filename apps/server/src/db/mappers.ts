import { aggregateTaxBreakdown } from '@aurelia/shared';
import { inferProductShape3d } from '../utils/productArt.js';
import type {
  Customer,
  DeliveryAssignment,
  Driver,
  GpsPoint,
  InventoryMovement,
  Order,
  OrderItem,
  PosShift,
  Product,
  PurchaseOrder,
  PurchaseOrderItem,
  StoreProfile,
  Vendor,
} from '@aurelia/shared';

export function mapStoreRow(row: Record<string, unknown>): StoreProfile {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    tagline: String(row.tagline),
    vertical: row.vertical as StoreProfile['vertical'],
    currencySymbol: String(row.currency_symbol),
    taxLabel: String(row.tax_label),
    taxId: String(row.tax_id),
    licenseNo: String(row.license_no ?? ''),
    address: String(row.address),
    city: String(row.city),
    lat: Number(row.lat),
    lng: Number(row.lng),
    phone: String(row.phone),
    email: String(row.email),
    primaryColor: String(row.primary_color),
    accentColor: String(row.accent_color),
    logoUrl: row.logo_url ? String(row.logo_url) : null,
    receiptFooter: String(row.receipt_footer),
    receiptWidth: (row.receipt_width as '80mm' | '58mm') ?? '80mm',
    features: JSON.parse(String(row.features_json)),
    createdAt: String(row.created_at),
  };
}

// One-based cover positions for the unmodified, bundled sample galleries.
// The selected photograph is also the first thumbnail across web, POS and mobile.
const sampleCovers: Record<string, number> = {
  'FM-1002': 3, 'FM-1003': 2, 'FM-1009': 2, 'FM-1010': 4, 'FM-1014': 2,
  'FM-1015': 4, 'FM-1017': 2, 'FM-1018': 3, 'FM-1019': 3, 'FM-1022': 2,
  'FM-1025': 4, 'FM-1028': 4, 'FM-1029': 2, 'FM-1030': 3, 'FM-1031': 3,
  'FM-1032': 3, 'FM-1034': 3, 'FM-1036': 2,
  'PLY-2001': 3, 'PLY-2006': 2, 'PLY-2007': 4, 'PLY-2010': 3,
  'FRN-3002': 3, 'FRN-3003': 4, 'FRN-3004': 2, 'FRN-3007': 2,
  'ELC-4001': 2, 'ELC-4002': 4, 'ELC-4003': 2, 'ELC-4007': 3, 'ELC-4008': 4,
  'PHM-5003': 4, 'PHM-5005': 4, 'PHM-5006': 2,
};

export function mapProductRow(row: Record<string, unknown>): Product {
  const imageUrl = String(row.image_url);
  const name = String(row.name);
  const storeId = String(row.store_id);
  const verticalGuess = storeId.includes('ply') || storeId.includes('timber')
    ? 'plywood'
    : storeId.includes('oak') || storeId.includes('furn')
      ? 'furniture'
      : storeId.includes('volt') || storeId.includes('elec')
        ? 'electronics'
        : storeId.includes('care') || storeId.includes('pharm')
          ? 'pharmacy'
          : 'supermarket';

  let parsedGallery: string[] = [];
  if (row.gallery_json) {
    try {
      const arr = JSON.parse(String(row.gallery_json));
      if (Array.isArray(arr)) {
        parsedGallery = arr.map((x) => String(x)).filter(Boolean);
      }
    } catch {
      parsedGallery = [];
    }
  }
  if (parsedGallery.length === 0) {
    if (imageUrl.startsWith('/products/') && imageUrl.endsWith('-1.jpg')) {
      parsedGallery = [1, 2, 3, 4].map((idx) => imageUrl.replace('-1.jpg', `-${idx}.jpg`));
    } else if (imageUrl.startsWith('/api/assets/product-art')) {
      parsedGallery = (['front', 'back', 'left', 'right'] as const).map(
        (side) => `${imageUrl}&side=${side}`
      );
    } else {
      parsedGallery = [imageUrl, imageUrl, imageUrl, imageUrl];
    }
  }
  const galleryImages = parsedGallery.slice(0, 4);
  const sku = String(row.sku);
  const cover = sampleCovers[sku];
  if (
    cover && imageUrl === galleryImages[0] && galleryImages.length === 4 &&
    galleryImages.every((url, index) => url === `/products/${sku.toLowerCase()}-${index + 1}.jpg`)
  ) {
    galleryImages.unshift(...galleryImages.splice(cover - 1, 1));
  }
  while (galleryImages.length < 4) {
    galleryImages.push(galleryImages[galleryImages.length - 1] ?? imageUrl);
  }
  const model3dUrl = row.model_3d_url ? String(row.model_3d_url) : null;

  return {
    id: String(row.id),
    storeId,
    sku,
    barcode: String(row.barcode),
    name,
    category: String(row.category),
    description: String(row.description ?? ''),
    imageUrl: galleryImages[0] ?? imageUrl,
    galleryImages,
    model3dUrl,
    sideImages: {
      front: galleryImages[0],
      back: galleryImages[1],
      left: galleryImages[2],
      right: galleryImages[3],
    },
    shape3d: inferProductShape3d(name, verticalGuess),
    unit: String(row.unit),
    mrp: Number(row.mrp),
    price: Number(row.price),
    costPrice: Number(row.cost_price),
    taxRate: Number(row.tax_rate),
    hsnCode: String(row.hsn_code ?? ''),
    stockQty: Number(row.stock_qty),
    reorderLevel: Number(row.reorder_level),
    trackSerial: Boolean(row.track_serial),
    trackBatch: Boolean(row.track_batch),
    batchNo: row.batch_no ? String(row.batch_no) : null,
    expiryDate: row.expiry_date ? String(row.expiry_date) : null,
    dimensions: row.dimensions_json ? JSON.parse(String(row.dimensions_json)) : null,
    specs: row.specs_json ? JSON.parse(String(row.specs_json)) : undefined,
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at),
  };
}

export function mapCustomerRow(row: Record<string, unknown>): Customer {
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    name: String(row.name),
    phone: String(row.phone),
    email: String(row.email ?? ''),
    address: String(row.address ?? ''),
    lat: Number(row.lat),
    lng: Number(row.lng),
    gstin: row.gstin ? String(row.gstin) : null,
    loyaltyPoints: Number(row.loyalty_points),
    creditBalance: Number(row.credit_balance),
    createdAt: String(row.created_at),
  };
}

export function mapVendorRow(row: Record<string, unknown>): Vendor {
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    name: String(row.name),
    contactPerson: String(row.contact_person),
    phone: String(row.phone),
    email: String(row.email ?? ''),
    address: String(row.address ?? ''),
    gstin: String(row.gstin ?? ''),
    paymentTermsDays: Number(row.payment_terms_days),
    rating: Number(row.rating),
    createdAt: String(row.created_at),
  };
}

export function mapPurchaseOrderItemRow(row: Record<string, unknown>): PurchaseOrderItem {
  return {
    id: String(row.id),
    poId: String(row.po_id),
    productId: String(row.product_id),
    sku: String(row.sku),
    productName: String(row.product_name),
    unit: String(row.unit),
    orderedQty: Number(row.ordered_qty),
    receivedQty: Number(row.received_qty),
    unitCost: Number(row.unit_cost),
    taxRate: Number(row.tax_rate),
    lineTotal: Number(row.line_total),
  };
}

export function mapPurchaseOrderRow(
  row: Record<string, unknown>,
  items: PurchaseOrderItem[]
): PurchaseOrder {
  return {
    id: String(row.id),
    poNumber: String(row.po_number),
    storeId: String(row.store_id),
    vendorId: String(row.vendor_id),
    vendorName: String(row.vendor_name),
    status: row.status as PurchaseOrder['status'],
    orderDate: String(row.order_date),
    expectedDate: String(row.expected_date),
    receivedDate: row.received_date ? String(row.received_date) : null,
    subtotal: Number(row.subtotal),
    taxTotal: Number(row.tax_total),
    grandTotal: Number(row.grand_total),
    notes: String(row.notes ?? ''),
    items,
  };
}

export function mapOrderItemRow(row: Record<string, unknown>): OrderItem {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    productId: String(row.product_id),
    sku: String(row.sku),
    barcode: String(row.barcode),
    name: String(row.name),
    hsnCode: String(row.hsn_code ?? ''),
    unit: String(row.unit),
    qty: Number(row.qty),
    mrp: Number(row.mrp),
    unitPrice: Number(row.unit_price),
    discountAmt: Number(row.discount_amt),
    taxRate: Number(row.tax_rate),
    taxAmt: Number(row.tax_amt),
    lineTotal: Number(row.line_total),
    serialNo: row.serial_no ? String(row.serial_no) : null,
    batchNo: row.batch_no ? String(row.batch_no) : null,
    expiryDate: row.expiry_date ? String(row.expiry_date) : null,
    dimensionSummary: row.dimension_summary ? String(row.dimension_summary) : null,
  };
}

export function mapOrderRow(row: Record<string, unknown>, items: OrderItem[]): Order {
  const taxBreakdown = aggregateTaxBreakdown(
    items.map((item) => ({
      taxRate: item.taxRate,
      taxAmt: item.taxAmt,
      taxableValue: Number((item.lineTotal - item.taxAmt).toFixed(2)),
    }))
  );

  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    storeId: String(row.store_id),
    channel: row.channel as Order['channel'],
    customerId: row.customer_id ? String(row.customer_id) : null,
    customerName: String(row.customer_name),
    customerPhone: String(row.customer_phone),
    customerGstin: row.customer_gstin ? String(row.customer_gstin) : null,
    deliveryAddress: row.delivery_address ? String(row.delivery_address) : null,
    deliveryLat: row.delivery_lat !== null && row.delivery_lat !== undefined ? Number(row.delivery_lat) : null,
    deliveryLng: row.delivery_lng !== null && row.delivery_lng !== undefined ? Number(row.delivery_lng) : null,
    requiresDelivery: Boolean(row.requires_delivery),
    cashierName: String(row.cashier_name),
    registerId: String(row.register_id),
    status: row.status as Order['status'],
    paymentMethod: row.payment_method as Order['paymentMethod'],
    paymentStatus: (row.payment_status as Order['paymentStatus']) ?? 'PAID',
    paymentsBreakdown: row.payments_breakdown_json
      ? JSON.parse(String(row.payments_breakdown_json))
      : null,
    subtotal: Number(row.subtotal),
    itemDiscountTotal: Number(row.item_discount_total),
    cartDiscount: Number(row.cart_discount),
    taxTotal: Number(row.tax_total),
    deliveryFee: Number(row.delivery_fee),
    grandTotal: Number(row.grand_total),
    totalMrpSavings: Number(row.total_mrp_savings),
    loyaltyPointsEarned: Number(row.loyalty_points_earned),
    notes: String(row.notes ?? ''),
    createdAt: String(row.created_at),
    items,
    taxBreakdown,
  };
}

export function mapDriverRow(row: Record<string, unknown>): Driver {
  return {
    id: String(row.id),
    name: String(row.name),
    phone: String(row.phone),
    vehicleType: String(row.vehicle_type),
    vehicleNo: String(row.vehicle_no),
    isOnline: Boolean(row.is_online),
    currentLat: Number(row.current_lat),
    currentLng: Number(row.current_lng),
    accuracyMeters: Number(row.accuracy_meters),
    speedKmh: Number(row.speed_kmh),
    headingDeg: Number(row.heading_deg),
    lastSeenAt: String(row.last_seen_at),
  };
}

export function mapGpsPointRow(row: Record<string, unknown>): GpsPoint {
  return {
    id: String(row.id),
    deliveryId: String(row.delivery_id),
    lat: Number(row.lat),
    lng: Number(row.lng),
    accuracyMeters: Number(row.accuracy_meters),
    speedKmh: Number(row.speed_kmh),
    headingDeg: Number(row.heading_deg),
    recordedAt: String(row.recorded_at),
  };
}

export function mapDeliveryRow(
  row: Record<string, unknown>,
  trackHistory?: GpsPoint[]
): DeliveryAssignment {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    orderNumber: String(row.order_number),
    storeId: String(row.store_id),
    storeName: String(row.store_name),
    storeVertical: row.store_vertical ? (String(row.store_vertical) as DeliveryAssignment['storeVertical']) : undefined,
    driverId: String(row.driver_id),
    driverName: String(row.driver_name),
    driverPhone: String(row.driver_phone),
    vehicleNo: String(row.vehicle_no),
    customerName: String(row.customer_name),
    customerPhone: String(row.customer_phone),
    deliveryAddress: String(row.delivery_address),
    status: row.status as DeliveryAssignment['status'],
    originLat: Number(row.origin_lat),
    originLng: Number(row.origin_lng),
    destLat: Number(row.dest_lat),
    destLng: Number(row.dest_lng),
    currentLat: Number(row.current_lat),
    currentLng: Number(row.current_lng),
    accuracyMeters: Number(row.accuracy_meters),
    speedKmh: Number(row.speed_kmh),
    headingDeg: Number(row.heading_deg),
    distanceRemainingKm: Number(row.distance_remaining_km),
    etaMinutes: Number(row.eta_minutes),
    pickupOtp: String(row.pickup_otp ?? '1234'),
    otpCode: String(row.otp_code),
    riderPayout: Number(row.rider_payout ?? 55),
    paymentStatus: (row.payment_status as DeliveryAssignment['paymentStatus']) ?? 'PAID',
    amountToCollect: Number(row.amount_to_collect ?? 0),
    collectedMethod: row.collected_method ? (String(row.collected_method) as DeliveryAssignment['collectedMethod']) : null,
    collectedRef: row.collected_ref ? String(row.collected_ref) : null,
    acceptedAt: row.accepted_at ? String(row.accepted_at) : null,
    pickedUpAt: row.picked_up_at ? String(row.picked_up_at) : null,
    podNotes: row.pod_notes ? String(row.pod_notes) : null,
    podSignedBy: row.pod_signed_by ? String(row.pod_signed_by) : null,
    assignedAt: String(row.assigned_at),
    deliveredAt: row.delivered_at ? String(row.delivered_at) : null,
    updatedAt: String(row.updated_at),
    orderGrandTotal:
      row.order_grand_total !== undefined ? Number(row.order_grand_total) : undefined,
    orderItemsCount:
      row.order_items_count !== undefined ? Number(row.order_items_count) : undefined,
    trackHistory,
  };
}

export function mapInventoryMovementRow(row: Record<string, unknown>): InventoryMovement {
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    productId: String(row.product_id),
    productName: String(row.product_name),
    sku: String(row.sku),
    type: row.type as InventoryMovement['type'],
    deltaQty: Number(row.delta_qty),
    balanceAfter: Number(row.balance_after),
    referenceId: String(row.reference_id),
    note: String(row.note ?? ''),
    createdAt: String(row.created_at),
  };
}

export function mapShiftRow(row: Record<string, unknown>): PosShift {
  return {
    id: String(row.id),
    storeId: String(row.store_id),
    registerId: String(row.register_id),
    cashierName: String(row.cashier_name),
    openedAt: String(row.opened_at),
    closedAt: row.closed_at ? String(row.closed_at) : null,
    openingCash: Number(row.opening_cash),
    expectedCash: Number(row.expected_cash),
    actualCash: row.actual_cash !== null && row.actual_cash !== undefined ? Number(row.actual_cash) : null,
    totalSales: Number(row.total_sales),
    orderCount: Number(row.order_count),
    status: row.status as PosShift['status'],
  };
}
