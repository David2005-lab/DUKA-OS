/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { 
  Barcode, 
  Search, 
  ShoppingCart, 
  Trash2, 
  Plus, 
  Minus, 
  Percent, 
  CheckCircle2, 
  Printer, 
  CircleDot, 
  ArrowLeft,
  Coffee,
  Coins,
  History,
  Send,
  X,
  FileText,
  QrCode,
  Camera,
  ShieldCheck,
  Calculator,
  Bluetooth,
  Package,
  AlertTriangle,
  ClipboardList,
  RefreshCw,
  MessageSquareText,
  XCircle,
  CheckSquare,
  Phone,
  User,
  Pill,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { Product, POSOrder, Transaction, Invoice } from '../types';
import { db } from '../db';
import { translations } from '../translations';
import { printElement } from '../utils/print';
import CameraBarcodeScannerModal from './CameraBarcodeScannerModal';
import InvoiceVerificationModal from './InvoiceVerificationModal';
import ZReportModal from './ZReportModal';
import { openQRGenerator, buildReceiptQrPayload, parseScannedQrPayload } from '../utils/qrUtils';
import { formatWhatsAppDisplay, isValidWhatsAppNumber } from '../utils/phone';
import {
  UnifiedStaffMember,
  getAllUnifiedStaff,
  openStaffRolesDirectory
} from '../utils/staffDirectory';
import TableColumnToggle, { TableColumnDef, useColumnVisibility } from './TableColumnToggle';
import {
  ThermalPaperWidth,
  isBluetoothSupported,
  getPairedPrinterName,
  getPrinterPaperWidth,
  setPrinterPaperWidth,
  connectBluetoothPrinter,
  printPosReceiptThermal
} from '../utils/bluetoothPrinter';
import {
  firebaseAuth,
  computePublicStoreId,
  getSavedPublicStoreId,
  fetchPublicStoreOrders,
  subscribeToPublicStoreOrders,
  updatePublicStoreOrderStatus,
  PublicStoreOrder,
  PublicOrderStatus
} from '../utils/firebaseSync';
import {
  downloadOrderA4Pdf,
  getOrderStatusMeta,
  printOrderThermalSlip
} from '../utils/orderDocumentPrint';

const DOSAGE_PRESETS_SW = [
  '1×3 baada ya chakula',
  '1×2 asubuhi & jioni',
  '1×1 usiku',
  'Kabla ya chakula',
  'Kwa siku 5',
  'Kwa siku 7'
];

const DOSAGE_PRESETS_EN = [
  '1×3 after meals',
  '1×2 morning & night',
  '1×1 at bedtime',
  'Before meals',
  'For 5 days',
  'For 7 days'
];

const getExpiryStatus = (expiryDate?: string): 'expired' | 'soon' | 'ok' => {
  if (!expiryDate || !expiryDate.trim()) return 'ok';
  const exp = new Date(expiryDate);
  if (Number.isNaN(exp.getTime())) return 'ok';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  exp.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'expired';
  if (diffDays <= 30) return 'soon';
  return 'ok';
};

interface POSProps {
  language: 'EN' | 'SW';
  currentBranch: string;
  userEmail: string;
}

const getProductThumbUrl = (p: Product): string => {
  if (Array.isArray(p.images)) {
    const found = p.images.find((img) => typeof img === 'string' && img.trim().length > 0);
    if (found) return found.trim();
  }
  const extra = p as Product & { imageUrl?: string; photoUrl?: string; image?: string };
  for (const cand of [extra.imageUrl, extra.photoUrl, extra.image]) {
    if (typeof cand === 'string' && cand.trim().length > 0) {
      return cand.trim();
    }
  }
  return '';
};

export default function POS({ language, currentBranch, userEmail }: POSProps) {
  const t = translations[language];

  // States
  const [products, setProducts] = useState<Product[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [failedThumbKeys, setFailedThumbKeys] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState('');

  // WhatsApp states for POS completion receipts
  const [isWhatsAppPosOpen, setIsWhatsAppPosOpen] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [whatsappFormat, setWhatsappFormat] = useState<'pdf' | 'summary'>('pdf');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [isPharmacyMode, setIsPharmacyMode] = useState<boolean>(() => Boolean(db.getProfile()?.pharmacyMode));
  const [patientName, setPatientName] = useState('');
  const [prescriberName, setPrescriberName] = useState('');
  const [prescriptionRef, setPrescriptionRef] = useState('');
  const [showRxDetails, setShowRxDetails] = useState(false);
  const [expiredWarningItems, setExpiredWarningItems] = useState<string[] | null>(null);
  const [cart, setCart] = useState<{ product: Product; quantity: number; discount: number; isUnlisted?: boolean; unlistedDetails?: string; dosageNote?: string }[]>([]);
  const [mobilePosTab, setMobilePosTab] = useState<'catalog' | 'cart'>('catalog');
  const [isUnlistedModalOpen, setIsUnlistedModalOpen] = useState(false);
  const [unlistedName, setUnlistedName] = useState('');
  const [unlistedDetails, setUnlistedDetails] = useState('');
  const [unlistedPrice, setUnlistedPrice] = useState('');
  const [unlistedQty, setUnlistedQty] = useState('1');
  const [unlistedUnit, setUnlistedUnit] = useState('pcs');
  const [taxRate, setTaxRate] = useState(18); // Default 18% VAT
  const [globalDiscount, setGlobalDiscount] = useState(0); // overall flat discount
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [splitPayment, setSplitPayment] = useState(false);
  const [splitAmounts, setSplitAmounts] = useState({ Cash: 0, Card: 0, Mobile: 0 });
  const [amountPaid, setAmountPaid] = useState('');
  const [heldCarts, setHeldCarts] = useState<POSOrder[]>(() => {
    try {
      const saved = localStorage.getItem(`SmartERP_HeldCarts_${currentBranch}`);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [isHeldCartsModalOpen, setIsHeldCartsModalOpen] = useState(false);
  const [pricingMode, setPricingMode] = useState<'Retail' | 'Wholesale'>(() => {
    return (localStorage.getItem('SmartERP_POSPricingMode') as 'Retail' | 'Wholesale') || 'Retail';
  });
  const [posSection, setPosSection] = useState<'terminal' | 'orders' | 'history'>(() => {
    try {
      const p = new URLSearchParams(window.location.search).get('posSection');
      if (p === 'orders' || p === 'history') return p;
    } catch {
      // ignore
    }
    return 'terminal';
  });
  const [linkedOnlineOrder, setLinkedOnlineOrder] = useState<PublicStoreOrder | null>(null);
  const [posCloudOrders, setPosCloudOrders] = useState<PublicStoreOrder[]>([]);
  const [posLocalOrders, setPosLocalOrders] = useState<PublicStoreOrder[]>([]);
  const [posOrdersLoading, setPosOrdersLoading] = useState(false);
  const [posOrdersSearch, setPosOrdersSearch] = useState('');
  const [posOrdersStatusFilter, setPosOrdersStatusFilter] = useState<'All' | PublicOrderStatus>('All');
  const [posOrderCommentDrafts, setPosOrderCommentDrafts] = useState<Record<string, string>>({});
  const [updatingPosOrderId, setUpdatingPosOrderId] = useState<string | null>(null);
  const [downloadingOrderPdfId, setDownloadingOrderPdfId] = useState<string | null>(null);
  const posHistoryCols: TableColumnDef[] = [
    { id: 'ref', label: 'Ref ID', pinned: true },
    { id: 'date', label: 'Date', defaultVisibleMobile: true },
    { id: 'desc', label: 'Description', defaultVisibleMobile: false },
    { id: 'cashier', label: 'Cashier & Shift', defaultVisibleMobile: false },
    { id: 'amount', label: 'Amount Paid', defaultVisibleMobile: true },
    { id: 'qr', label: 'QR / Label', defaultVisibleMobile: false }
  ];
  const posColCtrl = useColumnVisibility('pos_sales_history', posHistoryCols);
  const [completedOrder, setCompletedOrder] = useState<{ 
    orderId: string; 
    subTotal: number; 
    taxAmount?: number;
    totalDiscount?: number;
    grandTotal: number; 
    timestamp: string; 
    invoiceNumber: string; 
    cashierName?: string; 
    shiftName?: string;
    paymentMethod?: string;
    cashReceived?: number;
    changeDue?: number;
    patientName?: string;
    prescriberName?: string;
    prescriptionRef?: string;
    items?: { product: Product; quantity: number; discount: number; isUnlisted?: boolean; unlistedDetails?: string; dosageNote?: string }[];
  } | null>(null);

  const [btPrinterName, setBtPrinterName] = useState<string | null>(() => getPairedPrinterName());
  const [paperWidth, setPaperWidthState] = useState<ThermalPaperWidth>(() => getPrinterPaperWidth());
  const [btBusy, setBtBusy] = useState(false);

  const [registeredStaff, setRegisteredStaff] = useState<UnifiedStaffMember[]>(() =>
    getAllUnifiedStaff()
  );
  const [activeCashier, setActiveCashier] = useState(() => {
    const saved = localStorage.getItem('SmartERP_ActiveOperator');
    if (saved && saved.trim()) return saved.trim();
    return getAllUnifiedStaff()[0]?.name || '';
  });
  const [activeShift, setActiveShift] = useState(() => localStorage.getItem('SmartERP_ActiveShift') || 'Morning Shift');
  const [receiptFooter, setReceiptFooter] = useState(() => {
    return localStorage.getItem('SmartERP_POSReceiptFooter') || 'No refunds or returns accepted without original printed purchase receipt. Thank you!';
  });

  // Camera Barcode/QR Scanner and Invoice Verification States
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<'all' | 'product' | 'invoice'>('all');
  const [isContinuousScan, setIsContinuousScan] = useState<boolean>(() => {
    try {
      return localStorage.getItem('DukaOS_POSContinuousScan') === '1';
    } catch {
      return false;
    }
  });
  const [lastScannedLabel, setLastScannedLabel] = useState<string | null>(null);
  const [continuousScanCount, setContinuousScanCount] = useState(0);
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);
  const [verifiedInvoice, setVerifiedInvoice] = useState<Invoice | null>(null);
  const [verifiedCode, setVerifiedCode] = useState('');
  const [scanToast, setScanToast] = useState<{ message: string; type: 'success' | 'info' | 'warning' } | null>(null);
  const [isZReportOpen, setIsZReportOpen] = useState(false);

  useEffect(() => {
    const syncPrinter = () => {
      setBtPrinterName(getPairedPrinterName());
      setPaperWidthState(getPrinterPaperWidth());
    };
    window.addEventListener('bluetooth-printer-status', syncPrinter);
    return () => window.removeEventListener('bluetooth-printer-status', syncPrinter);
  }, []);

  useEffect(() => {
    localStorage.setItem('SmartERP_POSReceiptFooter', receiptFooter);
  }, [receiptFooter]);

  useEffect(() => {
    localStorage.setItem('SmartERP_POSPricingMode', pricingMode);
  }, [pricingMode]);

  useEffect(() => {
    const handleStorageChange = () => {
      const freshStaff = getAllUnifiedStaff();
      setRegisteredStaff(freshStaff);
      const savedOp = localStorage.getItem('SmartERP_ActiveOperator');
      setActiveCashier(savedOp && savedOp.trim() ? savedOp.trim() : freshStaff[0]?.name || '');
      setActiveShift(localStorage.getItem('SmartERP_ActiveShift') || 'Morning Shift');
      setIsPharmacyMode(Boolean(db.getProfile()?.pharmacyMode));
    };
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('db-update', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('db-update', handleStorageChange);
    };
  }, []);

  useEffect(() => {
    if (completedOrder) {
      const qrUrl = `${window.location.origin}/verify?type=receipt&id=${completedOrder.orderId}&invoice=${completedOrder.invoiceNumber}&amount=${completedOrder.grandTotal}&date=${encodeURIComponent(completedOrder.timestamp)}`;
      db.addQRLog({
        transactionId: completedOrder.orderId,
        invoiceNumber: completedOrder.invoiceNumber,
        type: 'receipt',
        url: qrUrl,
        generatedBy: activeCashier || userEmail || 'POS Cashier'
      });
    }
  }, [completedOrder, activeCashier, userEmail]);

  // Load products, held carts & live sales transactions
  const loadPOSData = () => {
    const freshProducts = db.getProducts();
    const freshStaff = getAllUnifiedStaff();
    setProducts(freshProducts);
    setTransactions(db.getTransactions());
    setHeldCarts(loadHeldCarts());
    setRegisteredStaff(freshStaff);
    setIsPharmacyMode(Boolean(db.getProfile()?.pharmacyMode));
    setCart((prevCart) =>
      prevCart.map((item) => {
        const latestProd = freshProducts.find((p) => p.id === item.product.id);
        return latestProd ? { ...item, product: latestProd } : item;
      })
    );
  };

  const readLocalKioskOrdersForBranch = (branchKey: string): PublicStoreOrder[] => {
    try {
      const raw = localStorage.getItem(`DukaOS_LocalKioskOrders_${branchKey || 'branch-main'}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as PublicStoreOrder[]) : [];
    } catch {
      return [];
    }
  };

  const writeLocalKioskOrdersForBranch = (branchKey: string, list: PublicStoreOrder[]) => {
    try {
      localStorage.setItem(
        `DukaOS_LocalKioskOrders_${branchKey || 'branch-main'}`,
        JSON.stringify(list.slice(0, 120))
      );
    } catch {
      // ignore storage quota errors
    }
  };

  const loadPosCustomerOrders = async (branchKey = currentBranch) => {
    setPosLocalOrders(readLocalKioskOrdersForBranch(branchKey));
    const storeIdForBranch = firebaseAuth.currentUser?.uid
      ? computePublicStoreId(firebaseAuth.currentUser.uid, branchKey)
      : getSavedPublicStoreId(branchKey);

    if (!storeIdForBranch || !firebaseAuth.currentUser?.emailVerified) {
      setPosCloudOrders([]);
      return;
    }

    setPosOrdersLoading(true);
    try {
      const list = await fetchPublicStoreOrders(storeIdForBranch);
      setPosCloudOrders(list);
    } catch {
      // keep existing orders if offline
    } finally {
      setPosOrdersLoading(false);
    }
  };

  const loadOrderIntoPOSCart = (ord: PublicStoreOrder) => {
    const liveProducts = db.getProducts();
    const mappedItems: {
      product: Product;
      quantity: number;
      discount: number;
      isUnlisted?: boolean;
      unlistedDetails?: string;
    }[] = [];
    const adjustedNames: string[] = [];

    for (const item of ord.items) {
      const match =
        liveProducts.find(p => p.id === item.id) ||
        (item.sku
          ? liveProducts.find(p => p.sku && p.sku.toLowerCase() === item.sku.toLowerCase())
          : undefined) ||
        liveProducts.find(p => p.name.trim().toLowerCase() === item.name.trim().toLowerCase());

      if (match) {
        const availableStock = match.branchStock[currentBranch] ?? match.quantity ?? 0;
        if (availableStock > 0) {
          const finalQty = Math.min(Math.max(1, item.quantity), availableStock);
          if (finalQty < item.quantity) {
            adjustedNames.push(`${match.name} (${finalQty}/${item.quantity})`);
          }
          mappedItems.push({
            product: match,
            quantity: finalQty,
            discount: 0
          });
          continue;
        }
      }

      // Fallback custom line item so seller can still complete payment cleanly
      const fallbackProd: Product = {
        id: item.id || `ord-item-${Date.now()}-${mappedItems.length}`,
        name: item.name,
        description: `Oda #${ord.orderNumber}`,
        images: item.imageUrl ? [item.imageUrl] : [],
        videos: [],
        sku: item.sku || ord.orderNumber,
        barcode: '',
        qrCode: '',
        category: language === 'SW' ? 'Oda ya Mtandaoni' : 'Customer Order',
        brand: '',
        supplierId: '',
        manufacturer: '',
        serialNumber: '',
        batchNumber: '',
        expiryDate: '',
        costPrice: 0,
        sellingPrice: Math.max(0, Number(item.sellingPrice) || 0),
        wholesalePrice: Math.max(0, Number(item.sellingPrice) || 0),
        taxRate: 18,
        quantity: 999999,
        reorderLevel: 0,
        branchStock: { [currentBranch]: 999999 },
        variants: [],
        unit: item.unit || 'pcs'
      };
      mappedItems.push({
        product: fallbackProd,
        quantity: Math.max(1, item.quantity),
        discount: 0,
        isUnlisted: true,
        unlistedDetails: `Oda #${ord.orderNumber}`
      });
    }

    if (mappedItems.length === 0) return;
    setCart(mappedItems);
    setLinkedOnlineOrder(ord);
    setCompletedOrder(null);
    if (ord.paymentNetwork) {
      const lowerNet = ord.paymentNetwork.toLowerCase();
      if (lowerNet.includes('m-pesa') || lowerNet.includes('tigo') || lowerNet.includes('airtel') || lowerNet.includes('halo') || lowerNet.includes('azam') || lowerNet.includes('mobile')) {
        setPaymentMethod('Mobile Money');
      } else if (lowerNet.includes('bank') || lowerNet.includes('card')) {
        setPaymentMethod('Bank Transfer');
      }
    }
    if (ord.customerPhone && ord.customerPhone !== '-') {
      setWhatsappPhone(ord.customerPhone);
    }
    setPosSection('terminal');
    setScanToast({
      message:
        adjustedNames.length > 0
          ? language === 'SW'
            ? `Oda #${ord.orderNumber} imewekwa POS (${ord.customerName}). Baadhi ya stoki imepunguzwa: ${adjustedNames.join(', ')}`
            : `Order #${ord.orderNumber} loaded into POS. Stock capped on: ${adjustedNames.join(', ')}`
          : language === 'SW'
          ? `Oda #${ord.orderNumber} (${ord.customerName}) iko tayari kwa malipo POS.`
          : `Order #${ord.orderNumber} (${ord.customerName}) loaded into POS ready for checkout.`,
      type: adjustedNames.length > 0 ? 'warning' : 'success'
    });
    setTimeout(() => setScanToast(null), 5500);
  };

  useEffect(() => {
    loadPOSData();
    void loadPosCustomerOrders(currentBranch);

    const addProdId = localStorage.getItem('SmartERP_AddProductToPOSId');
    if (addProdId) {
      const allProds = db.getProducts();
      const match = allProds.find((p) => p.id === addProdId);
      if (match) {
        const bStock = match.branchStock[currentBranch] ?? 0;
        if (bStock > 0) {
          setCart([{ product: match, quantity: 1, discount: 0 }]);
        } else {
          alert(language === 'SW' ? 'Bidhaa hii haina stoki katika tawi hili!' : 'No stock available for this product in current branch!');
        }
      }
      localStorage.removeItem('SmartERP_AddProductToPOSId');
    }

    const pendingOrderRaw = localStorage.getItem('SmartERP_PendingOrderToPOS');
    if (pendingOrderRaw) {
      localStorage.removeItem('SmartERP_PendingOrderToPOS');
      try {
        const parsedOrd = JSON.parse(pendingOrderRaw) as PublicStoreOrder;
        if (parsedOrd && Array.isArray(parsedOrd.items) && parsedOrd.items.length > 0) {
          loadOrderIntoPOSCart(parsedOrd);
        }
      } catch {
        // ignore invalid payload
      }
    }

    const storeIdForBranch = firebaseAuth.currentUser?.uid
      ? computePublicStoreId(firebaseAuth.currentUser.uid, currentBranch)
      : getSavedPublicStoreId(currentBranch);
    const unsubOrders =
      storeIdForBranch && firebaseAuth.currentUser?.emailVerified
        ? subscribeToPublicStoreOrders(storeIdForBranch, list => {
            setPosCloudOrders(list);
          })
        : () => {};

    const handlePendingOrderEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<PublicStoreOrder>).detail;
      if (detail && Array.isArray(detail.items) && detail.items.length > 0) {
        localStorage.removeItem('SmartERP_PendingOrderToPOS');
        loadOrderIntoPOSCart(detail);
      }
    };

    const handleLiveUpdate = () => {
      loadPOSData();
      setPosLocalOrders(readLocalKioskOrdersForBranch(currentBranch));
    };
    window.addEventListener('db-update', handleLiveUpdate);
    window.addEventListener('storage', handleLiveUpdate);
    window.addEventListener('load-online-order-to-pos', handlePendingOrderEvent);
    return () => {
      unsubOrders();
      window.removeEventListener('db-update', handleLiveUpdate);
      window.removeEventListener('storage', handleLiveUpdate);
      window.removeEventListener('load-online-order-to-pos', handlePendingOrderEvent);
    };
  }, [currentBranch]);

  const loadHeldCarts = (): POSOrder[] => {
    try {
      const data = localStorage.getItem(`SmartERP_HeldCarts_${currentBranch}`);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  };

  const saveHeldCarts = (carts: POSOrder[]) => {
    try {
      localStorage.setItem(`SmartERP_HeldCarts_${currentBranch}`, JSON.stringify(carts));
    } catch {
      // ignore
    }
    setHeldCarts(carts);
  };

  // Add to cart utility
  const addToCart = (product: Product) => {
    const branchStock = product.branchStock[currentBranch] ?? 0;
    if (branchStock <= 0) {
      alert(language === 'SW' ? 'Bidhaa hii haina stoki katika tawi hili!' : 'No stock available for this product in current branch!');
      return;
    }

    const existingIndex = cart.findIndex((i) => i.product.id === product.id);
    if (existingIndex !== -1) {
      const curQty = cart[existingIndex].quantity;
      if (curQty >= branchStock) {
        alert(language === 'SW' ? 'Huwezi kuongeza zaidi ya stoki iliyopo!' : 'Cannot sell more than available branch stock!');
        return;
      }
      const updated = [...cart];
      updated[existingIndex].quantity += 1;
      setCart(updated);
    } else {
      const defaultDosage = isPharmacyMode ? (product.description || '').trim().slice(0, 140) : '';
      setCart([...cart, { product, quantity: 1, discount: 0, dosageNote: defaultDosage }]);
    }
  };

  const updateCartQty = (productId: string, qty: number) => {
    const item = cart.find((i) => i.product.id === productId);
    if (!item) return;

    if (!item.isUnlisted) {
      const branchQty = item.product.branchStock[currentBranch] ?? 0;
      if (qty > branchQty) {
        alert(language === 'SW' ? 'Stoki haitoshi katika tawi hili!' : 'Insufficient branch stock!');
        return;
      }
    }

    if (qty <= 0) {
      removeFromCart(productId);
    } else {
      setCart(cart.map((i) => i.product.id === productId ? { ...i, quantity: qty } : i));
    }
  };

  const openUnlistedModal = (prefillName?: string) => {
    setUnlistedName((prefillName || '').trim());
    setUnlistedDetails('');
    setUnlistedPrice('');
    setUnlistedQty('1');
    setUnlistedUnit('pcs');
    setIsUnlistedModalOpen(true);
  };

  const handleAddUnlistedToCart = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = unlistedName.trim();
    const cleanDetails = unlistedDetails.trim();
    const numericPrice = Number(unlistedPrice);
    const numericQty = Math.max(1, Math.floor(Number(unlistedQty) || 1));

    if (!cleanName) {
      alert(language === 'SW' ? 'Tafadhali andika jina la bidhaa!' : 'Please enter the product name!');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      alert(language === 'SW' ? 'Tafadhali weka bei sahihi ya kuuzia (zaidi ya 0)!' : 'Please enter a valid selling price (greater than 0)!');
      return;
    }

    const tempId = `unlisted-item-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const tempProduct: Product = {
      id: tempId,
      name: cleanName,
      description: cleanDetails,
      images: [],
      videos: [],
      sku: 'UNLISTED',
      barcode: '',
      qrCode: '',
      category: language === 'SW' ? 'Nje ya Orodha' : 'Unlisted',
      brand: '',
      supplierId: '',
      manufacturer: '',
      serialNumber: '',
      batchNumber: '',
      expiryDate: '',
      costPrice: 0,
      sellingPrice: numericPrice,
      wholesalePrice: numericPrice,
      taxRate: taxRate,
      quantity: 999999,
      reorderLevel: 0,
      branchStock: { [currentBranch]: 999999 },
      variants: [],
      unit: unlistedUnit.trim() || 'pcs'
    };

    setCart((prev) => [
      ...prev,
      {
        product: tempProduct,
        quantity: numericQty,
        discount: 0,
        isUnlisted: true,
        unlistedDetails: cleanDetails
      }
    ]);
    setIsUnlistedModalOpen(false);
    setScanToast({
      message:
        language === 'SW'
          ? `"${cleanName}" imeongezwa kikapuni (Nje ya Orodha). Malipo yakikamilika, Stoki itakupa tahadhari uisajili.`
          : `"${cleanName}" added to cart (Unlisted). After checkout, Stock will alert you to register it.`,
      type: 'info'
    });
    setTimeout(() => setScanToast(null), 5000);
  };

  const updateCartItemDiscount = (productId: string, disc: number) => {
    setCart(cart.map((i) => i.product.id === productId ? { ...i, discount: Math.max(0, disc) } : i));
  };

  const updateCartDosageNote = (productId: string, note: string) => {
    setCart((prev) => prev.map((i) => (i.product.id === productId ? { ...i, dosageNote: note } : i)));
  };

  const appendCartDosagePreset = (productId: string, preset: string) => {
    setCart((prev) =>
      prev.map((i) => {
        if (i.product.id !== productId) return i;
        const current = (i.dosageNote || '').trim();
        if (!current) return { ...i, dosageNote: preset };
        if (current.toLowerCase().includes(preset.toLowerCase())) return i;
        return { ...i, dosageNote: `${current} · ${preset}` };
      })
    );
  };

  const removeFromCart = (productId: string) => {
    setCart(cart.filter((i) => i.product.id !== productId));
  };

  // Auto Calculations
  const subTotal = cart.reduce((sum, item) => {
    const activePrice = pricingMode === 'Wholesale' 
      ? (item.product.wholesalePrice || item.product.sellingPrice) 
      : item.product.sellingPrice;
    const itemTotal = activePrice * item.quantity;
    return sum + itemTotal;
  }, 0);

  const cartDiscounts = cart.reduce((sum, item) => sum + (item.discount * item.quantity), 0);
  const totalDiscount = cartDiscounts + globalDiscount;
  
  const grandTotal = Math.max(0, subTotal - totalDiscount);
  const taxAmount = Math.round(grandTotal - (grandTotal / (1 + taxRate / 100)));
  const taxableAmount = grandTotal - taxAmount;

  // Filter Categories
  const categories = ['All', ...Array.from(new Set(products.map((p) => p.category)))];

  const filteredProducts = products.filter((p) => {
    const matchesSearch = 
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.barcode.toLowerCase().includes(searchQuery.toLowerCase());
    
    if (selectedCategory === 'All') return matchesSearch;
    return matchesSearch && p.category === selectedCategory;
  });

  // Hold Carts logic
  const handleHoldCart = () => {
    if (cart.length === 0) return;
    const newHold: POSOrder = {
      id: `hold-${Date.now()}`,
      items: cart.map((i) => ({
        product: i.product,
        quantity: i.quantity,
        discount: i.discount,
        isUnlisted: i.isUnlisted,
        unlistedDetails: i.unlistedDetails,
        dosageNote: i.dosageNote
      })),
      discountTotal: totalDiscount,
      taxTotal: taxAmount,
      grandTotal: grandTotal,
      status: 'Hold',
      date: new Date().toISOString()
    };
    const updated = [...heldCarts, newHold];
    saveHeldCarts(updated);
    setCart([]);
    db.logAudit('CREATE', 'POSCart', 'On Hold: Suspended current POS shopping queue', userEmail);
    alert(language === 'SW' ? 'Muamala Umesitishwa na Kuhifadhiwa!' : 'Transaction placed on hold successfully!');
  };

  const handleResumeCart = (held: POSOrder) => {
    setCart(
      held.items.map((i) => ({
        product: i.product,
        quantity: i.quantity,
        discount: i.discount,
        isUnlisted: i.isUnlisted,
        unlistedDetails: i.unlistedDetails,
        dosageNote: i.dosageNote
      }))
    );
    const updated = heldCarts.filter((c) => c.id !== held.id);
    saveHeldCarts(updated);
    setIsHeldCartsModalOpen(false);
    db.logAudit('UPDATE', 'POSCart', 'Resumed suspended shopping cart order', userEmail);
  };

  const handleDiscardHeldCart = (heldId: string) => {
    const updated = heldCarts.filter((c) => c.id !== heldId);
    saveHeldCarts(updated);
    db.logAudit('DELETE', 'POSCart', 'Discarded parked/held cart', userEmail);
  };

  // Complete checkout
  const handleCheckoutSubmit = (bypassExpiredCheck = false) => {
    if (cart.length === 0) return;

    if (!activeCashier.trim()) {
      alert(language === 'SW' ? 'Hitilafu: Tafadhali weka jina la Muuzaji (Cashier Name / ID) kabla ya kukamilisha mauzo!' : 'Error: Please specify the Cashier Name / ID before completing the sale!');
      return;
    }
    if (!activeShift.trim()) {
      alert(language === 'SW' ? 'Hitilafu: Tafadhali chagua Shift ya kazi kabla ya kukamilisha mauzo!' : 'Error: Please specify the Work Shift before completing the sale!');
      return;
    }

    // Warn cashier inline if Pharmacy Mode is active and any cart item is expired
    if (isPharmacyMode && !bypassExpiredCheck) {
      const expiredNames = cart
        .filter((item) => !item.isUnlisted && getExpiryStatus(item.product.expiryDate) === 'expired')
        .map((item) => `${item.product.name} (${item.product.expiryDate})`);
      if (expiredNames.length > 0) {
        setExpiredWarningItems(expiredNames);
        return;
      }
    }
    setExpiredWarningItems(null);

    // Verify stock against latest DB quantities (exempt unlisted custom items)
    const productsDb = db.getProducts();
    const hasError = cart.some((item) => {
      if (item.isUnlisted) return false;
      const liveProd = productsDb.find((p) => p.id === item.product.id);
      const bStock = liveProd
        ? (liveProd.branchStock[currentBranch] ?? liveProd.quantity ?? 0)
        : (item.product.branchStock[currentBranch] ?? 0);
      return item.quantity > bStock;
    });

    if (hasError) {
      alert(language === 'SW' ? 'Hitilafu: Baadhi ya bidhaa hazina stoki ya kutosha!' : 'Error: Selected quantity exceeds branch stock levels.');
      return;
    }

    const orderId = `pos-${Date.now()}`;
    const invoiceNumber = `POS-${new Date().toISOString().substring(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

    // Deduct sold quantities ONCE per listed item; unlisted items bypass stock deduction
    cart.forEach((item) => {
      if (item.isUnlisted) return;
      const pIdx = productsDb.findIndex((p) => p.id === item.product.id);
      if (pIdx !== -1) {
        const prod = productsDb[pIdx];
        const curStock = prod.branchStock[currentBranch] ?? prod.quantity ?? 0;
        prod.branchStock[currentBranch] = Math.max(0, curStock - item.quantity);
        prod.quantity = Object.values(prod.branchStock).reduce((sum, val) => sum + val, 0);
        db.updateProduct(prod, userEmail);
      }
    });

    // Record persistent Stock alerts for any unlisted items sold during this checkout
    const unlistedCartItems = cart.filter((item) => item.isUnlisted);
    unlistedCartItems.forEach((item) => {
      const unitSoldPrice = pricingMode === 'Wholesale'
        ? (item.product.wholesalePrice || item.product.sellingPrice)
        : item.product.sellingPrice;
      db.addUnlistedSale({
        productName: item.product.name,
        details: item.unlistedDetails || item.product.description || '',
        soldPrice: unitSoldPrice,
        quantitySold: item.quantity,
        branchId: currentBranch,
        orderId,
        invoiceNumber,
        soldBy: `${activeCashier} (${activeShift}) • ${userEmail}`
      });
      db.addNotification(
        language === 'SW'
          ? `Tahadhari ya Stoki: "${item.product.name}" imeuzwa bila kusajiliwa`
          : `Stock Alert: Unlisted "${item.product.name}" sold`,
        language === 'SW'
          ? `Imeuzwa POS (x${item.quantity} @ TZS ${unitSoldPrice.toLocaleString()}). Fungua Stoki & Uhamisho kuisajili rasmi.`
          : `Sold at POS (x${item.quantity} @ TZS ${unitSoldPrice.toLocaleString()}). Open Inventory & Stock to register it.`,
        'Low_Stock'
      );
    });

    // Write Sales Ledger Record automatically
    const finalMethod = splitPayment 
      ? `Split (${Object.entries(splitAmounts).filter(([_, v]) => (v as number) > 0).map(([k, v]) => `${k}:${v}`).join(', ')})`
      : paymentMethod;

    db.addTransaction({
      id: `txn-pos-${orderId}`,
      type: 'Sale',
      date: new Date().toISOString().split('T')[0],
      categoryId: 'POS Sales Revenue',
      description: `Completed sale: Invoice ${invoiceNumber} across ${cart.length} unique products. Cashier: ${activeCashier} (${activeShift}). Payment method: ${finalMethod}`,
      amount: grandTotal,
      paymentMethod: finalMethod,
      referenceId: orderId,
      branchId: currentBranch,
      performedBy: `${activeCashier} (${activeShift})`
    }, userEmail);

    // Save as Completed POS Invoice WITHOUT re-deducting stock or logging duplicate ledger entry
    const profile = db.getProfile();
    const uniqueVerificationHash = `VER-${orderId.substring(4)}-${Math.floor(1000 + Math.random() * 9000)}`;

    db.addInvoice({
      id: orderId,
      invoiceNumber: invoiceNumber,
      invoiceDate: new Date().toISOString().split('T')[0],
      invoiceTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
      createdAt: new Date().toISOString(),
      dueDate: new Date().toISOString().split('T')[0],
      poNumber: linkedOnlineOrder ? linkedOnlineOrder.orderNumber : 'N/A',
      refNumber: uniqueVerificationHash,
      salesperson: `${activeCashier} (${activeShift})`,
      branchId: currentBranch,
      customerId: linkedOnlineOrder ? linkedOnlineOrder.id : 'walk-in',
      customerDetails: {
        fullName: linkedOnlineOrder?.customerName || 'Walk-In Customer',
        companyName: '',
        tinNumber: '',
        vatNumber: '',
        regNumber: '',
        address:
          linkedOnlineOrder?.deliveryAddress ||
          (linkedOnlineOrder?.fulfillmentMode === 'pickup' ? 'Shop Counter Pickup' : 'POS Register counters'),
        region: profile?.region || 'HQ',
        country: profile?.country || 'TZ',
        phone: linkedOnlineOrder?.customerPhone || 'Walk-In',
        email: 'walkin@smartbusiness-receipts.com'
      },
      status: 'Paid',
      items: cart.map((i) => {
        const itemPrice = pricingMode === 'Wholesale' 
          ? (i.product.wholesalePrice || i.product.sellingPrice) 
          : i.product.sellingPrice;
        return {
          id: i.product.id,
          productName: i.product.name,
          sku: i.product.sku,
          barcode: i.product.barcode,
          quantity: i.quantity,
          unitPrice: itemPrice,
          discount: i.discount,
          taxRate: i.product.taxRate || 18,
          total: (itemPrice - i.discount) * i.quantity,
          ...(i.dosageNote?.trim() ? { dosageNote: i.dosageNote.trim() } : {}),
          ...(i.product.batchNumber?.trim() ? { batchNumber: i.product.batchNumber.trim() } : {}),
          ...(i.product.expiryDate?.trim() ? { expiryDate: i.product.expiryDate.trim() } : {})
        };
      }),
      subTotal: subTotal,
      taxTotal: taxAmount,
      discountTotal: totalDiscount,
      grandTotal: grandTotal,
      amountPaid: grandTotal,
      paymentMethod: finalMethod,
      customerSignature: 'POS Verified',
      sellerSignature: activeCashier,
      verificationId: uniqueVerificationHash,
      qrCodeUrl: `${window.location.origin}/verify?type=receipt&id=${uniqueVerificationHash}&ref=${uniqueVerificationHash}`,
      ...(patientName.trim() ? { patientName: patientName.trim() } : {}),
      ...(prescriberName.trim() ? { prescriberName: prescriberName.trim() } : {}),
      ...(prescriptionRef.trim() ? { prescriptionRef: prescriptionRef.trim() } : {})
    }, userEmail, { skipStockDeduction: true, skipLedgerTransaction: true });

    // If checkout fulfilled a tracked customer order, mark that order Completed (live notification to customer)
    if (linkedOnlineOrder) {
      const fulfilledOrder = linkedOnlineOrder;
      const doneNote =
        fulfilledOrder.sellerComment ||
        (language === 'SW'
          ? `Malipo yamekamilika POS (${invoiceNumber})`
          : `Paid & completed at POS (${invoiceNumber})`);

      if (posCloudOrders.some(c => c.id === fulfilledOrder.id) || (fulfilledOrder.storeId && fulfilledOrder.storeId !== 'local' && !fulfilledOrder.id.startsWith('kiosk-'))) {
        void updatePublicStoreOrderStatus(
          fulfilledOrder.storeId,
          fulfilledOrder.id,
          'Completed',
          doneNote,
          fulfilledOrder.orderNumber
        ).catch(() => {
          // Non-fatal if offline right now
        });
        setPosCloudOrders(prev =>
          prev.map(o =>
            o.id === fulfilledOrder.id ? { ...o, status: 'Completed', sellerComment: doneNote } : o
          )
        );
      } else {
        const updatedLocal = posLocalOrders.map(o =>
          o.id === fulfilledOrder.id ? { ...o, status: 'Completed', sellerComment: doneNote } : o
        );
        writeLocalKioskOrdersForBranch(currentBranch, updatedLocal);
        setPosLocalOrders(updatedLocal);
      }
      setLinkedOnlineOrder(null);
    }

    const numericPaid = Number(amountPaid) || 0;
    const isCashSale = paymentMethod === 'Cash' && !splitPayment;
    const recordedCashReceived = isCashSale && numericPaid > 0 ? numericPaid : undefined;
    const recordedChangeDue =
      recordedCashReceived !== undefined && recordedCashReceived >= grandTotal
        ? recordedCashReceived - grandTotal
        : undefined;

    setCompletedOrder({
      orderId,
      subTotal,
      taxAmount,
      totalDiscount,
      grandTotal,
      timestamp: new Date().toLocaleString(),
      invoiceNumber,
      cashierName: activeCashier,
      shiftName: activeShift,
      paymentMethod: finalMethod,
      cashReceived: recordedCashReceived,
      changeDue: recordedChangeDue,
      ...(patientName.trim() ? { patientName: patientName.trim() } : {}),
      ...(prescriberName.trim() ? { prescriberName: prescriberName.trim() } : {}),
      ...(prescriptionRef.trim() ? { prescriptionRef: prescriptionRef.trim() } : {}),
      items: cart.map(c => ({ ...c }))
    });
    setMobilePosTab('cart');

    // Auto-trigger Print Preview Modal on Checkout complete for fast physical printing
    setTimeout(() => {
      const event = new CustomEvent('open-print-preview', {
        detail: {
          elementId: 'receipt-printable-canvas',
          docTitle: `Receipt_${invoiceNumber || orderId}`,
          preferredFormat: 'Thermal'
        }
      });
      window.dispatchEvent(event);
    }, 250);

    setCart([]);
    setAmountPaid('');
    setGlobalDiscount(0);
    setSplitPayment(false);
    setPatientName('');
    setPrescriberName('');
    setPrescriptionRef('');
    setShowRxDetails(false);
    setExpiredWarningItems(null);
    if (unlistedCartItems.length > 0) {
      setScanToast({
        message:
          language === 'SW'
            ? `Mauzo yamekamilika! Tahadhari ${unlistedCartItems.length} imetumwa kwenye Stoki & Uhamisho ili bidhaa isajiliwe.`
            : `Checkout complete! ${unlistedCartItems.length} Stock alert(s) created so unlisted item(s) get registered.`,
        type: 'info'
      });
      setTimeout(() => setScanToast(null), 6000);
    }
    loadPOSData();
  };

  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery) return;
    const match = products.find((p) => p.barcode === searchQuery || p.sku.toLowerCase() === searchQuery.trim().toLowerCase());
    if (match) {
      addToCart(match);
      setSearchQuery('');
    }
  };

  const handlePOSScan = (rawCode: string, options?: { keepOpen?: boolean }) => {
    const code = rawCode.trim();
    if (!code) return;
    const keepOpen = Boolean(options?.keepOpen);

    const parsedQr = parseScannedQrPayload(code);
    const lookupTerm = parsedQr.invoiceNumber || parsedQr.refId || parsedQr.primaryCode || code;
    const productLookupCode = parsedQr.barcode || parsedQr.sku || parsedQr.primaryCode || code;

    const allInvoices = db.getInvoices();
    const matchedInvoice = allInvoices.find(inv => 
      inv.invoiceNumber?.toLowerCase() === lookupTerm.toLowerCase() ||
      inv.id?.toLowerCase() === lookupTerm.toLowerCase() ||
      inv.refNumber?.toLowerCase() === lookupTerm.toLowerCase() ||
      inv.verificationId?.toLowerCase() === lookupTerm.toLowerCase() ||
      (parsedQr.refId && inv.id?.toLowerCase() === parsedQr.refId.toLowerCase()) ||
      (inv.qrCodeUrl && inv.qrCodeUrl.toLowerCase().includes(lookupTerm.toLowerCase()))
    );

    // If scanner was in dedicated invoice mode OR matched an invoice OR has invoice code syntax
    if (
      scannerMode === 'invoice' || 
      parsedQr.kind === 'invoice' ||
      parsedQr.kind === 'receipt' ||
      parsedQr.kind === 'quotation' ||
      matchedInvoice || 
      code.toUpperCase().startsWith('POS-') || 
      code.toUpperCase().startsWith('INV-') || 
      code.toUpperCase().startsWith('QT-') || 
      code.toUpperCase().startsWith('VER-') || 
      code.includes('type=receipt') || 
      code.includes('type=invoice') ||
      code.includes('type=quotation')
    ) {
      setVerifiedCode(code);
      setVerifiedInvoice(matchedInvoice || null);
      setIsScannerOpen(false);
      setIsVerifyModalOpen(true);
      return;
    }

    // Otherwise, check for product match
    const matchProd = products.find(p => 
      p.barcode === productLookupCode || 
      p.sku.toLowerCase() === productLookupCode.toLowerCase() ||
      (parsedQr.sku && p.sku.toLowerCase() === parsedQr.sku.toLowerCase()) ||
      (parsedQr.barcode && p.barcode === parsedQr.barcode) ||
      p.name.toLowerCase() === productLookupCode.toLowerCase()
    );

    if (matchProd) {
      const bStock = matchProd.branchStock[currentBranch] ?? 0;
      if (bStock <= 0) {
        setLastScannedLabel(
          language === 'SW' ? `Stoki imeisha: ${matchProd.name}` : `Out of stock: ${matchProd.name}`
        );
        setScanToast({
          message: language === 'SW' ? `Bidhaa '${matchProd.name}' haina stoki katika tawi hili!` : `Product '${matchProd.name}' has no available stock in current branch!`,
          type: 'warning'
        });
        setTimeout(() => setScanToast(null), 3500);
        if (!keepOpen) setIsScannerOpen(false);
      } else {
        addToCart(matchProd);
        setContinuousScanCount(c => c + 1);
        setLastScannedLabel(
          language === 'SW' ? `Imeongezwa: ${matchProd.name}` : `Added: ${matchProd.name}`
        );
        setScanToast({
          message: language === 'SW' ? `✓ Imeongezwa kwenye Mauzo: ${matchProd.name}` : `✓ Added to Cart: ${matchProd.name}`,
          type: 'success'
        });
        setTimeout(() => setScanToast(null), 3500);
        if (!keepOpen) setIsScannerOpen(false);
      }
    } else {
      // If not in products, check if it happens to be an invoice even without standard prefix
      if (matchedInvoice) {
        setVerifiedCode(code);
        setVerifiedInvoice(matchedInvoice);
        setIsScannerOpen(false);
        setIsVerifyModalOpen(true);
      } else if (keepOpen) {
        setLastScannedLabel(
          language === 'SW' ? `Haijapatikana: ${code}` : `Not found: ${code}`
        );
        setScanToast({
          message: language === 'SW' ? `Msimbo (${code}) haukupatikana.` : `Code (${code}) not found.`,
          type: 'info'
        });
        setTimeout(() => setScanToast(null), 3500);
      } else {
        setSearchQuery(code);
        setIsScannerOpen(false);
        setScanToast({
          message: language === 'SW' ? `Msimbo (${code}) haukupatikana. Umeingizwa kwenye utafutaji.` : `Code (${code}) not found. Filtered in search.`,
          type: 'info'
        });
        setTimeout(() => setScanToast(null), 4000);
      }
    }
  };

  const getSellingStats = () => {
    const list = transactions.filter(tx => tx.type === 'Sale' && tx.branchId === currentBranch);
    const todayStr = new Date().toISOString().split('T')[0];
    
    const getDiffDays = (dStr: string) => {
      const today = new Date(todayStr);
      const txDate = new Date(dStr);
      const diffTime = today.getTime() - txDate.getTime();
      return Math.floor(diffTime / (1000 * 60 * 60 * 24));
    };

    const daily = list.filter(tx => tx.date === todayStr);
    const weekly = list.filter(tx => getDiffDays(tx.date) >= 0 && getDiffDays(tx.date) < 7);
    const monthly = list.filter(tx => getDiffDays(tx.date) >= 0 && getDiffDays(tx.date) < 30);

    const getSum = (arr: Transaction[]) => arr.reduce((sum, tx) => sum + tx.amount, 0);

    return {
      dailySum: getSum(daily),
      dailyCount: daily.length,
      weeklySum: getSum(weekly),
      weeklyCount: weekly.length,
      monthlySum: getSum(monthly),
      monthlyCount: monthly.length,
      rawList: list
    };
  };

  const sellingStats = getSellingStats();

  const mergedPosCustomerOrders: PublicStoreOrder[] = (() => {
    const byKey = new Map<string, PublicStoreOrder>();
    for (const o of [...posCloudOrders, ...posLocalOrders]) {
      const key = o.id || o.orderNumber;
      if (!byKey.has(key)) byKey.set(key, o);
    }
    return Array.from(byKey.values()).sort((a, b) =>
      (b.createdAtClient || '').localeCompare(a.createdAtClient || '')
    );
  })();

  const activeCustomerOrdersCount = mergedPosCustomerOrders.filter(
    o => o.status === 'Pending' || o.status === 'Received' || o.status === 'Confirmed'
  ).length;

  const filteredPosCustomerOrders = mergedPosCustomerOrders.filter(ord => {
    const matchesStatus = posOrdersStatusFilter === 'All' || ord.status === posOrdersStatusFilter;
    const q = posOrdersSearch.trim().toLowerCase();
    const matchesQ =
      !q ||
      ord.orderNumber.toLowerCase().includes(q) ||
      ord.customerName.toLowerCase().includes(q) ||
      ord.customerPhone.toLowerCase().includes(q) ||
      (ord.paymentReference || '').toLowerCase().includes(q) ||
      ord.items.some(it => it.name.toLowerCase().includes(q));
    return matchesStatus && matchesQ;
  });

  const handlePosOrderStatusAction = async (
    ord: PublicStoreOrder,
    nextStatus: PublicOrderStatus,
    commentOverride?: string
  ) => {
    setUpdatingPosOrderId(ord.id);
    const finalComment = (
      commentOverride !== undefined
        ? commentOverride
        : posOrderCommentDrafts[ord.id] ?? ord.sellerComment ?? ''
    )
      .trim()
      .slice(0, 300);

    try {
      const isCloud =
        posCloudOrders.some(c => c.id === ord.id) ||
        (Boolean(ord.storeId) && ord.storeId !== 'local' && !ord.id.startsWith('kiosk-'));
      if (isCloud) {
        await updatePublicStoreOrderStatus(
          ord.storeId,
          ord.id,
          nextStatus,
          finalComment,
          ord.orderNumber
        );
        setPosCloudOrders(prev =>
          prev.map(item =>
            item.id === ord.id
              ? { ...item, status: nextStatus, sellerComment: finalComment }
              : item
          )
        );
      } else {
        const nextLocal = posLocalOrders.map(item =>
          item.id === ord.id ? { ...item, status: nextStatus, sellerComment: finalComment } : item
        );
        writeLocalKioskOrdersForBranch(currentBranch, nextLocal);
        setPosLocalOrders(nextLocal);
      }
      setScanToast({
        message:
          language === 'SW'
            ? `Oda #${ord.orderNumber} imesasishwa: ${getOrderStatusMeta(nextStatus, true).label}`
            : `Order #${ord.orderNumber} updated: ${getOrderStatusMeta(nextStatus, false).label}`,
        type: 'success'
      });
      setTimeout(() => setScanToast(null), 3500);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      alert(
        language === 'SW'
          ? `Imeshindikana kusasisha oda #${ord.orderNumber}: ${msg}`
          : `Could not update order #${ord.orderNumber}: ${msg}`
      );
    } finally {
      setUpdatingPosOrderId(null);
    }
  };

  const posShopMetaForPrint = (() => {
    const prof = db.getProfile();
    const branchObj = db.getBranches().find(b => b.id === currentBranch);
    return {
      shopName: prof.name || 'Duka OS',
      branchName: branchObj?.name || 'Main Branch',
      address: branchObj?.location || prof.address || '',
      region: prof.region || '',
      phone: branchObj?.phone || prof.phone || '',
      whatsapp: prof.whatsapp || '',
      email: prof.email || '',
      website: prof.website || '',
      tinNumber: prof.tinNumber || '',
      logoUrl: prof.logoUrl || '',
      lipaNamba: prof.lipaNamba || '',
      lipaNetwork: prof.lipaNetwork || '',
      lipaAccountName: prof.lipaAccountName || ''
    };
  })();

  return (
    <div className="flex flex-col sm:h-[calc(100vh-140px)] lg:h-[calc(100vh-140px)] w-full gap-3 p-0.5 sm:p-1 sm:overflow-hidden pb-24 sm:pb-0">
      
      {/* Top Controller Desk */}
      <div className="duka-card flex flex-col lg:flex-row gap-3 items-start lg:items-center justify-between p-3 sm:p-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center shrink-0">
            <ShoppingCart className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-sm sm:text-base text-slate-900 tracking-tight leading-snug">
              Point of Sale (POS) Terminal
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500">
              <span className="font-medium">{language === 'SW' ? 'Mhudumu:' : 'Cashier:'}</span>
              {registeredStaff.length > 0 ? (
                <select
                  value={activeCashier}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__manage_staff__') {
                      openStaffRolesDirectory();
                      return;
                    }
                    setActiveCashier(val);
                    localStorage.setItem('SmartERP_ActiveOperator', val);
                    window.dispatchEvent(new Event('storage'));
                  }}
                  className="bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg font-semibold text-slate-800 text-xs max-w-[200px] cursor-pointer focus:outline-none"
                >
                  {!activeCashier && (
                    <option value="">
                      {language === 'SW' ? '-- Chagua Cashier --' : '-- Select Cashier --'}
                    </option>
                  )}
                  {activeCashier && !registeredStaff.some(s => s.name === activeCashier) && (
                    <option value={activeCashier}>{activeCashier}</option>
                  )}
                  {registeredStaff.map((s, idx) => (
                    <option key={(s.id || s.name) + '-' + idx} value={s.name}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                  <option value="__manage_staff__">
                    {language === 'SW' ? '+ Sajili / Dhibiti Wafanyakazi...' : '+ Manage Staff & Roles...'}
                  </option>
                </select>
              ) : (
                <input
                  type="text"
                  placeholder={language === 'SW' ? 'Jina la Cashier' : 'Cashier Name'}
                  value={activeCashier}
                  onChange={(e) => {
                    const val = e.target.value;
                    setActiveCashier(val);
                    localStorage.setItem('SmartERP_ActiveOperator', val);
                    window.dispatchEvent(new Event('storage'));
                  }}
                  className="bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg font-semibold text-slate-800 text-xs w-32"
                />
              )}
              <button
                type="button"
                onClick={() => openStaffRolesDirectory()}
                className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer whitespace-nowrap"
                title={language === 'SW' ? 'Sajili au simamia Cashiers na Vyeo' : 'Register or manage Cashiers & Roles'}
              >
                {language === 'SW' ? '+ Staff & Vyeo' : '+ Staff & Roles'}
              </button>
              <select
                value={activeShift}
                onChange={(e) => {
                  const val = e.target.value;
                  setActiveShift(val);
                  localStorage.setItem('SmartERP_ActiveShift', val);
                  window.dispatchEvent(new Event('storage'));
                }}
                className="bg-slate-50 border border-slate-200 px-2.5 py-1 rounded-lg font-medium text-slate-700 text-xs focus:outline-none cursor-pointer"
              >
                <option value="Morning Shift">Morning Shift</option>
                <option value="Afternoon Shift">Afternoon Shift</option>
                <option value="Evening Shift">Evening Shift</option>
                <option value="Night Shift">Night Shift</option>
              </select>
            </div>
          </div>
        </div>

        {/* Dynamic Section Switcher + Terminal Action Controls */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto lg:justify-end">
          <div className="flex flex-wrap sm:flex-nowrap items-center bg-slate-100/90 p-1 rounded-xl gap-1 border border-slate-200/80 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setPosSection('terminal')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                posSection === 'terminal'
                  ? 'bg-white text-slate-900 border border-slate-200/90 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{language === 'SW' ? 'Kaunta ya Mauzo' : 'Sales Counter'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPosSection('orders');
                void loadPosCustomerOrders(currentBranch);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                posSection === 'orders'
                  ? 'bg-white text-slate-900 border border-slate-200/90 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>{language === 'SW' ? 'Oda za Wateja' : 'Track Orders'}</span>
              {activeCustomerOrdersCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded font-mono text-[10px] font-bold bg-emerald-600 text-white tabular-nums">
                  {activeCustomerOrdersCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setPosSection('history')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                posSection === 'history'
                  ? 'bg-white text-slate-900 border border-slate-200/90 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{language === 'SW' ? 'Historia ya Mauzo' : 'Sales History'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsZReportOpen(true)}
              className="h-8 px-3 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white shadow-2xs cursor-pointer whitespace-nowrap"
              title={
                language === 'SW'
                  ? 'Fungua Ripoti ya Kufunga Siku & Hesabu ya Droo'
                  : 'Open End-of-Day Z-Report & Cashier Shift Reconciliation'
              }
            >
              <Calculator className="h-3.5 w-3.5 text-white shrink-0" />
              <span>{language === 'SW' ? 'Funga Siku / Z-Report' : 'Close Shift / Z-Report'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setScannerMode('invoice');
                setIsScannerOpen(true);
              }}
              className="h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              title={
                language === 'SW'
                  ? 'Hakiki uhalali wa ankara au risiti kwa kamera QR'
                  : 'Verify invoice or receipt QR authenticity with camera'
              }
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>{language === 'SW' ? 'Hakiki Risiti QR' : 'Verify Invoice QR'}</span>
            </button>

            <button
              type="button"
              onClick={() => openQRGenerator()}
              className="h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              title="Generate QR Code for products or invoices"
            >
              <QrCode className="h-3.5 w-3.5 text-slate-600 shrink-0" />
              <span>QR Studio</span>
            </button>

            {isBluetoothSupported() && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={btBusy}
                  onClick={async () => {
                    setBtBusy(true);
                    try {
                      const name = await connectBluetoothPrinter();
                      setBtPrinterName(name);
                      setScanToast({
                        message: `Bluetooth Thermal Printer paired: ${name} (${paperWidth})`,
                        type: 'success'
                      });
                      setTimeout(() => setScanToast(null), 4000);
                    } catch (err) {
                      setScanToast({
                        message: err instanceof Error ? err.message : 'Bluetooth printer pairing cancelled.',
                        type: 'info'
                      });
                      setTimeout(() => setScanToast(null), 4000);
                    } finally {
                      setBtBusy(false);
                    }
                  }}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 border cursor-pointer whitespace-nowrap ${
                    btPrinterName
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                  title="Pair 58mm or 80mm Bluetooth Thermal Printer"
                >
                  <Bluetooth className={`h-3.5 w-3.5 ${btPrinterName ? 'text-white' : 'text-slate-600'}`} />
                  <span>{btPrinterName ? btPrinterName : 'BT Printer'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrinterPaperWidth(paperWidth === '58mm' ? '80mm' : '58mm')}
                  className="h-8 px-2 rounded-lg text-[11px] font-mono font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  title="Toggle thermal receipt roll width (58mm / 80mm)"
                >
                  {paperWidth}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {posSection === 'terminal' ? (
        <div className="flex flex-col flex-1 min-h-0 gap-3">
          {/* Mobile Tab Switcher (Catalog vs Cart) */}
          <div className="sm:hidden sticky top-14 z-20 flex bg-white/90 backdrop-blur-md p-1 rounded-xl gap-1 border border-slate-200/90 shadow-xs shrink-0">
            <button
              type="button"
              onClick={() => setMobilePosTab('catalog')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                mobilePosTab === 'catalog'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{language === 'SW' ? `Bidhaa (${filteredProducts.length})` : `Products (${filteredProducts.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobilePosTab('cart')}
              className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                mobilePosTab === 'cart'
                  ? 'bg-emerald-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="truncate">
                {language === 'SW' ? `Kikapu (${cart.length})` : `Cart (${cart.length})`}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 lg:gap-5 flex-1 min-h-0 sm:overflow-hidden">
          
            {/* Products Catalog Display - Col 6 on md, 7 on lg */}
            <div className={`${mobilePosTab === 'catalog' ? 'flex' : 'hidden sm:flex'} sm:col-span-6 lg:col-span-7 duka-card flex-col sm:h-full p-3 sm:p-4 sm:overflow-hidden`}>
            
            {/* Retail vs Wholesale Pricing Select Tool */}
            <div className="flex bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 gap-1 mb-3 shrink-0">
              <button
                type="button"
                onClick={() => setPricingMode('Retail')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-semibold text-xs transition-all cursor-pointer whitespace-nowrap ${
                  pricingMode === 'Retail'
                    ? 'bg-white text-slate-900 border border-slate-200/90 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>Retail Pricing</span>
              </button>
              <button
                type="button"
                onClick={() => setPricingMode('Wholesale')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-semibold text-xs transition-all cursor-pointer whitespace-nowrap ${
                  pricingMode === 'Wholesale'
                    ? 'bg-white text-slate-900 border border-slate-200/90 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <span>Wholesale Pricing</span>
              </button>
            </div>

            {/* Search & Scan Row */}
            <div className="flex flex-col sm:flex-row gap-2.5 mb-3 shrink-0">
              <form onSubmit={handleBarcodeSubmit} className="flex-1 flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[160px]">
                  <input
                    type="text"
                    placeholder={t.barcodeSearch}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full min-h-[42px] sm:min-h-[38px] pl-9 pr-3 py-2 bg-slate-50/70 border border-slate-200/90 rounded-xl text-sm sm:text-xs font-medium text-slate-900 placeholder:text-slate-400"
                  />
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                    <Search className="h-4 w-4" />
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] sm:min-h-[38px] bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-3.5 py-2 rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-2xs transition-colors whitespace-nowrap"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>{language === 'SW' ? 'Tafuta' : 'Search'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScannerMode('all');
                    setIsScannerOpen(true);
                  }}
                  className="flex-1 sm:flex-none min-h-[42px] sm:min-h-[38px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-3.5 py-2 rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-2xs transition-colors whitespace-nowrap"
                  title={language === 'SW' ? 'Changanua Msimbo wa Bidhaa au Risiti kwa Kamera' : 'Scan Product Barcode or Invoice QR via Camera'}
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>{language === 'SW' ? 'Kamera Scan' : 'Camera Scan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openUnlistedModal(searchQuery)}
                  className="flex-1 sm:flex-none min-h-[42px] sm:min-h-[38px] bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-semibold text-xs px-3.5 py-2 rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors whitespace-nowrap"
                  title={
                    language === 'SW'
                      ? 'Uza bidhaa ambayo ipo dukani lakini bado haijawekwa kwenye orodha ya POS'
                      : 'Sell an item available in shop that has not yet been added to POS catalog'
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{language === 'SW' ? 'Uza Nje ya Orodha' : 'Sell Unlisted'}</span>
                </button>
              </form>

              {/* Parked / Held Carts indicator button */}
              {heldCarts.length > 0 && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsHeldCartsModalOpen(true)}
                    className="bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-semibold px-3.5 py-2 rounded-xl flex items-center gap-1.5 leading-none cursor-pointer shadow-2xs"
                  >
                    <History className="h-4 w-4 text-amber-600 animate-pulse" />
                    <span>{language === 'SW' ? `Vikapu Vilivyosimamishwa (${heldCarts.length})` : `Parked Carts (${heldCarts.length})`}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Scan Toast Feedback Notification */}
            {scanToast && (
              <div className={`mb-3 p-2.5 px-3.5 rounded-xl text-xs font-semibold flex items-center justify-between ${
                scanToast.type === 'success'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-900 border border-slate-200'
              }`}>
                <span>{scanToast.message}</span>
                <button type="button" onClick={() => setScanToast(null)} className="text-xs opacity-75 hover:opacity-100 cursor-pointer ml-2">✕</button>
              </div>
            )}

            {/* Categories Filter Row */}
            <div className="flex flex-wrap sm:flex-nowrap gap-1.5 sm:overflow-x-auto pb-2.5 scrollbar-none mb-2 shrink-0">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`text-xs px-3 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/80'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Products Matrix */}
            {products.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400 bg-white dark:bg-slate-950 rounded-xl border border-slate-100">
                <ShoppingCart className="h-10 w-10 text-slate-300 mb-2" />
                <span className="font-extrabold text-sm uppercase text-slate-500">{t.noData}</span>
                <p className="text-xs text-slate-400 mt-1">{t.noDataDesc}</p>
                <button
                  type="button"
                  onClick={() => openUnlistedModal(searchQuery)}
                  className="mt-4 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs uppercase px-4 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  <span>{language === 'SW' ? 'Uza Bidhaa Bila Orodha (Jina & Bei)' : 'Sell Unlisted Item Now'}</span>
                </button>
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-405 bg-white dark:bg-slate-950 rounded-xl border border-slate-100 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500">
                  {language === 'SW'
                    ? 'Bidhaa hii haipo kwenye orodha ya POS au stoki.'
                    : 'No matching items found in POS catalog.'}
                </p>
                <button
                  type="button"
                  onClick={() => openUnlistedModal(searchQuery)}
                  className="mt-3 bg-slate-900 hover:bg-slate-800 text-white font-black text-xs uppercase px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {searchQuery.trim()
                      ? language === 'SW'
                        ? `Uza "${searchQuery.trim()}" Nje ya Orodha`
                        : `Sell "${searchQuery.trim()}" as Unlisted`
                      : language === 'SW'
                        ? 'Uza Bidhaa Nje ya Orodha'
                        : 'Sell Unlisted Item'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="sm:flex-1 sm:overflow-y-auto min-h-0 grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 sm:pr-1 pb-1">
                {filteredProducts.map((p) => {
                  const qty = p.branchStock[currentBranch] ?? p.quantity;
                  const isLow = qty <= p.reorderLevel;
                  const isOut = qty <= 0;
                  const inCartItem = cart.find(c => !c.isUnlisted && c.product.id === p.id);
                  const inCartQty = inCartItem?.quantity || 0;
                  
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={isOut}
                      onClick={() => addToCart(p)}
                      className={`group min-h-[172px] bg-white border rounded-xl overflow-hidden p-2.5 text-left transition-all relative flex flex-col justify-between touch-manipulation active:scale-[0.98] ${
                        isOut 
                          ? 'border-slate-200 opacity-50 cursor-not-allowed' 
                          : inCartQty > 0
                            ? 'border-emerald-600 ring-2 ring-emerald-500/15 shadow-xs'
                            : isLow 
                              ? 'border-amber-300/90 hover:border-amber-400 hover:shadow-sm cursor-pointer' 
                              : 'border-slate-200/90 hover:border-emerald-400 hover:shadow-sm cursor-pointer'
                      }`}
                    >
                      {/* Thumbnail / Product Photo */}
                      <div className="h-24 sm:h-26 w-full mb-2 bg-slate-50/90 rounded-lg border border-slate-200/60 flex items-center justify-center text-slate-400 relative overflow-hidden">
                        {(() => {
                          const thumbUrl = getProductThumbUrl(p);
                          const thumbKey = `${p.id}::${thumbUrl.slice(0, 64)}`;
                          if (thumbUrl && !failedThumbKeys[thumbKey]) {
                            return (
                              <img
                                src={thumbUrl}
                                className="h-full w-full object-cover"
                                alt={p.name}
                                referrerPolicy="no-referrer"
                                onError={() => setFailedThumbKeys((prev) => ({ ...prev, [thumbKey]: true }))}
                              />
                            );
                          }
                          return (
                            <div className="flex flex-col items-center justify-center gap-0.5 text-slate-300">
                              <Package className="h-7 w-7" />
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                {p.category.slice(0, 10)}
                              </span>
                            </div>
                          );
                        })()}

                        {inCartQty > 0 && (
                          <div className="absolute top-1.5 left-1.5">
                            <span className="inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold shadow-xs tabular-nums">
                              ×{inCartQty}
                            </span>
                          </div>
                        )}

                        {isPharmacyMode && (() => {
                          const expStatus = getExpiryStatus(p.expiryDate);
                          if (expStatus === 'ok') return null;
                          return (
                            <div className={`absolute ${inCartQty > 0 ? 'top-8 left-1.5' : 'top-1.5 left-1.5'}`}>
                              <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase shadow-2xs ${
                                expStatus === 'expired' ? 'bg-red-600 text-white' : 'bg-amber-500 text-white'
                              }`}>
                                {expStatus === 'expired'
                                  ? (language === 'SW' ? 'EXP!' : 'EXP')
                                  : (language === 'SW' ? 'Karibu Exp' : 'Exp Soon')}
                              </span>
                            </div>
                          );
                        })()}

                        <div className="absolute top-1.5 right-1.5">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-semibold border tabular-nums ${
                            isOut
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : isLow
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-white/95 backdrop-blur-xs text-slate-700 border-slate-200/90'
                          }`}>
                            {qty} {p.unit || 'pcs'}
                          </span>
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 w-full">
                        <span className="text-[10px] font-medium text-slate-400 block truncate">
                          {p.category}
                        </span>
                        <h3 className="font-sans font-semibold text-xs text-slate-900 line-clamp-2 sm:line-clamp-1 mt-0.5 leading-snug">
                          {p.name}
                        </h3>
                      </div>

                      <div className="flex items-center justify-between gap-1 mt-2 pt-2 border-t border-slate-100 w-full">
                        <span className="text-xs font-bold font-mono text-emerald-700 tabular-nums">
                          TZS {(pricingMode === 'Wholesale' ? (p.wholesalePrice || p.sellingPrice) : p.sellingPrice).toLocaleString()}
                          {pricingMode === 'Wholesale' && <span className="text-[9px] bg-emerald-50 text-emerald-700 px-1 py-0.5 rounded font-bold ml-1 uppercase">Jumla</span>}
                        </span>
                        <span className={`h-7 w-7 sm:h-6 sm:w-6 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                          isOut ? 'bg-slate-100 text-slate-400' : 'bg-emerald-50 text-emerald-700 group-hover:bg-emerald-600 group-hover:text-white'
                        }`}>
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* POS Cart Summary - Col 6 on md, 5 on lg */}
          <div className={`${mobilePosTab === 'cart' ? 'flex' : 'hidden sm:flex'} sm:col-span-6 lg:col-span-5 duka-card flex-col sm:h-full sm:overflow-hidden`}>
            
            {/* Compact Cart Header */}
            <div className="px-4 py-3 border-b border-slate-200/80 bg-slate-50/70 flex justify-between items-center gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                  <ShoppingCart className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-sans font-bold text-sm tracking-tight text-slate-900 truncate">
                    {language === 'SW' ? 'Kikapu cha Mauzo' : 'Active Cart'}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium tabular-nums">
                    {cart.length} {language === 'SW' ? 'bidhaa zilizochaguliwa' : 'item(s) selected'}
                  </p>
                </div>
              </div>
              {cart.length > 0 && (
                <button 
                  type="button"
                  onClick={() => setCart([])} 
                  className="px-3 py-1.5 hover:bg-red-50 hover:text-red-700 hover:border-red-200 border border-slate-200 rounded-lg text-xs font-semibold text-slate-600 transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                  title={language === 'SW' ? 'Futa kikapu chote' : 'Clear all items in cart'}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{language === 'SW' ? 'Safisha' : 'Clear'}</span>
                </button>
              )}
            </div>

            {/* Current order successfully transacted feedback block */}
            {completedOrder && (
              <div className="p-3 sm:p-4 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-950 dark:text-slate-100 text-xs animate-fade-in flex flex-col gap-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-bold">
                    <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
                    <span>{t.paymentConfirmed}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompletedOrder(null)}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 px-2 py-1 rounded-lg hover:bg-slate-200/70 cursor-pointer"
                  >
                    {language === 'SW' ? 'Mauzo Mapya' : 'New Sale'}
                  </button>
                </div>

                {/* Horizontally safe wrapper for narrow mobile screens */}
                <div className="w-full overflow-x-auto py-0.5">
                  <div
                    id="receipt-printable-canvas"
                    className="bg-white p-4 rounded-sm border border-dashed border-slate-400 font-mono text-[10.5px] leading-relaxed relative text-slate-900 shadow-sm max-w-[330px] mx-auto"
                    style={{ color: '#000000', backgroundColor: '#ffffff' }}
                  >
                    {/* Business Header */}
                    {(() => {
                      const shop = db.getProfile();
                      const waDisplay = isValidWhatsAppNumber(shop?.whatsapp) ? formatWhatsAppDisplay(shop?.whatsapp) : '';
                      const telDisplay = shop?.phone?.trim() && shop.phone !== '+255 754 000 111' ? shop.phone.trim() : '';
                      return (
                        <div className="text-center pb-2.5 border-b border-dashed border-slate-700 space-y-0.5">
                          {shop?.logoUrl && (
                            <img
                              src={shop.logoUrl}
                              alt="Shop Logo"
                              referrerPolicy="no-referrer"
                              className="h-9 w-auto object-contain mx-auto mb-1"
                            />
                          )}
                          <div className="font-black text-[13px] uppercase text-black tracking-wide leading-tight">
                            {shop?.name || 'DUKA OS'}
                          </div>
                          {(shop?.address || shop?.region) && (
                            <div className="text-[9px] text-slate-700">
                              {[shop?.address, shop?.region].filter(Boolean).join(', ')}
                            </div>
                          )}
                          {(telDisplay || waDisplay) && (
                            <div className="text-[9px] text-slate-800 font-bold">
                              {waDisplay ? `WhatsApp: ${waDisplay}` : `Tel: ${telDisplay}`}
                            </div>
                          )}
                          {shop?.tinNumber && shop.tinNumber !== '000-000-000' && (
                            <div className="text-[9px] text-slate-700">
                              TIN: {shop.tinNumber}{shop?.vatNumber && shop.vatNumber !== '00-000000' ? ` · VRN: ${shop.vatNumber}` : ''}
                            </div>
                          )}
                          <div className="pt-1.5 font-black text-[10px] uppercase tracking-[0.16em] text-black">
                            {t.receipt}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Meta Info */}
                    <div className="mt-2 space-y-0.5 text-[10px]">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-600">Inv No:</span>
                        <span className="font-bold text-slate-900 text-right">{completedOrder.invoiceNumber}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-600">{language === 'SW' ? 'Tarehe:' : 'Date:'}</span>
                        <span className="text-slate-900 text-right">{completedOrder.timestamp}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-600">{language === 'SW' ? 'Muuzaji:' : 'Cashier:'}</span>
                        <span className="font-bold text-slate-900 text-right">
                          {completedOrder.cashierName || activeCashier} ({completedOrder.shiftName || activeShift})
                        </span>
                      </div>
                      {completedOrder.paymentMethod && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-600">{language === 'SW' ? 'Malipo:' : 'Method:'}</span>
                          <span className="font-bold text-slate-900 text-right">{completedOrder.paymentMethod}</span>
                        </div>
                      )}
                      {db.getProfile()?.lipaNamba && (
                        <div className="flex justify-between gap-2">
                          <span className="text-slate-600">Lipa ({db.getProfile().lipaNetwork || 'Till'}):</span>
                          <span className="font-bold text-slate-900 text-right">{db.getProfile().lipaNamba}</span>
                        </div>
                      )}
                      {(completedOrder.patientName || completedOrder.prescriberName || completedOrder.prescriptionRef) && (
                        <div className="mt-1.5 pt-1.5 border-t border-dashed border-slate-300 space-y-0.5 text-[9.5px]">
                          {completedOrder.patientName && (
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-600">{language === 'SW' ? 'Mgonjwa:' : 'Patient:'}</span>
                              <span className="font-bold text-slate-900 text-right">{completedOrder.patientName}</span>
                            </div>
                          )}
                          {completedOrder.prescriberName && (
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-600">{language === 'SW' ? 'Daktari:' : 'Prescriber:'}</span>
                              <span className="font-bold text-slate-900 text-right">{completedOrder.prescriberName}</span>
                            </div>
                          )}
                          {completedOrder.prescriptionRef && (
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-600">Rx Ref:</span>
                              <span className="font-bold text-slate-900 text-right">{completedOrder.prescriptionRef}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Itemized Lines */}
                    {completedOrder.items && completedOrder.items.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-dashed border-slate-300 space-y-1.5 text-[10px]">
                        <div className="flex justify-between font-bold text-slate-700 pb-0.5 border-b border-slate-200">
                          <span>{language === 'SW' ? 'Bidhaa' : 'Item'}</span>
                          <span>{language === 'SW' ? 'Jumla' : 'Total'}</span>
                        </div>
                        {completedOrder.items.map((it, idx) => {
                          const unitPrice =
                            pricingMode === 'Wholesale'
                              ? it.product.wholesalePrice || it.product.sellingPrice
                              : it.product.sellingPrice;
                          const lineTotal = Math.max(0, (unitPrice - it.discount) * it.quantity);
                          return (
                            <div key={`${it.product.id}-${idx}`} className="flex justify-between gap-2 leading-snug">
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold text-slate-900 break-words">{it.product.name}</div>
                                <div className="text-[9px] text-slate-500">
                                  {it.quantity} × {unitPrice.toLocaleString()}
                                  {it.discount > 0 ? ` (-${(it.discount * it.quantity).toLocaleString()})` : ''}
                                </div>
                                {it.dosageNote?.trim() && (
                                  <div className="text-[9.5px] font-bold text-black mt-0.5 pl-1.5 border-l-2 border-slate-700">
                                    Rx: {it.dosageNote.trim()}
                                  </div>
                                )}
                                {(it.product.batchNumber || it.product.expiryDate) && (isPharmacyMode || it.dosageNote?.trim()) && (
                                  <div className="text-[8.5px] text-slate-600">
                                    {[
                                      it.product.batchNumber ? `Batch: ${it.product.batchNumber}` : '',
                                      it.product.expiryDate ? `Exp: ${it.product.expiryDate}` : ''
                                    ].filter(Boolean).join(' · ')}
                                  </div>
                                )}
                              </div>
                              <div className="font-bold text-slate-900 shrink-0 tabular-nums">
                                {lineTotal.toLocaleString()}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Totals & Cash Change */}
                    <div className="mt-2 pt-2 border-t border-dashed border-slate-300 space-y-0.5 text-[10.5px]">
                      {(Boolean(completedOrder.totalDiscount) || Boolean(completedOrder.taxAmount)) && (
                        <div className="flex justify-between gap-2 text-slate-700">
                          <span>{language === 'SW' ? 'Jumla Ndogo:' : 'Subtotal:'}</span>
                          <span className="tabular-nums">TZS {completedOrder.subTotal.toLocaleString()}</span>
                        </div>
                      )}
                      {Boolean(completedOrder.totalDiscount) && (
                        <div className="flex justify-between gap-2 text-slate-700">
                          <span>{language === 'SW' ? 'Punguzo:' : 'Discount:'}</span>
                          <span className="tabular-nums">-TZS {(completedOrder.totalDiscount || 0).toLocaleString()}</span>
                        </div>
                      )}
                      {Boolean(completedOrder.taxAmount) && (
                        <div className="flex justify-between gap-2 text-slate-700">
                          <span>{language === 'SW' ? 'Kodi (VAT):' : 'Tax (VAT):'}</span>
                          <span className="tabular-nums">TZS {(completedOrder.taxAmount || 0).toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between gap-2 font-extrabold text-slate-900 text-[11.5px] pt-1 border-t border-slate-200">
                        <span>{language === 'SW' ? 'JUMLA KUU:' : 'GRAND TOTAL:'}</span>
                        <span className="tabular-nums">TZS {completedOrder.grandTotal.toLocaleString()}</span>
                      </div>
                      {completedOrder.cashReceived !== undefined && (
                        <>
                          <div className="flex justify-between gap-2 text-slate-700 pt-0.5">
                            <span>{language === 'SW' ? 'Pesa Iliyopokelewa:' : 'Cash Received:'}</span>
                            <span className="font-bold text-slate-900 tabular-nums">
                              TZS {completedOrder.cashReceived.toLocaleString()}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2 font-bold text-slate-900">
                            <span>{language === 'SW' ? 'Chenji:' : 'Change Due:'}</span>
                            <span className="tabular-nums">
                              TZS {Math.max(0, completedOrder.changeDue ?? 0).toLocaleString()}
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {/* Dynamic QR Code Generator block with full receipt details */}
                    <div className="flex flex-col items-center justify-center py-2.5 px-2 border-t border-dashed border-slate-300 mt-2.5 bg-slate-50 rounded space-y-1.5">
                      <div className="bg-white p-1.5 rounded border border-slate-200">
                        <QRCodeSVG
                          value={buildReceiptQrPayload(
                            {
                              orderId: completedOrder.orderId,
                              invoiceNumber: completedOrder.invoiceNumber,
                              timestamp: completedOrder.timestamp,
                              grandTotal: completedOrder.grandTotal,
                              cashierName: completedOrder.cashierName || activeCashier,
                              shiftName: completedOrder.shiftName || activeShift,
                              paymentMethod: completedOrder.paymentMethod,
                              items: (completedOrder.items || []).map((it) => ({
                                name: it.product?.name || 'Item',
                                quantity: it.quantity,
                                price: it.product?.sellingPrice || 0
                              }))
                            },
                            db.getProfile(),
                            'details'
                          )}
                          size={96}
                          level="L"
                          fgColor="#000000"
                          bgColor="#ffffff"
                          includeMargin={true}
                        />
                      </div>
                      <div className="text-[8px] font-mono text-center text-slate-600 leading-tight space-y-0.5">
                        <span className="text-[7.5px] uppercase text-slate-900 font-black block tracking-wider">
                          VERIFIED POS RECEIPT QR
                        </span>
                        <div>
                          Receipt: <strong>{completedOrder.invoiceNumber}</strong> • Ref: <strong>{completedOrder.orderId}</strong>
                        </div>
                        <div>
                          TZS <strong>{completedOrder.grandTotal.toLocaleString()}</strong> ({completedOrder.paymentMethod || 'Cash'})
                        </div>
                      </div>
                    </div>

                    <div className="text-[9px] text-center text-slate-500 mt-2 border-t border-dashed border-slate-300 pt-2 mx-auto leading-relaxed whitespace-pre-wrap break-words">
                      {receiptFooter}
                    </div>
                  </div>
                </div>

                {/* Custom Receipt Footer Manager */}
                <div className="bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-200 dark:border-slate-800/80 space-y-2 text-slate-700 dark:text-slate-300">
                  <div className="flex justify-between items-center">
                    <span className="text-[9.5px] font-black uppercase text-slate-800 dark:text-slate-200 tracking-wider">
                      {language === 'SW' ? 'Mhariri wa Kijachini cha Risiti' : 'Receipt Footer Customizer'}
                    </span>
                    <span className="text-[8px] text-slate-400 font-extrabold uppercase">Live-Sync Spool</span>
                  </div>

                  <textarea
                    rows={2}
                    value={receiptFooter}
                    onChange={(e) => setReceiptFooter(e.target.value)}
                    placeholder={language === 'SW' ? 'Andika ujumbe hapa...' : 'Type receipt footer note here...'}
                    className="w-full text-[11px] p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />

                  {/* Preset Quick Tags */}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setReceiptFooter(language === 'SW' ? 'Ahsante kwa kuja! Karibu tena kufanya manunuzi na sisi.' : 'Thank you for your visit! Welcome again to shop with us.')}
                      className="text-[9.5px] font-bold px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-200 transition-all cursor-pointer"
                    >
                      🎁 {language === 'SW' ? 'Karibu Tena' : 'Welcome Again'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptFooter(language === 'SW' ? 'HAKUNA kurudisha au kubadili bidhaa bila risiti halisi ya malipo.' : 'No refunds or exchanges accepted without original printed receipt.')}
                      className="text-[9.5px] font-bold px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-200 transition-all cursor-pointer"
                    >
                      ⚠️ {language === 'SW' ? 'Sera ya Mrejesho' : 'Returns Policy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptFooter(language === 'SW' ? 'Msaada? Wasiliana na duka kwa namba: +255 712 345 678.' : 'Queries? Contact customer checkout helpline: +255 712 345 678.')}
                      className="text-[9.5px] font-bold px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-200 transition-all cursor-pointer"
                    >
                      📞 {language === 'SW' ? 'Namba ya Msaada' : 'Support line'}
                    </button>
                  </div>
                </div>

                {/* Thumb-friendly Receipt Action Buttons */}
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 sm:justify-end mt-1">
                  <button
                    type="button"
                    onClick={() => printElement('receipt-printable-canvas', `Receipt_${completedOrder?.invoiceNumber || completedOrder?.orderId || ''}`)}
                    className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-0 bg-slate-900 hover:bg-slate-800 text-white font-bold py-2 px-3.5 rounded-xl sm:rounded-lg flex items-center justify-center gap-1.5 text-xs cursor-pointer shadow-xs"
                  >
                    <Printer className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                    <span>{language === 'SW' ? 'Hakiki & Chapa / PDF' : 'Preview & Print / PDF'}</span>
                  </button>

                  {(isPharmacyMode || completedOrder.items?.some((it) => Boolean(it.dosageNote?.trim()))) && (
                    <button
                      type="button"
                      onClick={() => printElement('pharmacy-label-canvas', `Medicine_Label_${completedOrder?.invoiceNumber || completedOrder?.orderId || ''}`)}
                      className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-0 bg-teal-700 hover:bg-teal-800 text-white font-bold py-2 px-3.5 rounded-xl sm:rounded-lg flex items-center justify-center gap-1.5 text-xs cursor-pointer shadow-xs"
                    >
                      <Pill className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                      <span>{language === 'SW' ? 'Chapa Lebo ya Dawa' : 'Print Medicine Label'}</span>
                    </button>
                  )}

                  {isBluetoothSupported() && (
                    <button
                      type="button"
                      disabled={btBusy}
                      onClick={async () => {
                        if (!completedOrder) return;
                        setBtBusy(true);
                        try {
                          const profile = db.getProfile();
                          await printPosReceiptThermal({
                            shopName: profile?.name || 'DUKA OS SHOP',
                            tin: profile?.tinNumber,
                            phone: profile?.phone || profile?.whatsapp,
                            address: profile?.address || profile?.region,
                            lipaNetwork: profile?.lipaNetwork,
                            lipaNamba: profile?.lipaNamba,
                            lipaAccountName: profile?.lipaAccountName,
                            invoiceNumber: completedOrder.invoiceNumber,
                            timestamp: completedOrder.timestamp,
                            cashier: `${completedOrder.cashierName || activeCashier} (${completedOrder.shiftName || activeShift})`,
                            paymentMethod: completedOrder.paymentMethod || paymentMethod,
                            items: (completedOrder.items || []).map(it => {
                              const price =
                                pricingMode === 'Wholesale'
                                  ? it.product.wholesalePrice || it.product.sellingPrice
                                  : it.product.sellingPrice;
                              return {
                                name: it.product.name,
                                quantity: it.quantity,
                                unitPrice: price,
                                total: Math.max(0, (price - it.discount) * it.quantity)
                              };
                            }),
                            subTotal: completedOrder.subTotal,
                            taxTotal: completedOrder.taxAmount,
                            discountTotal: completedOrder.totalDiscount,
                            grandTotal: completedOrder.grandTotal,
                            footer: receiptFooter
                          });
                          setScanToast({
                            message: `Printed receipt ${completedOrder.invoiceNumber} via Bluetooth Thermal (${paperWidth}).`,
                            type: 'success'
                          });
                          setTimeout(() => setScanToast(null), 4000);
                        } catch (err) {
                          setScanToast({
                            message: err instanceof Error ? err.message : 'Bluetooth thermal print failed.',
                            type: 'warning'
                          });
                          setTimeout(() => setScanToast(null), 5000);
                        } finally {
                          setBtBusy(false);
                        }
                      }}
                      className="min-h-[42px] sm:min-h-0 bg-teal-700 hover:bg-teal-800 text-white font-bold py-2 px-3 rounded-xl sm:rounded-lg flex items-center justify-center gap-1.5 text-xs cursor-pointer disabled:opacity-50"
                      title={`Print directly to Bluetooth Thermal Printer (${paperWidth})`}
                    >
                      <Bluetooth className="h-3.5 w-3.5" />
                      <span>{btBusy ? (language === 'SW' ? 'Inatuma...' : 'Printing...') : `BT ${paperWidth}`}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setWhatsappPhone('');
                      setIsWhatsAppPosOpen(true);
                    }}
                    className="min-h-[42px] sm:min-h-0 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 px-3 rounded-xl sm:rounded-lg flex items-center justify-center gap-1.5 text-xs cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const inv = db.getInvoices().find(i => i.invoiceNumber === completedOrder.invoiceNumber);
                      if (inv) {
                        openQRGenerator({ type: 'invoice', invoice: inv });
                      } else {
                        openQRGenerator({
                          type: 'custom',
                          customCode: completedOrder.invoiceNumber || completedOrder.orderId,
                          customTitle: `Receipt ${completedOrder.invoiceNumber || completedOrder.orderId}`
                        });
                      }
                    }}
                    className="min-h-[42px] sm:min-h-0 bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 font-bold py-2 px-3 rounded-xl sm:rounded-lg flex items-center justify-center gap-1.5 text-xs cursor-pointer"
                    title={language === 'SW' ? 'Tengeneza QR Code au Stika ya Risiti Hii' : 'Generate QR Code or Sticker for this receipt'}
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>QR Studio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCompletedOrder(null)}
                    className="min-h-[42px] sm:min-h-0 bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold py-2 px-3 rounded-xl sm:rounded-lg flex items-center justify-center text-xs cursor-pointer"
                  >
                    {language === 'SW' ? 'Funga' : 'Close'}
                  </button>
                </div>

                {/* Hidden Printable Pharmacy Dispensing Labels (Thermal Sticker Format) */}
                {(isPharmacyMode || completedOrder.items?.some((it) => Boolean(it.dosageNote?.trim()))) && (
                  <div className="hidden" aria-hidden="true">
                    <div
                      id="pharmacy-label-canvas"
                      className="bg-white text-black font-mono text-[10px] leading-snug max-w-[300px] mx-auto space-y-3 p-2"
                      style={{ color: '#000000', backgroundColor: '#ffffff' }}
                    >
                      {(() => {
                        const shop = db.getProfile();
                        const waDisplay = isValidWhatsAppNumber(shop?.whatsapp) ? formatWhatsAppDisplay(shop?.whatsapp) : '';
                        const labelItems = (completedOrder.items || []).filter((it) => isPharmacyMode || Boolean(it.dosageNote?.trim()));
                        return labelItems.map((it, idx) => (
                          <div key={`lbl-${it.product.id}-${idx}`} className="border-2 border-black p-2.5 rounded-sm space-y-1.5" style={{ pageBreakAfter: idx < labelItems.length - 1 ? 'always' : 'auto' }}>
                            <div className="text-center border-b border-black pb-1">
                              <div className="font-black text-[12px] uppercase tracking-wide">{shop?.name || 'PHARMACY'}</div>
                              {waDisplay && <div className="text-[8.5px] font-bold">Tel/WA: {waDisplay}</div>}
                            </div>
                            <div className="flex justify-between gap-2 text-[9px]">
                              <span>{language === 'SW' ? 'Tarehe:' : 'Date:'} <strong>{completedOrder.timestamp.split(',')[0]}</strong></span>
                              <span>Ref: <strong>{completedOrder.invoiceNumber}</strong></span>
                            </div>
                            {completedOrder.patientName && (
                              <div className="text-[10px] border-b border-dashed border-black pb-1">
                                {language === 'SW' ? 'Mgonjwa:' : 'Patient:'} <strong className="uppercase">{completedOrder.patientName}</strong>
                              </div>
                            )}
                            <div>
                              <div className="font-black text-[12px] uppercase leading-tight">{it.product.name}</div>
                              <div className="text-[9px] font-bold">
                                {language === 'SW' ? 'Idadi:' : 'Qty:'} {it.quantity} {it.product.unit || 'pcs'}
                                {it.product.batchNumber ? ` · Batch: ${it.product.batchNumber}` : ''}
                                {it.product.expiryDate ? ` · Exp: ${it.product.expiryDate}` : ''}
                              </div>
                            </div>
                            <div className="border border-black p-1.5 bg-white">
                              <div className="text-[8px] font-bold uppercase tracking-wider">
                                {language === 'SW' ? 'MAELEKEZO YA MATUMIZI (DOSAGE):' : 'DIRECTIONS FOR USE:'}
                              </div>
                              <div className="font-black text-[11px] leading-snug mt-0.5">
                                {it.dosageNote?.trim() || (language === 'SW' ? 'Tumia kama ulivyoelekezwa na mfamasia.' : 'Take as directed by pharmacist.')}
                              </div>
                            </div>
                            {completedOrder.prescriberName && (
                              <div className="text-[8.5px]">
                                {language === 'SW' ? 'Daktari:' : 'Prescriber:'} <strong>{completedOrder.prescriberName}</strong>
                                {completedOrder.prescriptionRef ? ` · Rx: ${completedOrder.prescriptionRef}` : ''}
                              </div>
                            )}
                            <div className="text-[8px] text-center border-t border-dashed border-black pt-1 font-bold uppercase">
                              {language === 'SW' ? 'Weka mbali na watoto' : 'Keep out of reach of children'}
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Linked Online / QR Order Payment Banner */}
            {linkedOnlineOrder && (
              <div className="mx-4 mt-3 p-3 rounded-xl bg-slate-100 border border-slate-300 text-slate-900 text-xs flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ClipboardList className="h-3.5 w-3.5 text-slate-700 shrink-0" />
                    <strong className="font-mono font-extrabold">
                      #{linkedOnlineOrder.orderNumber}
                    </strong>
                    <span>·</span>
                    <span className="font-semibold truncate">{linkedOnlineOrder.customerName}</span>
                    {linkedOnlineOrder.customerPhone && linkedOnlineOrder.customerPhone !== '-' && (
                      <span className="font-mono text-[10px] text-slate-700">
                        ({linkedOnlineOrder.customerPhone})
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-600 mt-0.5">
                    {language === 'SW'
                      ? 'Kamilisha malipo hapa ili kukata stoki na kumtumia mteja risiti & taarifa moja kwa moja.'
                      : 'Complete POS payment to deduct stock and update customer order live as Completed.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLinkedOnlineOrder(null)}
                  className="p-1 rounded-lg hover:bg-slate-200 text-slate-700 cursor-pointer shrink-0"
                  title={language === 'SW' ? 'Ondoa kiungo cha oda' : 'Unlink customer order'}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Cart items panel */}
            <div className="sm:flex-1 sm:overflow-y-auto min-h-0 p-3 sm:p-4 space-y-3">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 text-center py-10">
                  <ShoppingCart className="h-8 w-8 text-slate-300 mb-2" />
                  <p className="font-bold text-xs uppercase text-slate-650">{t.cartEmpty}</p>
                  <p className="text-[10px] text-slate-405 mt-1">Select products or scan barcodes to begin sales ledger logging.</p>
                </div>
              ) : (
                cart.map((item) => {
                  const liveProd = products.find((p) => p.id === item.product.id) || item.product;
                  const thumbUrl = getProductThumbUrl(liveProd);
                  const thumbKey = `${liveProd.id}::${thumbUrl.slice(0, 64)}`;
                  const expStatus = isPharmacyMode && !item.isUnlisted ? getExpiryStatus(liveProd.expiryDate) : 'ok';
                  const dosagePresets = language === 'SW' ? DOSAGE_PRESETS_SW : DOSAGE_PRESETS_EN;
                  return (
                  <div 
                    key={item.product.id}
                    className={`p-2.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border text-xs animate-fade-in space-y-2 ${
                      expStatus === 'expired'
                        ? 'border-red-300 dark:border-red-800 bg-red-50/40 dark:bg-red-950/20'
                        : expStatus === 'soon'
                          ? 'border-amber-300 dark:border-amber-800'
                          : 'border-slate-100 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="h-12 w-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 overflow-hidden shrink-0 flex items-center justify-center">
                        {thumbUrl && !failedThumbKeys[thumbKey] ? (
                          <img
                            src={thumbUrl}
                            alt={liveProd.name}
                            className="h-full w-full object-cover"
                            referrerPolicy="no-referrer"
                            onError={() => setFailedThumbKeys((prev) => ({ ...prev, [thumbKey]: true }))}
                          />
                        ) : (
                          <Package className="h-5 w-5 text-slate-300" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 pr-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="font-bold text-slate-900 dark:text-white line-clamp-1">{item.product.name}</h4>
                          {item.isUnlisted && (
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-200 text-slate-900 border border-slate-300 shrink-0">
                              {language === 'SW' ? 'Nje ya Orodha' : 'Unlisted'}
                            </span>
                          )}
                          {expStatus !== 'ok' && (
                            <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded shrink-0 ${
                              expStatus === 'expired' ? 'bg-red-600 text-white' : 'bg-amber-500 text-white'
                            }`}>
                              {expStatus === 'expired'
                                ? (language === 'SW' ? 'IMEISHA MUDA' : 'EXPIRED')
                                : (language === 'SW' ? 'Karibu Exp' : 'Expiring Soon')}
                            </span>
                          )}
                        </div>
                        {(item.unlistedDetails || item.product.description) && item.isUnlisted && (
                          <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">
                            {item.unlistedDetails || item.product.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-2">
                          <span className="text-[10px] text-slate-400 font-mono">
                            TZS {(pricingMode === 'Wholesale' ? (item.product.wholesalePrice || item.product.sellingPrice) : item.product.sellingPrice).toLocaleString()} {item.product.unit ? '/'+item.product.unit : ''}
                            {pricingMode === 'Wholesale' && !item.isUnlisted && <span className="text-[8px] text-slate-700 dark:text-slate-300 font-black ml-1 uppercase">(Wholesale)</span>}
                          </span>
                          {item.discount > 0 && <span className="text-[10px] text-slate-700 font-bold">(- TZS {item.discount.toLocaleString()})</span>}
                        </div>
                        {isPharmacyMode && (liveProd.batchNumber || liveProd.expiryDate) && (
                          <div className="text-[9.5px] font-mono text-slate-500 mt-0.5">
                            {[
                              liveProd.batchNumber ? `Batch: ${liveProd.batchNumber}` : '',
                              liveProd.expiryDate ? `Exp: ${liveProd.expiryDate}` : ''
                            ].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </div>

                      {/* Adjust Quantities Control (Thumb-friendly tap targets on mobile) */}
                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <button 
                          type="button"
                          onClick={() => updateCartQty(item.product.id, item.quantity - 1)}
                          className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center bg-white dark:bg-slate-950 border border-slate-300 rounded-xl sm:rounded-lg hover:bg-slate-100 active:scale-95 cursor-pointer touch-manipulation"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="h-4 w-4 sm:h-3 sm:w-3" />
                        </button>
                        <span className="font-extrabold font-mono text-center w-7 text-sm sm:text-xs tabular-nums">{item.quantity}</span>
                        <button 
                          type="button"
                          onClick={() => updateCartQty(item.product.id, item.quantity + 1)}
                          className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center bg-white dark:bg-slate-950 border border-slate-300 rounded-xl sm:rounded-lg hover:bg-slate-100 active:scale-95 cursor-pointer touch-manipulation"
                          aria-label="Increase quantity"
                        >
                          <Plus className="h-4 w-4 sm:h-3 sm:w-3" />
                        </button>

                        <button 
                          type="button"
                          onClick={() => removeFromCart(item.product.id)}
                          className="h-9 w-9 sm:h-7 sm:w-7 flex items-center justify-center text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 active:scale-95 cursor-pointer touch-manipulation"
                          aria-label="Remove item"
                        >
                          <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Pharmacy Mode: Per-Item Dosage / Usage Description */}
                    {isPharmacyMode && (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <Pill className="h-3 w-3 text-teal-600 shrink-0" />
                          <input
                            type="text"
                            value={item.dosageNote || ''}
                            onChange={(e) => updateCartDosageNote(item.product.id, e.target.value)}
                            placeholder={language === 'SW' ? 'Maelezo ya matumizi (mf. 1×3 baada ya chakula)...' : 'Dosage / usage note (e.g. 1×3 after meals)...'}
                            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                          />
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {dosagePresets.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => appendCartDosagePreset(item.product.id, preset)}
                              className="text-[9.5px] font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-teal-400 hover:text-teal-700 dark:hover:text-teal-300 cursor-pointer transition-colors"
                            >
                              + {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  );
                })
              )}
            </div>

            {/* Adjust Discounts / Payments panel */}
            {cart.length > 0 && (
              <div className="p-4 border-t border-slate-150 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/10 space-y-3 shrink-0">
                
                {/* Discount Adjustment */}
                <div className="flex gap-2">
                  <div className="flex-1 flex gap-1 items-center bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 text-xs">
                    <Percent className="h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="number"
                      placeholder="Flat global sale rebate discount..."
                      value={globalDiscount || ''}
                      onChange={(e) => setGlobalDiscount(Number(e.target.value))}
                      className="w-full bg-transparent py-1.5 focus:outline-none"
                    />
                  </div>
                  <div className="flex gap-1 items-center bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2 text-xs w-24">
                    <span className="text-[11px] font-bold text-slate-400">VAT %:</span>
                    <input
                      type="number"
                      value={taxRate}
                      onChange={(e) => setTaxRate(Number(e.target.value))}
                      className="w-full font-bold bg-transparent py-1.5 pr-1 focus:outline-none text-right"
                    />
                  </div>
                </div>

                {/* Structured Payment Mode Selection */}
                <div className="space-y-1">
                  <label className="text-[10px] text-slate-400 uppercase font-black tracking-wider block">Receipt Payment System</label>
                  
                  <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                    {['Cash', 'Bank Transfer', 'Visa', 'Mastercard', 'M-Pesa', 'Tigo Pesa', 'Airtel Money', 'Halopesa'].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setPaymentMethod(m);
                          setSplitPayment(false);
                        }}
                        className={`text-[11px] px-2.5 py-1.5 rounded-lg font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                          paymentMethod === m && !splitPayment
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                            : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200/90 hover:bg-slate-50 dark:border-slate-800'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setSplitPayment(!splitPayment)}
                      className={`text-[11px] px-2.5 py-1.5 rounded-lg font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                        splitPayment
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200/90 hover:bg-slate-50 dark:border-slate-800'
                      }`}
                    >
                      Split Payments
                    </button>
                  </div>
                </div>

                {/* Split payments fields */}
                {splitPayment && (
                  <div className="grid grid-cols-3 gap-2 p-2 bg-slate-100 dark:bg-slate-900 border border-slate-200 rounded-lg text-[10px]">
                    <div>
                      <label className="font-bold text-slate-500">Cash Amount</label>
                      <input
                        type="number"
                        value={splitAmounts.Cash || ''}
                        onChange={(e) => setSplitAmounts({ ...splitAmounts, Cash: Number(e.target.value) })}
                        className="w-full bg-white dark:bg-slate-950 border rounded p-1 text-xs mt-1"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-500">Card Amount</label>
                      <input
                        type="number"
                        value={splitAmounts.Card || ''}
                        onChange={(e) => setSplitAmounts({ ...splitAmounts, Card: Number(e.target.value) })}
                        className="w-full bg-white dark:bg-slate-950 border rounded p-1 text-xs mt-1"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-500">Mobile Money</label>
                      <input
                        type="number"
                        value={splitAmounts.Mobile || ''}
                        onChange={(e) => setSplitAmounts({ ...splitAmounts, Mobile: Number(e.target.value) })}
                        className="w-full bg-white dark:bg-slate-950 border rounded p-1 text-xs mt-1"
                      />
                    </div>
                  </div>
                )}

                {/* Fast Cash Change Calculator & Quick TZS Banknote Buttons */}
                {paymentMethod === 'Cash' && !splitPayment && (() => {
                  const cashNum = Number(amountPaid) || 0;
                  const diff = cashNum - grandTotal;
                  const hasInput = amountPaid.trim() !== '' && cashNum > 0;
                  const notes = [1000, 2000, 5000, 10000, 20000, 50000];
                  return (
                    <div className="p-3 bg-white dark:bg-slate-950 border border-teal-200 dark:border-slate-800 rounded-xl space-y-2.5 shadow-2xs">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          {language === 'SW' ? 'Kikokotoo cha Chenji (Pesa Taslimu)' : 'Cash Change Calculator'}
                        </label>
                        {hasInput && (
                          <button
                            type="button"
                            onClick={() => setAmountPaid('')}
                            className="text-[10px] font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                          >
                            {language === 'SW' ? 'Futa' : 'Clear'}
                          </button>
                        )}
                      </div>

                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">
                          TZS
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={amountPaid}
                          onChange={(e) => setAmountPaid(e.target.value)}
                          placeholder={language === 'SW' ? 'Weka kiasi mteja alichokupa...' : 'Enter cash received from customer...'}
                          className="w-full min-h-[42px] pl-11 pr-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 tabular-nums"
                        />
                      </div>

                      <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAmountPaid(String(grandTotal))}
                          className={`min-h-[38px] px-1.5 py-1.5 rounded-lg text-[10px] font-extrabold border transition-all cursor-pointer touch-manipulation active:scale-95 ${
                            cashNum === grandTotal && hasInput
                              ? 'bg-teal-700 text-white border-teal-700'
                              : 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
                          }`}
                        >
                          {language === 'SW' ? 'Kamili' : 'Exact'}
                        </button>
                        {notes.map((note) => {
                          const isSelected = cashNum === note && hasInput;
                          return (
                            <button
                              key={note}
                              type="button"
                              onClick={() => setAmountPaid(String(note))}
                              className={`min-h-[38px] px-1 py-1.5 rounded-lg text-[10px] font-mono font-bold border transition-all cursor-pointer touch-manipulation active:scale-95 tabular-nums ${
                                isSelected
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              {note >= 1000 ? `${note / 1000}k` : note}
                            </button>
                          );
                        })}
                      </div>

                      {hasInput && (
                        <div className={`px-3 py-2 rounded-lg flex items-center justify-between text-xs font-bold ${
                          diff > 0
                            ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                            : diff === 0
                              ? 'bg-teal-50 border border-teal-200 text-teal-900'
                              : 'bg-amber-50 border border-amber-200 text-amber-900'
                        }`}>
                          <span>
                            {diff > 0
                              ? (language === 'SW' ? 'Chenji ya Mteja:' : 'Change Due:')
                              : diff === 0
                                ? (language === 'SW' ? 'Malipo Kamili:' : 'Exact Payment:')
                                : (language === 'SW' ? 'Bado / Pungufu:' : 'Short By:')}
                          </span>
                          <span className="font-mono text-sm font-black tabular-nums">
                            {diff === 0 ? 'TZS 0' : `TZS ${Math.abs(diff).toLocaleString()}`}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Financial Ledger Calculation Summary */}
                <div className="text-xs space-y-1 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div className="flex justify-between text-slate-450 font-medium">
                    <span>{t.subtotal}</span>
                    <span className="font-mono">TZS {subTotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-slate-450 font-medium">
                    <span>{t.discount}</span>
                    <span className="font-mono text-slate-700">- TZS {totalDiscount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-slate-450 font-medium">
                    <span>{t.tax} ({taxRate}%)</span>
                    <span className="font-mono">TZS {taxAmount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-slate-900 dark:text-white font-black text-base sm:text-sm border-t border-slate-100 dark:border-slate-800 pt-1.5">
                    <span>{t.total}</span>
                    <span className="font-mono text-slate-900 dark:text-white tabular-nums">
                      TZS {grandTotal.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Pharmacy Mode: Optional Patient / Prescriber / Prescription Ref */}
                {isPharmacyMode && (
                  <div className="border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowRxDetails((prev) => !prev)}
                      className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Pill className="h-3.5 w-3.5 text-teal-600" />
                        {language === 'SW' ? 'Taarifa za Mgonjwa & Daktari (Hiari)' : 'Patient & Prescription Info (Optional)'}
                        {(patientName || prescriberName || prescriptionRef) && (
                          <span className="h-2 w-2 rounded-full bg-teal-600" />
                        )}
                      </span>
                      {showRxDetails ? <ChevronUp className="h-3.5 w-3.5 text-slate-500" /> : <ChevronDown className="h-3.5 w-3.5 text-slate-500" />}
                    </button>
                    {showRxDetails && (
                      <div className="px-3 pb-3 pt-1 grid grid-cols-1 sm:grid-cols-3 gap-2 border-t border-slate-100 dark:border-slate-800">
                        <input
                          type="text"
                          value={patientName}
                          onChange={(e) => setPatientName(e.target.value)}
                          placeholder={language === 'SW' ? 'Jina la mgonjwa' : 'Patient name'}
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                        <input
                          type="text"
                          value={prescriberName}
                          onChange={(e) => setPrescriberName(e.target.value)}
                          placeholder={language === 'SW' ? 'Jina la daktari' : 'Prescriber / Doctor'}
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                        <input
                          type="text"
                          value={prescriptionRef}
                          onChange={(e) => setPrescriptionRef(e.target.value)}
                          placeholder={language === 'SW' ? 'Namba ya cheti (Rx)' : 'Prescription Ref (Rx)'}
                          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-[11px] font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Inline Expired Item Confirmation Banner */}
                {expiredWarningItems && expiredWarningItems.length > 0 && (
                  <div className="p-3 rounded-xl border border-red-300 bg-red-50 text-red-900 text-xs space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          {language === 'SW'
                            ? 'Onyo: Kuna dawa iliyoisha muda wa matumizi (Expired)!'
                            : 'Warning: Expired medicine detected in cart!'}
                        </p>
                        <p className="text-[11px] mt-0.5">{expiredWarningItems.join(', ')}</p>
                      </div>
                    </div>
                    <div className="flex gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setExpiredWarningItems(null)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-800 font-bold text-[11px] cursor-pointer"
                      >
                        {language === 'SW' ? 'Ghairi' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCheckoutSubmit(true)}
                        className="px-2.5 py-1 rounded-lg bg-red-700 text-white font-bold text-[11px] cursor-pointer"
                      >
                        {language === 'SW' ? 'Endelea Hivyo Hivyo' : 'Proceed Anyway'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Action Buttons Footer */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleHoldCart}
                    className="w-full min-h-[48px] sm:min-h-[40px] border border-slate-300 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 active:scale-[0.98] font-bold py-2.5 rounded-xl sm:rounded-lg text-xs leading-none flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    <Coins className="h-4 w-4 text-slate-500" />
                    {t.holdOrder}
                  </button>
                  
                  <button
                    type="button"
                    onClick={() => handleCheckoutSubmit(false)}
                    className="w-full min-h-[48px] sm:min-h-[40px] bg-teal-700 hover:bg-teal-800 active:scale-[0.98] text-white font-black py-2.5 rounded-xl sm:rounded-lg text-xs leading-none flex items-center justify-center gap-1.5 shadow-sm cursor-pointer touch-manipulation"
                  >
                    <CheckCircle2 className="h-4.5 w-4.5" />
                    {t.checkout}
                  </button>
                </div>

              </div>
            )}
          </div>
          </div>

          {/* Mobile Sticky Cart Action Bar while browsing Catalog */}
          {mobilePosTab === 'catalog' && cart.length > 0 && (
            <div className="sm:hidden fixed bottom-3 left-3 right-3 z-30 bg-slate-900 text-white rounded-2xl px-4 py-3 shadow-xl border border-slate-700 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                  {language === 'SW' ? `${cart.length} bidhaa kikapuni` : `${cart.length} item(s) in cart`}
                </div>
                <div className="text-sm font-black font-mono tabular-nums truncate">
                  TZS {grandTotal.toLocaleString()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobilePosTab('cart');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm"
              >
                <ShoppingCart className="h-4 w-4" />
                <span>{language === 'SW' ? 'Fungua Kikapu →' : 'Open Cart →'}</span>
              </button>
            </div>
          )}
        </div>
      ) : posSection === 'orders' ? (
        <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <ClipboardList className="h-4 w-4 text-slate-700" />
                <span>
                  {language === 'SW'
                    ? 'Oda za Wateja (Thibitisha & Peleka Kwenye Malipo POS)'
                    : 'Customer Orders Tracker (Confirm & Send to POS Payment)'}
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {language === 'SW'
                  ? 'Fuatilia oda za wateja waliotuma kwa QR Code au Tablet, pokea/thibitisha, kisha ingiza kwenye kaunta ya POS kufanya malipo.'
                  : 'Track incoming QR and tablet orders, confirm or comment live, and load any accepted order straight into POS checkout.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void loadPosCustomerOrders(currentBranch)}
              disabled={posOrdersLoading}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${posOrdersLoading ? 'animate-spin' : ''}`} />
              <span>{language === 'SW' ? 'Onyesha Oda za Sasa' : 'Refresh Orders'}</span>
            </button>
          </div>

          <div className="flex flex-col md:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={posOrdersSearch}
                onChange={e => setPosOrdersSearch(e.target.value)}
                placeholder={
                  language === 'SW'
                    ? 'Tafuta kwa #ORD-..., jina la mteja, simu au bidhaa...'
                    : 'Search by #ORD-..., customer name, phone, or item...'
                }
                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
              {(['All', 'Pending', 'Received', 'Confirmed', 'Completed', 'Rejected'] as const).map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setPosOrdersStatusFilter(st)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                    posOrdersStatusFilter === st
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-white'
                  }`}
                >
                  {st === 'All'
                    ? language === 'SW'
                      ? 'Zote'
                      : 'All'
                    : st === 'Pending'
                    ? language === 'SW'
                      ? 'Mpya'
                      : 'Pending'
                    : st === 'Received'
                    ? language === 'SW'
                      ? 'Imepokelewa'
                      : 'Received'
                    : st === 'Confirmed'
                    ? language === 'SW'
                      ? 'Imekubaliwa'
                      : 'Confirmed'
                    : st === 'Completed'
                    ? language === 'SW'
                      ? 'Imelipwa'
                      : 'Completed'
                    : language === 'SW'
                    ? 'Imekataliwa'
                    : 'Rejected'}
                </button>
              ))}
            </div>
          </div>

          {filteredPosCustomerOrders.length === 0 ? (
            <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center text-slate-500">
              {language === 'SW'
                ? 'Hakuna oda za wateja zilizopatikana kwa sasa.'
                : 'No matching customer orders found right now.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredPosCustomerOrders.map(ord => {
                const stMeta = getOrderStatusMeta(ord.status, language === 'SW');
                const draftNote = posOrderCommentDrafts[ord.id] ?? ord.sellerComment ?? '';
                const isActionable =
                  ord.status === 'Pending' || ord.status === 'Received' || ord.status === 'Confirmed';

                return (
                  <div
                    key={ord.id}
                    className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                            #{ord.orderNumber}
                          </strong>
                          <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${stMeta.badgeClasses}`}>
                            {stMeta.label}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {new Date(ord.createdAtClient).toLocaleString()}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1 font-semibold text-slate-800 dark:text-slate-100">
                            <User className="h-3.5 w-3.5 text-slate-400" />
                            <span>{ord.customerName}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Phone className="h-3.5 w-3.5 text-slate-400" />
                            <span>{ord.customerPhone}</span>
                          </span>
                          <span>
                            {ord.fulfillmentMode === 'pickup'
                              ? language === 'SW'
                                ? 'Kuchukulia Dukani'
                                : 'Shop Pickup'
                              : `Delivery: ${ord.deliveryAddress || '-'}`}
                          </span>
                        </div>
                        {(ord.paymentNetwork || ord.paymentReference) && (
                          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-800 text-[10.5px] font-mono font-bold mt-1">
                            <span>
                              {language === 'SW' ? 'Malipo:' : 'Payment:'} {ord.paymentNetwork || 'Mobile Money'}
                            </span>
                            {ord.paymentReference && <span>· Ref: {ord.paymentReference}</span>}
                          </div>
                        )}
                      </div>

                      <div className="text-right space-y-1">
                        <strong className="font-mono text-sm font-extrabold text-slate-900 dark:text-white block tabular-nums">
                          TZS {Number(ord.totalAmount || 0).toLocaleString()}
                        </strong>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={downloadingOrderPdfId === ord.id}
                            onClick={async () => {
                              setDownloadingOrderPdfId(ord.id);
                              try {
                                await downloadOrderA4Pdf(ord, posShopMetaForPrint, language === 'SW');
                              } finally {
                                setDownloadingOrderPdfId(null);
                              }
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <FileText className="h-3 w-3 text-slate-300" />
                            <span>{downloadingOrderPdfId === ord.id ? '...' : 'PDF'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => printOrderThermalSlip(ord, posShopMetaForPrint, language === 'SW', 80)}
                            className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="h-3 w-3 text-slate-700" />
                            <span>Thermal</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-2.5 space-y-1 text-[11px]">
                      {ord.items.map((it, idx) => (
                        <div key={`${ord.id}-pos-${idx}`} className="flex justify-between gap-2">
                          <span className="text-slate-700 dark:text-slate-200 truncate">
                            {idx + 1}. {it.name} × {it.quantity}
                          </span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                            TZS {(it.sellingPrice * it.quantity).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2">
                      <div className="relative flex-1">
                        <MessageSquareText className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-600" />
                        <input
                          type="text"
                          maxLength={300}
                          value={draftNote}
                          onChange={e =>
                            setPosOrderCommentDrafts(prev => ({
                              ...prev,
                              [ord.id]: e.target.value
                            }))
                          }
                          placeholder={
                            language === 'SW'
                              ? 'Andika ujumbe kwa mteja (mf. "Karibu kulipia kaunta")...'
                              : 'Send live note to customer (e.g. "Ready at counter for payment")...'
                          }
                          className="w-full bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-[11px] text-slate-900 dark:text-white"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={updatingPosOrderId === ord.id}
                        onClick={() => void handlePosOrderStatusAction(ord, ord.status, draftNote)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] cursor-pointer shrink-0"
                      >
                        {language === 'SW' ? 'Tuma Maoni' : 'Save Note'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {ord.status === 'Pending' && (
                        <button
                          type="button"
                          disabled={updatingPosOrderId === ord.id}
                          onClick={() => void handlePosOrderStatusAction(ord, 'Received')}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{language === 'SW' ? 'Pokea (Received)' : 'Mark Received'}</span>
                        </button>
                      )}
                      {(ord.status === 'Pending' || ord.status === 'Received') && (
                        <button
                          type="button"
                          disabled={updatingPosOrderId === ord.id}
                          onClick={() => void handlePosOrderStatusAction(ord, 'Confirmed')}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        >
                          <CheckSquare className="h-3.5 w-3.5" />
                          <span>{language === 'SW' ? 'Thibitisha (Confirm)' : 'Confirm Order'}</span>
                        </button>
                      )}
                      {isActionable && (
                        <>
                          <button
                            type="button"
                            onClick={() => loadOrderIntoPOSCart(ord)}
                            className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <ShoppingCart className="h-3.5 w-3.5" />
                            <span>
                              {language === 'SW'
                                ? 'Ingiza POS & Fanya Malipo'
                                : 'Load into POS & Pay'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={updatingPosOrderId === ord.id}
                            onClick={() => void handlePosOrderStatusAction(ord, 'Rejected')}
                            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-semibold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-60"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>{language === 'SW' ? 'Kataa' : 'Reject'}</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-6">
          
          {/* Quick Invoice / Receipt Verifier Action Banner */}
          <div className="bg-slate-100 dark:bg-slate-900 p-4 rounded-2xl border border-slate-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-slate-900 text-white shadow-sm shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h4 className="font-sans font-black text-xs uppercase tracking-wider text-slate-900 dark:text-white">
                  {language === 'SW' ? 'Ukaguzi wa Risiti na Ankara (Receipt & Invoice Authenticity)' : 'Invoice & Receipt Verification Center'}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {language === 'SW' ? 'Soma QR code au namba ya risiti ya mteja kuthibitisha uhalisi na taarifa za mauzo.' : 'Scan customer receipt QR or type invoice ID to verify fiscal authenticity and audit ledger.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setScannerMode('invoice');
                setIsScannerOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-xs uppercase flex items-center gap-2 cursor-pointer shadow-sm transition-colors shrink-0"
            >
              <Camera className="h-4 w-4" />
              <span>{language === 'SW' ? 'Kagua Risiti kwa Kamera' : 'Scan Receipt via Camera'}</span>
            </button>
          </div>

          {/* Main Top Header Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Daily card */}
            <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden flex flex-col justify-between">
              <div className="absolute top-0 right-0 h-16 w-16 bg-slate-100 rounded-bl-full flex items-center justify-center font-black text-xl text-slate-700 select-none">D</div>
              <div>
                <span className="text-[10px] font-black text-slate-600 dark:text-slate-400 uppercase tracking-widest block">Today's Sales (Daily)</span>
                <strong className="text-2xl font-mono text-slate-800 dark:text-white block mt-2">TZS {sellingStats.dailySum.toLocaleString()}</strong>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-[10.5px]">
                <span className="text-slate-400 font-medium">Receipts Count:</span>
                <span className="font-extrabold bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-200 px-2 py-0.5 rounded font-mono">{sellingStats.dailyCount} sales</span>
              </div>
            </div>

            {/* Weekly card */}
            <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden flex flex-col justify-between">
              <div className="absolute top-0 right-0 h-16 w-16 bg-slate-100 rounded-bl-full flex items-center justify-center font-black text-xl text-slate-700 select-none">W</div>
              <div>
                <span className="text-[10px] font-black text-slate-600 dark:text-slate-400 uppercase tracking-widest block">This Week's Sales (Weekly)</span>
                <strong className="text-2xl font-mono text-slate-800 dark:text-white block mt-2">TZS {sellingStats.weeklySum.toLocaleString()}</strong>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-[10.5px]">
                <span className="text-slate-400 font-medium">Receipts Count:</span>
                <span className="font-extrabold bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-200 px-2 py-0.5 rounded font-mono">{sellingStats.weeklyCount} sales</span>
              </div>
            </div>

            {/* Monthly card */}
            <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden flex flex-col justify-between">
              <div className="absolute top-0 right-0 h-16 w-16 bg-slate-100 rounded-bl-full flex items-center justify-center font-black text-xl text-slate-700 select-none">M</div>
              <div>
                <span className="text-[10px] font-black text-slate-600 dark:text-slate-400 uppercase tracking-widest block">This Month's Sales (Monthly)</span>
                <strong className="text-2xl font-mono text-slate-800 dark:text-white block mt-2">TZS {sellingStats.monthlySum.toLocaleString()}</strong>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-[10.5px]">
                <span className="text-slate-400 font-medium">Receipts Count:</span>
                <span className="font-extrabold bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-200 px-2 py-0.5 rounded font-mono">{sellingStats.monthlyCount} sales</span>
              </div>
            </div>

          </div>

          {/* Detailed Receipts Ledger List */}
          <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-xs font-black uppercase text-slate-800 dark:text-slate-100 tracking-wider">Sales Transaction Ledger</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">All completed point-of-sale transactions recorded for this branch.</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-bold text-slate-400">Branch: {currentBranch}</span>
                <TableColumnToggle
                  columns={posHistoryCols}
                  visibleMap={posColCtrl.visibleMap}
                  onToggle={posColCtrl.toggleColumn}
                  onShowAll={posColCtrl.showAllColumns}
                />
              </div>
            </div>

            {sellingStats.rawList.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No sales ledger entries recorded for this branch yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b text-slate-400 uppercase text-[9px] tracking-wider font-extrabold">
                      {posColCtrl.isVisible('ref') && <th className="py-2.5">Ref ID</th>}
                      {posColCtrl.isVisible('date') && <th className="py-2.5">Date</th>}
                      {posColCtrl.isVisible('desc') && <th className="py-2.5">Description</th>}
                      {posColCtrl.isVisible('cashier') && <th className="py-2.5">Cashier &amp; Shift</th>}
                      {posColCtrl.isVisible('amount') && <th className="py-2.5 text-right">Amount Paid</th>}
                      {posColCtrl.isVisible('qr') && <th className="py-2.5 text-right">QR / Label</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-905 leading-relaxed font-medium">
                    {sellingStats.rawList.slice(0, 50).map((tx) => (
                      <tr key={tx.id} className="text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900/40">
                        {posColCtrl.isVisible('ref') && (
                          <td className="py-2.5 font-mono text-[10px] font-bold text-slate-900 dark:text-slate-200">{tx.id.replace('txn-pos-', '')}</td>
                        )}
                        {posColCtrl.isVisible('date') && (
                          <td className="py-2.5 font-mono text-[10.5px] font-bold whitespace-nowrap">{tx.date}</td>
                        )}
                        {posColCtrl.isVisible('desc') && (
                          <td className="py-2.5 font-sans">
                            <span className="block font-semibold line-clamp-1 max-w-sm">{tx.description}</span>
                            <span className="text-[9px] text-slate-450 block font-mono">Payment Method: <strong>{tx.paymentMethod}</strong></span>
                          </td>
                        )}
                        {posColCtrl.isVisible('cashier') && (
                          <td className="py-2.5 font-sans text-[10.5px] whitespace-nowrap">{tx.performedBy || 'Default Agent'}</td>
                        )}
                        {posColCtrl.isVisible('amount') && (
                          <td className="py-2.5 text-right font-mono font-bold text-slate-900 dark:text-white text-[12px]">
                            TZS {tx.amount.toLocaleString()}
                          </td>
                        )}
                        {posColCtrl.isVisible('qr') && (
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                openQRGenerator({
                                  type: 'custom',
                                  customCode: tx.id.replace('txn-pos-', ''),
                                  customTitle: `POS Transaction ${tx.id.replace('txn-pos-', '')}`
                                });
                              }}
                              className="p-1 px-2 rounded bg-slate-100 dark:bg-slate-900 text-slate-800 hover:bg-slate-900 hover:text-white text-[10px] font-bold border border-slate-200 inline-flex items-center gap-1 cursor-pointer transition-all"
                              title="Generate QR Code for this transaction"
                            >
                              <QrCode className="h-3 w-3" />
                              <span>QR</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* POS WhatsApp Sharing Modal */}
      {isWhatsAppPosOpen && completedOrder && (
        <div className="fixed inset-0 bg-slate-900/85 z-[100] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in text-xs">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl text-slate-700 dark:text-slate-300">
            
            {/* Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-slate-200 dark:bg-slate-800 text-slate-900 rounded-lg">
                  <Send className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white uppercase tracking-tight text-[11px]">
                    {language === 'SW' ? 'Tuma Risiti kupitia WhatsApp' : 'Send POS Receipt via WhatsApp'}
                  </h3>
                  <p className="text-[9.5px] text-slate-400 font-medium">
                    Order: <strong className="font-mono text-slate-900 dark:text-white">{completedOrder.invoiceNumber || completedOrder.orderId}</strong>
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsWhatsAppPosOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 transition-colors"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-5 space-y-4">
              
              {/* Phone target input */}
              <div className="space-y-1">
                <label className="text-[10.5px] font-black uppercase text-slate-400 tracking-wider block">
                  {language === 'SW' ? 'Namba ya Simu ya Mteja:' : 'Client WhatsApp Line:'}
                </label>
                <input
                  type="tel"
                  placeholder="e.g. 255712345678"
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white tracking-widest focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <span className="text-[9px] text-slate-405 block leading-normal italic">
                  * Pre-seed international formats with country indices (e.g., 255 for TZ: 2557XXXXXXXX).
                </span>
              </div>

              {/* Format Select options */}
              <div className="space-y-1.5">
                <label className="text-[10.5px] font-black uppercase text-slate-400 tracking-wider block">
                  {language === 'SW' ? 'Chagua Umbizo la Nyaraka:' : 'Select Share Format:'}
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setWhatsappFormat('pdf')}
                    className={`p-3 rounded-xl border font-bold text-[10.5px] text-center flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      whatsappFormat === 'pdf'
                        ? 'bg-slate-900/10 border-slate-900 text-slate-900 dark:text-white font-extrabold shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-450 hover:bg-slate-100'
                    }`}
                  >
                    <QrCode className="h-4 w-4" />
                    <span>{language === 'SW' ? 'Link ya Cheti cha PDF' : 'PDF Certificate Link'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setWhatsappFormat('summary')}
                    className={`p-3 rounded-xl border font-bold text-[10.5px] text-center flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      whatsappFormat === 'summary'
                        ? 'bg-slate-900/10 border-slate-900 text-slate-900 dark:text-white font-extrabold shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-205 dark:border-slate-800 text-slate-450 hover:bg-slate-100'
                    }`}
                  >
                    <FileText className="h-4 w-4" />
                    <span>{language === 'SW' ? 'Muhtasari wa Maandishi' : 'Text Summary Report'}</span>
                  </button>
                </div>
              </div>

              {/* Preview block */}
              <div className="space-y-1 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200 dark:border-slate-805">
                <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400 block pb-1 border-b border-dashed border-slate-200 dark:border-slate-800">
                  {language === 'SW' ? 'Hakiki Ujumbe Utakaotuma:' : 'Live Message Preview:'}
                </span>
                <div className="pt-2 text-[10px] text-slate-600 dark:text-slate-300 font-mono whitespace-pre-wrap leading-relaxed select-text overflow-y-auto max-h-[120px]">
                  {(() => {
                    const qrUrl = `${window.location.origin}/verify?type=receipt&id=${completedOrder.orderId}&invoice=${completedOrder.invoiceNumber}&amount=${completedOrder.grandTotal}&date=${encodeURIComponent(completedOrder.timestamp)}`;
                    if (whatsappFormat === 'pdf') {
                      return language === 'SW'
                        ? `*RISITI YAKO YA MALIPO - ${completedOrder.invoiceNumber || completedOrder.orderId.substring(0,8)}*\n\nHabari Mteja,\nHapa kuna risiti yako kielektroniki.\n\n*Kiasi Kilicholipwa:* TZS ${completedOrder.grandTotal.toLocaleString()}\n*Tarehe na Saa:* ${completedOrder.timestamp}\n\nPakua na uhakiki PDF ya risiti yako hapa:\n🔗 ${qrUrl}`
                        : `*OFFICIAL SALES RECEIPT - ${completedOrder.invoiceNumber || completedOrder.orderId.substring(0,8)}*\n\nHello Valued Client,\nThank you for choosing us. Here is your checkout receipt confirmation.\n\n*Grand Total:* TZS ${completedOrder.grandTotal.toLocaleString()}\n*Timestamp:* ${completedOrder.timestamp}\n\nVerify and download your PDF ticket here:\n🔗 ${qrUrl}`;
                    } else {
                      const listItemsText = completedOrder.items?.slice(0, 3).map(it => {
                        const prodName = it.product?.name || 'Bidhaa';
                        const unitPrice = it.product?.sellingPrice || 0;
                        return `• ${prodName} x${it.quantity} = TZS ${(unitPrice * it.quantity).toLocaleString()}`;
                      }).join('\n') || '';
                      const dots = (completedOrder.items?.length || 0) > 3 ? '\n• ...' : '';

                      return language === 'SW'
                        ? `*MUHTASARI WA MAUZI - ${completedOrder.invoiceNumber || completedOrder.orderId.substring(0,8)}*\n\nMteja: Walk-In Customer\n\n*BIDHAA ZILIZONUNULIWA:*\n${listItemsText}${dots}\n\n*Kiasi Jumla:* TZS ${completedOrder.grandTotal.toLocaleString()}\n*Njia:* ${completedOrder.paymentMethod}\n\n🔗 ${qrUrl}`
                        : `*SALES RECEIPT SUMMARY - ${completedOrder.invoiceNumber || completedOrder.orderId.substring(0,8)}*\n\nClient: Walk-In Customer\n\n*ITEMS PURCHASED:*\n${listItemsText}${dots}\n\n*Grand Total:* TZS ${completedOrder.grandTotal.toLocaleString()}\n*Method:* ${completedOrder.paymentMethod}\n\n🔗 ${qrUrl}`;
                    }
                  })()}
                </div>
              </div>

            </div>

            {/* Footer */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsWhatsAppPosOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-705 text-slate-700 dark:text-slate-300 font-extrabold uppercase rounded-lg tracking-wider cursor-pointer"
              >
                {language === 'SW' ? 'Ghairi' : 'Cancel'}
              </button>

              {(() => {
                const rawDigits = whatsappPhone.replace(/\D/g, '');
                const cleanedPhone = rawDigits.startsWith('0') && rawDigits.length >= 9 ? `255${rawDigits.slice(1)}` : rawDigits;
                const webOrigin = window.location.origin;
                const targetQR = `${webOrigin}/verify?type=receipt&id=${completedOrder.orderId}&invoice=${completedOrder.invoiceNumber}&amount=${completedOrder.grandTotal}&date=${encodeURIComponent(completedOrder.timestamp)}`;

                let fullTextStr = '';
                if (whatsappFormat === 'pdf') {
                  fullTextStr = language === 'SW'
                    ? `*RISITI YAKO YA MALIPO - ${completedOrder.invoiceNumber || completedOrder.orderId.substring(0,8)}*\n\nHabari Mteja wetu upendo,\nHapa kuna risiti ya kielektroniki thabiti ya malipo yako kutoka kwa mfumo mkuu wa biashara yetu.\n\n*Kiasi Kilicholipwa:* TZS ${completedOrder.grandTotal.toLocaleString()}\n*Tarehe na Saa:* ${completedOrder.timestamp}\n\nPakua na uhakiki PDF ya risiti yako kielektroniki hapo chini:\n${targetQR}\n\nAsante kwa kutupa nafasi ya kukuhudumia.`
                    : `*OFFICIAL SALES RECEIPT - ${completedOrder.invoiceNumber || completedOrder.orderId.substring(0,8)}*\n\nHello Valued Client,\nThank you for your business. Here is your checkout receipt transaction confirmation.\n\n*Grand Total:* TZS ${completedOrder.grandTotal.toLocaleString()}\n*Timestamp:* ${completedOrder.timestamp}\n\nVerify and download your PDF ticket here:\n${targetQR}\n\nWe look forward to serving you again!`;
                } else {
                  const completeItemsText = completedOrder.items?.map(it => {
                    const prodName = it.product?.name || 'Bidhaa';
                    const unitPrice = it.product?.sellingPrice || 0;
                    return `• ${prodName} x${it.quantity} = TZS ${(unitPrice * it.quantity).toLocaleString()}`;
                  }).join('\n') || '';

                  fullTextStr = language === 'SW'
                    ? `*MUHTASARI WA MAUZI - ${completedOrder.invoiceNumber || completedOrder.orderId.substring(0,8)}*\n\nMteja: Walk-In Customer\n\n*MCHANGANUO WA BIDHAA:*\n${completeItemsText}\n\n*Kiasi Jumla:* TZS ${completedOrder.grandTotal.toLocaleString()}\n*Njia ya Malipo:* ${completedOrder.paymentMethod}\n*Saa na Tarehe:* ${completedOrder.timestamp}\n\nAngalia cheti kielektroniki rasmi hapa:\n${targetQR}`
                    : `*SALES RECEIPT SUMMARY - ${completedOrder.invoiceNumber || completedOrder.orderId.substring(0,8)}*\n\nClient: Walk-In Customer\n\n*ITEMS PURCHASED:*\n${completeItemsText}\n\n*Grand Total:* TZS ${completedOrder.grandTotal.toLocaleString()}\n*Method:* ${completedOrder.paymentMethod}\n*Timestamp:* ${completedOrder.timestamp}\n\nSecure PDF verification link:\n${targetQR}`;
                }

                const phoneParam = cleanedPhone ? `phone=${cleanedPhone}&` : '';
                const outboundUrl = `https://api.whatsapp.com/send?${phoneParam}text=${encodeURIComponent(fullTextStr)}`;
                return (
                    <a
                      href={outboundUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setIsWhatsAppPosOpen(false)}
                      className="px-4.5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-extrabold uppercase rounded-lg flex items-center gap-1.5 tracking-wider cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{language === 'SW' ? 'Tuma Sasa' : 'Send WhatsApp'}</span>
                    </a>
                  );
                })()}
              </div>

            </div>
          </div>
        )}

        {/* Hardware Camera Barcode & QR Scanner Modal */}
        <CameraBarcodeScannerModal
          isOpen={isScannerOpen}
          onClose={() => {
            setIsScannerOpen(false);
            setLastScannedLabel(null);
            setContinuousScanCount(0);
          }}
          onScan={handlePOSScan}
          language={language}
          mode={scannerMode}
          allowContinuousToggle={scannerMode !== 'invoice'}
          continuousMode={isContinuousScan}
          onContinuousModeChange={enabled => {
            setIsContinuousScan(enabled);
            try {
              localStorage.setItem('DukaOS_POSContinuousScan', enabled ? '1' : '0');
            } catch {
              // ignore storage errors
            }
          }}
          lastScanLabel={lastScannedLabel}
          scanCount={continuousScanCount}
          title={
            scannerMode === 'invoice'
              ? (language === 'SW' ? 'Kagua Risiti / Ankara kwa Kamera' : 'Verify Invoice / Receipt via Camera')
              : (language === 'SW' ? 'Kichanganuzi cha Msimbo cha POS (Pro)' : 'POS Pro Barcode & QR Scanner')
          }
          subtitle={
            scannerMode === 'invoice'
              ? (language === 'SW' ? 'Lenga QR code au msimbo wa risiti ili kuithibitisha' : 'Scan receipt QR or invoice ID to verify authenticity')
              : (language === 'SW' ? 'Elekeza msimbo — washa Mfululizo kusoma bidhaa nyingi' : 'Point at barcode — enable Batch for rapid checkout')
          }
          suggestedItems={[
            ...products.slice(0, 3).map(p => ({ label: p.name, code: p.barcode || p.sku, type: 'product' as const })),
            ...db.getInvoices().slice(0, 2).map(inv => ({ label: `Invoice ${inv.invoiceNumber}`, code: inv.invoiceNumber, type: 'invoice' as const }))
          ]}
        />

        {/* Invoice / Receipt Verification Inspector Modal */}
        <InvoiceVerificationModal
          isOpen={isVerifyModalOpen}
          onClose={() => setIsVerifyModalOpen(false)}
          invoice={verifiedInvoice}
          scannedCode={verifiedCode}
          language={language}
          allProducts={products}
          onLoadIntoPOSCart={(items) => {
            setCart(prev => [...prev, ...items]);
            setIsVerifyModalOpen(false);
            setScanToast({
              message: language === 'SW' ? `Bidhaa ${items.length} zimewekwa kwenye cart!` : `${items.length} items loaded into POS cart!`,
              type: 'success'
            });
            setTimeout(() => setScanToast(null), 3500);
          }}
          onScanAnother={() => {
            setIsVerifyModalOpen(false);
            setScannerMode('invoice');
            setIsScannerOpen(true);
          }}
        />

        {/* End-of-Day Z-Report & Shift Reconciliation Modal */}
        <ZReportModal
          isOpen={isZReportOpen}
          onClose={() => setIsZReportOpen(false)}
          language={language}
          currentBranch={currentBranch}
          activeCashier={activeCashier}
          activeShift={activeShift}
          userEmail={userEmail}
        />

        {/* Quick Sell Unlisted Item Modal */}
        {isUnlistedModalOpen && (
          <div className="fixed inset-0 bg-slate-900/80 z-[105] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in text-xs">
            <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 flex justify-between items-center">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-xl bg-slate-900 text-white shadow-xs">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                  <div>
                    <h3 className="font-black text-slate-900 dark:text-white uppercase tracking-tight text-xs">
                      {language === 'SW' ? 'Uza Bidhaa Isiyokuwa Kwenye Orodha' : 'Sell Unlisted Item'}
                    </h3>
                    <p className="text-[10px] text-slate-600 dark:text-slate-400 font-semibold">
                      {language === 'SW'
                        ? 'Stoki itakupa tahadhari baada ya mauzo ili uisajili.'
                        : 'Stock will show a registration alert after sale.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsUnlistedModalOpen(false)}
                  className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleAddUnlistedToCart} className="p-5 space-y-4">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    {language === 'SW' ? 'Jina la Bidhaa *' : 'Product Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={unlistedName}
                    onChange={(e) => setUnlistedName(e.target.value)}
                    placeholder={language === 'SW' ? 'Mfano: Sabuni ya Omo 500g / Betri AA' : 'E.g. Omo Detergent 500g / AA Battery'}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    {language === 'SW' ? 'Maelezo ya Bidhaa (Details)' : 'Product Details / Notes'}
                  </label>
                  <textarea
                    rows={2}
                    value={unlistedDetails}
                    onChange={(e) => setUnlistedDetails(e.target.value)}
                    placeholder={language === 'SW' ? 'Mfano: Rangi, saizi, kampuni au maelezo yoyote muhimu...' : 'E.g. Color, size, brand, or extra notes...'}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="col-span-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      {language === 'SW' ? 'Bei (TZS) *' : 'Price (TZS) *'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={unlistedPrice}
                      onChange={(e) => setUnlistedPrice(e.target.value)}
                      placeholder="5000"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      {language === 'SW' ? 'Idadi *' : 'Quantity *'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={unlistedQty}
                      onChange={(e) => setUnlistedQty(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                  <div className="col-span-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      {language === 'SW' ? 'Kipimo' : 'Unit'}
                    </label>
                    <input
                      type="text"
                      value={unlistedUnit}
                      onChange={(e) => setUnlistedUnit(e.target.value)}
                      placeholder="pcs"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-800 dark:text-slate-200 leading-relaxed">
                  {language === 'SW'
                    ? 'Ukikamilisha mauzo, risiti na mapato yataingia kawaida, na orodha ya Stoki itatoa tahadhari ukirudi kuisajili bidhaa hii rasmi.'
                    : 'Upon checkout, the receipt and sales revenue are recorded normally, and your Stock list will show an alert prompting you to register this product.'}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsUnlistedModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    {language === 'SW' ? 'Ghairi' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black uppercase flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{language === 'SW' ? 'Weka Kikapuni' : 'Add to Cart'}</span>
                  </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Parked / Held Carts Modal */}
      {isHeldCartsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-900/50">
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-amber-600" />
                <h3 className="font-black text-slate-900 dark:text-white text-base">
                  {language === 'SW' ? 'Vikapu Vilivyosimamishwa (Parked Carts)' : 'Parked / Held Carts'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsHeldCartsModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 flex-1">
              {heldCarts.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-sm font-medium">
                  {language === 'SW' ? 'Hakuna vikapu vilivyosimama kwa sasa.' : 'No parked carts found.'}
                </div>
              ) : (
                heldCarts.map((h, i) => {
                  const totalQty = h.items.reduce((sum, item) => sum + item.quantity, 0);
                  const timeStr = new Date(h.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                  return (
                    <div key={h.id} className="p-4 rounded-xl border border-amber-200/80 bg-amber-50/40 dark:bg-amber-950/20 dark:border-amber-900/40 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="bg-amber-600 text-white font-black text-xs px-2.5 py-1 rounded-lg">
                            Kikapuni #{i + 1}
                          </span>
                          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {timeStr} · {h.items.length} {language === 'SW' ? 'aina za bidhaa' : 'items'} ({totalQty} {language === 'SW' ? 'jumla' : 'qty'})
                          </span>
                        </div>
                        <div className="text-sm font-black text-slate-900 dark:text-white font-mono">
                          TZS {h.grandTotal.toLocaleString()}
                        </div>
                      </div>

                      <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                        {h.items.slice(0, 3).map((it, idx) => (
                          <div key={idx} className="flex justify-between truncate">
                            <span className="font-semibold truncate mr-2">
                              {it.isUnlisted ? `(Nje) ${it.product.name}` : it.product.name}
                            </span>
                            <span className="font-mono shrink-0">×{it.quantity}</span>
                          </div>
                        ))}
                        {h.items.length > 3 && (
                          <div className="text-[11px] text-slate-400 italic">
                            +{h.items.length - 3} {language === 'SW' ? 'bidhaa zaidi...' : 'more items...'}
                          </div>
                        )}
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleDiscardHeldCart(h.id)}
                          className="px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{language === 'SW' ? 'Futa' : 'Discard'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResumeCart(h)}
                          className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>{language === 'SW' ? 'Tumia Kikapu Hiki' : 'Resume Cart'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex justify-end">
              <button
                type="button"
                onClick={() => setIsHeldCartsModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs cursor-pointer"
              >
                {language === 'SW' ? 'Funga' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
