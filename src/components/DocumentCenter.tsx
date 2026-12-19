/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Search, 
  Calendar, 
  Printer, 
  Download, 
  Share2, 
  QrCode, 
  Send,
  CheckCircle2, 
  Clipboard, 
  Check, 
  ExternalLink,
  ChevronRight,
  Filter,
  FileSpreadsheet,
  X,
  CreditCard,
  UserCheck,
  Building,
  DollarSign,
  Mail,
  History,
  AlertCircle
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Invoice, Quotation, QRLog } from '../types';
import { db } from '../db';
import { translations } from '../translations';
import { printElement, downloadDocumentFile } from '../utils/print';
import { exportSingleDocumentToPDF, generateSingleDocumentPdfBase64 } from '../utils/pdfExport';
import { buildInvoiceQrPayload, buildQuotationQrPayload } from '../utils/qrUtils';
import GoogleSignInButton from './GoogleSignInButton';
import { connectGmailWithGoogle, firebaseAuth, getGmailAccessToken } from '../utils/firebaseSync';
import { sendEmailViaGmailApi } from '../utils/gmailSender';

interface DocumentCenterProps {
  language: 'EN' | 'SW';
  currentBranch: string;
  userEmail: string;
}

export default function DocumentCenter({ language, currentBranch, userEmail }: DocumentCenterProps) {
  const [activeSubTab, setActiveSubTab] = useState<'invoices' | 'receipts' | 'quotations' | 'sheets'>('invoices');
  const [searchQuery, setSearchQuery] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Loaded database items state
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [qrLogs, setQrLogs] = useState<QRLog[]>([]);

  // Preview & Sharing Modal states
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [selectedQuotation, setSelectedQuotation] = useState<Quotation | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<'Modern' | 'Classic' | 'Thermal' | 'Luxury'>('Modern');
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  
  // Quick Actions Toolbar states
  const [quickActionTab, setQuickActionTab] = useState<'download' | 'print' | 'email'>('download');
  const [isBulkDownloading, setIsBulkDownloading] = useState(false);
  const [bulkDownloadStatus, setBulkDownloadStatus] = useState<Record<string, 'pending' | 'success'>>({});
  const [isBulkSending, setIsBulkSending] = useState(false);
  const [bulkEmailStatus, setBulkEmailStatus] = useState<Record<string, 'pending' | 'sending' | 'sent' | 'failed'>>({});

  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [whatsappTemplateStyle, setWhatsappTemplateStyle] = useState<'Modern' | 'Thermal' | 'Luxury'>('Modern');
  const [whatsappCustomText, setWhatsappCustomText] = useState('');
  const [copiedUrlId, setCopiedUrlId] = useState<string | null>(null);

  // Email Dispatch Modal states
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailSenderChoice, setEmailSenderChoice] = useState<'profile' | 'machine'>('profile');
  const [emailDispatchMethod, setEmailDispatchMethod] = useState<'gmail' | 'mailto' | 'server'>('gmail');
  const [emailRecipient, setEmailRecipient] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailSentSuccess, setEmailSentSuccess] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [smtpConfigured, setSmtpConfigured] = useState<boolean | null>(null);
  const [hasGmailAuth, setHasGmailAuth] = useState(() => Boolean(getGmailAccessToken()));
  const [gmailAccountEmail, setGmailAccountEmail] = useState(() => firebaseAuth.currentUser?.email || '');
  const [isConnectingGmail, setIsConnectingGmail] = useState(false);
  const [confirmingEmailSend, setConfirmingEmailSend] = useState(false);
  const [confirmBulkEmailOpen, setConfirmBulkEmailOpen] = useState(false);
  const [emailLogsList, setEmailLogsList] = useState<{
    id: string;
    sender: string;
    recipient: string;
    subject: string;
    date: string;
    status: 'Sent' | 'Processing';
    docType: 'Invoice' | 'Quotation';
    docRef: string;
  }[]>([]);

  // Load datasets dynamically
  const loadDocumentsData = () => {
    const allInvoices = db.getInvoices().filter(inv => inv.branchId === currentBranch);
    setInvoices(allInvoices);
    setQuotations(db.getQuotations().filter(q => q.branchId === currentBranch));
    setQrLogs(db.getQRLogs());
  };

  useEffect(() => {
    loadDocumentsData();
    // Instantly sync when DB changes
    const handleDbUpdate = () => {
      loadDocumentsData();
    };
    const syncGmailAuth = () => {
      setHasGmailAuth(Boolean(getGmailAccessToken()));
      setGmailAccountEmail(firebaseAuth.currentUser?.email || '');
    };
    window.addEventListener('db-update', handleDbUpdate);
    window.addEventListener('gmail-auth-updated', syncGmailAuth);

    // Passive fallback interval (15 seconds) to save CPU
    const interval = setInterval(loadDocumentsData, 15000);

    return () => {
      window.removeEventListener('db-update', handleDbUpdate);
      window.removeEventListener('gmail-auth-updated', syncGmailAuth);
      clearInterval(interval);
    };
  }, [currentBranch]);

  // Clear selections on category subtab transitions
  useEffect(() => {
    setSelectedDocIds([]);
  }, [activeSubTab]);

  // Handle WhatsApp parameters generation
  useEffect(() => {
    if (selectedInvoice) {
      const biz = db.getProfile();
      const phoneClean = selectedInvoice.customerDetails.phone !== 'Walk-In' ? selectedInvoice.customerDetails.phone : '';
      setWhatsappPhone(phoneClean);
      
      const welcome = language === 'SW' ? 'Habari!' : 'Hello!';
      const invoiceText = language === 'SW' 
        ? `Nyaraka yako ya ankara kutoka kwa ${biz?.name || 'Duka OS Ltd'}.\nNamba ya Ankara: ${selectedInvoice.invoiceNumber}\nKiasi: TZS ${selectedInvoice.grandTotal.toLocaleString()}\nUnaweza kuthibitisha sasa kupitia: ${window.location.origin}/verify?type=invoice&ref=${selectedInvoice.refNumber}`
        : `Your invoice document from ${biz?.name || 'Duka OS Enterprise'}.\nInvoice No: ${selectedInvoice.invoiceNumber}\nTotal Amount: TZS ${selectedInvoice.grandTotal.toLocaleString()}\nVerify official payment register securely here: ${window.location.origin}/verify?type=invoice&ref=${selectedInvoice.refNumber}`;
        
      setWhatsappCustomText(invoiceText);
    } else if (selectedQuotation) {
      const biz = db.getProfile();
      setWhatsappPhone('');
      const quoteText = language === 'SW'
        ? `Habari! Mfumo wa Duka OS umekusanyia makadirio rasmi ya bei kutoka katika stoki ya ${biz?.name || 'Duka OS Ltd'}.\nNamba ya Makadirio: ${selectedQuotation.quotationNumber}\nMteja: ${selectedQuotation.clientName}\nKiasi Chetu: TZS ${selectedQuotation.grandTotal.toLocaleString()}\nThibitisha hapa: ${window.location.origin}/verify?type=quotation&client=${encodeURIComponent(selectedQuotation.clientName)}&total=${selectedQuotation.grandTotal}`
        : `Hello! Duka OS ERP compiled an official price quotation for you from ${biz?.name || 'Duka OS'}.\nQuotation Reference: ${selectedQuotation.quotationNumber}\nClient: ${selectedQuotation.clientName}\nEstimated Total: TZS ${selectedQuotation.grandTotal.toLocaleString()}\nVerify live details here: ${window.location.origin}/verify?type=quotation&client=${encodeURIComponent(selectedQuotation.clientName)}&total=${selectedQuotation.grandTotal}`;
      setWhatsappCustomText(quoteText);
    }
  }, [selectedInvoice, selectedQuotation, whatsappTemplateStyle]);

  const getInvoiceTimeLabel = (inv: Invoice): string => {
    if (inv.invoiceTime) return inv.invoiceTime;
    if (inv.createdAt) {
      const d = new Date(inv.createdAt);
      if (!isNaN(d.getTime())) {
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
      }
    }
    const idMatch = inv.id?.match(/(?:pos|inv)-(\d{12,13})/);
    if (idMatch) {
      const d = new Date(Number(idMatch[1]));
      if (!isNaN(d.getTime())) {
        return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
      }
    }
    return '';
  };

  const getInvoiceItemsSummary = (inv: Invoice): string => {
    if (!inv.items || inv.items.length === 0) return '';
    const preview = inv.items
      .slice(0, 3)
      .map(it => `${it.productName} x${it.quantity}`)
      .join(', ');
    if (inv.items.length > 3) {
      const rest = inv.items.length - 3;
      return `${preview} (+${rest} ${language === 'SW' ? 'nyingine' : 'more'})`;
    }
    return preview;
  };

  // Filtering Logic (Comprehensive keyword & date search across all document tabs)
  const cleanSearch = searchQuery.trim().toLowerCase();
  const numericSearch = cleanSearch.replace(/[,_\s]/g, '');

  const invoiceMatchesSearch = (inv: Invoice): boolean => {
    if (!cleanSearch) return true;
    const totalStr = String(inv.grandTotal || '');
    const formattedTotal = Number(inv.grandTotal || 0).toLocaleString().toLowerCase();
    return (
      (inv.invoiceNumber || '').toLowerCase().includes(cleanSearch) ||
      (inv.refNumber || '').toLowerCase().includes(cleanSearch) ||
      (inv.poNumber || '').toLowerCase().includes(cleanSearch) ||
      (inv.customerDetails?.fullName || '').toLowerCase().includes(cleanSearch) ||
      (inv.customerDetails?.companyName || '').toLowerCase().includes(cleanSearch) ||
      (inv.customerDetails?.phone || '').toLowerCase().includes(cleanSearch) ||
      (inv.customerDetails?.email || '').toLowerCase().includes(cleanSearch) ||
      (inv.salesperson || '').toLowerCase().includes(cleanSearch) ||
      (inv.status || '').toLowerCase().includes(cleanSearch) ||
      (inv.paymentMethod || '').toLowerCase().includes(cleanSearch) ||
      formattedTotal.includes(cleanSearch) ||
      (numericSearch.length > 0 && totalStr.includes(numericSearch)) ||
      (Array.isArray(inv.items) &&
        inv.items.some(
          it =>
            (it.productName || '').toLowerCase().includes(cleanSearch) ||
            (it.sku || '').toLowerCase().includes(cleanSearch) ||
            (it.barcode || '').toLowerCase().includes(cleanSearch)
        ))
    );
  };

  const invoiceMatchesDate = (inv: Invoice): boolean =>
    (!startDate || inv.invoiceDate >= startDate) &&
    (!endDate || inv.invoiceDate <= endDate);

  const matchingCommercialInvoicesCount = invoices.filter(
    inv => !(inv.salesperson.includes('Shift') || inv.customerId === 'walk-in') && invoiceMatchesSearch(inv) && invoiceMatchesDate(inv)
  ).length;

  const matchingReceiptsCount = invoices.filter(
    inv => (inv.salesperson.includes('Shift') || inv.customerId === 'walk-in') && invoiceMatchesSearch(inv) && invoiceMatchesDate(inv)
  ).length;

  const filteredInvoices = invoices.filter(inv => {
    const isPOS = inv.salesperson.includes('Shift') || inv.customerId === 'walk-in';
    const matchesTab = activeSubTab === 'receipts' ? isPOS : !isPOS;
    return matchesTab && invoiceMatchesSearch(inv) && invoiceMatchesDate(inv);
  });

  const filteredQuotations = quotations.filter(q => {
    const totalStr = String(q.grandTotal || '');
    const formattedTotal = Number(q.grandTotal || 0).toLocaleString().toLowerCase();
    const matchesSearch =
      !cleanSearch ||
      (q.quotationNumber || '').toLowerCase().includes(cleanSearch) ||
      (q.clientName || '').toLowerCase().includes(cleanSearch) ||
      (q.salesperson || '').toLowerCase().includes(cleanSearch) ||
      (q.pricingType || '').toLowerCase().includes(cleanSearch) ||
      formattedTotal.includes(cleanSearch) ||
      (numericSearch.length > 0 && totalStr.includes(numericSearch)) ||
      (Array.isArray(q.items) &&
        q.items.some(
          it =>
            (it.productName || '').toLowerCase().includes(cleanSearch) ||
            (it.sku || '').toLowerCase().includes(cleanSearch)
        ));

    const matchesDate =
      (!startDate || q.date >= startDate) &&
      (!endDate || q.date <= endDate);

    return matchesSearch && matchesDate;
  });

  const filteredQrLogs = qrLogs.filter(log => {
    const logDate = log.timestamp ? String(log.timestamp).slice(0, 10) : '';
    const matchesSearch =
      !cleanSearch ||
      (log.transactionId || '').toLowerCase().includes(cleanSearch) ||
      (log.invoiceNumber || '').toLowerCase().includes(cleanSearch) ||
      (log.type || '').toLowerCase().includes(cleanSearch) ||
      (log.url || '').toLowerCase().includes(cleanSearch) ||
      (log.generatedBy || '').toLowerCase().includes(cleanSearch);
    const matchesDate =
      (!startDate || logDate >= startDate) &&
      (!endDate || logDate <= endDate);
    return matchesSearch && matchesDate;
  });

  // Export any list cleanly to offline Excel CSV structure
  const handleExportToExcel = () => {
    let csvHeader = "";
    let csvBody = "";
    
    if (activeSubTab === 'invoices' || activeSubTab === 'receipts') {
      csvHeader = "Document Number,Date,Customer,Total Amount (TZS),Payment Method,Salesperson / Cashier,Status\n";
      filteredInvoices.forEach(inv => {
        csvBody += `"${inv.invoiceNumber}","${inv.invoiceDate}","${inv.customerDetails.fullName.replace(/"/g, '""')}","${inv.grandTotal}","${inv.paymentDetails?.paymentMethod || 'Cash'}","${inv.salesperson.replace(/"/g, '""')}","${inv.status}"\n`;
      });
    } else if (activeSubTab === 'quotations') {
      csvHeader = "Quotation Number,Date,Customer,Total Amount (TZS),Pricing Tier,Prepared By\n";
      filteredQuotations.forEach(q => {
        csvBody += `"${q.quotationNumber}","${q.date}","${q.clientName.replace(/"/g, '""')}","${q.grandTotal}","${q.pricingType}","${q.salesperson}"\n`;
      });
    } else {
      csvHeader = "Transaction ID,Date,Document Type,QR Verification URL,Generated By\n";
      filteredQrLogs.forEach(log => {
        csvBody += `"${log.transactionId}","${new Date(log.timestamp).toLocaleDateString()}","${log.type}","${log.url}","${log.generatedBy}"\n`;
      });
    }

    const csvContent = csvHeader + csvBody;
    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.href = url;
    const documentName = activeSubTab === 'invoices' ? 'Commercial_Invoices' : activeSubTab === 'receipts' ? 'POS_Sales_Receipts' : activeSubTab === 'quotations' ? 'Price_Quotations' : 'QR_Verification_Logs';
    link.download = `${documentName}_Report_${new Date().toISOString().split('T')[0]}.csv`;
    
    document.body.appendChild(link);
    link.click();
    
    setTimeout(() => {
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 100);

    db.logAudit('TRANSFER', 'DocumentCenter', `Exported document ledger table of ${activeSubTab} to Excel CSV sheet format`, userEmail);
  };

  const handleCopyVerificationLink = (url: string, id: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrlId(id);
    setTimeout(() => setCopiedUrlId(null), 1500);
  };

  // Safe user-initiated WhatsApp link triggering to bypass popup blockers
  const handleShareToWhatsAppGo = () => {
    if (!whatsappPhone) return;
    const cleanPhone = whatsappPhone.replace(/\D/g, '');
    
    const link = document.createElement("a");
    link.href = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(whatsappCustomText)}`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    setIsShareModalOpen(false);
    db.logAudit('TRANSFER', 'DocumentCenter', `Shared PDF link of transaction directly to customer WhatsApp ${whatsappPhone}`, userEmail);
  };

  // Modern element printing helper using unified printElement inside clean HTML iframe context
  const handlePrintDocument = (id: string) => {
    const documentName = selectedInvoice 
      ? `Invoice_${selectedInvoice.invoiceNumber}` 
      : selectedQuotation 
        ? `Quotation_${selectedQuotation.quotationNumber}` 
        : 'Document';

    printElement(id, documentName);
    db.logAudit('TRANSFER', 'DocumentCenter', `Printed document ${documentName} layout format`, userEmail);
  };

  // High-fidelity blob-based document download helper
  const handleDownloadDocument = (id: string) => {
    const documentName = selectedInvoice 
      ? `Invoice_${selectedInvoice.invoiceNumber}` 
      : selectedQuotation 
        ? `Quotation_${selectedQuotation.quotationNumber}` 
        : 'Document';

    downloadDocumentFile(id, documentName, `${documentName}.html`);
    db.logAudit('TRANSFER', 'DocumentCenter', `Downloaded offline high-fidelity document file for ${documentName}`, userEmail);
  };

  // Unified Individual Document Exporter (PDF / EXCEL CSV)
  const handleExportIndividual = (id: string, format: 'PDF' | 'EXCEL') => {
    const inv = invoices.find(item => item.id === id);
    const q = quotations.find(item => item.id === id);
    const profile = db.getProfile();

    if (format === 'PDF') {
      exportSingleDocumentToPDF(inv || null, q || null, profile, language);
      const documentName = inv ? `Invoice_${inv.invoiceNumber}` : q ? `Quotation_${q.quotationNumber}` : 'Document';
      db.logAudit('TRANSFER', 'DocumentCenter', `Exported individual high-fidelity PDF for ${documentName}`, userEmail);
    } else if (format === 'EXCEL') {
      let csvContent = "";
      let docName = "";
      
      if (inv) {
        docName = `Invoice_${inv.invoiceNumber}`;
        // Header
        csvContent += `DUKA OS ENTERPRISE - INVOICE SHEET\n`;
        csvContent += `Enterprise,"${profile?.name || 'SMART ERP INC'}"\n`;
        csvContent += `TIN,"${profile?.tinNumber || '112-402-921'}" | VRN: "${profile?.vatNumber || '40032912-F'}"\n`;
        csvContent += `Address,"${profile?.address || 'Dar es Salaam'}"\n`;
        csvContent += `\n`;
        csvContent += `INVOICE REFERENCE DETAILS\n`;
        csvContent += `Invoice Number,${inv.invoiceNumber}\n`;
        csvContent += `Issue Date,${inv.invoiceDate}\n`;
        csvContent += `Due Date,${inv.dueDate}\n`;
        csvContent += `Salesperson,"${inv.salesperson.replace(/"/g, '""')}"\n`;
        csvContent += `Branch Code,${inv.branchId}\n`;
        csvContent += `Status,${inv.status}\n`;
        csvContent += `\n`;
        csvContent += `CUSTOMER PROFILE\n`;
        csvContent += `Full Name,"${inv.customerDetails.fullName.replace(/"/g, '""')}"\n`;
        if (inv.customerDetails.companyName) {
          csvContent += `Company,"${inv.customerDetails.companyName.replace(/"/g, '""')}"\n`;
        }
        csvContent += `Phone,"${inv.customerDetails.phone}"\n`;
        csvContent += `Email,"${inv.customerDetails.email}"\n`;
        if (inv.customerDetails.tinNumber) {
          csvContent += `Client TIN,"${inv.customerDetails.tinNumber}"\n`;
        }
        csvContent += `\n`;
        csvContent += `LINE ITEM DETAILS\n`;
        csvContent += `Item Name,SKU,Unit Price (TZS),Quantity,Line Total (TZS)\n`;
        inv.items?.forEach(item => {
          csvContent += `"${item.productName.replace(/"/g, '""')}","${item.sku || ''}",${item.unitPrice || 0},${item.quantity || 0},${(item.unitPrice || 0) * (item.quantity || 0)}\n`;
        });
        csvContent += `\n`;
        csvContent += `SUM TOTALS\n`;
        csvContent += `,,Subtotal Excl VAT,TZS ${Math.round(inv.grandTotal / 1.18).toLocaleString()}\n`;
        csvContent += `,,VAT Standard (18%),TZS ${Math.round(inv.grandTotal - (inv.grandTotal / 1.18)).toLocaleString()}\n`;
        csvContent += `,,GRAND TOTAL DIRECT,TZS ${inv.grandTotal.toLocaleString()}\n`;
      } else if (q) {
        docName = `Quotation_${q.quotationNumber}`;
        // Header
        csvContent += `DUKA OS ENTERPRISE - ESTIMATE PROFORMA QUOTATION SHEET\n`;
        csvContent += `Enterprise,"${profile?.name || 'SMART ERP INC'}"\n`;
        csvContent += `Address,"${profile?.address || 'Dar es Salaam'}"\n`;
        csvContent += `\n`;
        csvContent += `PROFORMA REFERENCE DETAILS\n`;
        csvContent += `Quotation Number,${q.quotationNumber}\n`;
        csvContent += `Issue Date,${q.date}\n`;
        csvContent += `Pricing Tier,${q.pricingType.toUpperCase()}\n`;
        csvContent += `Compiled By,"${q.salesperson.replace(/"/g, '""')}"\n`;
        csvContent += `\n`;
        csvContent += `CLIENT PROFILE\n`;
        csvContent += `Client Name,"${q.clientName.replace(/"/g, '""')}"\n`;
        csvContent += `\n`;
        csvContent += `LINE ITEM ESTIMATES\n`;
        csvContent += `Item Name,SKU,Estimated Rate (TZS),Quantity,Subtotal (TZS)\n`;
        q.items?.forEach(item => {
          csvContent += `"${item.productName.replace(/"/g, '""')}","${item.sku || ''}",${item.price || 0},${item.qty || 0},${(item.price || 0) * (item.qty || 0)}\n`;
        });
        csvContent += `\n`;
        csvContent += `SUM TOTALS\n`;
        csvContent += `,,Subtotal Excl VAT,TZS ${Math.round(q.grandTotal / 1.18).toLocaleString()}\n`;
        csvContent += `,,VAT Standard (18%),TZS ${Math.round(q.grandTotal - (q.grandTotal / 1.18)).toLocaleString()}\n`;
        csvContent += `,,ESTIMATED TOTAL BUDGET,TZS ${q.grandTotal.toLocaleString()}\n`;
      } else {
        return;
      }

      // Export as high-fidelity CSV blob with Excel BOM prefix for perfect character loading in Microsoft Excel
      const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${docName}.csv`;
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 100);

      db.logAudit('TRANSFER', 'DocumentCenter', `Exported individual document ${docName} to Excel CSV spreadsheet format`, userEmail);
    }
  };

  const handleBatchPrint = () => {
    if (selectedDocIds.length === 0) return;
    const documentName = `Batch_${activeSubTab}_Report`;
    printElement('batch-print-canvas', documentName);
    db.logAudit('TRANSFER', 'DocumentCenter', `Executed Batch Print of ${selectedDocIds.length} documents from ${activeSubTab}`, userEmail);
  };

  const handleBatchDownload = () => {
    if (selectedDocIds.length === 0) return;
    const documentName = `Batch_${activeSubTab}_Report`;
    downloadDocumentFile('batch-print-canvas', documentName, `${documentName}.html`);
    db.logAudit('TRANSFER', 'DocumentCenter', `Executed Batch Download of ${selectedDocIds.length} documents from ${activeSubTab}`, userEmail);
  };

  const handleIndividualDownloadAll = async () => {
    if (selectedDocIds.length === 0) return;
    setIsBulkDownloading(true);
    
    // Set all status to pending
    const initialStatus: Record<string, 'pending' | 'success'> = {};
    selectedDocIds.forEach(id => {
      initialStatus[id] = 'pending';
    });
    setBulkDownloadStatus(initialStatus);

    for (let i = 0; i < selectedDocIds.length; i++) {
      const id = selectedDocIds[i];
      const inv = invoices.find(item => item.id === id);
      const q = quotations.find(item => item.id === id);
      const docName = inv 
        ? `Invoice_${inv.invoiceNumber}` 
        : q 
          ? `Quotation_${q.quotationNumber}` 
          : 'Document';

      // Call download with slight delay to avoid browser popup blocking
      await new Promise(resolve => setTimeout(resolve, 400));
      downloadDocumentFile(`batch-item-${id}`, docName, `${docName}.html`);
      
      setBulkDownloadStatus(prev => ({ ...prev, [id]: 'success' }));
    }

    db.logAudit('TRANSFER', 'DocumentCenter', `Executed Individual Bulk Download of ${selectedDocIds.length} documents`, userEmail);
    setIsBulkDownloading(false);
  };

  const handleBulkEmailDispatch = async () => {
    if (selectedDocIds.length === 0) return;
    setIsBulkSending(true);

    const initialStatus: Record<string, 'pending' | 'sending' | 'sent' | 'failed'> = {};
    selectedDocIds.forEach(id => {
      initialStatus[id] = 'pending';
    });
    setBulkEmailStatus(initialStatus);

    const biz = db.getProfile();
    const senderAddr = emailSenderChoice === 'profile' ? (biz?.email || 'sales@dukaos.co.tz') : userEmail;

    for (let i = 0; i < selectedDocIds.length; i++) {
      const id = selectedDocIds[i];
      setBulkEmailStatus(prev => ({ ...prev, [id]: 'sending' }));

      const inv = invoices.find(item => item.id === id);
      const q = quotations.find(item => item.id === id);

      let recipient = '';
      let subject = '';
      let body = '';
      let docNum = '';
      let docType: 'Invoice' | 'Quotation' = 'Invoice';

      if (inv) {
        recipient = inv.customerDetails.email || '';
        docNum = inv.invoiceNumber;
        docType = 'Invoice';
        subject = language === 'SW'
          ? `Nyaraka ya Ankara: ${inv.invoiceNumber} kutoka ${biz?.name || 'Smart ERP'}`
          : `Official Invoice Ref: ${inv.invoiceNumber} - ${biz?.name || 'Enterprise'}`;
        body = language === 'SW'
          ? `Ndugu ${inv.customerDetails.fullName},\n\nTafadhali pokea ankara yako rasmi namba ${inv.invoiceNumber} yenye jumla ya TZS ${inv.grandTotal.toLocaleString()}.\n\nAsante kwa kufanya biashara nasi!\n\nKutoka,\n${biz?.name || 'Meneja wa Duka'}`
          : `Dear ${inv.customerDetails.fullName},\n\nPlease find attached your official commercial invoice ${inv.invoiceNumber} with a total of TZS ${inv.grandTotal.toLocaleString()}.\n\nRegards,\n${biz?.name || 'Store Manager'}`;
      } else if (q) {
        recipient = '';
        docNum = q.quotationNumber;
        docType = 'Quotation';
        subject = language === 'SW'
          ? `Makadirio ya Bei: ${q.quotationNumber} kutoka ${biz?.name || 'Smart ERP'}`
          : `Official Quotation Estimate: ${q.quotationNumber} - ${biz?.name || 'Enterprise'}`;
        body = language === 'SW'
          ? `Ndugu Mteja ${q.clientName},\n\nTafadhali pokea makadirio rasmi ya bei namba ${q.quotationNumber}.\n\nAsante na karibu tena!\n\nKutoka,\n${biz?.name || 'Meneja wa Duka'}`
          : `Dear Client ${q.clientName},\n\nPlease find compiled your estimated price quotation reference ${q.quotationNumber}.\n\nThank you for doing business with us!\n\nRegards,\n${biz?.name || 'Store Manager'}`;
      }

      if (!recipient) {
        setBulkEmailStatus(prev => ({ ...prev, [id]: 'failed' }));
        continue;
      }

      try {
        let dispatchedOk = false;
        let usedSender = senderAddr;
        const pdfAttachment = generateSingleDocumentPdfBase64(inv || null, q || null, biz);
        const emailAttachments = pdfAttachment ? [pdfAttachment] : [];

        if (getGmailAccessToken()) {
          const gRes = await sendEmailViaGmailApi({
            toEmail: recipient,
            subject,
            body,
            fromName: biz?.name || 'Duka OS',
            replyToEmail: senderAddr,
            attachments: emailAttachments
          });
          dispatchedOk = gRes.ok;
          if (gRes.senderEmail) usedSender = gRes.senderEmail;
        } else {
          const response = await fetch('/api/send-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              senderEmail: senderAddr,
              senderName: biz?.name || 'Duka OS',
              recipientEmail: recipient,
              subject: subject,
              body: body,
              documentId: docNum,
              language: language,
              attachments: emailAttachments
            })
          });
          const resData = await response.json();
          dispatchedOk = Boolean(response.ok && resData.success);
        }

        if (dispatchedOk) {
          setBulkEmailStatus(prev => ({ ...prev, [id]: 'sent' }));

          const newLog = {
            id: `email-${Date.now()}-${id}`,
            sender: usedSender,
            recipient: recipient,
            subject: subject,
            date: new Date().toLocaleTimeString() + ' ' + new Date().toLocaleDateString(),
            status: 'Sent' as const,
            docType: docType,
            docRef: docNum
          };
          setEmailLogsList(prev => [newLog, ...prev]);

          db.logAudit('TRANSFER', 'DocumentCenter', `Sent bulk email dispatch for ${docType} ${docNum} to ${recipient}`, userEmail);
        } else {
          setBulkEmailStatus(prev => ({ ...prev, [id]: 'failed' }));
        }
      } catch (err) {
        console.error(err);
        setBulkEmailStatus(prev => ({ ...prev, [id]: 'failed' }));
      }

      // Add a slight delay between dispatches
      await new Promise(resolve => setTimeout(resolve, 650));
    }

    setIsBulkSending(false);
  };

  // Email modal launcher that gathers and formats exact content based on selected document
  const openEmailModal = (inv: Invoice | null, q: Quotation | null) => {
    const biz = db.getProfile();
    const activeInvoice = inv || selectedInvoice;
    const activeQuotation = q || selectedQuotation;
    
    if (activeInvoice) {
      if (!selectedInvoice || selectedInvoice.id !== activeInvoice.id) {
        setSelectedInvoice(activeInvoice);
      }
      setSelectedQuotation(null);
      setEmailRecipient(activeInvoice.customerDetails.email || '');
      
      const subjectText = language === 'SW'
        ? `Nyaraka ya Ankara: ${activeInvoice.invoiceNumber} kutoka ${biz?.name || 'Smart ERP'}`
        : `Official Invoice Ref: ${activeInvoice.invoiceNumber} - ${biz?.name || 'Enterprise'}`;
      
      const bodyText = language === 'SW'
        ? `Ndugu ${activeInvoice.customerDetails.fullName},\n\nTafadhali pokea ankara yako rasmi namba ${activeInvoice.invoiceNumber} yenye jumla ya TZS ${activeInvoice.grandTotal.toLocaleString()}.\n\nTarehe ya Ankara: ${activeInvoice.invoiceDate}\nTarehe ya Mwisho wa Malipo: ${activeInvoice.dueDate}\n\nUnaweza kupitia uhakiki rasmi hapa:\n${window.location.origin}/verify?type=invoice&ref=${activeInvoice.refNumber}\n\nAsante kwa kufanya biashara nasi!\n\nKutoka,\n${biz?.name || 'Meneja wa Duka'}\nEmail: ${biz?.email || ''}\nSimu: ${biz?.phone || ''}`
        : `Dear ${activeInvoice.customerDetails.fullName},\n\nPlease find attached your official commercial invoice ${activeInvoice.invoiceNumber} with a consolidated total of TZS ${activeInvoice.grandTotal.toLocaleString()}.\n\nInvoice Date: ${activeInvoice.invoiceDate}\nDue Date: ${activeInvoice.dueDate}\n\nYou can review live verification register here:\n${window.location.origin}/verify?type=invoice&ref=${activeInvoice.refNumber}\n\nThank you for choosing us!\n\nRegards,\n${biz?.name || 'Store Manager'}\nEmail: ${biz?.email || ''}\nTel: ${biz?.phone || ''}`;
      
      setEmailSubject(subjectText);
      setEmailBody(bodyText);
    } else if (activeQuotation) {
      if (!selectedQuotation || selectedQuotation.id !== activeQuotation.id) {
        setSelectedQuotation(activeQuotation);
      }
      setSelectedInvoice(null);
      setEmailRecipient('');
      
      const subjectText = language === 'SW'
        ? `Makadirio ya Bei: ${activeQuotation.quotationNumber} kutoka ${biz?.name || 'Smart ERP'}`
        : `Official Quotation Estimate: ${activeQuotation.quotationNumber} - ${biz?.name || 'Enterprise'}`;
      
      const bodyText = language === 'SW'
        ? `Ndugu Mteja ${activeQuotation.clientName},\n\nTafadhali pokea makadirio rasmi ya bei namba ${activeQuotation.quotationNumber} kutoka katika stoki ya ${biz?.name || 'Duka wetu'}.\n\nKiasi Chetu: TZS ${activeQuotation.grandTotal.toLocaleString()}\nPricing Type: ${activeQuotation.pricingType.toUpperCase()}\n\nAngalia maelezo hapa chini au thibitisha saini hapa:\n${window.location.origin}/verify?type=quotation&client=${encodeURIComponent(activeQuotation.clientName)}&total=${activeQuotation.grandTotal}\n\nAsante na karibu tena!\n\nKutoka,\n${biz?.name || 'Meneja wa Duka'}\nEmail: ${biz?.email || ''}\nSimu: ${biz?.phone || ''}`
        : `Dear Client ${activeQuotation.clientName},\n\nPlease find compiled your estimated price quotation reference ${activeQuotation.quotationNumber} dynamically retrieved from our store pricing matrix.\n\nEstimated Total Budget: TZS ${activeQuotation.grandTotal.toLocaleString()}\nPricing Tier: ${activeQuotation.pricingType.toUpperCase()}\n\nYou can review live verification register here:\n${window.location.origin}/verify?type=quotation&client=${encodeURIComponent(activeQuotation.clientName)}&total=${activeQuotation.grandTotal}\n\nThank you for doing business with us!\n\nRegards,\n${biz?.name || 'Store Manager'}\nEmail: ${biz?.email || ''}\nTel: ${biz?.phone || ''}`;
      
      setEmailSubject(subjectText);
      setEmailBody(bodyText);
    }
    
    setEmailSentSuccess(false);
    setEmailError(null);
    setConfirmingEmailSend(false);
    setIsEmailModalOpen(true);

    fetch('/api/email-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.configured === 'boolean') {
          setSmtpConfigured(data.configured);
        }
      })
      .catch(() => setSmtpConfigured(false));
  };

  const handleConnectGmail = async () => {
    setIsConnectingGmail(true);
    setEmailError(null);
    try {
      const res = await connectGmailWithGoogle();
      setHasGmailAuth(Boolean(res.accessToken));
      setGmailAccountEmail(res.user.email || '');
    } catch (err: any) {
      setEmailError(err?.message || 'Google sign-in was cancelled or failed.');
    } finally {
      setIsConnectingGmail(false);
    }
  };

  // Step 1 of email modal submit: handles mailto directly or opens mandatory confirmation for Gmail/Server
  const handleSendEmailGo = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);
    if (!emailRecipient.trim()) {
      setEmailError(language === 'SW' ? 'Tafadhali jaza barua pepe ya mteja!' : 'Please enter recipient email!');
      return;
    }

    if (emailDispatchMethod === 'gmail' && !getGmailAccessToken()) {
      setEmailError(
        language === 'SW'
          ? 'Bofya "Sign in with Google" hapa chini ili kuunganisha Gmail yako kwanza.'
          : 'Please click "Sign in with Google" above to authorize Gmail first.'
      );
      return;
    }

    if (emailDispatchMethod === 'mailto') {
      const biz = db.getProfile();
      const docNum = selectedInvoice ? selectedInvoice.invoiceNumber : selectedQuotation ? selectedQuotation.quotationNumber : 'N/A';
      const docType = selectedInvoice ? 'Invoice' : 'Quotation';
      const mailtoUrl = `mailto:${encodeURIComponent(emailRecipient)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;

      const link = document.createElement('a');
      link.href = mailtoUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      const newLog = {
        id: `email-${Date.now()}`,
        sender: biz?.email || 'Device Mail App',
        recipient: emailRecipient,
        subject: emailSubject,
        date: new Date().toLocaleTimeString() + ' ' + new Date().toLocaleDateString(),
        status: 'Sent' as const,
        docType: docType as any,
        docRef: docNum
      };
      setEmailLogsList(prev => [newLog, ...prev]);
      setEmailSentSuccess(true);
      db.logAudit('TRANSFER', 'DocumentCenter', `Drafted email for ${docType} ${docNum} to ${emailRecipient} using local mail system`, userEmail);
      return;
    }

    // Require explicit user confirmation before executing Gmail/SMTP send
    setConfirmingEmailSend(true);
  };

  // Step 2: Executed only after explicit user confirmation
  const executeConfirmedEmailDispatch = async () => {
    setEmailError(null);
    const biz = db.getProfile();
    const senderAddr = emailSenderChoice === 'profile' ? (biz?.email || 'sales@dukaos.co.tz') : userEmail;
    const docNum = selectedInvoice ? selectedInvoice.invoiceNumber : selectedQuotation ? selectedQuotation.quotationNumber : 'N/A';
    const docType = selectedInvoice ? 'Invoice' : 'Quotation';

    const pdfAttachment = generateSingleDocumentPdfBase64(selectedInvoice, selectedQuotation, biz);
    const emailAttachments = pdfAttachment ? [pdfAttachment] : [];

    setIsSendingEmail(true);
    try {
      if (emailDispatchMethod === 'gmail') {
        const gmailRes = await sendEmailViaGmailApi({
          toEmail: emailRecipient.trim(),
          subject: emailSubject,
          body: emailBody,
          fromName: biz?.name || 'Duka OS',
          replyToEmail: biz?.email || userEmail,
          attachments: emailAttachments
        });

        if (!gmailRes.ok) {
          setEmailError(gmailRes.error || 'Failed to dispatch via Gmail.');
          if (gmailRes.needsAuth) {
            setHasGmailAuth(false);
            setConfirmingEmailSend(false);
          }
          return;
        }

        setConfirmingEmailSend(false);
        setEmailSentSuccess(true);
        const newLog = {
          id: `email-${Date.now()}`,
          sender: gmailRes.senderEmail || gmailAccountEmail || 'Gmail',
          recipient: emailRecipient,
          subject: emailSubject,
          date: new Date().toLocaleTimeString() + ' ' + new Date().toLocaleDateString(),
          status: 'Sent' as const,
          docType: docType as any,
          docRef: docNum
        };
        setEmailLogsList(prev => [newLog, ...prev]);
        db.logAudit('TRANSFER', 'DocumentCenter', `Sent ${docType} ${docNum} with PDF attachment via Gmail API to ${emailRecipient}`, userEmail);
        return;
      }

      const response = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderEmail: senderAddr,
          senderName: biz?.name || 'Duka OS',
          recipientEmail: emailRecipient,
          subject: emailSubject,
          body: emailBody,
          documentId: docNum,
          language: language,
          attachments: emailAttachments
        })
      });

      const resData = await response.json();
      if (response.ok && resData.success) {
        setConfirmingEmailSend(false);
        setEmailSentSuccess(true);
        const newLog = {
          id: `email-${Date.now()}`,
          sender: senderAddr,
          recipient: emailRecipient,
          subject: emailSubject,
          date: new Date().toLocaleTimeString() + ' ' + new Date().toLocaleDateString(),
          status: 'Sent' as const,
          docType: docType as any,
          docRef: docNum
        };
        setEmailLogsList(prev => [newLog, ...prev]);
        db.logAudit('TRANSFER', 'DocumentCenter', `Sent email notification for ${docType} ${docNum} to ${emailRecipient} (via ${senderAddr})`, userEmail);
      } else {
        setEmailError(resData.error || 'Failed to send email.');
        if (response.status === 401 || response.status === 503) {
          setEmailDispatchMethod('gmail');
        }
        setConfirmingEmailSend(false);
      }
    } catch (err) {
      console.error(err);
      setEmailError(language === 'SW' ? 'Kushindwa kuwasiliana na seva ya barua pepe!' : 'Failed to connect to email service.');
      setConfirmingEmailSend(false);
    } finally {
      setIsSendingEmail(false);
    }
  };

  const profile = db.getProfile();

  return (
    <div className="space-y-6 text-xs animate-fade-in text-slate-800 dark:text-slate-200">
      
      {/* Banner bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl gap-3 shadow-sm">
        <div className="flex gap-3 items-center">
          <div className="h-12 w-12 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white rounded-2xl flex items-center justify-center">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <strong className="text-sm font-serif uppercase tracking-tight block">
              {language === 'SW' ? 'Kituo cha Nyaraka na Maktaba ya PDF / Excel' : 'Professional Document & Reports Hub'}
            </strong>
            <span className="text-[10.5px] text-slate-400 mt-1 block font-extrabold">
              {language === 'SW' ? 'Tengeneza, hariri, thibitisha, pakua na tuma Ankara na Risiti zote moja kwa moja WhatsApp' : 'Verify, download, custom-style, print and share sales PDFs & Excel files to customer logs.'}
            </span>
          </div>
        </div>

        <button 
          onClick={handleExportToExcel}
          className="flex items-center gap-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 text-white font-extrabold uppercase rounded-xl tracking-wider shadow-md transition-all cursor-pointer active:scale-95 duration-100 shrink-0"
        >
          <FileSpreadsheet className="h-4 w-4" />
          <span>{language === 'SW' ? 'Hamisha kama Excel' : 'Export Reports to Excel (CSV)'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Control Panel / Filter & Search - Col 4 */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-sm">
          <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <Filter className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            <span className="font-extrabold text-[10px] uppercase tracking-widest text-slate-400">
              {language === 'SW' ? 'Chuja Orodha ya PDF' : 'Ledger Categories Filters'}
            </span>
          </div>

          {/* Quick Category Buttons */}
          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => setActiveSubTab('invoices')}
              className={`w-full px-3 py-2.5 rounded-xl text-left font-bold transition-all flex justify-between items-center ${
                activeSubTab === 'invoices' 
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm' 
                  : 'bg-slate-50 dark:bg-slate-900/40 hover:bg-slate-100 text-slate-700 dark:text-slate-300 border dark:border-slate-800/80'
              }`}
            >
              <span className="flex items-center gap-2">
                <FileText className="h-4 w-4 shrink-0" />
                <span>{language === 'SW' ? 'Ankara Kuu za Biashara' : 'Commercial Invoices'}</span>
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded font-mono ${activeSubTab === 'invoices' ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-950' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}>
                {cleanSearch ? matchingCommercialInvoicesCount : invoices.filter(i => !i.salesperson.includes('Shift') && i.customerId !== 'walk-in').length}
              </span>
            </button>

            <button
              onClick={() => setActiveSubTab('receipts')}
              className={`w-full px-3 py-2.5 rounded-xl text-left font-bold transition-all flex justify-between items-center ${
                activeSubTab === 'receipts' 
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm' 
                  : 'bg-slate-50 dark:bg-slate-900/40 hover:bg-slate-100 text-slate-700 dark:text-slate-300 border dark:border-slate-800/80'
              }`}
            >
              <span className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 shrink-0" />
                <span>{language === 'SW' ? 'Risiti POS / Mauzo Ya Haraka' : 'Retail POS Receipts'}</span>
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded font-mono ${activeSubTab === 'receipts' ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-950' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}>
                {cleanSearch ? matchingReceiptsCount : invoices.filter(i => i.salesperson.includes('Shift') || i.customerId === 'walk-in').length}
              </span>
            </button>

            <button
              onClick={() => setActiveSubTab('quotations')}
              className={`w-full px-3 py-2.5 rounded-xl text-left font-bold transition-all flex justify-between items-center ${
                activeSubTab === 'quotations' 
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm' 
                  : 'bg-slate-50 dark:bg-slate-900/40 hover:bg-slate-100 text-slate-700 dark:text-slate-300 border dark:border-slate-800/80'
              }`}
            >
              <span className="flex items-center gap-2">
                <QrCode className="h-4 w-4 shrink-0" />
                <span>{language === 'SW' ? 'Makadirio ya Bei (Quotations)' : 'Proforma Quotations'}</span>
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded font-mono ${activeSubTab === 'quotations' ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-950' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}>
                {cleanSearch ? filteredQuotations.length : quotations.length}
              </span>
            </button>

            <button
              onClick={() => setActiveSubTab('sheets')}
              className={`w-full px-3 py-2.5 rounded-xl text-left font-bold transition-all flex justify-between items-center ${
                activeSubTab === 'sheets' 
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm' 
                  : 'bg-slate-50 dark:bg-slate-900/40 hover:bg-slate-100 text-slate-700 dark:text-slate-300 border dark:border-slate-800/80'
              }`}
            >
              <span className="flex items-center gap-2">
                <Calendar className="h-4 w-4 shrink-0" />
                <span>{language === 'SW' ? 'Ledger QR / Ripoti za Usalama' : 'Diagnostic QR Verifications'}</span>
              </span>
              <span className={`text-[10px] px-2 py-0.5 rounded font-mono ${activeSubTab === 'sheets' ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-950' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'}`}>
                {cleanSearch ? filteredQrLogs.length : qrLogs.length}
              </span>
            </button>
          </div>

          <div className="h-px bg-slate-100 dark:bg-slate-800 my-2" />

          {/* Detailed Filters Form */}
          <div className="space-y-3">
            <div>
              <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Search Keywords</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="Invoice, client, ref, amount..."
                  className="w-full bg-slate-50 dark:bg-slate-950 border pl-8 p-2 rounded-lg font-medium text-[11px]"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Start Date</label>
                <input 
                  type="date"
                  className="w-full bg-slate-50 dark:bg-slate-950 border p-1 rounded font-medium text-[10px]"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div>
                <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">End Date</label>
                <input 
                  type="date"
                  className="w-full bg-slate-50 dark:bg-slate-950 border p-1 rounded font-medium text-[10px]"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>

            {(startDate || endDate || searchQuery) && (
              <button 
                onClick={() => { setSearchQuery(''); setStartDate(''); setEndDate(''); }}
                className="w-full py-1.5 border border-dashed border-slate-400 rounded text-center font-bold text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-900 text-[10px]"
              >
                Clear Search Parameters
              </button>
            )}
          </div>
        </div>

        {/* Right Tabbed Results Table - Col 8 */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-205 dark:border-slate-800 shadow-sm min-h-[585px] flex flex-col justify-between">
          <div className="space-y-3">
            
            {/* Category Results Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-2 mb-3 gap-2 dark:border-slate-800">
              <div className="flex items-center gap-3">
                {activeSubTab !== 'sheets' && (activeSubTab === 'invoices' || activeSubTab === 'receipts' ? filteredInvoices.length > 0 : filteredQuotations.length > 0) && (
                  <input
                    type="checkbox"
                    checked={
                      activeSubTab === 'invoices' || activeSubTab === 'receipts'
                        ? filteredInvoices.length > 0 && selectedDocIds.length === filteredInvoices.length
                        : filteredQuotations.length > 0 && selectedDocIds.length === filteredQuotations.length
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        const allIds = activeSubTab === 'invoices' || activeSubTab === 'receipts'
                          ? filteredInvoices.map(inv => inv.id)
                          : filteredQuotations.map(q => q.id);
                        setSelectedDocIds(allIds);
                      } else {
                        setSelectedDocIds([]);
                      }
                    }}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900 accent-slate-900 focus:ring-slate-900 cursor-pointer"
                    title={language === 'SW' ? 'Chagua Zote' : 'Select All'}
                  />
                )}
                <span className="font-extrabold text-[10.5px] uppercase tracking-widest text-slate-800 dark:text-slate-200">
                  {activeSubTab === 'invoices' && (language === 'SW' ? 'Maktaba ya Ankara za Kweli' : 'Commercial Billing Archive')}
                  {activeSubTab === 'receipts' && (language === 'SW' ? 'Jedwali la Risiti za Mauzo (POS)' : 'Retail POS Transaction Logs')}
                  {activeSubTab === 'quotations' && (language === 'SW' ? 'Makadirio Isiyo na Hati ya Ankara' : 'Price Quotation Forecast Registry')}
                  {activeSubTab === 'sheets' && (language === 'SW' ? 'Logi za QR na Diagnostics za Mfumo' : 'Secure QR Verification Logs')}
                </span>
              </div>
              <span className="font-mono text-[9px] text-slate-400">Total: {
                activeSubTab === 'invoices' || activeSubTab === 'receipts' ? filteredInvoices.length : activeSubTab === 'quotations' ? filteredQuotations.length : filteredQrLogs.length
              } records</span>
            </div>

            {/* Interactive Quick Actions Toolbar */}
            {selectedDocIds.length > 0 && (
              <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 rounded-xl space-y-4 mb-3 shadow-xs">
                
                {/* Header info */}
                <div className="flex justify-between items-center border-b pb-2 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="p-1 px-1.5 text-[9px] font-mono font-black uppercase text-white bg-slate-900 dark:bg-white dark:text-slate-950 rounded">
                      {language === 'SW' ? 'PANELI HARAKA' : 'QUICK PANEL'}
                    </span>
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100">
                      {language === 'SW' 
                        ? `Uteuzi wa Nyaraka: ${selectedDocIds.length} zimechaguliwa` 
                        : `Selected Action Panel: ${selectedDocIds.length} active`}
                    </span>
                  </div>
                  <button 
                    onClick={() => setSelectedDocIds([])}
                    className="flex items-center gap-1 px-2 py-1 text-slate-500 hover:text-slate-900 dark:hover:text-white font-bold text-[9px] uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                    <span>{language === 'SW' ? 'Futa Uteuzi' : 'Clear All'}</span>
                  </button>
                </div>

                {/* Segment Controls */}
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg border dark:border-slate-800">
                  <button
                    onClick={() => setQuickActionTab('download')}
                    className={`py-2 px-1 text-center font-extrabold text-[9.5px] uppercase tracking-wider rounded-md transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      quickActionTab === 'download' 
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' 
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Download className="h-3 w-3" />
                    <span>{language === 'SW' ? 'Pakua Moja' : 'Individual Download'}</span>
                  </button>
                  <button
                    onClick={() => setQuickActionTab('print')}
                    className={`py-2 px-1 text-center font-extrabold text-[9.5px] uppercase tracking-wider rounded-md transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      quickActionTab === 'print' 
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' 
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Printer className="h-3 w-3" />
                    <span>{language === 'SW' ? 'Kundi Print' : 'Batch Print'}</span>
                  </button>
                  <button
                    onClick={() => setQuickActionTab('email')}
                    className={`py-2 px-1 text-center font-extrabold text-[9.5px] uppercase tracking-wider rounded-md transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      quickActionTab === 'email' 
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' 
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Mail className="h-3 w-3" />
                    <span>{language === 'SW' ? 'Kundi Mail' : 'Bulk Mail'}</span>
                  </button>
                </div>

                {/* Mode Sub-contents */}
                {quickActionTab === 'download' && (
                  <div className="space-y-3 animate-fade-in text-[10.5px]">
                    <p className="text-slate-500 dark:text-slate-400 leading-normal">
                      {language === 'SW' 
                        ? 'Pakua kundi zima la nyaraka zilizochaguliwa kama faili binafsi za HTML/PDF katika sekunde moja. Kila faili litatengenezwa kipekee.'
                        : 'Download each selected document as an individual high-fidelity document file. Prevents popups by pacing the downloads sequentially.'}
                    </p>
                    
                    {/* Downloading Progress Indicator */}
                    {isBulkDownloading && (
                      <div className="p-3 bg-slate-100 dark:bg-slate-900 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 space-y-2">
                        <div className="flex justify-between font-mono text-[9px] text-slate-400">
                          <span>Progress Status:</span>
                          <span className="font-bold text-slate-900 dark:text-white">Downloading...</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {selectedDocIds.map(id => {
                            const inv = invoices.find(i => i.id === id);
                            const q = quotations.find(item => item.id === id);
                            const label = inv ? inv.invoiceNumber : q ? q.quotationNumber : 'Doc';
                            const status = bulkDownloadStatus[id] || 'pending';
                            return (
                              <div key={id} className="flex items-center gap-1.5 p-1 px-2 rounded-md bg-slate-100 dark:bg-slate-900 border dark:border-slate-800 text-[9.5px]">
                                <span className={`h-1.5 w-1.5 rounded-full ${status === 'success' ? 'bg-slate-900 dark:bg-white animate-pulse' : 'bg-slate-400'}`} />
                                <span className="font-mono font-bold truncate grow">{label}</span>
                                <span className="text-[8px] text-slate-400 uppercase font-bold">{status}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex gap-2 justify-end">
                      <button
                        onClick={handleBatchDownload}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-extrabold text-[10px] uppercase tracking-wider rounded-lg border dark:border-slate-700 cursor-pointer transition-all active:scale-95 duration-70"
                      >
                        <Download className="h-3 w-3" />
                        <span>{language === 'SW' ? 'Pakua Kundi Pamoja' : 'Consolidated Download'}</span>
                      </button>
                      <button
                        onClick={handleIndividualDownloadAll}
                        disabled={isBulkDownloading}
                        className="flex items-center gap-1.5 px-4 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-extrabold text-[10px] uppercase tracking-wider rounded-lg shadow-sm cursor-pointer transition-all active:scale-95 duration-70"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>{isBulkDownloading ? (language === 'SW' ? 'Inapakua...' : 'Downloading...') : (language === 'SW' ? 'Pakua Kila Moja' : 'Individual Download All')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {quickActionTab === 'print' && (
                  <div className="space-y-3 animate-fade-in text-[10.5px]">
                    <p className="text-slate-500 dark:text-slate-400 leading-normal">
                      {language === 'SW'
                        ? 'Chapisha nyaraka zote zilizochaguliwa kwa mpangilio mmoja ulioboreshwa. Chagua template mapema ili kurekebisha mitindo.'
                        : 'Consolidate and compile all chosen records into a single seamless document stream layout optimized for printing or PDF storage.'}
                    </p>
                    
                    {/* Template preferences inline selection shortcut */}
                    <div className="flex flex-wrap items-center gap-2 p-2 bg-slate-100 dark:bg-slate-950 border dark:border-slate-800 rounded-xl">
                      <span className="font-black text-[9.5px] uppercase tracking-wider text-slate-400 pl-1">
                        {language === 'SW' ? 'Mtindo wa Kiolezo:' : 'Selected Layout Template:'}
                      </span>
                      {['Modern', 'Classic', 'Thermal', 'Luxury'].map((t) => (
                        <button
                          key={t}
                          onClick={() => setSelectedTemplate(t as any)}
                          className={`px-3 py-1 font-bold text-[9px] uppercase rounded-lg border transition-all cursor-pointer ${
                            selectedTemplate === t 
                              ? 'bg-slate-900 border-slate-900 text-white dark:bg-white dark:border-white dark:text-slate-950 font-extrabold' 
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        onClick={handleBatchPrint}
                        className="flex items-center gap-1.5 px-4 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-[10px] uppercase tracking-wider rounded-lg shadow-sm cursor-pointer transition-all active:scale-95 duration-70"
                      >
                        <Printer className="h-3 w-3" />
                        <span>{language === 'SW' ? 'Anza Kuchapa Kundi' : 'Launch Batch Print Dialog'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {quickActionTab === 'email' && (
                  <div className="space-y-4 animate-fade-in text-[10.5px]">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Left: configuration */}
                      <div className="space-y-1">
                        <label className="block text-[9.5px] uppercase tracking-wider font-extrabold text-slate-500 dark:text-slate-400">
                          {language === 'SW' ? 'Tuma Kupitia Akaunti Ya:' : 'Transmit Mail Sender Protocol:'}
                        </label>
                        <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-slate-950 p-1 border dark:border-slate-800 rounded-lg">
                          <button
                            type="button"
                            onClick={() => setEmailSenderChoice('profile')}
                            className={`py-1 px-1 text-center text-[9px] font-bold rounded-md transition-all cursor-pointer ${
                              emailSenderChoice === 'profile'
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-extrabold shadow-sm'
                                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {language === 'SW' ? 'Barua Pepe ya Duka' : 'Store Default Mail'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEmailSenderChoice('machine')}
                            className={`py-1 px-1 text-center text-[9px] font-bold rounded-md transition-all cursor-pointer ${
                              emailSenderChoice === 'machine'
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-extrabold shadow-sm'
                                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {language === 'SW' ? 'Akaunti Yako' : 'My Operator Account'}
                          </button>
                        </div>
                      </div>

                      {/* Right: brief context info */}
                      <div className="p-2.5 bg-slate-100 dark:bg-slate-950 border dark:border-slate-800 rounded-xl space-y-1">
                        <strong className="block text-[8.5px] uppercase tracking-widest text-slate-400">DISPATCH PROTOCOL:</strong>
                        <p className="text-slate-500 dark:text-slate-400 leading-snug text-[9.5px]">
                          {language === 'SW'
                            ? 'Mhasibu anapeleka kila barua kwa barua pepe ya mteja. Seva imewashwa kiotomatiki.'
                            : 'This will dispatch separate personalized email notices with digital verification registers directly from Cloud Node to each corresponding customer.'}
                        </p>
                      </div>
                    </div>

                    {/* Recipient dispatch listing status */}
                    <div className="p-2.5 bg-slate-100 dark:bg-slate-950 rounded-xl border dark:border-slate-800 space-y-2">
                      <strong className="block text-[8.5px] uppercase tracking-widest text-slate-900 dark:text-white">
                        {language === 'SW' ? 'Orodha ya Barua Pepe za Makundi' : 'Consolidated Bulk Recipients Dispatch Progress:'}
                      </strong>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-[120px] overflow-y-auto pr-1">
                        {selectedDocIds.map(id => {
                          const inv = invoices.find(i => i.id === id);
                          const q = quotations.find(item => item.id === id);
                          const label = inv ? inv.invoiceNumber : q ? q.quotationNumber : 'Doc';
                          const client = inv ? inv.customerDetails.fullName : q ? q.clientName : 'Client';
                          const emailRaw = inv ? inv.customerDetails.email : 'client@example.com';
                          const status = bulkEmailStatus[id] || 'pending';
                          
                          return (
                            <div key={id} className="flex flex-col justify-between p-2 rounded-lg bg-white dark:bg-slate-900 border dark:border-slate-800 transition-all text-[9.5px]">
                              <div className="flex justify-between items-start gap-1">
                                <span className="font-mono font-bold text-[9.5px] truncate">{label}</span>
                                <span className={`text-[8px] font-black uppercase tracking-wider px-1 py-0.5 rounded border ${
                                  status === 'sent' ? 'bg-slate-900 text-white border-slate-900' :
                                  status === 'sending' ? 'bg-slate-200 text-slate-900 border-slate-300 animate-pulse' :
                                  status === 'failed' ? 'bg-white text-slate-900 border-slate-900' :
                                  'bg-slate-50 dark:bg-slate-800 text-slate-500 border-slate-200'
                                }`}>
                                  {status}
                                </span>
                              </div>
                              <div className="text-[9px] text-slate-400 truncate mt-1">
                                {client} ({emailRaw})
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {!hasGmailAuth && (
                        <GoogleSignInButton
                          onClick={handleConnectGmail}
                          loading={isConnectingGmail}
                          label="Sign in with Google"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmBulkEmailOpen(true)}
                        disabled={isBulkSending}
                        className="flex items-center gap-1.5 px-4 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-extrabold text-[10px] uppercase tracking-wider rounded-lg shadow-sm cursor-pointer transition-all active:scale-95 duration-70"
                      >
                        <Send className="h-3 w-3" />
                        <span>{isBulkSending ? (language === 'SW' ? 'Inatuma Barua Pepe...' : 'Transmitting Bulk...') : (language === 'SW' ? 'Anza Barua Pepe ya Makundi' : 'Transmit Bulk Email Nodes')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {confirmBulkEmailOpen && (
                  <div className="fixed inset-0 bg-slate-950/75 z-[110] flex items-center justify-center p-4 backdrop-blur-xs">
                    <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
                      <h3 className="text-sm font-bold text-slate-900">
                        {language === 'SW'
                          ? `Thibitisha Kutuma Nyaraka ${selectedDocIds.length}`
                          : `Send ${selectedDocIds.length} document email(s)?`}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {hasGmailAuth
                          ? `Emails will be sent from your connected Gmail account (${gmailAccountEmail || 'Google'}) to each invoice customer.`
                          : 'Emails will be sent via configured Server SMTP (or connect Gmail with Sign in with Google first).'}
                      </p>
                      {!hasGmailAuth && (
                        <GoogleSignInButton
                          onClick={handleConnectGmail}
                          loading={isConnectingGmail}
                          label="Sign in with Google"
                        />
                      )}
                      <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => setConfirmBulkEmailOpen(false)}
                          className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmBulkEmailOpen(false);
                            void handleBulkEmailDispatch();
                          }}
                          className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                        >
                          Confirm &amp; Send All ({selectedDocIds.length})
                        </button>
                      </div>
                    </div>
                  </div>
                )}

              </div>
            )}

            {/* List Table wrapper */}
            {activeSubTab === 'invoices' || activeSubTab === 'receipts' ? (
              filteredInvoices.length === 0 ? (
                <div className="text-center py-16 text-slate-400 space-y-3">
                  <p>
                    {cleanSearch
                      ? language === 'SW'
                        ? `Hakuna nyaraka zilizolingana na "${searchQuery}" kwenye kipengele hiki.`
                        : `No matching documents found for "${searchQuery}" in this category.`
                      : language === 'SW'
                      ? 'Hakuna nyaraka katika tawi hili kwa sasa.'
                      : 'No matching commercial invoices found for this branch.'}
                  </p>
                  {cleanSearch && activeSubTab === 'invoices' && matchingReceiptsCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('receipts')}
                      className="px-4 py-2 rounded-lg bg-slate-100 text-slate-900 border border-slate-300 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                    >
                      {language === 'SW'
                        ? `Tazama Risiti ${matchingReceiptsCount} za POS zinazolingana →`
                        : `View ${matchingReceiptsCount} matching POS Receipt(s) →`}
                    </button>
                  )}
                  {cleanSearch && activeSubTab === 'receipts' && matchingCommercialInvoicesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('invoices')}
                      className="px-4 py-2 rounded-lg bg-slate-100 text-slate-900 border border-slate-300 text-xs font-bold hover:bg-slate-200 cursor-pointer"
                    >
                      {language === 'SW'
                        ? `Tazama Ankara ${matchingCommercialInvoicesCount} zinazolingana →`
                        : `View ${matchingCommercialInvoicesCount} matching Invoice(s) →`}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredInvoices.map((inv) => (
                    <div 
                      key={inv.id} 
                      className="p-3 bg-slate-50 dark:bg-slate-900/50 border dark:border-slate-800/80 hover:bg-slate-100/70 dark:hover:bg-slate-900 rounded-xl flex items-center justify-between text-xs transition-all relative group"
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={selectedDocIds.includes(inv.id)}
                          onChange={() => {
                            setSelectedDocIds(prev =>
                              prev.includes(inv.id) ? prev.filter(id => id !== inv.id) : [...prev, inv.id]
                            );
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-slate-900 accent-slate-900 focus:ring-slate-900 cursor-pointer shrink-0"
                        />
                        <div className="h-8 w-8 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center shrink-0">
                          <FileText className="h-4.5 w-4.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <strong className="font-bold text-slate-900 dark:text-slate-100">{inv.invoiceNumber}</strong>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              ({inv.invoiceDate}
                              {getInvoiceTimeLabel(inv) ? ` · ${getInvoiceTimeLabel(inv)}` : ''})
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-500 block font-medium">
                            To: <strong className="text-slate-700 dark:text-slate-300">{inv.customerDetails.fullName}</strong> | Signed: <strong className="text-slate-900 dark:text-white">{inv.salesperson}</strong>
                          </span>
                          {getInvoiceItemsSummary(inv) && (
                            <span
                              className="text-[11px] text-slate-700 dark:text-slate-300 block font-medium mt-0.5 truncate max-w-xl"
                              title={inv.items.map(it => `${it.productName} x${it.quantity}`).join(', ')}
                            >
                              {language === 'SW' ? 'Bidhaa:' : 'Items:'}{' '}
                              <span className="font-semibold text-slate-800 dark:text-slate-200">
                                {getInvoiceItemsSummary(inv)}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <strong className="font-mono text-slate-900 dark:text-white block">TZS {inv.grandTotal.toLocaleString()}</strong>
                          <span className={`text-[8.5px] font-sans px-1.5 py-0.5 rounded uppercase font-black tracking-wide border ${
                            inv.status === 'Paid' ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950' : 'bg-slate-100 text-slate-800 border-slate-300 border-dashed dark:bg-slate-900 dark:text-slate-300'
                          }`}>
                            {inv.status}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 opacity-90 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => { setSelectedInvoice(inv); setSelectedQuotation(null); }}
                            className="p-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                            title="Preview PDF style template"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleExportIndividual(inv.id, 'PDF')}
                            className="p-1.5 bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 shrink-0 cursor-pointer"
                            title={language === 'SW' ? 'Pakua PDF' : 'Export as PDF'}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleExportIndividual(inv.id, 'EXCEL')}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 shrink-0 cursor-pointer"
                            title={language === 'SW' ? 'Hamisha Excel (CSV)' : 'Export as Excel'}
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => { setSelectedInvoice(inv); setSelectedQuotation(null); setIsShareModalOpen(true); }}
                            className="p-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg shrink-0 cursor-pointer"
                            title="Send via WhatsApp"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => openEmailModal(inv, null)}
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg shrink-0 cursor-pointer"
                            title={language === 'SW' ? 'Tuma kwa Email' : 'Send via Email'}
                          >
                            <Mail className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : activeSubTab === 'quotations' ? (
              filteredQuotations.length === 0 ? (
                <div className="text-center py-20 text-slate-400 font-mono">
                  No catalog quotations stored persistently yet. Open Price Catalog, select products, and open PDF view to log a quotation.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredQuotations.map((q) => (
                    <div 
                      key={q.id} 
                      className="p-3 bg-slate-50 dark:bg-slate-900/50 border dark:border-slate-800/80 hover:bg-slate-100/70 dark:hover:bg-slate-900 rounded-xl flex items-center justify-between text-xs transition-all relative group"
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={selectedDocIds.includes(q.id)}
                          onChange={() => {
                            setSelectedDocIds(prev =>
                              prev.includes(q.id) ? prev.filter(id => id !== q.id) : [...prev, q.id]
                            );
                          }}
                          className="h-4 w-4 rounded border-slate-300 text-slate-900 accent-slate-900 focus:ring-slate-900 cursor-pointer shrink-0"
                        />
                        <div className="h-8 w-8 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 flex items-center justify-center shrink-0">
                          <QrCode className="h-4.5 w-4.5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <strong className="font-bold text-slate-900 dark:text-slate-100">{q.quotationNumber}</strong>
                            <span className="text-[10px] text-slate-400 font-mono">({q.date})</span>
                          </div>
                          <span className="text-[10px] text-slate-500 block font-medium">To: <strong className="text-slate-700 dark:text-slate-300">{q.clientName}</strong> | Mode: <span className="uppercase text-slate-900 dark:text-white font-bold font-mono">{q.pricingType}</span></span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <strong className="font-mono text-slate-900 dark:text-white block">TZS {q.grandTotal.toLocaleString()}</strong>
                          <span className="text-[8px] uppercase tracking-wider block font-black text-slate-400">Estimate List</span>
                        </div>

                         <div className="flex items-center gap-1 opacity-90 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => { setSelectedQuotation(q); setSelectedInvoice(null); }}
                            className="p-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                            title="Print Quotation PDF"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleExportIndividual(q.id, 'PDF')}
                            className="p-1.5 bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 shrink-0 cursor-pointer"
                            title={language === 'SW' ? 'Pakua PDF' : 'Export as PDF'}
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleExportIndividual(q.id, 'EXCEL')}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 shrink-0 cursor-pointer"
                            title={language === 'SW' ? 'Hamisha Excel (CSV)' : 'Export as Excel'}
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => { setSelectedQuotation(q); setSelectedInvoice(null); setIsShareModalOpen(true); }}
                            className="p-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg shrink-0 cursor-pointer"
                            title="Send via WhatsApp"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => openEmailModal(null, q)}
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg shrink-0 cursor-pointer"
                            title={language === 'SW' ? 'Tuma kwa Email' : 'Send via Email'}
                          >
                            <Mail className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )
            ) : (
              // Secure QR Log lists
              filteredQrLogs.length === 0 ? (
                <div className="text-center py-20 text-slate-400">
                  {cleanSearch
                    ? (language === 'SW' ? `Hakuna QR log iliyolingana na "${searchQuery}".` : `No QR logs matching "${searchQuery}".`)
                    : (language === 'SW' ? 'Bado hakuna kumbukumbu za QR.' : 'No QR logs tracked in storage yet. Scan or compile transaction sheets.')}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredQrLogs.slice(0, 30).map((log) => (
                    <div 
                      key={log.id} 
                      className="p-3 bg-slate-50 dark:bg-slate-900/50 border dark:border-slate-800 rounded-xl flex items-center justify-between text-xs"
                    >
                      <div className="flex-1 min-w-0 pr-4">
                        <div className="flex items-center gap-2">
                          <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-black uppercase font-sans select-none border ${
                            log.type === 'invoice' ? 'bg-slate-900 border-slate-900 text-white' :
                            log.type === 'quotation' ? 'bg-slate-200 border-slate-300 text-slate-900' : 'bg-white border-slate-300 text-slate-800'
                          }`}>
                            {log.type}
                          </span>
                          <strong className="font-mono text-slate-700 dark:text-slate-300">{log.transactionId}</strong>
                        </div>
                        <div className="text-[10px] font-mono text-slate-700 dark:text-slate-300 block mt-1 select-all break-all leading-normal">
                          {log.url}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleCopyVerificationLink(log.url, log.id)}
                          className="p-1 bg-white dark:bg-slate-800 hover:bg-slate-100 border rounded text-slate-600 transition-colors cursor-pointer shrink-0"
                          title="Copy Link"
                        >
                          {copiedUrlId === log.id ? (
                            <Check className="h-3.5 w-3.5 text-slate-900 dark:text-white" />
                          ) : (
                            <Clipboard className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <a
                          href={log.url}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1 bg-white dark:bg-slate-800 hover:bg-slate-100 border rounded text-slate-800 dark:text-slate-200 transition-colors shrink-0"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

          </div>

          <p className="text-[10px] text-slate-400 mt-6 pt-4 border-t border-dashed dark:border-slate-800 text-center leading-relaxed">
            {language === 'SW' ? '🛡️ Kumbukumbu za ulinzi wa ankara na uhakiki zimedhaminiwa na saini ya kidijitali asilia.' : '🔒 Official security logs tracking document signatures. Unauthorized adjustments trigger automatic security notifications.'}
          </p>
        </div>

      </div>

      {/* PDF LIVE PREVIEW MODAL */}
      {(selectedInvoice || selectedQuotation) && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-55 p-3 overflow-y-auto">
          <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-4xl w-full p-6 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden text-slate-800 dark:text-slate-200">
            
            {/* Modal Header Controls */}
            <div className="flex justify-between items-center pb-4 border-b dark:border-slate-800 shrink-0 select-none">
              <div className="flex items-center gap-4">
                <h3 className="font-sans font-black uppercase text-sm tracking-tight text-slate-900 dark:text-white">
                  {language === 'SW' ? 'Mhakiki wa Hati ya PDF / Chapisha' : 'Document PDF Live Viewer & Style Customizer'}
                </h3>

                {/* Quick Template Switcher */}
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border">
                  {['Modern', 'Classic', 'Thermal', 'Luxury'].map((tStyle) => (
                    <button
                      key={tStyle}
                      onClick={() => setSelectedTemplate(tStyle as any)}
                      className={`px-3 py-1 text-[10px] font-black uppercase rounded-lg transition-colors cursor-pointer ${
                        selectedTemplate === tStyle 
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950' 
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-300'
                      }`}
                    >
                      {tStyle}
                    </button>
                  ))}
                </div>
              </div>

              <button 
                onClick={() => { setSelectedInvoice(null); setSelectedQuotation(null); }}
                className="p-1 px-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Direct PDF Saving Guideline Banner */}
            <div className="bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200 p-3 rounded-xl border border-slate-300 dark:border-slate-700 text-[10px] sm:text-[11px] font-sans font-medium flex gap-2.5 items-start mt-3 select-none leading-relaxed shrink-0">
              <span className="text-sm">💡</span>
              <div>
                <span>
                  <strong>How to Save / Download as PDF:</strong> Click the <strong>"Print / PDF Export"</strong> action button below, then set your printer destination to <strong>"Save as PDF"</strong> in the print dialog to save the document locally with its digital QR verification seal.
                </span>
              </div>
            </div>

            {/* Scrollable Printable Canvas area */}
            <div className="flex-1 overflow-y-auto py-6 bg-slate-100/60 dark:bg-slate-900/50 p-4 rounded-xl my-4 text-xs select-all">
              
              <div 
                id="doc-printer-canvas" 
                className={`bg-white text-black p-8 shadow-sm rounded-lg mx-auto ${
                  selectedTemplate === 'Luxury' ? 'border-4 border-slate-900 font-serif max-w-2xl text-slate-950' : 
                  selectedTemplate === 'Classic' ? 'border-2 border-black font-serif max-w-2xl text-black' : 
                  selectedTemplate === 'Thermal' ? 'max-w-[340px] p-4 text-[10.5px] font-mono border border-dashed border-gray-400 text-black leading-normal' : 
                  'border border-slate-200 font-sans max-w-2xl text-slate-900'
                }`}
                style={{ color: '#000000', backgroundColor: '#ffffff' }}
              >
                {selectedInvoice ? (
                  selectedTemplate === 'Thermal' ? (
                    // THERMAL SLIP 58MM/80MM LAYOUT
                    <div className="space-y-4 text-[10.5px] font-mono p-1">
                      <div className="text-center">
                        <span className="text-sm block font-black uppercase text-black">{profile?.name || 'SMART ERP INC'}</span>
                        <span className="block text-[9.5px] text-gray-700 mt-0.5">{profile?.address || 'Dar es Salaam'}</span>
                        <span className="block text-[9.5px] text-gray-700">TIN: {profile?.tinNumber || '111-222-333'} | VRN: {profile?.vatNumber || 'VAT-444-555'}</span>
                        {profile?.phone && <span className="block text-[9.5px] text-gray-700 font-bold">Tel: {profile.phone}</span>}
                      </div>
                      
                      <div className="border-b border-dashed border-black my-2" />
                      
                      <div className="space-y-1 text-black font-bold">
                        <div className="text-center font-black uppercase tracking-wider text-[11px] mb-1">POS TRANSACTION RECEIPT</div>
                        <div className="flex justify-between">
                          <span>Receipt No:</span>
                          <span>{selectedInvoice.invoiceNumber}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Date:</span>
                          <span>{selectedInvoice.invoiceDate}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Cashier / Clerk:</span>
                          <span>{selectedInvoice.salesperson}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Customer:</span>
                          <span className="max-w-[160px] truncate">{selectedInvoice.customerDetails.fullName}</span>
                        </div>
                      </div>

                      <div className="border-b border-dashed border-black my-2" />

                      <table className="w-full text-[10px] font-mono text-black leading-tight">
                        <thead>
                          <tr className="border-b border-dashed border-black font-black uppercase">
                            <th className="text-left pb-1">Item</th>
                            <th className="text-center pb-1">Qty</th>
                            <th className="text-right pb-1">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedInvoice.items?.map((item, idx) => (
                            <tr key={idx} className="border-b border-dashed border-gray-200">
                              <td className="py-1 font-black max-w-[140px] truncate">{item.productName}</td>
                              <td className="text-center py-1">{item.quantity}</td>
                              <td className="text-right py-1">{((item.unitPrice || 0) * (item.quantity || 0)).toLocaleString()} TZS</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div className="border-b border-dashed border-black my-2" />

                      <div className="space-y-1.5 text-right font-black text-[10.5px]">
                        <div className="flex justify-between">
                          <span className="font-normal text-gray-700">SUBTOTAL (Excl. Tax):</span>
                          <span>TZS {(selectedInvoice.grandTotal / 1.18).toLocaleString(undefined, {maximumFractionDigits:0})}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="font-normal text-gray-700">VAT (18% STANDARD):</span>
                          <span>TZS {(selectedInvoice.grandTotal - (selectedInvoice.grandTotal / 1.18)).toLocaleString(undefined, {maximumFractionDigits:0})}</span>
                        </div>
                        <div className="flex justify-between text-sm pt-1.5 border-t border-dashed border-black font-black text-black">
                          <span>TOTAL:</span>
                          <span>TZS {selectedInvoice.grandTotal.toLocaleString()}</span>
                        </div>
                      </div>

                      <div className="border-b border-dashed border-black my-2" />

                      <div className="text-center space-y-1 text-[9.5px]">
                        <span className="block font-bold uppercase">{selectedInvoice.status === 'Paid' ? '★ PAID IN FULL ★' : '⚠ PAYMENT PENDING'}</span>
                        <span>Thank you for your valued business!</span>
                        <div className="flex justify-center pt-2">
                          <QRCodeSVG 
                            value={buildInvoiceQrPayload(selectedInvoice, profile, 'details')}
                            size={104}
                            level="L"
                            fgColor="#000000"
                            bgColor="#ffffff"
                            includeMargin={true}
                          />
                        </div>
                        <div className="text-[8px] text-gray-600 font-mono mt-1 leading-tight space-y-0.5">
                          <div className="font-bold text-black">{selectedInvoice.invoiceNumber} • {selectedInvoice.customerDetails.fullName}</div>
                          <div>Total: TZS {selectedInvoice.grandTotal.toLocaleString()} ({selectedInvoice.status})</div>
                          <div>Ref: {selectedInvoice.refNumber} • {selectedInvoice.invoiceDate}</div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    // CORPORATE FULL-PAGE A4 STANDARD LAYOUT (Modern, Classic, Luxury)
                    <div className="space-y-6">
                      {/* Invoice header row */}
                      <div className="flex justify-between items-start gap-4">
                        <div>
                          {profile?.logoUrl ? (
                            <img src={profile.logoUrl} className="h-10 w-auto object-contain mb-2 max-h-[60px]" alt="Enterprise Logo" referrerPolicy="no-referrer" />
                          ) : (
                            <span className={`text-xl font-sans font-black block mb-1 ${
                              selectedTemplate === 'Luxury' ? 'text-slate-950 font-serif' : 'text-slate-900'
                            }`}>DUKA OS ENTERPRISE</span>
                          )}
                          <h2 className="text-lg font-black tracking-tight uppercase">{profile?.name || 'SMART ERP INC'}</h2>
                          <p className="text-[10px] text-gray-500 leading-normal max-w-sm mt-1">
                            {profile?.address || '12 Floor, Golden Jubilee Tower'}<br />
                            {profile?.region || 'Dar es Salaam'}, {profile?.country || 'Tanzania'}<br />
                            TIN: {profile?.tinNumber || '112-402-921'} | VRN: {profile?.vatNumber || '40032912-F'}<br />
                            Email: {profile?.email || 'sales@dukaos.co.tz'} | Tel: {profile?.phone || '+255 712 000 000'}
                          </p>
                        </div>

                        {/* Header side metadata */}
                        <div className="text-right">
                          <span className={`text-2xl tracking-tighter uppercase font-black block ${
                            selectedTemplate === 'Luxury' ? 'text-slate-950 font-serif' : 
                            selectedTemplate === 'Classic' ? 'text-black font-serif' : 'text-slate-900'
                          }`}>
                            COMMERCIAL INVOICE
                          </span>
                          <div className="text-[11px] text-gray-500 mt-2 space-y-0.5">
                            <div>Invoice No: <strong className="text-black font-mono">{selectedInvoice.invoiceNumber}</strong></div>
                            <div>Date Executed: <strong className="text-black font-mono">{selectedInvoice.invoiceDate}</strong></div>
                            <div>Due Date: <strong className="text-black font-mono">{selectedInvoice.dueDate}</strong></div>
                            <div>Ref-ID: <strong className="text-black font-mono text-[10px]">{selectedInvoice.refNumber}</strong></div>
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-gray-200 pt-4 grid grid-cols-2 gap-8">
                        <div>
                          <span className="text-[9px] uppercase tracking-widest font-black text-gray-400 block mb-1">CUSTOMER ACC BILL TO:</span>
                          <h3 className="font-extrabold text-[12px]">{selectedInvoice.customerDetails.fullName}</h3>
                          <p className="text-[10.5px] text-gray-500 mt-1 leading-relaxed">
                            {selectedInvoice.customerDetails.companyName && <span className="block font-bold text-black">{selectedInvoice.customerDetails.companyName}</span>}
                            {selectedInvoice.customerDetails.address}, {selectedInvoice.customerDetails.region}<br />
                            Phone: {selectedInvoice.customerDetails.phone} | Email: {selectedInvoice.customerDetails.email}<br />
                            {selectedInvoice.customerDetails.tinNumber && <span>TIN: {selectedInvoice.customerDetails.tinNumber}</span>}
                          </p>
                        </div>

                        <div className={`text-right p-4 rounded-xl border flex flex-col justify-between items-end min-h-[100px] ${
                          selectedTemplate === 'Luxury' ? 'bg-slate-100 border-slate-400' :
                          selectedTemplate === 'Classic' ? 'bg-gray-50 border-black' : 'bg-slate-50 border-gray-200'
                        }`}>
                          <div>
                            <span className="text-[9px] uppercase tracking-widest font-black text-gray-500 block mb-0.5">GRAND TOTAL TZS:</span>
                            <strong className={`text-2xl font-mono tracking-tight block ${
                              selectedTemplate === 'Luxury' ? 'text-slate-950' : 'text-slate-900'
                            }`}>TZS {selectedInvoice.grandTotal.toLocaleString()}</strong>
                          </div>
                          <span className={`text-[9.5px] uppercase font-bold px-2 py-0.5 rounded border ${
                            selectedInvoice.status === 'Paid' 
                              ? 'bg-slate-900 text-white border-slate-900' 
                              : 'bg-slate-100 text-slate-800 border-slate-300'
                          }`}>
                            Payment Status: {selectedInvoice.status}
                          </span>
                        </div>
                      </div>

                      {/* Table items list */}
                      <table className="w-full text-left text-[11px] border-collapse mt-4">
                        <thead>
                          <tr className={`uppercase text-[9px] font-black border-b ${
                            selectedTemplate === 'Luxury' ? 'bg-slate-900 text-white border-slate-900' :
                            selectedTemplate === 'Classic' ? 'bg-gray-100 text-black border-black' : 'bg-gray-100 text-gray-700 border-gray-200'
                          }`}>
                            <th className="py-2 pl-2">Product Catalogue</th>
                            <th className="py-2">SKU</th>
                            <th className="py-2 text-right">Unit Price</th>
                            <th className="py-2 text-center">Qty</th>
                            <th className="py-2 text-right pr-2">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {selectedInvoice.items?.map((item, index) => (
                            <tr key={index} className="hover:bg-slate-50/50">
                              <td className="py-2.5 pl-2 font-bold text-gray-900">{item.productName}</td>
                              <td className="py-2.5 font-mono text-gray-400">{item.sku}</td>
                              <td className="py-2.5 text-right font-mono text-gray-600">TZS {(item.unitPrice || 0).toLocaleString()}</td>
                              <td className="py-2.5 text-center font-mono font-bold">{item.quantity}</td>
                              <td className="py-2.5 text-right font-mono font-bold pr-2">TZS {((item.unitPrice || 0) * (item.quantity || 0)).toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      {/* Financial summary calculations */}
                      <div className="border-t pt-2 grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                        <div className="text-left font-mono text-[9px] text-gray-500 leading-relaxed max-w-xs">
                          <span>Invoice checked and authorized digitally via smart-hash signature in active Duka OS Node.</span>
                          <div className="font-bold text-slate-800 mt-1">Operator: {selectedInvoice.salesperson}</div>
                        </div>

                        <div className="text-right space-y-1.5 text-[11px] font-medium pr-1">
                          <div className="flex justify-between">
                            <span className="text-gray-400">Subtotal Exclusive Taxes:</span>
                            <span className="font-mono text-black font-bold">TZS {(selectedInvoice.grandTotal / 1.18).toLocaleString(undefined, {maximumFractionDigits:0})}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-400">VAT (18% Standard):</span>
                            <span className="font-mono text-black font-bold">TZS {(selectedInvoice.grandTotal - (selectedInvoice.grandTotal / 1.18)).toLocaleString(undefined, {maximumFractionDigits:0})}</span>
                          </div>
                          <div className={`flex justify-between font-bold text-lg border-t pt-1.5 ${
                            selectedTemplate === 'Luxury' ? 'text-slate-950 border-slate-400' : 'text-slate-900 border-slate-200'
                          }`}>
                            <span>Verified Total:</span>
                            <span className="font-mono">TZS {selectedInvoice.grandTotal.toLocaleString()}</span>
                          </div>
                        </div>
                      </div>

                      {/* Official Stamp & dynamic verify link QR */}
                      <div className={`p-3 rounded-lg flex items-center justify-between border border-dashed text-left ${
                        selectedTemplate === 'Luxury' ? 'bg-slate-100 border-slate-400' :
                        selectedTemplate === 'Classic' ? 'bg-gray-50 border-black' : 'bg-slate-50 border-gray-200'
                      }`}>
                        <div className="font-mono text-[9px] text-gray-600 max-w-md space-y-0.5">
                          <strong className="text-gray-900 block text-[9.5px] uppercase">VERIFIED INVOICE QR RECORD:</strong>
                          <div>Invoice: <strong>{selectedInvoice.invoiceNumber}</strong> | Ref: <strong>{selectedInvoice.refNumber}</strong> | Date: <strong>{selectedInvoice.invoiceDate}</strong></div>
                          <div>Customer: <strong>{selectedInvoice.customerDetails.fullName}</strong> | Total: <strong>TZS {selectedInvoice.grandTotal.toLocaleString()}</strong> ({selectedInvoice.status})</div>
                          <div className="font-bold text-gray-700 pt-0.5">Official Stamp: "{profile?.companyStamp || 'APPROVED HQ DU-OS'}"</div>
                        </div>
                        <div className="shrink-0 pl-3">
                          <QRCodeSVG 
                            value={buildInvoiceQrPayload(selectedInvoice, profile, 'details')}
                            size={88}
                            level="L"
                            fgColor="#000000"
                            bgColor="#ffffff"
                            includeMargin={true}
                          />
                        </div>
                      </div>
                    </div>
                  )
                ) : selectedQuotation ? (
                  selectedTemplate === 'Thermal' ? (
                    // THERMAL QUOTATION SLIP 58MM/80MM LAYOUT
                    <div className="space-y-4 text-[10.5px] font-mono p-1">
                      <div className="text-center">
                        <span className="text-sm block font-black uppercase text-black">{profile?.name || 'SMART ERP INC'}</span>
                        <span className="block text-[9.5px] text-gray-700 mt-0.5">{profile?.address || 'Dar es Salaam'}</span>
                        <span className="block text-[9.5px] text-gray-700">TIN: {profile?.tinNumber || '111-222-333'}</span>
                        {profile?.phone && <span className="block text-[9.5px] text-gray-700 font-bold">Tel: {profile.phone}</span>}
                      </div>
                      
                      <div className="border-b border-dashed border-black my-2" />
                      
                      <div className="space-y-1 text-black font-bold">
                        <div className="text-center font-black uppercase tracking-wider text-[11.5px] mb-1">PROFORMA QUOTE SLIP</div>
                        <div className="flex justify-between">
                          <span>Quote No:</span>
                          <span>{selectedQuotation.quotationNumber}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Date:</span>
                          <span>{selectedQuotation.date}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Pricing Tier:</span>
                          <span>{selectedQuotation.pricingType}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Customer:</span>
                          <span className="max-w-[160px] truncate">{selectedQuotation.clientName}</span>
                        </div>
                      </div>

                      <div className="border-b border-dashed border-black my-2" />

                      <table className="w-full text-[10px] font-mono text-black leading-tight">
                        <thead>
                          <tr className="border-b border-dashed border-black font-black uppercase">
                            <th className="text-left pb-1">Item</th>
                            <th className="text-center pb-1">Qty</th>
                            <th className="text-right pb-1">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedQuotation.items?.map((item, idx) => (
                            <tr key={idx} className="border-b border-dashed border-gray-200">
                              <td className="py-1 font-black max-w-[140px] truncate">{item.productName}</td>
                              <td className="text-center py-1">{item.qty}</td>
                              <td className="text-right py-1">{(item.price * item.qty).toLocaleString()} TZS</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div className="border-b border-dashed border-black my-2" />

                      <div className="space-y-1.5 text-right font-black text-[11px] text-black">
                        <div className="flex justify-between font-extrabold text-sm pt-1.5">
                          <span>TOTAL:</span>
                          <span>TZS {selectedQuotation.grandTotal.toLocaleString()}</span>
                        </div>
                      </div>

                      <div className="border-b border-dashed border-black my-2" />

                      <div className="text-center space-y-1 text-[9.5px]">
                        <span>This quotation is valid for 30 days.</span>
                        <div className="flex justify-center pt-2">
                          <QRCodeSVG 
                            value={buildQuotationQrPayload(selectedQuotation, profile, 'details')}
                            size={104}
                            level="L"
                            fgColor="#000000"
                            bgColor="#ffffff"
                            includeMargin={true}
                          />
                        </div>
                        <div className="text-[8px] text-gray-600 font-mono mt-1 leading-tight space-y-0.5">
                          <div className="font-bold text-black">{selectedQuotation.quotationNumber} • {selectedQuotation.clientName}</div>
                          <div>Total: TZS {selectedQuotation.grandTotal.toLocaleString()} ({selectedQuotation.pricingType})</div>
                          <div>Date: {selectedQuotation.date} • {selectedQuotation.items?.length || 0} Item(s)</div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    // CORPORATE FULL-PAGE A4 STANDARD QUOTATION LAYOUT (Modern, Classic, Luxury)
                    <div className="space-y-6">
                      <div className="flex justify-between items-start gap-4">
                        <div>
                          {profile?.logoUrl ? (
                            <img src={profile.logoUrl} className="h-10 w-auto mb-2 max-h-[60px]" alt="Logo" referrerPolicy="no-referrer" />
                          ) : (
                            <span className={`text-xl font-sans font-black block mb-1 ${
                              selectedTemplate === 'Luxury' ? 'text-slate-950 font-serif' : 'text-slate-900'
                            }`}>DUKA OS ENTERPRISE</span>
                          )}
                          <h2 className="text-lg font-black uppercase">{profile?.name || 'SMART ERP INC'}</h2>
                          <p className="text-[10px] text-gray-500 leading-tight">Tel: {profile?.phone} | Email: {profile?.email}</p>
                        </div>

                        <div className="text-right">
                          <span className={`text-2xl uppercase tracking-tighter font-extrabold block ${
                            selectedTemplate === 'Luxury' ? 'text-slate-950 font-serif' : 
                            selectedTemplate === 'Classic' ? 'text-black font-serif' : 'text-slate-900'
                          }`}>
                            PROFORMA QUOTE
                          </span>
                          <div className="text-[11px] text-gray-500 mt-2 space-y-0.5">
                            <div>Quote Number: <strong className="text-black font-mono">{selectedQuotation.quotationNumber}</strong></div>
                            <div>Date Shared: <strong className="text-black font-mono">{selectedQuotation.date}</strong></div>
                            <div>Pricing Level: <strong className="text-black font-bold uppercase">{selectedQuotation.pricingType}</strong></div>
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-gray-200 pt-4">
                        <span className="text-[9px] uppercase tracking-widest font-black text-gray-400 block mb-1">PREPARED FOR CLIENT:</span>
                        <h3 className="font-extrabold text-[12px]">{selectedQuotation.clientName}</h3>
                      </div>

                      <table className="w-full text-left text-[11px] border-collapse mt-4">
                        <thead>
                          <tr className={`uppercase text-[9px] font-black border-b ${
                            selectedTemplate === 'Luxury' ? 'bg-slate-900 text-white border-slate-900' :
                            selectedTemplate === 'Classic' ? 'bg-gray-100 text-black border-black' : 'bg-gray-100 text-gray-700 border-gray-200'
                          }`}>
                            <th className="py-2 pl-2">Product Name</th>
                            <th className="py-2">SKU</th>
                            <th className="py-2 text-right">Unit Rate (TZS)</th>
                            <th className="py-2 text-center">Estimated Qty</th>
                            <th className="py-2 text-right pr-2">Subtotal Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {selectedQuotation.items?.map((item, index) => (
                            <tr key={index} className="hover:bg-slate-50/50">
                              <td className="py-2.5 pl-2 font-bold text-gray-900">{item.productName}</td>
                              <td className="py-2.5 font-mono text-gray-400">{item.sku}</td>
                              <td className="py-2.5 text-right font-mono text-gray-600">TZS {item.price.toLocaleString()}</td>
                              <td className="py-2.5 text-center font-mono font-bold">{item.qty}</td>
                              <td className="py-2.5 text-right font-mono font-bold pr-2">TZS {(item.price * item.qty).toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>

                      <div className={`p-4 rounded-xl border text-right ${
                        selectedTemplate === 'Luxury' ? 'bg-slate-100 border-slate-400' :
                        selectedTemplate === 'Classic' ? 'bg-gray-50 border-black' : 'bg-slate-50 border-gray-200'
                      }`}>
                        <span className="text-[10px] text-gray-500 block uppercase font-bold">ESTIMATED TOTAL CONSOLIDATED BUDGET:</span>
                        <strong className={`text-2xl font-mono tracking-tight block mt-1 ${
                          selectedTemplate === 'Luxury' ? 'text-slate-950' : 'text-slate-900'
                        }`}>TZS {selectedQuotation.grandTotal.toLocaleString()}</strong>
                      </div>

                      <div className={`p-3 rounded-lg flex items-center justify-between border border-dashed text-left ${
                        selectedTemplate === 'Luxury' ? 'bg-slate-100 border-slate-400' :
                        selectedTemplate === 'Classic' ? 'bg-gray-50 border-black' : 'bg-slate-50 border-gray-200'
                      }`}>
                        <div className="font-mono text-[9px] text-gray-600 max-w-md space-y-0.5">
                          <strong className="text-gray-900 block uppercase">VERIFIED QUOTATION QR RECORD:</strong>
                          <div>Quote No: <strong>{selectedQuotation.quotationNumber}</strong> | Date: <strong>{selectedQuotation.date}</strong> | Tier: <strong>{selectedQuotation.pricingType}</strong></div>
                          <div>Client: <strong>{selectedQuotation.clientName}</strong> | Estimated Total: <strong>TZS {selectedQuotation.grandTotal.toLocaleString()}</strong></div>
                          {profile?.companyStamp && <div className="font-bold text-gray-700 pt-0.5">Official Seal: "{profile.companyStamp}"</div>}
                        </div>
                        <div className="shrink-0 pl-3">
                          <QRCodeSVG 
                            value={buildQuotationQrPayload(selectedQuotation, profile, 'details')}
                            size={88}
                            level="L"
                            fgColor="#000000"
                            bgColor="#ffffff"
                            includeMargin={true}
                          />
                        </div>
                      </div>
                    </div>
                  )
                ) : null}

              </div>

            </div>

            {/* Action buttons inside Modal footer */}
            <div className="flex gap-2.5 justify-end pt-4 border-t dark:border-slate-800 shrink-0 select-none">
              <button
                onClick={() => handlePrintDocument('doc-printer-canvas')}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-200 text-white dark:text-slate-950 font-extrabold uppercase rounded-xl flex items-center gap-1.5 text-[10px] tracking-wider cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                <span>Print / PDF Export</span>
              </button>

              <button
                onClick={() => {
                  const activeDocId = selectedInvoice ? selectedInvoice.id : selectedQuotation ? selectedQuotation.id : '';
                  if (activeDocId) {
                    handleExportIndividual(activeDocId, 'PDF');
                  }
                }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-extrabold uppercase rounded-xl flex items-center gap-1.5 text-[10px] tracking-wider cursor-pointer"
                title={language === 'SW' ? 'Pakua nyaraka ya thabiti ya PDF' : 'Download high-fidelity vector PDF document file'}
              >
                <Download className="h-4 w-4" />
                <span>{language === 'SW' ? 'Pakua PDF' : 'Download PDF'}</span>
              </button>

              <button
                onClick={() => setIsShareModalOpen(true)}
                className="px-4 py-2 bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-extrabold uppercase rounded-xl flex items-center gap-1.5 text-[10px] tracking-wider cursor-pointer"
              >
                <Share2 className="h-4 w-4" />
                <span>{language === 'SW' ? 'Tuma WhatsApp' : 'Direct Share WhatsApp'}</span>
              </button>

              <button
                onClick={() => openEmailModal(null, null)}
                className="px-4 py-2 bg-white hover:bg-slate-100 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-extrabold uppercase rounded-xl flex items-center gap-1.5 text-[10px] tracking-wider cursor-pointer"
              >
                <Mail className="h-4 w-4" />
                <span>{language === 'SW' ? 'Tuma Email' : 'Email Document'}</span>
              </button>

              <button
                onClick={() => { setSelectedInvoice(null); setSelectedQuotation(null); }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 text-slate-700 dark:text-slate-300 font-extrabold uppercase rounded-xl text-[10px] tracking-wider cursor-pointer"
              >
                {language === 'SW' ? 'Funga' : 'Close Viewer'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* WHATSAPP PDF SHARING CHANNELS MODAL */}
      {isShareModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 select-none">
          <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-2xl space-y-4 text-slate-800 dark:text-slate-200">
            
            <div className="flex justify-between items-center pb-2 border-b dark:border-slate-800">
              <span className="font-extrabold text-[12px] uppercase tracking-wider flex items-center gap-1.5 text-slate-900 dark:text-white">
                <Send className="h-4 w-4" />
                <span>{language === 'SW' ? 'Tuma PDF kwa WhatsApp' : 'WhatsApp Delivery Terminal'}</span>
              </span>
              <button onClick={() => setIsShareModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-[10px] text-slate-400 leading-relaxed">
              {language === 'SW' 
                ? 'Ingiza namba ya simu ya mteja kuanza na kodi ya nchi (Mfano +255-712-X). Mfumo utaandaa kiungo safi cha nyaraka na taarifa zote za kisheria asilia tayari kutumwa.' 
                : 'Enter the receiving client WhatsApp phone number. Be sure to use the international dialing format code e.g. 255712000111 without the plus prefix.'}
            </p>

            <div className="space-y-3">
              <div>
                <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Client WhatsApp Phone Number</label>
                <input 
                  type="text" 
                  placeholder="e.g. 255712345678"
                  className="w-full bg-slate-50 dark:bg-slate-900/60 border p-2.5 rounded-xl font-bold font-mono tracking-wide text-xs"
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                />
              </div>

              <div>
                <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">PDF Template Layout Choice</label>
                <select
                  value={whatsappTemplateStyle}
                  onChange={(e: any) => setWhatsappTemplateStyle(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border p-2 rounded-xl text-xs font-bold"
                >
                  <option value="Modern">Minimalist Modern Invoice style</option>
                  <option value="Thermal">Thermal Cash register slip 58mm style</option>
                  <option value="Luxury">Luxury Corporate Editorial template</option>
                </select>
              </div>

              <div>
                <label className="text-[9px] font-black uppercase text-slate-400 block mb-1">Auto-Generated Professional Message</label>
                <textarea 
                  rows={4}
                  className="w-full bg-slate-50 dark:bg-slate-900/60 border p-2.5 rounded-xl text-[10.5px] leading-relaxed font-sans focus:outline-none"
                  value={whatsappCustomText}
                  onChange={(e) => setWhatsappCustomText(e.target.value)}
                />
              </div>
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                className="px-4 py-2 border rounded-xl font-bold text-[10px] uppercase text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleShareToWhatsAppGo}
                disabled={!whatsappPhone}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 disabled:opacity-50 text-white font-extrabold uppercase rounded-xl flex items-center gap-1.5 text-[10px] tracking-wider cursor-pointer"
              >
                <Send className="h-4 w-4" />
                <span>Send via WhatsApp</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* EMAIL COMPILING & DISPATCHING REGISTER MODAL */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-3 select-none">
          <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-2xl space-y-4 text-slate-800 dark:text-slate-200">
            
            <div className="flex justify-between items-center pb-2 border-b dark:border-slate-800">
              <span className="font-extrabold text-[12px] uppercase tracking-wider flex items-center gap-1.5 text-slate-900 dark:text-white">
                <Mail className="h-4 w-4 text-slate-900 dark:text-white" />
                <span>ERP Email Dispatch Center</span>
              </span>
              <button onClick={() => setIsEmailModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            {emailSentSuccess ? (
              <div className="py-6 space-y-4 text-center">
                <div className="h-14 w-14 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-bold text-sm text-slate-800 dark:text-white">
                    Email Initialized!
                  </h4>
                  <p className="text-[10px] text-slate-400 leading-relaxed max-w-sm mx-auto">
                    The secure digital document with live QR signature tracking has been processed and prepared.
                  </p>
                </div>
                
                <div className="bg-slate-50 dark:bg-slate-900/60 p-3 rounded-lg border text-left font-mono text-[9px] text-slate-500 space-y-1">
                  <div>
                    <strong>Method:</strong>{' '}
                    {emailDispatchMethod === 'gmail'
                      ? `Gmail (${gmailAccountEmail || 'Google'})`
                      : emailDispatchMethod === 'mailto'
                      ? 'Device Mail App (Gmail/Outlook)'
                      : 'Enterprise SMTP Server'}
                  </div>
                  <div><strong>To:</strong> {emailRecipient}</div>
                  <div><strong>Subject:</strong> {emailSubject}</div>
                  <div><strong>Status:</strong> Sent / Dispatched</div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    onClick={() => setIsEmailModalOpen(false)}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-extrabold uppercase rounded-xl text-[10px] tracking-wider cursor-pointer"
                  >
                    Done / Close
                  </button>
                </div>
              </div>
            ) : confirmingEmailSend ? (
              <div className="space-y-4 py-2">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
                  <div className="font-bold text-slate-900 text-sm">
                    {language === 'SW' ? 'Thibitisha Kutuma Barua Pepe Hii' : 'Confirm Sending This Email'}
                  </div>
                  <div>
                    <strong>{language === 'SW' ? 'Njia:' : 'Channel:'}</strong>{' '}
                    {emailDispatchMethod === 'gmail'
                      ? `Gmail (${gmailAccountEmail || 'Google Account'})`
                      : 'Server SMTP'}
                  </div>
                  <div>
                    <strong>{language === 'SW' ? 'Kwa:' : 'Recipient:'}</strong>{' '}
                    <span className="font-mono text-slate-900 font-bold">{emailRecipient}</span>
                  </div>
                  <div>
                    <strong>{language === 'SW' ? 'Kichwa:' : 'Subject:'}</strong> {emailSubject}
                  </div>
                  {(selectedInvoice || selectedQuotation) && (
                    <div>
                      <strong>{language === 'SW' ? 'Kiambatanisho cha PDF:' : 'PDF Attachment:'}</strong>{' '}
                      <span className="font-mono text-slate-900 font-bold">
                        {selectedInvoice
                          ? `Invoice_${selectedInvoice.invoiceNumber}.pdf`
                          : `Quotation_${selectedQuotation?.quotationNumber}.pdf`}
                      </span>
                    </div>
                  )}
                </div>

                {emailError && (
                  <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-400 text-slate-900 text-[10px] font-semibold">
                    {emailError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={isSendingEmail}
                    onClick={() => setConfirmingEmailSend(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold cursor-pointer"
                  >
                    {language === 'SW' ? 'Rudi / Hariri' : 'Back'}
                  </button>
                  <button
                    type="button"
                    disabled={isSendingEmail}
                    onClick={executeConfirmedEmailDispatch}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {isSendingEmail
                        ? (language === 'SW' ? 'Inatuma...' : 'Sending...')
                        : (language === 'SW' ? 'Thibitisha & Tuma Sasa' : 'Confirm & Send Email')}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendEmailGo} className="space-y-3.5">
                
                {/* DISPATCH METHOD CHOICE */}
                <div>
                  <label className="text-[9.5px] font-black uppercase text-slate-400 block mb-1">
                    E-mail Delivery Method:
                  </label>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setEmailDispatchMethod('gmail')}
                      className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                        emailDispatchMethod === 'gmail'
                          ? 'border-slate-900 bg-slate-900/5 dark:border-white dark:bg-white/10 text-slate-900 dark:text-white ring-2 ring-slate-900/10 font-bold'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-500'
                      }`}
                    >
                      <span className="text-[10px] font-black flex items-center gap-1">✉️ Gmail Account</span>
                      <span className="block text-[8.5px] mt-1 text-slate-500 leading-normal font-sans">
                        Sends straight from your Google account (no App Password).
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEmailDispatchMethod('mailto')}
                      className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                        emailDispatchMethod === 'mailto' 
                          ? 'border-slate-900 bg-slate-900/5 dark:border-white dark:bg-white/10 text-slate-900 dark:text-white ring-2 ring-slate-900/10 font-bold' 
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-500'
                      }`}
                    >
                      <span className="text-[10px] font-black flex items-center gap-1">⚡ Local Mail App</span>
                      <span className="block text-[8.5px] mt-1 text-slate-400 leading-normal font-sans">
                        Launches Gmail Web, Apple Mail or Outlook compose.
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEmailDispatchMethod('server')}
                      className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                        emailDispatchMethod === 'server' 
                          ? 'border-slate-900 bg-slate-900/5 dark:border-white dark:bg-white/10 text-slate-900 dark:text-white ring-2 ring-slate-900/10 font-bold' 
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-500'
                      }`}
                    >
                      <span className="text-[10px] font-black flex items-center gap-1">🌐 Server SMTP</span>
                      <span className="block text-[8.5px] mt-1 text-slate-400 leading-normal font-sans">
                        Sends silently from backend (Requires SMTP secrets).
                      </span>
                    </button>
                  </div>
                </div>

                {emailDispatchMethod === 'gmail' && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    {hasGmailAuth ? (
                      <div className="flex items-center gap-2 text-xs text-slate-900 font-semibold">
                        <CheckCircle2 className="h-4 w-4 text-slate-900" />
                        <span>
                          {language === 'SW'
                            ? `Imeunganishwa: ${gmailAccountEmail || 'Google Gmail'}`
                            : `Connected: ${gmailAccountEmail || 'Google Gmail'}`}
                        </span>
                      </div>
                    ) : (
                      <>
                        <span className="text-[10px] text-slate-600 font-medium">
                          {language === 'SW'
                            ? 'Ingia na Google ili kuruhusu kutuma barua pepe kutoka Gmail yako:'
                            : 'Sign in with Google to send directly from your Gmail:'}
                        </span>
                        <GoogleSignInButton
                          onClick={handleConnectGmail}
                          loading={isConnectingGmail}
                          label="Sign in with Google"
                        />
                      </>
                    )}
                  </div>
                )}

                {/* SENDER SELECTION (only for server method) */}
                {emailDispatchMethod === 'server' && (
                  <div>
                    <label className="text-[9.5px] font-black uppercase text-slate-400 block mb-1">
                      Send Transaction Documents Via:
                    </label>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setEmailSenderChoice('profile')}
                        className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                          emailSenderChoice === 'profile' 
                            ? 'border-slate-900 bg-slate-900/5 dark:border-white dark:bg-white/10 text-slate-900 dark:text-white ring-2 ring-slate-900/10 font-bold' 
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-500'
                        }`}
                      >
                        <UserCheck className="h-4 w-4 mb-1" />
                        <div>
                          <span className="block text-[10px] font-black">Store Business Email</span>
                          <span className="block font-mono text-[8.5px] truncate">{profile?.email || 'sales@dukaos.co.tz'}</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setEmailSenderChoice('machine')}
                        className={`p-2.5 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                          emailSenderChoice === 'machine' 
                            ? 'border-slate-900 bg-slate-900/5 dark:border-white dark:bg-white/10 text-slate-900 dark:text-white ring-2 ring-slate-900/10 font-bold' 
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-500'
                        }`}
                      >
                        <Building className="h-4 w-4 mb-1" />
                        <div>
                          <span className="block text-[10px] font-black">Operator Email</span>
                          <span className="block font-mono text-[8.5px] truncate">{userEmail || 'operator@dukaos.co.tz'}</span>
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {/* RECIPIENT EMAIL */}
                <div>
                  <label className="text-[9.5px] font-black uppercase text-slate-400 block mb-1">
                    Recipient Client Email Address:
                  </label>
                  <input 
                    type="email" 
                    required
                    placeholder="Enter email address, e.g. client@company.com"
                    className="w-full bg-slate-50 dark:bg-slate-900/60 border p-2.5 rounded-xl font-bold font-mono tracking-wide text-xs focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                    value={emailRecipient}
                    onChange={(e) => setEmailRecipient(e.target.value)}
                  />
                </div>

                {/* EMAIL SUBJECT */}
                <div>
                  <label className="text-[9.5px] font-black uppercase text-slate-400 block mb-1">
                    {language === 'SW' ? 'Kichwa cha Habari (Subject):' : 'Email Subject Title:'}
                  </label>
                  <input 
                    type="text" 
                    required
                    className="w-full bg-slate-50 dark:bg-slate-900/60 border p-2.5 rounded-xl font-bold text-xs"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                  />
                </div>

                {/* EMAIL BODY */}
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[9.5px] font-black uppercase text-slate-400 block">
                      {language === 'SW' ? 'Ujumbe Rasmi wa Nyaraka:' : 'Commercial Message Text:'}
                    </label>
                    <span className="text-[8.5px] px-1.5 py-0.5 bg-slate-100 text-slate-800 border border-slate-300 rounded font-bold font-mono">
                      📎{' '}
                      {selectedInvoice
                        ? `Invoice_${selectedInvoice.invoiceNumber}.pdf`
                        : selectedQuotation
                        ? `Quotation_${selectedQuotation.quotationNumber}.pdf`
                        : 'PDF Attached'}
                    </span>
                  </div>
                  <textarea 
                    rows={6}
                    required
                    className="w-full bg-slate-50 dark:bg-slate-900/60 border p-2.5 rounded-xl text-[10.5px] leading-relaxed font-sans focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white"
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                  />
                </div>

                {emailDispatchMethod === 'server' && smtpConfigured === false && (
                  <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-800 text-[10px] leading-relaxed">
                    <strong>{language === 'SW' ? 'SMTP Haijasanidiwa:' : 'Server SMTP Not Configured:'}</strong>{' '}
                    {language === 'SW'
                      ? 'Seva haina SMTP_USER na SMTP_PASS kwenye Secrets. Tumia "Open in Gmail" hapa chini au weka SMTP_USER & Gmail App Password kwenye Settings > Secrets.'
                      : 'SMTP_USER and SMTP_PASS are missing in environment secrets. Use "Open in Gmail" below or add SMTP credentials in Secrets.'}
                  </div>
                )}

                {emailError && (
                  <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-400 text-slate-900 text-[10px] font-semibold leading-relaxed">
                    {emailError}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 justify-end pt-2 border-t dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsEmailModalOpen(false)}
                    className="px-4 py-2 border rounded-xl font-bold text-[10px] uppercase text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    Cancel
                  </button>

                  {emailRecipient.trim() && (
                    <a
                      href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(emailRecipient)}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        const docNum = selectedInvoice ? selectedInvoice.invoiceNumber : selectedQuotation ? selectedQuotation.quotationNumber : 'N/A';
                        const docType = selectedInvoice ? 'Invoice' : 'Quotation';
                        setEmailLogsList(prev => [{
                          id: `email-${Date.now()}`,
                          sender: 'Gmail Web Compose',
                          recipient: emailRecipient,
                          subject: emailSubject,
                          date: new Date().toLocaleTimeString() + ' ' + new Date().toLocaleDateString(),
                          status: 'Sent',
                          docType,
                          docRef: docNum
                        }, ...prev]);
                      }}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white font-extrabold uppercase rounded-xl flex items-center gap-1.5 text-[10px] tracking-wider cursor-pointer"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>{language === 'SW' ? 'Fungua Gmail' : 'Open in Gmail'}</span>
                    </a>
                  )}

                  <button
                    type="submit"
                    disabled={isSendingEmail}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 disabled:opacity-50 text-white font-extrabold uppercase rounded-xl flex items-center gap-1.5 text-[10px] tracking-wider cursor-pointer"
                  >
                    {isSendingEmail ? (
                      <span className="flex items-center gap-1">
                        <span className="animate-ping h-1.5 w-1.5 rounded-full bg-white"></span>
                        <span>{language === 'SW' ? 'Inatuma...' : 'Transmitting...'}</span>
                      </span>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        <span>{language === 'SW' ? 'Tuma Sasa' : 'Dispatch Document'}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}

          </div>
        </div>
      )}

      {/* HIDDEN BATCH PRINT/DOWNLOAD CONTAINER */}
      <div id="batch-print-canvas" className="hidden" style={{ color: '#000000', backgroundColor: '#ffffff' }}>
        {selectedDocIds.map((id, index) => {
          const inv = invoices.find(i => i.id === id);
          if (inv) {
            return (
              <div 
                key={inv.id} 
                id={`batch-item-${inv.id}`}
                className="bg-white text-black p-8 mx-auto print-avoid-break mb-12"
                style={{ 
                  color: '#000000', 
                  backgroundColor: '#ffffff',
                  pageBreakAfter: index === selectedDocIds.length - 1 ? 'auto' : 'always',
                  breakAfter: index === selectedDocIds.length - 1 ? 'auto' : 'page',
                  maxHeight: 'none',
                  overflow: 'visible'
                }}
              >
                {selectedTemplate === 'Thermal' ? (
                  <div className="space-y-4 text-[10.5px] font-mono p-1" style={{ color: '#000000', backgroundColor: '#ffffff' }}>
                    <div className="text-center">
                      <span className="text-sm block font-black uppercase text-black">{profile?.name || 'SMART ERP INC'}</span>
                      <span className="block text-[9.5px] text-gray-700 mt-0.5">{profile?.address || 'Dar es Salaam'}</span>
                      <span className="block text-[9.5px] text-gray-700">TIN: {profile?.tinNumber || '111-222-333'} | VRN: {profile?.vatNumber || 'VAT-444-555'}</span>
                      {profile?.phone && <span className="block text-[9.5px] text-gray-700 font-bold">Tel: {profile.phone}</span>}
                    </div>
                    
                    <div className="border-b border-dashed border-black my-2" />
                    
                    <div className="space-y-1 text-black font-bold">
                      <div className="text-center font-black uppercase tracking-wider text-[11px] mb-1">POS TRANSACTION RECEIPT</div>
                      <div className="flex justify-between">
                        <span>Receipt No:</span>
                        <span>{inv.invoiceNumber}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Date:</span>
                        <span>{inv.invoiceDate}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Cashier / Clerk:</span>
                        <span>{inv.salesperson}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Customer:</span>
                        <span className="max-w-[160px] truncate">{inv.customerDetails.fullName}</span>
                      </div>
                    </div>

                    <div className="border-b border-dashed border-black my-2" />

                    <table className="w-full text-[10px] font-mono text-black leading-tight">
                      <thead>
                        <tr className="border-b border-dashed border-black font-black uppercase">
                          <th className="text-left pb-1">Item</th>
                          <th className="text-center pb-1">Qty</th>
                          <th className="text-right pb-1">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {inv.items?.map((item, idx) => (
                          <tr key={idx} className="border-b border-dashed border-gray-200">
                            <td className="py-1 font-black max-w-[140px] truncate">{item.productName}</td>
                            <td className="text-center py-1">{item.quantity}</td>
                            <td className="text-right py-1">{((item.unitPrice || 0) * (item.quantity || 0)).toLocaleString()} TZS</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="border-b border-dashed border-black my-2" />

                    <div className="space-y-1.5 text-right font-black text-[10.5px]">
                      <div className="flex justify-between">
                        <span className="font-normal text-gray-700">SUBTOTAL (Excl. Tax):</span>
                        <span>TZS {(inv.grandTotal / 1.18).toLocaleString(undefined, {maximumFractionDigits:0})}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-normal text-gray-700">VAT (18% STANDARD):</span>
                        <span>TZS {(inv.grandTotal - (inv.grandTotal / 1.18)).toLocaleString(undefined, {maximumFractionDigits:0})}</span>
                      </div>
                      <div className="flex justify-between text-sm pt-1.5 border-t border-dashed border-black font-black text-black">
                        <span>TOTAL:</span>
                        <span>TZS {inv.grandTotal.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="border-b border-dashed border-black my-2" />

                    <div className="text-center space-y-1 text-[9.5px]">
                      <span className="block font-bold uppercase">{inv.status === 'Paid' ? '★ PAID IN FULL ★' : '⚠ PAYMENT PENDING'}</span>
                      <span>Thank you for your valued business!</span>
                      <div className="flex justify-center pt-2">
                        <QRCodeSVG 
                          value={buildInvoiceQrPayload(inv, profile, 'details')}
                          size={104}
                          level="L"
                          fgColor="#000000"
                          bgColor="#ffffff"
                          includeMargin={true}
                        />
                      </div>
                      <div className="text-[8px] text-gray-600 font-mono mt-1 leading-tight space-y-0.5">
                        <div className="font-bold text-black">{inv.invoiceNumber} • {inv.customerDetails.fullName}</div>
                        <div>Total: TZS {inv.grandTotal.toLocaleString()} ({inv.status})</div>
                        <div>Ref: {inv.refNumber} • {inv.invoiceDate}</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6" style={{ color: '#000000', backgroundColor: '#ffffff' }}>
                    <div className="flex justify-between items-start gap-4">
                      <div>
                        {profile?.logoUrl ? (
                          <img src={profile.logoUrl} className="h-10 w-auto object-contain mb-2 max-h-[60px]" alt="Enterprise Logo" referrerPolicy="no-referrer" />
                        ) : (
                          <span className={`text-xl font-sans font-black block mb-1 ${
                            selectedTemplate === 'Luxury' ? 'text-slate-950 font-serif' : 'text-slate-900'
                          }`}>DUKA OS ENTERPRISE</span>
                        )}
                        <h2 className="text-lg font-black tracking-tight uppercase">{profile?.name || 'SMART ERP INC'}</h2>
                        <p className="text-[10px] text-gray-500 leading-normal max-w-sm mt-1">
                          {profile?.address || '12 Floor, Golden Jubilee Tower'}<br />
                          {profile?.region || 'Dar es Salaam'}, {profile?.country || 'Tanzania'}<br />
                          TIN: {profile?.tinNumber || '112-402-921'} | VRN: {profile?.vatNumber || '40032912-F'}<br />
                          Email: {profile?.email || 'sales@dukaos.co.tz'} | Tel: {profile?.phone || '+255 712 000 000'}
                        </p>
                      </div>

                      <div className="text-right">
                        <span className={`text-2xl tracking-tighter uppercase font-black block ${
                          selectedTemplate === 'Luxury' ? 'text-slate-950 font-serif' : 
                          selectedTemplate === 'Classic' ? 'text-black font-serif' : 'text-slate-900'
                        }`}>
                          COMMERCIAL INVOICE
                        </span>
                        <div className="text-[11px] text-gray-500 mt-2 space-y-0.5">
                          <div>Invoice No: <strong className="text-black font-mono">{inv.invoiceNumber}</strong></div>
                          <div>Date Executed: <strong className="text-black font-mono">{inv.invoiceDate}</strong></div>
                          <div>Due Date: <strong className="text-black font-mono">{inv.dueDate}</strong></div>
                          <div>Ref-ID: <strong className="text-black font-mono text-[10px]">{inv.refNumber}</strong></div>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-gray-200 pt-4 grid grid-cols-2 gap-8">
                      <div>
                        <span className="text-[9px] uppercase tracking-widest font-black text-gray-400 block mb-1">CUSTOMER ACC BILL TO:</span>
                        <h3 className="font-extrabold text-[12px]">{inv.customerDetails.fullName}</h3>
                        <p className="text-[10.5px] text-gray-500 mt-1 leading-relaxed">
                          {inv.customerDetails.companyName && <span className="block font-bold text-black">{inv.customerDetails.companyName}</span>}
                          {inv.customerDetails.address}, {inv.customerDetails.region}<br />
                          Phone: {inv.customerDetails.phone} | Email: {inv.customerDetails.email}<br />
                          {inv.customerDetails.tinNumber && <span>TIN: {inv.customerDetails.tinNumber}</span>}
                        </p>
                      </div>

                      <div className={`text-right p-4 rounded-xl border flex flex-col justify-between items-end min-h-[100px] ${
                        selectedTemplate === 'Luxury' ? 'bg-slate-100 border-slate-400' :
                        selectedTemplate === 'Classic' ? 'bg-gray-50 border-black' : 'bg-slate-50 border-gray-200'
                      }`}>
                        <div>
                          <span className="text-[9px] uppercase tracking-widest font-black text-gray-500 block mb-0.5">GRAND TOTAL TZS:</span>
                          <strong className={`text-2xl font-mono tracking-tight block ${
                            selectedTemplate === 'Luxury' ? 'text-slate-950' : 'text-slate-900'
                          }`}>{inv.grandTotal.toLocaleString()} TZS</strong>
                        </div>
                        <span className={`text-[9.5px] uppercase font-bold px-2 py-0.5 rounded border ${
                          inv.status === 'Paid' 
                            ? 'bg-slate-900 text-white border-slate-900' 
                            : 'bg-slate-100 text-slate-800 border-slate-300'
                        }`}>
                          Payment Status: {inv.status}
                        </span>
                      </div>
                    </div>

                    <table className="w-full text-left text-[11px] border-collapse mt-4">
                      <thead>
                        <tr className={`uppercase text-[9px] font-black border-b ${
                          selectedTemplate === 'Luxury' ? 'bg-slate-900 text-white border-slate-900' :
                          selectedTemplate === 'Classic' ? 'bg-gray-100 text-black border-black' : 'bg-gray-100 text-gray-700 border-gray-200'
                        }`}>
                          <th className="py-2 pl-2">Product Catalogue</th>
                          <th className="py-2">SKU</th>
                          <th className="py-2 text-right">Unit Price</th>
                          <th className="py-2 text-center">Qty</th>
                          <th className="py-2 text-right pr-2">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {inv.items?.map((item, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/50">
                            <td className="py-2.5 pl-2 font-bold text-gray-900">{item.productName}</td>
                            <td className="py-2.5 font-mono text-gray-400">{item.sku}</td>
                            <td className="py-2.5 text-right font-mono text-gray-600">TZS {(item.unitPrice || 0).toLocaleString()}</td>
                            <td className="py-2.5 text-center font-mono font-bold">{item.quantity}</td>
                            <td className="py-2.5 text-right font-mono font-bold pr-2">TZS {((item.unitPrice || 0) * (item.quantity || 0)).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="border-t pt-2 grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                      <div className="text-left font-mono text-[9px] text-gray-500 leading-relaxed max-w-xs">
                        <span>Invoice checked and authorized digitally via smart-hash signature in active Duka OS Node.</span>
                        <div className="font-bold text-slate-800 mt-1">Operator: {inv.salesperson}</div>
                      </div>

                      <div className="text-right space-y-1.5 text-[11px] font-medium pr-1">
                        <div className="flex justify-between">
                          <span className="text-gray-400">Subtotal Exclusive Taxes:</span>
                          <span className="font-mono text-black font-bold">TZS {(inv.grandTotal / 1.18).toLocaleString(undefined, {maximumFractionDigits:0})}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-400">VAT (18% Standard):</span>
                          <span className="font-mono text-black font-bold">TZS {(inv.grandTotal - (inv.grandTotal / 1.18)).toLocaleString(undefined, {maximumFractionDigits:0})}</span>
                        </div>
                        <div className={`flex justify-between font-bold text-lg border-t pt-1.5 ${
                          selectedTemplate === 'Luxury' ? 'text-slate-950 border-slate-400' : 'text-slate-900 border-slate-200'
                        }`}>
                          <span>Verified Total:</span>
                          <span className="font-mono">TZS {inv.grandTotal.toLocaleString()}</span>
                        </div>
                      </div>
                    </div>

                    <div className={`p-3 rounded-lg flex items-center justify-between border border-dashed text-left ${
                      selectedTemplate === 'Luxury' ? 'bg-slate-100 border-slate-400' :
                      selectedTemplate === 'Classic' ? 'bg-gray-50 border-black' : 'bg-slate-50 border-gray-200'
                    }`}>
                      <div className="font-mono text-[9px] text-gray-600 max-w-md space-y-0.5">
                        <strong className="text-gray-900 block text-[9.5px] uppercase">VERIFIED INVOICE QR RECORD:</strong>
                        <div>Invoice: <strong>{inv.invoiceNumber}</strong> | Ref: <strong>{inv.refNumber}</strong> | Date: <strong>{inv.invoiceDate}</strong></div>
                        <div>Customer: <strong>{inv.customerDetails.fullName}</strong> | Total: <strong>TZS {inv.grandTotal.toLocaleString()}</strong> ({inv.status})</div>
                        <div className="font-bold text-gray-700 pt-0.5">Official Stamp: "{profile?.companyStamp || 'APPROVED HQ DU-OS'}"</div>
                      </div>
                      <div className="shrink-0 pl-3">
                        <QRCodeSVG 
                          value={buildInvoiceQrPayload(inv, profile, 'details')}
                          size={88}
                          level="L"
                          fgColor="#000000"
                          bgColor="#ffffff"
                          includeMargin={true}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          }

          const q = quotations.find(item => item.id === id);
          if (q) {
            return (
              <div 
                key={q.id} 
                id={`batch-item-${q.id}`}
                className="bg-white text-black p-8 mx-auto print-avoid-break mb-12"
                style={{ 
                  color: '#000000', 
                  backgroundColor: '#ffffff',
                  pageBreakAfter: index === selectedDocIds.length - 1 ? 'auto' : 'always',
                  breakAfter: index === selectedDocIds.length - 1 ? 'auto' : 'page',
                  maxHeight: 'none',
                  overflow: 'visible'
                }}
              >
                {selectedTemplate === 'Thermal' ? (
                  <div className="space-y-4 text-[10.5px] font-mono p-1" style={{ color: '#000000', backgroundColor: '#ffffff' }}>
                    <div className="text-center">
                      <span className="text-sm block font-black uppercase text-black">{profile?.name || 'SMART ERP INC'}</span>
                      <span className="block text-[9.5px] text-gray-700 mt-0.5">{profile?.address || 'Dar es Salaam'}</span>
                      <span className="block text-[9.5px] text-gray-700">TIN: {profile?.tinNumber || '111-222-333'}</span>
                      {profile?.phone && <span className="block text-[9.5px] text-gray-700 font-bold">Tel: {profile.phone}</span>}
                    </div>
                    
                    <div className="border-b border-dashed border-black my-2" />
                    
                    <div className="space-y-1 text-black font-bold">
                      <div className="text-center font-black uppercase tracking-wider text-[11.5px] mb-1">PROFORMA QUOTE SLIP</div>
                      <div className="flex justify-between">
                        <span>Quote No:</span>
                        <span>{q.quotationNumber}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Date:</span>
                        <span>{q.date}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Pricing Tier:</span>
                        <span>{q.pricingType}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Customer:</span>
                        <span className="max-w-[160px] truncate">{q.clientName}</span>
                      </div>
                    </div>

                    <div className="border-b border-dashed border-black my-2" />

                    <table className="w-full text-[10px] font-mono text-black leading-tight">
                      <thead>
                        <tr className="border-b border-dashed border-black font-black uppercase">
                          <th className="text-left pb-1">Item</th>
                          <th className="text-center pb-1">Qty</th>
                          <th className="text-right pb-1">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {q.items?.map((item, idx) => (
                          <tr key={idx} className="border-b border-dashed border-gray-200">
                            <td className="py-1 font-black max-w-[140px] truncate">{item.productName}</td>
                            <td className="text-center py-1">{item.qty}</td>
                            <td className="text-right py-1">{(item.price * item.qty).toLocaleString()} TZS</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className="border-b border-dashed border-black my-2" />

                    <div className="space-y-1.5 text-right font-black text-[11px] text-black">
                      <div className="flex justify-between font-extrabold text-sm pt-1.5">
                        <span>TOTAL:</span>
                        <span>TZS {q.grandTotal.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="border-b border-dashed border-black my-2" />

                    <div className="text-center space-y-1 text-[9.5px]">
                      <span>This quotation is valid for 30 days.</span>
                      <div className="flex justify-center pt-2">
                        <QRCodeSVG 
                          value={buildQuotationQrPayload(q, profile, 'details')}
                          size={104}
                          level="L"
                          fgColor="#000000"
                          bgColor="#ffffff"
                          includeMargin={true}
                        />
                      </div>
                      <div className="text-[8px] text-gray-600 font-mono mt-1 leading-tight space-y-0.5">
                        <div className="font-bold text-black">{q.quotationNumber} • {q.clientName}</div>
                        <div>Total: TZS {q.grandTotal.toLocaleString()} ({q.pricingType})</div>
                        <div>Date: {q.date} • {q.items?.length || 0} Item(s)</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6" style={{ color: '#000000', backgroundColor: '#ffffff' }}>
                    <div className="flex justify-between items-start gap-4">
                      <div>
                        {profile?.logoUrl ? (
                          <img src={profile.logoUrl} className="h-10 w-auto mb-2 max-h-[60px]" alt="Logo" referrerPolicy="no-referrer" />
                        ) : (
                          <span className={`text-xl font-sans font-black block mb-1 ${
                            selectedTemplate === 'Luxury' ? 'text-slate-950 font-serif' : 'text-slate-900'
                          }`}>DUKA OS ENTERPRISE</span>
                        )}
                        <h2 className="text-lg font-black uppercase">{profile?.name || 'SMART ERP INC'}</h2>
                        <p className="text-[10px] text-gray-500 leading-tight">Tel: {profile?.phone} | Email: {profile?.email}</p>
                      </div>

                      <div className="text-right">
                        <span className={`text-2xl uppercase tracking-tighter font-extrabold block ${
                          selectedTemplate === 'Luxury' ? 'text-slate-950 font-serif' : 
                          selectedTemplate === 'Classic' ? 'text-black font-serif' : 'text-slate-900'
                        }`}>
                          PROFORMA QUOTE
                        </span>
                        <div className="text-[11px] text-gray-500 mt-2 space-y-0.5">
                          <div>Quote Number: <strong className="text-black font-mono">{q.quotationNumber}</strong></div>
                          <div>Date Shared: <strong className="text-black font-mono">{q.date}</strong></div>
                          <div>Pricing Level: <strong className="text-black font-bold uppercase">{q.pricingType}</strong></div>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-gray-200 pt-4">
                      <span className="text-[9px] uppercase tracking-widest font-black text-gray-400 block mb-1">PREPARED FOR CLIENT:</span>
                      <h3 className="font-extrabold text-[12px]">{q.clientName}</h3>
                    </div>

                    <table className="w-full text-left text-[11px] border-collapse mt-4">
                      <thead>
                        <tr className={`uppercase text-[9px] font-black border-b ${
                          selectedTemplate === 'Luxury' ? 'bg-slate-900 text-white border-slate-900' :
                          selectedTemplate === 'Classic' ? 'bg-gray-100 text-black border-black' : 'bg-gray-100 text-gray-700 border-gray-200'
                        }`}>
                          <th className="py-2 pl-2">Product Name</th>
                          <th className="py-2">SKU</th>
                          <th className="py-2 text-right">Unit Rate (TZS)</th>
                          <th className="py-2 text-center">Estimated Qty</th>
                          <th className="py-2 text-right pr-2">Subtotal Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-200">
                        {q.items?.map((item, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/50">
                            <td className="py-2.5 pl-2 font-bold text-gray-900">{item.productName}</td>
                            <td className="py-2.5 font-mono text-gray-400">{item.sku}</td>
                            <td className="py-2.5 text-right font-mono text-slate-900">TZS {item.price.toLocaleString()}</td>
                            <td className="py-2.5 text-center font-mono font-bold">{item.qty}</td>
                            <td className="py-2.5 text-right font-mono font-bold pr-2">TZS {(item.price * item.qty).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    <div className={`p-4 rounded-xl border text-right ${
                      selectedTemplate === 'Luxury' ? 'bg-slate-100 border-slate-400' :
                      selectedTemplate === 'Classic' ? 'bg-gray-50 border-black' : 'bg-slate-50 border-gray-200'
                    }`}>
                      <span className="text-[10px] text-gray-500 block uppercase font-bold">ESTIMATED TOTAL CONSOLIDATED BUDGET:</span>
                      <strong className={`text-2xl font-mono tracking-tight block mt-1 ${
                        selectedTemplate === 'Luxury' ? 'text-slate-950' : 'text-slate-900'
                      }`}>TZS {q.grandTotal.toLocaleString()}</strong>
                    </div>

                    <div className={`p-3 rounded-lg flex items-center justify-between border border-dashed text-left ${
                      selectedTemplate === 'Luxury' ? 'bg-slate-100 border-slate-400' :
                      selectedTemplate === 'Classic' ? 'bg-gray-50 border-black' : 'bg-slate-50 border-gray-200'
                    }`}>
                      <div className="font-mono text-[9px] text-gray-600 max-w-md space-y-0.5">
                        <strong className="text-gray-900 block uppercase">VERIFIED QUOTATION QR RECORD:</strong>
                        <div>Quote No: <strong>{q.quotationNumber}</strong> | Date: <strong>{q.date}</strong> | Tier: <strong>{q.pricingType}</strong></div>
                        <div>Client: <strong>{q.clientName}</strong> | Estimated Total: <strong>TZS {q.grandTotal.toLocaleString()}</strong></div>
                        {profile?.companyStamp && <div className="font-bold text-gray-700 pt-0.5">Official Seal: "{profile.companyStamp}"</div>}
                      </div>
                      <div className="shrink-0 pl-3">
                        <QRCodeSVG 
                          value={buildQuotationQrPayload(q, profile, 'details')}
                          size={88}
                          level="L"
                          fgColor="#000000"
                          bgColor="#ffffff"
                          includeMargin={true}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          }

          return null;
        })}
      </div>

    </div>
  );
}
