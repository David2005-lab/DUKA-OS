/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Package, 
  Plus, 
  Edit2, 
  Trash2, 
  TrendingUp, 
  ArrowRightLeft, 
  AlertTriangle, 
  Download, 
  Upload, 
  RotateCcw, 
  SlidersHorizontal,
  FileCheck,
  Camera,
  Sparkles,
  X,
  RefreshCw,
  FileImage,
  Check,
  QrCode,
  Lock,
  KeyRound,
  Send
} from 'lucide-react';
import { Product, Branch, StockTransfer, UnlistedSaleAlert } from '../types';
import { db } from '../db';
import { translations } from '../translations';
import { ExportButton } from './ExportButton';
import { exportInventoryToCSV, exportInventoryToPDF } from '../utils/exportHelpers';
import CameraBarcodeScannerModal from './CameraBarcodeScannerModal';
import { openQRGenerator, parseScannedQrPayload } from '../utils/qrUtils';
import { compressImageDataUrl } from '../utils/firebaseSync';
import {
  LicenseInfo,
  TIER_CONFIGS,
  getActiveLicense,
  getEffectiveMaxProducts,
  getEffectiveMaxBranches,
  openSubscriptionUpgrade
} from '../utils/licenseManager';
import TableColumnToggle, { TableColumnDef, useColumnVisibility } from './TableColumnToggle';

interface InventoryProps {
  language: 'EN' | 'SW';
  currentBranch: string;
  userEmail: string;
}

export default function Inventory({ language, currentBranch, userEmail }: InventoryProps) {
  const t = translations[language];

  // States
  const [products, setProducts] = useState<Product[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<'catalog' | 'audit' | 'transfer'>('catalog');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogFilterMode, setCatalogFilterMode] = useState<'all' | 'low-stock' | 'expiry-alert'>('all');
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [activeLicense, setActiveLicense] = useState<LicenseInfo>(() => getActiveLicense());
  const [unlistedAlerts, setUnlistedAlerts] = useState<UnlistedSaleAlert[]>([]);
  const [resolvingAlert, setResolvingAlert] = useState<UnlistedSaleAlert | null>(null);

  const inventoryCols: TableColumnDef[] = [
    { id: 'product', label: language === 'SW' ? 'Bidhaa' : 'Product Info', pinned: true },
    { id: 'sku', label: 'SKU / Barcode', defaultVisibleMobile: false },
    { id: 'category', label: language === 'SW' ? 'Kundi' : 'Category', defaultVisibleMobile: false },
    { id: 'cost', label: language === 'SW' ? 'Gharama' : 'Cost (TZS)', defaultVisibleMobile: false },
    { id: 'selling', label: language === 'SW' ? 'Bei ya Kuuzia' : 'Selling Price', defaultVisibleMobile: true },
    { id: 'stock', label: language === 'SW' ? 'Stoki' : 'Active Stock', defaultVisibleMobile: true },
    { id: 'actions', label: language === 'SW' ? 'Vitendo' : 'Actions', pinned: true }
  ];
  const invColCtrl = useColumnVisibility('inventory_catalog', inventoryCols);

  const getProductExpiryStatus = (expiryDate?: string) => {
    if (!expiryDate || !expiryDate.trim()) {
      return { status: 'none' as const, daysLeft: null, badgeLabel: '' };
    }
    const exp = new Date(expiryDate);
    if (isNaN(exp.getTime())) {
      return { status: 'none' as const, daysLeft: null, badgeLabel: expiryDate };
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    exp.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      return {
        status: 'expired' as const,
        daysLeft: diffDays,
        badgeLabel: `EXPIRED (${expiryDate})`
      };
    }
    if (diffDays <= 30) {
      return {
        status: 'expiring-soon' as const,
        daysLeft: diffDays,
        badgeLabel: `EXPIRES IN ${diffDays}d (${expiryDate})`
      };
    }
    return {
      status: 'valid' as const,
      daysLeft: diffDays,
      badgeLabel: `Exp: ${expiryDate}`
    };
  };

  // New Product Modal details
  const [showAddForm, setShowAddForm] = useState(false);
  const [editProduct, setEditProduct] = useState<Product | null>(null);

  // Form Field bindings
  const [pName, setPName] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pSku, setPSku] = useState('');
  const [pBarcode, setPBarcode] = useState('');
  const [pCategory, setPCategory] = useState('General');
  const [pBrand, setPBrand] = useState('');
  const [pSupplier, setPSupplier] = useState('');
  const [pCost, setPCost] = useState(0);
  const [pSell, setPSell] = useState(0);
  const [pWholesale, setPWholesale] = useState(0);
  const [pTax, setPTax] = useState(18);
  const [pQty, setPQty] = useState(0);
  const [pReorder, setPReorder] = useState(5);
  const [pExpiry, setPExpiry] = useState('');
  const [pBatch, setPBatch] = useState('');
  const [pSerial, setPSerial] = useState('');
  const [pUnit, setPUnit] = useState('pcs');
  const [pColor, setPColor] = useState('');
  const [pSize, setPSize] = useState('');

  // Extended scanning, images and SKU locks helper states
  const [pImages, setPImages] = useState<string[]>([]);
  const [isSkuLocked, setIsSkuLocked] = useState(false);
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [scannerContext, setScannerContext] = useState<'form-barcode' | 'catalog-quick-scan'>('catalog-quick-scan');
  const [inventoryScanToast, setInventoryScanToast] = useState<{ message: string; type: 'success' | 'info' } | null>(null);

  // Branch Transfer bindings
  const [transferProduct, setTransferProduct] = useState('');
  const [transferFrom, setTransferFrom] = useState('');
  const [transferTo, setTransferTo] = useState('');
  const [transferQty, setTransferQty] = useState(0);

  // Damage Adjustments bindings
  const [selectedProductAdj, setSelectedProductAdj] = useState('');
  const [adjustQty, setAdjustQty] = useState(0);
  const [adjustType, setAdjustType] = useState<'Damaged' | 'Returned'>('Damaged');

  const loadData = () => {
    setProducts(db.getProducts());
    setBranches(db.getBranches());
    setTransfers(db.getTransfers());
    setUnlistedAlerts(db.getUnlistedSales().filter((a) => a.status === 'Pending'));

    const isFilterSku = localStorage.getItem('SmartERP_Inventory_SkuFilter');
    if (isFilterSku) {
      setCatalogSearch(isFilterSku);
      localStorage.removeItem('SmartERP_Inventory_SkuFilter');
    }
  };

  useEffect(() => {
    loadData();
    const handleLiveUpdate = () => loadData();
    window.addEventListener('db-update', handleLiveUpdate);
    window.addEventListener('storage', handleLiveUpdate);
    return () => {
      window.removeEventListener('db-update', handleLiveUpdate);
      window.removeEventListener('storage', handleLiveUpdate);
    };
  }, [currentBranch]);

  useEffect(() => {
    const syncLicense = () => {
      const latest = getActiveLicense();
      setActiveLicense(latest);
      if (!TIER_CONFIGS[latest.tier].allowBranchTransfers && activeSubTab === 'transfer') {
        setActiveSubTab('catalog');
      }
    };
    window.addEventListener('license-updated', syncLicense);
    return () => window.removeEventListener('license-updated', syncLicense);
  }, [activeSubTab]);

  const currentTierConfig = TIER_CONFIGS[activeLicense.tier];
  const effectiveMaxProducts = getEffectiveMaxProducts(activeLicense);
  const effectiveMaxBranches = getEffectiveMaxBranches(activeLicense);
  const isAtProductLimit = products.length >= effectiveMaxProducts;

  // Standardized SKU generator from product name
  const generateSkuFromName = (name: string): string => {
    if (!name) return '';
    const cleaned = name
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9\s-]/g, ''); // keep alphanumeric, spaces, and existing hyphens
    
    const words = cleaned.split(/[\s-]+/).filter(w => w.length > 0);
    if (words.length === 0) return '';

    const parts = words.map((w) => {
      // Keep size, packaging, or capacity items mostly intact (e.g. 5KG, 500ML, 2L, 750G)
      if (/^\d+[A-Z]*$/.test(w) || /^[A-Z]*\d+$/.test(w)) {
        return w;
      }
      return w.slice(0, 3);
    });

    return parts.join('-').slice(0, 15);
  };

  const handleNameChange = (val: string) => {
    setPName(val);
    if (!editProduct && !isSkuLocked) {
      setPSku(generateSkuFromName(val));
    }
  };

  const handleSkuChange = (val: string) => {
    setPSku(val);
    setIsSkuLocked(true); // lock to prevent auto overwrite
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      void compressImageDataUrl(dataUrl, 300, 28000).then((compressed) => {
        setPImages([compressed || dataUrl]);
      });
    };
    reader.readAsDataURL(file);
  };

  // Camera Scanner Handlers
  const triggerCameraScannerOn = () => {
    setScannerContext('form-barcode');
    setShowCameraScanner(true);
  };

  const handleInventoryScan = (code: string) => {
    const rawTrimmed = code.trim();
    if (!rawTrimmed) return;

    const parsed = parseScannedQrPayload(rawTrimmed);
    const cleanCode = parsed.barcode || parsed.sku || parsed.primaryCode || rawTrimmed;

    if (scannerContext === 'form-barcode') {
      setPBarcode(cleanCode);
      if (!pSku || !isSkuLocked) {
        setPSku(parsed.sku || cleanCode);
      }
      setShowCameraScanner(false);
      setInventoryScanToast({
        message: language === 'SW' ? `Msimbo ${cleanCode} umehifadhiwa kwenye fomu!` : `Barcode ${cleanCode} captured for product form!`,
        type: 'success'
      });
      setTimeout(() => setInventoryScanToast(null), 3500);
      return;
    }

    // Catalog quick scan:
    const matched = products.find(p => 
      p.barcode === cleanCode || 
      p.sku.toLowerCase() === cleanCode.toLowerCase() ||
      (parsed.sku && p.sku.toLowerCase() === parsed.sku.toLowerCase()) ||
      (parsed.barcode && p.barcode === parsed.barcode) ||
      p.name.toLowerCase() === cleanCode.toLowerCase()
    );

    if (matched) {
      setCatalogSearch(matched.sku);
      setShowCameraScanner(false);
      const currentStock = matched.branchStock[currentBranch] ?? matched.quantity;
      setInventoryScanToast({
        message: language === 'SW' 
          ? `✓ Bidhaa Imepatikana: ${matched.name} | Stoki: ${currentStock} ${matched.unit || 'pcs'}` 
          : `✓ Product Found: ${matched.name} | Stock: ${currentStock} ${matched.unit || 'pcs'}`,
        type: 'success'
      });
      setTimeout(() => setInventoryScanToast(null), 4500);
    } else {
      // Product not registered yet! Prompt to add directly
      setShowCameraScanner(false);
      resetForm();
      setPBarcode(cleanCode);
      setPSku(generateSkuFromName(cleanCode) || cleanCode);
      setShowAddForm(true);
      setInventoryScanToast({
        message: language === 'SW' 
          ? `Msimbo mpya (${cleanCode})! Sajili taarifa za bidhaa hii mpya.` 
          : `New barcode (${cleanCode})! Fill details to catalog this new item into inventory.`,
        type: 'info'
      });
      setTimeout(() => setInventoryScanToast(null), 5000);
    }
  };

  // Handle Create/Save product
  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName || !pSku) {
      alert('Product Name and SKU are mandatory requirements!');
      return;
    }

    if (editProduct) {
      // Modify
      const updated: Product = {
        ...editProduct,
        name: pName,
        description: pDesc,
        sku: pSku,
        barcode: pBarcode || pSku,
        category: pCategory,
        brand: pBrand,
        costPrice: pCost,
        sellingPrice: pSell,
        wholesalePrice: pWholesale,
        taxRate: pTax,
        reorderLevel: pReorder,
        expiryDate: pExpiry,
        batchNumber: pBatch,
        serialNumber: pSerial,
        unit: pUnit,
        color: pColor,
        size: pSize,
        images: pImages
      };
      db.updateProduct(updated, userEmail);
    } else {
      if (products.length >= effectiveMaxProducts) {
        openSubscriptionUpgrade(
          `Product Catalog Capacity (${effectiveMaxProducts.toLocaleString()} SKUs Max on ${activeLicense.isTrial ? '7-Day Free Trial' : activeLicense.tier})`,
          activeLicense.isTrial ? 'Starter' : activeLicense.tier === 'Starter' ? 'Professional' : 'Enterprise'
        );
        return;
      }
      // Create new
      const bStockAlloc: Record<string, number> = {};
      bStockAlloc[currentBranch] = pQty; // initially place it in the current working branch stock

      const newProduct: Product = {
        id: `prod-${Date.now()}`,
        name: pName,
        description: pDesc,
        images: pImages,
        videos: [],
        sku: pSku,
        barcode: pBarcode || pSku,
        qrCode: `${window.location.origin}/verify?type=product&id=${pSku}&ref=${pSku}&amount=${pSell}&client=${encodeURIComponent(pName)}&date=${encodeURIComponent(pCategory)}`,
        category: pCategory,
        brand: pBrand,
        supplierId: pSupplier || 'direct',
        manufacturer: pBrand || 'Generic',
        serialNumber: pSerial,
        batchNumber: pBatch,
        expiryDate: pExpiry,
        costPrice: pCost,
        sellingPrice: pSell,
        wholesalePrice: pWholesale,
        taxRate: pTax,
        quantity: pQty,
        reorderLevel: pReorder,
        branchStock: bStockAlloc,
        variants: [],
        color: pColor,
        size: pSize,
        unit: pUnit
      };
      db.addProduct(newProduct, userEmail);
      if (resolvingAlert) {
        db.resolveUnlistedSale(resolvingAlert.id, newProduct.id, userEmail);
        setInventoryScanToast({
          message:
            language === 'SW'
              ? `Bidhaa "${newProduct.name}" imesajiliwa rasmi kwenye Stoki na tahadhari imeondolewa.`
              : `"${newProduct.name}" has been registered into Stock and the alert has been cleared.`,
          type: 'success'
        });
        setTimeout(() => setInventoryScanToast(null), 5000);
      }
    }

    resetForm();
    loadData();
  };

  const handleRegisterUnlistedAlert = (alertItem: UnlistedSaleAlert) => {
    setEditProduct(null);
    setResolvingAlert(alertItem);
    setPName(alertItem.productName);
    setPDesc(alertItem.details || '');
    const autoSku = generateSkuFromName(alertItem.productName) || `UNL-${Date.now().toString().slice(-4)}`;
    setPSku(autoSku);
    setPBarcode('');
    setPCategory('General');
    setPBrand('');
    setPSupplier('');
    setPCost(0);
    setPSell(alertItem.soldPrice);
    setPWholesale(Math.round(alertItem.soldPrice * 0.9));
    setPTax(18);
    setPQty(0);
    setPReorder(5);
    setPExpiry('');
    setPBatch('');
    setPSerial('');
    setPUnit('pcs');
    setPColor('');
    setPSize('');
    setPImages([]);
    setIsSkuLocked(false);
    setActiveSubTab('catalog');
    setShowAddForm(true);
  };

  const resetForm = () => {
    setEditProduct(null);
    setResolvingAlert(null);
    setShowAddForm(false);
    setPName('');
    setPDesc('');
    setPSku('');
    setPBarcode('');
    setPCategory('General');
    setPBrand('');
    setPSupplier('');
    setPCost(0);
    setPSell(0);
    setPWholesale(0);
    setPTax(18);
    setPQty(0);
    setPReorder(5);
    setPExpiry('');
    setPBatch('');
    setPSerial('');
    setPUnit('pcs');
    setPColor('');
    setPSize('');
    setPImages([]);
    setIsSkuLocked(false);
  };

  const handleEditClick = (prod: Product) => {
    setEditProduct(prod);
    setPName(prod.name);
    setPDesc(prod.description);
    setPSku(prod.sku);
    setPBarcode(prod.barcode);
    setPCategory(prod.category);
    setPBrand(prod.brand);
    setPSupplier(prod.supplierId);
    setPCost(prod.costPrice);
    setPSell(prod.sellingPrice);
    setPWholesale(prod.wholesalePrice);
    setPTax(prod.taxRate);
    setPQty(prod.branchStock[currentBranch] ?? prod.quantity);
    setPReorder(prod.reorderLevel);
    setPExpiry(prod.expiryDate);
    setPBatch(prod.batchNumber);
    setPSerial(prod.serialNumber);
    setPUnit(prod.unit || 'pcs');
    setPColor(prod.color || '');
    setPSize(prod.size || '');
    setPImages(prod.images || []);
    setIsSkuLocked(true); // lock SKU so we don't accidentally overwrite historical SKU code on load
    setShowAddForm(true);
  };

  const handleDeleteClick = (p: Product) => {
    setProductToDelete(p);
  };

  const confirmDeleteProduct = () => {
    if (productToDelete) {
      db.deleteProduct(productToDelete.id, userEmail);
      setProductToDelete(null);
      loadData();
    }
  };

  // Adjust Damaged / Damaged write-off inventory levels
  const handleUpdateAdjustments = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProductAdj || adjustQty <= 0) return;

    const productsDb = db.getProducts();
    const pIdx = productsDb.findIndex((prod) => prod.id === selectedProductAdj);
    
    if (pIdx !== -1) {
      const prod = productsDb[pIdx];
      const curStock = prod.branchStock[currentBranch] ?? 0;

      if (adjustType === 'Damaged') {
        if (adjustQty > curStock) {
          alert(language === 'SW' ? 'Huwezi kupunguza zaidi ya stoki iliyopo tawi hili!' : 'Insufficient branch stock to report damage write-offs!');
          return;
        }
        prod.branchStock[currentBranch] = curStock - adjustQty;
        db.logAudit('UPDATE', 'Product', `REDUCED STOCK FOR SICK/DEFECTIVE DEVIATION: ${prod.name} (-${adjustQty} ${adjustType})`, userEmail);
      } else {
        // Customer Return increases stock back
        prod.branchStock[currentBranch] = curStock + adjustQty;
        db.logAudit('UPDATE', 'Product', `RETURNED CUSTOMER RESTORE: SKU ${prod.sku} increased +${adjustQty}`, userEmail);
      }

      // Balance global quantity
      prod.quantity = Object.values(prod.branchStock).reduce((sum, val) => sum + val, 0);
      db.updateProduct(prod, userEmail);

      alert(language === 'SW' ? 'Marekebisho Yamehifadhiwa!' : 'Stock adjusted successfully and ledger logged!');
      setAdjustQty(0);
      loadData();
    }
  };

  // Create Stock transfer
  const handleCreateTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferProduct || !transferFrom || !transferTo || transferQty <= 0) return;
    if (transferFrom === transferTo) {
      alert(language === 'SW' ? 'Matawi hayawezi kufanana!' : 'Origin and destination branch cannot be identical!');
      return;
    }

    const productsDb = db.getProducts();
    const pMatch = productsDb.find((p) => p.id === transferProduct);
    if (!pMatch) return;

    const sourceQty = pMatch.branchStock[transferFrom] ?? 0;
    if (transferQty > sourceQty) {
      alert(language === 'SW' ? 'Stoki haitoshi katika tawi linalotoka!' : 'Insufficient stock in originating branch.');
      return;
    }

    const tId = `trf-${Date.now()}`;
    const newTrf: StockTransfer = {
      id: tId,
      date: new Date().toISOString().split('T')[0],
      fromBranchId: transferFrom,
      toBranchId: transferTo,
      productId: transferProduct,
      productName: pMatch.name,
      quantity: transferQty,
      status: 'Pending',
      initiatedBy: userEmail
    };

    db.addTransfer(newTrf, userEmail);
    
    // Automatically complete transfer for ease of representation in SMEs Pro Max UI
    db.completeTransfer(tId, userEmail);

    alert(language === 'SW' ? 'Uhamisho Salama wa Stoki Umekamilika na Matawi Sawa!' : 'Branch Stock Transfer approved and completed instantly!');
    setTransferQty(0);
    loadData();
  };

  // Data Imports / Exports
  const getFilteredProducts = () => {
    return products.filter((p) => {
      if (!catalogSearch) return true;
      const term = catalogSearch.toLowerCase().trim();
      return (
        p.name.toLowerCase().includes(term) || 
        p.sku.toLowerCase().includes(term) || 
        p.category.toLowerCase().includes(term) ||
        (p.brand && p.brand.toLowerCase().includes(term))
      );
    });
  };

  const handleExportPDF = () => {
    const list = getFilteredProducts();
    exportInventoryToPDF(list, currentBranch, language);
    db.logAudit('UPDATE', 'DatabaseExport', `Exported inventory report to PDF for branch ${currentBranch}`, userEmail);
  };

  const handleExportCSV = () => {
    const list = getFilteredProducts();
    exportInventoryToCSV(list, currentBranch, language);
    db.logAudit('UPDATE', 'DatabaseExport', `Exported inventory report to CSV for branch ${currentBranch}`, userEmail);
  };

  const handleJSONImport = () => {
    // Inject two mock enterprise supplies for quick demo testing if requested
    const boots: Product = {
      id: 'mock-1',
      name: 'Superb leather workboots',
      description: 'Industrial safety steel-toe workboots',
      sku: 'WKB-902',
      barcode: '600020102030',
      qrCode: '',
      category: 'Footwear',
      brand: 'SafetyPro',
      supplierId: 'sup-1',
      manufacturer: 'Kenya Industrial Co',
      serialNumber: 'SN-901',
      batchNumber: 'BTCH-B',
      expiryDate: '',
      costPrice: 45000,
      sellingPrice: 75000,
      wholesalePrice: 60000,
      reorderLevel: 5,
      taxRate: 18,
      quantity: 50,
      branchStock: { 'branch-main': 50 },
      variants: [],
      color: 'Brown',
      size: '42',
      unit: 'Pairs',
      images: [],
      videos: []
    };

    const laptop: Product = {
      id: 'mock-2',
      name: 'Pro-Book Enterprise Workstation 15',
      description: 'High performance productivity computer workstation',
      sku: 'LT-903',
      barcode: '102030405060',
      qrCode: '',
      category: 'Electronics',
      brand: 'HP-Pro',
      supplierId: 'sup-2',
      manufacturer: 'HP International',
      serialNumber: 'SN-X9201',
      batchNumber: 'B-261',
      expiryDate: '',
      costPrice: 1500000,
      sellingPrice: 1950000,
      wholesalePrice: 1800000,
      reorderLevel: 5,
      taxRate: 18,
      quantity: 12,
      branchStock: { 'branch-main': 12 },
      variants: [],
      unit: 'Pcs',
      images: [],
      videos: []
    };

    db.addProduct(boots, userEmail);
    db.addProduct(laptop, userEmail);
    
    db.logAudit('CREATE', 'DatabaseImport', 'Imported enterprise sample templates to local state database', userEmail);
    alert('Imported 2 Real Products successfully! View catalogs.');
    loadData();
  };

  return (
    <div className="space-y-6">
      
      {/* Enterprise Module Header & Subtabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-700 shrink-0">
            <Package className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-bold text-base text-slate-900 tracking-tight leading-snug">Inventory & Stock Management</h2>
              <button
                type="button"
                onClick={() =>
                  openSubscriptionUpgrade(
                    `${activeLicense.isTrial ? '7-Day Free Trial' : activeLicense.tier} Package Quota (${products.length} / ${
                      effectiveMaxProducts >= 999999 ? 'Unlimited' : effectiveMaxProducts.toLocaleString()
                    } SKUs)`,
                    activeLicense.isTrial ? 'Starter' : activeLicense.tier === 'Starter' ? 'Professional' : 'Enterprise'
                  )
                }
                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${currentTierConfig.badgeColor}`}
                title="View or upgrade your active package SKU and branch limits"
              >
                <KeyRound className="h-3 w-3" />
                <span>
                  {activeLicense.isTrial ? 'Trial' : activeLicense.tier}: {products.length} /{' '}
                  {effectiveMaxProducts >= 999999 ? '∞' : effectiveMaxProducts.toLocaleString()} SKUs •{' '}
                  {effectiveMaxBranches >= 999 ? 'Unlimited Branches' : `${effectiveMaxBranches} Branch(es)`}
                </span>
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">Manage product SKUs, stock valuation, damage adjustments, and inter-branch stock transfers.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-lg border border-slate-200/80 gap-1">
          <button
            onClick={() => setActiveSubTab('catalog')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md leading-none flex items-center gap-1.5 transition-all cursor-pointer ${
              activeSubTab === 'catalog'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            <span>Product Catalog</span>
          </button>

          <button
            onClick={() => setActiveSubTab('audit')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md leading-none flex items-center gap-1.5 transition-all cursor-pointer ${
              activeSubTab === 'audit'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Stock Adjustments</span>
          </button>

          <button
            onClick={() => {
              if (!currentTierConfig.allowBranchTransfers) {
                openSubscriptionUpgrade('Inter-Branch Stock Transfers (Multi-Branch)', 'Professional');
                return;
              }
              setActiveSubTab('transfer');
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md leading-none flex items-center gap-1.5 transition-all cursor-pointer ${
              activeSubTab === 'transfer'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {currentTierConfig.allowBranchTransfers ? (
              <ArrowRightLeft className="h-3.5 w-3.5" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-amber-600" />
            )}
            <span>Branch Transfers</span>
            {!currentTierConfig.allowBranchTransfers && (
              <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">PRO</span>
            )}
          </button>
        </div>
      </div>

      {/* Persistent Alert: Unlisted Items Sold via POS Waiting for Stock Registration */}
      {unlistedAlerts.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/35 border-2 border-amber-400 dark:border-amber-700 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3 animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200 dark:border-amber-800/70 pb-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-black text-xs sm:text-sm uppercase tracking-tight text-amber-950 dark:text-amber-100">
                    {language === 'SW'
                      ? `Tahadhari: Bidhaa ${unlistedAlerts.length} Zimeuzwa POS Bila Kuwepo Kwenye Stoki`
                      : `Action Required: ${unlistedAlerts.length} Unlisted Item(s) Sold at POS`}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase">
                    {unlistedAlerts.length} {language === 'SW' ? 'Zinasubiri Usajili' : 'Pending'}
                  </span>
                </div>
                <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 mt-0.5">
                  {language === 'SW'
                    ? 'Bidhaa hizi ziliuzwa dukani kabla hazijaingizwa kwenye orodha. Bonyeza "Sajili Kwenye Stoki" ili zionekane kwenye mfumo na stoki ifuatiliwe.'
                    : 'These items were sold on POS without being registered in Stock. Click "Register to Stock" so they appear in catalog and inventory tracking.'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {unlistedAlerts.map((alertItem) => (
              <div
                key={alertItem.id}
                className="bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-800/70 rounded-xl p-3.5 flex flex-col justify-between gap-3 shadow-2xs"
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white leading-snug">
                      {alertItem.productName}
                    </h4>
                    <span className="text-[10px] font-mono font-black text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 shrink-0">
                      x{alertItem.quantitySold} @ TZS {alertItem.soldPrice.toLocaleString()}
                    </span>
                  </div>
                  {alertItem.details && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-100 dark:border-slate-800">
                      <span className="font-bold text-slate-400 mr-1">
                        {language === 'SW' ? 'Maelezo:' : 'Details:'}
                      </span>
                      {alertItem.details}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500 pt-0.5">
                    <span>
                      {language === 'SW' ? 'Risiti:' : 'Receipt:'}{' '}
                      <strong className="font-mono text-slate-700 dark:text-slate-300">{alertItem.invoiceNumber}</strong>
                    </span>
                    <span>•</span>
                    <span>{new Date(alertItem.soldAt).toLocaleString()}</span>
                    <span>•</span>
                    <span className="truncate max-w-[160px]">{alertItem.soldBy}</span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      db.dismissUnlistedSale(alertItem.id, userEmail);
                      loadData();
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-[10px] font-bold text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
                  >
                    {language === 'SW' ? 'Ondoa' : 'Dismiss'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRegisterUnlistedAlert(alertItem)}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-black text-[11px] uppercase flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{language === 'SW' ? 'Sajili Kwenye Stoki Sasa' : 'Register to Stock Now'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeSubTab === 'catalog' && (() => {
        // Compute modern analytics store metrics for the current active branch
        const branchProducts = products.map(p => ({
          ...p,
          branchQty: p.branchStock[currentBranch] ?? 0
        }));

        const totalBuyingValue = branchProducts.reduce((sum, p) => sum + (p.costPrice * p.branchQty), 0);
        const totalSellingValue = branchProducts.reduce((sum, p) => sum + (p.sellingPrice * p.branchQty), 0);
        const totalUniqueItems = products.length;
        const lowStockCount = branchProducts.filter(p => p.branchQty <= p.reorderLevel).length;
        const expiredCount = branchProducts.filter(p => getProductExpiryStatus(p.expiryDate).status === 'expired').length;
        const expiringSoonCount = branchProducts.filter(p => getProductExpiryStatus(p.expiryDate).status === 'expiring-soon').length;
        const totalExpiryAlertCount = expiredCount + expiringSoonCount;

        return (
          <div className="space-y-6">
            
            {/* Real-time Camera Barcode Scan Feedback Toast */}
            {inventoryScanToast && (
              <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-bold animate-fade-in shadow-sm ${
                inventoryScanToast.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200'
              }`}>
                <span>{inventoryScanToast.message}</span>
                <button
                  type="button"
                  onClick={() => setInventoryScanToast(null)}
                  className="text-xs opacity-70 hover:opacity-100 font-black cursor-pointer px-1.5 py-0.5"
                >
                  ✕
                </button>
              </div>
            )}
            
            {/* Visual Store Executive Summary Metrics Block */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              
              {/* Card 1: Unique Products of different catalogs */}
              <div className="bg-white dark:bg-slate-950 p-4 rounded-xl border border-slate-205 dark:border-slate-800 shadow-xs flex items-center justify-between">
                <div className="space-y-1">
                  <span className="font-extrabold text-[9px] uppercase tracking-wider text-slate-400 block">
                    {language === 'SW' ? 'Aina ya Bidhaa' : 'Unique Products Catalog'}
                  </span>
                  <strong className="text-base tracking-tight text-slate-900 dark:text-white font-mono">
                    {totalUniqueItems} {language === 'SW' ? 'Bidhaa' : 'SKUs Registered'}
                  </strong>
                  <span className="text-[9px] text-slate-400 block mt-0.5 leading-none">
                    {language === 'SW' ? 'Sajili yetu ya kipekee' : 'Active items in database'}
                  </span>
                </div>
                <div className="h-10 w-10 bg-indigo-50/50 dark:bg-indigo-950/25 text-indigo-600 dark:text-indigo-405 rounded-xl flex items-center justify-center">
                  <Package className="h-5 w-5" />
                </div>
              </div>

              {/* Card 2: Buying Cost Value (Worth at wholesale) */}
              <div className="bg-white dark:bg-slate-950 p-4 rounded-xl border border-slate-205 dark:border-slate-800 shadow-xs flex items-center justify-between">
                <div className="space-y-1">
                  <span className="font-extrabold text-[9px] uppercase tracking-wider text-slate-400 block">
                    {language === 'SW' ? 'Thamani ya Mtaji' : 'Inventory Buying Cost (Wholesale)'}
                  </span>
                  <strong className="text-sm font-mono tracking-tight text-emerald-600 dark:text-emerald-450 block">
                    TZS {totalBuyingValue.toLocaleString()}
                  </strong>
                  <span className="text-[9px] text-slate-400 block mt-0.5 leading-none">
                    {language === 'SW' ? 'Thamani kwa bei ya ununuzi' : 'Total cost locked in store'}
                  </span>
                </div>
                <div className="h-10 w-10 bg-emerald-50/55 dark:bg-emerald-950/25 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center">
                  <TrendingUp className="h-5 w-5" />
                </div>
              </div>

              {/* Card 3: Selling Retail Value (Worth at retail value) */}
              <div className="bg-white dark:bg-slate-950 p-4 rounded-xl border border-slate-205 dark:border-slate-800 shadow-xs flex items-center justify-between">
                <div className="space-y-1">
                  <span className="font-extrabold text-[9px] uppercase tracking-wider text-slate-400 block">
                    {language === 'SW' ? 'Thamani ya Reja Reja' : 'Active Store Selling Worth'}
                  </span>
                  <strong className="text-sm font-mono tracking-tight text-indigo-600 dark:text-indigo-405 block">
                    TZS {totalSellingValue.toLocaleString()}
                  </strong>
                  <span className="text-[9px] text-slate-400 block mt-0.5 leading-none">
                    {language === 'SW' ? 'Makadirio ya mauzo yote ya duka' : 'Potential revenue on full sell-off'}
                  </span>
                </div>
                <div className="h-10 w-10 bg-indigo-50/50 dark:bg-indigo-950/25 text-indigo-650 dark:text-indigo-400 rounded-xl flex items-center justify-center">
                  <span className="text-xs font-black">TZS</span>
                </div>
              </div>

              {/* Card 4: Low stock / depleted store warnings */}
              <div className="bg-white dark:bg-slate-950 p-4 rounded-xl border border-slate-205 dark:border-slate-800 shadow-xs flex items-center justify-between">
                <div className="space-y-1">
                  <span className="font-extrabold text-[9px] uppercase tracking-wider text-slate-405 block">
                    {language === 'SW' ? 'Bidhaa Chini ya Kiwango' : 'Reorder alert limits'}
                  </span>
                  <strong className={`text-sm tracking-tight font-mono ${lowStockCount > 0 ? 'text-red-655 font-black' : 'text-slate-900 dark:text-white'}`}>
                    {lowStockCount} {language === 'SW' ? 'Zimepungua stoki' : 'Items depleted'}
                  </strong>
                  <span className="text-[9px] text-slate-400 block mt-0.5 leading-none">
                    {language === 'SW' ? 'Inahitaji kuagiza upya bidhaa' : 'Below branch warning limit'}
                  </span>
                </div>
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${lowStockCount > 0 ? 'bg-red-50 text-red-650 dark:bg-red-950/30 dark:text-red-400 animate-pulse' : 'bg-slate-100 dark:bg-slate-900 text-slate-450'}`}>
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </div>

              {/* Card 5: Expiry Date & Batch Alert Tracker */}
              <div className="bg-white dark:bg-slate-950 p-4 rounded-xl border border-slate-205 dark:border-slate-800 shadow-xs flex items-center justify-between">
                <div className="space-y-1">
                  <span className="font-extrabold text-[9px] uppercase tracking-wider text-slate-405 block">
                    Expiry & Batch Alerts
                  </span>
                  <strong className={`text-sm tracking-tight font-mono ${totalExpiryAlertCount > 0 ? 'text-amber-600 font-black' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    {expiredCount} Expired • {expiringSoonCount} Soon
                  </strong>
                  <span className="text-[9px] text-slate-400 block mt-0.5 leading-none">
                    Tracks batches expiring ≤ 30 days
                  </span>
                </div>
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${totalExpiryAlertCount > 0 ? 'bg-amber-50 text-amber-600 border border-amber-200' : 'bg-emerald-50 text-emerald-600'}`}>
                  <AlertTriangle className="h-5 w-5" />
                </div>
              </div>

            </div>

            {/* Quick Stock & Expiry Batch Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
              <div className="text-xs font-semibold text-slate-600">
                Quick Inventory & Batch Filter:
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCatalogFilterMode('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    catalogFilterMode === 'all'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All Products ({products.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogFilterMode('low-stock')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    catalogFilterMode === 'low-stock'
                      ? 'bg-rose-600 text-white'
                      : 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                  }`}
                >
                  Low Stock ({lowStockCount})
                </button>
                <button
                  type="button"
                  onClick={() => setCatalogFilterMode('expiry-alert')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    catalogFilterMode === 'expiry-alert'
                      ? 'bg-amber-600 text-white'
                      : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  Expiring / Expired Batches ({totalExpiryAlertCount})
                </button>

                {(lowStockCount > 0 || totalExpiryAlertCount > 0) && (() => {
                  const profile = db.getProfile();
                  const branchName = branches.find((b) => b.id === currentBranch)?.name || currentBranch;
                  const lowList = branchProducts.filter((p) => p.branchQty <= p.reorderLevel);
                  const expiryList = branchProducts.filter((p) => {
                    const st = getProductExpiryStatus(p.expiryDate).status;
                    return st === 'expired' || st === 'expiring-soon';
                  });

                  const lowLines = lowList.slice(0, 6).map(
                    (p) => `• ${p.name}: ${p.branchQty} ${p.unit || 'pcs'} (Min: ${p.reorderLevel})`
                  );
                  if (lowList.length > 6) {
                    lowLines.push(`• ...+${lowList.length - 6} more`);
                  }

                  const expLines = expiryList.slice(0, 5).map((p) => {
                    const exp = getProductExpiryStatus(p.expiryDate);
                    return `• ${p.name} (${exp.badgeLabel})`;
                  });
                  if (expiryList.length > 5) {
                    expLines.push(`• ...+${expiryList.length - 5} more`);
                  }

                  const parts: string[] = [
                    `*${profile?.name || 'Duka OS'} - STOCK & EXPIRY ALERT*`,
                    `Branch: ${branchName}`,
                    `Date: ${new Date().toISOString().split('T')[0]}`,
                  ];
                  if (lowList.length > 0) {
                    parts.push(`\n*LOW STOCK ITEMS (${lowList.length}):*\n${lowLines.join('\n')}`);
                  }
                  if (expiryList.length > 0) {
                    parts.push(`\n*EXPIRY ALERTS (${expiryList.length}):*\n${expLines.join('\n')}`);
                  }

                  const rawPhone = (profile?.whatsapp || profile?.phone || '').replace(/\D/g, '');
                  const cleanPhone = rawPhone.startsWith('0') && rawPhone.length >= 9 ? `255${rawPhone.slice(1)}` : rawPhone;
                  const phoneParam = cleanPhone ? `phone=${cleanPhone}&` : '';
                  const alertUrl = `https://api.whatsapp.com/send?${phoneParam}text=${encodeURIComponent(parts.join('\n'))}`;

                  return (
                    <a
                      href={alertUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1.5 shadow-2xs transition-colors"
                      title="Send low-stock and expiry batch alert via WhatsApp"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{language === 'SW' ? 'Tahadhari WhatsApp' : 'WhatsApp Alert'}</span>
                    </a>
                  );
                })()}
              </div>
            </div>

            {/* Action Row */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-205 dark:border-slate-800 gap-3">
              <div className="flex items-center gap-2.5 flex-wrap w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    if (isAtProductLimit) {
                      openSubscriptionUpgrade(
                        `Product Catalog Capacity (${effectiveMaxProducts.toLocaleString()} SKUs Max on ${activeLicense.isTrial ? '7-Day Free Trial' : activeLicense.tier})`,
                        activeLicense.isTrial ? 'Starter' : activeLicense.tier === 'Starter' ? 'Professional' : 'Enterprise'
                      );
                      return;
                    }
                    resetForm();
                    setShowAddForm(true);
                  }}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold uppercase px-4 py-2.5 rounded-lg flex items-center gap-1.5 shadow-md hover:shadow transition-all shrink-0 cursor-pointer"
                >
                  {isAtProductLimit ? <Lock className="h-4 w-4 text-amber-300" /> : <Plus className="h-4 w-4" />}
                  <span>{language === 'SW' ? 'Sajili Bidhaa Mpya' : t.addProduct}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setScannerContext('catalog-quick-scan');
                    setShowCameraScanner(true);
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold uppercase px-3.5 py-2.5 rounded-lg flex items-center gap-1.5 shadow-md hover:shadow transition-all shrink-0 cursor-pointer"
                  title={language === 'SW' ? 'Soma msimbo wa bidhaa kwa kamera kuongeza au kutafuta' : 'Scan product barcode/QR via camera to find or add'}
                >
                  <Camera className="h-4 w-4" />
                  <span>{language === 'SW' ? 'Kamera Scanner' : 'Camera Scan'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!currentTierConfig.allowQRStudio) {
                      openSubscriptionUpgrade('QR Code & Shelf Label Studio', 'Professional');
                      return;
                    }
                    openQRGenerator({ type: 'product' });
                  }}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold uppercase px-3.5 py-2.5 rounded-lg flex items-center gap-1.5 shadow-md hover:shadow transition-all shrink-0 cursor-pointer"
                  title={language === 'SW' ? 'Tengeneza QR Code na Lebo za Rafu' : 'Generate QR Codes & Shelf Price Labels'}
                >
                  {currentTierConfig.allowQRStudio ? <QrCode className="h-4 w-4" /> : <Lock className="h-4 w-4 text-amber-300" />}
                  <span>{language === 'SW' ? 'QR & Lebo' : 'QR Studio'}</span>
                  {!currentTierConfig.allowQRStudio && (
                    <span className="px-1 py-0.2 rounded bg-amber-400 text-slate-950 text-[9px] font-black">PRO</span>
                  )}
                </button>

                <ExportButton
                  onExportPDF={handleExportPDF}
                  onExportCSV={handleExportCSV}
                  language={language}
                  label={language === 'SW' ? 'Pakua Ripoti' : 'Export Inventory'}
                />

                {/* Real-time Filter inputs */}
                <div className="relative w-full sm:w-64 max-w-xs">
                  <span className="absolute left-2.5 top-2.5 text-slate-400 text-xs">🔍</span>
                  <input
                    type="text"
                    placeholder={language === 'SW' ? 'Tafuta bidhaa k.v. jina/SKU...' : 'Type name, SKU or categories...'}
                    className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg pl-8 pr-7 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                  />
                  {catalogSearch && (
                    <button 
                      type="button"
                      onClick={() => setCatalogSearch('')}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-650 font-bold text-[10px]"
                    >
                      ✕
                    </button>
                  )}
                </div>
                <TableColumnToggle
                  columns={inventoryCols}
                  visibleMap={invColCtrl.visibleMap}
                  onToggle={invColCtrl.toggleColumn}
                  onShowAll={invColCtrl.showAllColumns}
                />

                <button
                  type="button"
                  onClick={handleJSONImport}
                  className="text-stone-700 dark:text-amber-400 border border-amber-805/20 bg-amber-500/10 hover:bg-amber-500/20 text-[10px] font-extrabold uppercase tracking-wide px-3.5 py-2.1 rounded-lg flex items-center gap-1.5 cursor-pointer ml-auto sm:ml-0"
                  title="Loads templates instantly to save manual typing speed."
                >
                  <FileCheck className="h-4 w-4 text-amber-600" />
                  <span>{language === 'SW' ? 'Pakia Data Mfano' : 'Bootstrap mock products'}</span>
                </button>
              </div>
            </div>

            {/* New / Edit Product Overlay Drawer */}
            {showAddForm && (
              <div className="bg-white dark:bg-slate-950 p-6 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xl space-y-4 max-w-4xl animate-fade-in relative z-50">
                <div className="flex justify-between items-center border-b pb-2">
                  <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase tracking-tight">
                    {editProduct 
                      ? (language === 'SW' ? 'Hariri Maelezo ya Bidhaa' : 'Modify Product Specifications') 
                      : (language === 'SW' ? 'Sajili Bidhaa Mpya ya Stoki' : t.addProduct)}
                  </h3>
                  <button 
                    type="button"
                    onClick={resetForm} 
                    className="text-slate-400 hover:text-slate-800 dark:hover:text-white text-xs font-bold underline cursor-pointer"
                  >
                    {language === 'SW' ? 'Ghairi' : 'Cancel'}
                  </button>
                </div>

                {resolvingAlert && (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-100 flex items-start gap-2.5">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-extrabold block">
                        {language === 'SW'
                          ? `Unasajili bidhaa iliyouzwa POS bila kuwepo Stoki (${resolvingAlert.invoiceNumber})`
                          : `Registering unlisted POS item (${resolvingAlert.invoiceNumber})`}
                      </strong>
                      <span className="text-[11px] opacity-90">
                        {language === 'SW'
                          ? `Jina, maelezo na bei ya kuuzia (TZS ${resolvingAlert.soldPrice.toLocaleString()}) vimejazwa tayari. Weka bei ya kununulia na idadi ya stoki iliyobaki dukani kisha hifadhi.`
                          : `Name, details, and selling price (TZS ${resolvingAlert.soldPrice.toLocaleString()}) have been pre-filled. Enter cost price and remaining shelf quantity, then save.`}
                      </span>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSaveProduct} className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                  {/* --- 1. PRODUCT PHOTO SECTION (NEWLY ADDED) --- */}
                  <div className="col-span-full bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                      <div>
                        <h4 className="font-extrabold text-slate-700 dark:text-slate-200 text-[11px] uppercase tracking-wider flex items-center gap-1">
                          <FileImage className="h-4 w-4 text-indigo-500" />
                          <span>{language === 'SW' ? 'Picha ya Bidhaa (Product Image)' : 'Product Photo'}</span>
                        </h4>
                        <p className="text-[10px] text-slate-400">
                          {language === 'SW' ? 'Pakia picha ya bidhaa au chagua picha ya haraka inayolingana hapa chini.' : 'Upload product photo or assign a quick pre-designed business category illustration.'}
                        </p>
                      </div>
                      
                      {pImages.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPImages([])}
                          className="text-red-500 hover:text-red-700 dark:hover:text-red-400 text-[10px] font-bold uppercase tracking-wider flex items-center gap-0.5 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                          <span>{language === 'SW' ? 'Ondoa Picha' : 'Remove Photo'}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center">
                      {/* Active Thumbnail View */}
                      <div className="h-20 w-20 shrink-0 border border-slate-200 dark:border-slate-800 rounded-xl p-1 bg-white dark:bg-slate-950 flex items-center justify-center overflow-hidden shadow-xs relative group">
                        {pImages.length > 0 ? (
                          <img src={pImages[0]} className="h-full w-full object-contain rounded-lg" alt="Preview" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="flex flex-col items-center justify-center text-slate-350 dark:text-slate-655 text-center p-2">
                            <Package className="h-7 w-7 opacity-50 mb-0.5 animate-pulse" />
                            <span className="text-[8px] font-black uppercase text-slate-400 tracking-wider">NO IMAGE</span>
                          </div>
                        )}
                      </div>

                      {/* Upload / URL Input Controls & Presets */}
                      <div className="flex-1 w-full space-y-2.5">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {/* File input */}
                          <label className="flex items-center gap-2 px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer text-[10px] font-bold text-slate-600 dark:text-slate-350 transition-colors">
                            <Upload className="h-4 w-4 text-indigo-500" />
                            <span>{language === 'SW' ? 'Chagua faili / Piga Picha' : 'Browse File / Take Photo'}</span>
                            <input 
                              type="file" 
                              accept="image/*" 
                              onChange={handleImageFileChange} 
                              className="hidden" 
                            />
                          </label>

                          {/* URL Direct Pasting */}
                          <input
                            type="text"
                            placeholder={language === 'SW' ? 'Weka URL ya picha mfano: https://picha.com/unga.jpg' : 'Or paste direct image URL...'}
                            value={pImages[0] && pImages[0].startsWith('http') ? pImages[0] : ''}
                            onChange={(e) => {
                              const val = e.target.value.trim();
                              if (val) {
                                setPImages([val]);
                              } else if (pImages[0] && pImages[0].startsWith('http')) {
                                setPImages([]);
                              }
                            }}
                            className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded-lg p-1.5 px-2.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 text-[10px] text-slate-800 dark:text-slate-250 w-full"
                          />
                        </div>

                        {/* Presets Grid */}
                        <div className="space-y-1">
                          <span className="text-[9px] font-black uppercase text-slate-400 block tracking-wider">
                            {language === 'SW' ? 'Mifano ya Haraka (Quick Presets)' : 'Quick Visual Categories (Saves Time)'}
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { label: language === 'SW' ? '🌾 Unga/Nafaka' : '🌾 Flour & Grains', emoji: '🌾', category: 'Flour', color: '#f59e0b' },
                              { label: language === 'SW' ? '🥤 Kinywaji' : '🥤 Beverages', emoji: '🥤', category: 'Beverages', color: '#0ea5e9' },
                              { label: language === 'SW' ? '🍏 Matunda' : '🍏 Groceries', emoji: '🍏', category: 'Groceries', color: '#10b981' },
                              { label: language === 'SW' ? '💻 Umeme' : '💻 Electronics', emoji: '💻', category: 'Electronics', color: '#6366f1' },
                              { label: language === 'SW' ? '👕 Mavazi' : '👕 Apparel', emoji: '👕', category: 'Apparel', color: '#ec4899' },
                              { label: language === 'SW' ? '🧼 Sabuni/Vipodozi' : '🧼 Soap & Beauty', emoji: '🧼', category: 'Soap/Beauty', color: '#8b5cf6' },
                              { label: language === 'SW' ? '📦 Bidhaa Nyingine' : '📦 General Box', emoji: '📦', category: 'General', color: '#64748b' },
                            ].map((preset, idx) => {
                              const presetSvg = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" rx="15" fill="${encodeURIComponent(preset.color)}20"/><text x="50" y="60" font-size="45" text-anchor="middle">${encodeURIComponent(preset.emoji)}</text></svg>`;
                              const isSelected = pImages.length > 0 && pImages[0] === presetSvg;
                              
                              return (
                                <button
                                  type="button"
                                  key={idx}
                                  onClick={() => {
                                    setPImages([presetSvg]);
                                    if (pCategory === 'General' || pCategory === '') {
                                      setPCategory(preset.category);
                                    }
                                  }}
                                  className={`px-2 py-1 rounded-md text-[9.5px] font-bold flex items-center gap-1 cursor-pointer transition-all border ${
                                    isSelected
                                      ? 'bg-indigo-600 border-indigo-700 text-white shadow-xs'
                                      : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                                  }`}
                                >
                                  <span>{preset.emoji}</span>
                                  <span>{preset.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Form Specifications Row */}
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">
                      {language === 'SW' ? 'Jina la Bidhaa *' : `${t.bizName} *`}
                    </label>
                    <input
                      type="text"
                      required
                      value={pName}
                      onChange={(e) => handleNameChange(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-250 dark:border-slate-800 rounded-lg p-2 mt-1 focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-950 dark:text-white"
                      placeholder="E.g. Pembe Flour 10kg"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between items-center">
                      <label className="font-bold text-slate-600 dark:text-slate-400">
                        {language === 'SW' ? 'Namba ya SKU (Kitambulisho) *' : `${t.sku} *`}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const fresh = generateSkuFromName(pName);
                          if (fresh) {
                            setPSku(fresh);
                            setIsSkuLocked(false);
                          }
                        }}
                        className="text-[9.5px] text-indigo-500 hover:text-indigo-600 font-extrabold flex items-center gap-0.5 cursor-pointer"
                        title={language === 'SW' ? 'Jaza Upya SKU kutokana na Jina' : 'Regenerate SKU from name'}
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{language === 'SW' ? 'Tengeneza' : 'Auto'}</span>
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={pSku}
                        onChange={(e) => handleSkuChange(e.target.value)}
                        className={`w-full bg-slate-50 dark:bg-slate-900 border rounded-lg p-2 mt-1 pr-8 focus:outline-none focus:ring-1 focus:ring-indigo-500 text-slate-910 dark:text-white ${
                          isSkuLocked
                            ? 'border-slate-250 dark:border-slate-800'
                            : 'border-yellow-405 dark:border-yellow-905/60'
                        }`}
                        placeholder="E.g. PMB-10KG"
                      />
                      <div className="absolute right-2 top-3 text-slate-400" title={isSkuLocked ? 'Locked (Manual SKU Mode)' : 'Auto-generating SKU'}>
                        {isSkuLocked ? (
                          <span className="text-[9px] font-black uppercase text-amber-500 bg-amber-50 dark:bg-amber-950/45 px-1 py-0.5 rounded border border-amber-200 dark:border-amber-900">M</span>
                        ) : (
                          <Sparkles className="h-3.5 w-3.5 text-indigo-500 animate-pulse" />
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between items-center">
                      <label className="font-bold text-slate-600 dark:text-slate-400">
                        {language === 'SW' ? 'Msimbo Pau (Barcode)' : t.barcode}
                      </label>
                      <button
                        type="button"
                        onClick={triggerCameraScannerOn}
                        className="text-[9.5px] text-emerald-500 hover:text-emerald-600 font-extrabold flex items-center gap-0.5 cursor-pointer"
                      >
                        <Camera className="h-3 w-3" />
                        <span>{language === 'SW' ? 'Fungua Kamera' : 'Scan'}</span>
                      </button>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        value={pBarcode}
                        onChange={(e) => setPBarcode(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-250 dark:border-slate-800 rounded-lg p-2 mt-1 pr-10 text-slate-955 dark:text-white font-mono"
                        placeholder="E.g. 60098000"
                      />
                      <button
                        type="button"
                        onClick={triggerCameraScannerOn}
                        className="absolute right-1 top-[6.5px] p-1.5 text-slate-450 hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer"
                        title={language === 'SW' ? 'Changanua / Scan kwa kutumia Kamera' : 'Scan Barcode with Camera'}
                      >
                        <Camera className="h-4.5 w-4.5" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">{language === 'SW' ? 'Kundi / Jamii' : 'Category'}</label>
                    <input
                      type="text"
                      value={pCategory}
                      onChange={(e) => setPCategory(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-905 border border-slate-250 dark:border-slate-800 rounded-lg p-2 mt-1 text-slate-950 dark:text-white"
                      placeholder="Category"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">{language === 'SW' ? 'Chapa / Kampuni' : 'Brand / Manufacturer'}</label>
                    <input
                      type="text"
                      value={pBrand}
                      onChange={(e) => setPBrand(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-250 dark:border-slate-800 rounded-lg p-2 mt-1 text-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">{language === 'SW' ? 'Kizio cha Kipimo (Unit)' : 'Measuring Unit (Unit)'}</label>
                    <input
                      type="text"
                      value={pUnit}
                      onChange={(e) => setPUnit(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-250 dark:border-slate-800 rounded-lg p-2 mt-1 text-slate-955 dark:text-white"
                      placeholder="E.g. Pcs, Box, Kg, Liter"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">
                      {language === 'SW' ? 'Bei ya Kununulia (TZS) *' : `${t.costPrice} (TZS) *`}
                    </label>
                    <input
                      type="number"
                      required
                      value={pCost || ''}
                      onChange={(e) => setPCost(Number(e.target.value))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-250 dark:border-slate-800 rounded-lg p-2 mt-1 text-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">
                      {language === 'SW' ? 'Bei ya Kuuzia (TZS) *' : `${t.sellingPrice} (TZS) *`}
                    </label>
                    <input
                      type="number"
                      required
                      value={pSell || ''}
                      onChange={(e) => setPSell(Number(e.target.value))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-250 dark:border-slate-800 rounded-lg p-2 mt-1 text-slate-955 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">
                      {language === 'SW' ? 'Bei ya Jumla (TZS)' : `${t.wholesalePrice} (TZS)`}
                    </label>
                    <input
                      type="number"
                      value={pWholesale || ''}
                      onChange={(e) => setPWholesale(Number(e.target.value))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-250 dark:border-slate-800 rounded-lg p-2 mt-1 text-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">{language === 'SW' ? 'Kiwango cha Kodi VAT (%)' : 'VAT Rate (%)'}</label>
                    <input
                      type="number"
                      value={pTax}
                      onChange={(e) => setPTax(Number(e.target.value))}
                      className="w-full border border-slate-250 dark:border-slate-800 rounded-lg p-2 bg-slate-50 dark:bg-slate-900 mt-1 text-slate-950 dark:text-white"
                    />
                  </div>
                  {!editProduct && (
                    <div>
                      <label className="font-bold text-slate-600 dark:text-slate-400">
                        {language === 'SW' ? 'Stoki ya Kuanzia *' : 'Opening Stock Quantity *'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={pQty}
                        onChange={(e) => setPQty(Math.max(0, Number(e.target.value)))}
                        className="w-full border border-slate-250 dark:border-slate-800 rounded-lg p-2 bg-slate-50 dark:bg-slate-900 mt-1 text-slate-950 dark:text-white"
                      />
                    </div>
                  )}
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">
                      {language === 'SW' ? 'Tahadhari ya Kiwango Chini *' : `${t.reorder} (alert boundary) *`}
                    </label>
                    <input
                      type="number"
                      required
                      value={pReorder || ''}
                      onChange={(e) => setPReorder(Number(e.target.value))}
                      className="w-full border border-slate-250 dark:border-slate-800 rounded-lg p-2 bg-slate-50 dark:bg-slate-900 mt-1 text-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-[#b45309] dark:text-slate-400">{language === 'SW' ? 'Tarehe ya Kuharibika (N/A kama haiharibiki)' : 'Expiry Date (N/A if non-perishable)'}</label>
                    <input
                      type="date"
                      value={pExpiry}
                      onChange={(e) => setPExpiry(e.target.value)}
                      className="w-full border border-amber-300 rounded-lg p-2 mt-1 bg-amber-50/10 text-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">{language === 'SW' ? 'Namba ya Kundi (Batch)' : 'Batch Number'}</label>
                    <input
                      type="text"
                      value={pBatch}
                      onChange={(e) => setPBatch(e.target.value)}
                      className="w-full border border-slate-250 dark:border-slate-800 rounded-lg p-2 bg-slate-50 dark:bg-slate-900 mt-1 text-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">{language === 'SW' ? 'Msimbo wa Serial' : 'Serial Code'}</label>
                    <input
                      type="text"
                      value={pSerial}
                      onChange={(e) => setPSerial(e.target.value)}
                      className="w-full border border-slate-250 dark:border-slate-800 rounded-lg p-2 bg-slate-50 dark:bg-slate-900 mt-1 text-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">Specification Color</label>
                    <input
                      type="text"
                      value={pColor}
                      onChange={(e) => setPColor(e.target.value)}
                      className="w-full border border-slate-250 dark:border-slate-800 rounded-lg p-2 bg-slate-50 dark:bg-slate-900 mt-1 text-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-400">Specification Size</label>
                    <input
                      type="text"
                      value={pSize}
                      onChange={(e) => setPSize(e.target.value)}
                      className="w-full border border-slate-250 dark:border-slate-800 rounded-lg p-2 bg-slate-50 dark:bg-slate-900 mt-1 text-slate-950 dark:text-white"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold uppercase py-3 rounded-lg shadow-md hover:shadow-lg transition-all leading-none cursor-pointer"
                    >
                      {language === 'SW' ? 'Hifadhi Maelezo Stoki' : 'Save Specifications Spec'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Products Catalog Table Grid (HIGHLY POLISHED AESTHETIC ARRAY) */}
            {products.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-14 text-center text-slate-400 bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
                <Package className="h-10 w-10 text-slate-300 mb-2" />
                <span className="font-extrabold text-xs uppercase text-slate-500 tracking-wider">
                  {language === 'SW' ? 'HAKUNA DATA' : t.noData}
                </span>
                <p className="text-xs text-slate-400 mt-1">
                  {language === 'SW' ? 'Bado hujasajili bidhaa yoyote katika tawi hili. Bofya kikokotoo hapo juu kupakia data.' : t.noDataDesc}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto bg-white dark:bg-slate-955 rounded-xl border border-slate-205 dark:border-slate-800 shadow-sm">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/50 dark:bg-slate-900/60 font-extrabold text-[10px] text-slate-450 uppercase border-b border-slate-100 dark:border-slate-800/80 tracking-widest text-left">
                      {invColCtrl.isVisible('product') && <th className="p-3.5 pl-4">{language === 'SW' ? 'Bidhaa' : 'Product Information'}</th>}
                      {invColCtrl.isVisible('sku') && <th className="p-3.5">SKU / Barcode</th>}
                      {invColCtrl.isVisible('category') && <th className="p-3.5 text-center">{language === 'SW' ? 'Kundi' : 'Category'}</th>}
                      {invColCtrl.isVisible('cost') && <th className="p-3.5 text-right">{language === 'SW' ? 'Gharama ya Ununuzi' : 'Cost (TZS)'}</th>}
                      {invColCtrl.isVisible('selling') && <th className="p-3.5 text-right">{language === 'SW' ? 'Bei ya Kuuzia' : 'Selling Price'}</th>}
                      {invColCtrl.isVisible('stock') && <th className="p-3.5 text-right pr-4">{language === 'SW' ? 'Kiasi Kilichopo' : 'Active Stock'}</th>}
                      {invColCtrl.isVisible('actions') && <th className="p-3.5 text-center">{language === 'SW' ? 'Kitendo cha Kufuta/Kuhariri' : 'Control Actions'}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                    {products
                      .filter((p) => {
                        const bQty = p.branchStock[currentBranch] ?? 0;
                        if (catalogFilterMode === 'low-stock' && bQty > p.reorderLevel) return false;
                        if (catalogFilterMode === 'expiry-alert') {
                          const expStatus = getProductExpiryStatus(p.expiryDate).status;
                          if (expStatus !== 'expired' && expStatus !== 'expiring-soon') return false;
                        }
                        if (!catalogSearch) return true;
                        const term = catalogSearch.toLowerCase().trim();
                        return (
                          p.name.toLowerCase().includes(term) || 
                          p.sku.toLowerCase().includes(term) || 
                          p.category.toLowerCase().includes(term) ||
                          (p.brand && p.brand.toLowerCase().includes(term)) ||
                          (p.batchNumber && p.batchNumber.toLowerCase().includes(term))
                        );
                      })
                      .map((p) => {
                        const bQty = p.branchStock[currentBranch] ?? 0;
                        const isLow = bQty <= p.reorderLevel;
                        const isOut = bQty <= 0;
                        const expiryInfo = getProductExpiryStatus(p.expiryDate);

                        // Visual product category/photo block preview
                        const hasImg = p.images && p.images.length > 0 && p.images[0];
                        const categoryColor = 
                          p.category.toLowerCase().includes('flour') ? 'from-amber-450 to-amber-600 text-amber-900' :
                          p.category.toLowerCase().includes('bever') ? 'from-sky-455 to-sky-600 text-sky-900' :
                          p.category.toLowerCase().includes('footwear') || p.category.toLowerCase().includes('clothes') ? 'from-emerald-450 to-emerald-600 text-emerald-950' :
                          'from-slate-400 to-slate-500 text-slate-905';

                        return (
                          <tr 
                            key={p.id}
                            className={`hover:bg-slate-50/40 dark:hover:bg-slate-900/10 transition-all text-xs group ${
                              isOut 
                                ? 'bg-red-50/10 dark:bg-red-950/5' 
                                : isLow 
                                  ? 'bg-amber-50/10 dark:bg-amber-950/5' 
                                  : ''
                            }`}
                          >
                            
                            {/* Product Name & Avatar Info Column */}
                            <td className="p-3.5 pl-4 flex items-center gap-3">
                              <div className="shrink-0">
                                {hasImg ? (
                                  <div className="h-10 w-10 border border-slate-205 dark:border-slate-800 rounded-lg p-0.5 bg-white overflow-hidden shadow-xs">
                                    <img 
                                      src={p.images[0]} 
                                      className="h-full w-full object-contain rounded-md" 
                                      alt={p.name}
                                      referrerPolicy="no-referrer" 
                                    />
                                  </div>
                                ) : (
                                  <div className={`h-10 w-10 rounded-lg bg-gradient-to-tr ${categoryColor} flex flex-col items-center justify-center font-bold font-mono text-[10px] text-white p-0.5 shadow-xs uppercase shrink-0`}>
                                    <span>{p.category.slice(0, 2)}</span>
                                    <span className="text-[7.5px] font-black opacity-80 leading-none">{p.unit || 'pcs'}</span>
                                  </div>
                                )}
                              </div>
                              
                              <div className="flex flex-col gap-0.5 min-w-0 max-w-[190px] md:max-w-[260px]">
                                <strong className="font-extrabold text-slate-900 dark:text-slate-100 truncate block text-[12.5px] tracking-tight hover:text-indigo-650 transition-colors">
                                  {p.name}
                                </strong>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {p.brand && (
                                    <span className="text-[9.5px] font-semibold text-slate-450 dark:text-slate-400">
                                      {p.brand}
                                    </span>
                                  )}
                                  {p.batchNumber && (
                                    <span className="text-[9px] text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.2 rounded font-mono font-bold">
                                      Batch: {p.batchNumber}
                                    </span>
                                  )}
                                  {expiryInfo.status !== 'none' && (
                                    <span
                                      className={`text-[9px] px-1.5 py-0.2 rounded font-bold border ${
                                        expiryInfo.status === 'expired'
                                          ? 'bg-rose-100 text-rose-800 border-rose-300'
                                          : expiryInfo.status === 'expiring-soon'
                                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      }`}
                                    >
                                      {expiryInfo.badgeLabel}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>

                            {/* SKU Column */}
                            {invColCtrl.isVisible('sku') && (
                              <td className="p-3.5">
                                <div className="font-mono text-[11px] text-slate-805 dark:text-slate-305">
                                  <span className="font-black bg-slate-50 dark:bg-slate-900 border dark:border-slate-800/80 rounded px-1.5 py-0.5 scale-95 select-all">
                                    {p.sku}
                                  </span>
                                  {p.barcode && p.barcode !== p.sku && (
                                    <span className="text-[9.5px] text-slate-450 block mt-1">
                                      BC: {p.barcode}
                                    </span>
                                  )}
                                </div>
                              </td>
                            )}

                            {/* Category Badge Column */}
                            {invColCtrl.isVisible('category') && (
                              <td className="p-3.5 text-center">
                                <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border dark:border-slate-800 font-extrabold text-[9.5px] rounded-full uppercase tracking-wide">
                                  {p.category}
                                </span>
                              </td>
                            )}

                            {/* Cost Price Column */}
                            {invColCtrl.isVisible('cost') && (
                              <td className="p-3.5 text-right pr-5 font-mono text-slate-500">
                                TZS {p.costPrice.toLocaleString()}
                              </td>
                            )}

                            {/* Selling Price Column */}
                            {invColCtrl.isVisible('selling') && (
                              <td className="p-3.5 text-right pr-5 font-mono font-black text-indigo-600 dark:text-indigo-405 text-[12px]">
                                TZS {p.sellingPrice.toLocaleString()}
                              </td>
                            )}

                            {/* Quantity Level Indicator Column */}
                            {invColCtrl.isVisible('stock') && (
                              <td className="p-3.5 text-right pr-6">
                                <div className="inline-flex flex-col items-end">
                                  <strong className={`font-mono text-[13px] font-black ${
                                    isOut 
                                      ? 'text-red-650' 
                                      : isLow 
                                        ? 'text-amber-600 animate-pulse' 
                                        : 'text-slate-900 dark:text-white'
                                  }`}>
                                    {bQty} {p.unit || 'pcs'}
                                  </strong>
                                  <span className="text-[9px] text-slate-450 block scale-95 mt-0.5 leading-none font-mono">
                                    {language === 'SW' ? 'Kiwango chini' : 'Alert limit'}: {p.reorderLevel}
                                  </span>
                                </div>
                              </td>
                            )}

                            {/* Standardized Actions (Explicit Delete & Edit label button blocks) */}
                            <td className="p-3.5 font-bold">
                              <div className="flex items-center justify-center gap-2">
                                
                                <button 
                                  type="button"
                                  onClick={() => openQRGenerator({ type: 'product', product: p })}
                                  className="px-2 py-1 bg-blue-50 dark:bg-blue-950/20 text-blue-600 dark:text-blue-400 hover:bg-blue-600 hover:text-white dark:hover:bg-blue-600 rounded-md font-bold text-[10px] uppercase flex items-center gap-1 cursor-pointer transition-all active:scale-95 border border-blue-200/20"
                                  title={language === 'SW' ? 'Tengeneza QR Code na lebo ya rafu kwa bidhaa hii' : 'Generate QR Code & Shelf Label for this product'}
                                >
                                  <QrCode className="h-3 w-3 shrink-0" />
                                  <span>QR</span>
                                </button>

                                <button 
                                  type="button"
                                  onClick={() => handleEditClick(p)} 
                                  className="px-2 py-1 bg-indigo-50 dark:bg-indigo-950/20 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-650 hover:text-white dark:hover:bg-indigo-600 rounded-md font-bold text-[10px] uppercase flex items-center gap-1 cursor-pointer transition-all active:scale-95 border border-indigo-200/20"
                                  title={language === 'SW' ? 'Badili maelezo ya bidhaa hii' : 'Edit specifications'}
                                >
                                  <Edit2 className="h-3 w-3 shrink-0" />
                                  <span>{language === 'SW' ? 'Hariri' : 'Edit'}</span>
                                </button>

                                <button 
                                  type="button"
                                  onClick={() => handleDeleteClick(p)} 
                                  className="px-2 py-1 bg-rose-50 dark:bg-rose-950/20 text-rose-600 dark:text-rose-455 hover:bg-rose-600 hover:text-white dark:hover:bg-rose-650 rounded-md font-bold text-[10px] uppercase flex items-center gap-1 cursor-pointer transition-all active:scale-95 border border-rose-200/20"
                                  title={language === 'SW' ? 'Futa na ondoa bidhaa hii kutoka stoki' : 'Delete and remove product from catalog'}
                                >
                                  <Trash2 className="h-3 w-3 shrink-0" />
                                  <span>{language === 'SW' ? 'Futa' : 'Delete'}</span>
                                </button>

                              </div>
                            </td>

                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}

          </div>
        );
      })()}

      {/* Manual Damaged / Adjustments form UI */}
      {activeSubTab === 'audit' && (
        <div className="max-w-2xl bg-white dark:bg-slate-950 rounded-xl border shadow p-6 space-y-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-5 w-5 text-indigo-650" />
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase leading-none">Declare Defectives / Manual Deviation write-off</h3>
          </div>
          <p className="text-xs text-slate-400">Manual adjustments will deduct items from current branch context stock registries without recording Pos sales revenue, automatically appending secure log details and triggers.</p>

          <form onSubmit={handleUpdateAdjustments} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-slate-600">Selected Product</label>
                <select
                  value={selectedProductAdj}
                  onChange={(e) => setSelectedProductAdj(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border rounded-lg p-2.5 mt-1 focus:outline-none"
                  required
                >
                  <option value="">Select SKU...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} (My Stock: {p.branchStock[currentBranch] ?? 0})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-600">Adjustment Action Type</label>
                <div className="flex gap-2 mt-1">
                  {(['Damaged', 'Returned'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setAdjustType(type)}
                      className={`flex-1 py-2 rounded-lg border font-bold text-center ${
                        adjustType === type
                          ? 'bg-rose-50 border-rose-400 text-rose-900 dark:bg-rose-950/20'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      {type === 'Damaged' ? 'Damage write-off (-)' : 'Customer Return (+)'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-600">Quantity (pcs)</label>
              <input
                type="number"
                value={adjustQty || ''}
                onChange={(e) => setAdjustQty(Number(e.target.value))}
                className="w-full md:w-48 bg-slate-50 dark:bg-slate-900 border rounded-lg p-2 mt-1 focus:outline-none"
                placeholder="E.g. 5"
                required
              />
            </div>

            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-black py-2.5 px-6 rounded-lg leading-none shadow"
            >
              Commit Ledger Adjustment
            </button>
          </form>
        </div>
      )}

      {/* Multi-Branch Stock transfers UI */}
      {activeSubTab === 'transfer' && (
        <div className="max-w-3xl bg-white dark:bg-slate-950 rounded-xl border shadow p-6 space-y-5">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-indigo-600" />
            <h3 className="font-extrabold text-sm text-slate-800 dark:text-white uppercase leading-none">Inter-Branch Stock Distribution Panel</h3>
          </div>
          
          <form onSubmit={handleCreateTransfer} className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs items-end">
            <div>
              <label className="font-bold text-slate-600">Select Item</label>
              <select
                value={transferProduct}
                onChange={(e) => setTransferProduct(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-900 border rounded-lg p-2 py-2.5 mt-1 focus:outline-none"
                required
              >
                <option value="">Select Item SKU...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} [GL: {p.quantity}]</option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-bold text-slate-600">{t.from}</label>
              <select
                value={transferFrom}
                onChange={(e) => setTransferFrom(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-900 border rounded-lg p-2 py-2.5 mt-1"
                required
              >
                <option value="">Origin Branch...</option>
                <option value="branch-main">HQ / Main Branch</option>
                {branches.filter((b) => b.id !== 'branch-main').map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-bold text-slate-600">{t.to}</label>
              <select
                value={transferTo}
                onChange={(e) => setTransferTo(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-900 border rounded-lg p-2 py-2.5 mt-1"
                required
              >
                <option value="">Destination Branch...</option>
                <option value="branch-main">HQ / Main Branch</option>
                {branches.filter((b) => b.id !== 'branch-main').map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-bold text-slate-600">Units Trsf</label>
              <input
                type="number"
                value={transferQty || ''}
                onChange={(e) => setTransferQty(Number(e.target.value))}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 p-2.5 rounded-lg focus:outline-none mt-1"
                placeholder="Qty..."
                required
              />
            </div>

            <div className="md:col-span-4 flex justify-end">
              <button
                type="submit"
                className="bg-indigo-650 hover:bg-indigo-700 text-white font-black py-2.5 px-6 rounded-lg leading-none shadow"
              >
                Authorize Secure Branch Transfer Transfer
              </button>
            </div>
          </form>

          {/* Transfers Activity logs */}
          <div className="space-y-2 border-t pt-4">
            <h4 className="font-black text-xs text-slate-500 uppercase">Recent Branch Transfers Log</h4>
            {transfers.length === 0 ? (
              <p className="text-xs text-slate-400">No stock distributions recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {transfers.map((tr) => (
                  <div key={tr.id} className="p-3 bg-slate-50 dark:bg-slate-950 rounded-lg border flex justify-between items-center text-xs">
                    <div>
                      <span className="font-black text-slate-800 dark:text-slate-100">{tr.productName}</span>
                      <p className="text-[10px] text-slate-400 mt-0.5">Moved {tr.quantity} pcs from {tr.fromBranchId === 'branch-main' ? 'HQ' : 'Branch ID'} to {tr.toBranchId === 'branch-main' ? 'HQ' : 'Branch ID'} on {tr.date}</p>
                    </div>
                    <span className="px-2 py-0.5 bg-green-100 text-green-900 text-[9px] rounded font-mono font-black">COMPLETED</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {productToDelete && (
        <div id="delete-confirm-modal" className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 max-w-sm w-full space-y-4 animate-fade-in text-xs text-slate-850 dark:text-slate-100">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-455">
              <div className="p-2 bg-rose-50 dark:bg-rose-950/30 rounded-xl">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h4 className="font-extrabold text-sm uppercase tracking-tight">
                  {language === 'SW' ? 'Futa Bidhaa?' : 'Delete Product?'}
                </h4>
                <p className="text-[10px] text-slate-400">
                  {language === 'SW' ? 'Huwezi kurejesha bidhaa hii' : 'This action is irreversible.'}
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[10px] text-slate-400 font-extrabold block uppercase tracking-wide">
                {language === 'SW' ? 'Maelezo ya Bidhaa:' : 'Product Spec Info:'}
              </span>
              <strong className="text-sm font-black text-slate-950 dark:text-white block">
                {productToDelete.name}
              </strong>
              <div className="flex justify-between text-[11px] font-mono text-slate-500 pt-1 border-t dark:border-slate-800 mt-1">
                <span>SKU/Code:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">{productToDelete.sku}</span>
              </div>
            </div>

            <p className="text-[11.5px] leading-relaxed text-slate-500">
              {language === 'SW' 
                ? `Je, una uhakika unataka kufuta kabisa mchezo huu wa bidhaa kwenye mfumo wa stoki?` 
                : `Are you absolutely sure you want to permanently delete this product from active stock databases?`}
            </p>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setProductToDelete(null)}
                className="flex-1 py-2.5 text-center bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-extrabold rounded-xl transition-all cursor-pointer"
              >
                {language === 'SW' ? 'Ghairi' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={confirmDeleteProduct}
                className="flex-1 py-2.5 text-center bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-xl shadow-md hover:shadow transition-all cursor-pointer"
              >
                {language === 'SW' ? 'Ndio, Futa!' : 'Yes, Delete!'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real Hardware Camera Barcode & QR Scanner Modal */}
      <CameraBarcodeScannerModal
        isOpen={showCameraScanner}
        onClose={() => setShowCameraScanner(false)}
        onScan={handleInventoryScan}
        language={language}
        mode="product"
        title={
          scannerContext === 'form-barcode'
            ? (language === 'SW' ? 'Soma Msimbo wa Bidhaa kwa Kamera' : 'Scan Product Barcode to Form')
            : (language === 'SW' ? 'Kichanganuzi cha Msimbo cha Stoki (Inventory)' : 'Inventory Barcode Camera Scanner')
        }
        subtitle={
          scannerContext === 'form-barcode'
            ? (language === 'SW' ? 'Lenga msimbo wa bidhaa kujaza namba ya barcode kiotomatiki' : 'Scan product barcode to automatically populate barcode field')
            : (language === 'SW' ? 'Lenga msimbo wowote wa bidhaa kuipata au kuongeza mpya kwenye stoki' : 'Scan any product barcode to locate or register into stock')
        }
        suggestedItems={products.slice(0, 4).map(p => ({
          label: p.name,
          code: p.barcode || p.sku,
          type: 'product' as const
        }))}
      />

    </div>
  );
}
