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
  User
} from 'lucide-react';
import { Product, POSOrder, Transaction, Invoice } from '../types';
import { db } from '../db';
import { translations } from '../translations';
import { printElement } from '../utils/print';
import CameraBarcodeScannerModal from './CameraBarcodeScannerModal';
import InvoiceVerificationModal from './InvoiceVerificationModal';
import ZReportModal from './ZReportModal';
import { openQRGenerator, buildReceiptQrPayload, parseScannedQrPayload } from '../utils/qrUtils';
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
  const [cart, setCart] = useState<{ product: Product; quantity: number; discount: number; isUnlisted?: boolean; unlistedDetails?: string }[]>([]);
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
  const [heldCarts, setHeldCarts] = useState<POSOrder[]>([]);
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
    items?: { product: Product; quantity: number; discount: number; isUnlisted?: boolean; unlistedDetails?: string }[];
  } | null>(null);

  const [btPrinterName, setBtPrinterName] = useState<string | null>(() => getPairedPrinterName());
  const [paperWidth, setPaperWidthState] = useState<ThermalPaperWidth>(() => getPrinterPaperWidth());
  const [btBusy, setBtBusy] = useState(false);

  const [activeCashier, setActiveCashier] = useState(() => localStorage.getItem('SmartERP_ActiveOperator') || 'Sada Salim');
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
      setActiveCashier(localStorage.getItem('SmartERP_ActiveOperator') || 'Sada Salim');
      setActiveShift(localStorage.getItem('SmartERP_ActiveShift') || 'Morning Shift');
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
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
    setProducts(freshProducts);
    setTransactions(db.getTransactions());
    setHeldCarts(loadHeldCarts());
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
    const data = localStorage.getItem('SmartERP_HeldCarts');
    return data ? JSON.parse(data) : [];
  };

  const saveHeldCarts = (carts: POSOrder[]) => {
    localStorage.setItem('SmartERP_HeldCarts', JSON.stringify(carts));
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
      setCart([...cart, { product, quantity: 1, discount: 0 }]);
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
        unlistedDetails: i.unlistedDetails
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
    alert(language === 'SW' ? 'Muamala Umesitishwa!' : 'Transaction placed on hold successfully!');
  };

  const handleResumeCart = (held: POSOrder) => {
    // Load back
    setCart(
      held.items.map((i) => ({
        product: i.product,
        quantity: i.quantity,
        discount: i.discount,
        isUnlisted: i.isUnlisted,
        unlistedDetails: i.unlistedDetails
      }))
    );
    const updated = heldCarts.filter((c) => c.id !== held.id);
    saveHeldCarts(updated);
    db.logAudit('UPDATE', 'POSCart', 'Resumed suspended shopping cart order', userEmail);
  };

  // Complete checkout
  const handleCheckoutSubmit = () => {
    if (cart.length === 0) return;

    if (!activeCashier.trim()) {
      alert(language === 'SW' ? 'Hitilafu: Tafadhali weka jina la Muuzaji (Cashier Name / ID) kabla ya kukamilisha mauzo!' : 'Error: Please specify the Cashier Name / ID before completing the sale!');
      return;
    }
    if (!activeShift.trim()) {
      alert(language === 'SW' ? 'Hitilafu: Tafadhali chagua Shift ya kazi kabla ya kukamilisha mauzo!' : 'Error: Please specify the Work Shift before completing the sale!');
      return;
    }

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
          total: (itemPrice - i.discount) * i.quantity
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
      qrCodeUrl: `${window.location.origin}/verify?type=receipt&id=${uniqueVerificationHash}&ref=${uniqueVerificationHash}`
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
      items: cart.map(c => ({ ...c }))
    });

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
    <div className="flex flex-col sm:h-[calc(100vh-140px)] lg:h-[calc(100vh-140px)] w-full gap-3 p-1 sm:overflow-hidden overflow-y-auto pb-16 sm:pb-0">
      
      {/* Top Controller Desk */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-xs shrink-0">
        <div className="flex items-center gap-3">
          <div className="bg-slate-900 text-white p-2.5 rounded-lg shrink-0">
            <ShoppingCart className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-bold text-sm text-slate-900 tracking-tight leading-snug">
              Point of Sale (POS) Terminal
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500">
              <span className="font-medium">Active Session:</span>
              <input 
                type="text"
                placeholder="Cashier Name"
                value={activeCashier}
                onChange={(e) => {
                  const val = e.target.value;
                  setActiveCashier(val);
                  localStorage.setItem('SmartERP_ActiveOperator', val);
                  window.dispatchEvent(new Event('storage'));
                }}
                className="bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-md font-semibold text-slate-800 text-xs w-32"
              />
              <select
                value={activeShift}
                onChange={(e) => {
                  const val = e.target.value;
                  setActiveShift(val);
                  localStorage.setItem('SmartERP_ActiveShift', val);
                  window.dispatchEvent(new Event('storage'));
                }}
                className="bg-slate-50 border border-slate-200 px-2 py-0.5 rounded-md font-medium text-slate-700 text-xs focus:outline-none"
              >
                <option value="Morning Shift">Morning Shift</option>
                <option value="Afternoon Shift">Afternoon Shift</option>
                <option value="Evening Shift">Evening Shift</option>
                <option value="Night Shift">Night Shift</option>
              </select>
            </div>
          </div>
        </div>

        {/* Dynamic Section Switcher, Pricing Mode, and QR Verifier */}
        <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-lg gap-1 border border-slate-200/80 shrink-0">
          <button
            type="button"
            onClick={() => setPosSection('terminal')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              posSection === 'terminal'
                ? 'bg-slate-900 text-white shadow-xs'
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
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              posSection === 'orders'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            <span>{language === 'SW' ? 'Oda za Wateja' : 'Track Orders'}</span>
            {activeCustomerOrdersCount > 0 && (
              <span className={`ml-0.5 px-1.5 py-0.2 rounded font-mono text-[10px] font-extrabold ${
                posSection === 'orders' ? 'bg-white text-slate-900' : 'bg-slate-900 text-white'
              }`}>
                {activeCustomerOrdersCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setPosSection('history')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              posSection === 'history'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>{language === 'SW' ? 'Historia ya Mauzo' : 'Sales History'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsZReportOpen(true)}
            className="px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white shadow-2xs cursor-pointer ml-auto"
            title={
              language === 'SW'
                ? 'Fungua Ripoti ya Kufunga Siku & Hesabu ya Droo'
                : 'Open End-of-Day Z-Report & Cashier Shift Reconciliation'
            }
          >
            <Calculator className="h-3.5 w-3.5 text-white" />
            <span>{language === 'SW' ? 'Funga Siku / Z-Report' : 'Close Shift / Z-Report'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setScannerMode('invoice');
              setIsScannerOpen(true);
            }}
            className="px-3 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 hover:text-slate-900 hover:border-slate-400 shadow-2xs cursor-pointer"
            title={
              language === 'SW'
                ? 'Hakiki uhalali wa ankara au risiti kwa kamera QR'
                : 'Verify invoice or receipt QR authenticity with camera'
            }
          >
            <ShieldCheck className="h-3.5 w-3.5 text-slate-700" />
            <span>{language === 'SW' ? 'Hakiki Risiti QR' : 'Verify Invoice QR'}</span>
          </button>

          <button
            type="button"
            onClick={() => openQRGenerator()}
            className="px-3 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 hover:text-slate-900 hover:border-slate-400 shadow-2xs cursor-pointer"
            title="Generate QR Code for products or invoices"
          >
            <QrCode className="h-3.5 w-3.5 text-slate-700" />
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
                className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 border shadow-2xs cursor-pointer ${
                  btPrinterName
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                }`}
                title="Pair 58mm or 80mm Bluetooth Thermal Printer"
              >
                <Bluetooth className={`h-3.5 w-3.5 ${btPrinterName ? 'text-white' : 'text-slate-700'}`} />
                <span>{btPrinterName ? btPrinterName : 'BT Printer'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPrinterPaperWidth(paperWidth === '58mm' ? '80mm' : '58mm')}
                className="px-2 py-1.5 rounded-md text-[10px] font-mono font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                title="Toggle thermal receipt roll width (58mm / 80mm)"
              >
                {paperWidth}
              </button>
            </div>
          )}
        </div>
      </div>

      {posSection === 'terminal' ? (
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 lg:gap-6 flex-1 sm:overflow-hidden">
          
          {/* Products Catalog Display - Col 6 on md, 7 on lg */}
          <div className="sm:col-span-6 lg:col-span-7 flex flex-col h-[55vh] sm:h-full bg-slate-50 dark:bg-slate-900 rounded-xl p-3 sm:p-4 overflow-hidden border border-slate-200 dark:border-slate-800">
            
            {/* Retail vs Wholesale Pricing Select Tool */}
            <div className="flex bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200/50 dark:border-slate-800/50 gap-1 mb-3 shrink-0">
              <button
                type="button"
                onClick={() => setPricingMode('Retail')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-black text-[10px] uppercase transition-all ${
                  pricingMode === 'Retail'
                    ? 'bg-slate-900 text-white shadow-md'
                    : 'text-slate-500 hover:text-slate-805 dark:hover:text-slate-200'
                }`}
              >
                <span>🛒 Retail Pricing</span>
              </button>
              <button
                type="button"
                onClick={() => setPricingMode('Wholesale')}
                className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg font-black text-[10px] uppercase transition-all ${
                  pricingMode === 'Wholesale'
                    ? 'bg-slate-900 text-white shadow-md'
                    : 'text-slate-500 hover:text-slate-805 dark:hover:text-slate-200'
                }`}
              >
                <span>📦 Wholesale Pricing</span>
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
                    className="w-full min-h-[44px] sm:min-h-[38px] pl-9 pr-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-sm sm:text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 text-slate-900 dark:text-white"
                  />
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                    <Search className="h-4 w-4" />
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] sm:min-h-[38px] bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-sm transition-all touch-manipulation"
                >
                  <Search className="h-4 w-4" />
                  <span>{language === 'SW' ? 'Tafuta' : 'Search'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScannerMode('all');
                    setIsScannerOpen(true);
                  }}
                  className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] bg-teal-700 hover:bg-teal-800 active:scale-[0.98] text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-sm transition-all touch-manipulation"
                  title={language === 'SW' ? 'Changanua Msimbo wa Bidhaa au Risiti kwa Kamera' : 'Scan Product Barcode or Invoice QR via Camera'}
                >
                  <Camera className="h-4 w-4" />
                  <span>{language === 'SW' ? 'Kamera Scan' : 'Camera Scan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openUnlistedModal(searchQuery)}
                  className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[38px] bg-white hover:bg-slate-100 active:scale-[0.98] text-slate-900 border border-slate-300 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-sm transition-all touch-manipulation"
                  title={
                    language === 'SW'
                      ? 'Uza bidhaa ambayo ipo dukani lakini bado haijawekwa kwenye orodha ya POS'
                      : 'Sell an item available in shop that has not yet been added to POS catalog'
                  }
                >
                  <Plus className="h-4 w-4" />
                  <span>{language === 'SW' ? 'Uza Nje ya Orodha' : 'Sell Unlisted'}</span>
                </button>
              </form>

              {/* Suspend Orders indicator */}
              {heldCarts.length > 0 && (
                <div className="flex gap-2">
                  {heldCarts.map((h, i) => (
                    <button
                      key={h.id}
                      onClick={() => handleResumeCart(h)}
                      className="bg-slate-200 hover:bg-slate-300 text-slate-900 text-[11px] font-bold px-3 py-2 rounded-lg flex items-center gap-1 leading-none cursor-pointer"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>C-{i+1}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Scan Toast Feedback Notification */}
            {scanToast && (
              <div className={`mb-3 p-2.5 px-3.5 rounded-xl text-xs font-bold flex items-center justify-between animate-fade-in ${
                scanToast.type === 'success'
                  ? 'bg-slate-900 dark:bg-slate-800 text-white border border-slate-900 dark:border-slate-700'
                  : 'bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700'
              }`}>
                <span>{scanToast.message}</span>
                <button type="button" onClick={() => setScanToast(null)} className="text-xs opacity-70 hover:opacity-100 cursor-pointer ml-2">✕</button>
              </div>
            )}

            {/* Categories Pills Row */}
            <div className="flex gap-1.5 overflow-x-auto pb-3 scrollbar-none mb-3 shrink-0">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`text-xs px-3 py-1.5 rounded-full font-bold transition-all whitespace-nowrap ${
                    selectedCategory === cat
                      ? 'bg-slate-900 text-white'
                      : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border border-slate-100 dark:border-slate-800'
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
              <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3 pr-1 pb-1">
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
                      className={`min-h-[184px] sm:min-h-[172px] bg-white dark:bg-slate-950 border rounded-2xl sm:rounded-xl overflow-hidden p-2.5 sm:p-2 text-left transition-all relative flex flex-col justify-between touch-manipulation active:scale-[0.97] ${
                        isOut 
                          ? 'border-slate-200 opacity-50 cursor-not-allowed' 
                          : inCartQty > 0
                            ? 'border-teal-600 ring-2 ring-teal-500/20 shadow-sm'
                            : isLow 
                              ? 'border-amber-300 hover:border-amber-400 hover:shadow-md cursor-pointer' 
                              : 'border-slate-200 dark:border-slate-850 hover:border-teal-400 hover:shadow-md cursor-pointer'
                      }`}
                    >
                      {/* Thumbnail / Product Photo */}
                      <div className="h-24 sm:h-28 w-full mb-2 bg-slate-50 dark:bg-slate-900 rounded-xl sm:rounded-lg border border-slate-200/70 dark:border-slate-800 flex items-center justify-center text-slate-400 relative overflow-hidden">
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
                              <Package className="h-8 w-8" />
                              <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                                {p.category.slice(0, 10)}
                              </span>
                            </div>
                          );
                        })()}

                        {inCartQty > 0 && (
                          <div className="absolute top-1.5 left-1.5">
                            <span className="inline-flex items-center justify-center min-w-[26px] h-6 px-1.5 rounded-full bg-teal-700 text-white text-[11px] font-black shadow-md tabular-nums">
                              ×{inCartQty}
                            </span>
                          </div>
                        )}

                        <div className="absolute top-1.5 right-1.5">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold shadow-sm border border-white/60 tabular-nums ${
                            isOut
                              ? 'bg-red-100 text-red-800'
                              : isLow
                                ? 'bg-amber-500 text-white'
                                : 'bg-slate-900 text-white'
                          }`}>
                            {qty} {p.unit || 'pcs'}
                          </span>
                        </div>
                      </div>

                      <div className="flex-1">
                        <span className="text-[10px] font-mono font-semibold text-slate-400 block uppercase tracking-tight truncate">
                          {p.category}
                        </span>
                        <h3 className="font-sans font-bold text-[13px] sm:text-xs text-slate-900 dark:text-white line-clamp-2 sm:line-clamp-1 mt-0.5 leading-snug">
                          {p.name}
                        </h3>
                      </div>

                      <div className="flex items-center justify-between gap-1 mt-2 pt-2 border-t border-slate-100 dark:border-slate-900 w-full">
                        <span className="text-[13px] sm:text-xs font-extrabold font-mono text-teal-800 dark:text-teal-300 tabular-nums">
                          TZS {(pricingMode === 'Wholesale' ? (p.wholesalePrice || p.sellingPrice) : p.sellingPrice).toLocaleString()}
                          {pricingMode === 'Wholesale' && <span className="text-[8px] bg-teal-50 text-teal-800 px-1 py-0.5 rounded font-black ml-1 uppercase">Jumla</span>}
                        </span>
                        <span className={`h-7 w-7 sm:h-6 sm:w-6 rounded-lg flex items-center justify-center shrink-0 ${
                          isOut ? 'bg-slate-100 text-slate-400' : 'bg-slate-900 text-white'
                        }`}>
                          <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* POS Cart Summary - Col 6 on md, 5 on lg (Extra Spacious) */}
          <div className="sm:col-span-6 lg:col-span-5 bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col h-auto min-h-[45vh] sm:h-full overflow-hidden shadow-sm hover:shadow-md transition-shadow">
            
            {/* Header summary info - Extra Spacious */}
            <div className="p-6 border-b border-slate-200/60 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-slate-900 dark:text-white">
                  <ShoppingCart className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-sans font-black text-sm tracking-tight text-slate-900 dark:text-white uppercase">
                    {language === 'SW' ? 'KIKAPU CHAKO KIKO HAI' : 'Active Register Cart'}
                  </h3>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 font-extrabold flex items-center gap-1 mt-0.5 uppercase tracking-wider">
                    <span>{cart.length} {language === 'SW' ? 'Bidhaa Zilizochaguliwa' : 'Selected Item(s)'}</span>
                  </p>
                </div>
              </div>
              {cart.length > 0 && (
                <button 
                  onClick={() => setCart([])} 
                  className="px-3 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-900 hover:text-slate-900 hover:border-slate-300 border border-slate-200 dark:border-slate-800 rounded-lg text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 transition-all flex items-center gap-1.5 shrink-0"
                  title={language === 'SW' ? 'Futa kikapu chote' : 'Clear all items in cart'}
                >
                  <Trash2 className="h-3.5 w-3.5 text-slate-600" />
                  <span>{language === 'SW' ? 'Safisha' : 'Clear'}</span>
                </button>
              )}
            </div>

            {/* Current order successfully transacted feedback block */}
            {completedOrder && (
              <div className="p-4 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-950 dark:text-slate-100 text-xs animate-fade-in flex flex-col gap-2 shrink-0">
                <div className="flex items-center gap-2 font-bold">
                  <CheckCircle2 className="h-4.5 w-4.5 text-slate-900 dark:text-white" />
                  <span>{t.paymentConfirmed}</span>
                </div>
                
                <div id="receipt-printable-canvas" className="bg-white dark:bg-slate-950 p-3 rounded-lg border border-slate-200 font-mono text-[11px] leading-relaxed relative text-slate-800 dark:text-slate-300">
                  <div className="text-center font-bold pb-2 border-b border-dashed uppercase text-slate-900 dark:text-white">{t.receipt}</div>
                  <div className="flex justify-between mt-2"><span>Inv No:</span> <span>{completedOrder.invoiceNumber}</span></div>
                  <div className="flex justify-between"><span>Date:</span> <span>{completedOrder.timestamp}</span></div>
                  <div className="flex justify-between">
                    <span>{language === 'SW' ? 'Muuzaji:' : 'Cashier:'}</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{completedOrder.cashierName || activeCashier} ({completedOrder.shiftName || activeShift})</span>
                  </div>
                  {db.getProfile()?.lipaNamba && (
                    <div className="flex justify-between">
                      <span>Lipa Namba ({db.getProfile().lipaNetwork || 'Till'}):</span>
                      <span className="font-bold text-slate-900 dark:text-white">{db.getProfile().lipaNamba}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-slate-900 dark:text-white mt-1 pt-1 border-t border-dashed">
                    <span>Total Received:</span> <span>TZS {completedOrder.grandTotal.toLocaleString()}</span>
                  </div>
                  
                  {/* Dynamic QR Code Generator block with full receipt details */}
                  <div className="flex flex-col items-center justify-center py-2.5 px-2 border-t border-dashed mt-2.5 bg-slate-50 dark:bg-slate-900/60 rounded space-y-1.5">
                    <div className="bg-white p-1.5 rounded border shadow-xs">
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
                            items: (completedOrder.items || []).map(it => ({
                              name: it.product?.name || 'Item',
                              quantity: it.quantity,
                              price: it.product?.sellingPrice || 0
                            }))
                          },
                          db.getProfile(),
                          'details'
                        )}
                        size={104}
                        level="L"
                        fgColor="#000000"
                        bgColor="#ffffff"
                        includeMargin={true}
                      />
                    </div>
                    <div className="text-[8px] font-mono text-center text-slate-600 dark:text-slate-400 leading-tight space-y-0.5">
                      <span className="text-[7.5px] uppercase text-slate-900 dark:text-slate-200 font-black block tracking-wider">
                        VERIFIED POS RECEIPT QR
                      </span>
                      <div>Receipt: <strong>{completedOrder.invoiceNumber}</strong> • Ref: <strong>{completedOrder.orderId}</strong></div>
                      <div>Amount: <strong>TZS {completedOrder.grandTotal.toLocaleString()}</strong> ({completedOrder.paymentMethod || 'Cash'})</div>
                      <div>Cashier: {completedOrder.cashierName || activeCashier} • {completedOrder.timestamp}</div>
                    </div>
                  </div>

                  <div className="text-[9px] text-center text-slate-400 mt-2 border-t pt-2 max-w-[200px] mx-auto leading-relaxed whitespace-pre-wrap break-words">
                    {receiptFooter}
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
                    className="w-full text-[10.5px] p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-slate-900"
                  />

                  {/* Preset Quick Tags */}
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setReceiptFooter(language === 'SW' ? 'Ahsante kwa kuja! Karibu tena kufanya manunuzi na sisi.' : 'Thank you for your visit! Welcome again to shop with us.')}
                      className="text-[8.5px] font-bold px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-640 dark:text-slate-300 rounded hover:bg-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer"
                    >
                      🎁 {language === 'SW' ? 'Karibu Tena' : 'Welcome Again'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptFooter(language === 'SW' ? 'HAKUNA kurudisha au kubadili bidhaa bila risiti halisi ya malipo.' : 'No refunds or exchanges accepted without original printed receipt.')}
                      className="text-[8.5px] font-bold px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-640 dark:text-slate-300 rounded hover:bg-slate-200 dark:hover:bg-slate-705 transition-all cursor-pointer"
                    >
                      ⚠️ {language === 'SW' ? 'Sera ya Mrejesho' : 'Returns Policy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptFooter(language === 'SW' ? 'Msaada? Wasiliana na duka kwa namba: +255 712 345 678.' : 'Queries? Contact customer checkout helpline: +255 712 345 678.')}
                      className="text-[8.5px] font-bold px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-640 dark:text-slate-300 rounded hover:bg-slate-200 dark:hover:bg-slate-705 transition-all cursor-pointer"
                    >
                      📞 {language === 'SW' ? 'Namba ya Msaada' : 'Support line'}
                    </button>
                  </div>
                </div>

                <div className="flex gap-2 justify-end mt-1 flex-wrap">
                  <button 
                    onClick={() => printElement('receipt-printable-canvas', `Receipt_${completedOrder?.invoiceNumber || completedOrder?.orderId || ''}`)} 
                    className="bg-slate-900 hover:bg-slate-800 text-white font-bold py-1.5 px-3 rounded flex items-center gap-1.5 leading-none text-[11px] cursor-pointer"
                  >
                    <Printer className="h-3 w-3" />
                    Print / PDF
                  </button>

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
                      className="bg-slate-800 hover:bg-slate-700 text-white font-bold py-1.5 px-3 rounded flex items-center gap-1.5 leading-none text-[11px] cursor-pointer disabled:opacity-50"
                      title={`Print directly to Bluetooth Thermal Printer (${paperWidth})`}
                    >
                      <Bluetooth className="h-3 w-3" />
                      <span>{btBusy ? 'Printing...' : `BT ${paperWidth}`}</span>
                    </button>
                  )}

                  <button 
                    onClick={() => {
                      setWhatsappPhone('');
                      setIsWhatsAppPosOpen(true);
                    }} 
                    className="bg-slate-800 hover:bg-slate-700 text-white font-bold py-1.5 px-3 rounded flex items-center gap-1.5 leading-none text-[11px] cursor-pointer"
                  >
                    <Send className="h-3 w-3" />
                    WhatsApp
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
                    className="bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 font-bold py-1.5 px-3 rounded flex items-center gap-1.5 leading-none text-[11px] cursor-pointer"
                    title={language === 'SW' ? 'Tengeneza QR Code au Stika ya Risiti Hii' : 'Generate QR Code or Sticker for this receipt'}
                  >
                    <QrCode className="h-3 w-3" />
                    QR Studio
                  </button>

                  <button 
                    onClick={() => setCompletedOrder(null)} 
                    className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-white font-bold py-1.5 px-3 rounded leading-none text-[11px] cursor-pointer"
                  >
                    Close
                  </button>
                </div>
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
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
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
                  return (
                  <div 
                    key={item.product.id}
                    className="flex items-center justify-between gap-2.5 p-2.5 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-100 dark:border-slate-800 text-xs animate-fade-in"
                  >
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
                      </div>
                      {(item.unlistedDetails || item.product.description) && item.isUnlisted && (
                        <p className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">
                          {item.unlistedDetails || item.product.description}
                        </p>
                      )}
                      <span className="text-[10px] text-slate-400 font-mono">
                        TZS {(pricingMode === 'Wholesale' ? (item.product.wholesalePrice || item.product.sellingPrice) : item.product.sellingPrice).toLocaleString()} {item.product.unit ? '/'+item.product.unit : ''}
                        {pricingMode === 'Wholesale' && !item.isUnlisted && <span className="text-[8px] text-slate-700 dark:text-slate-300 font-black ml-1 uppercase">(Wholesale)</span>}
                      </span>
                      {item.discount > 0 && <span className="text-[10px] text-slate-700 font-bold ml-1.5">(- TZS {item.discount.toLocaleString()})</span>}
                    </div>

                    {/* Adjust Quantities Control (Thumb-friendly tap targets on mobile) */}
                    <div className="flex items-center gap-1.5 sm:gap-2">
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
                        className={`text-[11px] px-2.5 py-1.5 rounded-lg font-bold border whitespace-nowrap ${
                          paymentMethod === m && !splitPayment
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setSplitPayment(!splitPayment)}
                      className={`text-[11px] px-2.5 py-1.5 rounded-lg font-bold border whitespace-nowrap ${
                        splitPayment
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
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
                    onClick={handleCheckoutSubmit}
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
    </div>
  );
}
