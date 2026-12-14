export type RetailVertical =
  | 'supermarket'
  | 'plywood'
  | 'furniture'
  | 'electronics'
  | 'pharmacy'
  | 'custom';

export type OrderChannel = 'POS' | 'WEB' | 'CUSTOMER_APP';

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PACKED'
  | 'DISPATCHED'
  | 'IN_TRANSIT'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';

export type PaymentMethod = 'CASH' | 'CARD' | 'UPI' | 'SPLIT' | 'COD';
export type PaymentStatus = 'PAID' | 'COD_PENDING';

export type UserRole = 'CUSTOMER' | 'POS_CASHIER' | 'STORE_MANAGER' | 'DRIVER';

export interface AuthUser {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  phone: string;
  storeId?: string | null;
  driverId?: string | null;
  staffCode?: string | null;
  loyaltyPoints?: number;
}

export type PurchaseOrderStatus =
  | 'DRAFT'
  | 'SENT'
  | 'PARTIAL'
  | 'RECEIVED'
  | 'CANCELLED';

export type DeliveryStatus =
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'ARRIVING'
  | 'DELIVERED'
  | 'DECLINED'
  | 'FAILED';

export type ProductShape3D = 'box' | 'bottle' | 'sheet' | 'screen' | 'furniture' | 'blister';

export interface ProductSideImages {
  front: string;
  back: string;
  left: string;
  right: string;
}

export interface StoreFeatures {
  dimensionsCalculator: boolean;
  batchExpiry: boolean;
  serialTracking: boolean;
  weightScale: boolean;
  assemblyScheduling: boolean;
}

export interface StoreProfile {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  vertical: RetailVertical;
  currencySymbol: string;
  taxLabel: string;
  taxId: string;
  licenseNo: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  phone: string;
  email: string;
  primaryColor: string;
  accentColor: string;
  logoUrl?: string | null;
  receiptFooter: string;
  receiptWidth: '80mm' | '58mm';
  features: StoreFeatures;
  createdAt: string;
}

export interface ProductDimensions {
  lengthFt?: number;
  widthFt?: number;
  thicknessMm?: number;
  sqftPerUnit?: number;
}

export interface Product {
  id: string;
  storeId: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  description: string;
  imageUrl: string;
  galleryImages?: string[];
  model3dUrl?: string | null;
  sideImages?: ProductSideImages;
  shape3d?: ProductShape3D;
  unit: string;
  mrp: number;
  price: number;
  costPrice: number;
  taxRate: number;
  hsnCode: string;
  stockQty: number;
  reorderLevel: number;
  trackSerial: boolean;
  trackBatch: boolean;
  batchNo?: string | null;
  expiryDate?: string | null;
  dimensions?: ProductDimensions | null;
  specs?: Record<string, string>;
  isActive: boolean;
  createdAt: string;
}

export interface Customer {
  id: string;
  storeId: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  lat: number;
  lng: number;
  gstin?: string | null;
  loyaltyPoints: number;
  creditBalance: number;
  createdAt: string;
}

export interface Vendor {
  id: string;
  storeId: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  paymentTermsDays: number;
  rating: number;
  createdAt: string;
}

export interface PurchaseOrderItem {
  id: string;
  poId: string;
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  orderedQty: number;
  receivedQty: number;
  unitCost: number;
  taxRate: number;
  lineTotal: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  storeId: string;
  vendorId: string;
  vendorName: string;
  status: PurchaseOrderStatus;
  orderDate: string;
  expectedDate: string;
  receivedDate?: string | null;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  notes: string;
  items: PurchaseOrderItem[];
}

export interface PaymentBreakdown {
  cash?: number;
  card?: number;
  upi?: number;
  cardLast4?: string;
  upiRef?: string;
  cashTendered?: number;
  changeDue?: number;
}

export interface OrderItemInput {
  productId: string;
  qty: number;
  discountAmt?: number;
  serialNo?: string;
  batchNo?: string;
  expiryDate?: string;
  dimensionSummary?: string;
  customUnitPrice?: number;
}

export interface OrderItem {
  id: string;
  orderId: string;
  productId: string;
  sku: string;
  barcode: string;
  name: string;
  hsnCode: string;
  unit: string;
  qty: number;
  mrp: number;
  unitPrice: number;
  discountAmt: number;
  taxRate: number;
  taxAmt: number;
  lineTotal: number;
  serialNo?: string | null;
  batchNo?: string | null;
  expiryDate?: string | null;
  dimensionSummary?: string | null;
}

export interface TaxSlabSummary {
  taxRate: number;
  taxableValue: number;
  cgstAmt: number;
  sgstAmt: number;
  totalTax: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  storeId: string;
  channel: OrderChannel;
  customerId?: string | null;
  customerName: string;
  customerPhone: string;
  customerGstin?: string | null;
  deliveryAddress?: string | null;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
  requiresDelivery: boolean;
  cashierName: string;
  registerId: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentsBreakdown?: PaymentBreakdown | null;
  subtotal: number;
  itemDiscountTotal: number;
  cartDiscount: number;
  taxTotal: number;
  deliveryFee: number;
  grandTotal: number;
  totalMrpSavings: number;
  loyaltyPointsEarned: number;
  notes: string;
  createdAt: string;
  items: OrderItem[];
  taxBreakdown?: TaxSlabSummary[];
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  vehicleType: string;
  vehicleNo: string;
  isOnline: boolean;
  currentLat: number;
  currentLng: number;
  accuracyMeters: number;
  speedKmh: number;
  headingDeg: number;
  lastSeenAt: string;
}

export interface GpsPoint {
  id?: string;
  deliveryId: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedKmh: number;
  headingDeg: number;
  recordedAt: string;
}

export interface DeliveryAssignment {
  id: string;
  orderId: string;
  orderNumber: string;
  storeId: string;
  storeName: string;
  storeVertical?: RetailVertical;
  driverId: string;
  driverName: string;
  driverPhone: string;
  vehicleNo: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  status: DeliveryStatus;
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  currentLat: number;
  currentLng: number;
  accuracyMeters: number;
  speedKmh: number;
  headingDeg: number;
  distanceRemainingKm: number;
  etaMinutes: number;
  pickupOtp: string;
  otpCode: string;
  riderPayout: number;
  paymentStatus: PaymentStatus;
  amountToCollect: number;
  collectedMethod?: 'CASH' | 'UPI' | 'PREPAID' | null;
  collectedRef?: string | null;
  acceptedAt?: string | null;
  pickedUpAt?: string | null;
  podNotes?: string | null;
  podSignedBy?: string | null;
  assignedAt: string;
  deliveredAt?: string | null;
  updatedAt: string;
  orderGrandTotal?: number;
  orderItemsCount?: number;
  trackHistory?: GpsPoint[];
}

export interface CategoryItem {
  id: string;
  storeId: string;
  name: string;
  description: string;
  color: string;
  productCount?: number;
  createdAt: string;
}

export interface StockReportRow {
  productId: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  unit: string;
  stockQty: number;
  reorderLevel: number;
  costPrice: number;
  sellingPrice: number;
  costValue: number;
  retailValue: number;
  potentialProfit: number;
  totalIn: number;
  totalOut: number;
  status: 'HEALTHY' | 'LOW' | 'OUT';
}

export interface StockReportSummary {
  totalSkus: number;
  totalUnits: number;
  totalCostValue: number;
  totalRetailValue: number;
  totalPotentialProfit: number;
  totalUnitsIn: number;
  totalUnitsOut: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export interface InventoryMovement {
  id: string;
  storeId: string;
  productId: string;
  productName: string;
  sku: string;
  type: 'PO_RECEIPT' | 'POS_SALE' | 'ONLINE_ORDER' | 'ADJUSTMENT' | 'RETURN';
  deltaQty: number;
  balanceAfter: number;
  referenceId: string;
  note: string;
  createdAt: string;
}

export interface PosShift {
  id: string;
  storeId: string;
  registerId: string;
  cashierName: string;
  openedAt: string;
  closedAt?: string | null;
  openingCash: number;
  expectedCash: number;
  actualCash?: number | null;
  totalSales: number;
  orderCount: number;
  status: 'OPEN' | 'CLOSED';
}

export interface PosCartLineSync {
  productId: string;
  sku: string;
  name: string;
  unit: string;
  qty: number;
  mrp: number;
  unitPrice: number;
  discountAmt: number;
  taxRate: number;
  lineTotal: number;
  dimensionSummary?: string;
  serialNo?: string;
}

export interface PosCustomerDisplayState {
  storeId: string;
  registerId: string;
  cashierName: string;
  customerName: string;
  loyaltyPoints: number;
  status: 'IDLE' | 'SCANNING' | 'PAYMENT' | 'COMPLETED';
  items: PosCartLineSync[];
  subtotal: number;
  itemDiscountTotal: number;
  cartDiscount: number;
  taxTotal: number;
  grandTotal: number;
  totalMrpSavings: number;
  paymentMethod?: PaymentMethod;
  upiQrPayload?: string;
  lastCompletedOrder?: Order | null;
  updatedAt: string;
}
