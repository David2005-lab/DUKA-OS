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
  AlertTriangle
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
  const [posSection, setPosSection] = useState<'terminal' | 'history'>('terminal');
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

  useEffect(() => {
    loadPOSData();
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

    const handleLiveUpdate = () => {
      loadPOSData();
    };
    window.addEventListener('db-update', handleLiveUpdate);
    window.addEventListener('storage', handleLiveUpdate);
    return () => {
      window.removeEventListener('db-update', handleLiveUpdate);
      window.removeEventListener('storage', handleLiveUpdate);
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
      poNumber: 'N/A',
      refNumber: uniqueVerificationHash,
      salesperson: `${activeCashier} (${activeShift})`,
      branchId: currentBranch,
      customerId: 'walk-in',
      customerDetails: {
        fullName: 'Walk-In Customer',
        companyName: '',
        tinNumber: '',
        vatNumber: '',
        regNumber: '',
        address: 'POS Register counters',
        region: profile?.region || 'HQ',
        country: profile?.country || 'TZ',
        phone: 'Walk-In',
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

  const handlePOSScan = (rawCode: string) => {
    const code = rawCode.trim();
    if (!code) return;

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
        alert(language === 'SW' ? `Bidhaa '${matchProd.name}' haina stoki katika tawi hili!` : `Product '${matchProd.name}' has no available stock in current branch!`);
      } else {
        addToCart(matchProd);
        setScanToast({
          message: language === 'SW' ? `✓ Imeongezwa kwenye Mauzo: ${matchProd.name}` : `✓ Added to Cart: ${matchProd.name}`,
          type: 'success'
        });
        setTimeout(() => setScanToast(null), 3500);
      }
      setIsScannerOpen(false);
    } else {
      // If not in products, check if it happens to be an invoice even without standard prefix
      if (matchedInvoice) {
        setVerifiedCode(code);
        setVerifiedInvoice(matchedInvoice);
        setIsScannerOpen(false);
        setIsVerifyModalOpen(true);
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
            className="px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-2xs cursor-pointer ml-auto"
            title={
              language === 'SW'
                ? 'Fungua Ripoti ya Kufunga Siku & Hesabu ya Droo'
                : 'Open End-of-Day Z-Report & Cashier Shift Reconciliation'
            }
          >
            <Calculator className="h-3.5 w-3.5 text-slate-950" />
            <span>{language === 'SW' ? 'Funga Siku / Z-Report' : 'Close Shift / Z-Report'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setScannerMode('invoice');
              setIsScannerOpen(true);
            }}
            className="px-3 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 hover:text-emerald-700 hover:border-emerald-300 shadow-2xs cursor-pointer"
            title={
              language === 'SW'
                ? 'Hakiki uhalali wa ankara au risiti kwa kamera QR'
                : 'Verify invoice or receipt QR authenticity with camera'
            }
          >
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>{language === 'SW' ? 'Hakiki Risiti QR' : 'Verify Invoice QR'}</span>
          </button>

          <button
            type="button"
            onClick={() => openQRGenerator()}
            className="px-3 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 bg-white border border-slate-200 text-slate-700 hover:text-blue-700 hover:border-blue-300 shadow-2xs cursor-pointer"
            title="Generate QR Code for products or invoices"
          >
            <QrCode className="h-3.5 w-3.5 text-blue-600" />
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
                    ? 'bg-blue-50 border-blue-200 text-blue-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300'
                }`}
                title="Pair 58mm or 80mm Bluetooth Thermal Printer"
              >
                <Bluetooth className="h-3.5 w-3.5 text-blue-600" />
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
                    ? 'bg-indigo-650 text-white shadow-md'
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
                    ? 'bg-amber-600 text-white shadow-md'
                    : 'text-slate-500 hover:text-slate-805 dark:hover:text-slate-200'
                }`}
              >
                <span>📦 Wholesale Pricing</span>
              </button>
            </div>

            {/* Search & Scan Row */}
            <div className="flex flex-col sm:flex-row gap-2.5 mb-3 shrink-0">
              <form onSubmit={handleBarcodeSubmit} className="flex-1 flex gap-2">
                <div className="relative flex-1">
                  <input
                    type="text"
                    placeholder={t.barcodeSearch}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs sm:text-sm font-medium focus:outline-none focus:ring-1 focus:ring-indigo-600 focus:border-indigo-600 text-slate-900 dark:text-white"
                  />
                  <div className="absolute left-3 top-2.5 sm:top-3 text-slate-400">
                    <Search className="h-4 w-4" />
                  </div>
                </div>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs uppercase px-3.5 py-2 rounded-lg flex items-center gap-1 shrink-0 cursor-pointer shadow-sm transition-colors"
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
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase px-3.5 py-2 rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm transition-colors"
                  title={language === 'SW' ? 'Changanua Msimbo wa Bidhaa au Risiti kwa Kamera' : 'Scan Product Barcode or Invoice QR via Camera'}
                >
                  <Camera className="h-4 w-4" />
                  <span>{language === 'SW' ? 'Kamera Scan' : 'Camera Scan'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openUnlistedModal(searchQuery)}
                  className="bg-amber-500 hover:bg-amber-600 text-white font-black text-xs uppercase px-3.5 py-2 rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm transition-colors"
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
                      className="bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold px-3 py-2 rounded-lg flex items-center gap-1 leading-none cursor-pointer"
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
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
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
                      ? 'bg-indigo-600 text-white'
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
                  className="mt-4 bg-amber-500 hover:bg-amber-600 text-white font-black text-xs uppercase px-4 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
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
                  className="mt-3 bg-amber-500 hover:bg-amber-600 text-white font-black text-xs uppercase px-4 py-2 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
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
              <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3 pr-1">
                {filteredProducts.map((p) => {
                  const qty = p.branchStock[currentBranch] ?? p.quantity;
                  const isLow = qty <= p.reorderLevel;
                  const isOut = qty <= 0;
                  
                  return (
                    <button
                      key={p.id}
                      disabled={isOut}
                      onClick={() => addToCart(p)}
                      className={`bg-white dark:bg-slate-950 border rounded-xl overflow-hidden p-2 text-left transition-all relative flex flex-col justify-between hover:shadow-md ${
                        isOut 
                          ? 'border-red-200 opacity-50 cursor-not-allowed' 
                          : isLow 
                            ? 'border-amber-300 hover:border-amber-400' 
                            : 'border-slate-200 dark:border-slate-850 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      {/* Thumbnail / Product Photo */}
                      <div className="h-28 w-full mb-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200/70 dark:border-slate-800 flex items-center justify-center text-slate-400 relative overflow-hidden">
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
                        <div className="absolute top-1.5 right-1.5">
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold shadow-sm border border-white/60 ${
                            isOut ? 'bg-red-200 text-red-900' : isLow ? 'bg-amber-100 text-amber-900' : 'bg-green-100 text-green-900'
                          }`}>
                            {qty} {p.unit || 'pcs'}
                          </span>
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] font-mono font-bold text-slate-400 block uppercase tracking-tight">
                          {p.category}
                        </span>
                        <h3 className="font-sans font-bold text-xs text-slate-900 dark:text-white line-clamp-1 mt-0.5 leading-tight">
                          {p.name}
                        </h3>
                      </div>

                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50 dark:border-slate-900 w-full">
                        <span className="text-xs font-bold font-mono text-indigo-700 dark:text-indigo-400">
                          TZS {(pricingMode === 'Wholesale' ? (p.wholesalePrice || p.sellingPrice) : p.sellingPrice).toLocaleString()}
                          {pricingMode === 'Wholesale' && <span className="text-[8px] bg-amber-500/10 text-amber-600 dark:text-amber-400 px-1 py-0.5 rounded font-black ml-1 uppercase">Wholesale</span>}
                        </span>
                        <span className="text-[9px] font-mono text-slate-400">SKU: {p.sku}</span>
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
            <div className="p-6 border-b border-slate-200/60 dark:border-slate-800 bg-indigo-50/20 dark:bg-slate-900/40 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-indigo-600/10 flex items-center justify-center text-indigo-600 dark:bg-blue-900/30 dark:text-blue-400">
                  <ShoppingCart className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="font-sans font-black text-sm tracking-tight text-slate-900 dark:text-white uppercase">
                    {language === 'SW' ? 'KIKAPU CHAKO KIKO HAI' : 'Active Register Cart'}
                  </h3>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500 font-extrabold flex items-center gap-1 mt-0.5 uppercase tracking-wider">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse inline-block" />
                    <span>{cart.length} {language === 'SW' ? 'Bidhaa Zilizochaguliwa' : 'Selected Item(s)'}</span>
                  </p>
                </div>
              </div>
              {cart.length > 0 && (
                <button 
                  onClick={() => setCart([])} 
                  className="px-3 py-1.5 hover:bg-rose-50 dark:hover:bg-rose-955 hover:text-rose-700 hover:border-rose-250 border border-slate-200 dark:border-slate-800 rounded-lg text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 transition-all flex items-center gap-1.5 shrink-0"
                  title={language === 'SW' ? 'Futa kikapu chote' : 'Clear all items in cart'}
                >
                  <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                  <span>{language === 'SW' ? 'Safisha' : 'Clear'}</span>
                </button>
              )}
            </div>

            {/* Current order successfully transacted feedback block */}
            {completedOrder && (
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/25 border-b border-emerald-100 dark:border-emerald-900/40 text-emerald-950 dark:text-emerald-100 text-xs animate-fade-in flex flex-col gap-2 shrink-0">
                <div className="flex items-center gap-2 font-bold">
                  <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500" />
                  <span>{t.paymentConfirmed}</span>
                </div>
                
                <div id="receipt-printable-canvas" className="bg-white dark:bg-slate-950 p-3 rounded-lg border border-emerald-100/40 font-mono text-[11px] leading-relaxed relative text-slate-800 dark:text-slate-300">
                  <div className="text-center font-bold pb-2 border-b border-dashed uppercase text-indigo-700 dark:text-indigo-400">{t.receipt}</div>
                  <div className="flex justify-between mt-2"><span>Inv No:</span> <span>{completedOrder.invoiceNumber}</span></div>
                  <div className="flex justify-between"><span>Date:</span> <span>{completedOrder.timestamp}</span></div>
                  <div className="flex justify-between">
                    <span>{language === 'SW' ? 'Muuzaji:' : 'Cashier:'}</span>
                    <span className="font-extrabold text-blue-600 dark:text-blue-400">{completedOrder.cashierName || activeCashier} ({completedOrder.shiftName || activeShift})</span>
                  </div>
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
                    <span className="text-[9.5px] font-black uppercase text-indigo-600 dark:text-indigo-400 tracking-wider">
                      {language === 'SW' ? 'Mhariri wa Kijachini cha Risiti' : 'Receipt Footer Customizer'}
                    </span>
                    <span className="text-[8px] text-slate-400 font-extrabold uppercase">Live-Sync Spool</span>
                  </div>
                  
                  <textarea
                    rows={2}
                    value={receiptFooter}
                    onChange={(e) => setReceiptFooter(e.target.value)}
                    placeholder={language === 'SW' ? 'Andika ujumbe hapa...' : 'Type receipt footer note here...'}
                    className="w-full text-[10.5px] p-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />

                  {/* Preset Quick Tags */}
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setReceiptFooter(language === 'SW' ? 'Ahsante kwa kuja! Karibu tena kufanya manunuzi na sisi.' : 'Thank you for your visit! Welcome again to shop with us.')}
                      className="text-[8.5px] font-bold px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-640 dark:text-slate-300 rounded hover:bg-indigo-50 dark:hover:bg-slate-700 transition-all cursor-pointer"
                    >
                      🎁 {language === 'SW' ? 'Karibu Tena' : 'Welcome Again'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptFooter(language === 'SW' ? 'HAKUNA kurudisha au kubadili bidhaa bila risiti halisi ya malipo.' : 'No refunds or exchanges accepted without original printed receipt.')}
                      className="text-[8.5px] font-bold px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-640 dark:text-slate-300 rounded hover:bg-rose-50 dark:hover:bg-slate-705 transition-all cursor-pointer"
                    >
                      ⚠️ {language === 'SW' ? 'Sera ya Mrejesho' : 'Returns Policy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptFooter(language === 'SW' ? 'Msaada? Wasiliana na duka kwa namba: +255 712 345 678.' : 'Queries? Contact customer checkout helpline: +255 712 345 678.')}
                      className="text-[8.5px] font-bold px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-640 dark:text-slate-300 rounded hover:bg-teal-50 dark:hover:bg-slate-705 transition-all cursor-pointer"
                    >
                      📞 {language === 'SW' ? 'Namba ya Msaada' : 'Support line'}
                    </button>
                  </div>
                </div>

                <div className="flex gap-2 justify-end mt-1 flex-wrap">
                  <button 
                    onClick={() => printElement('receipt-printable-canvas', `Receipt_${completedOrder?.invoiceNumber || completedOrder?.orderId || ''}`)} 
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-1.5 px-3 rounded flex items-center gap-1.5 leading-none text-[11px] cursor-pointer"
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
                      className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-1.5 px-3 rounded flex items-center gap-1.5 leading-none text-[11px] cursor-pointer disabled:opacity-50"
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
                    className="bg-teal-600 hover:bg-teal-700 text-white font-bold py-1.5 px-3 rounded flex items-center gap-1.5 leading-none text-[11px] cursor-pointer"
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
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-1.5 px-3 rounded flex items-center gap-1.5 leading-none text-[11px] cursor-pointer"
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
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 shrink-0">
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
                        {pricingMode === 'Wholesale' && !item.isUnlisted && <span className="text-[8px] text-amber-600 dark:text-amber-400 font-black ml-1 uppercase">(Wholesale)</span>}
                      </span>
                      {item.discount > 0 && <span className="text-[10px] text-rose-500 font-bold ml-1.5">(- TZS {item.discount.toLocaleString()})</span>}
                    </div>

                    {/* Adjust Quantities Control */}
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => updateCartQty(item.product.id, item.quantity - 1)}
                        className="p-1 bg-white dark:bg-slate-950 border rounded-lg hover:bg-slate-100"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="font-bold font-mono text-center w-6">{item.quantity}</span>
                      <button 
                        onClick={() => updateCartQty(item.product.id, item.quantity + 1)}
                        className="p-1 bg-white dark:bg-slate-950 border rounded-lg hover:bg-slate-100"
                      >
                        <Plus className="h-3 w-3" />
                      </button>

                      <button 
                        onClick={() => removeFromCart(item.product.id)}
                        className="p-1 text-slate-350 hover:text-red-650 ml-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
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
                            ? 'bg-indigo-600 text-white border-indigo-600'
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
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      Split Payments
                    </button>
                  </div>
                </div>

                {/* Split payments fields */}
                {splitPayment && (
                  <div className="grid grid-cols-3 gap-2 p-2 bg-amber-50/20 dark:bg-amber-950/10 border border-amber-200/30 rounded-lg text-[10px]">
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

                {/* Financial Ledger Calculation Summary */}
                <div className="text-xs space-y-1 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <div className="flex justify-between text-slate-450 font-medium">
                    <span>{t.subtotal}</span>
                    <span className="font-mono">TZS {subTotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-slate-450 font-medium">
                    <span>{t.discount}</span>
                    <span className="font-mono text-rose-505">- TZS {totalDiscount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-slate-450 font-medium">
                    <span>{t.tax} ({taxRate}%)</span>
                    <span className="font-mono">TZS {taxAmount.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-slate-900 dark:text-white font-black text-sm border-t border-slate-100 dark:border-slate-800 pt-1.5">
                    <span>{t.total}</span>
                    <span className="font-mono text-indigo-700 dark:text-indigo-400">
                      TZS {grandTotal.toLocaleString()}
                    </span>
                  </div>
                </div>

                {/* Action Buttons Footer */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleHoldCart}
                    className="w-full border border-slate-300 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 font-bold py-2 rounded-lg text-xs leading-none flex items-center justify-center gap-1.5"
                  >
                    <Coins className="h-4 w-4 text-slate-400" />
                    {t.holdOrder}
                  </button>
                  
                  <button
                    type="button"
                    onClick={handleCheckoutSubmit}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-black py-2 rounded-lg text-xs leading-none flex items-center justify-center gap-1.5 shadow"
                  >
                    <CheckCircle2 className="h-4.5 w-4.5" />
                    {t.checkout}
                  </button>
                </div>

              </div>
            )}

          </div>

        </div>
      ) : (
        <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-900/60 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-6">
          
          {/* Quick Invoice / Receipt Verifier Action Banner */}
          <div className="bg-gradient-to-r from-emerald-950/20 via-slate-50 dark:via-slate-950 to-indigo-950/20 p-4 rounded-2xl border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-600 text-white shadow-sm shrink-0">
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
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase flex items-center gap-2 cursor-pointer shadow-sm transition-colors shrink-0"
            >
              <Camera className="h-4 w-4" />
              <span>{language === 'SW' ? 'Kagua Risiti kwa Kamera' : 'Scan Receipt via Camera'}</span>
            </button>
          </div>

          {/* Main Top Header Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            
            {/* Daily card */}
            <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden flex flex-col justify-between">
              <div className="absolute top-0 right-0 h-16 w-16 bg-indigo-500/5 rounded-bl-full flex items-center justify-center font-black text-xl text-indigo-505 select-none">D</div>
              <div>
                <span className="text-[10px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-widest block">Today's Sales (Daily)</span>
                <strong className="text-2xl font-mono text-slate-800 dark:text-white block mt-2">TZS {sellingStats.dailySum.toLocaleString()}</strong>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-[10.5px]">
                <span className="text-slate-400 font-medium">Receipts Count:</span>
                <span className="font-extrabold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded font-mono">{sellingStats.dailyCount} sales</span>
              </div>
            </div>

            {/* Weekly card */}
            <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden flex flex-col justify-between">
              <div className="absolute top-0 right-0 h-16 w-16 bg-blue-500/5 rounded-bl-full flex items-center justify-center font-black text-xl text-blue-505 select-none">W</div>
              <div>
                <span className="text-[10px] font-black text-blue-600 dark:text-blue-400 uppercase tracking-widest block">This Week's Sales (Weekly)</span>
                <strong className="text-2xl font-mono text-slate-800 dark:text-white block mt-2">TZS {sellingStats.weeklySum.toLocaleString()}</strong>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-[10.5px]">
                <span className="text-slate-400 font-medium">Receipts Count:</span>
                <span className="font-extrabold bg-blue-500/10 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded font-mono">{sellingStats.weeklyCount} sales</span>
              </div>
            </div>

            {/* Monthly card */}
            <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm relative overflow-hidden flex flex-col justify-between">
              <div className="absolute top-0 right-0 h-16 w-16 bg-amber-500/5 rounded-bl-full flex items-center justify-center font-black text-xl text-amber-505 select-none">M</div>
              <div>
                <span className="text-[10px] font-black text-amber-600 dark:text-amber-400 uppercase tracking-widest block">This Month's Sales (Monthly)</span>
                <strong className="text-2xl font-mono text-slate-800 dark:text-white block mt-2">TZS {sellingStats.monthlySum.toLocaleString()}</strong>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-[10.5px]">
                <span className="text-slate-400 font-medium">Receipts Count:</span>
                <span className="font-extrabold bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded font-mono">{sellingStats.monthlyCount} sales</span>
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
                          <td className="py-2.5 font-mono text-[10px] font-bold text-indigo-600 dark:text-indigo-400">{tx.id.replace('txn-pos-', '')}</td>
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
                              className="p-1 px-2 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-600 hover:bg-blue-600 hover:text-white text-[10px] font-bold border border-blue-200/40 inline-flex items-center gap-1 cursor-pointer transition-all"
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
                <span className="p-1.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 rounded-lg">
                  <Send className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white uppercase tracking-tight text-[11px]">
                    {language === 'SW' ? 'Tuma Risiti kupitia WhatsApp' : 'Send POS Receipt via WhatsApp'}
                  </h3>
                  <p className="text-[9.5px] text-slate-400 font-medium">
                    Order: <strong className="font-mono text-emerald-500">{completedOrder.invoiceNumber || completedOrder.orderId}</strong>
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
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white tracking-widest focus:outline-none focus:ring-2 focus:ring-emerald-500"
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
                        ? 'bg-emerald-500/10 border-emerald-500 text-emerald-600 dark:text-emerald-400 font-extrabold shadow-sm'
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
                        ? 'bg-emerald-500/10 border-emerald-500 text-emerald-600 dark:text-emerald-400 font-extrabold shadow-sm'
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
                    className="px-4.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold uppercase rounded-lg flex items-center gap-1.5 tracking-wider cursor-pointer"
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
        onClose={() => setIsScannerOpen(false)}
        onScan={handlePOSScan}
        language={language}
        mode={scannerMode}
        title={
          scannerMode === 'invoice'
            ? (language === 'SW' ? 'Kagua Risiti / Ankara kwa Kamera' : 'Verify Invoice / Receipt via Camera')
            : (language === 'SW' ? 'Kichanganuzi cha Msimbo cha POS (Scanner)' : 'POS QR & Barcode Camera Scanner')
        }
        subtitle={
          scannerMode === 'invoice'
            ? (language === 'SW' ? 'Lenga QR code au msimbo wa risiti ili kuithibitisha' : 'Scan receipt QR or invoice ID to verify authenticity')
            : (language === 'SW' ? 'Lenga msimbo wa bidhaa au QR ya risiti' : 'Scan product barcode or invoice QR')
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
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-amber-50/70 dark:bg-amber-950/30 flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-amber-500 text-white shadow-xs">
                  <AlertTriangle className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-black text-slate-900 dark:text-white uppercase tracking-tight text-xs">
                    {language === 'SW' ? 'Uza Bidhaa Isiyokuwa Kwenye Orodha' : 'Sell Unlisted Item'}
                  </h3>
                  <p className="text-[10px] text-amber-800 dark:text-amber-300 font-semibold">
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
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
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
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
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
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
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
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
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
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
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
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-black uppercase flex items-center gap-1.5 shadow-sm cursor-pointer"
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
