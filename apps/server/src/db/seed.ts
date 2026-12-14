import type { DatabaseSync } from 'node:sqlite';
import {
  RETAIL_VERTICAL_TEMPLATES,
  aggregateTaxBreakdown,
  calculateLineItem,
  computeBearingDeg,
  estimateDeliveryEta,
  round2,
} from '@aurelia/shared';
import type { RetailVertical } from '@aurelia/shared';
import { hashPassword } from '../routes/auth.js';
import { withTransaction } from './database.js';

interface SeedProductSpec {
  sku: string;
  barcode: string;
  name: string;
  category: string;
  description: string;
  unit: string;
  mrp: number;
  price: number;
  costPrice: number;
  taxRate: number;
  hsnCode: string;
  stockQty: number;
  reorderLevel: number;
  trackSerial?: boolean;
  trackBatch?: boolean;
  batchNo?: string;
  expiryDate?: string;
  dimensions?: { lengthFt?: number; widthFt?: number; thicknessMm?: number; sqftPerUnit?: number };
  specs?: Record<string, string>;
}

function artUrl(_vertical: RetailVertical, sku: string, _category: string, _name: string): string {
  return `/products/${sku.toLowerCase()}-1.jpg`;
}

export const STORE_STARTER_CATALOGS: Record<RetailVertical, SeedProductSpec[]> = {
  supermarket: [
    // Rice & Flour Bags + Cooking Staples
    { sku: 'FM-1001', barcode: '8901001000011', name: 'Royal Aged Basmati Rice Bag (5 kg)', category: 'Rice & Flour Bags', description: 'Extra-long grain 2-year aged aromatic basmati rice family bag.', unit: 'bag', mrp: 680, price: 549, costPrice: 440, taxRate: 5, hsnCode: '10063020', stockQty: 84, reorderLevel: 20 },
    { sku: 'FM-1027', barcode: '8901001000271', name: 'Sona Masoori Steam Rice Bag (10 kg)', category: 'Rice & Flour Bags', description: 'Lightweight everyday steamed white rice household 10 kg sack.', unit: 'bag', mrp: 720, price: 599, costPrice: 485, taxRate: 5, hsnCode: '10063090', stockQty: 58, reorderLevel: 15 },
    { sku: 'FM-1014', barcode: '8901001000141', name: 'Chakki Fresh Wheat Flour Bag (10 kg)', category: 'Rice & Flour Bags', description: 'MP Sharbati whole wheat stone-milled daily atta flour bag.', unit: 'bag', mrp: 560, price: 465, costPrice: 380, taxRate: 0, hsnCode: '11010000', stockQty: 65, reorderLevel: 15 },
    { sku: 'FM-1028', barcode: '8901001000288', name: 'Multigrain Atta Flour Bag (5 kg)', category: 'Rice & Flour Bags', description: '7-grain fiber-rich chakki whole grain flour household bag.', unit: 'bag', mrp: 360, price: 299, costPrice: 235, taxRate: 0, hsnCode: '11010000', stockQty: 42, reorderLevel: 10 },
    { sku: 'FM-1007', barcode: '8901001000073', name: 'Organic Unpolished Toor Dal Pack (1 kg)', category: 'Rice & Flour Bags', description: 'Chemical-free farm-sourced yellow split pigeon peas.', unit: 'kg', mrp: 215, price: 179, costPrice: 142, taxRate: 0, hsnCode: '07136000', stockQty: 110, reorderLevel: 30 },
    { sku: 'FM-1004', barcode: '8901001000042', name: 'Extra Virgin Cold-Pressed Olive Oil (1 L)', category: 'Rice & Flour Bags', description: 'First cold-press Mediterranean cooking olive oil bottle.', unit: 'bottle', mrp: 1299, price: 999, costPrice: 780, taxRate: 5, hsnCode: '15091000', stockQty: 36, reorderLevel: 10 },
    { sku: 'FM-1010', barcode: '8901001000103', name: 'Himalayan Pink Rock Salt Pack (1 kg)', category: 'Rice & Flour Bags', description: 'Mineral-rich fine crystal pink cooking salt.', unit: 'pack', mrp: 120, price: 92, costPrice: 64, taxRate: 0, hsnCode: '25010090', stockQty: 75, reorderLevel: 20 },

    // Fresh Produce & Dairy Essentials
    { sku: 'FM-1002', barcode: '8901001000028', name: 'FarmFresh A2 Gir Cow Milk Bottle (1 L)', category: 'Fresh Produce & Dairy', description: 'Unprocessed pasteurized A2 milk delivered chilled daily.', unit: 'L', mrp: 95, price: 88, costPrice: 72, taxRate: 0, hsnCode: '04012000', stockQty: 62, reorderLevel: 25, trackBatch: true, batchNo: 'A2-DEC14', expiryDate: '2026-12-19' },
    { sku: 'FM-1008', barcode: '8901001000080', name: 'Free-Range Brown Eggs Carton (Pack of 12)', category: 'Fresh Produce & Dairy', description: 'Antibiotic-free farm fresh brown eggs carton.', unit: 'box', mrp: 160, price: 138, costPrice: 105, taxRate: 0, hsnCode: '04072100', stockQty: 40, reorderLevel: 15 },
    { sku: 'FM-1009', barcode: '8901001000097', name: 'Greek Yogurt Natural Unsweetened (400g)', category: 'Fresh Produce & Dairy', description: 'High-protein strained probiotic natural yogurt.', unit: 'pcs', mrp: 140, price: 119, costPrice: 88, taxRate: 5, hsnCode: '04031000', stockQty: 32, reorderLevel: 10 },
    { sku: 'FM-1015', barcode: '8901001000158', name: 'Cultured Grass-Fed White Butter (500g)', category: 'Fresh Produce & Dairy', description: 'Rich unsalted creamy dairy table butter.', unit: 'pack', mrp: 310, price: 279, costPrice: 220, taxRate: 12, hsnCode: '04051000', stockQty: 34, reorderLevel: 10 },
    { sku: 'FM-1003', barcode: '8901001000035', name: 'Alphonso Ratnagiri Mangoes (1 kg)', category: 'Fresh Produce & Dairy', description: 'Naturally ripened grade-A Ratnagiri Alphonso mangoes.', unit: 'kg', mrp: 360, price: 299, costPrice: 230, taxRate: 0, hsnCode: '08045020', stockQty: 45, reorderLevel: 15 },
    { sku: 'FM-1022', barcode: '8901001000226', name: 'Vine-Ripened Hydroponic Tomatoes (1 kg)', category: 'Fresh Produce & Dairy', description: 'Pesticide-free sweet red vine tomatoes.', unit: 'kg', mrp: 90, price: 68, costPrice: 44, taxRate: 0, hsnCode: '07020000', stockQty: 74, reorderLevel: 20 },

    // Bakery & Chocolates
    { sku: 'FM-1005', barcode: '8901001000059', name: 'Artisan Multigrain Sourdough Loaf', category: 'Bakery & Chocolates', description: 'Slow-fermented 24h stone-baked multigrain sourdough bread.', unit: 'pcs', mrp: 165, price: 145, costPrice: 95, taxRate: 5, hsnCode: '19059020', stockQty: 28, reorderLevel: 8 },
    { sku: 'FM-1016', barcode: '8901001000165', name: '70% Dark Belgian Chocolate Bar (100g)', category: 'Bakery & Chocolates', description: 'Single-origin dark couverture cocoa chocolate bar.', unit: 'pcs', mrp: 220, price: 185, costPrice: 135, taxRate: 18, hsnCode: '18063200', stockQty: 58, reorderLevel: 15 },
    { sku: 'FM-1029', barcode: '8901001000295', name: 'Milk Chocolate Hazelnut Bar (120g)', category: 'Bakery & Chocolates', description: 'Creamy roasted hazelnut milk chocolate confection bar.', unit: 'pcs', mrp: 250, price: 210, costPrice: 155, taxRate: 18, hsnCode: '18063100', stockQty: 44, reorderLevel: 12 },
    { sku: 'FM-1030', barcode: '8901001000301', name: 'Fresh Butter Croissants Bakery Pack (4 pcs)', category: 'Bakery & Chocolates', description: 'Flaky French-butter bakery croissants fresh daily.', unit: 'pack', mrp: 210, price: 175, costPrice: 115, taxRate: 5, hsnCode: '19059090', stockQty: 24, reorderLevel: 6 },

    // Cool Drinks & Beverages
    { sku: 'FM-1031', barcode: '8901001000318', name: 'Chilled Classic Cola Cool Drink (6 × 330ml)', category: 'Cool Drinks & Beverages', description: 'Refreshing carbonated cola cool drinks 6-can party pack.', unit: 'pack', mrp: 240, price: 199, costPrice: 145, taxRate: 28, hsnCode: '22021010', stockQty: 78, reorderLevel: 20 },
    { sku: 'FM-1017', barcode: '8901001000172', name: 'Sparkling Mineral Water Bottles (6 × 500ml)', category: 'Cool Drinks & Beverages', description: 'Zero-calorie crisp natural sparkling water bottles.', unit: 'pack', mrp: 360, price: 299, costPrice: 215, taxRate: 18, hsnCode: '22011020', stockQty: 42, reorderLevel: 10 },
    { sku: 'FM-1011', barcode: '8901001000110', name: 'Cold-Pressed Valencia Orange Juice (1 L)', category: 'Cool Drinks & Beverages', description: 'Chilled 100% pressed Valencia oranges fruit beverage.', unit: 'bottle', mrp: 240, price: 199, costPrice: 148, taxRate: 12, hsnCode: '20091900', stockQty: 44, reorderLevel: 12 },
    { sku: 'FM-1006', barcode: '8901001000066', name: 'Coorg Single-Estate Arabica Coffee (250g)', category: 'Cool Drinks & Beverages', description: 'Medium-dark roast 100% Arabica ground coffee pack.', unit: 'pack', mrp: 390, price: 325, costPrice: 245, taxRate: 12, hsnCode: '09012110', stockQty: 54, reorderLevel: 12 },
    { sku: 'FM-1020', barcode: '8901001000202', name: 'Darjeeling First Flush Loose Tea (200g)', category: 'Cool Drinks & Beverages', description: 'Floral spring harvest whole-leaf Darjeeling tea.', unit: 'box', mrp: 450, price: 375, costPrice: 265, taxRate: 5, hsnCode: '09022020', stockQty: 29, reorderLevel: 8 },

    // Packaged Foods & Pantry
    { sku: 'FM-1012', barcode: '8901001000127', name: 'California Roasted Almonds Pack (500g)', category: 'Packaged Foods & Pantry', description: 'Lightly salted crunchy packaged California almonds.', unit: 'pack', mrp: 650, price: 529, costPrice: 410, taxRate: 12, hsnCode: '08021200', stockQty: 38, reorderLevel: 10 },
    { sku: 'FM-1024', barcode: '8901001000240', name: 'Italian Durum Penne Rigate Pasta (500g)', category: 'Packaged Foods & Pantry', description: 'Bronze-die extruded 100% durum wheat semolina pasta pack.', unit: 'pack', mrp: 195, price: 159, costPrice: 112, taxRate: 12, hsnCode: '19021900', stockQty: 66, reorderLevel: 15 },
    { sku: 'FM-1021', barcode: '8901001000219', name: 'Wildflower Raw Forest Honey Jar (500g)', category: 'Packaged Foods & Pantry', description: 'NMR-tested sealed glass jar pure forest honey.', unit: 'bottle', mrp: 395, price: 329, costPrice: 235, taxRate: 5, hsnCode: '04090000', stockQty: 41, reorderLevel: 10 },

    // Mops, Detergents & Household Cleaners
    { sku: 'FM-1032', barcode: '8901001000325', name: 'Microfiber Floor Spin Mop & Bucket Set', category: 'Mops, Detergents & Cleaners', description: '360-degree stainless steel rod spin mop with wringer bucket.', unit: 'set', mrp: 1399, price: 999, costPrice: 710, taxRate: 18, hsnCode: '96039000', stockQty: 22, reorderLevel: 6 },
    { sku: 'FM-1018', barcode: '8901001000189', name: 'Liquid Laundry Detergent Bottle (2 L)', category: 'Mops, Detergents & Cleaners', description: 'Front & top-load deep stain enzyme liquid laundry detergent.', unit: 'bottle', mrp: 499, price: 399, costPrice: 280, taxRate: 18, hsnCode: '34022010', stockQty: 48, reorderLevel: 12 },
    { sku: 'FM-1033', barcode: '8901001000332', name: 'Detergent Washing Powder Bag (4 kg)', category: 'Mops, Detergents & Cleaners', description: 'Oxy-bright rapid foam machine & hand-wash detergent bag.', unit: 'bag', mrp: 580, price: 469, costPrice: 345, taxRate: 18, hsnCode: '34029019', stockQty: 36, reorderLevel: 10 },
    { sku: 'FM-1034', barcode: '8901001000349', name: 'Thick Gel Toilet Cleaner Paste & Bottle (750ml)', category: 'Mops, Detergents & Cleaners', description: '10X limescale & stain remover disinfectant toilet cleaner gel.', unit: 'bottle', mrp: 199, price: 159, costPrice: 108, taxRate: 18, hsnCode: '34022090', stockQty: 7, reorderLevel: 15 },
    { sku: 'FM-1019', barcode: '8901001000196', name: 'Eucalyptus Floor Cleaner Disinfectant (1 L)', category: 'Mops, Detergents & Cleaners', description: 'Kills 99.9% germs with fresh natural pine & eucalyptus.', unit: 'bottle', mrp: 249, price: 195, costPrice: 130, taxRate: 18, hsnCode: '38089400', stockQty: 52, reorderLevel: 15 },
    { sku: 'FM-1023', barcode: '8901001000233', name: 'Bamboo 3-Ply Kitchen Towels (4 Rolls)', category: 'Mops, Detergents & Cleaners', description: 'Ultra-absorbent household kitchen cleaning paper rolls.', unit: 'pack', mrp: 260, price: 215, costPrice: 145, taxRate: 12, hsnCode: '48182000', stockQty: 39, reorderLevel: 12 },

    // Shampoos, Conditioner & Personal Care
    { sku: 'FM-1035', barcode: '8901001000356', name: 'Herbal Anti-Hairfall Shampoo Bottle (650ml)', category: 'Shampoo, Conditioner & Care', description: 'Sulfate-free bhringraj & onion nourishment family shampoo bottle.', unit: 'bottle', mrp: 449, price: 349, costPrice: 235, taxRate: 18, hsnCode: '33051090', stockQty: 6, reorderLevel: 14 },
    { sku: 'FM-1036', barcode: '8901001000363', name: 'Keratin Smooth Hair Conditioner Bottle (400ml)', category: 'Shampoo, Conditioner & Care', description: 'Argan oil frizz-control nourishing cream hair conditioner.', unit: 'bottle', mrp: 399, price: 315, costPrice: 215, taxRate: 18, hsnCode: '33059090', stockQty: 31, reorderLevel: 10 },
    { sku: 'FM-1025', barcode: '8901001000257', name: 'Botanical Deep-Cleanse Facial Wash (150ml)', category: 'Shampoo, Conditioner & Care', description: 'Gentle daily botanical cleanser and pore purifying face wash.', unit: 'pcs', mrp: 299, price: 249, costPrice: 165, taxRate: 18, hsnCode: '33049990', stockQty: 29, reorderLevel: 10 },
  ],
  plywood: [
    { sku: 'PLY-2001', barcode: '8902001000018', name: 'Century BWP Marine Plywood 19mm (8×4 ft)', category: 'Marine & BWP Plywood', description: 'IS:710 boiling waterproof Gurjan core marine ply sheet (32 sq.ft).', unit: 'sheet', mrp: 4250, price: 3680, costPrice: 2950, taxRate: 18, hsnCode: '44123990', stockQty: 140, reorderLevel: 30, dimensions: { lengthFt: 8, widthFt: 4, thicknessMm: 19, sqftPerUnit: 32 }, specs: { Grade: 'IS:710 BWP', Core: 'Full Gurjan' } },
    { sku: 'PLY-2002', barcode: '8902001000025', name: 'Greenply MR Commercial Plywood 12mm (8×4 ft)', category: 'Marine & BWP Plywood', description: 'Calibrated hardwood moisture-resistant interior plywood.', unit: 'sheet', mrp: 2650, price: 2240, costPrice: 1780, taxRate: 18, hsnCode: '44123990', stockQty: 185, reorderLevel: 40, dimensions: { lengthFt: 8, widthFt: 4, thicknessMm: 12, sqftPerUnit: 32 }, specs: { Grade: 'IS:303 MR', Core: 'Eucalyptus Hardwood' } },
    { sku: 'PLY-2003', barcode: '8902001000032', name: 'Action Tesa HDHMR Moisture Board 16mm (8×4 ft)', category: 'MDF & HDHMR Boards', description: 'High-density high-moisture-resistant CNC-ready board.', unit: 'sheet', mrp: 3100, price: 2690, costPrice: 2150, taxRate: 18, hsnCode: '44111400', stockQty: 92, reorderLevel: 25, dimensions: { lengthFt: 8, widthFt: 4, thicknessMm: 16, sqftPerUnit: 32 }, specs: { Density: '850 kg/m3', Finish: 'Smooth Calibrated' } },
    { sku: 'PLY-2004', barcode: '8902001000049', name: 'Merino Matte Oak Laminate 1.0mm (8×4 ft)', category: 'Decorative Laminates', description: 'Anti-fingerprint synchronized woodgrain decorative laminate.', unit: 'sheet', mrp: 1850, price: 1490, costPrice: 1120, taxRate: 18, hsnCode: '48239090', stockQty: 210, reorderLevel: 50, dimensions: { lengthFt: 8, widthFt: 4, thicknessMm: 1, sqftPerUnit: 32 }, specs: { Texture: 'Zero-Glare Matte' } },
    { sku: 'PLY-2005', barcode: '8902001000056', name: 'Burma Teak Natural Crown Veneer 4mm (8×4 ft)', category: 'Natural Veneers', description: 'Hand-matched 0.5mm natural Burma teak face on 3.5mm ply.', unit: 'sheet', mrp: 5400, price: 4650, costPrice: 3700, taxRate: 18, hsnCode: '44081090', stockQty: 44, reorderLevel: 12, dimensions: { lengthFt: 8, widthFt: 4, thicknessMm: 4, sqftPerUnit: 32 } },
    { sku: 'PLY-2006', barcode: '8902001000063', name: 'Hettich Soft-Close Concealed Hinges (Box/20)', category: 'Architectural Hardware', description: 'Clip-on 110° hydraulic soft-close cabinet hinges.', unit: 'box', mrp: 3400, price: 2890, costPrice: 2250, taxRate: 18, hsnCode: '83021090', stockQty: 56, reorderLevel: 15 },
    { sku: 'PLY-2007', barcode: '8902001000070', name: 'Fevicol Marine Waterproof Wood Adhesive (5 kg)', category: 'Adhesives & Edge Bands', description: 'Fast-setting D4 waterproof synthetic resin adhesive.', unit: 'pcs', mrp: 1680, price: 1420, costPrice: 1150, taxRate: 18, hsnCode: '35069190', stockQty: 38, reorderLevel: 12 },
    { sku: 'PLY-2008', barcode: '8902001000087', name: 'PVC Edge Banding Tape 22mm × 2mm (50m Roll)', category: 'Adhesives & Edge Bands', description: 'UV-stabilized warm oak PVC edge band roll.', unit: 'pcs', mrp: 980, price: 790, costPrice: 560, taxRate: 18, hsnCode: '39204900', stockQty: 14, reorderLevel: 20 },
    { sku: 'PLY-2009', barcode: '8902001000094', name: 'Precision Panel Saw Cutting & Edge Banding Fee', category: 'Architectural Hardware', description: 'Per-sheet beam saw sizing + hot-melt edge band service.', unit: 'sheet', mrp: 250, price: 200, costPrice: 60, taxRate: 18, hsnCode: '998719', stockQty: 999, reorderLevel: 10 },
    { sku: 'PLY-2010', barcode: '8902001000100', name: 'Flexible Gurjan Bending Plywood 6mm (8×4 ft)', category: 'Marine & BWP Plywood', description: 'Column-wrap radius flexible ply for curved counters.', unit: 'sheet', mrp: 2150, price: 1850, costPrice: 1450, taxRate: 18, hsnCode: '44123990', stockQty: 8, reorderLevel: 15, dimensions: { lengthFt: 8, widthFt: 4, thicknessMm: 6, sqftPerUnit: 32 } },
  ],
  furniture: [
    { sku: 'FRN-3001', barcode: '8903001000015', name: 'Nordic Solid White Oak 6-Seater Dining Table', category: 'Dining & Kitchen', description: 'Kiln-dried solid European oak with chamfered edges (180×90 cm).', unit: 'pcs', mrp: 64900, price: 54900, costPrice: 39500, taxRate: 18, hsnCode: '94036000', stockQty: 9, reorderLevel: 3, specs: { Finish: 'Matte Natural Oak', Warranty: '5 Years' } },
    { sku: 'FRN-3002', barcode: '8903001000022', name: 'Modular L-Shape Bouclé Sectional Sofa', category: 'Living Room', description: 'Pocket-spring cushions upholstered in stain-resistant oatmeal bouclé.', unit: 'set', mrp: 98000, price: 82500, costPrice: 58000, taxRate: 18, hsnCode: '94016100', stockQty: 5, reorderLevel: 2, specs: { Fabric: 'Performance Bouclé', Seating: '5 Adults' } },
    { sku: 'FRN-3003', barcode: '8903001000039', name: 'AeroMesh Ergonomic Lumbar Task Chair', category: 'Home Office', description: 'Synchronized tilt mechanism with 4D armrests & breathable mesh.', unit: 'pcs', mrp: 24500, price: 19400, costPrice: 13200, taxRate: 18, hsnCode: '94013000', stockQty: 22, reorderLevel: 6 },
    { sku: 'FRN-3004', barcode: '8903001000046', name: 'Kyoto Low-Profile Teak King Bed Frame', category: 'Bedroom & Wardrobes', description: 'Solid Burmese-grade teak joinery frame with floating headboard.', unit: 'pcs', mrp: 72000, price: 61500, costPrice: 44000, taxRate: 18, hsnCode: '94035010', stockQty: 6, reorderLevel: 2 },
    { sku: 'FRN-3005', barcode: '8903001000053', name: 'Brushed Brass Linear Pendant Chandelier', category: 'Lighting & Decor', description: 'Warm 3000K dimmable architectural linear suspension lamp.', unit: 'pcs', mrp: 16800, price: 13900, costPrice: 8900, taxRate: 18, hsnCode: '94051090', stockQty: 14, reorderLevel: 4 },
    { sku: 'FRN-3006', barcode: '8903001000060', name: 'Fluted Walnut Media Sideboard Console (160cm)', category: 'Living Room', description: 'Soft-close tambour sliding doors with brass pull handles.', unit: 'pcs', mrp: 42000, price: 35900, costPrice: 25500, taxRate: 18, hsnCode: '94036000', stockQty: 7, reorderLevel: 3 },
    { sku: 'FRN-3007', barcode: '8903001000077', name: 'Upholstered Bouclé Dining Chairs (Set of 2)', category: 'Dining & Kitchen', description: 'Curved backrest dining chairs with solid ash legs.', unit: 'pair', mrp: 21000, price: 17500, costPrice: 11800, taxRate: 18, hsnCode: '94016100', stockQty: 16, reorderLevel: 4 },
    { sku: 'FRN-3008', barcode: '8903001000084', name: 'White-Glove Home Delivery & Assembly Service', category: 'Lighting & Decor', description: 'Room-of-choice placement, assembly & packaging removal.', unit: 'set', mrp: 2500, price: 1500, costPrice: 700, taxRate: 18, hsnCode: '998719', stockQty: 999, reorderLevel: 5 },
  ],
  electronics: [
    { sku: 'ELC-4001', barcode: '8904001000012', name: 'VisionPro 55" 4K QLED Google Smart TV', category: 'Televisions & Audio', description: '120Hz Dolby Vision HDR QLED panel with 40W Dolby Atmos speakers.', unit: 'unit', mrp: 68990, price: 54990, costPrice: 44500, taxRate: 28, hsnCode: '85287219', stockQty: 12, reorderLevel: 4, trackSerial: true, specs: { Warranty: '24 Months Onsite' } },
    { sku: 'ELC-4002', barcode: '8904001000029', name: 'FrostCore 1.5 Ton 5-Star Inverter Split AC', category: 'Cooling & Appliances', description: 'Dual-rotary copper condenser convertible 5-in-1 split AC.', unit: 'unit', mrp: 52990, price: 42490, costPrice: 34800, taxRate: 28, hsnCode: '84151010', stockQty: 10, reorderLevel: 3, trackSerial: true, specs: { Warranty: '10Yr Compressor' } },
    { sku: 'ELC-4003', barcode: '8904001000036', name: 'Keychron-Style Tactile Wireless Mech Keyboard', category: 'Laptops & Accessories', description: 'Hot-swappable gasket-mount Bluetooth + 2.4GHz mechanical keyboard.', unit: 'pcs', mrp: 8999, price: 7299, costPrice: 5100, taxRate: 18, hsnCode: '84716040', stockQty: 26, reorderLevel: 8, trackSerial: true },
    { sku: 'ELC-4004', barcode: '8904001000043', name: 'Anker-Class 100W 3-Port GaN USB-C Charger', category: 'Power & Cables', description: 'Compact Gallium Nitride PD 3.0 fast laptop & phone adapter.', unit: 'pcs', mrp: 4999, price: 3899, costPrice: 2600, taxRate: 18, hsnCode: '85044090', stockQty: 42, reorderLevel: 12 },
    { sku: 'ELC-4005', barcode: '8904001000050', name: 'SonicPulse ANC Wireless Studio Headphones', category: 'Televisions & Audio', description: '45dB hybrid active noise cancellation with 50-hour battery.', unit: 'pcs', mrp: 15990, price: 12490, costPrice: 8900, taxRate: 18, hsnCode: '85183000', stockQty: 19, reorderLevel: 5, trackSerial: true },
    { sku: 'ELC-4006', barcode: '8904001000067', name: 'Tri-Band Wi-Fi 6E Mesh Router System (2-Pack)', category: 'Smart Home & Networking', description: '5400 Mbps whole-home coverage up to 4,800 sq.ft.', unit: 'kit', mrp: 22990, price: 18490, costPrice: 13800, taxRate: 18, hsnCode: '85176290', stockQty: 11, reorderLevel: 4, trackSerial: true },
    { sku: 'ELC-4007', barcode: '8904001000074', name: 'Braided Thunderbolt 4 USB-C Cable (2 m)', category: 'Power & Cables', description: '40Gbps data + 240W EPR power delivery + 8K display.', unit: 'pcs', mrp: 2499, price: 1899, costPrice: 1100, taxRate: 18, hsnCode: '85444299', stockQty: 54, reorderLevel: 15 },
    { sku: 'ELC-4008', barcode: '8904001000081', name: '2-Year Extended Surge & Care Protection Plan', category: 'Cooling & Appliances', description: 'Zero-deductible repair & replacement protection.', unit: 'pcs', mrp: 3999, price: 2999, costPrice: 900, taxRate: 18, hsnCode: '998716', stockQty: 999, reorderLevel: 5 },
  ],
  pharmacy: [
    { sku: 'PHM-5001', barcode: '8905001000019', name: 'Dolo-650 Paracetamol Tablets (Strip of 15)', category: 'Prescription Care', description: 'Antipyretic & analgesic 650mg tablets (OTC/Rx).', unit: 'strip', mrp: 34, price: 30, costPrice: 21, taxRate: 12, hsnCode: '30049099', stockQty: 240, reorderLevel: 50, trackBatch: true, batchNo: 'DL26-881', expiryDate: '2028-04-30' },
    { sku: 'PHM-5002', barcode: '8905001000026', name: 'Cholecalciferol Vitamin D3 60K IU (Strip of 4)', category: 'Vitamins & Supplements', description: 'Weekly high-potency Vitamin D3 softgel capsules.', unit: 'strip', mrp: 165, price: 139, costPrice: 92, taxRate: 12, hsnCode: '30045090', stockQty: 120, reorderLevel: 30, trackBatch: true, batchNo: 'VD26-412', expiryDate: '2027-11-30' },
    { sku: 'PHM-5003', barcode: '8905001000033', name: 'Omron Automatic Digital BP Monitor', category: 'Medical Devices', description: 'Clinically validated upper-arm cuff with irregular heartbeat alert.', unit: 'pcs', mrp: 2650, price: 2190, costPrice: 1620, taxRate: 12, hsnCode: '90189099', stockQty: 18, reorderLevel: 5, trackBatch: true, batchNo: 'OM-904', expiryDate: '2030-01-01' },
    { sku: 'PHM-5004', barcode: '8905001000040', name: 'Non-Contact Infrared Forehead Thermometer', category: 'Medical Devices', description: '1-second medical grade clinical fever scanner.', unit: 'pcs', mrp: 1490, price: 1190, costPrice: 790, taxRate: 12, hsnCode: '90251990', stockQty: 24, reorderLevel: 6 },
    { sku: 'PHM-5005', barcode: '8905001000057', name: 'ORS Pro Electrolyte Hydration Sachets (Box/10)', category: 'Nutrition & Hydration', description: 'WHO-formula oral rehydration salts orange flavor.', unit: 'box', mrp: 220, price: 188, costPrice: 130, taxRate: 12, hsnCode: '30049099', stockQty: 68, reorderLevel: 20, trackBatch: true, batchNo: 'ORS-72', expiryDate: '2027-08-31' },
    { sku: 'PHM-5006', barcode: '8905001000064', name: 'Whey Isolate Zero-Sugar Protein (1 kg)', category: 'Nutrition & Hydration', description: '27g pure micro-filtered whey isolate per scoop.', unit: 'box', mrp: 3499, price: 2899, costPrice: 2180, taxRate: 18, hsnCode: '21061000', stockQty: 15, reorderLevel: 5, trackBatch: true, batchNo: 'WI-510', expiryDate: '2027-06-30' },
    { sku: 'PHM-5007', barcode: '8905001000071', name: 'Sterile Waterproof Adhesive Bandages (Box/50)', category: 'First Aid & Hygiene', description: 'Breathable hypoallergenic wound dressing strips.', unit: 'box', mrp: 195, price: 165, costPrice: 105, taxRate: 12, hsnCode: '30051090', stockQty: 85, reorderLevel: 20, trackBatch: true, batchNo: 'FA-119', expiryDate: '2029-03-31' },
    { sku: 'PHM-5008', barcode: '8905001000088', name: 'Triple-Strength Omega-3 Fish Oil (60 Softgels)', category: 'Vitamins & Supplements', description: 'Enteric-coated molecularly distilled EPA/DHA capsules.', unit: 'bottle', mrp: 899, price: 729, costPrice: 495, taxRate: 18, hsnCode: '21069099', stockQty: 9, reorderLevel: 12, trackBatch: true, batchNo: 'OM3-204', expiryDate: '2027-09-30' },
  ],
  custom: [
    { sku: 'CUS-6001', barcode: '8906001000016', name: 'Signature Flagship Retail Item', category: 'Featured', description: 'Customizable flagship store product ready for POS and e-commerce.', unit: 'pcs', mrp: 999, price: 799, costPrice: 520, taxRate: 12, hsnCode: '99990000', stockQty: 50, reorderLevel: 10 },
    { sku: 'CUS-6002', barcode: '8906001000023', name: 'Everyday Bestseller Bundle Pack', category: 'Bestsellers', description: 'Multi-unit bundle SKU for fast counter and storefront checkout.', unit: 'set', mrp: 1499, price: 1199, costPrice: 780, taxRate: 18, hsnCode: '99990000', stockQty: 35, reorderLevel: 8 },
  ],
};

export function seedStoreProducts(
  db: DatabaseSync,
  storeId: string,
  vertical: RetailVertical,
  nowIso: string
): string[] {
  const specs = STORE_STARTER_CATALOGS[vertical] ?? STORE_STARTER_CATALOGS.custom;
  const tpl = RETAIL_VERTICAL_TEMPLATES[vertical] ?? RETAIL_VERTICAL_TEMPLATES.custom;
  const uniqueCats = Array.from(new Set([...tpl.defaultCategories, ...specs.map((s) => s.category)]));
  const insertCat = db.prepare(`
    INSERT OR IGNORE INTO categories (id, store_id, name, description, color, sort_order, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  uniqueCats.forEach((catName, idx) => {
    insertCat.run(
      `${storeId}-cat-${idx + 1}`,
      storeId,
      catName,
      `${catName} merchandise`,
      tpl.defaultPrimaryColor,
      idx,
      nowIso
    );
  });

  const insertProduct = db.prepare(`
    INSERT INTO products (
      id, store_id, sku, barcode, name, category, description, image_url, unit,
      mrp, price, cost_price, tax_rate, hsn_code, stock_qty, reorder_level,
      track_serial, track_batch, batch_no, expiry_date, dimensions_json, specs_json, gallery_json, is_active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const ids: string[] = [];
  for (let i = 0; i < specs.length; i++) {
    const p = specs[i];
    const id = `${storeId}-prod-${String(i + 1).padStart(3, '0')}`;
    ids.push(id);
    const gallery = [1, 2, 3, 4].map((idx) => `/products/${p.sku.toLowerCase()}-${idx}.jpg`);
    insertProduct.run(
      id,
      storeId,
      p.sku,
      p.barcode,
      p.name,
      p.category,
      p.description,
      artUrl(vertical, p.sku, p.category, p.name),
      p.unit,
      p.mrp,
      p.price,
      p.costPrice,
      p.taxRate,
      p.hsnCode,
      p.stockQty,
      p.reorderLevel,
      p.trackSerial ? 1 : 0,
      p.trackBatch ? 1 : 0,
      p.batchNo ?? null,
      p.expiryDate ?? null,
      p.dimensions ? JSON.stringify(p.dimensions) : null,
      p.specs ? JSON.stringify(p.specs) : null,
      JSON.stringify(gallery),
      nowIso
    );
  }
  return ids;
}

export function seedInitialData(db: DatabaseSync): void {
  const countRow = db.prepare('SELECT COUNT(*) as count FROM stores').get() as { count: number };
  if (countRow.count > 0) {
    // Upgrade legacy placeholder/icon URLs on seeded SKUs to 4-photo local product galleries
    const rows = db
      .prepare(
        "SELECT id, sku FROM products WHERE (image_url NOT LIKE '/products/%-1.jpg' OR gallery_json IS NULL) AND image_url NOT LIKE '/uploads/%'"
      )
      .all() as Array<{ id: string; sku: string }>;
    if (rows.length > 0) {
      const upd = db.prepare('UPDATE products SET image_url = ?, gallery_json = ? WHERE id = ?');
      const knownSkus = new Set(
        Object.values(STORE_STARTER_CATALOGS).flat().map((p) => p.sku.toUpperCase())
      );
      for (const r of rows) {
        if (knownSkus.has(r.sku.toUpperCase())) {
          const gallery = [1, 2, 3, 4].map((idx) => `/products/${r.sku.toLowerCase()}-${idx}.jpg`);
          upd.run(gallery[0], JSON.stringify(gallery), r.id);
        }
      }
    }
    return;
  }

  const now = new Date().toISOString();

  withTransaction(db, () => {
    const storesSeed: Array<{
      id: string;
      slug: string;
      name: string;
      tagline: string;
      vertical: RetailVertical;
      taxId: string;
      licenseNo: string;
      address: string;
      city: string;
      lat: number;
      lng: number;
      phone: string;
      email: string;
    }> = [
      {
        id: 'freshmart',
        slug: 'freshmart',
        name: 'FreshMart Hypermarket',
        tagline: 'Farm-fresh groceries, staples & daily essentials in 25 mins',
        vertical: 'supermarket',
        taxId: '29AABCF1042R1Z8',
        licenseNo: 'FSSAI-11226334000819',
        address: '42 Indiranagar 100 Feet Road, HAL 2nd Stage',
        city: 'Bengaluru',
        lat: 12.9784,
        lng: 77.6408,
        phone: '+91 80 4120 8800',
        email: 'orders@freshmart.aureliapos.io',
      },
      {
        id: 'timbercraft',
        slug: 'timbercraft',
        name: 'TimberCraft & Ply Depot',
        tagline: 'IS:710 Marine Plywood, HDHMR, Laminates & Architectural Hardware',
        vertical: 'plywood',
        taxId: '29AAACT5581K1Z2',
        licenseNo: 'TIMB-KAR-2026-441',
        address: '118 Mysore Road Timber Yard, Nayandahalli',
        city: 'Bengaluru',
        lat: 12.9448,
        lng: 77.5262,
        phone: '+91 80 2674 9911',
        email: 'desk@timbercraft.aureliapos.io',
      },
      {
        id: 'atelier-oak',
        slug: 'atelier-oak',
        name: 'Atelier Oak & Living',
        tagline: 'Architectural Solid Wood Furniture & White-Glove Home Delivery',
        vertical: 'furniture',
        taxId: '29AAACA8820L1Z5',
        licenseNo: 'SHOWROOM-KOR-09',
        address: '74 Koramangala 4th Block, 80 Feet Road',
        city: 'Bengaluru',
        lat: 12.9352,
        lng: 77.6245,
        phone: '+91 80 4992 1122',
        email: 'concierge@atelieroak.aureliapos.io',
      },
      {
        id: 'voltedge',
        slug: 'voltedge',
        name: 'VoltEdge Tech Mart',
        tagline: '4K QLED TVs, Inverter ACs, Pro Gear & Certified Serial Warranty',
        vertical: 'electronics',
        taxId: '29AAACV7712M1Z9',
        licenseNo: 'E-WASTE-REG-882',
        address: '215 MG Road Brigade Junction',
        city: 'Bengaluru',
        lat: 12.9756,
        lng: 77.6066,
        phone: '+91 80 4001 7766',
        email: 'support@voltedge.aureliapos.io',
      },
      {
        id: 'careplus',
        slug: 'careplus',
        name: 'CarePlus Medico & Mart',
        tagline: 'Batch-Verified Prescriptions, Diagnostics & Daily Wellness',
        vertical: 'pharmacy',
        taxId: '29AAACC3341P1Z4',
        licenseNo: 'KA-BGL-20B-21B-99412',
        address: '19 Jayanagar 3rd Block East',
        city: 'Bengaluru',
        lat: 12.9299,
        lng: 77.5838,
        phone: '+91 80 2244 6655',
        email: 'rx@careplus.aureliapos.io',
      },
    ];

    const insertStore = db.prepare(`
      INSERT INTO stores (
        id, slug, name, tagline, vertical, currency_symbol, tax_label, tax_id,
        license_no, address, city, lat, lng, phone, email, primary_color, accent_color,
        logo_url, receipt_footer, receipt_width, features_json, created_at
      ) VALUES (?, ?, ?, ?, ?, '₹', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, '80mm', ?, ?)
    `);

    const productIdsByStore = new Map<string, string[]>();

    for (const s of storesSeed) {
      const tpl = RETAIL_VERTICAL_TEMPLATES[s.vertical];
      insertStore.run(
        s.id,
        s.slug,
        s.name,
        s.tagline,
        s.vertical,
        tpl.defaultTaxLabel,
        s.taxId,
        s.licenseNo,
        s.address,
        s.city,
        s.lat,
        s.lng,
        s.phone,
        s.email,
        tpl.defaultPrimaryColor,
        tpl.defaultAccentColor,
        tpl.defaultReceiptFooter,
        JSON.stringify(tpl.defaultFeatures),
        now
      );
      productIdsByStore.set(s.id, seedStoreProducts(db, s.id, s.vertical, now));
    }

    // Customers
    const insertCust = db.prepare(`
      INSERT INTO customers (id, store_id, name, phone, email, address, lat, lng, gstin, loyalty_points, credit_balance, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);
    insertCust.run('cust-01', 'freshmart', 'Ananya Sharma', '+91 98450 11223', 'ananya@example.com', '14 HAL 3rd Stage, Domlur, Bengaluru', 12.9612, 77.6387, null, 420, now);
    insertCust.run('cust-02', 'freshmart', 'Rohan Deshmukh', '+91 99001 44556', 'rohan@example.com', '82 Ulsoor Lake Rd, Bengaluru', 12.9818, 77.6204, null, 890, now);
    insertCust.run('cust-03', 'timbercraft', 'Kiran Interiors & Co.', '+91 98802 77889', 'procure@kiraninteriors.in', '55 HSR Layout Sector 2, Bengaluru', 12.9121, 77.6446, '29AABCK9912E1Z1', 1500, now);
    insertCust.run('cust-04', 'atelier-oak', 'Priya Menon', '+91 97410 33221', 'priya.menon@example.com', '31 Sadashivanagar Sankey Rd, Bengaluru', 13.0068, 77.5813, null, 610, now);
    insertCust.run('cust-05', 'voltedge', 'Siddharth Kulkarni', '+91 98455 90901', 'sid.k@example.com', '98 Richmond Town, Bengaluru', 12.9665, 77.6012, null, 340, now);

    // Vendors
    const insertVendor = db.prepare(`
      INSERT INTO vendors (id, store_id, name, contact_person, phone, email, address, gstin, payment_terms_days, rating, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertVendor.run('vnd-fm-1', 'freshmart', 'Deccan Agro Wholesale Pvt Ltd', 'Suresh Gowda', '+91 80 2881 4400', 'supply@deccanagro.in', 'Yeshwanthpur APMC Yard, Bengaluru', '29AAACD4122H1Z6', 15, 4.9, now);
    insertVendor.run('vnd-fm-2', 'freshmart', 'Nandini & Alpine Dairy Co-op', 'Lakshmi Narayanan', '+91 80 2553 2100', 'dispatch@alpinedairy.in', 'Dairy Circle Hosur Rd, Bengaluru', '29AAACN2218J1Z3', 7, 4.8, now);
    insertVendor.run('vnd-ply-1', 'timbercraft', 'Century & National Ply Mills', 'Rajesh Agarwal', '+91 80 2229 8877', 'mills@nationalply.in', 'Peenya Industrial Area Phase 2', '29AAACN7731Q1Z7', 30, 4.9, now);
    insertVendor.run('vnd-frn-1', 'atelier-oak', 'Malabar Timber Artisans Guild', 'Mathew Thomas', '+91 484 233 9012', 'orders@malabarartisans.in', 'Kochi Wood Cluster', '32AAACM9012L1Z4', 45, 4.7, now);
    insertVendor.run('vnd-elc-1', 'voltedge', 'Ingram Tech Distribution', 'Neha Kapoor', '+91 80 4421 0900', 'b2b@ingramtech.in', 'Electronic City Phase 1', '29AAACI6610K1Z8', 21, 4.8, now);
    insertVendor.run('vnd-phm-1', 'careplus', 'MedLife Pharma Distributors', 'Dr. Arvind Bhat', '+91 80 2667 3311', 'supply@medlifedist.in', 'Chamarajpet Pharma Hub', '29AAACM1180D1Z2', 14, 4.9, now);

    // Seed Purchase Orders (1 SENT ready to receive in ERP, 1 RECEIVED)
    const fmProds = productIdsByStore.get('freshmart')!;
    const plyProds = productIdsByStore.get('timbercraft')!;
    const p1 = db.prepare('SELECT * FROM products WHERE id = ?').get(fmProds[28]) as Record<string, unknown>; // low stock toilet cleaner
    const p2 = db.prepare('SELECT * FROM products WHERE id = ?').get(fmProds[31]) as Record<string, unknown>; // low stock shampoo
    const p3 = db.prepare('SELECT * FROM products WHERE id = ?').get(fmProds[0]) as Record<string, unknown>;

    const po1Items = [
      { prod: p1, qty: 40 },
      { prod: p2, qty: 25 },
      { prod: p3, qty: 30 },
    ];
    let po1Sub = 0;
    let po1Tax = 0;
    for (const item of po1Items) {
      const sub = round2(Number(item.prod.cost_price) * item.qty);
      const tx = round2((sub * Number(item.prod.tax_rate)) / 100);
      po1Sub = round2(po1Sub + sub);
      po1Tax = round2(po1Tax + tx);
    }
    const po1Grand = round2(po1Sub + po1Tax);

    db.prepare(`
      INSERT INTO purchase_orders (id, po_number, store_id, vendor_id, vendor_name, status, order_date, expected_date, received_date, subtotal, tax_total, grand_total, notes)
      VALUES (?, ?, ?, ?, ?, 'SENT', ?, ?, NULL, ?, ?, ?, ?)
    `).run(
      'po-001',
      'PO-FM-2026-0041',
      'freshmart',
      'vnd-fm-1',
      'Deccan Agro Wholesale Pvt Ltd',
      now,
      new Date(Date.now() + 2 * 86400_000).toISOString(),
      po1Sub,
      po1Tax,
      po1Grand,
      'Replenishment for low-stock Herbal Shampoo, Toilet Cleaner Gel & Aged Basmati Rice.'
    );

    const insertPoItem = db.prepare(`
      INSERT INTO purchase_order_items (id, po_id, product_id, sku, product_name, unit, ordered_qty, received_qty, unit_cost, tax_rate, line_total)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    po1Items.forEach((item, idx) => {
      const sub = round2(Number(item.prod.cost_price) * item.qty);
      const tx = round2((sub * Number(item.prod.tax_rate)) / 100);
      insertPoItem.run(
        `poi-001-${idx + 1}`,
        'po-001',
        String(item.prod.id),
        String(item.prod.sku),
        String(item.prod.name),
        String(item.prod.unit),
        item.qty,
        0,
        Number(item.prod.cost_price),
        Number(item.prod.tax_rate),
        round2(sub + tx)
      );
    });

    // Plywood PO
    const ply1 = db.prepare('SELECT * FROM products WHERE id = ?').get(plyProds[7]) as Record<string, unknown>;
    const ply2 = db.prepare('SELECT * FROM products WHERE id = ?').get(plyProds[9]) as Record<string, unknown>;
    const plySub = round2(Number(ply1.cost_price) * 50 + Number(ply2.cost_price) * 30);
    const plyTax = round2(plySub * 0.18);
    db.prepare(`
      INSERT INTO purchase_orders (id, po_number, store_id, vendor_id, vendor_name, status, order_date, expected_date, received_date, subtotal, tax_total, grand_total, notes)
      VALUES (?, ?, ?, ?, ?, 'SENT', ?, ?, NULL, ?, ?, ?, ?)
    `).run(
      'po-002',
      'PO-PLY-2026-0018',
      'timbercraft',
      'vnd-ply-1',
      'Century & National Ply Mills',
      now,
      new Date(Date.now() + 3 * 86400_000).toISOString(),
      plySub,
      plyTax,
      round2(plySub + plyTax),
      'Urgent restock for 6mm Bending Ply & PVC Edge Band rolls.'
    );
    insertPoItem.run('poi-002-1', 'po-002', String(ply1.id), String(ply1.sku), String(ply1.name), String(ply1.unit), 50, 0, Number(ply1.cost_price), 18, round2(Number(ply1.cost_price) * 50 * 1.18));
    insertPoItem.run('poi-002-2', 'po-002', String(ply2.id), String(ply2.sku), String(ply2.name), String(ply2.unit), 30, 0, Number(ply2.cost_price), 18, round2(Number(ply2.cost_price) * 30 * 1.18));

    // Drivers
    const insertDriver = db.prepare(`
      INSERT INTO drivers (id, name, phone, vehicle_type, vehicle_no, is_online, current_lat, current_lng, accuracy_meters, speed_kmh, heading_deg, last_seen_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)
    `);
    insertDriver.run('drv-01', 'Arjun Rao', '+91 98451 20011', 'EV Cargo Scooter', 'KA-03-EV-4821', 12.9718, 77.6395, 4.2, 28.4, 195, now);
    insertDriver.run('drv-02', 'Vikram Nair', '+91 98451 20022', 'Mini Pickup Van', 'KA-01-TR-9034', 12.9310, 77.5612, 6.5, 32.0, 125, now);
    insertDriver.run('drv-03', 'Meera Krishnan', '+91 98451 20033', 'Delivery Van', 'KA-05-DX-7712', 12.9688, 77.6033, 5.0, 24.5, 210, now);

    // Seed a LONG 22-item completed Supermarket POS bill so long bill printing is immediately testable!
    const longOrderId = 'ord-fm-long-001';
    const longOrderItems = fmProds.slice(0, 22).map((pid, idx) => {
      const row = db.prepare('SELECT * FROM products WHERE id = ?').get(pid) as Record<string, unknown>;
      const qty = idx % 3 === 0 ? 2 : 1;
      const calc = calculateLineItem({
        mrp: Number(row.mrp),
        unitPrice: Number(row.price),
        qty,
        taxRate: Number(row.tax_rate),
        pricesIncludeTax: false,
      });
      return { row, qty, calc };
    });

    let longSub = 0;
    let longTax = 0;
    let longMrpSav = 0;
    for (const li of longOrderItems) {
      longSub = round2(longSub + li.calc.taxableValue);
      longTax = round2(longTax + li.calc.taxAmt);
      longMrpSav = round2(longMrpSav + li.calc.mrpSavings);
    }
    const longGrand = round2(longSub + longTax);

    db.prepare(`
      INSERT INTO orders (
        id, order_number, store_id, channel, customer_id, customer_name, customer_phone,
        customer_gstin, delivery_address, delivery_lat, delivery_lng, requires_delivery,
        cashier_name, register_id, status, payment_method, payments_breakdown_json,
        subtotal, item_discount_total, cart_discount, tax_total, delivery_fee, grand_total,
        total_mrp_savings, loyalty_points_earned, notes, created_at
      ) VALUES (?, ?, 'freshmart', 'POS', 'cust-01', 'Ananya Sharma', '+91 98450 11223', NULL, NULL, NULL, NULL, 0, 'Kavya M.', 'REG-01', 'COMPLETED', 'UPI', ?, ?, 0, 0, ?, 0, ?, ?, ?, 'Monthly household mega-cart (22 SKUs)', ?)
    `).run(
      longOrderId,
      'INV-FM-2026-000142',
      JSON.stringify({ upi: longGrand, upiRef: 'UPI-6348902114' }),
      longSub,
      longTax,
      longGrand,
      longMrpSav,
      Math.floor(longGrand / 100),
      new Date(Date.now() - 45 * 60_000).toISOString()
    );

    const insertOrderItem = db.prepare(`
      INSERT INTO order_items (
        id, order_id, product_id, sku, barcode, name, hsn_code, unit, qty, mrp, unit_price,
        discount_amt, tax_rate, tax_amt, line_total, serial_no, batch_no, expiry_date, dimension_summary
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, NULL, ?, ?, NULL)
    `);
    longOrderItems.forEach((li, idx) => {
      insertOrderItem.run(
        `oi-long-${idx + 1}`,
        longOrderId,
        String(li.row.id),
        String(li.row.sku),
        String(li.row.barcode),
        String(li.row.name),
        String(li.row.hsn_code),
        String(li.row.unit),
        li.qty,
        Number(li.row.mrp),
        Number(li.row.price),
        Number(li.row.tax_rate),
        li.calc.taxAmt,
        li.calc.lineTotal,
        li.row.batch_no ? String(li.row.batch_no) : null,
        li.row.expiry_date ? String(li.row.expiry_date) : null
      );
    });

    // Seed an active online order with LIVE IN-TRANSIT GPS delivery for FreshMart!
    const liveOrdId = 'ord-fm-live-002';
    const liveItems = [fmProds[0], fmProds[1], fmProds[4], fmProds[10]].map((pid) => {
      const row = db.prepare('SELECT * FROM products WHERE id = ?').get(pid) as Record<string, unknown>;
      const calc = calculateLineItem({
        mrp: Number(row.mrp),
        unitPrice: Number(row.price),
        qty: 2,
        taxRate: Number(row.tax_rate),
      });
      return { row, qty: 2, calc };
    });
    const liveSub = round2(liveItems.reduce((acc, i) => acc + i.calc.taxableValue, 0));
    const liveTax = round2(liveItems.reduce((acc, i) => acc + i.calc.taxAmt, 0));
    const liveSav = round2(liveItems.reduce((acc, i) => acc + i.calc.mrpSavings, 0));
    const liveGrand = round2(liveSub + liveTax + 35);

    db.prepare(`
      INSERT INTO orders (
        id, order_number, store_id, channel, customer_id, customer_name, customer_phone,
        customer_gstin, delivery_address, delivery_lat, delivery_lng, requires_delivery,
        cashier_name, register_id, status, payment_method, payments_breakdown_json,
        subtotal, item_discount_total, cart_discount, tax_total, delivery_fee, grand_total,
        total_mrp_savings, loyalty_points_earned, notes, created_at
      ) VALUES (?, ?, 'freshmart', 'CUSTOMER_APP', 'cust-01', 'Ananya Sharma', '+91 98450 11223', NULL, '14 HAL 3rd Stage, Domlur, Bengaluru', 12.9612, 77.6387, 1, 'App Checkout', 'APP-01', 'IN_TRANSIT', 'UPI', ?, ?, 0, 0, ?, 35, ?, ?, ?, 'Leave at security gate if no answer', ?)
    `).run(
      liveOrdId,
      'ORD-FM-2026-000143',
      JSON.stringify({ upi: liveGrand, upiRef: 'UPI-8891200412' }),
      liveSub,
      liveTax,
      liveGrand,
      liveSav,
      Math.floor(liveGrand / 100),
      new Date(Date.now() - 12 * 60_000).toISOString()
    );
    liveItems.forEach((li, idx) => {
      insertOrderItem.run(
        `oi-live-${idx + 1}`,
        liveOrdId,
        String(li.row.id),
        String(li.row.sku),
        String(li.row.barcode),
        String(li.row.name),
        String(li.row.hsn_code),
        String(li.row.unit),
        li.qty,
        Number(li.row.mrp),
        Number(li.row.price),
        Number(li.row.tax_rate),
        li.calc.taxAmt,
        li.calc.lineTotal,
        li.row.batch_no ? String(li.row.batch_no) : null,
        li.row.expiry_date ? String(li.row.expiry_date) : null
      );
    });

    // Delivery Assignment with real breadcrumb trail
    const routePts = [
      { lat: 12.9784, lng: 77.6408, acc: 4.1, spd: 18 },
      { lat: 12.9759, lng: 77.6404, acc: 3.8, spd: 26 },
      { lat: 12.9736, lng: 77.6399, acc: 4.5, spd: 31 },
      { lat: 12.9718, lng: 77.6395, acc: 4.2, spd: 28.4 },
    ];
    const lastPt = routePts[routePts.length - 1];
    const etaInfo = estimateDeliveryEta(lastPt.lat, lastPt.lng, 12.9612, 77.6387, lastPt.spd);
    const bearing = computeBearingDeg(lastPt.lat, lastPt.lng, 12.9612, 77.6387);

    db.prepare(`
      INSERT INTO deliveries (
        id, order_id, order_number, store_id, store_name, driver_id, driver_name, driver_phone, vehicle_no,
        customer_name, customer_phone, delivery_address, status, origin_lat, origin_lng, dest_lat, dest_lng,
        current_lat, current_lng, accuracy_meters, speed_kmh, heading_deg, distance_remaining_km, eta_minutes,
        otp_code, assigned_at, updated_at
      ) VALUES (?, ?, ?, 'freshmart', 'FreshMart Hypermarket', 'drv-01', 'Arjun Rao', '+91 98451 20011', 'KA-03-EV-4821',
        'Ananya Sharma', '+91 98450 11223', '14 HAL 3rd Stage, Domlur, Bengaluru', 'IN_TRANSIT',
        12.9784, 77.6408, 12.9612, 77.6387, ?, ?, ?, ?, ?, ?, ?, '4829', ?, ?)
    `).run(
      'del-001',
      liveOrdId,
      'ORD-FM-2026-000143',
      lastPt.lat,
      lastPt.lng,
      lastPt.acc,
      lastPt.spd,
      bearing,
      etaInfo.distanceKm,
      etaInfo.etaMinutes,
      new Date(Date.now() - 10 * 60_000).toISOString(),
      now
    );

    const insertGps = db.prepare(`
      INSERT INTO delivery_gps_points (id, delivery_id, lat, lng, accuracy_meters, speed_kmh, heading_deg, recorded_at)
      VALUES (?, 'del-001', ?, ?, ?, ?, ?, ?)
    `);
    routePts.forEach((pt, idx) => {
      insertGps.run(
        `gps-init-${idx + 1}`,
        pt.lat,
        pt.lng,
        pt.acc,
        pt.spd,
        bearing,
        new Date(Date.now() - (routePts.length - idx) * 60_000).toISOString()
      );
    });

    // Seed second delivery for TimberCraft (Plywood order) assigned to Vikram Nair
    const plyOrdId = 'ord-ply-live-003';
    const plyProd0 = db.prepare('SELECT * FROM products WHERE id = ?').get(plyProds[0]) as Record<string, unknown>;
    const plyCalc = calculateLineItem({
      mrp: Number(plyProd0.mrp),
      unitPrice: Number(plyProd0.price),
      qty: 10,
      taxRate: Number(plyProd0.tax_rate),
    });
    db.prepare(`
      INSERT INTO orders (
        id, order_number, store_id, channel, customer_id, customer_name, customer_phone,
        customer_gstin, delivery_address, delivery_lat, delivery_lng, requires_delivery,
        cashier_name, register_id, status, payment_method, payments_breakdown_json,
        subtotal, item_discount_total, cart_discount, tax_total, delivery_fee, grand_total,
        total_mrp_savings, loyalty_points_earned, notes, created_at
      ) VALUES (?, ?, 'timbercraft', 'WEB', 'cust-03', 'Kiran Interiors & Co.', '+91 98802 77889', '29AABCK9912E1Z1', '55 HSR Layout Sector 2, Bengaluru', 12.9121, 77.6446, 1, 'Web B2B Portal', 'WEB-01', 'DISPATCHED', 'CARD', ?, ?, 0, 0, ?, 450, ?, ?, ?, 'Site supervisor Rajesh at Block B gate', ?)
    `).run(
      plyOrdId,
      'INV-PLY-2026-000089',
      JSON.stringify({ card: round2(plyCalc.lineTotal + 450), cardLast4: '9041' }),
      plyCalc.taxableValue,
      plyCalc.taxAmt,
      round2(plyCalc.lineTotal + 450),
      plyCalc.mrpSavings,
      Math.floor(plyCalc.lineTotal / 100),
      new Date(Date.now() - 25 * 60_000).toISOString()
    );
    db.prepare(`
      INSERT INTO order_items (
        id, order_id, product_id, sku, barcode, name, hsn_code, unit, qty, mrp, unit_price,
        discount_amt, tax_rate, tax_amt, line_total, serial_no, batch_no, expiry_date, dimension_summary
      ) VALUES ('oi-ply-1', ?, ?, ?, ?, ?, ?, ?, 10, ?, ?, 0, ?, ?, ?, NULL, NULL, NULL, '10× (8×4ft · 19mm · 320 sq.ft)')
    `).run(
      plyOrdId,
      String(plyProd0.id),
      String(plyProd0.sku),
      String(plyProd0.barcode),
      String(plyProd0.name),
      String(plyProd0.hsn_code),
      String(plyProd0.unit),
      Number(plyProd0.mrp),
      Number(plyProd0.price),
      Number(plyProd0.tax_rate),
      plyCalc.taxAmt,
      plyCalc.lineTotal
    );

    const plyEta = estimateDeliveryEta(12.9310, 77.5612, 12.9121, 77.6446, 32);
    const plyBrg = computeBearingDeg(12.9310, 77.5612, 12.9121, 77.6446);
    db.prepare(`
      INSERT INTO deliveries (
        id, order_id, order_number, store_id, store_name, driver_id, driver_name, driver_phone, vehicle_no,
        customer_name, customer_phone, delivery_address, status, origin_lat, origin_lng, dest_lat, dest_lng,
        current_lat, current_lng, accuracy_meters, speed_kmh, heading_deg, distance_remaining_km, eta_minutes,
        otp_code, assigned_at, updated_at
      ) VALUES ('del-002', ?, 'INV-PLY-2026-000089', 'timbercraft', 'TimberCraft & Ply Depot', 'drv-02', 'Vikram Nair', '+91 98451 20022', 'KA-01-TR-9034',
        'Kiran Interiors & Co.', '+91 98802 77889', '55 HSR Layout Sector 2, Bengaluru', 'IN_TRANSIT',
        12.9448, 77.5262, 12.9121, 77.6446, 12.9310, 77.5612, 6.5, 32.0, ?, ?, ?, '7154', ?, ?)
    `).run(plyOrdId, plyBrg, plyEta.distanceKm, plyEta.etaMinutes, new Date(Date.now() - 18 * 60_000).toISOString(), now);

    // Seed initial inventory movements and open POS shift
    db.prepare(`
      INSERT INTO inventory_movements (id, store_id, product_id, product_name, sku, type, delta_qty, balance_after, reference_id, note, created_at)
      VALUES ('inv-001', 'freshmart', ?, ?, ?, 'POS_SALE', -2, ?, 'INV-FM-2026-000142', 'POS Supermarket Checkout', ?)
    `).run(String(p3.id), String(p3.name), String(p3.sku), Number(p3.stock_qty), now);

    db.prepare(`
      INSERT INTO pos_shifts (id, store_id, register_id, cashier_name, opened_at, opening_cash, expected_cash, total_sales, order_count, status)
      VALUES ('shift-fm-01', 'freshmart', 'REG-01', 'Kavya M.', ?, 5000, 5000, ?, 1, 'OPEN')
    `).run(new Date(Date.now() - 4 * 3600_000).toISOString(), longGrand);

    // Seed 3rd Delivery (ASSIGNED COD order awaiting Rider Acceptance + Store Pickup OTP + Customer OTP & Payment)
    const codOrdId = 'ord-fm-cod-004';
    const codProdA = db.prepare('SELECT * FROM products WHERE id = ?').get(fmProds[2]) as Record<string, unknown>;
    const codProdB = db.prepare('SELECT * FROM products WHERE id = ?').get(fmProds[5]) as Record<string, unknown>;
    const calcA = calculateLineItem({ mrp: Number(codProdA.mrp), unitPrice: Number(codProdA.price), qty: 1, taxRate: Number(codProdA.tax_rate) });
    const calcB = calculateLineItem({ mrp: Number(codProdB.mrp), unitPrice: Number(codProdB.price), qty: 1, taxRate: Number(codProdB.tax_rate) });
    const codSub = round2(calcA.taxableValue + calcB.taxableValue);
    const codTax = round2(calcA.taxAmt + calcB.taxAmt);
    const codGrand = round2(codSub + codTax + 35);
    db.prepare(`
      INSERT INTO orders (
        id, order_number, store_id, channel, customer_id, customer_name, customer_phone,
        customer_gstin, delivery_address, delivery_lat, delivery_lng, requires_delivery,
        cashier_name, register_id, status, payment_method, payment_status, payments_breakdown_json,
        subtotal, item_discount_total, cart_discount, tax_total, delivery_fee, grand_total,
        total_mrp_savings, loyalty_points_earned, notes, created_at
      ) VALUES (?, 'ORD-FM-2026-000144', 'freshmart', 'WEB', 'cust-02', 'Rohan Deshmukh', '+91 99001 44556', NULL, '82 Ulsoor Lake Rd, Bengaluru', 12.9818, 77.6204, 1, 'Web Storefront', 'WEB-01', 'CONFIRMED', 'COD', 'COD_PENDING', NULL, ?, 0, 0, ?, 35, ?, ?, ?, 'Collect cash or UPI on delivery', ?)
    `).run(codOrdId, codSub, codTax, codGrand, round2(calcA.mrpSavings + calcB.mrpSavings), Math.floor(codGrand / 100), now);

    insertOrderItem.run('oi-cod-1', codOrdId, String(codProdA.id), String(codProdA.sku), String(codProdA.barcode), String(codProdA.name), String(codProdA.hsn_code), String(codProdA.unit), 1, Number(codProdA.mrp), Number(codProdA.price), Number(codProdA.tax_rate), calcA.taxAmt, calcA.lineTotal, null, null);
    insertOrderItem.run('oi-cod-2', codOrdId, String(codProdB.id), String(codProdB.sku), String(codProdB.barcode), String(codProdB.name), String(codProdB.hsn_code), String(codProdB.unit), 1, Number(codProdB.mrp), Number(codProdB.price), Number(codProdB.tax_rate), calcB.taxAmt, calcB.lineTotal, null, null);

    const codEta = estimateDeliveryEta(12.9784, 77.6408, 12.9818, 77.6204, 26);
    const codBrg = computeBearingDeg(12.9784, 77.6408, 12.9818, 77.6204);
    db.prepare(`
      INSERT INTO deliveries (
        id, order_id, order_number, store_id, store_name, driver_id, driver_name, driver_phone, vehicle_no,
        customer_name, customer_phone, delivery_address, status, origin_lat, origin_lng, dest_lat, dest_lng,
        current_lat, current_lng, accuracy_meters, speed_kmh, heading_deg, distance_remaining_km, eta_minutes,
        pickup_otp, otp_code, rider_payout, payment_status, amount_to_collect, assigned_at, updated_at
      ) VALUES ('del-003', ?, 'ORD-FM-2026-000144', 'freshmart', 'FreshMart Hypermarket', 'drv-01', 'Arjun Rao', '+91 98451 20011', 'KA-03-EV-4821',
        'Rohan Deshmukh', '+91 99001 44556', '82 Ulsoor Lake Rd, Bengaluru', 'ASSIGNED',
        12.9784, 77.6408, 12.9818, 77.6204, 12.9784, 77.6408, 4.5, 0, ?, ?, ?, '3194', '8420', 65, 'COD_PENDING', ?, ?, ?)
    `).run(codOrdId, codBrg, codEta.distanceKm, codEta.etaMinutes, codGrand, now, now);

    // Seed Authenticated Users (Customers, POS Cashiers, Store Managers, Delivery Riders)
    const insertUser = db.prepare(`
      INSERT INTO users (id, role, name, email, phone, password_hash, store_id, driver_id, staff_code, loyalty_points, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertUser.run('usr-cust-1', 'CUSTOMER', 'Ananya Sharma', 'ananya@aureliapos.io', '+91 98450 11223', hashPassword('customer123'), 'freshmart', null, null, 420, now);
    insertUser.run('usr-cust-2', 'CUSTOMER', 'Rohan Deshmukh', 'rohan@aureliapos.io', '+91 99001 44556', hashPassword('customer123'), 'freshmart', null, null, 890, now);
    insertUser.run('usr-pos-1', 'POS_CASHIER', 'Kavya M.', 'kavya@freshmart.io', '+91 80 4120 8801', hashPassword('1234'), 'freshmart', null, 'POS-01', 0, now);
    insertUser.run('usr-mgr-1', 'STORE_MANAGER', 'Rohan Verma', 'manager@aureliapos.io', '+91 80 4120 8809', hashPassword('9999'), 'freshmart', null, 'MGR-01', 0, now);
    insertUser.run('usr-drv-1', 'DRIVER', 'Arjun Rao', 'arjun@dispatch.io', '+91 98451 20011', hashPassword('1111'), null, 'drv-01', 'RDR-01', 0, now);
    insertUser.run('usr-drv-2', 'DRIVER', 'Vikram Nair', 'vikram@dispatch.io', '+91 98451 20022', hashPassword('2222'), null, 'drv-02', 'RDR-02', 0, now);
    insertUser.run('usr-drv-3', 'DRIVER', 'Meera Krishnan', 'meera@dispatch.io', '+91 98451 20033', hashPassword('3333'), null, 'drv-03', 'RDR-03', 0, now);
  });
}
