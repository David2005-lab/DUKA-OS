/**
 * QR Code & Barcode Studio / Generator Modal
 * Generates customizable, printable, and shareable QR codes and labels
 * for products and invoices for seamless scanning in DUKA OS.
 */

import React, { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  QrCode,
  X,
  Printer,
  Share2,
  Copy,
  Download,
  Check,
  Package,
  FileSpreadsheet,
  Layers,
  Sparkles,
  ExternalLink,
  MessageCircle,
  Sliders,
  Store,
  Tag,
  Search,
  RefreshCw,
  Eye,
  ShieldCheck
} from 'lucide-react';
import { Product, Invoice, LanguageCode } from '../types';
import { db } from '../db';
import {
  QRTargetType,
  QRGeneratorEventDetail,
  onOpenQRGenerator,
  svgToPngBlob,
  downloadFile,
  copyImageToClipboard,
  copyTextToClipboard,
  shareQRCode,
  buildProductQrPayload,
  buildInvoiceQrPayload
} from '../utils/qrUtils';

interface QRCodeGeneratorModalProps {
  language: LanguageCode;
  allProducts: Product[];
  allInvoices: Invoice[];
  currentBranch: string;
  isOpenExternal?: boolean;
  onCloseExternal?: () => void;
  initialTarget?: QRGeneratorEventDetail;
}

type LabelTemplate = 'shelf-tag' | 'thermal-sticker' | 'invoice-slip' | 'qr-only';
type ErrorCorrection = 'L' | 'M' | 'Q' | 'H';

export default function QRCodeGeneratorModal({
  language,
  allProducts,
  allInvoices,
  currentBranch,
  isOpenExternal,
  onCloseExternal,
  initialTarget
}: QRCodeGeneratorModalProps) {
  // Modal visibility
  const [isOpen, setIsOpen] = useState(false);

  // Tabs
  const [activeTab, setActiveTab] = useState<QRTargetType>('product');

  // Selected product / invoice / custom text
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [customText, setCustomText] = useState('');
  const [customTitle, setCustomTitle] = useState('');

  // Search queries for selectors
  const [productSearch, setProductSearch] = useState('');
  const [invoiceSearch, setInvoiceSearch] = useState('');

  // Payload format mode (defaults to 'details' so every QR code includes complete relevant details)
  const [productPayloadMode, setProductPayloadMode] = useState<'details' | 'barcode' | 'sku' | 'url' | 'json'>('details');
  const [invoicePayloadMode, setInvoicePayloadMode] = useState<'details' | 'id' | 'verifyUrl' | 'tra'>('details');

  // Customization options
  const [template, setTemplate] = useState<LabelTemplate>('shelf-tag');
  const [qrFgColor, setQrFgColor] = useState('#000000');
  const [qrErrorLevel, setQrErrorLevel] = useState<ErrorCorrection>('M');
  const [showStoreName, setShowStoreName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showCodeText, setShowCodeText] = useState(true);
  const [showDate, setShowDate] = useState(true);
  const [printCopies, setPrintCopies] = useState<number>(1);
  const [sheetLayout, setSheetLayout] = useState<'single' | 'grid6' | 'grid12'>('single');

  // UI action states
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'info' } | null>(null);
  const [isGeneratingPng, setIsGeneratingPng] = useState(false);

  // DOM Refs
  const labelPreviewRef = useRef<HTMLDivElement>(null);
  const qrSvgWrapperRef = useRef<HTMLDivElement>(null);

  const profile = db.getProfile();
  const companyName = profile?.name || 'DUKA OS ENTERPRISE';

  // Listen for global open event
  useEffect(() => {
    const unsubscribe = onOpenQRGenerator((detail) => {
      if (detail.type) setActiveTab(detail.type);

      if (detail.product) {
        setSelectedProduct(detail.product);
        setActiveTab('product');
        setTemplate('shelf-tag');
      } else if (detail.invoice) {
        setSelectedInvoice(detail.invoice);
        setActiveTab('invoice');
        setTemplate('invoice-slip');
      } else if (detail.customCode) {
        setCustomText(detail.customCode);
        setCustomTitle(detail.customTitle || 'Custom Code');
        setActiveTab('custom');
      }

      setIsOpen(true);
    });

    return () => unsubscribe();
  }, []);

  // Handle external open props if passed
  useEffect(() => {
    if (isOpenExternal !== undefined) {
      setIsOpen(isOpenExternal);
    }
  }, [isOpenExternal]);

  useEffect(() => {
    if (initialTarget) {
      if (initialTarget.type) setActiveTab(initialTarget.type);
      if (initialTarget.product) {
        setSelectedProduct(initialTarget.product);
        setTemplate('shelf-tag');
      }
      if (initialTarget.invoice) {
        setSelectedInvoice(initialTarget.invoice);
        setTemplate('invoice-slip');
      }
      if (initialTarget.customCode) {
        setCustomText(initialTarget.customCode);
      }
    }
  }, [initialTarget]);

  // Set initial product / invoice if none selected
  useEffect(() => {
    if (!selectedProduct && allProducts.length > 0) {
      setSelectedProduct(allProducts[0]);
    }
    if (!selectedInvoice && allInvoices.length > 0) {
      setSelectedInvoice(allInvoices[0]);
    }
  }, [allProducts, allInvoices, selectedProduct, selectedInvoice]);

  // Auto-switch template when tab changes
  const handleTabChange = (tab: QRTargetType) => {
    setActiveTab(tab);
    if (tab === 'product') {
      setTemplate('shelf-tag');
    } else if (tab === 'invoice') {
      setTemplate('invoice-slip');
    } else {
      setTemplate('qr-only');
    }
  };

  const showToast = (text: string, type: 'success' | 'info' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleClose = () => {
    setIsOpen(false);
    if (onCloseExternal) onCloseExternal();
  };

  // Compute QR Payload string with complete relevant details
  const computeQrPayload = (): string => {
    if (activeTab === 'product') {
      if (!selectedProduct) return 'DUKA-PROD-NONE';
      return buildProductQrPayload(selectedProduct, profile, currentBranch, productPayloadMode);
    }

    if (activeTab === 'invoice') {
      if (!selectedInvoice) return 'DUKA-INV-NONE';
      return buildInvoiceQrPayload(selectedInvoice, profile, invoicePayloadMode);
    }

    // Custom mode — include title, company name, date, and custom payload details
    const cleanCustom = customText.trim() || `${window.location.origin}`;
    const titleLabel = customTitle.trim() || 'Custom Business QR Code';
    return (
      `DUKA OS BUSINESS QR\n` +
      `Store: ${companyName}\n` +
      `Title: ${titleLabel}\n` +
      `Details: ${cleanCustom}\n` +
      `Date: ${new Date().toLocaleDateString('en-US')}`
    );
  };

  const qrValue = computeQrPayload();

  // Compute display details
  const getDisplayDetails = () => {
    if (activeTab === 'product' && selectedProduct) {
      const price = selectedProduct.sellingPrice;
      const wholesale = selectedProduct.wholesalePrice || selectedProduct.sellingPrice;
      const formattedPrice = `TZS ${price.toLocaleString()}`;
      const code = selectedProduct.barcode || selectedProduct.sku;
      const stock = selectedProduct.branchStock[currentBranch] ?? selectedProduct.quantity;
      const unit = selectedProduct.unit || 'pcs';
      return {
        title: selectedProduct.name,
        subtitle: `${selectedProduct.brand || selectedProduct.category || 'Retail Item'} • SKU: ${selectedProduct.sku}`,
        code,
        priceTag: formattedPrice,
        extraInfo: `Stock: ${stock} ${unit}`,
        date: new Date().toLocaleDateString('en-US'),
        metaRows: [
          { label: 'Store / Branch', value: companyName },
          { label: 'Product Name', value: selectedProduct.name },
          { label: 'SKU / Barcode', value: `${selectedProduct.sku} / ${code}` },
          { label: 'Category & Brand', value: `${selectedProduct.category || 'General'} (${selectedProduct.brand || 'Standard'})` },
          { label: 'Retail Price', value: formattedPrice },
          { label: 'Wholesale Price', value: `TZS ${wholesale.toLocaleString()}` },
          { label: 'Available Stock', value: `${stock} ${unit}` }
        ]
      };
    }

    if (activeTab === 'invoice' && selectedInvoice) {
      const amount = `TZS ${selectedInvoice.grandTotal.toLocaleString()}`;
      const paid = `TZS ${(selectedInvoice.amountPaid || 0).toLocaleString()}`;
      const balance = `TZS ${Math.max(0, (selectedInvoice.grandTotal || 0) - (selectedInvoice.amountPaid || 0)).toLocaleString()}`;
      const clientName = selectedInvoice.customerDetails.fullName || 'Cash Customer';
      const clientPhone = selectedInvoice.customerDetails.phone || 'N/A';
      const itemCount = (selectedInvoice.items || []).length;
      const itemsPreview = (selectedInvoice.items || [])
        .slice(0, 3)
        .map(it => `${it.quantity}x ${it.productName}`)
        .join(', ');
      return {
        title: `Invoice ${selectedInvoice.invoiceNumber}`,
        subtitle: `Client: ${clientName} (${clientPhone})`,
        code: `${selectedInvoice.invoiceNumber} • Ref: ${selectedInvoice.refNumber || selectedInvoice.id}`,
        priceTag: amount,
        extraInfo: `${selectedInvoice.status.toUpperCase()} • ${selectedInvoice.paymentMethod} • ${itemCount} Item(s)`,
        date: selectedInvoice.invoiceDate,
        metaRows: [
          { label: 'Business & TIN', value: `${companyName} (TIN: ${profile?.tinNumber || '111-222-333'})` },
          { label: 'Invoice / Ref', value: `${selectedInvoice.invoiceNumber} (${selectedInvoice.refNumber || selectedInvoice.id})` },
          { label: 'Customer', value: `${clientName} (${clientPhone})` },
          { label: 'Items Purchased', value: `${itemCount} item(s): ${itemsPreview || 'N/A'}` },
          { label: 'Grand Total', value: amount },
          { label: 'Paid / Balance', value: `Paid: ${paid} | Bal: ${balance}` },
          { label: 'Status & Cashier', value: `${selectedInvoice.status} (${selectedInvoice.paymentMethod}) • ${selectedInvoice.salesperson || 'Staff'}` },
          { label: 'Issue / Due Date', value: `${selectedInvoice.invoiceDate} → ${selectedInvoice.dueDate}` }
        ]
      };
    }

    return {
      title: customTitle || 'Custom Business QR Code',
      subtitle: `${companyName} • Direct Scan Payload`,
      code: customText || window.location.origin,
      priceTag: '',
      extraInfo: 'Verified Business QR',
      date: new Date().toLocaleDateString('en-US'),
      metaRows: [
        { label: 'Business Name', value: companyName },
        { label: 'QR Title', value: customTitle || 'Custom Business QR Code' },
        { label: 'Encoded Content', value: customText || window.location.origin },
        { label: 'Generated Date', value: new Date().toLocaleDateString('en-US') }
      ]
    };
  };

  const details = getDisplayDetails();

  // Filtered lists for selectors
  const filteredProducts = allProducts.filter(p =>
    p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
    p.sku.toLowerCase().includes(productSearch.toLowerCase()) ||
    p.barcode.toLowerCase().includes(productSearch.toLowerCase())
  );

  const filteredInvoices = allInvoices.filter(inv =>
    inv.invoiceNumber.toLowerCase().includes(invoiceSearch.toLowerCase()) ||
    inv.customerDetails.fullName.toLowerCase().includes(invoiceSearch.toLowerCase())
  );

  // --- ACTIONS ---

  // 1. Download High-Resolution PNG
  const handleDownloadPng = async () => {
    const svgEl = qrSvgWrapperRef.current?.querySelector('svg');
    if (!svgEl) {
      showToast(language === 'SW' ? 'Hitilafu ya QR SVG' : 'QR SVG not found', 'info');
      return;
    }

    setIsGeneratingPng(true);
    try {
      const blob = await svgToPngBlob(svgEl, 4, '#ffffff');
      const filename = activeTab === 'product'
        ? `duka-product-qr-${selectedProduct?.sku || 'item'}.png`
        : activeTab === 'invoice'
          ? `duka-invoice-qr-${selectedInvoice?.invoiceNumber || 'receipt'}.png`
          : 'duka-qr-code.png';

      downloadFile(blob, filename);
      showToast(language === 'SW' ? 'Picha ya QR imepakuliwa!' : 'QR Code PNG downloaded!');
    } catch (err) {
      console.error(err);
      showToast(language === 'SW' ? 'Imeshindwa kutengeneza PNG' : 'Failed to export PNG', 'info');
    } finally {
      setIsGeneratingPng(false);
    }
  };

  // 2. Download Vector SVG
  const handleDownloadSvg = () => {
    const svgEl = qrSvgWrapperRef.current?.querySelector('svg');
    if (!svgEl) return;

    const xml = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const filename = activeTab === 'product'
      ? `duka-product-qr-${selectedProduct?.sku || 'item'}.svg`
      : activeTab === 'invoice'
        ? `duka-invoice-qr-${selectedInvoice?.invoiceNumber || 'receipt'}.svg`
        : 'duka-qr-code.svg';

    downloadFile(blob, filename);
    showToast(language === 'SW' ? 'Vector SVG imepakuliwa!' : 'Vector SVG downloaded!');
  };

  // 3. Copy PNG Image to Clipboard
  const handleCopyImage = async () => {
    const svgEl = qrSvgWrapperRef.current?.querySelector('svg');
    if (!svgEl) return;

    try {
      const blob = await svgToPngBlob(svgEl, 3, '#ffffff');
      const success = await copyImageToClipboard(blob);
      if (success) {
        showToast(language === 'SW' ? 'Picha ya QR imenakiliwa kwenye clipboard!' : 'QR image copied to clipboard!');
      } else {
        // Fallback: copy payload text
        await copyTextToClipboard(qrValue);
        showToast(language === 'SW' ? 'Msimbo wa QR umenakiliwa kama maandishi!' : 'Payload text copied to clipboard!');
      }
    } catch {
      await copyTextToClipboard(qrValue);
      showToast(language === 'SW' ? 'Msimbo umenakiliwa!' : 'Payload text copied!');
    }
  };

  // 4. Share via Web Share API
  const handleShare = async () => {
    const svgEl = qrSvgWrapperRef.current?.querySelector('svg');
    let blob: Blob | undefined;
    if (svgEl) {
      try {
        blob = await svgToPngBlob(svgEl, 3, '#ffffff');
      } catch (e) {
        console.warn('Could not make blob for sharing', e);
      }
    }

    const shareTitle = activeTab === 'product'
      ? `QR Code: ${selectedProduct?.name || 'Product'} (${details.priceTag})`
      : activeTab === 'invoice'
        ? `Receipt QR: ${selectedInvoice?.invoiceNumber || 'Invoice'}`
        : 'DUKA OS QR Code';

    const shareText = activeTab === 'product'
      ? `${selectedProduct?.name} - ${details.priceTag}\nSKU: ${selectedProduct?.sku} | Barcode: ${selectedProduct?.barcode || selectedProduct?.sku}\nScan in DUKA OS terminal.`
      : activeTab === 'invoice'
        ? `Invoice: ${selectedInvoice?.invoiceNumber}\nAmount: ${details.priceTag}\nStatus: ${selectedInvoice?.status}\nVerify authenticity via DUKA OS.`
        : `DUKA OS Optical Scan Payload: ${qrValue}`;

    const shared = await shareQRCode(shareTitle, shareText, blob);
    if (!shared) {
      // Fallback to WhatsApp link
      const encodedMsg = encodeURIComponent(`${shareTitle}\n\n${shareText}\n\nCode: ${qrValue}`);
      window.open(`https://api.whatsapp.com/send?text=${encodedMsg}`, '_blank');
      showToast(language === 'SW' ? 'Inafungua WhatsApp...' : 'Opening WhatsApp share...');
    } else {
      showToast(language === 'SW' ? 'Imeshirikiwa kikamilifu!' : 'Shared successfully!');
    }
  };

  // 5. WhatsApp Direct Share
  const handleWhatsAppShare = () => {
    const msg = activeTab === 'product'
      ? `🛍️ *${selectedProduct?.name}*\n💰 *${details.priceTag}*\n🏷️ SKU: \`${selectedProduct?.sku}\`\n🔢 Barcode: \`${selectedProduct?.barcode || selectedProduct?.sku}\`\n\n📌 *DUKA OS Smart POS Verified*`
      : activeTab === 'invoice'
        ? `🧾 *RISITI / INVOICE ${selectedInvoice?.invoiceNumber}*\n👤 Mteja: ${selectedInvoice?.customerDetails.fullName}\n💵 Jumla: *${details.priceTag}*\n📅 Tarehe: ${selectedInvoice?.invoiceDate}\n\n✅ *Imethibitishwa na DUKA OS ERP*`
        : `🔗 *DUKA OS QR Payload*: \`${qrValue}\``;

    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, '_blank');
  };

  // 6. Native Print with Thermal and Sheet Options
  const handlePrint = () => {
    const previewEl = labelPreviewRef.current;
    if (!previewEl) return;

    const count = sheetLayout === 'grid12' ? 12 : sheetLayout === 'grid6' ? 6 : printCopies;
    const labelHtml = previewEl.innerHTML;

    let itemsHtml = '';
    for (let i = 0; i < count; i++) {
      itemsHtml += `<div class="sticker-item">${labelHtml}</div>`;
    }

    const printWindow = window.open('', '_blank', 'width=700,height=800');
    if (!printWindow) {
      window.print();
      return;
    }

    const isThermal = template === 'thermal-sticker';
    const isGrid = sheetLayout !== 'single';

    const printCss = `
      @page {
        margin: ${isThermal ? '2mm' : '8mm'};
        size: ${isThermal ? '58mm auto' : 'auto'};
      }
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      body {
        background: #ffffff;
        color: #000000;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .print-wrapper {
        ${isGrid ? `
          display: grid;
          grid-template-columns: repeat(${sheetLayout === 'grid12' ? '3' : '2'}, 1fr);
          gap: 12px;
          padding: 8px;
        ` : `
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
          padding: 8px;
        `}
      }
      .sticker-item {
        page-break-inside: avoid;
        break-inside: avoid;
      }
      svg {
        display: block;
        margin: 0 auto;
      }
    `;

    const doc = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <title>${details.title} - DUKA OS QR Label</title>
          <style>${printCss}</style>
        </head>
        <body>
          <div class="print-wrapper">
            ${itemsHtml}
          </div>
          <script>
            window.onload = function() {
              window.focus();
              setTimeout(function() {
                window.print();
                setTimeout(function() { window.close(); }, 500);
              }, 400);
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(doc);
    printWindow.document.close();
  };

  if (!isOpen) return null;

  return (
    <div
      id="qr-generator-modal-backdrop"
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-xs animate-fade-in overflow-y-auto"
      onClick={handleClose}
    >
      <div
        id="qr-generator-modal-content"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-md shrink-0">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-sans font-black text-sm sm:text-base text-slate-900 dark:text-white tracking-tight">
                  {language === 'SW' ? 'Kizalisha QR Code & Lebo za Bidhaa' : 'QR Code & Label Studio'}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-200 text-slate-900 dark:bg-slate-800 dark:text-slate-200">
                  DUKA OS PRO
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {language === 'SW'
                  ? 'Tengeneza msimbo wa QR na vibandiko vya rafu ili kusoma kwa urahisi kwenye POS na Stoki.'
                  : 'Generate, customize, share, and print QR codes and shelf tags for instant optical scanning.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title={language === 'SW' ? 'Funga' : 'Close'}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Source Tab Switcher */}
        <div className="px-4 sm:px-6 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-white dark:bg-slate-900 shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => handleTabChange('product')}
            className={`pb-2.5 px-3 border-b-2 font-bold text-xs flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'product'
                ? 'border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            <Package className="h-4 w-4" />
            <span>{language === 'SW' ? 'Bidhaa za Stoki (Products)' : 'Inventory Products'}</span>
            <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {allProducts.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('invoice')}
            className={`pb-2.5 px-3 border-b-2 font-bold text-xs flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'invoice'
                ? 'border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>{language === 'SW' ? 'Ankara & Risiti (Invoices)' : 'Invoices & Receipts'}</span>
            <span className="ml-1 text-[10px] px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {allInvoices.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabChange('custom')}
            className={`pb-2.5 px-3 border-b-2 font-bold text-xs flex items-center gap-2 cursor-pointer transition-all ${
              activeTab === 'custom'
                ? 'border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>{language === 'SW' ? 'Msimbo Maalum / Lipa (Custom)' : 'Custom Text / Fast Pay'}</span>
          </button>
        </div>

        {/* Modal Main Body (Two Columns: Controls & Live Preview) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 bg-slate-50/50 dark:bg-slate-950/20">
          {/* Left Column: Selectors and Config Controls (7 cols) */}
          <div className="lg:col-span-7 space-y-5">
            {/* 1. Item Selection Tray */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5 text-slate-800 dark:text-slate-200" />
                  {activeTab === 'product'
                    ? (language === 'SW' ? 'Chagua Bidhaa ya Kutengenezea QR' : 'Select Product for QR Generation')
                    : activeTab === 'invoice'
                      ? (language === 'SW' ? 'Chagua Ankara au Risiti' : 'Select Invoice or Receipt')
                      : (language === 'SW' ? 'Weka Taarifa za Msimbo Maalum' : 'Enter Custom Payload Data')}
                </span>
                {activeTab === 'product' && selectedProduct && (
                  <span className="text-[10px] font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full border border-slate-300 dark:border-slate-700">
                    SKU: {selectedProduct.sku}
                  </span>
                )}
              </div>

              {/* Product Mode Selector */}
              {activeTab === 'product' && (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder={language === 'SW' ? 'Tafuta bidhaa kwa jina, SKU, au barcode...' : 'Filter products by name, SKU, or barcode...'}
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 border border-slate-150 dark:border-slate-800 rounded-lg">
                    {filteredProducts.slice(0, 8).map((p) => {
                      const isSelected = selectedProduct?.id === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedProduct(p)}
                          className={`w-full p-2 text-left flex items-center justify-between text-xs cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <div className="truncate pr-2">
                            <div className="truncate font-semibold">{p.name}</div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              SKU: {p.sku} {p.barcode ? `• Barcode: ${p.barcode}` : ''}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-black text-slate-900 dark:text-slate-100">
                              TZS {p.sellingPrice.toLocaleString()}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Payload encoding options for Product */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-400 text-[10px] uppercase font-bold mr-1">
                      Payload Mode:
                    </span>
                    {[
                      { id: 'details', label: 'Full Product Details (Recommended)' },
                      { id: 'url', label: 'Web Verification Link' },
                      { id: 'json', label: 'Structured JSON' },
                      { id: 'barcode', label: 'Barcode Only' },
                      { id: 'sku', label: 'SKU Only' }
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setProductPayloadMode(mode.id as any)}
                        className={`px-2 py-0.8 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                          productPayloadMode === mode.id
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Invoice Mode Selector */}
              {activeTab === 'invoice' && (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder={language === 'SW' ? 'Tafuta kwa namba ya ankara au jina la mteja...' : 'Filter by invoice number or client name...'}
                      value={invoiceSearch}
                      onChange={(e) => setInvoiceSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-900"
                    />
                  </div>

                  <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60 border border-slate-150 dark:border-slate-800 rounded-lg">
                    {filteredInvoices.slice(0, 8).map((inv) => {
                      const isSelected = selectedInvoice?.id === inv.id;
                      return (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => setSelectedInvoice(inv)}
                          className={`w-full p-2 text-left flex items-center justify-between text-xs cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-bold'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <div className="truncate pr-2">
                            <div className="font-semibold text-slate-900 dark:text-slate-100 font-mono">
                              {inv.invoiceNumber}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {inv.customerDetails.fullName || 'Cash Customer'} • {inv.invoiceDate}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-black text-slate-900 dark:text-white">
                              TZS {inv.grandTotal.toLocaleString()}
                            </div>
                            <span className="text-[9px] uppercase font-bold text-slate-600">
                              {inv.status}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Payload encoding options for Invoice */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-400 text-[10px] uppercase font-bold mr-1">
                      Format:
                    </span>
                    {[
                      { id: 'details', label: 'Full Invoice Details (Recommended)' },
                      { id: 'verifyUrl', label: 'Verification Link' },
                      { id: 'tra', label: 'TRA Fiscal Summary' },
                      { id: 'id', label: 'Invoice ID Only' }
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setInvoicePayloadMode(mode.id as any)}
                        className={`px-2 py-0.8 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                          invoicePayloadMode === mode.id
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Custom Mode Input */}
              {activeTab === 'custom' && (
                <div className="space-y-2.5">
                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                      {language === 'SW' ? 'Kichwa cha Lebo' : 'Label Header / Title'}
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. M-PESA LIPA NAMBA / TILL 554433"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                      {language === 'SW' ? 'Maudhui ya QR Code (URL au Namba)' : 'QR Code Content (URL, Text, or Till Number)'}
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. https://my-shop.tz or TILL-8833221"
                      value={customText}
                      onChange={(e) => setCustomText(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white font-mono"
                    />
                  </div>

                  {/* Fast presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: 'Shop Catalog Link', val: `${window.location.origin}/?catalog=true` },
                      { label: 'M-Pesa Till: 543210', val: '543210' },
                      { label: 'Customer Wi-Fi', val: 'WIFI:S:DUKA-GUEST;T:WPA;P:Karibu2026;;' }
                    ].map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setCustomTitle(preset.label);
                          setCustomText(preset.val);
                        }}
                        className="text-[9.5px] px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium cursor-pointer"
                      >
                        + {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Label Template & Style Options */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-slate-800 dark:text-slate-200" />
                {language === 'SW' ? 'Muonekano na Mpangilio wa Lebo' : 'Label Template & Customization'}
              </span>

              {/* Template selector pills */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { id: 'shelf-tag', name: language === 'SW' ? 'Lebo ya Rafu' : 'Shelf Price Tag', desc: '50x30mm retail' },
                  { id: 'thermal-sticker', name: language === 'SW' ? 'Stika ya POS' : 'Thermal Sticker', desc: '58/80mm roll' },
                  { id: 'invoice-slip', name: language === 'SW' ? 'Risiti ya Uhakiki' : 'Audit Slip', desc: 'Fiscal badge' },
                  { id: 'qr-only', name: language === 'SW' ? 'QR Pekee' : 'QR Minimal', desc: 'Clean vector' }
                ].map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setTemplate(tpl.id as LabelTemplate)}
                    className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                      template === tpl.id
                        ? 'border-slate-900 bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-slate-100 ring-1 ring-slate-900'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="font-bold text-xs">{tpl.name}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{tpl.desc}</div>
                  </button>
                ))}
              </div>

              {/* Customization Toggles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={showStoreName}
                    onChange={(e) => setShowStoreName(e.target.checked)}
                    className="rounded accent-slate-900"
                  />
                  <span className="text-[11px] font-medium">{language === 'SW' ? 'Jina la Duka' : 'Store Name'}</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={showPrice}
                    onChange={(e) => setShowPrice(e.target.checked)}
                    className="rounded accent-slate-900"
                  />
                  <span className="text-[11px] font-medium">{language === 'SW' ? 'Bei / Thamani' : 'Price / Total'}</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={showCodeText}
                    onChange={(e) => setShowCodeText(e.target.checked)}
                    className="rounded accent-slate-900"
                  />
                  <span className="text-[11px] font-medium">{language === 'SW' ? 'Msimbo Chini' : 'Code Number'}</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={showDate}
                    onChange={(e) => setShowDate(e.target.checked)}
                    className="rounded accent-slate-900"
                  />
                  <span className="text-[11px] font-medium">{language === 'SW' ? 'Tarehe' : 'Timestamp'}</span>
                </label>
              </div>

              {/* Colors and Quality */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    {language === 'SW' ? 'Rangi ya QR:' : 'QR Tone:'}
                  </span>
                  {[
                    { color: '#000000', name: 'Black' },
                    { color: '#0f172a', name: 'Slate 900' },
                    { color: '#334155', name: 'Slate 700' },
                    { color: '#475569', name: 'Slate 600' }
                  ].map((c) => (
                    <button
                      key={c.color}
                      type="button"
                      onClick={() => setQrFgColor(c.color)}
                      style={{ backgroundColor: c.color }}
                      className={`h-5 w-5 rounded-full cursor-pointer transition-transform ${
                        qrFgColor === c.color ? 'scale-125 ring-2 ring-slate-900 ring-offset-2' : 'hover:scale-110'
                      }`}
                      title={c.name}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    {language === 'SW' ? 'Uimara (ECC):' : 'Error Correction:'}
                  </span>
                  {(['L', 'M', 'Q', 'H'] as ErrorCorrection[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setQrErrorLevel(lvl)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer transition-colors ${
                        qrErrorLevel === lvl
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                      }`}
                      title={lvl === 'H' ? 'High 30% durability' : lvl}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 3. Sheet Printing Layout Options */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                  {language === 'SW' ? 'Mpangilio wa Karatasi (A4 Sheet Multi-Print)' : 'Batch Sticker Sheet Printing'}
                </span>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {language === 'SW'
                    ? 'Chapa vibandiko vingi mara moja kwenye karatasi ya stika ya A4.'
                    : 'Print multiple identical shelf labels on a single A4 adhesive sheet.'}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {[
                  { id: 'single', label: language === 'SW' ? '1 Lebo' : 'Single' },
                  { id: 'grid6', label: '6x Sheet' },
                  { id: 'grid12', label: '12x Sheet' }
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSheetLayout(s.id as any)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      sheetLayout === s.id
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Live Interactive Preview & Action Hub (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Live Visual Preview Container */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col items-center justify-center relative">
              <div className="absolute top-3 left-3 flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
                <Eye className="h-3 w-3 text-slate-700" />
                <span>{language === 'SW' ? 'Mfano wa Lebo' : 'Printable Preview'}</span>
              </div>

              <div className="absolute top-3 right-3 text-[10px] font-mono text-slate-400">
                {template === 'shelf-tag' ? '50 × 30 mm' : template === 'thermal-sticker' ? '58 mm' : '100% vector'}
              </div>

              {/* Printable Target Container (Ref-attached for clean printing and PNG capture) */}
              <div
                ref={labelPreviewRef}
                className="w-full flex justify-center py-6"
              >
                {/* 1. SHELF PRICE TAG */}
                {template === 'shelf-tag' && (
                  <div className="w-full max-w-[280px] bg-white text-black p-3.5 rounded-xl border-2 border-slate-900 shadow-md flex flex-col items-center text-center space-y-2">
                    {showStoreName && (
                      <div className="w-full pb-1 border-b border-dashed border-slate-300 flex items-center justify-between text-[9px] font-black uppercase tracking-widest text-slate-600">
                        <span>{companyName}</span>
                        <span>{details.date}</span>
                      </div>
                    )}

                    <div className="font-black text-xs uppercase leading-tight line-clamp-2 text-slate-900 px-1">
                      {details.title}
                    </div>

                    {showPrice && details.priceTag && (
                      <div className="bg-slate-950 text-white w-full py-1.5 px-2 rounded-md font-black text-base tracking-tight shadow-2xs">
                        {details.priceTag}
                      </div>
                    )}

                    <div ref={qrSvgWrapperRef} className="p-1.5 bg-white rounded flex justify-center">
                      <QRCodeSVG
                        value={qrValue}
                        size={148}
                        level={qrErrorLevel}
                        fgColor={qrFgColor}
                        bgColor="#ffffff"
                        includeMargin={true}
                      />
                    </div>

                    {showCodeText && (
                      <div className="font-mono text-[10px] font-bold tracking-wider text-slate-700">
                        {details.code}
                      </div>
                    )}

                    <div className="text-[8.5px] text-slate-400 font-medium pt-1 border-t border-slate-200 w-full flex justify-between">
                      <span>{details.subtitle}</span>
                      <span>{details.extraInfo}</span>
                    </div>
                  </div>
                )}

                {/* 2. THERMAL ADHESIVE STICKER */}
                {template === 'thermal-sticker' && (
                  <div className="w-full max-w-[240px] bg-white text-black p-3 rounded-lg border border-dashed border-slate-400 shadow-sm flex flex-col items-center text-center space-y-1.5">
                    {showStoreName && (
                      <div className="text-[9px] font-black tracking-widest uppercase text-slate-800">
                        {companyName}
                      </div>
                    )}

                    <div className="font-bold text-[11px] uppercase line-clamp-2 text-slate-900">
                      {details.title}
                    </div>

                    <div ref={qrSvgWrapperRef} className="p-1.5 bg-white rounded flex justify-center">
                      <QRCodeSVG
                        value={qrValue}
                        size={138}
                        level={qrErrorLevel}
                        fgColor={qrFgColor}
                        bgColor="#ffffff"
                        includeMargin={true}
                      />
                    </div>

                    {showCodeText && (
                      <div className="font-mono text-[9px] font-extrabold text-slate-800">
                        {details.code}
                      </div>
                    )}

                    {showPrice && details.priceTag && (
                      <div className="font-black text-sm text-slate-950 pt-0.5">
                        {details.priceTag}
                      </div>
                    )}

                    {showDate && (
                      <div className="text-[8px] text-slate-400">
                        {details.date} • SCAN TO POS
                      </div>
                    )}
                  </div>
                )}

                {/* 3. INVOICE VERIFICATION AUDIT SLIP */}
                {template === 'invoice-slip' && (
                  <div className="w-full max-w-[290px] bg-white text-black p-4 rounded-xl border-2 border-slate-900 shadow-md flex flex-col items-center text-center space-y-2">
                    <div className="flex items-center justify-between w-full border-b pb-1.5 border-slate-200 text-[9px] font-black uppercase text-slate-950">
                      <div className="flex items-center gap-1">
                        <ShieldCheck className="h-3.5 w-3.5 text-slate-800" />
                        <span>FISCAL RECEIPT TAG</span>
                      </div>
                      <span>DUKA OS</span>
                    </div>

                    <div className="font-mono font-black text-sm text-slate-900">
                      {details.code}
                    </div>

                    <div className="text-[10px] text-slate-600 font-medium">
                      {details.subtitle}
                    </div>

                    {showPrice && details.priceTag && (
                      <div className="bg-slate-100 text-slate-950 border border-slate-300 w-full py-1 rounded font-black text-sm">
                        TOTAL: {details.priceTag}
                      </div>
                    )}

                    <div ref={qrSvgWrapperRef} className="p-1.5 bg-white rounded flex justify-center">
                      <QRCodeSVG
                        value={qrValue}
                        size={148}
                        level={qrErrorLevel}
                        fgColor={qrFgColor}
                        bgColor="#ffffff"
                        includeMargin={true}
                      />
                    </div>

                    <div className="text-[9px] text-slate-400 font-medium">
                      {language === 'SW'
                        ? 'Soma QR kuthibitisha uhalisi wa risiti hii'
                        : 'Scan QR to verify authenticity and audit logs'}
                    </div>

                    <div className="text-[8px] font-mono text-slate-400 pt-1 border-t w-full flex justify-between">
                      <span>{details.date}</span>
                      <span>SECURE FISCAL SEAL</span>
                    </div>
                  </div>
                )}

                {/* 4. MINIMALIST QR WITH RELEVANT RECORD SUMMARY */}
                {template === 'qr-only' && (
                  <div className="w-full max-w-[270px] p-4 bg-white text-black rounded-2xl border border-slate-200 shadow-md flex flex-col items-center text-center space-y-2">
                    {showStoreName && (
                      <div className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                        {companyName}
                      </div>
                    )}
                    <div className="font-bold text-xs text-slate-900 line-clamp-1">
                      {details.title}
                    </div>
                    <div ref={qrSvgWrapperRef} className="p-2 bg-white rounded">
                      <QRCodeSVG
                        value={qrValue}
                        size={175}
                        level={qrErrorLevel}
                        fgColor={qrFgColor}
                        bgColor="#ffffff"
                        includeMargin={true}
                      />
                    </div>
                    {showCodeText && (
                      <div className="font-mono text-[10px] font-bold text-slate-700 max-w-[230px] truncate">
                        {details.code}
                      </div>
                    )}
                    <div className="text-[9px] text-slate-500 font-medium">
                      {details.subtitle}
                    </div>
                    {showPrice && details.priceTag && (
                      <div className="font-black text-xs text-slate-900 bg-slate-100 border border-slate-300 px-2.5 py-0.5 rounded">
                        {details.priceTag}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Embedded QR Details Breakdown Card */}
              <div className="w-full bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-left space-y-2 mt-1">
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 uppercase border-b border-slate-200/80 pb-1.5">
                  <span>Embedded QR Details ({activeTab.toUpperCase()})</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await copyTextToClipboard(qrValue);
                      showToast('QR details payload copied to clipboard!');
                    }}
                    className="text-slate-700 hover:text-slate-900 flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="h-2.5 w-2.5" />
                    <span>Copy Payload</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-1 text-[10.5px]">
                  {details.metaRows.map((row, idx) => (
                    <div key={idx} className="flex items-start justify-between gap-2">
                      <span className="text-slate-500 shrink-0">{row.label}:</span>
                      <strong className="text-slate-800 dark:text-slate-200 text-right font-semibold truncate max-w-[210px]">
                        {row.value}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Notification Toast */}
            {toastMessage && (
              <div className={`p-2.5 rounded-xl text-xs font-bold flex items-center justify-between shadow-sm animate-fade-in ${
                toastMessage.type === 'success'
                  ? 'bg-slate-900 border border-slate-700 text-white dark:bg-slate-100 dark:border-slate-300 dark:text-slate-900'
                  : 'bg-slate-100 border border-slate-300 text-slate-900 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100'
              }`}>
                <div className="flex items-center gap-2">
                  <Check className="h-4 w-4 shrink-0" />
                  <span>{toastMessage.text}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setToastMessage(null)}
                  className="opacity-70 hover:opacity-100 font-black px-1"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Primary Action Buttons Bar */}
            <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-2.5">
              {/* Row 1: Print & Share */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="w-full py-2.5 px-3 bg-slate-900 hover:bg-slate-800 active:scale-98 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all"
                >
                  <Printer className="h-4 w-4" />
                  <span>{language === 'SW' ? 'Chapa Lebo' : 'Print Label(s)'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  className="w-full py-2.5 px-3 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-all"
                >
                  <Share2 className="h-4 w-4" />
                  <span>{language === 'SW' ? 'Shiriki (Share)' : 'Share QR Code'}</span>
                </button>
              </div>

              {/* Row 2: Copy image, Download PNG, WhatsApp */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCopyImage}
                  className="py-2 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  title="Copy QR image to clipboard"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{language === 'SW' ? 'Nakili' : 'Copy'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadPng}
                  disabled={isGeneratingPng}
                  className="py-2 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  title="Download high-resolution PNG"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PNG</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="py-2 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  title="Download vector SVG"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>SVG</span>
                </button>
              </div>

              {/* Row 3: Direct WhatsApp trigger */}
              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="w-full py-2 px-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <MessageCircle className="h-4 w-4 text-slate-800 dark:text-slate-200" />
                <span>{language === 'SW' ? 'Tuma kwa WhatsApp' : 'Send via WhatsApp'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
