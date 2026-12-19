/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { 
  Search, 
  Send, 
  Mail, 
  Check, 
  X, 
  Clipboard, 
  Tag, 
  Layers, 
  Building2, 
  PhoneCall, 
  ArrowRight,
  Sparkles,
  RefreshCw,
  ShoppingBag,
  FileCheck,
  Printer,
  Trash2,
  Upload,
  Paperclip,
  Download,
  FileText
} from 'lucide-react';
import { db } from '../db';
import { printElement } from '../utils/print';
import { Product, LanguageCode } from '../types';
import { buildQuotationQrPayload } from '../utils/qrUtils';
import { generatePriceListPdfBase64 } from '../utils/pdfExport';
import TableColumnToggle, { TableColumnDef, useColumnVisibility } from './TableColumnToggle';
import GoogleSignInButton from './GoogleSignInButton';
import { connectGmailWithGoogle, firebaseAuth, getGmailAccessToken } from '../utils/firebaseSync';
import { EmailAttachment, sendEmailViaGmailApi } from '../utils/gmailSender';

interface PriceCatalogProps {
  language: LanguageCode;
  currentBranch: string;
  userEmail: string;
}

export default function PriceCatalog({ language, currentBranch, userEmail }: PriceCatalogProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedProducts, setSelectedProducts] = useState<{ [id: string]: boolean }>({});

  const priceGridCols: TableColumnDef[] = [
    { id: 'select', label: 'Select', pinned: true },
    { id: 'product', label: language === 'SW' ? 'Bidhaa' : 'Product', pinned: true },
    { id: 'retail', label: language === 'SW' ? 'Reja Reja' : 'Retail TZS', defaultVisibleMobile: true },
    { id: 'wholesale', label: language === 'SW' ? 'Jumla' : 'Wholesale TZS', defaultVisibleMobile: false },
    { id: 'stock', label: language === 'SW' ? 'Stoki' : 'Stock', defaultVisibleMobile: false }
  ];
  const quoteHistCols: TableColumnDef[] = [
    { id: 'customer', label: 'Customer Name', pinned: true },
    { id: 'contact', label: 'Contact', defaultVisibleMobile: false },
    { id: 'channel', label: 'Channel', defaultVisibleMobile: true },
    { id: 'items', label: 'Items Count', defaultVisibleMobile: false },
    { id: 'timestamp', label: 'Date & Time', defaultVisibleMobile: false }
  ];
  const priceColCtrl = useColumnVisibility('price_catalog_grid', priceGridCols);
  const quoteHistColCtrl = useColumnVisibility('price_quote_history', quoteHistCols);
  
  // Contact Sender Details
  const [customerPhone, setCustomerPhone] = useState(() => localStorage.getItem('SmartERP_SendPricePhone') || '');
  const [customerEmail, setCustomerEmail] = useState(() => localStorage.getItem('SmartERP_SendPriceEmail') || '');
  const [clientName, setClientName] = useState(() => localStorage.getItem('SmartERP_SendPriceName') || '');
  const [pricingType, setPricingType] = useState<'both' | 'retail' | 'wholesale'>('both');
  
  // Status states
  const [customMsg, setCustomMsg] = useState('');
  const [isMessageDirty, setIsMessageDirty] = useState(false);
  const [copiedStatus, setCopiedStatus] = useState(false);
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailSentStatus, setEmailSentStatus] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [isConnectingGmail, setIsConnectingGmail] = useState(false);
  const [hasGmailAuth, setHasGmailAuth] = useState(() => Boolean(getGmailAccessToken()));
  const [gmailEmail, setGmailEmail] = useState(() => firebaseAuth.currentUser?.email || '');
  const [pendingEmailConfirm, setPendingEmailConfirm] = useState<{
    to: string;
    subject: string;
    body: string;
    qRef: string;
    via: 'gmail' | 'smtp';
  } | null>(null);
  
  // Immersive PDF Quotation Modal State
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [quotationNumber, setQuotationNumber] = useState('');

  // Loaded profiles
  const [profile, setProfile] = useState(() => db.getProfile());

  // Active user checkers tracked in real-time
  const [activeOperator, setActiveOperator] = useState(() => localStorage.getItem('SmartERP_ActiveOperator') || 'Sada Salim');
  const [activeShift, setActiveShift] = useState(() => localStorage.getItem('SmartERP_ActiveShift') || 'Morning Shift');

  // Customer Attachments Loader State
  const [attachments, setAttachments] = useState<{ id: string; name: string; size: string; dataUrl?: string }[]>(() => {
    try {
      const stored = localStorage.getItem('SmartERP_PriceAttachments');
      return stored ? JSON.parse(stored) : [
        { id: 'attach-1', name: 'Master_Product_Catalog_2026.pdf', size: '1.4 MB' },
        { id: 'attach-2', name: 'Official_Wholesale_Retail_Price_Sheet.xlsx', size: '620 KB' }
      ];
    } catch {
      return [];
    }
  });

  const [sentHistory, setSentHistory] = useState(() => {
    try {
      const stored = localStorage.getItem('SmartERP_SentPriceHistory');
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('SmartERP_SentPriceHistory', JSON.stringify(sentHistory));
  }, [sentHistory]);

  useEffect(() => {
    localStorage.setItem('SmartERP_PriceAttachments', JSON.stringify(attachments));
  }, [attachments]);

  useEffect(() => {
    const loadCatalog = () => {
      setProducts(db.getProducts());
      setProfile(db.getProfile());
    };
    loadCatalog();
    setQuotationNumber(`QTN-${Date.now().toString().substring(5)}`);
    window.addEventListener('db-update', loadCatalog);
    window.addEventListener('storage', loadCatalog);
    return () => {
      window.removeEventListener('db-update', loadCatalog);
      window.removeEventListener('storage', loadCatalog);
    };
  }, []);

  useEffect(() => {
    if (isPdfModalOpen) {
      const qNum = quotationNumber || 'QTN-TEMP';
      const selectedList = products.filter(p => selectedProducts[p.id]);
      const currentQuotaItems = selectedList.length > 0 ? selectedList : products.slice(0, 8);
      const tot = currentQuotaItems.reduce((sum, item) => sum + (pricingType === 'wholesale' ? (item.wholesalePrice || item.sellingPrice) : item.sellingPrice), 0);
      const qrUrl = `${window.location.origin}/verify?type=quotation&client=${encodeURIComponent(clientName || 'Cash Customer')}&date=${new Date().toISOString().split('T')[0]}&total=${tot}`;
      db.addQRLog({
        transactionId: qNum,
        type: 'quotation',
        url: qrUrl,
        generatedBy: activeOperator || userEmail || 'Catalog Assistant'
      });

      // Save quotation records persistently for Document Center
      const existingQuotes = db.getQuotations();
      if (!existingQuotes.some(q => q.quotationNumber === qNum)) {
        db.addQuotation({
          id: `qtn-${Date.now()}`,
          quotationNumber: qNum,
          clientName: clientName || 'Walk-In Customer',
          date: new Date().toISOString().split('T')[0],
          items: currentQuotaItems.map(item => ({
            productName: item.name,
            sku: item.sku,
            qty: 1,
            price: pricingType === 'wholesale' ? (item.wholesalePrice || item.sellingPrice) : item.sellingPrice
          })),
          pricingType: pricingType,
          grandTotal: tot,
          salesperson: activeOperator || userEmail || 'Catalog Assistant',
          branchId: currentBranch
        });
      }
    }
  }, [isPdfModalOpen, quotationNumber, products, selectedProducts, pricingType, clientName, activeOperator, userEmail, currentBranch]);

  // Listen to profile / operator updates & Gmail OAuth state
  useEffect(() => {
    const handleStorageChange = () => {
      setProfile(db.getProfile());
      setActiveOperator(localStorage.getItem('SmartERP_ActiveOperator') || 'Sada Salim');
      setActiveShift(localStorage.getItem('SmartERP_ActiveShift') || 'Morning Shift');
    };
    const syncGmailState = () => {
      setHasGmailAuth(Boolean(getGmailAccessToken()));
      setGmailEmail(firebaseAuth.currentUser?.email || '');
    };
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('gmail-auth-updated', syncGmailState);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('gmail-auth-updated', syncGmailState);
    };
  }, []);

  // Save phone & email details to localStorage
  useEffect(() => {
    localStorage.setItem('SmartERP_SendPricePhone', customerPhone);
    localStorage.setItem('SmartERP_SendPriceEmail', customerEmail);
    localStorage.setItem('SmartERP_SendPriceName', clientName);
  }, [customerPhone, customerEmail, clientName]);

  // Extract unique categories
  const categories = ['All', ...Array.from(new Set(products.map(p => p.category)))];

  // Filtering products
  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (p.barcode && p.barcode.includes(searchQuery));
    const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  // Toggle selection
  const handleToggleProduct = (id: string) => {
    setSelectedProducts(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleSelectAll = (select: boolean) => {
    const updated: { [id: string]: boolean } = {};
    if (select) {
      filteredProducts.forEach(p => {
        updated[p.id] = true;
      });
    }
    setSelectedProducts(updated);
  };

  const getSelectedCount = () => {
    return Object.values(selectedProducts).filter(Boolean).length;
  };

  // Compile visual text message to copy or send via WhatsApp
  const compileMessageText = () => {
    const shopName = profile?.name || 'DUKA OS ENTERPRISE';
    const activeSeller = activeOperator;
    
    let msg = `*🛒 ${shopName.toUpperCase()} - OFFICIAL PRICE SHEET*\n`;
    
    const physicalLoc = [profile?.district, profile?.region].filter(Boolean).join(', ');
    if (physicalLoc) {
      msg += `📍 Location: *${physicalLoc}*\n`;
    }

    if (clientName.trim()) {
      msg += `Hello *${clientName.trim()}*,\n`;
    } else {
      msg += `Hello Valued Customer, `;
    }
    msg += `Here is our updated product price quotation tailored to your inquiry:\n\n`;

    const selectedList = products.filter(p => selectedProducts[p.id]);
    const itemsToFormat = selectedList.length > 0 ? selectedList : filteredProducts.slice(0, 15);

    if (selectedList.length === 0) {
      msg += `_(Showing top ${itemsToFormat.length} catalog items. Select specific items in the table to customize this quotation)_\n\n`;
    }

    itemsToFormat.forEach((p, idx) => {
      const stockQty = p.branchStock[currentBranch] ?? p.quantity ?? 0;
      msg += `*${idx + 1}. ${p.name.toUpperCase()}*\n`;
      msg += `   • SKU: \`${p.sku}\`\n`;
      
      if (pricingType === 'both' || pricingType === 'retail') {
        msg += `   • Retail Price: *TZS ${p.sellingPrice.toLocaleString()}*\n`;
      }
      if (pricingType === 'both' || pricingType === 'wholesale') {
        msg += `   • Wholesale Price: *TZS ${p.wholesalePrice.toLocaleString()}*\n`;
      }
      
      msg += `   • Stock Availability: ${stockQty > 0 ? `In Stock (${stockQty} pcs)` : `Out of Stock ❌`}\n\n`;
    });

    // Mention pricing document generated
    msg += `📄 *OFFICIAL QUOTATION DOCUMENT (PDF)*\n`;
    msg += `We have prepared an official PDF quotation with the breakdown above for your records.\n\n`;

    msg += `✍️ Prepared by: *${activeSeller}* (${activeShift})\n`;
    msg += `Phone: ${profile?.phone || '+255 754 000 111'}\n`;
    msg += `WhatsApp: ${profile?.whatsapp || '+255 784 222 333'}\n`;
    msg += `Thank you for your business!`;

    return msg;
  };

  // Keep live text message synced (only if user has not edited details manually)
  useEffect(() => {
    if (!isMessageDirty) {
      setCustomMsg(compileMessageText());
    }
  }, [selectedProducts, pricingType, clientName, products, searchQuery, selectedCategory, isMessageDirty, profile, activeOperator, activeShift]);

  // Handle local file uploads -> Covert to mock base64
  const handleAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 3 * 1024 * 1024) {
        alert('File is too large! Maximum allowed document size is 3MB.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const newAttachment = {
          id: `attach-${Date.now()}`,
          name: file.name,
          size: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
          dataUrl: reader.result as string
        };
        setAttachments(prev => [...prev, newAttachment]);
        db.logAudit('CREATE', 'CRM', `Uploaded new booklet catalog attachment: ${file.name}`, userEmail);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDeleteAttachment = (id: string, name: string) => {
    setAttachments(prev => prev.filter(a => a.id !== id));
    db.logAudit('DELETE', 'CRM', `Removed booklet attachment ${name}`, userEmail);
  };

  // Inject attachment simulated link directly into the template text area
  const handleInjectAttachment = (name: string) => {
    const downloadLink = `\n📁 *Attached Document:* [${name}] (${window.location.origin}/verify?type=download&id=document-${Date.now().toString(36)})\n`;
    setCustomMsg(prev => prev + downloadLink);
    setIsMessageDirty(true);
  };

  // Generate real WhatsApp click-to-chat links
  const handleSendWhatsApp = () => {
    setPhoneError('');
    let cleanerPhone = customerPhone.replace(/\D/g, ''); // strip spaces, plus sign etc.
    
    if (!cleanerPhone) {
      setPhoneError(language === 'SW' ? 'Tafadhali weka namba ya simu ya mteja!' : 'Please enter customer phone!');
      return;
    }

    // Default Tanzanian prefix if they typed starting with 0
    if (cleanerPhone.startsWith('0')) {
      cleanerPhone = '255' + cleanerPhone.substring(1);
    } else if (!cleanerPhone.startsWith('255') && cleanerPhone.length === 9) {
      cleanerPhone = '255' + cleanerPhone;
    }

    // Automatically copy details to clipboard
    try {
      navigator.clipboard.writeText(customMsg);
    } catch (e) {
      console.error(e);
    }

    // Log the transaction/blast in active audit database
    db.logAudit('TRANSFER', 'CRM', `Dispatched Quotation PDF and compiled sheet ${quotationNumber} to customer WhatsApp: ${cleanerPhone}`, userEmail);

    // Save into price catalog customer dispatch history
    const newLog = {
      id: 'log-' + Date.now(),
      clientName: clientName.trim() || (language === 'SW' ? 'Mteja Asiyejulikana' : 'Unknown Recipient'),
      customerPhone: cleanerPhone,
      customerEmail: customerEmail.trim() || '-',
      timestamp: new Date().toLocaleString(),
      itemsCount: getSelectedCount() || filteredProducts.slice(0, 15).length,
      channel: 'WhatsApp'
    };
    setSentHistory((prev: any) => [newLog, ...prev]);

    // Open physical PDF preview modal and trigger print/save in background
    setIsPdfModalOpen(true);

    // Launch WhatsApp without window.open popup blocking
    const whatsappUrl = `https://api.whatsapp.com/send?phone=${cleanerPhone}&text=${encodeURIComponent(customMsg)}`;
    const link = document.createElement('a');
    link.href = whatsappUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleConnectGmail = async () => {
    setIsConnectingGmail(true);
    setEmailError('');
    try {
      const res = await connectGmailWithGoogle();
      setHasGmailAuth(Boolean(res.accessToken));
      setGmailEmail(res.user.email || '');
    } catch (err: any) {
      setEmailError(err?.message || 'Google sign-in was cancelled or failed.');
    } finally {
      setIsConnectingGmail(false);
    }
  };

  const handleSendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError('');
    setEmailSentStatus(false);

    const targetEmail = customerEmail.trim();
    if (!targetEmail) {
      setEmailError(language === 'SW' ? 'Tafadhali weka barua pepe sahihi!' : 'Please enter a valid email address!');
      return;
    }

    const qRef = quotationNumber || `PRC-${new Date().getFullYear()}`;
    const subject =
      language === 'SW'
        ? `Orodha ya Bei (${qRef}) kutoka ${profile?.name || 'Duka OS'}`
        : `Official Price List (${qRef}) - ${profile?.name || 'Duka OS'}`;

    setPendingEmailConfirm({
      to: targetEmail,
      subject,
      body: customMsg,
      qRef,
      via: 'gmail'
    });
  };

  const handleConfirmSendEmail = async () => {
    if (!pendingEmailConfirm) return;
    const { to, subject, body, qRef, via } = pendingEmailConfirm;
    setEmailError('');
    setEmailSentStatus(false);
    setIsSendingEmail(true);

    const selectedRows = products.filter((p) => selectedProducts[p.id]);
    const itemsForPdf = selectedRows.length > 0 ? selectedRows : filteredProducts.slice(0, 15);
    const pricePdf = generatePriceListPdfBase64({
      quotationNumber: qRef,
      clientName,
      customerPhone,
      customerEmail: to,
      pricingType,
      items: itemsForPdf.map((p) => ({
        name: p.name,
        sku: p.sku,
        category: p.category,
        sellingPrice: p.sellingPrice,
        wholesalePrice: p.wholesalePrice,
        stockQty: p.branchStock[currentBranch] ?? p.quantity ?? 0,
      })),
      profile,
      preparedBy: activeOperator || userEmail,
    });

    const emailAttachments: EmailAttachment[] = [pricePdf];
    for (const att of attachments) {
      if (att.dataUrl && att.dataUrl.includes(';base64,')) {
        const [meta, b64] = att.dataUrl.split(';base64,');
        const mimeType = meta.replace(/^data:/, '') || 'application/octet-stream';
        if (b64) {
          emailAttachments.push({
            filename: att.name,
            mimeType,
            contentBase64: b64,
          });
        }
      }
    }

    try {
      if (via === 'gmail') {
        const gmailRes = await sendEmailViaGmailApi({
          toEmail: to,
          subject,
          body,
          fromName: profile?.name || 'Duka OS',
          replyToEmail: profile?.email || userEmail,
          attachments: emailAttachments
        });

        if (!gmailRes.ok) {
          setEmailError(
            gmailRes.error ||
              (language === 'SW'
                ? 'Imeshindwa kutuma kupitia Gmail. Tafadhali unganisha Gmail tena.'
                : 'Failed to send via Gmail. Please sign in with Google again.')
          );
          if (gmailRes.needsAuth) {
            setHasGmailAuth(false);
          }
          return;
        }
      } else {
        const response = await fetch('/api/send-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            senderEmail: profile?.email || userEmail,
            senderName: profile?.name || 'Duka OS',
            recipientEmail: to,
            subject,
            body,
            documentId: qRef,
            language,
            attachments: emailAttachments
          })
        });

        const resData = await response.json();
        if (!response.ok || !resData.success) {
          setEmailError(
            resData?.error ||
              (language === 'SW'
                ? 'Imeshindwa kutuma barua pepe kupitia seva.'
                : 'Failed to send email via server.')
          );
          if (response.status === 401 || response.status === 503) {
            setPendingEmailConfirm((prev) => (prev ? { ...prev, via: 'gmail' } : prev));
          }
          return;
        }
      }

      db.logAudit('TRANSFER', 'CRM', `Dispatched official pricing sheet email & PDF ${qRef} to client: ${to}`, userEmail);

      const newLog = {
        id: 'log-' + Date.now(),
        clientName: clientName.trim() || (language === 'SW' ? 'Mteja Asiyejulikana' : 'Unknown Recipient'),
        customerPhone: customerPhone.trim() || '-',
        customerEmail: to,
        timestamp: new Date().toLocaleString(),
        itemsCount: getSelectedCount() || filteredProducts.slice(0, 15).length,
        channel: 'Email'
      };
      setSentHistory((prev: any) => [newLog, ...prev]);

      setPendingEmailConfirm(null);
      setEmailSentStatus(true);
      setTimeout(() => {
        setEmailSentStatus(false);
      }, 4500);
    } catch (err: any) {
      setEmailError(
        err?.message ||
          (language === 'SW'
            ? 'Kushindwa kuwasiliana na huduma ya barua pepe.'
            : 'Unable to send email.')
      );
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleCopyClipboard = () => {
    navigator.clipboard.writeText(customMsg);
    setCopiedStatus(true);
    setTimeout(() => {
      setCopiedStatus(false);
    }, 2500);
  };

  // Compile active selected products specifically for quotation table
  const selectedList = products.filter(p => selectedProducts[p.id]);
  const quotationItems = selectedList.length > 0 ? selectedList : filteredProducts.slice(0, 8);

  return (
    <div className="space-y-6 animate-fade-in text-xs">
      
      {/* Title block with elegant glass visual accent */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-sm relative overflow-hidden">
        <div className="absolute right-0 top-0 h-full w-1/3 bg-radial-gradient from-slate-500/5 to-transparent pointer-events-none" />
        <div className="space-y-1 relative z-10">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl">
              <Tag className="h-5 w-5" />
            </div>
            <h2 className="text-sm font-black uppercase tracking-tight text-slate-800 dark:text-white">
              {language === 'SW' ? 'Katalugu ya Bei (Jumla na Reja Reja)' : 'Wholesale & Retail Price Sheet'}
            </h2>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xl">
            {language === 'SW' 
              ? 'Tazama na utume orodha ya bei ya bidhaa kwa wateja wako wa Reja Reja na Jumla. Unaweza kupakua brosha, kuhariri ujumbe, au kufungua PDF ya ankara ya kielektroniki.'
              : 'Browse and share interactive product price matrix. Filter by category, select preferred items, upload pricing sheets and generate dynamic quotation PDFs.'}
          </p>
        </div>

        <div className="flex gap-2 shrink-0">
          <button 
            type="button"
            onClick={() => {
              setQuotationNumber(`QTN-${Date.now().toString().substring(5)}`);
              setIsPdfModalOpen(true);
            }}
            className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg font-black uppercase tracking-wider text-[10px] transition-colors shadow-sm"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{language === 'SW' ? 'Tengeneza PDF ya Bei 📄' : 'Generate Quote PDF 📄'}</span>
          </button>
          
          <button 
            onClick={() => {
              setProducts(db.getProducts());
              setProfile(db.getProfile());
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg font-extrabold transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{language === 'SW' ? 'Rudisha' : 'Sync'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column: Interactive Price Menu View (Col 7) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white dark:bg-slate-950 p-4 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-4">
            
            {/* Filtering controls */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex flex-1 gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder={language === 'SW' ? 'Tafuta bidhaa kwa jina au SKU...' : 'Search product title, SKU, coding...'}
                    className="w-full pl-9 pr-4 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-slate-900 text-slate-850 dark:text-slate-200"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    db.logAudit('TRANSFER', 'CRM', `Searched price sheet for term: ${searchQuery}`, userEmail);
                  }}
                  className="bg-slate-900 hover:bg-slate-800 text-white font-black text-[10px] uppercase leading-none px-4 rounded-xl flex items-center gap-1.5 shrink-0 cursor-pointer shadow-sm transition-colors"
                >
                  <Search className="h-3 w-3" />
                  <span>{language === 'SW' ? 'Tafuta' : 'Search'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Layers className="h-3.5 w-3.5 text-slate-400" />
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-slate-900 font-extrabold"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>{c === 'All' ? (language === 'SW' ? 'Makundi Yote' : 'All Categories') : c}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick bulk actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-900/30 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800/50 text-[10.5px]">
              <span className="font-bold text-slate-505 dark:text-slate-400">
                {language === 'SW' 
                  ? `Inaonyesha bidhaa ${filteredProducts.length} zilizochujwa` 
                  : `Showing ${filteredProducts.length} filtered products`}
              </span>
              <div className="flex items-center gap-2 font-extrabold">
                <TableColumnToggle
                  columns={priceGridCols}
                  visibleMap={priceColCtrl.visibleMap}
                  onToggle={priceColCtrl.toggleColumn}
                  onShowAll={priceColCtrl.showAllColumns}
                />
                <button 
                  onClick={() => handleSelectAll(true)}
                  className="text-slate-900 dark:text-slate-100 hover:underline"
                >
                  {language === 'SW' ? 'Chagua Zote' : 'Select All'}
                </button>
                <span className="text-slate-300">|</span>
                <button 
                  onClick={() => handleSelectAll(false)}
                  className="text-slate-600 dark:text-slate-400 hover:underline"
                >
                  {language === 'SW' ? 'Futa Chagua Zote' : 'Clear Selection'}
                </button>
              </div>
            </div>

            {/* Product Grid Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-205 dark:border-slate-800">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 dark:bg-slate-900/60 text-slate-505 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 font-bold select-none text-[10.5px]">
                    {priceColCtrl.isVisible('select') && <th className="py-2.5 px-3 w-10 text-center">✓</th>}
                    {priceColCtrl.isVisible('product') && <th className="py-2.5 px-3">{language === 'SW' ? 'Bidhaa' : 'Product'}</th>}
                    {priceColCtrl.isVisible('retail') && <th className="py-2.5 px-3 text-right">{language === 'SW' ? 'Reja Reja TZS' : 'Retail TZS'}</th>}
                    {priceColCtrl.isVisible('wholesale') && <th className="py-2.5 px-3 text-right">{language === 'SW' ? 'Jumla TZS' : 'Wholesale TZS'}</th>}
                    {priceColCtrl.isVisible('stock') && <th className="py-2.5 px-3 text-center">{language === 'SW' ? 'Stoki' : 'Stock'}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-405 font-semibold">
                        <ShoppingBag className="h-6 w-6 mx-auto mb-1 text-slate-305" />
                        <p>{language === 'SW' ? 'Hakuna bidhaa inayolingana' : 'No matching materials cataloged'}</p>
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => {
                      const isChecked = !!selectedProducts[p.id];
                      const branchQty = p.branchStock[currentBranch] ?? p.quantity ?? 0;
                      return (
                        <tr 
                          key={p.id} 
                          onClick={() => handleToggleProduct(p.id)}
                          className={`hover:bg-slate-50/65 dark:hover:bg-slate-900/40 cursor-pointer transition-colors ${
                            isChecked ? 'bg-slate-100/80 dark:bg-slate-800/40' : ''
                          }`}
                        >
                          {priceColCtrl.isVisible('select') && (
                            <td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleProduct(p.id)}
                                className="h-3.5 w-3.5 accent-slate-900 text-slate-900 border-slate-300 dark:border-slate-700 rounded cursor-pointer"
                              />
                            </td>
                          )}
                          {priceColCtrl.isVisible('product') && (
                            <td className="py-3 px-3">
                              <div className="font-extrabold text-slate-850 dark:text-slate-100 uppercase">{p.name}</div>
                              <span className="text-[10px] text-slate-450 dark:text-slate-500 block font-mono mt-0.5">
                                SKU: {p.sku} | {p.category}
                              </span>
                            </td>
                          )}
                          {priceColCtrl.isVisible('retail') && (
                            <td className="py-3 px-3 text-right font-mono font-black text-slate-900 dark:text-slate-100">
                              {p.sellingPrice.toLocaleString()}
                            </td>
                          )}
                          {priceColCtrl.isVisible('wholesale') && (
                            <td className="py-3 px-3 text-right font-mono font-black text-slate-800 dark:text-slate-200">
                              {p.wholesalePrice.toLocaleString()}
                            </td>
                          )}
                          {priceColCtrl.isVisible('stock') && (
                            <td className="py-3 px-3 text-center font-bold">
                              {branchQty > 0 ? (
                                <span className="text-slate-900 dark:text-slate-100 bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded text-[9.5px]">
                                  {branchQty} pcs
                                </span>
                              ) : (
                                <span className="text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2 py-0.5 rounded text-[9.5px]">
                                  Out ❌
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="bg-slate-50 dark:bg-slate-900/30 p-3 rounded-xl border border-slate-100 dark:border-slate-800 text-[10px] leading-relaxed text-slate-500">
              💡 <strong>{language === 'SW' ? 'Maelekezo:' : 'Quick Tip:'}</strong> {language === 'SW'
                ? 'Bidhaa unazochagua kwa kuweka tiki (✓) hapa zitajazwa kiotomatiki kwenye sanduku la ujumbe upande wa kulia. Ukichagua tupu, mfumo utajaza bidhaa 15 za kwanza kutumia kielelezo cha bei!'
                : 'Checked products (✓) are automatically parsed into the broadcast preview. If empty, the system defaults to compiling the top 15 products for quick broadcasting.'}
            </div>

          </div>

          {/* DYNAMIC ATTACHMENTS MANAGER FORM & VIEWER */}
          <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b pb-2">
              <div>
                <h3 className="text-xs font-black uppercase text-slate-800 dark:text-slate-200 flex items-center gap-1.5 leading-none">
                  <Paperclip className="h-4 w-4 text-slate-800 dark:text-slate-200" />
                  <span>{language === 'SW' ? 'Viambatanisho vya Bei & Vipeperushi' : 'Pricing Brochures & Attachments Registry'}</span>
                </h3>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {language === 'SW' ? 'Weka viambatanisho vya PDFs ili uambatishe na ujumbe wa bei.' : 'Upload official PDF/Excel catalogs and insert direct booklet download URLs.'}
                </p>
              </div>

              <div className="mt-2 sm:mt-0">
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,image/*"
                  id="catalog-file-uploader"
                  className="hidden"
                  onChange={handleAttachmentUpload}
                />
                <label
                  htmlFor="catalog-file-uploader"
                  className="bg-slate-100 border border-slate-300 hover:bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-100 py-1.5 px-3 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Upload className="h-3 w-3" />
                  <span>{language === 'SW' ? 'Pakia Brosha 📁' : 'Upload Brochure 📁'}</span>
                </label>
              </div>
            </div>

            {attachments.length === 0 ? (
              <div className="py-4 text-center text-slate-400 text-[11px]">
                {language === 'SW' ? 'Bado hujapakia brosha yoyote.' : 'No uploaded catalog brochures found.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {attachments.map(a => (
                  <div key={a.id} className="p-3 bg-slate-50 dark:bg-slate-900 border dark:border-slate-800 rounded-xl flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <FileText className="h-4 w-4 text-slate-700 dark:text-slate-300 shrink-0" />
                        <span className="font-extrabold text-slate-850 dark:text-slate-200 truncate block text-[10.5px]">
                          {a.name}
                        </span>
                      </div>
                      <span className="text-[9px] text-slate-400 font-mono block pl-5 mt-0.5">Size: {a.size}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 pl-1">
                      <button
                        type="button"
                        onClick={() => handleInjectAttachment(a.name)}
                        className="bg-slate-900 hover:bg-slate-800 text-white p-1 rounded font-bold text-[9px] px-1.5 tracking-wider uppercase leading-tight"
                        title="Attach to customer message"
                      >
                        ⚡ Attach
                      </button>
                      
                      <button
                        type="button"
                        onClick={() => handleDeleteAttachment(a.id, a.name)}
                        className="text-slate-500 hover:text-slate-900 dark:hover:text-white p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: WhatsApp & Email Sender Panel (Col 5) */}
        <div className="lg:col-span-5 space-y-4">
          
          <div className="bg-white dark:bg-slate-950 p-4 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm space-y-4">
            
            <div className="border-b border-slate-100 dark:border-slate-800 pb-2.5 flex items-center justify-between">
              <span className="font-black text-xs uppercase tracking-wider text-slate-800 dark:text-white flex items-center gap-1.5">
                <Send className="h-4 w-4 text-slate-800 dark:text-slate-200" />
                {language === 'SW' ? 'Chombo cha WhatsApp / Email' : 'Broadcaster Desk'}
              </span>
              <span className="text-[10px] bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-full font-bold">
                {language === 'SW' ? `${getSelectedCount()} Imeteuliwa` : `${getSelectedCount()} Checked`}
              </span>
            </div>

            {/* Inputs Form */}
            <div className="space-y-3.5">
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black text-slate-450 dark:text-slate-400 uppercase tracking-widest block mb-1">
                    {language === 'SW' ? 'Jina la Mteja' : 'Customer Name'}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. David Fredrick"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-slate-900 text-slate-800 dark:text-slate-100 font-bold"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                  />
                </div>

                <div>
                  <label className="text-[10px] font-black text-slate-450 dark:text-slate-400 uppercase tracking-widest block mb-1">
                    {language === 'SW' ? 'Orodha ya Bei' : 'Price Matrix Filter'}
                  </label>
                  <select
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-slate-900 font-extrabold"
                    value={pricingType}
                    onChange={(e) => setPricingType(e.target.value as any)}
                  >
                    <option value="both">{language === 'SW' ? 'Zote mbili (Jumla & Reja Reja)' : 'Pricing Box (Both List)'}</option>
                    <option value="retail">{language === 'SW' ? 'Reja Reja Tu (Selling Price)' : 'Retail Only (S-Price)'}</option>
                    <option value="wholesale">{language === 'SW' ? 'Jumla Tu (Wholesale Price)' : 'Wholesale Only (W-Price)'}</option>
                  </select>
                </div>
              </div>

              {/* CRM Phone block */}
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[10px] font-black text-slate-450 dark:text-slate-400 uppercase tracking-widest block font-bold">
                    {language === 'SW' ? 'Namba ya Simu ya WhatsApp' : 'WhatsApp Contact Number'}
                  </label>
                  {(() => {
                    const clean = customerPhone.replace(/\D/g, '');
                    if (clean.startsWith('0')) {
                      return <span className="text-[8.5px] font-black text-slate-800 bg-slate-100 dark:bg-slate-800 dark:text-slate-200 px-1.5 rounded">{language === 'SW' ? '🔑 Tanzania (255)' : '🔑 Local (255)'}</span>;
                    }
                    return null;
                  })()}
                </div>

                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <PhoneCall className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="e.g. 0754 000 111 or +255 754 ..."
                      className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-1 focus:ring-slate-900 text-slate-850 dark:text-slate-150 font-mono font-bold"
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(e.target.value);
                        setPhoneError('');
                      }}
                    />
                  </div>
                  <button
                    onClick={handleSendWhatsApp}
                    type="button"
                    className="bg-slate-900 hover:bg-slate-800 text-white font-black text-[10px] px-3.5 rounded-lg flex items-center shrink-0 uppercase tracking-wide gap-1 shadow-sm transition-colors"
                  >
                    <span>{language === 'SW' ? 'Tuma WhatsApp' : 'Send WhatsApp'}</span>
                    <Send className="h-3 w-3" />
                  </button>
                </div>
                {phoneError && (
                  <p className="text-slate-900 dark:text-slate-100 font-bold text-[10px] mt-1">{phoneError}</p>
                )}
              </div>

              {/* CRM Email Block */}
              <form onSubmit={handleSendEmail} className="space-y-1">
                <label className="text-[10px] font-black text-slate-450 dark:text-slate-400 uppercase tracking-widest block font-bold">
                  {language === 'SW' ? 'Barua Pepe ya Mteja (Email)' : 'Client Email Endpoint'}
                </label>
                <div className="flex gap-1.5">
                  <div className="relative flex-1">
                    <Mail className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="email"
                      placeholder="e.g. client@company.com"
                      className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg focus:ring-1 focus:ring-slate-900 text-slate-850 dark:text-slate-150 font-mono"
                      value={customerEmail}
                      onChange={(e) => {
                        setCustomerEmail(e.target.value);
                        setEmailError('');
                      }}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSendingEmail}
                    className="bg-slate-800 hover:bg-slate-900 disabled:opacity-50 text-white font-black text-[10px] px-3.5 rounded-lg flex items-center shrink-0 uppercase tracking-wide gap-1 transition-colors cursor-pointer"
                  >
                    <span>
                      {isSendingEmail
                        ? (language === 'SW' ? 'Inatuma...' : 'Sending...')
                        : (language === 'SW' ? 'Tuma Barua' : 'Send Email')}
                    </span>
                    <Mail className="h-3 w-3" />
                  </button>
                </div>

                {/* Gmail OAuth Connection Bar */}
                <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2">
                  {hasGmailAuth ? (
                    <span className="text-[10px] font-semibold text-slate-900 bg-slate-100 border border-slate-300 px-2 py-1 rounded-md inline-flex items-center gap-1">
                      <Check className="h-3 w-3" />
                      <span>
                        {language === 'SW'
                          ? `Gmail imeunganishwa (${gmailEmail || 'Google'})`
                          : `Gmail connected (${gmailEmail || 'Google'})`}
                      </span>
                    </span>
                  ) : (
                    <GoogleSignInButton
                      onClick={handleConnectGmail}
                      loading={isConnectingGmail}
                      label={language === 'SW' ? 'Unganisha Gmail (Google)' : 'Sign in with Google'}
                    />
                  )}
                </div>

                {emailError && (
                  <p className="text-slate-900 bg-slate-100 border border-slate-900 rounded-lg p-2 font-bold text-[10px] mt-1">
                    {emailError}
                  </p>
                )}
                {emailSentStatus && (
                  <div className="bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-2 rounded-lg border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 font-bold text-[10.5px]">
                    <Check className="h-4 w-4" />
                    <span>
                      {language === 'SW'
                        ? `Orodha ya bei imetumwa kikamilifu kwa: ${customerEmail}!`
                        : `Pricing sheet sent successfully to: ${customerEmail}!`}
                    </span>
                  </div>
                )}
              </form>

              {/* Explicit Email Dispatch Confirmation Modal */}
              {pendingEmailConfirm && (
                <div className="fixed inset-0 bg-slate-950/75 z-[110] flex items-center justify-center p-4 backdrop-blur-xs">
                  <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2">
                        <div className="p-1.5 rounded-lg bg-slate-100 text-slate-900">
                          <Mail className="h-4 w-4" />
                        </div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {language === 'SW' ? 'Thibitisha Kutuma Barua Pepe' : 'Confirm Email Dispatch'}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingEmailConfirm(null)}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <div>
                        <span className="font-bold text-slate-800">{language === 'SW' ? 'Kwa:' : 'To:'}</span>{' '}
                        <span className="font-mono text-slate-900">{pendingEmailConfirm.to}</span>
                      </div>
                      <div>
                        <span className="font-bold text-slate-800">{language === 'SW' ? 'Kutoka:' : 'From:'}</span>{' '}
                        <span className="font-mono">
                          {pendingEmailConfirm.via === 'gmail'
                            ? gmailEmail || (language === 'SW' ? 'Akaunti yako ya Gmail' : 'Your Google Account')
                            : profile?.email || 'SMTP Server'}
                        </span>
                      </div>
                      <div>
                        <span className="font-bold text-slate-800">{language === 'SW' ? 'Kichwa:' : 'Subject:'}</span>{' '}
                        <span>{pendingEmailConfirm.subject}</span>
                      </div>
                      <div>
                        <span className="font-bold text-slate-800">{language === 'SW' ? 'Kiambatanisho cha PDF:' : 'PDF Attachment:'}</span>{' '}
                        <span className="font-mono font-bold text-slate-900">
                          {`Price_Sheet_${pendingEmailConfirm.qRef.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-slate-600">
                        {language === 'SW' ? 'Njia ya Kutuma:' : 'Delivery Channel:'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEmailError('');
                            setPendingEmailConfirm((prev) => (prev ? { ...prev, via: 'gmail' } : prev));
                          }}
                          className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                            pendingEmailConfirm.via === 'gmail'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          Gmail (Google)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEmailError('');
                            setPendingEmailConfirm((prev) => (prev ? { ...prev, via: 'smtp' } : prev));
                          }}
                          className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                            pendingEmailConfirm.via === 'smtp'
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          Server SMTP
                        </button>
                      </div>
                    </div>

                    {pendingEmailConfirm.via === 'gmail' && !hasGmailAuth && (
                      <div className="p-3 rounded-xl bg-slate-100 border border-slate-300 space-y-2">
                        <p className="text-[11px] font-semibold text-slate-900">
                          {language === 'SW'
                            ? 'Ingia kwa akaunti yako ya Google hapa chini ili kutuma barua pepe hii pamoja na PDF moja kwa moja:'
                            : 'Sign in with your Google account below to send this email and PDF directly from Gmail:'}
                        </p>
                        <GoogleSignInButton
                          onClick={handleConnectGmail}
                          loading={isConnectingGmail}
                          label="Sign in with Google"
                        />
                      </div>
                    )}

                    {emailError && (
                      <p className="text-slate-900 bg-slate-100 border border-slate-900 rounded-lg p-2 font-bold text-[10px]">
                        {emailError}
                      </p>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setPendingEmailConfirm(null)}
                        className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
                      >
                        {language === 'SW' ? 'Ghairi' : 'Cancel'}
                      </button>
                      <button
                        type="button"
                        disabled={isSendingEmail || (pendingEmailConfirm.via === 'gmail' && !hasGmailAuth)}
                        onClick={handleConfirmSendEmail}
                        className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>
                          {isSendingEmail
                            ? (language === 'SW' ? 'Inatuma...' : 'Sending...')
                            : (language === 'SW' ? 'Thibitisha & Tuma' : 'Confirm & Send Email')}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Message compiled Preview Block & Editor */}
              <div className="border-t border-slate-100 dark:border-slate-800 pt-3.5 space-y-1.5">
                <div className="flex justify-between items-center select-none">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block font-bold">
                    {language === 'SW' ? 'Ujumbe utakaotumwa (Orodha ya Bei)' : 'Customizable Broadcast Message Text'}
                  </label>
                  <div className="flex gap-3">
                    {isMessageDirty && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMessageDirty(false);
                          setCustomMsg(compileMessageText());
                        }}
                        className="text-[9.5px] text-slate-700 hover:underline font-bold"
                      >
                        [Reset to Template]
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyClipboard}
                      className="text-[10px] text-slate-900 dark:text-slate-100 font-bold hover:underline flex items-center gap-1"
                    >
                      {copiedStatus ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-slate-900 dark:text-slate-100" />
                          <span className="text-slate-900 dark:text-slate-100 font-bold">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Clipboard className="h-3.5 w-3.5" />
                          <span>Copy Message</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* TEXTAREA EDITOR - Allows manual edit before send */}
                <textarea
                  className="w-full h-80 bg-slate-900 border border-slate-800 rounded-xl p-3 font-mono text-[10.5px] text-slate-100 leading-relaxed focus:outline-none focus:ring-1 focus:ring-slate-500 shadow-inner resize-y"
                  value={customMsg}
                  onChange={(e) => {
                    setCustomMsg(e.target.value);
                    setIsMessageDirty(true);
                  }}
                  placeholder="Draft your offer sheet message..."
                />
                
                <p className="text-[9px] text-slate-400 leading-none">
                  🏢 {language === 'SW' ? 'Unaweza kubadilisha orodha na maandishi hapo juu moja kwa moja kwa mkono.' : 'This text editor is live! Feel free to customize greetings, discounts, or banking codes manually.'}
                </p>
              </div>

            </div>

          </div>
        </div>

      </div>

      {/* Recipient History List - Pia ionyeshe watu ambao imewatumia kama history hivi */}
      <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-xs font-black uppercase text-slate-800 dark:text-slate-100 tracking-wider">
              {language === 'SW' ? 'Historia ya Kutuma Bei kwa Wateja' : 'Quotation Dispatch Recipient History'}
            </h3>
            <p className="text-[10px] text-slate-400 mt-0.5">
              {language === 'SW' 
                ? 'Hapa ni orodha ya wateja waliopokea mazingira ya bei zetu kwa WhatsApp au Email.' 
                : 'Interactive real-time historical logs of clients who were forwarded custom pricing catalogs.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <TableColumnToggle
              columns={quoteHistCols}
              visibleMap={quoteHistColCtrl.visibleMap}
              onToggle={quoteHistColCtrl.toggleColumn}
              onShowAll={quoteHistColCtrl.showAllColumns}
            />
            {sentHistory.length > 0 && (
              <button 
                onClick={() => setSentHistory([])}
                className="text-[10px] text-slate-700 font-bold hover:underline"
              >
                {language === 'SW' ? 'Futa Historia Yote' : 'Clear Log History'}
              </button>
            )}
          </div>
        </div>

        {sentHistory.length === 0 ? (
          <div className="py-8 text-center text-slate-400 text-xs">
            {language === 'SW' ? 'Bado hujatuma orodha ya bei kwa mteja yeyote katika kipindi hiki!' : 'No custom quotation shares or broadcasts recorded yet!'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b text-slate-400 uppercase text-[9px] tracking-wider font-extrabold pb-2">
                  {quoteHistColCtrl.isVisible('customer') && <th className="py-2.5">Customer Name</th>}
                  {quoteHistColCtrl.isVisible('contact') && <th className="py-2.5">Contact (Phone / Email)</th>}
                  {quoteHistColCtrl.isVisible('channel') && <th className="py-2.5 text-center">Channel</th>}
                  {quoteHistColCtrl.isVisible('items') && <th className="py-2.5 text-center">Items Count</th>}
                  {quoteHistColCtrl.isVisible('timestamp') && <th className="py-2.5 text-right">Date &amp; Time</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-900 leading-relaxed font-medium text-stone-900 dark:text-stone-100">
                {sentHistory.map((h: any) => (
                  <tr key={h.id} className="text-slate-705 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    {quoteHistColCtrl.isVisible('customer') && (
                      <td className="py-2.5 font-bold text-slate-900 dark:text-white uppercase">{h.clientName}</td>
                    )}
                    {quoteHistColCtrl.isVisible('contact') && (
                      <td className="py-2.5 font-mono text-[11px]">
                        {h.customerPhone !== '-' && <span className="block text-slate-800 dark:text-slate-200">📞 {h.customerPhone}</span>}
                        {h.customerEmail !== '-' && <span className="block text-slate-700 dark:text-slate-300">✉️ {h.customerEmail}</span>}
                      </td>
                    )}
                    {quoteHistColCtrl.isVisible('channel') && (
                      <td className="py-2.5 text-center">
                        <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                          h.channel === 'WhatsApp' 
                            ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border border-slate-900' 
                            : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100 border border-slate-300'
                        }`}>
                          {h.channel}
                        </span>
                      </td>
                    )}
                    {quoteHistColCtrl.isVisible('items') && (
                      <td className="py-2.5 text-center font-mono font-extrabold text-[12px]">{h.itemsCount}</td>
                    )}
                    {quoteHistColCtrl.isVisible('timestamp') && (
                      <td className="py-2.5 text-right font-mono text-slate-450">{h.timestamp}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ======================================================= */}
      {/* IMMERSIVE QUOTATION PDF PRINT VIEW OVERLAY MODAL */}
      {/* ======================================================= */}
      {isPdfModalOpen && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto select-none print:static print:bg-white print:p-0">
          
          <div className="bg-white dark:bg-slate-900 w-full max-w-3xl rounded-2xl border shadow-2xl flex flex-col max-h-[90vh] overflow-hidden print:static print:border-none print:max-h-full print:shadow-none">
            
            {/* Modal Actions Bar (No-Print) */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950/50 border-b flex justify-between items-center print:hidden">
              <div className="flex items-center gap-2">
                <FileCheck className="h-5 w-5 text-slate-900 dark:text-slate-100" />
                <span className="font-extrabold text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                  {language === 'SW' ? 'Muhakiki wa Quotation & PDF' : 'Quotation Document Preview'}
                </span>
              </div>

              <div className="flex items-center gap-2.5 font-bold">
                <button
                  onClick={() => printElement('quotation-printable-canvas', `Quotation_${clientName.replace(/\s+/g, '_') || 'Customer'}`)}
                  className="bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[10.5px] uppercase tracking-wide px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  <span>{language === 'SW' ? 'Chapa au Hifadhi PDF' : 'Print / Export PDF'}</span>
                </button>
                
                <button
                  type="button"
                  onClick={() => {
                    alert(language === 'SW' ? 'Ankara imeandaliwa na kuhifadhiwa kiusalama!' : 'Quotation workbook successfully registered and generated!');
                    setIsPdfModalOpen(false);
                  }}
                  className="bg-slate-800 hover:bg-slate-700 text-white font-extrabold text-[10.5px] uppercase tracking-wide px-3 py-2 rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  {language === 'SW' ? 'Hifadhi Leda' : 'Log Save'}
                </button>

                <button
                  onClick={() => setIsPdfModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg border hover:bg-slate-100 transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* PRINT CANVAS SHEET CONTAINER */}
            <div className="flex-1 overflow-y-auto p-8 bg-white text-slate-900 font-sans print:static print:overflow-visible print:p-0" id="quotation-printable-canvas">
              
              {/* Header block with Logo and Company Info */}
              <div className="flex justify-between items-start border-b pb-6 mb-6">
                
                {/* Brand Visual Logo */}
                <div>
                  {profile?.logoUrl ? (
                    <img src={profile.logoUrl} className="h-14 w-auto object-contain mb-2 max-w-[160px]" alt="Logo" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="text-slate-900 font-sans font-black tracking-tighter text-lg bg-slate-100 px-3.5 py-2 border border-slate-300 rounded-xl uppercase inline-block mb-2">
                      🏢 {profile?.name || 'DUKA OS Enterprise'}
                    </div>
                  )}
                  <h1 className="text-xl font-black tracking-tight uppercase text-slate-900">
                    {language === 'SW' ? 'MAKADIRIO YA BEI / QUOTATION' : 'OFFICIAL PRICING QUOTATION'}
                  </h1>
                  <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block mt-0.5">
                    No: {quotationNumber}
                  </span>
                </div>

                {/* Secure Quotation QR Stamp with full details */}
                <div className="text-right">
                  <div className="bg-slate-50 p-2.5 rounded-xl border border-dashed flex items-center gap-2.5">
                    <div className="bg-white p-1 rounded border shrink-0">
                      <QRCodeSVG
                        value={buildQuotationQrPayload(
                          {
                            quotationNumber,
                            clientName: clientName || 'Cash Customer',
                            date: new Date().toISOString().split('T')[0],
                            pricingType,
                            grandTotal: quotationItems.reduce(
                              (sum, item) =>
                                sum +
                                (pricingType === 'wholesale'
                                  ? item.wholesalePrice || item.sellingPrice
                                  : item.sellingPrice),
                              0
                            ),
                            salesperson: userEmail,
                            items: quotationItems.map(item => ({
                              productName: item.name,
                              qty: 1,
                              price:
                                pricingType === 'wholesale'
                                  ? item.wholesalePrice || item.sellingPrice
                                  : item.sellingPrice
                            }))
                          },
                          profile,
                          'details'
                        )}
                        size={88}
                        level="L"
                        fgColor="#000000"
                        bgColor="#ffffff"
                        includeMargin={true}
                      />
                    </div>
                    <div className="text-left font-mono text-[8.5px] leading-snug text-slate-600 space-y-0.5">
                      <span className="font-extrabold text-slate-900 block">VERIFIED QUOTATION QR</span>
                      <div>Quote No: <strong>{quotationNumber}</strong></div>
                      <div>Client: <strong>{clientName || 'Cash Customer'}</strong> ({pricingType.toUpperCase()})</div>
                      <div>Items: <strong>{quotationItems.length}</strong> • Date: {new Date().toLocaleDateString('en-US')}</div>
                    </div>
                  </div>
                </div>

              </div>

              {/* CRM Seller & Buyer Contact blocks */}
              <div className="grid grid-cols-2 gap-8 text-xs mb-6 pb-6 border-b border-slate-100">
                
                {/* Seller Side */}
                <div>
                  <span className="font-bold text-[9.5px] text-slate-400 uppercase tracking-widest block mb-1">Seller Details:</span>
                  <div className="space-y-1">
                    <strong className="text-slate-800 text-sm">{profile?.name || 'DUKA OS ENTERPRISE'}</strong>
                    <div className="text-slate-500 font-medium leading-normal space-y-0.5 mt-0.5">
                      {profile?.district && profile?.region && (
                        <div>📍 Location: {profile.district}, {profile.region} - {profile.country || 'Tanzania'}</div>
                      )}
                      {profile?.address && <div>Address: {profile.address}</div>}
                      <div>TIN Code: <span className="font-bold font-mono text-slate-800">{profile?.tinNumber || '00-000-000'}</span></div>
                      <div>VAT Registration: <span className="font-mono text-slate-800">{profile?.vatNumber || 'VAT-XXX'}</span></div>
                      <div>Email Support: {profile?.email || 'sales@dukaos.co.tz'}</div>
                      <div>Contact Line: {profile?.phone || '+255 754 000 111'}</div>
                      <div>WhatsApp Channel: {profile?.whatsapp || '+255 784 222 333'}</div>
                    </div>
                  </div>
                </div>

                {/* Buyer Client Side */}
                <div>
                  <span className="font-bold text-[9.5px] text-slate-400 uppercase tracking-widest block mb-1">Client Details:</span>
                  <div className="space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                    {clientName.trim() ? (
                      <strong className="text-slate-900 text-sm uppercase block">🎯 {clientName.trim()}</strong>
                    ) : (
                      <em className="text-slate-400 block">Valued Walk-In Customer</em>
                    )}
                    
                    <div className="text-slate-600 font-medium leading-normal space-y-1 mt-1 pl-1">
                      {customerPhone.trim() && (
                        <div>📞 Phone: <span className="font-bold font-mono">{customerPhone}</span></div>
                      )}
                      {customerEmail.trim() && (
                        <div>✉️ Email Address: <span className="font-mono">{customerEmail}</span></div>
                      )}
                      <div className="text-[9.5px] text-slate-400 pt-1.5 border-t border-slate-200 mt-1.5">
                        Quote Issued: <span className="font-bold font-mono text-slate-700">{new Date().toLocaleDateString()}</span>
                      </div>
                      <div className="text-[9.5px] text-slate-400">
                        Quotation Valid until: <span className="font-bold font-mono text-slate-600">{new Date(Date.now() + 14 * 24 * 3600 * 1000).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>
                </div>

              </div>

              {/* Items price listing table */}
              <div>
                <span className="font-bold text-[9.5px] text-slate-400 uppercase tracking-widest block mb-1">Price Catalog Listing Matrix:</span>
                <table className="w-full text-left border-collapse text-xs mb-6">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 font-extrabold uppercase text-[9px] tracking-wider border-b border-t">
                      <th className="py-2 px-3 w-8 text-center">S/N</th>
                      <th className="py-2 px-3">Item Name & SKU</th>
                      <th className="py-2 px-3">Logistics Category</th>
                      <th className="py-2 px-3 text-right font-black">Selling Price (TZS)</th>
                      <th className="py-2 px-3 text-center">Branch Stock Available</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {quotationItems.map((item, index) => {
                      const branchQty = item.branchStock[currentBranch] ?? item.quantity ?? 0;
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/50">
                          <td className="py-3 px-3 text-center font-bold font-mono text-[11px]">{index + 1}</td>
                          <td className="py-3 px-3">
                            <span className="font-extrabold text-slate-900 uppercase">{item.name}</span>
                            <span className="block text-[8.5px] text-slate-400 font-mono mt-0.5">SKU: {item.sku}</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="bg-slate-100 text-slate-705 px-1.5 py-0.5 rounded text-[9.5px] font-semibold uppercase">{item.category}</span>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-black text-slate-800">
                            {(pricingType === 'wholesale' ? (item.wholesalePrice || item.sellingPrice) : item.sellingPrice).toLocaleString()} TZS
                          </td>
                          <td className="py-3 px-3 text-center font-extrabold font-mono text-slate-900">
                            {branchQty > 0 ? `${branchQty} pcs` : 'Out of Stock ❌'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Bottom Terms, Stamp, Signature block */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-end border-t pt-6 text-xs">
                
                {/* Left block notes */}
                <div className="space-y-4 font-medium text-slate-500 pl-1 leading-relaxed text-[10.5px]">
                  <div>
                    <h4 className="font-black text-slate-800 uppercase text-[9.5px] tracking-widest block mb-1">Standard Quotation Conditions:</h4>
                    <ol className="list-decimal list-inside space-y-0.5">
                      <li>All quoted prices are verified in our official Duka OS catalog.</li>
                      <li>Volume discounts and wholesale tiers depend on final order quantities.</li>
                      <li>All payments must be made through our official company accounts.</li>
                    </ol>
                  </div>
                  
                  {profile?.companyStamp && (
                    <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 italic text-[10px] font-serif">
                      🔒 Official Seal: "{profile.companyStamp}"
                    </div>
                  )}
                </div>

                {/* Right block stamp & verification QR code block */}
                <div className="flex items-center justify-center gap-4 flex-wrap md:flex-nowrap">
                  <div className="flex flex-col items-center justify-center text-center p-2.5 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200">
                    <QRCodeSVG 
                      value={buildQuotationQrPayload(
                        {
                          quotationNumber,
                          clientName: clientName || 'Cash Customer',
                          date: new Date().toISOString().split('T')[0],
                          pricingType,
                          grandTotal: quotationItems.reduce(
                            (sum, item) =>
                              sum +
                              (pricingType === 'wholesale'
                                ? item.wholesalePrice || item.sellingPrice
                                : item.sellingPrice),
                            0
                          ),
                          salesperson: userEmail,
                          items: quotationItems.map(item => ({
                            productName: item.name,
                            qty: 1,
                            price:
                              pricingType === 'wholesale'
                                ? item.wholesalePrice || item.sellingPrice
                                : item.sellingPrice
                          }))
                        },
                        profile,
                        'details'
                      )}
                      size={96}
                      level="L"
                      fgColor="#000000"
                      bgColor="#ffffff"
                      includeMargin={true}
                    />
                    <span className="text-[7.5px] uppercase font-bold text-slate-700 mt-1 block">
                      {quotationNumber} • {clientName || 'Cash Customer'}
                    </span>
                    <span className="text-[7px] font-mono text-slate-500 block">
                      Total: TZS {quotationItems.reduce((sum, item) => sum + (pricingType === 'wholesale' ? (item.wholesalePrice || item.sellingPrice) : item.sellingPrice), 0).toLocaleString()}
                    </span>
                  </div>

                  <div className="flex flex-col items-center justify-center text-center">
                    <div className="border-4 border-double border-slate-900 text-slate-900 dark:border-slate-200 dark:text-slate-100 rounded-full h-28 w-28 p-2 flex flex-col justify-center items-center select-none font-bold scale-90">
                      <span className="text-[7px] uppercase font-black font-sans shrink-0 truncate max-w-[80px]">{profile?.name ? profile.name.substring(0, 18) : 'DUKA OS'}</span>
                      <span className="text-[10px] uppercase font-black tracking-widest shrink-0 py-0.5">CERTIFIED</span>
                      <span className="text-[7px] italic shrink-0 leading-none">Smart ERP</span>
                      <span className="text-[7px] uppercase mt-0.5 shrink-0 font-mono text-slate-500">{new Date().getFullYear()} SECURE</span>
                    </div>
                    <span className="text-[9px] font-mono text-slate-400 mt-1 block pl-1">
                      Authorized Electronic Seal
                    </span>
                  </div>
                </div>

              </div>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}
