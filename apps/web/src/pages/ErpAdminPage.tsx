import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CreditCard,
  IndianRupee,
  BarChart3,
  Barcode,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  FileSpreadsheet,
  FolderPlus,
  ImagePlus,
  LogOut,
  MapPin,
  Package,
  Plus,
  Printer,
  RefreshCw,
  ScanLine,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import type {
  DeliveryAssignment,
  Driver,
  InventoryMovement,
  Product,
  PurchaseOrder,
  RetailVertical,
  Vendor,
} from '@aurelia/shared';
import { RETAIL_VERTICAL_TEMPLATES, generateEan13Barcode } from '@aurelia/shared';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { api } from '../lib/api';
import { useRealtimeChannel } from '../hooks/useRealtime';
import { PosLoginGate } from '../components/auth/AuthPanels';
import { BarcodeLabelPrintModal } from '../components/barcodes/BarcodeLabelPrintModal';
import { BarcodeScannerModal } from '../components/barcodes/BarcodeScannerModal';
import { ErpInventoryReportsPanel } from '../components/erp/ErpInventoryReportsPanel';
import { LiveGpsMap } from '../components/maps/LiveGpsMap';
import { BarcodeSvg } from '../components/print/BarcodeSvg';
import { PrintBillModal } from '../components/print/PrintModal';
import { formatMoney } from '../components/print/ThermalReceipt';

import './erp.css';

type ErpTab = 'overview' | 'catalog' | 'inventory' | 'procurement' | 'dispatch' | 'store-builder';

export const ErpAdminPage: React.FC = () => {
  const { posSession } = useAuth();
  if (!posSession) return <PosLoginGate title="ERP & Backend Console Login" />;
  return <BackOffice key={posSession.user.id} />;
};

const BackOffice: React.FC = () => {
  const {
    stores,
    activeStore,
    products,
    categories: storeCategories,
    setActiveStoreId,
    refreshStores,
    refreshProducts,
    refreshCategories,
  } = useStore();
  const { posSession, logoutRole } = useAuth();
  const [tab, setTab] = useState<ErpTab>('overview');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Category & Barcode Tools
  const [catFilter, setCatFilter] = useState('All');
  const [newCatName, setNewCatName] = useState('');
  const [inlineNewCat, setInlineNewCat] = useState('');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [prodBarcode, setProdBarcode] = useState('');
  const [catalogScannerOpen, setCatalogScannerOpen] = useState(false);
  const [printLabelProduct, setPrintLabelProduct] = useState<Product | null | undefined>(undefined);

  // ERP Data
  const [analytics, setAnalytics] = useState<Awaited<ReturnType<typeof api.getAnalytics>> | null>(
    null
  );
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryAssignment[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selectedDelivery, setSelectedDelivery] = useState<DeliveryAssignment | null>(null);
  const [printPo, setPrintPo] = useState<PurchaseOrder | null>(null);

  // Product Upload Form State
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [prodSku, setProdSku] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('');
  const [prodUnit, setProdUnit] = useState('pcs');
  const [prodMrp, setProdMrp] = useState('199');
  const [prodPrice, setProdPrice] = useState('159');
  const [prodCost, setProdCost] = useState('110');
  const [prodTax, setProdTax] = useState('12');
  const [prodHsn, setProdHsn] = useState('21069099');
  const [prodStock, setProdStock] = useState('40');
  const [prodReorder, setProdReorder] = useState('10');
  const [prodDesc, setProdDesc] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodGallery, setProdGallery] = useState<string[]>(['', '', '', '']);
  const [prodModel3dUrl, setProdModel3dUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);

  // CSV Bulk Upload
  const [csvText, setCsvText] = useState('');
  const [csvModalOpen, setCsvModalOpen] = useState(false);

  // PO Creation
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poVendorId, setPoVendorId] = useState('');
  const [poNotes, setPoNotes] = useState('');
  const [poItems, setPoItems] = useState<
    Array<{ productId: string; orderedQty: number; unitCost: number }>
  >([]);

  // Vendor Creation
  const [vndName, setVndName] = useState('');
  const [vndContact, setVndContact] = useState('');
  const [vndPhone, setVndPhone] = useState('');
  const [vndGstin, setVndGstin] = useState('');

  // Store Builder (Provision New Store)
  const [newStoreName, setNewStoreName] = useState('');
  const [newStoreVertical, setNewStoreVertical] = useState<RetailVertical>('supermarket');
  const [newStoreAddress, setNewStoreAddress] = useState('100 MG Road Commercial Hub');
  const [newStoreCity, setNewStoreCity] = useState('Bengaluru');
  const [newStorePhone, setNewStorePhone] = useState('+91 80 4500 9900');
  const [newStoreTaxId, setNewStoreTaxId] = useState('29AAACN8812R1Z3');
  const [newStoreWidth, setNewStoreWidth] = useState<'80mm' | '58mm'>('80mm');

  const requestId = React.useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  async function loadErpData(storeId: string) {
    const id = ++requestId.current;
    setRefreshing(true);
    try {
      const [an, vn, po, mv, dl, dr] = await Promise.all([
        api.getAnalytics(storeId),
        api.getVendors(storeId),
        api.getPurchaseOrders(storeId),
        api.getInventoryMovements(storeId),
        api.getDeliveries({ storeId }),
        api.getDrivers(),
      ]);
      if (id !== requestId.current) return;
      setAnalytics(an);
      setVendors(vn.vendors);
      setPurchaseOrders(po.purchaseOrders);
      setMovements(mv.movements);
      setDeliveries(dl.deliveries);
      setDrivers(dr.drivers);
      setPoVendorId(prev => vn.vendors.some(v => v.id === prev) ? prev : vn.vendors[0]?.id ?? '');
      if (dl.deliveries[0]) {
        setSelectedDelivery((prev) =>
          prev ? dl.deliveries.find((d) => d.id === prev.id) ?? dl.deliveries[0] : dl.deliveries[0]
        );
      } else {
        setSelectedDelivery(null);
      }
    } catch (err) {
      if (id === requestId.current) setErrorMsg(err instanceof Error ? err.message : 'Failed to load ERP data');
    } finally {
      if (id === requestId.current) setRefreshing(false);
    }
  }

  useEffect(() => {
    if (activeStore) {
      setCatFilter('All');
      setRenamingCatId(null);
      setAnalytics(null);
      setDeliveries([]);
      setSelectedDelivery(null);
      setPurchaseOrders([]);
      setVendors([]);
      setMovements([]);
      setErrorMsg(null);
      loadErpData(activeStore.id);
      const tpl = RETAIL_VERTICAL_TEMPLATES[activeStore.vertical];
      setProdCategory(tpl.defaultCategories[0] ?? 'General');
      setProdUnit(tpl.defaultUnits[0] ?? 'pcs');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStore?.id]);

  useRealtimeChannel(
    activeStore ? [`store:${activeStore.id}`] : [],
    (msg) => {
      if (!activeStore) return;
      if (msg.type === 'delivery:gps' || msg.type === 'delivery:updated') {
        const updated = msg.payload as DeliveryAssignment;
        setDeliveries((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
        setSelectedDelivery((prev) => (prev && prev.id === updated.id ? updated : prev));
      } else if (msg.type === 'order:created' || msg.type === 'po:received') {
        loadErpData(activeStore.id);
        refreshProducts();
      }
    }
  );

  const [renamingCatId, setRenamingCatId] = useState<string | null>(null);
  const [renamingCatName, setRenamingCatName] = useState('');

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stockQty <= p.reorderLevel),
    [products]
  );

  const categoryOptions = useMemo(() => {
    const names = new Set<string>(storeCategories.map((c) => c.name));
    for (const p of products) names.add(p.category);
    if (prodCategory) names.add(prodCategory);
    return Array.from(names);
  }, [storeCategories, products, prodCategory]);

  const filteredCatalogProducts = useMemo(
    () => (catFilter === 'All' ? products : products.filter((p) => p.category === catFilter)),
    [products, catFilter]
  );

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStore || !newCatName.trim()) return;
    setErrorMsg(null);
    try {
      const { category } = await api.createCategory({
        storeId: activeStore.id,
        name: newCatName.trim(),
      });
      setNewCatName('');
      await refreshCategories();
      setNotice(`Category "${category.name}" created and synced to Storefront & POS.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create category');
    }
  }

  async function handleSaveCategoryRename(id: string) {
    if (!renamingCatName.trim()) return;
    setErrorMsg(null);
    try {
      const { name } = await api.updateCategory(id, { name: renamingCatName.trim() });
      setRenamingCatId(null);
      setRenamingCatName('');
      setCatFilter('All');
      await Promise.all([refreshCategories(), refreshProducts()]);
      setNotice(`Renamed category to "${name}" across products.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to rename category');
    }
  }

  async function handleGalleryUpload(slotIdx: number, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const res = await api.uploadImage(file);
      setProdGallery((prev) => {
        const next = [...prev];
        next[slotIdx] = res.url;
        return next;
      });
      if (slotIdx === 0) setProdImageUrl(res.url);
      setNotice(`Uploaded photo ${slotIdx + 1}: ${res.filename}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingImg(false);
    }
  }

  async function handleModel3dUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const res = await api.uploadImage(file);
      setProdModel3dUrl(res.url);
      setNotice(`Uploaded optional 3D visualized asset: ${res.filename}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '3D asset upload failed');
    } finally {
      setUploadingImg(false);
    }
  }

  function openProductModal(editTarget?: Product | null, prefillBarcode?: string) {
    if (editTarget) {
      setEditingProduct(editTarget);
      setProdSku(editTarget.sku);
      setProdBarcode(editTarget.barcode);
      setProdName(editTarget.name);
      setProdCategory(editTarget.category);
      setProdUnit(editTarget.unit);
      setProdMrp(String(editTarget.mrp));
      setProdPrice(String(editTarget.price));
      setProdCost(String(editTarget.costPrice));
      setProdTax(String(editTarget.taxRate));
      setProdHsn(editTarget.hsnCode);
      setProdStock(String(editTarget.stockQty));
      setProdReorder(String(editTarget.reorderLevel));
      setProdDesc(editTarget.description);
      setProdImageUrl(editTarget.imageUrl);
      const imgs = editTarget.galleryImages ?? [editTarget.imageUrl];
      setProdGallery([imgs[0] ?? '', imgs[1] ?? '', imgs[2] ?? '', imgs[3] ?? '']);
      setProdModel3dUrl(editTarget.model3dUrl ?? '');
    } else {
      setEditingProduct(null);
      setProdSku('');
      setProdBarcode(prefillBarcode ?? generateEan13Barcode());
      setProdName('');
      setProdCategory(storeCategories[0]?.name ?? 'General');
      setProdUnit('pcs');
      setProdMrp('199');
      setProdPrice('159');
      setProdCost('110');
      setProdTax('12');
      setProdHsn('21069099');
      setProdStock('40');
      setProdReorder('10');
      setProdDesc('');
      setProdImageUrl('');
      setProdGallery(['', '', '', '']);
      setProdModel3dUrl('');
    }
    setProdModalOpen(true);
  }

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStore) return;
    setErrorMsg(null);
    const cleanedGallery = prodGallery.map((u) => u.trim()).filter(Boolean);
    const primaryUrl = cleanedGallery[0] || prodImageUrl || undefined;
    try {
      if (editingProduct) {
        const { product } = await api.updateProduct(editingProduct.id, {
          sku: prodSku,
          barcode: prodBarcode || undefined,
          name: prodName,
          category: prodCategory || 'General',
          unit: prodUnit,
          mrp: Number(prodMrp),
          price: Number(prodPrice),
          costPrice: Number(prodCost),
          taxRate: Number(prodTax),
          hsnCode: prodHsn,
          stockQty: Number(prodStock),
          reorderLevel: Number(prodReorder),
          description: prodDesc,
          imageUrl: primaryUrl,
          galleryImages: cleanedGallery.length > 0 ? cleanedGallery : undefined,
          model3dUrl: prodModel3dUrl.trim() || null,
        });
        setNotice(`Updated product "${product.name}"!`);
      } else {
        const { product } = await api.createProduct({
          storeId: activeStore.id,
          sku: prodSku || `SKU-${Date.now().toString().slice(-5)}`,
          barcode: prodBarcode || generateEan13Barcode(),
          name: prodName,
          category: prodCategory || 'General',
          unit: prodUnit,
          mrp: Number(prodMrp),
          price: Number(prodPrice),
          costPrice: Number(prodCost),
          taxRate: Number(prodTax),
          hsnCode: prodHsn,
          stockQty: Number(prodStock),
          reorderLevel: Number(prodReorder),
          description: prodDesc,
          imageUrl: primaryUrl,
          galleryImages: cleanedGallery.length > 0 ? cleanedGallery : undefined,
          model3dUrl: prodModel3dUrl.trim() || null,
        });
        setNotice(`Product "${product.name}" published to Storefront, POS & Barcode Catalog!`);
      }
      setProdModalOpen(false);
      setEditingProduct(null);
      setProdName('');
      setProdSku('');
      setProdBarcode('');
      setProdImageUrl('');
      await Promise.all([refreshProducts(), refreshCategories(), loadErpData(activeStore.id)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Product save failed');
    }
  }

  async function handleCsvImport(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStore || !csvText.trim()) return;
    try {
      const res = await api.bulkImportCsv(activeStore.id, csvText);
      setCsvModalOpen(false);
      setCsvText('');
      setNotice(`Imported ${res.importedCount} products from CSV into ${activeStore.name}!`);
      await Promise.all([refreshProducts(), loadErpData(activeStore.id)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'CSV import failed');
    }
  }

  async function handleReceivePo(poId: string) {
    if (!activeStore) return;
    try {
      const { purchaseOrder } = await api.receivePurchaseOrder(poId);
      setNotice(`GRN Complete: ${purchaseOrder.poNumber} stock added to inventory!`);
      await Promise.all([refreshProducts(), loadErpData(activeStore.id)]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Receive PO failed');
    }
  }

  async function handleQuickRestockPo(prod: Product) {
    if (!activeStore) return;
    const vendor = vendors[0];
    if (!vendor) {
      setErrorMsg('Create a vendor first before creating a Purchase Order.');
      return;
    }
    try {
      const qty = Math.max(20, prod.reorderLevel * 3);
      const { purchaseOrder } = await api.createPurchaseOrder({
        storeId: activeStore.id,
        vendorId: vendor.id,
        notes: `Auto-generated low-stock replenishment for ${prod.name}`,
        items: [{ productId: prod.id, orderedQty: qty, unitCost: prod.costPrice }],
      });
      setNotice(`Created ${purchaseOrder.poNumber} for ${qty} ${prod.unit} of ${prod.name}`);
      setTab('procurement');
      await loadErpData(activeStore.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PO creation failed');
    }
  }

  async function handleCreatePoSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStore || !poVendorId || poItems.length === 0) return;
    try {
      const { purchaseOrder } = await api.createPurchaseOrder({
        storeId: activeStore.id,
        vendorId: poVendorId,
        notes: poNotes,
        items: poItems,
      });
      setPoModalOpen(false);
      setPoItems([]);
      setPoNotes('');
      setNotice(`Created Purchase Order ${purchaseOrder.poNumber}`);
      await loadErpData(activeStore.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PO failed');
    }
  }

  async function handleCreateStore(e: React.FormEvent) {
    e.preventDefault();
    try {
      const { store } = await api.createStore({
        name: newStoreName,
        vertical: newStoreVertical,
        address: newStoreAddress,
        city: newStoreCity,
        phone: newStorePhone,
        taxId: newStoreTaxId,
        receiptWidth: newStoreWidth,
        seedStarterCatalog: true,
      });
      await refreshStores(store.id);
      setNewStoreName('');
      setNotice(
        `Provisioned "${store.name}" (${store.vertical})! Storefront, POS, ERP, Customer App & Delivery App are live.`
      );
      setTab('overview');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Store creation failed');
    }
  }

  if (!posSession) return <PosLoginGate title="ERP & Backend Console Login" />;
  if (!activeStore) return null;
  const cur = activeStore.currencySymbol || '₹';

  return (
    <div className="erp min-h-screen">
      {/* Top Industrial ERP Header */}
      <div className="erp-mast text-white px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-widest text-emerald-400">
              Store management
            </div>
            <h1 className="font-heading text-xl font-bold text-white">
              {activeStore.name}
            </h1>
          </div>

          <div className="erp-actions flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <select
              value={activeStore.id}
              onChange={(e) => setActiveStoreId(e.target.value)}
              aria-label="ERP Active Store"
              className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs font-semibold max-w-full min-w-0 w-full sm:w-auto"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.vertical})
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                setErrorMsg(null);
                loadErpData(activeStore.id);
                refreshProducts();
                refreshCategories();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-2 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
              {refreshing ? 'Syncing…' : 'Refresh'}
            </button>

            <div className="inline-flex items-center gap-2 rounded-lg bg-slate-800 border border-slate-700 px-2.5 py-1.5 text-xs">
              <User className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-semibold text-white">{posSession.user.name}</span>
              <button
                type="button"
                onClick={() => logoutRole('pos')}
                className="inline-flex items-center gap-1 text-red-300 hover:text-red-200 font-bold ml-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="erp-nav max-w-7xl mx-auto" role="group" aria-label="Administration">
          {(
            [
              { id: 'overview', label: 'Overview', icon: BarChart3 },
              { id: 'catalog', label: 'Products', icon: Upload },
              { id: 'inventory', label: 'Inventory', icon: Package },
              { id: 'procurement', label: 'Purchasing', icon: ClipboardList },
              { id: 'dispatch', label: 'Dispatch', icon: Truck },
              { id: 'store-builder', label: 'Stores', icon: Building2 },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                tab === t.id
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <t.icon className="w-4 h-4" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="erp-body max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {notice && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-300 px-4 py-3 text-xs font-medium text-emerald-950">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              {notice}
            </span>
            <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {errorMsg && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-red-50 border border-red-300 px-4 py-3 text-xs font-medium text-red-900">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW & ANALYTICS */}
        {tab === 'overview' && analytics && (
          <div className="space-y-6">
            <div className="erp-heading">
              <h2>Store overview</h2>
              <button type="button" onClick={() => openProductModal(null)}>
                <Plus size={17} /> Add product
              </button>
            </div>
            <div className="erp-metrics">
              {([
                { label: 'Total revenue', value: formatMoney(analytics.kpis.totalRevenue, cur),
                  sub: `${analytics.kpis.orderCount} orders · Avg. ${formatMoney(analytics.kpis.avgOrderValue, cur)}`, icon: IndianRupee },
                { label: 'Inventory cost', value: formatMoney(analytics.kpis.inventoryValue, cur),
                  sub: `${analytics.kpis.productCount} active SKUs`, icon: Package, to: 'inventory' },
                { label: 'Low stock', value: analytics.kpis.lowStockCount, sub: 'At or below reorder level', icon: AlertTriangle, to: 'inventory' },
                { label: 'Open purchases', value: formatMoney(analytics.kpis.openPoValue, cur),
                  sub: `${analytics.kpis.openPoCount} open POs`, icon: ClipboardList, to: 'procurement' },
                { label: 'Active deliveries', value: analytics.kpis.activeDeliveryCount, sub: 'View dispatch', icon: Truck, to: 'dispatch' },
              ] satisfies Array<{label:string; value:number|string; sub:string; icon:typeof Package; to?:ErpTab}>).map(kpi => (
                <button type="button" className="erp-metric" key={kpi.label} disabled={!kpi.to}
                  onClick={() => kpi.to && setTab(kpi.to)}>
                  <span><kpi.icon size={16} />{kpi.label}{kpi.to && <ArrowUpRight size={15} />}</span>
                  <strong>{kpi.value}</strong>
                  <small>{kpi.sub}</small>
                </button>
              ))}
            </div>
            <div className="grid lg:grid-cols-2 gap-5">
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                <h2 className="flex items-center gap-2"><BarChart3 size={18} /> Sales by channel</h2>
                {!analytics.byChannel.length && <p className="text-sm text-slate-600">No sales recorded yet.</p>}
                {analytics.byChannel.map(c => {
                  const share = analytics.kpis.totalRevenue > 0 ? Math.round(100 * c.revenue / analytics.kpis.totalRevenue) : 0;
                  return (
                    <div key={c.channel} className="erp-channel">
                      <div className="flex flex-wrap justify-between gap-1">
                        <span>{c.channel.replaceAll('_', ' ')} · {c.count} {c.count === 1 ? 'order' : 'orders'}</span>
                        <b>{formatMoney(c.revenue, cur)} · {share}%</b>
                      </div>
                      <div><span style={{width: `${share}%`}} /></div>
                    </div>
                  );
                })}
                {analytics.byPayment.length > 0 && (
                  <div className="erp-payments">
                    <CreditCard size={17} aria-label="Payment methods" />
                    {analytics.byPayment.map(p => <span key={p.method}>{p.method} <b>{formatMoney(p.revenue, cur)}</b></span>)}
                  </div>
                )}
              </div>

              {/* Low-Stock Auto-PO Action Panel */}
              <div className="bg-white rounded-xl border border-slate-200 p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-heading font-bold text-sm text-slate-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-orange-600" />
                    Reorder queue ({lowStockProducts.length})
                  </h2>
                </div>
                {lowStockProducts.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    All SKUs are above reorder levels.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                    {lowStockProducts.map((p) => (
                      <div key={p.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <img className="h-12 w-12 object-cover rounded-xl" src={p.imageUrl} alt="" />
                        <div className="flex-1">
                          <div className="font-semibold text-slate-900">{p.name}</div>
                          <div className="font-mono text-[11px] text-orange-700">
                            Stock: {p.stockQty} {p.unit} (Min: {p.reorderLevel})
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQuickRestockPo(p)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer shrink-0"
                        >
                          1-Click PO
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: PRODUCTS, FLEXIBLE CATEGORIES & BARCODE CATALOG */}
        {tab === 'catalog' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 p-4">
              <div>
                <h2 className="font-heading font-bold text-base text-slate-900">
                  Product catalog ({products.length} SKUs)
                </h2>
                <p className="text-xs text-slate-500">
                  Create custom categories, auto-generate EAN-13 barcodes, print stickers, and sync instantly to Storefront, POS & Mobile Apps.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCatalogScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                >
                  <ScanLine className="w-3.5 h-3.5 text-emerald-700" />
                  Scan Barcode
                </button>
                <button
                  type="button"
                  onClick={() => setPrintLabelProduct(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                >
                  <Barcode className="w-3.5 h-3.5 text-slate-700" />
                  Print Barcode Labels
                </button>
                <a
                  href="/api/products/csv-template"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV Template
                </a>
                <button
                  type="button"
                  onClick={() => setCsvModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                  Bulk CSV Import
                </button>
                <button
                  type="button"
                  onClick={() => openProductModal(null)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Upload Product
                </button>
              </div>
            </div>

            {/* Flexible Category Manager */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-heading font-bold text-xs uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <FolderPlus className="w-4 h-4 text-emerald-700" />
                    Product categories ({storeCategories.length})
                  </h3>
                </div>
                <form onSubmit={handleCreateCategory} className="flex items-center gap-2">
                  <input
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="New category name..."
                    aria-label="New category name"
                    className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs w-48"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Category
                  </button>
                </form>
              </div>

              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  onClick={() => setCatFilter('All')}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                    catFilter === 'All'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All Categories ({products.length})
                </button>
                {storeCategories.map((cat) => {
                  const count = products.filter((p) => p.category === cat.name).length;
                  const isRenaming = renamingCatId === cat.id;
                  return (
                    <div
                      key={cat.id}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border transition ${
                        catFilter === cat.name
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-slate-50 text-slate-800 border-slate-200'
                      }`}
                    >
                      {isRenaming ? (
                        <div className="flex items-center gap-1">
                          <input
                            aria-label="Rename category"
                            value={renamingCatName}
                            onChange={(e) => setRenamingCatName(e.target.value)}
                            className="px-2 py-0.5 rounded bg-white text-slate-900 text-xs w-28 border border-slate-300"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveCategoryRename(cat.id)}
                            className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            aria-label="Cancel rename"
                            onClick={() => setRenamingCatId(null)}
                            className="px-1 py-0.5 text-[10px] opacity-80 cursor-pointer"
                          >
                            ×
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setCatFilter(cat.name)}
                            className="font-semibold cursor-pointer"
                          >
                            {cat.name} ({count})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingCatId(cat.id);
                              setRenamingCatName(cat.name);
                            }}
                            title={`Rename ${cat.name}`}
                            className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          {count === 0 && (
                            <button
                              type="button"
                              onClick={async () => {
                                await api.deleteCategory(cat.id);
                                if (catFilter === cat.name) setCatFilter('All');
                                await refreshCategories();
                              }}
                              title={`Delete ${cat.name}`}
                              className="p-0.5 opacity-70 hover:text-red-500 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-3">SKU / Barcode</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3 text-right">Cost</th>
                    <th className="py-3 px-3 text-right">Price / MRP</th>
                    <th className="py-3 px-3 text-right">Tax</th>
                    <th className="py-3 px-3 text-right">Stock</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCatalogProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            className="w-10 h-8 rounded object-cover border border-slate-200 shrink-0"
                          />
                          <div>
                            <div className="font-semibold text-slate-900">{p.name}</div>
                            <div className="text-[11px] text-slate-500">Unit: {p.unit}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        <div>{p.sku}</div>
                        <div className="text-slate-500 flex items-center gap-1">
                          <Barcode className="w-3 h-3 text-slate-400" />
                          {p.barcode}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium text-[11px]">
                          {p.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatMoney(p.costPrice, cur)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold">
                        {formatMoney(p.price, cur)}
                        <div className="text-[10px] text-slate-400 line-through">
                          {formatMoney(p.mrp, cur)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">{p.taxRate}%</td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold">
                        <span
                          className={
                            p.stockQty <= p.reorderLevel ? 'text-orange-700' : 'text-emerald-700'
                          }
                        >
                          {p.stockQty} {p.unit}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openProductModal(p)}
                            title="Edit Product"
                            className="p-1.5 rounded text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintLabelProduct(p)}
                            title="Print Barcode Sticker"
                            className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                          >
                            <Barcode className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!window.confirm(`Archive ${p.name}?`)) return;
                              try {
                                await api.deleteProduct(p.id);
                                await Promise.all([refreshProducts(), refreshCategories(), loadErpData(activeStore.id)]);
                              } catch (error) {
                                setErrorMsg(error instanceof Error ? error.message : 'Unable to archive product');
                              }
                            }}
                            title="Archive Product"
                            className="p-1.5 rounded text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredCatalogProducts.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-slate-400">
                        No products in "{catFilter}". Click "Upload Product" to add one into this category.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: INVENTORY, STOCK IN/OUT, AUDIT & STOCK REPORTS */}
        {tab === 'inventory' && (
          <ErpInventoryReportsPanel
            key={activeStore.id}
            store={activeStore}
            products={products}
            movements={movements}
            onRefreshAll={async () => {
              await Promise.all([refreshProducts(), loadErpData(activeStore.id)]);
            }}
            onScanUnknownBarcode={(code) => openProductModal(null, code)}
          />
        )}

        {/* TAB 4: VENDORS & PURCHASE ORDERS (POs) */}
        {tab === 'procurement' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 p-4">
              <div>
                <h2 className="font-heading font-bold text-base">
                  Purchase Orders (POs) & Goods Receipt (GRN)
                </h2>
                <p className="text-xs text-slate-500">
                  Receive stock from supplier POs to atomically increment inventory and update unit cost.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (products[0]) {
                    setPoItems([
                      { productId: products[0].id, orderedQty: 25, unitCost: products[0].costPrice },
                    ]);
                  }
                  if (vendors[0]) setPoVendorId(vendors[0].id);
                  setPoModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Purchase Order
              </button>
            </div>

            <div className="grid lg:grid-cols-12 gap-5">
              {/* PO List */}
              <div className="lg:col-span-8 space-y-3">
                {purchaseOrders.map((po) => (
                  <div
                    key={po.id}
                    className="bg-white rounded-xl border border-slate-200 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-sm text-slate-900">
                            {po.poNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              po.status === 'RECEIVED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {po.status}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Supplier: <span className="font-semibold">{po.vendorName}</span> · Total:{' '}
                          <span className="font-mono font-bold">{formatMoney(po.grandTotal, cur)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPrintPo(po)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Print PO
                        </button>
                        {po.status !== 'RECEIVED' && po.status !== 'CANCELLED' && (
                          <button
                            type="button"
                            onClick={() => handleReceivePo(po.id)}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Receive Stock (GRN)
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="bg-slate-50 rounded-lg p-2.5 divide-y divide-slate-200 text-xs">
                      {po.items.map((item) => (
                        <div key={item.id} className="py-1.5 flex justify-between font-mono">
                          <span className="font-sans font-medium text-slate-800">
                            {item.productName}
                          </span>
                          <span>
                            Rec {item.receivedQty}/{item.orderedQty} {item.unit} @{' '}
                            {formatMoney(item.unitCost, cur)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Vendors Directory + Quick Add */}
              <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-4 h-fit">
                <h3 className="font-heading font-bold text-sm flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-700" />
                  Approved Vendors ({vendors.length})
                </h3>
                <div className="space-y-2.5 text-xs">
                  {vendors.map((v) => (
                    <div key={v.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                      <div className="font-bold text-slate-900">{v.name}</div>
                      <div className="text-slate-600">{v.contactPerson} · {v.phone}</div>
                      {v.gstin && <div className="font-mono text-[10.5px] text-slate-500">GSTIN: {v.gstin}</div>}
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await api.createVendor({
                      storeId: activeStore.id,
                      name: vndName,
                      contactPerson: vndContact,
                      phone: vndPhone,
                      gstin: vndGstin,
                    });
                    setVndName('');
                    setVndContact('');
                    setVndPhone('');
                    setVndGstin('');
                    loadErpData(activeStore.id);
                  }}
                  className="pt-3 border-t border-slate-200 space-y-2 text-xs"
                >
                  <div className="font-bold text-slate-800">Add New Supplier</div>
                  <input
                    required
                    value={vndName}
                    onChange={(e) => setVndName(e.target.value)}
                    placeholder="Supplier Company Name"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300"
                  />
                  <input
                    required
                    value={vndContact}
                    onChange={(e) => setVndContact(e.target.value)}
                    placeholder="Contact Person"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300"
                  />
                  <input
                    required
                    value={vndPhone}
                    onChange={(e) => setVndPhone(e.target.value)}
                    placeholder="Phone"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300"
                  />
                  <input
                    value={vndGstin}
                    onChange={(e) => setVndGstin(e.target.value)}
                    placeholder="GSTIN"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 font-mono"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-slate-900 text-white font-bold cursor-pointer"
                  >
                    Save Vendor
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: DELIVERY DISPATCH & FLEET GPS */}
        {tab === 'dispatch' && (
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 space-y-3">
              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <h2 className="font-heading font-bold text-sm mb-3">
                  Store Dispatch Queue ({deliveries.length})
                </h2>
                {deliveries.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    No active deliveries for this store yet. Place an order on Storefront or POS with delivery checked.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {deliveries.map((d) => (
                      <div
                        key={d.id}
                        onClick={() => setSelectedDelivery(d)}
                        className={`p-3 rounded-xl border cursor-pointer transition ${
                          selectedDelivery?.id === d.id
                            ? 'border-emerald-600 bg-emerald-50/50'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold text-slate-900">{d.orderNumber}</span>
                          <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-900 font-bold text-[10px]">
                            {d.status}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-800 mt-1">
                          {d.customerName} · {d.paymentStatus === 'COD_PENDING' ? `Collect COD ${formatMoney(d.amountToCollect, cur)}` : 'Paid'}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{d.deliveryAddress}</div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono text-[10px]">
                          <span className="px-2 py-0.5 rounded bg-slate-900 text-emerald-300 font-bold">
                            Store Pickup OTP: {d.pickupOtp}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold">
                            Cust OTP: {d.otpCode}
                          </span>
                        </div>
                        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                          <span className="font-mono text-slate-600">
                            ETA {d.etaMinutes}m · {d.distanceRemainingKm} km
                          </span>
                          <select
                            value={d.driverId}
                            onClick={(e) => e.stopPropagation()}
                            onChange={async (e) => {
                              await api.assignDeliveryDriver(d.id, e.target.value);
                              loadErpData(activeStore.id);
                            }}
                            aria-label={`Assign driver for ${d.orderNumber}`}
                            className="border border-slate-300 rounded px-2 py-0.5 text-[11px] bg-white"
                          >
                            {drivers.map((drv) => (
                              <option key={drv.id} value={drv.id}>
                                {drv.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              {selectedDelivery ? (
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-heading font-bold text-base flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-orange-600" />
                        Live Courier Telemetry — {selectedDelivery.driverName}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Order {selectedDelivery.orderNumber} · {selectedDelivery.vehicleNo}
                      </p>
                    </div>
                  </div>
                  <LiveGpsMap delivery={selectedDelivery} heightClass="h-96" />
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-xs text-slate-500">
                  Select a delivery on the left to inspect its live GPS trajectory.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 6: WHITE-LABEL STORE BUILDER ("CREATE & GIVE POS TO ANYONE") */}
        {tab === 'store-builder' && (
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6">
              <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold uppercase tracking-wider mb-1">
                <Sparkles className="w-4 h-4" />
                Universal Retail Provisioning Engine
              </div>
              <h2 className="font-heading text-xl font-bold text-slate-900">
                Create & Launch a Brand-New Retail POS Store
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Provision a standalone retail store for any business vertical — instantly generating its Customer Website, POS Register, ERP, Customer App, and Driver GPS Dispatch.
              </p>

              <form onSubmit={handleCreateStore} className="mt-5 space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Select Retail Vertical Template
                  </label>
                  <div className="grid sm:grid-cols-3 gap-2">
                    {Object.values(RETAIL_VERTICAL_TEMPLATES).map((tpl) => (
                      <button
                        key={tpl.vertical}
                        type="button"
                        onClick={() => setNewStoreVertical(tpl.vertical)}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                          newStoreVertical === tpl.vertical
                            ? 'border-emerald-700 bg-emerald-50 ring-1 ring-emerald-700'
                            : 'border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        <div className="font-bold text-slate-900">{tpl.label}</div>
                        <div className="text-[10.5px] text-slate-500 mt-0.5 line-clamp-2">
                          {tpl.subtitle}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-semibold">Store / Brand Name</span>
                    <input
                      required
                      value={newStoreName}
                      onChange={(e) => setNewStoreName(e.target.value)}
                      placeholder="e.g., Metro Fresh Mart or Royal Timber Co."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">Phone</span>
                    <input
                      required
                      value={newStorePhone}
                      onChange={(e) => setNewStorePhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">GSTIN / Tax ID</span>
                    <input
                      required
                      value={newStoreTaxId}
                      onChange={(e) => setNewStoreTaxId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">Default Receipt Roll Width</span>
                    <select
                      value={newStoreWidth}
                      onChange={(e) => setNewStoreWidth(e.target.value as '80mm' | '58mm')}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    >
                      <option value="80mm">80mm Standard Supermarket Thermal</option>
                      <option value="58mm">58mm Compact Handheld Thermal</option>
                    </select>
                  </label>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-semibold">Store Address</span>
                    <input
                      required
                      value={newStoreAddress}
                      onChange={(e) => setNewStoreAddress(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-semibold">City</span>
                    <input
                      required
                      value={newStoreCity}
                      onChange={(e) => setNewStoreCity(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm cursor-pointer"
                >
                  Provision Store + Seed Vertical Starter Catalog
                </button>
              </form>
            </div>

            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
              <h3 className="font-heading font-bold text-sm">
                Active Provisioned Retail Tenants ({stores.length})
              </h3>
              <div className="space-y-2.5 text-xs">
                {stores.map((s) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-slate-900">{s.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {s.vertical} · {s.city} · {s.receiptWidth}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveStoreId(s.id)}
                      className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        s.id === activeStore.id
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                      }`}
                    >
                      {s.id === activeStore.id ? 'Active' : 'Switch'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Upload / Edit Product Modal */}
      {prodModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-bold text-lg flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-emerald-700" />
                {editingProduct ? `Edit Product — ${editingProduct.name}` : `Upload Product to ${activeStore.name}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setProdModalOpen(false);
                  setEditingProduct(null);
                }}
                className="p-1 rounded hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="space-y-3">
              {/* 4-Photo Product Gallery Uploads + Optional Backend 3D Upload */}
              <div className="p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-800">Product Photos (Up to 4 Different Angles)</div>
                    <div className="text-[11px] text-slate-500">
                      {uploadingImg
                        ? 'Uploading photo to /uploads...'
                        : 'Upload 1–4 photos for Website cards, POS grid & Single Product 4-photo viewer'}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((slotIdx) => {
                    const url = prodGallery[slotIdx] || '';
                    return (
                      <div key={slotIdx} className="bg-white rounded-lg border border-slate-200 p-2 space-y-1.5">
                        {url ? (
                          <img
                            src={url}
                            alt={`Slot ${slotIdx + 1}`}
                            className="w-full h-14 rounded object-cover border border-slate-200"
                          />
                        ) : (
                          <div className="w-full h-14 rounded bg-slate-100 flex items-center justify-center text-slate-400">
                            <ImagePlus className="w-4 h-4" />
                          </div>
                        )}
                        <label className="block text-center py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer">
                          {slotIdx === 0 ? 'Main Photo 1' : `Photo ${slotIdx + 1}`}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleGalleryUpload(slotIdx, e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-800">
                      Optional 3D Visualized Image (Only shown if uploaded)
                    </div>
                    <div className="text-[10.5px] text-slate-500 truncate">
                      {prodModel3dUrl || 'None uploaded — storefront & POS use standard 4-photo gallery'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {prodModel3dUrl && (
                      <button
                        type="button"
                        onClick={() => setProdModel3dUrl('')}
                        className="px-2 py-1.5 rounded-lg border border-red-200 text-red-700 text-[10px] font-bold cursor-pointer"
                      >
                        Remove 3D
                      </button>
                    )}
                    <label className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[10px] font-bold cursor-pointer">
                      Upload 3D File
                      <input
                        type="file"
                        accept="image/*,.glb,.gltf"
                        onChange={handleModel3dUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-semibold">Product Name</span>
                  <input
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="e.g., Cold-Pressed Coconut Oil 1L"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">SKU Code</span>
                  <input
                    value={prodSku}
                    onChange={(e) => setProdSku(e.target.value)}
                    placeholder="Auto if empty"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </label>

                <div className="col-span-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                      <Barcode className="w-3.5 h-3.5 text-emerald-700" />
                      EAN-13 / Custom Barcode
                    </span>
                    <button
                      type="button"
                      onClick={() => setProdBarcode(generateEan13Barcode())}
                      className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                    >
                      Generate New EAN-13
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      value={prodBarcode}
                      onChange={(e) => setProdBarcode(e.target.value)}
                      placeholder="Auto EAN-13 if blank"
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 font-mono bg-white"
                    />
                    <div className="bg-white px-2 py-1 rounded border border-slate-200 shrink-0">
                      <BarcodeSvg value={prodBarcode || '8901000000018'} height={26} />
                    </div>
                  </div>
                </div>

                <div className="space-y-1 col-span-2 sm:col-span-1">
                  <span className="font-semibold block">Category</span>
                  <select
                    required
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                  >
                    {categoryOptions.map((catName) => (
                      <option key={catName} value={catName}>
                        {catName}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-1.5 pt-1">
                    <input
                      value={inlineNewCat}
                      onChange={(e) => setInlineNewCat(e.target.value)}
                      placeholder="Or new category..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!activeStore || !inlineNewCat.trim()) return;
                        const { category } = await api.createCategory({
                          storeId: activeStore.id,
                          name: inlineNewCat.trim(),
                        });
                        setProdCategory(category.name);
                        setInlineNewCat('');
                        await refreshCategories();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer"
                    >
                      + Create
                    </button>
                  </div>
                </div>

                <label className="space-y-1">
                  <span className="font-semibold">Unit</span>
                  <input
                    required
                    value={prodUnit}
                    onChange={(e) => setProdUnit(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">MRP ({cur})</span>
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={prodMrp}
                    onChange={(e) => setProdMrp(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Selling Price ({cur})</span>
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Cost Price ({cur})</span>
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={prodCost}
                    onChange={(e) => setProdCost(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">Tax Rate (%)</span>
                  <input
                    required
                    type="number"
                    value={prodTax}
                    onChange={(e) => setProdTax(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">{editingProduct ? 'Stock Qty' : 'Initial Stock Qty'}</span>
                  <input
                    required
                    type="number"
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold">HSN / SAC Code</span>
                  <input
                    value={prodHsn}
                    onChange={(e) => setProdHsn(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono"
                  />
                </label>
              </div>

              <textarea
                rows={2}
                value={prodDesc}
                onChange={(e) => setProdDesc(e.target.value)}
                placeholder="Product description..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm cursor-pointer"
              >
                {editingProduct
                  ? 'Save Product Changes'
                  : 'Publish Product to Backend, Storefront & POS'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {csvModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-bold text-base">Bulk CSV Product Upload</h3>
              <button type="button" onClick={() => setCsvModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCsvImport} className="space-y-3">
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setCsvText(await file.text());
                }}
                className="block w-full text-xs"
              />
              <textarea
                required
                rows={7}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder={
                  'sku,name,category,unit,mrp,price,costPrice,taxRate,stockQty,reorderLevel\nIMP-101,Sample Product,Featured,pcs,250,199,130,12,50,10'
                }
                className="w-full p-3 rounded-lg border border-slate-300 font-mono text-[11px]"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-700 text-white font-bold cursor-pointer"
              >
                Import CSV Products
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Create PO Modal */}
      {poModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-heading font-bold text-base">New Supplier Purchase Order</h3>
              <button type="button" onClick={() => setPoModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePoSubmit} className="space-y-3">
              <label className="block space-y-1">
                <span className="font-semibold">Vendor / Supplier</span>
                <select
                  required
                  value={poVendorId}
                  onChange={(e) => setPoVendorId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                >
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-2 max-h-56 overflow-y-auto">
                {poItems.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      value={line.productId}
                      onChange={(e) => {
                        const prod = products.find((p) => p.id === e.target.value);
                        setPoItems((prev) =>
                          prev.map((it, i) =>
                            i === idx
                              ? {
                                  ...it,
                                  productId: e.target.value,
                                  unitCost: prod?.costPrice ?? it.unitCost,
                                }
                              : it
                          )
                        );
                      }}
                      className="col-span-6 px-2 py-1.5 rounded border border-slate-300"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      value={line.orderedQty}
                      onChange={(e) =>
                        setPoItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, orderedQty: Number(e.target.value) || 1 } : it
                          )
                        )
                      }
                      className="col-span-3 px-2 py-1.5 rounded border border-slate-300 font-mono"
                      placeholder="Qty"
                    />
                    <input
                      type="number"
                      min="0"
                      value={line.unitCost}
                      onChange={(e) =>
                        setPoItems((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, unitCost: Number(e.target.value) || 0 } : it
                          )
                        )
                      }
                      className="col-span-3 px-2 py-1.5 rounded border border-slate-300 font-mono"
                      placeholder="Cost"
                    />
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (products[0]) {
                    setPoItems((prev) => [
                      ...prev,
                      { productId: products[0].id, orderedQty: 20, unitCost: products[0].costPrice },
                    ]);
                  }
                }}
                className="text-emerald-700 font-bold hover:underline cursor-pointer"
              >
                + Add Line Item
              </button>

              <input
                value={poNotes}
                onChange={(e) => setPoNotes(e.target.value)}
                placeholder="PO Notes / Delivery Dock Instructions"
                className="w-full px-3 py-2 rounded-lg border border-slate-300"
              />

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-700 text-white font-bold cursor-pointer"
              >
                Issue Purchase Order
              </button>
            </form>
          </div>
        </div>
      )}

      {printPo && (
        <PrintBillModal
          purchaseOrder={printPo}
          store={activeStore}
          onClose={() => setPrintPo(null)}
        />
      )}

      {catalogScannerOpen && (
        <BarcodeScannerModal
          products={products}
          allowUnknownBarcode
          title="Scan Barcode — Find or Add Catalog Item"
          subtitle="Scan an existing product to edit it, or scan a new barcode to create a product prefilled with that barcode."
          onScanMatched={(matched) => {
            setCatalogScannerOpen(false);
            openProductModal(matched);
          }}
          onScanUnknown={(code) => {
            setCatalogScannerOpen(false);
            openProductModal(null, code);
          }}
          onClose={() => setCatalogScannerOpen(false)}
        />
      )}

      {printLabelProduct !== undefined && (
        <BarcodeLabelPrintModal
          products={products}
          store={activeStore}
          initialProduct={printLabelProduct}
          onClose={() => setPrintLabelProduct(undefined)}
        />
      )}
    </div>
  );
};
