import type { RetailVertical, StoreFeatures } from './types.js';

export interface VerticalTemplate {
  vertical: RetailVertical;
  label: string;
  subtitle: string;
  defaultPrimaryColor: string;
  defaultAccentColor: string;
  defaultTaxLabel: string;
  defaultUnits: string[];
  defaultCategories: string[];
  defaultFeatures: StoreFeatures;
  defaultReceiptFooter: string;
}

export const RETAIL_VERTICAL_TEMPLATES: Record<RetailVertical, VerticalTemplate> = {
  supermarket: {
    vertical: 'supermarket',
    label: 'Supermarket & Grocery',
    subtitle: 'High-velocity barcode scanning, PLU scales, multi-slab GST & long thermal bills',
    defaultPrimaryColor: '#047857',
    defaultAccentColor: '#EA580C',
    defaultTaxLabel: 'GST',
    defaultUnits: ['pcs', 'kg', 'g', 'L', 'ml', 'pack', 'box'],
    defaultCategories: [
      'Rice & Flour Bags',
      'Fresh Produce & Dairy',
      'Bakery & Chocolates',
      'Cool Drinks & Beverages',
      'Packaged Foods & Pantry',
      'Mops, Detergents & Cleaners',
      'Shampoo, Conditioner & Care',
    ],
    defaultFeatures: {
      dimensionsCalculator: false,
      batchExpiry: true,
      serialTracking: false,
      weightScale: true,
      assemblyScheduling: false,
    },
    defaultReceiptFooter:
      'Exchange within 7 days with original thermal receipt. Refrigerated & fresh produce non-returnable after 24 hrs.',
  },
  plywood: {
    vertical: 'plywood',
    label: 'Plywood, Timber & Hardware',
    subtitle: 'Sheet dimensions (8x4ft), thickness specs, sq.ft calculator & contractor B2B billing',
    defaultPrimaryColor: '#92400E',
    defaultAccentColor: '#0D9488',
    defaultTaxLabel: 'GST',
    defaultUnits: ['sheet', 'sqft', 'rft', 'kg', 'pcs', 'box'],
    defaultCategories: [
      'Marine & BWP Plywood',
      'MDF & HDHMR Boards',
      'Decorative Laminates',
      'Natural Veneers',
      'Architectural Hardware',
      'Adhesives & Edge Bands',
    ],
    defaultFeatures: {
      dimensionsCalculator: true,
      batchExpiry: false,
      serialTracking: false,
      weightScale: false,
      assemblyScheduling: false,
    },
    defaultReceiptFooter:
      'Check sheet grade, thickness & count before dispatch leaves yard. Custom-cut boards cannot be returned.',
  },
  furniture: {
    vertical: 'furniture',
    label: 'Furniture & Home Decor',
    subtitle: 'Finish/fabric variants, floor vs warehouse stock, delivery & assembly scheduling',
    defaultPrimaryColor: '#1E293B',
    defaultAccentColor: '#D97706',
    defaultTaxLabel: 'GST',
    defaultUnits: ['pcs', 'set', 'pair'],
    defaultCategories: [
      'Living Room',
      'Dining & Kitchen',
      'Bedroom & Wardrobes',
      'Home Office',
      'Lighting & Decor',
    ],
    defaultFeatures: {
      dimensionsCalculator: false,
      batchExpiry: false,
      serialTracking: false,
      weightScale: false,
      assemblyScheduling: true,
    },
    defaultReceiptFooter:
      'Includes 5-year structural warranty. White-glove delivery & assembly team inspects on-site with OTP.',
  },
  electronics: {
    vertical: 'electronics',
    label: 'Electronics & Appliances',
    subtitle: 'IMEI/Serial number capture, warranty registration, HSN codes & installation dispatch',
    defaultPrimaryColor: '#1D4ED8',
    defaultAccentColor: '#059669',
    defaultTaxLabel: 'GST',
    defaultUnits: ['pcs', 'unit', 'kit'],
    defaultCategories: [
      'Televisions & Audio',
      'Cooling & Appliances',
      'Laptops & Accessories',
      'Smart Home & Networking',
      'Power & Cables',
    ],
    defaultFeatures: {
      dimensionsCalculator: false,
      batchExpiry: false,
      serialTracking: true,
      weightScale: false,
      assemblyScheduling: true,
    },
    defaultReceiptFooter:
      'Manufacturer warranty valid with serial number on this invoice. 7-day DOA replacement with original box.',
  },
  pharmacy: {
    vertical: 'pharmacy',
    label: 'Pharmacy & Wellness',
    subtitle: 'Batch/lot tracking, expiry alerts, Rx/OTC tags & strip-to-tablet pricing',
    defaultPrimaryColor: '#0F766E',
    defaultAccentColor: '#2563EB',
    defaultTaxLabel: 'GST',
    defaultUnits: ['strip', 'tab', 'bottle', 'box', 'pcs'],
    defaultCategories: [
      'Prescription Care',
      'Vitamins & Supplements',
      'Medical Devices',
      'First Aid & Hygiene',
      'Nutrition & Hydration',
    ],
    defaultFeatures: {
      dimensionsCalculator: false,
      batchExpiry: true,
      serialTracking: false,
      weightScale: false,
      assemblyScheduling: false,
    },
    defaultReceiptFooter:
      'Dispensed under qualified pharmacist supervision. Verify batch & expiry before leaving counter.',
  },
  custom: {
    vertical: 'custom',
    label: 'Custom Retail Store',
    subtitle: 'Flexible multi-category retail template ready for any store format',
    defaultPrimaryColor: '#047857',
    defaultAccentColor: '#EA580C',
    defaultTaxLabel: 'GST',
    defaultUnits: ['pcs', 'box', 'kg', 'set'],
    defaultCategories: ['Featured', 'New Arrivals', 'Bestsellers', 'Accessories'],
    defaultFeatures: {
      dimensionsCalculator: false,
      batchExpiry: false,
      serialTracking: false,
      weightScale: false,
      assemblyScheduling: false,
    },
    defaultReceiptFooter: 'Thank you for shopping with us. Keep this bill for support or returns.',
  },
};
