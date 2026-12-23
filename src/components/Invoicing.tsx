/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { 
  FileSpreadsheet, 
  Plus, 
  TrendingUp, 
  Printer, 
  UserPlus, 
  CheckCircle, 
  Signature, 
  QrCode, 
  FileCheck, 
  FileText, 
  Layers, 
  Percent,
  Award,
  Trash2,
  Send,
  Wrench,
  X
} from 'lucide-react';
import { Invoice, Product, Customer, PDFTemplateType, InvoiceStatus } from '../types';
import { db } from '../db';
import { translations } from '../translations';
import { printElement, printCanvasToPDF, debugPrintableCanvas } from '../utils/print';
import { openQRGenerator, buildInvoiceQrPayload } from '../utils/qrUtils';
import TableColumnToggle, { TableColumnDef, useColumnVisibility } from './TableColumnToggle';
import {
  DocumentLetterhead,
  OfficialRubberStamp,
  PaymentDetailsStrip,
  DocumentSignatureRow
} from './doc/OfficialDocPrimitives';

interface InvoicingProps {
  language: 'EN' | 'SW';
  currentBranch: string;
  userEmail: string;
}

export default function Invoicing({ language, currentBranch, userEmail }: InvoicingProps) {
  const t = translations[language];

  // States
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [invoiceListFilter, setInvoiceListFilter] = useState<'all' | 'unpaid'>('all');
  const invBuilderCols: TableColumnDef[] = [
    { id: 'item', label: 'Item', pinned: true },
    { id: 'qty', label: 'Quantity', defaultVisibleMobile: true },
    { id: 'unitPrice', label: 'Unit Price', defaultVisibleMobile: false },
    { id: 'discount', label: 'Discount', defaultVisibleMobile: false },
    { id: 'total', label: 'Total', defaultVisibleMobile: true }
  ];
  const invBuilderColCtrl = useColumnVisibility('invoicing_builder', invBuilderCols);

  // WhatsApp states
  const [isWhatsAppModalOpen, setIsWhatsAppModalOpen] = useState(false);
  const [whatsappPhone, setWhatsappPhone] = useState('');
  const [whatsappFormat, setWhatsappFormat] = useState<'pdf' | 'summary'>('pdf');

  useEffect(() => {
    if (selectedInvoice) {
      setWhatsappPhone(selectedInvoice.customerDetails?.phone || '');
    }
  }, [selectedInvoice]);

  const [activeCashier, setActiveCashier] = useState(() => localStorage.getItem('SmartERP_ActiveOperator') || 'Sada Salim');
  const [activeShift, setActiveShift] = useState(() => localStorage.getItem('SmartERP_ActiveShift') || 'Morning Shift');

  useEffect(() => {
    const handleStorageChange = () => {
      setActiveCashier(localStorage.getItem('SmartERP_ActiveOperator') || 'Sada Salim');
      setActiveShift(localStorage.getItem('SmartERP_ActiveShift') || 'Morning Shift');
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  useEffect(() => {
    if (selectedInvoice) {
      const qrUrl = `${window.location.origin}/verify?type=invoice&id=${selectedInvoice.id}&ref=${selectedInvoice.refNumber}&amount=${selectedInvoice.grandTotal}&date=${selectedInvoice.invoiceDate}`;
      db.addQRLog({
        transactionId: selectedInvoice.id,
        invoiceNumber: selectedInvoice.invoiceNumber,
        type: 'invoice',
        url: qrUrl,
        generatedBy: activeCashier || userEmail || 'Invoicing Manager'
      });
    }
  }, [selectedInvoice, activeCashier, userEmail]);
  
  // Choose PDF Template
  const [selectedTemplate, setSelectedTemplate] = useState<PDFTemplateType>('Modern');

  // Printer and PDF Customizer configurations
  const [printPadding, setPrintPadding] = useState<number>(10);
  const [inkSaverMode, setInkSaverMode] = useState<boolean>(false);
  const [showPrinterDebugger, setShowPrinterDebugger] = useState<boolean>(false);

  // Customer bindings
  const [selectedCustId, setSelectedCustId] = useState('');
  
  // Items in Invoice
  const [invoiceItems, setInvoiceItems] = useState<{ product: Product; qty: number; discount: number }[]>([]);
  const [poNumber, setPoNumber] = useState('');
  const [dueDate, setDueDate] = useState('');

  // Signature PAD Simulation State
  const [custSignature, setCustSignature] = useState('');
  const [sellerSignature, setSellerSignature] = useState('');

  const loadData = () => {
    const list = db.getInvoices();
    setInvoices(list);
    setProducts(db.getProducts());
    setCustomers(db.getCustomers());

    const targetInvoiceId = localStorage.getItem('SmartERP_SelectedInvoiceId');
    if (targetInvoiceId) {
      const match = list.find((i) => i.id === targetInvoiceId);
      if (match) {
        setSelectedInvoice(match);
        setShowCreate(false);
      }
      localStorage.removeItem('SmartERP_SelectedInvoiceId');
    }
  };

  useEffect(() => {
    loadData();
    // Default system date setting
    setDueDate(new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]); // 15 days term
    const handleLiveUpdate = () => loadData();
    window.addEventListener('db-update', handleLiveUpdate);
    window.addEventListener('storage', handleLiveUpdate);
    return () => {
      window.removeEventListener('db-update', handleLiveUpdate);
      window.removeEventListener('storage', handleLiveUpdate);
    };
  }, [currentBranch]);

  // Append product to invoice builder table
  const addProductToInvoice = (pId: string) => {
    const prod = products.find((p) => p.id === pId);
    if (!prod) return;
    
    const existingIdx = invoiceItems.findIndex((i) => i.product.id === pId);
    if (existingIdx !== -1) {
      const updated = [...invoiceItems];
      updated[existingIdx].qty += 1;
      setInvoiceItems(updated);
    } else {
      setInvoiceItems([...invoiceItems, { product: prod, qty: 1, discount: 0 }]);
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCashier.trim()) {
      alert(language === 'SW' ? 'Hitilafu: Tafadhali weka jina la Muuzaji (Cashier Name / ID) kwenye ubao wa juu au badili opereta kabla ya kuandaa ankara!' : 'Error: Please specify the Cashier Name / ID on the header panel before creating an invoice!');
      return;
    }
    if (!activeShift.trim()) {
      alert(language === 'SW' ? 'Hitilafu: Tafadhali chagua Shift ya kazi kabla ya kuandaa ankara!' : 'Error: Please specify the Work Shift before creating an invoice!');
      return;
    }

    if (!selectedCustId || invoiceItems.length === 0) {
      alert('Selected Customer and at least one item are mandatory requirements!');
      return;
    }

    const customerMatch = customers.find((c) => c.id === selectedCustId);
    if (!customerMatch) return;

    const uniqueId = `inv-${Date.now()}`;
    const invoiceNumber = `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const subTotal = invoiceItems.reduce((sum, item) => sum + (item.product.sellingPrice * item.qty), 0);
    const discountItems = invoiceItems.reduce((sum, item) => sum + (item.discount * item.qty), 0);
    const finalTotal = Math.max(0, subTotal - discountItems);
    const taxAmount = Math.round(finalTotal - (finalTotal / 1.18));
    const taxableAmount = finalTotal - taxAmount;

    const uniqueVerificationHash = `VER-INV-${uniqueId.substring(4)}`;

    const newInvoice: Invoice = {
      id: uniqueId,
      invoiceNumber: invoiceNumber,
      invoiceDate: new Date().toISOString().split('T')[0],
      invoiceTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }),
      createdAt: new Date().toISOString(),
      dueDate: dueDate,
      poNumber: poNumber || 'N/A',
      refNumber: uniqueVerificationHash,
      salesperson: `${activeCashier} (${activeShift})`,
      branchId: currentBranch,
      customerId: selectedCustId,
      customerDetails: {
        fullName: customerMatch.fullName,
        companyName: customerMatch.companyName,
        tinNumber: customerMatch.tinNumber,
        vatNumber: customerMatch.vatNumber,
        regNumber: customerMatch.regNumber,
        address: customerMatch.address,
        region: customerMatch.region,
        country: customerMatch.country,
        phone: customerMatch.phone,
        email: customerMatch.email
      },
      status: 'Pending',
      items: invoiceItems.map((i) => ({
        id: i.product.id,
        productName: i.product.name,
        sku: i.product.sku,
        barcode: i.product.barcode,
        quantity: i.qty,
        unitPrice: i.product.sellingPrice,
        discount: i.discount,
        taxRate: 18,
        total: (i.product.sellingPrice - i.discount) * i.qty
      })),
      subTotal: subTotal,
      taxTotal: taxAmount,
      discountTotal: discountItems,
      grandTotal: finalTotal,
      amountPaid: 0,
      paymentMethod: 'Bank Transfer',
      customerSignature: custSignature || 'Digitally Signed - Customer Webapp',
      sellerSignature: sellerSignature || activeCashier || 'Verified - Business CFO Seal',
      verificationId: uniqueVerificationHash,
      qrCodeUrl: `${window.location.origin}/verify?type=invoice&id=${uniqueVerificationHash}&invoice=${encodeURIComponent(invoiceNumber)}&ref=${uniqueVerificationHash}&client=${encodeURIComponent(customerMatch.fullName)}&amount=${finalTotal}&date=${encodeURIComponent(new Date().toISOString().split('T')[0])}`
    };

    db.addInvoice(newInvoice, userEmail);
    
    // Clear & reload
    setInvoiceItems([]);
    setSelectedCustId('');
    setCustSignature('');
    setSellerSignature('');
    setShowCreate(false);
    loadData();
    alert(language === 'SW' ? 'Nyaraka ya Ankara Imetengenezwa!' : 'Invoice generated successfully with verified verification ID keys!');
  };

  const updateInvoiceStatusLocal = (id: string, stat: InvoiceStatus) => {
    // Determine paid amount based on status
    const inv = invoices.find((i) => i.id === id);
    if (!inv) return;
    const gTotal = inv.grandTotal;
    const amtPaid = stat === 'Paid' ? gTotal : stat === 'Partially Paid' ? Math.floor(gTotal / 2) : 0;
    
    db.updateInvoiceStatus(id, stat, amtPaid, userEmail);
    loadData();
    // Update active visual panel
    const fresh = db.getInvoices().find((i) => i.id === id);
    if (fresh) setSelectedInvoice(fresh);
  };

  const normalizeWhatsAppPhone = (raw?: string): string => {
    const digits = (raw || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('0') && digits.length >= 9) {
      return `255${digits.slice(1)}`;
    }
    return digits;
  };

  const isUnpaidInvoice = (inv: Invoice): boolean => {
    const remaining = Math.max(0, (inv.grandTotal || 0) - (inv.amountPaid || 0));
    return (
      remaining > 0 &&
      inv.status !== 'Paid' &&
      inv.status !== 'Cancelled' &&
      inv.status !== 'Refunded'
    );
  };

  const buildDebtReminderUrl = (inv: Invoice): string => {
    const bizName = db.getProfile()?.name || 'Duka OS';
    const remaining = Math.max(0, (inv.grandTotal || 0) - (inv.amountPaid || 0));
    const clientName = inv.customerDetails?.fullName || 'Mteja';
    const cleanedPhone = normalizeWhatsAppPhone(inv.customerDetails?.phone);
    const verifyLink = `${window.location.origin}/verify?type=invoice&ref=${encodeURIComponent(
      inv.refNumber || inv.id
    )}&amount=${inv.grandTotal}&date=${encodeURIComponent(inv.invoiceDate)}`;

    const msg =
      language === 'SW'
        ? `*UKUMBUSHO WA MALIPO - ${bizName}*\n\nHabari ${clientName},\nTunakukumbusha kwa heshima kuhusu salio la ankara *${inv.invoiceNumber}* (${inv.status}).\n\n• Jumla ya Ankara: TZS ${inv.grandTotal.toLocaleString()}\n• Kiasi Kilicholipwa: TZS ${(inv.amountPaid || 0).toLocaleString()}\n• *Salio Linalodaiwa: TZS ${remaining.toLocaleString()}*\n• Tarehe ya Mwisho: ${inv.dueDate}\n\nHakiki ankara hapa: ${verifyLink}\nAsante kwa kuendelea kufanya biashara nasi!`
        : `*PAYMENT REMINDER - ${bizName}*\n\nHello ${clientName},\nFriendly reminder regarding your outstanding balance for invoice *${inv.invoiceNumber}* (${inv.status}).\n\n• Invoice Total: TZS ${inv.grandTotal.toLocaleString()}\n• Paid to Date: TZS ${(inv.amountPaid || 0).toLocaleString()}\n• *Balance Due: TZS ${remaining.toLocaleString()}*\n• Due Date: ${inv.dueDate}\n\nVerify invoice: ${verifyLink}\nThank you for your business!`;

    const phoneParam = cleanedPhone ? `phone=${cleanedPhone}&` : '';
    return `https://api.whatsapp.com/send?${phoneParam}text=${encodeURIComponent(msg)}`;
  };

  const buildModalWhatsAppMessage = (inv: Invoice, format: 'pdf' | 'summary'): string => {
    const targetQR = `${window.location.origin}/verify?type=invoice&ref=${encodeURIComponent(
      inv.refNumber || inv.id
    )}&amount=${inv.grandTotal}&date=${encodeURIComponent(inv.invoiceDate)}&client=${encodeURIComponent(
      inv.customerDetails?.fullName || ''
    )}`;

    if (format === 'pdf') {
      return language === 'SW'
        ? `*ANKARA ILIYOTHIBITISHWA - ${inv.invoiceNumber}*\n\nHabari ${inv.customerDetails?.fullName || 'Mteja'},\nHapa kuna ankara yako thabiti iliyosajiliwa kielektroniki kwenye mfumo wetu wa biashara.\n\n*Kiasi:* TZS ${inv.grandTotal.toLocaleString()}\n*Tarehe ya Malipo:* ${inv.dueDate}\n\nPakua na uhakiki nyaraka yako ya PDF hapa chini:\n${targetQR}\n\nAsante kwa kufanya biashara nasi.`
        : `*OFFICIAL REGISTERED INVOICE - ${inv.invoiceNumber}*\n\nHello ${inv.customerDetails?.fullName || 'Valued Client'},\nPlease find your secure digital invoice details listed below.\n\n*Total Due:* TZS ${inv.grandTotal.toLocaleString()}\n*Due Date:* ${inv.dueDate}\n\nVerify and download your PDF statement here:\n${targetQR}\n\nThank you for choosing us!`;
    }

    const completeItemsText = inv.items
      .map((it) => `• ${it.productName || 'Item'} x${it.quantity} = TZS ${it.total.toLocaleString()}`)
      .join('\n');

    return language === 'SW'
      ? `*MUHTASARI WA ANKARA - ${inv.invoiceNumber}*\n\nMteja: ${inv.customerDetails?.fullName || 'Mteja'}\nNamba ya Simu: ${inv.customerDetails?.phone || 'Hajajaza'}\n\n*MCHANGANUO WA BIDHAA:*\n${completeItemsText}\n\n*Jumla Kuu:* TZS ${inv.grandTotal.toLocaleString()}\n*Hali Malipo:* ${inv.status}\n\nAngalia PDF kielektroniki:\n${targetQR}`
      : `*INVOICE SUMMARY - ${inv.invoiceNumber}*\n\nClient: ${inv.customerDetails?.fullName || 'Client'}\nPhone Contact: ${inv.customerDetails?.phone || 'N/A'}\n\n*ITEMS PURCHASED:*\n${completeItemsText}\n\n*Grand Total:* TZS ${inv.grandTotal.toLocaleString()}\n*Status:* ${inv.status}\n\nSecure PDF verification link:\n${targetQR}`;
  };

  const getTemplateLayoutStyles = () => {
    // Return CSS presets matching chosen style before export
    switch (selectedTemplate) {
      case 'Corporate':
        return {
          card: 'border-t-8 border-t-slate-900 bg-white font-serif tracking-normal p-8',
          headerBg: 'bg-slate-100 p-4 border border-slate-200 rounded',
          accentText: 'text-slate-900',
          tableHead: 'bg-slate-900 text-white font-bold'
        };
      case 'Executive':
        return {
          card: 'border-t-8 border-t-slate-800 bg-white font-sans p-10 shadow-md',
          headerBg: 'bg-slate-50 border-y border-slate-200 p-4',
          accentText: 'text-slate-850',
          tableHead: 'bg-slate-850 text-white font-semibold'
        };
      case 'Premium':
        return {
          card: 'border-t-8 border-t-slate-950 bg-white p-8 font-sans',
          headerBg: 'bg-slate-100 p-5 rounded-lg border border-slate-200',
          accentText: 'text-slate-900',
          tableHead: 'bg-slate-900 text-white font-bold'
        };
      case 'Retail':
        return {
          card: 'border bg-white font-mono p-4 text-xs tracking-tight',
          headerBg: 'border-b border-dashed pb-3 mb-3',
          accentText: 'text-black',
          tableHead: 'border-b font-black text-black'
        };
      case 'Minimal':
        return {
          card: 'bg-white p-10 font-sans tracking-wide border-0',
          headerBg: 'border-b border-slate-100 pb-6 mb-6',
          accentText: 'text-slate-705',
          tableHead: 'border-b border-slate-200 text-slate-800 font-extrabold'
        };
      case 'Luxury':
        return {
          card: 'border-2 border-stone-800 bg-stone-950 text-stone-100 p-10 font-serif shadow-2xl',
          headerBg: 'border border-stone-800 bg-stone-900 p-6',
          accentText: 'text-white',
          tableHead: 'bg-white text-black font-extrabold'
        };
      default: // Modern
        return {
          card: 'border bg-white rounded-xl shadow-lg font-sans p-8',
          headerBg: 'bg-slate-50 p-5 rounded-lg border border-slate-200',
          accentText: 'text-slate-950',
          tableHead: 'bg-slate-950 text-white font-bold'
        };
    }
  };

  const tStyles = getTemplateLayoutStyles();
  const profileConfig = db.getProfile();

  return (
    <div className="space-y-4">

      <div className="duka-page-header flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
            <Layers className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-lg text-slate-900 tracking-tight leading-snug">Invoices & Commercial Billing</h2>
            <p className="text-xs text-slate-500 mt-0.5">Create tax-compliant invoices, track payment status, and export verified PDF statements.</p>
          </div>
        </div>

        <button
          onClick={() => { setShowCreate(!showCreate); setSelectedInvoice(null); }}
          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2.5 rounded-lg flex items-center gap-1.5 leading-none shadow-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>New Invoice Builder</span>
        </button>
      </div>

      {/* Invoice Creator Drawer Panel */}
      {showCreate && (
        <div className="duka-card dark:bg-slate-950 p-4 sm:p-5 space-y-4 text-xs">
          <div className="flex justify-between items-center border-b border-slate-100 pb-2.5">
            <span className="font-bold text-sm text-slate-900 dark:text-white">New Invoice</span>
            <button type="button" onClick={() => setShowCreate(false)} className="text-slate-500 font-semibold hover:text-slate-900 cursor-pointer">Close</button>
          </div>

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              {/* Client Selection */}
              <div>
                <label className="font-bold text-slate-600 dark:text-slate-400">Select Customer Profile *</label>
                <select
                  value={selectedCustId}
                  onChange={(e) => setSelectedCustId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 p-2.5 rounded-lg border mt-1 font-semibold"
                  required
                >
                  <option value="">Choose registered buyer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.fullName} [TIN: {c.tinNumber || 'N/A'}]</option>
                  ))}
                </select>
              </div>

              {/* Purchase order term */}
              <div>
                <label className="font-bold text-slate-600">Buyer PO Number</label>
                <input
                  type="text"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  className="w-full bg-slate-50 border rounded-lg p-2.5 mt-1"
                  placeholder="PO-X9202"
                />
              </div>

              {/* Due Date setting */}
              <div>
                <label className="font-bold text-slate-600">Payment Due Term *</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full bg-slate-50 border rounded-lg p-2.5 mt-1 font-mono"
                  required
                />
              </div>

            </div>

            {/* Product selection rows */}
            <div className="space-y-2 border-t pt-4">
              <label className="font-bold text-slate-800 dark:text-white block uppercase text-[10px]">Add products to Billing Sheet</label>
              
              <div className="flex gap-2 max-w-sm">
                <select
                  onChange={(e) => {
                    if (e.target.value) {
                      addProductToInvoice(e.target.value);
                      e.target.value = ''; // reset
                    }
                  }}
                  className="w-full bg-slate-50 border rounded-lg p-2"
                >
                  <option value="">Select inventory SKU to insert...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name} (TZS {p.sellingPrice.toLocaleString()})</option>
                  ))}
                </select>
              </div>

              {/* Selected Items Builder Table */}
              {invoiceItems.length > 0 && (
                <div className="border rounded-xl overflow-hidden bg-slate-50/45 text-xs space-y-2 p-2">
                  <div className="flex justify-end">
                    <TableColumnToggle
                      columns={invBuilderCols}
                      visibleMap={invBuilderColCtrl.visibleMap}
                      onToggle={invBuilderColCtrl.toggleColumn}
                      onShowAll={invBuilderColCtrl.showAllColumns}
                    />
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead className="bg-slate-100 font-bold border-b">
                        <tr>
                          {invBuilderColCtrl.isVisible('item') && <th className="p-2">Item</th>}
                          {invBuilderColCtrl.isVisible('qty') && <th className="p-2 text-center">Quantity</th>}
                          {invBuilderColCtrl.isVisible('unitPrice') && <th className="p-2 text-right">Unit Price (TZS)</th>}
                          {invBuilderColCtrl.isVisible('discount') && <th className="p-2 text-right">Discount (TZS)</th>}
                          {invBuilderColCtrl.isVisible('total') && <th className="p-2 text-right">Total (TZS)</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y bg-white">
                        {invoiceItems.map((item, idx) => (
                          <tr key={item.product.id}>
                            {invBuilderColCtrl.isVisible('item') && <td className="p-2 font-bold">{item.product.name}</td>}
                            {invBuilderColCtrl.isVisible('qty') && (
                              <td className="p-2 text-center">
                                <input
                                  type="number"
                                  value={item.qty}
                                  onChange={(e) => {
                                    const updated = [...invoiceItems];
                                    updated[idx].qty = Math.max(1, Number(e.target.value));
                                    setInvoiceItems(updated);
                                  }}
                                  className="w-16 border rounded text-center p-1"
                                />
                              </td>
                            )}
                            {invBuilderColCtrl.isVisible('unitPrice') && (
                              <td className="p-2 text-right font-mono">{item.product.sellingPrice.toLocaleString()}</td>
                            )}
                            {invBuilderColCtrl.isVisible('discount') && (
                              <td className="p-2 text-right">
                                <input
                                  type="number"
                                  value={item.discount}
                                  onChange={(e) => {
                                    const updated = [...invoiceItems];
                                    updated[idx].discount = Math.max(0, Number(e.target.value));
                                    setInvoiceItems(updated);
                                  }}
                                  className="w-24 border rounded text-right p-1"
                                />
                              </td>
                            )}
                            {invBuilderColCtrl.isVisible('total') && (
                              <td className="p-2 text-right font-mono font-bold">
                                {((item.product.sellingPrice - item.discount) * item.qty).toLocaleString()}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Simulated Hand Signatures Pad */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t pt-4">
              <div>
                <label className="font-bold text-slate-600 block">Customer Digital Signature Authorized Stamp</label>
                <input
                  type="text"
                  placeholder="Draw / Type Customer Sign name (eg. 'F. D. Nyenza')"
                  value={custSignature}
                  onChange={(e) => setCustSignature(e.target.value)}
                  className="w-full bg-slate-50 border rounded-lg p-2.5 mt-1 font-serif text-sm border-dashed"
                />
              </div>

              <div>
                <label className="font-bold text-slate-600 block">Authorized Representative Signature</label>
                <input
                  type="text"
                  placeholder="Draw / Type Seller Authorized Sign (eg. 'Chief Accountant')"
                  value={sellerSignature}
                  onChange={(e) => setSellerSignature(e.target.value)}
                  className="w-full bg-slate-50 border rounded-lg p-2.5 mt-1 font-serif text-sm border-dashed"
                />
              </div>
            </div>

            <button
              type="submit"
              className="bg-slate-900 hover:bg-slate-800 text-white font-black py-2.5 px-6 rounded-lg leading-none shadow"
            >
              Sign & Commit Invoice to Ledgers
            </button>
          </form>
        </div>
      )}

      {/* Main invoices manager table & Selected PDF templates print workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        
        {/* Left column Invoice Lists - Col 4 */}
        <div className="lg:col-span-4 duka-card dark:bg-slate-950 p-4 overflow-y-auto max-h-[80vh] space-y-3">
          {(() => {
            const unpaidList = invoices.filter(isUnpaidInvoice);
            const unpaidTotal = unpaidList.reduce(
              (sum, inv) => sum + Math.max(0, (inv.grandTotal || 0) - (inv.amountPaid || 0)),
              0
            );
            const displayedInvoices = invoiceListFilter === 'unpaid' ? unpaidList : invoices;
            return (
              <>
                <div className="flex items-center justify-between pb-1">
                  <span className="font-extrabold text-[10px] text-slate-400 uppercase tracking-wider block">
                    {language === 'SW' ? 'Orodha ya Ankara & Madeni' : 'Invoiced Receivables'}
                  </span>
                  <button
                    type="button"
                    onClick={() => openQRGenerator({ type: 'invoice' })}
                    className="text-[10px] text-slate-900 dark:text-slate-100 hover:text-black font-extrabold flex items-center gap-1 cursor-pointer bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200"
                    title={language === 'SW' ? 'Tengeneza QR Code kwa Ankara' : 'Generate QR Code for Invoices'}
                  >
                    <QrCode className="h-3 w-3" />
                    <span>QR Studio</span>
                  </button>
                </div>

                {/* Quick Filter: All vs Unpaid Debt Reminders */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setInvoiceListFilter('all')}
                    className={`flex-1 py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      invoiceListFilter === 'all'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {language === 'SW' ? `Zote (${invoices.length})` : `All (${invoices.length})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInvoiceListFilter('unpaid')}
                    className={`flex-1 py-1.5 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      invoiceListFilter === 'unpaid'
                        ? 'bg-white text-slate-900 shadow-xs font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {language === 'SW' ? `Zenye Deni (${unpaidList.length})` : `Debtors (${unpaidList.length})`}
                  </button>
                </div>

                {unpaidList.length > 0 && (
                  <div className="px-3 py-2 rounded-lg bg-amber-50/80 border border-amber-200/80 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-amber-900">
                      {language === 'SW' ? 'Jumla ya Madeni:' : 'Total Unpaid:'}
                    </span>
                    <span className="font-mono font-bold text-amber-950 tabular-nums">
                      TZS {unpaidTotal.toLocaleString()}
                    </span>
                  </div>
                )}

                {displayedInvoices.length === 0 ? (
                  <p className="text-center text-xs text-slate-400 py-6">
                    {invoiceListFilter === 'unpaid'
                      ? language === 'SW'
                        ? 'Hakuna ankara yenye deni linalodaiwa sasa.'
                        : 'No unpaid invoices pending right now.'
                      : 'No bills created. Build one above or complete a register transaction.'}
                  </p>
                ) : (
                  displayedInvoices.map((inv) => {
                    const unpaid = isUnpaidInvoice(inv);
                    const balanceDue = Math.max(0, (inv.grandTotal || 0) - (inv.amountPaid || 0));
                    return (
                      <div
                        key={inv.id}
                        onClick={() => setSelectedInvoice(inv)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedInvoice(inv);
                          }
                        }}
                        className={`w-full text-left p-3 rounded-xl border flex flex-col justify-between transition-all hover:bg-slate-50/75 cursor-pointer ${
                          selectedInvoice?.id === inv.id
                            ? 'border-emerald-500 bg-emerald-50/40 ring-1 ring-emerald-500/20'
                            : 'border-slate-200/80 dark:border-slate-850'
                        }`}
                      >
                        <div className="flex justify-between w-full items-center gap-2">
                          <span className="font-bold text-xs text-slate-900 dark:text-white">{inv.invoiceNumber}</span>
                          <span className={`text-[9.5px] px-2 py-0.5 rounded-md font-bold border ${
                            inv.status === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                              : inv.status === 'Pending'
                              ? 'bg-amber-50 text-amber-800 border-amber-200/80'
                              : 'bg-slate-100 border-slate-300 text-slate-800'
                          }`}>
                            {inv.status}
                          </span>
                        </div>

                        <p className="text-[10px] text-slate-500 line-clamp-1 mt-1 font-medium">{inv.customerDetails.fullName}</p>
                        {inv.items && inv.items.length > 0 && (
                          <p className="text-[10px] text-slate-600 dark:text-slate-300 line-clamp-1 mt-0.5">
                            {inv.items.slice(0, 2).map(it => `${it.productName} x${it.quantity}`).join(', ')}
                            {inv.items.length > 2 ? ` (+${inv.items.length - 2})` : ''}
                          </p>
                        )}

                        <div className="flex justify-between items-center w-full mt-2 border-t pt-1.5 border-dashed gap-2">
                          <span className="text-[10px] text-slate-400 font-mono">
                            {inv.invoiceDate}
                            {(() => {
                              if (inv.invoiceTime) return ` • ${inv.invoiceTime}`;
                              if (inv.createdAt) {
                                const d = new Date(inv.createdAt);
                                if (!isNaN(d.getTime())) return ` • ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}`;
                              }
                              const idMatch = inv.id.match(/(?:pos|inv)-(\d{12,13})/);
                              if (idMatch) {
                                const d = new Date(Number(idMatch[1]));
                                if (!isNaN(d.getTime())) return ` • ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })}`;
                              }
                              return '';
                            })()}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {unpaid && (
                              <a
                                href={buildDebtReminderUrl(inv)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                title={language === 'SW' ? `Kumbusha deni la TZS ${balanceDue.toLocaleString()} kwa WhatsApp` : `Remind TZS ${balanceDue.toLocaleString()} balance on WhatsApp`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 text-[9px] font-extrabold"
                              >
                                <Send className="h-2.5 w-2.5" />
                                <span>{language === 'SW' ? 'Kumbusha Deni' : 'Remind'}</span>
                              </a>
                            )}
                            <span className="text-[11px] font-mono font-black text-slate-900 dark:text-slate-100">
                              TZS {(unpaid ? balanceDue : inv.grandTotal).toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            );
          })()}
        </div>

        {/* Right column template preview room - Col 8 */}
        <div className="lg:col-span-8 space-y-4">
          {selectedInvoice ? (
            <div className="space-y-4">
              
              {/* Layout controls header */}
              <div className="duka-card dark:bg-slate-900 p-3 flex flex-wrap gap-3 items-center justify-between text-xs">
                
                {/* Template Preset Selector */}
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-500">Preset Theme Layout:</span>
                  <select
                    value={selectedTemplate}
                    onChange={(e) => setSelectedTemplate(e.target.value as PDFTemplateType)}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200/90 rounded-lg px-2.5 py-1.5 font-semibold text-slate-800"
                  >
                    {['Modern', 'Corporate', 'Executive', 'Premium', 'Retail', 'Minimal', 'Luxury'].map((tType) => (
                      <option key={tType} value={tType}>{tType} Preset Layout</option>
                    ))}
                  </select>
                </div>

                {/* Status Toggle control */}
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-500">Change Status:</span>
                  <select
                    value={selectedInvoice.status}
                    onChange={(e) => updateInvoiceStatusLocal(selectedInvoice.id, e.target.value as InvoiceStatus)}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200/90 rounded-lg px-2.5 py-1.5 font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {['Draft', 'Pending', 'Sent', 'Approved', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled', 'Refunded'].map((stType) => (
                      <option key={stType} value={stType}>Mark as {stType}</option>
                    ))}
                  </select>
                </div>

                 {/* Print PDF triggers & deletion controls */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    onClick={() => printElement('printable-area-canvas', `Invoice_${selectedInvoice.invoiceNumber || selectedInvoice.id}`)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-1.5 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer text-xs shadow-2xs whitespace-nowrap"
                    title={language === 'SW' ? 'Chapa hati hii ya PDF ya kiwango cha thabiti' : 'Print this high-fidelity PDF invoice using standard driver'}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>{language === 'SW' ? 'Chapa / PDF' : 'Print / PDF'}</span>
                  </button>

                  <button
                    onClick={() => setShowPrinterDebugger(!showPrinterDebugger)}
                    className={`font-semibold py-1.5 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer text-xs border transition-colors whitespace-nowrap ${
                      showPrinterDebugger 
                        ? 'bg-slate-900 border-slate-900 text-white' 
                        : 'bg-white dark:bg-slate-800 hover:bg-slate-50 border-slate-200/90 text-slate-700 dark:text-slate-300'
                    }`}
                    title={language === 'SW' ? 'Fungua daktari wa utatuzi wa matatizo ya chapa' : 'Launch custom printer console & debug suite'}
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    <span>{language === 'SW' ? 'Marekebisho' : 'Debug Printer'}</span>
                  </button>

                  <button
                    onClick={() => setIsWhatsAppModalOpen(true)}
                    className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/90 font-semibold py-1.5 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer text-xs whitespace-nowrap"
                    title={language === 'SW' ? 'Tuma kwa mteja kupitia WhatsApp' : 'Dispatch invoice via WhatsApp'}
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>WhatsApp</span>
                  </button>

                  {isUnpaidInvoice(selectedInvoice) && (
                    <a
                      href={buildDebtReminderUrl(selectedInvoice)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200/90 font-semibold py-1.5 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer text-xs whitespace-nowrap"
                      title={language === 'SW' ? 'Tuma ukumbusho wa malipo ya deni kwa WhatsApp moja kwa moja' : 'Send 1-click payment reminder via WhatsApp'}
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{language === 'SW' ? 'Kumbusha Deni' : 'Remind Debt'}</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => openQRGenerator({ type: 'invoice', invoice: selectedInvoice })}
                    className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/90 font-semibold py-1.5 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer text-xs whitespace-nowrap"
                    title={language === 'SW' ? 'Tengeneza msimbo wa QR, stika au hati ya ukaguzi ya ankara hii' : 'Generate QR code, label sticker or audit slip for this invoice'}
                  >
                    <QrCode className="h-3.5 w-3.5 text-slate-600" />
                    <span>QR Studio</span>
                  </button>

                  <button
                    onClick={() => {
                      const msg = language === 'SW' 
                        ? 'Je, una uhakika unataka kufuta ankara hii kabisa? Kitendo hiki hakiwezi kurejeshwa!'
                        : 'Are you sure you want to permanently delete this invoice? This action is irreversible!';
                      if (window.confirm(msg)) {
                        db.deleteInvoice(selectedInvoice.id, userEmail);
                        setSelectedInvoice(null);
                        loadData();
                      }
                    }}
                    className="bg-white hover:bg-rose-50 text-rose-700 border border-rose-200/90 font-semibold py-1.5 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer text-xs whitespace-nowrap"
                    title={language === 'SW' ? 'Futa Ankara hii' : 'Delete this Invoice'}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{language === 'SW' ? 'Futa Ankara' : 'Delete Invoice'}</span>
                  </button>
                </div>
              </div>

              {/* LIVE PRINTER DIAGNOSTICS & TUNING CONSOLE PANEL */}
              {showPrinterDebugger && (() => {
                const diag = debugPrintableCanvas();
                return (
                  <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-xl p-4 mb-4 select-none animate-fade-in text-xs no-print">
                    <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2 mb-3">
                      <div className="font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2 text-sm uppercase">
                        <Wrench className="h-4 w-4 text-slate-700 dark:text-slate-300 animate-spin-slow" />
                        <span>SMART PRINTER RESOLUTION CONSOLE & DIAGNOSTICS</span>
                      </div>
                      <button 
                        onClick={() => setShowPrinterDebugger(false)} 
                        className="text-slate-600 dark:text-slate-400 hover:text-slate-900 font-bold p-1 rounded-full cursor-pointer hover:bg-slate-200/60"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                      {/* Tuner configurations */}
                      <div className="bg-white dark:bg-slate-950/40 p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                        <h4 className="font-extrabold text-slate-700 dark:text-slate-300 border-b pb-1 text-[10px] tracking-wider uppercase">1. PRINT TUNING CONTROLS</h4>
                        
                        {/* Margins tuning slider */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center font-bold text-slate-500 text-[10px]">
                            <span>CUSTOM MARGIN RESIZE:</span>
                            <span className="text-slate-900 dark:text-slate-100 font-black">{printPadding} mm</span>
                          </div>
                          <input 
                            type="range" 
                            min="0" 
                            max="25" 
                            value={printPadding} 
                            onChange={(e) => setPrintPadding(parseInt(e.target.value))} 
                            className="w-full accent-slate-900 cursor-pointer h-1.5 bg-slate-100 dark:bg-slate-800 rounded-lg"
                          />
                        </div>

                        {/* Ink conservation checkbox */}
                        <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                          <input 
                            type="checkbox" 
                            checked={inkSaverMode} 
                            onChange={(e) => setInkSaverMode(e.target.checked)} 
                            className="accent-slate-900 rounded mt-0.5" 
                          />
                          <div className="text-[10px] text-slate-600 dark:text-slate-400 leading-tight">
                            <span className="font-extrabold block text-slate-700 dark:text-slate-200">ECO INK SAVER MODE</span>
                            <span>Automatically strips heavy dark backgrounds, forcing high-contrast grayscale for printer ecology.</span>
                          </div>
                        </label>
                      </div>

                      {/* Diagnostic criteria list */}
                      <div className="bg-white dark:bg-slate-950/40 p-3 rounded-lg border border-slate-200 dark:border-slate-800 lg:col-span-2 space-y-3">
                        <h4 className="font-extrabold text-slate-700 dark:text-slate-300 border-b pb-1 text-[10px] tracking-wider uppercase">2. LIVE PRINTER COMPLIANCE CHECKLIST</h4>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] leading-relaxed">
                          <div className="flex items-start gap-1.5">
                            <span className={diag.canvasFound ? "text-slate-900 dark:text-slate-100 font-bold" : "text-slate-500 font-bold"}>
                              {diag.canvasFound ? "✓" : "✗"}
                            </span>
                            <div>
                              <span className="font-bold block">DOM Print-Canvas Presence</span>
                              <span className="text-[10px] text-slate-400">{diag.canvasFound ? "Success: #printable-area-canvas ready for spool" : "Error: Cannot resolve printing element"}</span>
                            </div>
                          </div>

                          <div className="flex items-start gap-1.5">
                            <span className="text-slate-900 dark:text-slate-100 font-bold">●</span>
                            <div>
                              <span className="font-bold block">Document Complexity Density</span>
                              <span className="text-[10px] text-slate-400">Contains {diag.elementCount} active markup vector elements</span>
                            </div>
                          </div>

                          <div className="flex items-start gap-1.5">
                            <span className={diag.hasDarkBackground ? "text-slate-700 dark:text-slate-300 font-bold" : "text-slate-900 dark:text-slate-100 font-bold"}>
                              {diag.hasDarkBackground ? "⚠" : "✓"}
                            </span>
                            <div>
                              <span className="font-bold block">Ink Volume Audit</span>
                              <span className="text-[10px] text-slate-400">{diag.hasDarkBackground ? "Alert: High ink-dump slate fields found" : "Optimized: Clean bright print balance"}</span>
                            </div>
                          </div>

                          <div className="flex items-start gap-1.5">
                            <span className="text-slate-700 dark:text-slate-300 font-bold">📄</span>
                            <div>
                              <span className="font-bold block">Expected Page Count</span>
                              <span className="text-[10px] text-slate-400">Fits inside ~{diag.estimatedPages} standard A4 printable sheets</span>
                            </div>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                          <span className="font-extrabold text-[9px] uppercase tracking-widest block text-slate-400 mb-1">RECOMMENDED REMEDIATION ACTIONS:</span>
                          <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-slate-600 dark:text-slate-300 italic">
                            {diag.recommendations.map((rec, rIdx) => (
                              <li key={`rec-${rIdx}`}>{rec}</li>
                            ))}
                            {diag.issues.map((iss, iIdx) => (
                              <li key={`iss-${iIdx}`} className="text-slate-800 dark:text-slate-200 font-semibold">{iss}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                    
                    {/* Diagnostic Actions row */}
                    <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2">
                      <span className="text-[10px] text-slate-400 italic">Verify your layout in real-time. Use 'A4 simulated bounds' to trace dimensions.</span>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => printElement('printable-area-canvas', `Invoice_${selectedInvoice.invoiceNumber || selectedInvoice.id}`)}
                          className="bg-slate-600 hover:bg-slate-700 text-white px-3 py-1.5 rounded-lg font-bold text-[10px] tracking-wider uppercase cursor-pointer"
                        >
                          Raw Spooler Test
                        </button>
                        <button 
                          onClick={() => printCanvasToPDF(`Invoice_${selectedInvoice.invoiceNumber || selectedInvoice.id}`, printPadding, inkSaverMode)}
                          className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-1.5 rounded-lg font-extrabold text-[10px] tracking-wider uppercase cursor-pointer flex items-center gap-1.5 shadow"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>Trigger PDF Rendering</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* ACTIVE RENDERED INVOICE VIEW TEMPLATE SHEET */}
              <div
                className={`bg-white text-slate-900 rounded-md border border-slate-200 shadow-lg p-6 sm:p-9 mx-auto max-w-[820px] ${
                  showPrinterDebugger ? "ring-2 ring-slate-900 border-slate-400 relative" : ""
                }`}
                id="printable-area-canvas"
                style={{
                  color: '#0f172a',
                  backgroundColor: '#ffffff',
                  ...(showPrinterDebugger ? { padding: `${printPadding}mm` } : {})
                }}
              >
                {(() => {
                  const statusTone =
                    selectedInvoice.status === 'Paid'
                      ? 'paid'
                      : selectedInvoice.status === 'Partial'
                      ? 'partial'
                      : selectedInvoice.status === 'Overdue'
                      ? 'overdue'
                      : 'pending';
                  const paidAmt = Number(selectedInvoice.amountPaid || 0);
                  const balanceDue = Math.max(0, selectedInvoice.grandTotal - paidAmt);

                  return (
                    <div className="space-y-5">
                      <DocumentLetterhead
                        profile={profileConfig}
                        documentTitle={language === 'SW' ? 'ANKARA YA KODI' : 'TAX INVOICE'}
                        documentSubtitle={language === 'SW' ? 'Risiti na Ankara Rasmi ya Biashara' : 'Official Commercial Tax Invoice'}
                        documentNumber={selectedInvoice.invoiceNumber}
                        tone="Modern"
                        metaRows={[
                          { label: language === 'SW' ? 'Tarehe' : 'Issue Date', value: selectedInvoice.invoiceDate },
                          { label: language === 'SW' ? 'Mwisho Malipo' : 'Due Date', value: selectedInvoice.dueDate },
                          { label: 'Ref', value: selectedInvoice.refNumber },
                          { label: language === 'SW' ? 'Hali' : 'Status', value: selectedInvoice.status.toUpperCase(), mono: false }
                        ]}
                      />

                      {/* Bill To & Summary Anchor */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-stretch text-[11px]">
                        <div className="sm:col-span-7 space-y-1">
                          <div className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
                            {language === 'SW' ? 'Ankara Kwa (Mnunuzi)' : 'Bill To'}
                          </div>
                          <div className="text-sm font-extrabold text-slate-900">
                            {selectedInvoice.customerDetails.fullName}
                          </div>
                          {selectedInvoice.customerDetails.companyName && (
                            <div className="font-semibold text-slate-700">
                              {selectedInvoice.customerDetails.companyName}
                            </div>
                          )}
                          <div className="text-slate-600 leading-relaxed text-[10.5px]">
                            {[selectedInvoice.customerDetails.address, selectedInvoice.customerDetails.region]
                              .filter(Boolean)
                              .join(', ') || (language === 'SW' ? 'Mteja wa Dukani' : 'Walk-in Customer')}
                          </div>
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-600 font-mono">
                            {selectedInvoice.customerDetails.phone && (
                              <span>Tel: {selectedInvoice.customerDetails.phone}</span>
                            )}
                            {selectedInvoice.customerDetails.tinNumber && (
                              <span>TIN: {selectedInvoice.customerDetails.tinNumber}</span>
                            )}
                            {selectedInvoice.customerDetails.vatNumber && (
                              <span>VRN: {selectedInvoice.customerDetails.vatNumber}</span>
                            )}
                          </div>
                          {(selectedInvoice.patientName || selectedInvoice.prescriberName || selectedInvoice.prescriptionRef) && (
                            <div className="mt-1.5 pt-1.5 border-t border-slate-200 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-slate-700">
                              {selectedInvoice.patientName && (
                                <span><strong>{language === 'SW' ? 'Mgonjwa:' : 'Patient:'}</strong> {selectedInvoice.patientName}</span>
                              )}
                              {selectedInvoice.prescriberName && (
                                <span><strong>{language === 'SW' ? 'Daktari:' : 'Prescriber:'}</strong> {selectedInvoice.prescriberName}</span>
                              )}
                              {selectedInvoice.prescriptionRef && (
                                <span className="font-mono"><strong>Rx:</strong> {selectedInvoice.prescriptionRef}</span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="sm:col-span-5 border border-slate-200 bg-slate-50/70 rounded-md p-3.5 flex flex-col justify-between">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="text-[9px] font-bold uppercase tracking-widest text-slate-500">
                                {selectedInvoice.status === 'Paid'
                                  ? (language === 'SW' ? 'Jumla Iliyolipwa' : 'Total Paid')
                                  : (language === 'SW' ? 'Kiasi Kinachodaiwa' : 'Balance Due')}
                              </div>
                              <div className="text-xl font-black font-mono tabular-nums text-slate-950 tracking-tight mt-0.5">
                                TZS {(selectedInvoice.status === 'Paid' ? selectedInvoice.grandTotal : balanceDue).toLocaleString()}
                              </div>
                            </div>
                            <OfficialRubberStamp
                              label={selectedInvoice.status}
                              subLabel={selectedInvoice.invoiceDate}
                              tone={statusTone}
                            />
                          </div>
                          <div className="text-[9.5px] text-slate-500 pt-2 mt-2 border-t border-slate-200 flex justify-between">
                            <span>{language === 'SW' ? 'Mhudumu:' : 'Prepared by:'}</span>
                            <strong className="text-slate-800">{selectedInvoice.salesperson || 'Sales Officer'}</strong>
                          </div>
                        </div>
                      </div>

                      {/* Numbered Commercial Items Table */}
                      <div className="border border-slate-300 rounded-sm overflow-hidden">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-slate-900 text-white uppercase text-[9px] font-bold tracking-wider">
                              <th className="py-2.5 px-2.5 text-center w-9">#</th>
                              <th className="py-2.5 px-3">{language === 'SW' ? 'Maelezo ya Bidhaa' : 'Item Description'}</th>
                              <th className="py-2.5 px-2.5 text-center w-14">{language === 'SW' ? 'Idadi' : 'Qty'}</th>
                              <th className="py-2.5 px-3 text-right w-28">{language === 'SW' ? 'Bei (TZS)' : 'Unit Price'}</th>
                              <th className="py-2.5 px-2.5 text-right w-24">{language === 'SW' ? 'Punguzo' : 'Discount'}</th>
                              <th className="py-2.5 px-3 text-right w-28">{language === 'SW' ? 'Jumla (TZS)' : 'Amount (TZS)'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-slate-800">
                            {selectedInvoice.items.map((it, idx) => (
                              <tr key={it.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                                <td className="py-2.5 px-2.5 text-center font-mono text-[10px] text-slate-500 tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-bold text-slate-900 leading-snug">{it.productName}</div>
                                  {(it.sku || it.barcode) && (
                                    <div className="text-[9px] text-slate-500 font-mono mt-0.5">
                                      {[it.sku ? `SKU: ${it.sku}` : '', it.barcode ? `BAR: ${it.barcode}` : '']
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </div>
                                  )}
                                  {it.dosageNote?.trim() && (
                                    <div className="text-[9.5px] font-semibold text-slate-800 mt-1 pl-2 border-l-2 border-teal-600">
                                      {language === 'SW' ? 'Matumizi (Rx):' : 'Dosage (Rx):'} {it.dosageNote.trim()}
                                    </div>
                                  )}
                                  {(it.batchNumber || it.expiryDate) && (
                                    <div className="text-[9px] font-mono text-slate-500 mt-0.5">
                                      {[it.batchNumber ? `Batch: ${it.batchNumber}` : '', it.expiryDate ? `Exp: ${it.expiryDate}` : '']
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-2.5 text-center font-mono font-bold tabular-nums">{it.quantity}</td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums">{it.unitPrice.toLocaleString()}</td>
                                <td className="py-2.5 px-2.5 text-right font-mono text-slate-600 tabular-nums">
                                  {it.discount > 0 ? `-${it.discount.toLocaleString()}` : '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-950 tabular-nums">
                                  {it.total.toLocaleString()}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Totals + Payment Instructions */}
                      <div className="totals-row print-avoid-break grid grid-cols-1 sm:grid-cols-12 gap-5 items-start pt-1">
                        <div className="sm:col-span-7 space-y-3">
                          <PaymentDetailsStrip profile={profileConfig} language={language} />
                          <div className="text-[9.5px] text-slate-500 leading-relaxed">
                            <span className="font-bold text-slate-700 block mb-0.5">
                              {language === 'SW' ? 'Masharti ya Malipo:' : 'Terms & Notes:'}
                            </span>
                            {language === 'SW'
                              ? 'Bidhaa zilizouzwa hazirudishwi baada ya siku 7 bila risiti hii halisi. Asante kwa kufanya biashara nasi.'
                              : 'Goods remain the property of the seller until paid in full. Please retain this invoice for warranty and verification.'}
                          </div>
                        </div>

                        <div className="sm:col-span-5 text-[11px] space-y-1.5">
                          <div className="flex justify-between text-slate-600">
                            <span>{language === 'SW' ? 'Jumla Ndogo' : 'Subtotal'}</span>
                            <span className="font-mono tabular-nums">TZS {selectedInvoice.subTotal.toLocaleString()}</span>
                          </div>
                          {selectedInvoice.discountTotal > 0 && (
                            <div className="flex justify-between text-slate-600">
                              <span>{language === 'SW' ? 'Punguzo' : 'Discount'}</span>
                              <span className="font-mono tabular-nums">- TZS {selectedInvoice.discountTotal.toLocaleString()}</span>
                            </div>
                          )}
                          <div className="flex justify-between text-slate-600">
                            <span>{language === 'SW' ? 'Kodi (VAT 18%)' : 'VAT (18%)'}</span>
                            <span className="font-mono tabular-nums">TZS {selectedInvoice.taxTotal.toLocaleString()}</span>
                          </div>
                          <div className="flex justify-between items-baseline border-t-2 border-b-2 border-slate-900 py-2 mt-1.5 font-black text-sm text-slate-950">
                            <span>{language === 'SW' ? 'JUMLA KUU' : 'TOTAL DUE'}</span>
                            <span className="font-mono tabular-nums">TZS {selectedInvoice.grandTotal.toLocaleString()}</span>
                          </div>
                          {paidAmt > 0 && (
                            <div className="flex justify-between text-[10.5px] text-emerald-700 font-semibold pt-0.5">
                              <span>{language === 'SW' ? 'Imelipwa' : 'Amount Paid'}</span>
                              <span className="font-mono tabular-nums">TZS {paidAmt.toLocaleString()}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Authentic Signatures & Official Circular Seal */}
                      <DocumentSignatureRow
                        profile={profileConfig}
                        preparedBy={selectedInvoice.salesperson || 'Sales Officer'}
                        customerSignature={selectedInvoice.customerSignature}
                        sellerSignature={selectedInvoice.sellerSignature}
                        dateLabel={selectedInvoice.invoiceDate}
                        language={language}
                      />

                      {/* QR Authentication Footer */}
                      <div className="qr-seal-block print-avoid-break flex items-center justify-between gap-4 pt-4 border-t border-slate-200 text-[9px] text-slate-500">
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-bold text-slate-800 uppercase tracking-wider text-[9px]">
                            {language === 'SW' ? 'Uhakiki wa Dijitali (QR)' : 'Digital Authenticity Verification'}
                          </div>
                          <div>
                            {language === 'SW'
                              ? 'Scan msimbo huu wa QR kuhakiki uhalali wa ankara hii.'
                              : 'Scan this QR code to verify this invoice record and seller details.'}
                          </div>
                          <div className="font-mono text-slate-600">
                            {selectedInvoice.invoiceNumber} · Ref: {selectedInvoice.refNumber} · {selectedInvoice.invoiceDate}
                          </div>
                        </div>
                        <div className="bg-white p-1.5 border border-slate-200 rounded-sm shrink-0">
                          <QRCodeSVG
                            value={buildInvoiceQrPayload(selectedInvoice, profileConfig, 'details')}
                            size={72}
                            level="L"
                            fgColor="#0f172a"
                            bgColor="#ffffff"
                            includeMargin={false}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-400 border border-dashed rounded-xl p-16 text-center">
              <FileSpreadsheet className="h-10 w-10 text-slate-350 mb-2" />
              <p className="font-bold text-xs uppercase text-slate-600">No Invoice Selected</p>
              <p className="text-[10px] text-slate-405 mt-1">Tap any invoice on the left list to review its PDF/Excel templates design room.</p>
            </div>
          )}
        </div>

      </div>

      {/* WhatsApp Sharing Dialog Modal */}
      {isWhatsAppModalOpen && selectedInvoice && (
        <div className="fixed inset-0 bg-slate-900/85 z-[100] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in text-xs">
          <div className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <span className="p-1.5 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-lg">
                  <Send className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="font-extrabold text-slate-900 dark:text-white uppercase tracking-tight text-[11px]">
                    {language === 'SW' ? 'Tuma Kupitia WhatsApp' : 'Dispatch via WhatsApp'}
                  </h3>
                  <p className="text-[9.5px] text-slate-400 font-medium">
                    Invoice: <strong className="font-mono text-slate-900 dark:text-slate-100">{selectedInvoice.invoiceNumber}</strong>
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsWhatsAppModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 transition-colors"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-5 space-y-4">
              
              {/* Phone target input */}
              <div className="space-y-1">
                <label className="text-[10.5px] font-black uppercase text-slate-400 tracking-wider block">
                  {language === 'SW' ? 'Nambari ya WhatsApp ya Mteja:' : 'Client WhatsApp Line:'}
                </label>
                <input
                  type="tel"
                  placeholder="e.g. 255712345678"
                  value={whatsappPhone}
                  onChange={(e) => setWhatsappPhone(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white tracking-widest focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <span className="text-[9px] text-slate-400 block leading-normal italic">
                  * Pre-seed international formats with country indices (e.g., 255 for TZ: 2557XXXXXXXX).
                </span>
              </div>

              {/* Format Select buttons */}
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
                        ? 'bg-slate-900 border-slate-900 text-white font-extrabold shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100'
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
                        ? 'bg-slate-900 border-slate-900 text-white font-extrabold shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <FileText className="h-4 w-4" />
                    <span>{language === 'SW' ? 'Muhtasari wa Maandishi' : 'Text Summary Report'}</span>
                  </button>
                </div>
              </div>

              {/* Preview block */}
              <div className="space-y-1 bg-slate-50 dark:bg-slate-900/60 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400 block pb-1 border-b border-dashed border-slate-200 dark:border-slate-800">
                  {language === 'SW' ? 'Hakiki Ujumbe Utakaotuma:' : 'Live Message Preview:'}
                </span>
                <div className="pt-2 text-[10px] text-slate-600 dark:text-slate-300 font-mono whitespace-pre-wrap leading-relaxed select-text overflow-y-auto max-h-[120px]">
                  {buildModalWhatsAppMessage(selectedInvoice, whatsappFormat)}
                </div>
              </div>

            </div>

            {/* Modal Footer actions */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsWhatsAppModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-extrabold uppercase rounded-lg tracking-wider cursor-pointer"
              >
                {language === 'SW' ? 'Ghairi' : 'Cancel'}
              </button>

              {(() => {
                const cleanedPhone = normalizeWhatsAppPhone(whatsappPhone);
                const msgText = buildModalWhatsAppMessage(selectedInvoice, whatsappFormat);
                const phoneParam = cleanedPhone ? `phone=${cleanedPhone}&` : '';
                const outboundWhatsAppUrl = `https://api.whatsapp.com/send?${phoneParam}text=${encodeURIComponent(msgText)}`;
                return (
                  <a
                    href={outboundWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsWhatsAppModalOpen(false)}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-extrabold uppercase rounded-lg flex items-center gap-1.5 tracking-wider cursor-pointer"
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

    </div>
  );
}
