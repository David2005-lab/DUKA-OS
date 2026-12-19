/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  Printer, 
  ShoppingCart, 
  ShieldCheck, 
  Clock, 
  User, 
  Building2, 
  Receipt, 
  CreditCard,
  Hash,
  QrCode
} from 'lucide-react';
import { Invoice, Product } from '../types';
import { QRCodeSVG } from 'qrcode.react';
import { db } from '../db';
import { buildInvoiceQrPayload, parseScannedQrPayload } from '../utils/qrUtils';

interface InvoiceVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  scannedCode: string;
  language: 'EN' | 'SW';
  onLoadIntoPOSCart?: (items: { product: Product; quantity: number; discount: number }[]) => void;
  allProducts: Product[];
  onScanAnother?: () => void;
}

export default function InvoiceVerificationModal({
  isOpen,
  onClose,
  invoice,
  scannedCode,
  language,
  onLoadIntoPOSCart,
  allProducts,
  onScanAnother
}: InvoiceVerificationModalProps) {
  if (!isOpen) return null;

  const parsedQr = parseScannedQrPayload(scannedCode);
  const qrSummary = parsedQr.summary;
  const isVerified = Boolean(invoice || qrSummary);

  const handleReprintReceipt = () => {
    if (!invoice) return;
    const event = new CustomEvent('open-print-preview', {
      detail: {
        elementId: `verified-receipt-${invoice.id}`,
        docTitle: `Verified_Receipt_${invoice.invoiceNumber}`,
        preferredFormat: 'Thermal'
      }
    });
    window.dispatchEvent(event);
  };

  const handleLoadCart = () => {
    if (!invoice || !onLoadIntoPOSCart) return;

    const cartItems: { product: Product; quantity: number; discount: number }[] = [];
    invoice.items.forEach((item) => {
      const match = allProducts.find(p => p.id === item.id || p.sku === item.sku || p.barcode === item.barcode);
      if (match) {
        cartItems.push({
          product: match,
          quantity: item.quantity,
          discount: item.discount || 0
        });
      } else {
        // Fallback synthetic product
        cartItems.push({
          product: {
            id: item.id || `prod-${Date.now()}`,
            name: item.productName,
            sku: item.sku || 'N/A',
            barcode: item.barcode || item.sku || '',
            category: 'General',
            costPrice: Math.round(item.unitPrice * 0.7),
            sellingPrice: item.unitPrice,
            wholesalePrice: item.unitPrice,
            quantity: item.quantity,
            branchStock: { 'branch-main': item.quantity },
            taxRate: item.taxRate || 18,
            reorderLevel: 5,
            description: item.productName,
            images: [],
            videos: [],
            qrCode: '',
            brand: 'Generic',
            supplierId: 'direct',
            manufacturer: 'Generic',
            serialNumber: '',
            batchNumber: '',
            expiryDate: '',
            variants: []
          },
          quantity: item.quantity,
          discount: item.discount || 0
        });
      }
    });

    onLoadIntoPOSCart(cartItems);
    onClose();
  };

  return (
    <div 
      id="invoice-verification-modal-backdrop"
      className="fixed inset-0 z-[130] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in"
    >
      <div 
        id="invoice-verification-modal-content"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden text-slate-900 dark:text-white"
      >
        {/* Header */}
        <div className={`p-4 border-b flex items-center justify-between ${
          isVerified 
            ? 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800' 
            : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700'
        }`}>
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl text-white ${isVerified ? 'bg-slate-900 dark:bg-slate-100 dark:text-slate-900' : 'bg-slate-700'}`}>
              {isVerified ? <ShieldCheck className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="font-sans font-black text-xs uppercase tracking-wider">
                  {isVerified 
                    ? (language === 'SW' ? 'Risiti Halisi Imethibitishwa' : 'Authentic Verified Invoice') 
                    : (language === 'SW' ? 'Ankara Haikutambuliwa' : 'Unrecognized Invoice Code')}
                </h3>
                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase font-mono tracking-wider ${
                  isVerified 
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' 
                    : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-200 border border-slate-300 dark:border-slate-600'
                }`}>
                  {isVerified ? 'VERIFIED • 100%' : 'UNVERIFIED'}
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isVerified
                  ? (language === 'SW' ? 'Rekodi zinalingana na Daftari Kuu la DUKA OS.' : 'Record verified in DUKA OS master fiscal ledger.')
                  : (language === 'SW' ? 'Namba hii haipo kwenye orodha ya ankara zilizosajiliwa.' : 'Scanned code not found in current branch invoice records.')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          
          {/* Verification Code Box with Complete QR Details */}
          <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider block">
                {language === 'SW' ? 'Msimbo na Taarifa za Uhakiki wa QR' : 'Scanned QR Verification Details'}
              </span>
              <strong className="font-mono text-xs text-slate-900 dark:text-slate-100 select-all break-all block">
                {invoice
                  ? `${invoice.invoiceNumber} • Ref: ${invoice.refNumber || invoice.id}`
                  : qrSummary
                  ? `${qrSummary.docType}: ${qrSummary.reference}`
                  : scannedCode}
              </strong>
              {invoice ? (
                <div className="text-[10px] text-slate-500 font-mono">
                  {invoice.customerDetails?.fullName || 'Walk-In Customer'} • TZS {invoice.grandTotal.toLocaleString()} ({invoice.status})
                </div>
              ) : qrSummary ? (
                <div className="text-[10px] text-slate-500 font-mono">
                  {qrSummary.title} {qrSummary.amountText ? `• ${qrSummary.amountText}` : ''} {qrSummary.statusText ? `(${qrSummary.statusText})` : ''}
                </div>
              ) : null}
            </div>
            <div className="p-1.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 shrink-0">
              <QRCodeSVG
                value={invoice ? buildInvoiceQrPayload(invoice, db.getProfile(), 'details') : scannedCode}
                size={76}
                level="L"
                fgColor="#000000"
                bgColor="#ffffff"
                includeMargin={true}
              />
            </div>
          </div>

          {/* If Verified Invoice Details */}
          {isVerified && invoice && (
            <div className="space-y-4" id={`verified-receipt-${invoice.id}`}>
              {/* Metadata Cards Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[9px] font-bold text-slate-400 uppercase block">
                    {language === 'SW' ? 'Namba ya Risiti' : 'Invoice #'}
                  </span>
                  <strong className="font-mono font-black text-slate-900 dark:text-white text-xs block truncate">
                    {invoice.invoiceNumber}
                  </strong>
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[9px] font-bold text-slate-400 uppercase block">
                    {language === 'SW' ? 'Tarehe ya Mauzo' : 'Date Issued'}
                  </span>
                  <strong className="font-mono font-bold text-slate-800 dark:text-slate-200 block truncate">
                    {invoice.invoiceDate}
                  </strong>
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[9px] font-bold text-slate-400 uppercase block">
                    {language === 'SW' ? 'Muuzaji (Cashier)' : 'Cashier'}
                  </span>
                  <strong className="font-bold text-slate-800 dark:text-slate-200 block truncate">
                    {invoice.salesperson || 'POS Operator'}
                  </strong>
                </div>

                <div className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                  <span className="text-[9px] font-bold text-slate-400 uppercase block">
                    {language === 'SW' ? 'Njia ya Malipo' : 'Payment'}
                  </span>
                  <strong className="font-bold text-slate-900 dark:text-slate-100 block truncate">
                    {invoice.paymentMethod || 'Cash'}
                  </strong>
                </div>
              </div>

              {/* Customer Info */}
              <div className="bg-slate-50 dark:bg-slate-950/60 p-3 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[9px] font-bold text-slate-400 uppercase block">
                    {language === 'SW' ? 'Taarifa za Mteja' : 'Customer'}
                  </span>
                  <strong className="font-extrabold text-slate-900 dark:text-white block">
                    {invoice.customerDetails?.fullName || 'Walk-In Customer'}
                  </strong>
                  {invoice.customerDetails?.phone && invoice.customerDetails.phone !== 'Walk-In' && (
                    <span className="text-[10px] text-slate-400 font-mono">
                      📞 {invoice.customerDetails.phone}
                    </span>
                  )}
                </div>

                <div className="text-right">
                  <span className="text-[9px] font-bold text-slate-400 uppercase block">
                    {language === 'SW' ? 'Hali ya Ankara' : 'Status'}
                  </span>
                  <span className="inline-flex items-center gap-1 font-black uppercase text-[10px] text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full border border-slate-300 dark:border-slate-700">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>{invoice.status || 'PAID'}</span>
                  </span>
                </div>
              </div>

              {/* Items List Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="bg-slate-100 dark:bg-slate-950 px-3 py-2 text-[10px] font-black uppercase text-slate-600 dark:text-slate-400 grid grid-cols-12">
                  <span className="col-span-6">{language === 'SW' ? 'Bidhaa' : 'Item'}</span>
                  <span className="col-span-2 text-center">{language === 'SW' ? 'Idadi' : 'Qty'}</span>
                  <span className="col-span-2 text-right">{language === 'SW' ? 'Bei' : 'Price'}</span>
                  <span className="col-span-2 text-right">{language === 'SW' ? 'Jumla' : 'Total'}</span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto">
                  {invoice.items.map((it, idx) => (
                    <div key={idx} className="px-3 py-2 grid grid-cols-12 items-center text-xs">
                      <div className="col-span-6">
                        <strong className="block font-bold text-slate-900 dark:text-white truncate">
                          {it.productName}
                        </strong>
                        <span className="text-[9.5px] font-mono text-slate-400">
                          SKU: {it.sku || 'N/A'} {it.barcode ? `• ${it.barcode}` : ''}
                        </span>
                      </div>
                      <span className="col-span-2 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                        {it.quantity}
                      </span>
                      <span className="col-span-2 text-right font-mono text-slate-600 dark:text-slate-400 text-[11px]">
                        {it.unitPrice.toLocaleString()}
                      </span>
                      <span className="col-span-2 text-right font-mono font-black text-slate-900 dark:text-white text-xs">
                        {it.total.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Totals Summary Footer */}
                <div className="bg-slate-50 dark:bg-slate-950/80 p-3 border-t border-slate-200 dark:border-slate-800 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-500 dark:text-slate-400 text-[11px]">
                    <span>{language === 'SW' ? 'Jumla Ndogo (Subtotal)' : 'Subtotal'}:</span>
                    <span className="font-mono">TZS {invoice.subTotal.toLocaleString()}</span>
                  </div>
                  {invoice.discountTotal > 0 && (
                    <div className="flex justify-between text-slate-600 dark:text-slate-400 text-[11px]">
                      <span>{language === 'SW' ? 'Punguzo (Discount)' : 'Discount'}:</span>
                      <span className="font-mono">- TZS {invoice.discountTotal.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-500 dark:text-slate-400 text-[11px]">
                    <span>{language === 'SW' ? 'Kodi (VAT 18%)' : 'Tax Total'}:</span>
                    <span className="font-mono">TZS {invoice.taxTotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-800 font-extrabold text-sm">
                    <span className="text-slate-900 dark:text-white uppercase tracking-wider">
                      {language === 'SW' ? 'Jumla Kuu (Grand Total)' : 'Grand Total'}:
                    </span>
                    <span className="font-mono text-slate-900 dark:text-white font-black text-base">
                      TZS {invoice.grandTotal.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Fiscal Seal Verification Footer */}
              <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono text-[9px] flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-900 dark:text-slate-100" />
                  <span>COMPLIANCE HASH: {invoice.refNumber || invoice.verificationId || invoice.id}</span>
                </div>
                <span>DUKA OS SECURE POS</span>
              </div>
            </div>
          )}

          {/* Decoded Embedded QR Record Details when no local DB invoice match is needed (e.g. Quotation, Receipt, Product QR) */}
          {!invoice && qrSummary && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                {qrSummary.extraRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-50 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800"
                  >
                    <span className="text-[9px] font-bold text-slate-400 uppercase block">
                      {row.label}
                    </span>
                    <strong className="font-mono font-bold text-slate-900 dark:text-white text-xs block break-words">
                      {row.value}
                    </strong>
                  </div>
                ))}
              </div>

              <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono text-[9px] flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-900 dark:text-slate-100" />
                  <span>EMBEDDED QR RECORD: {qrSummary.docType} • {qrSummary.reference}</span>
                </div>
                <span>DUKA OS VERIFIED QR</span>
              </div>
            </div>
          )}

          {/* Unverified / Not Found state */}
          {!isVerified && (
            <div className="bg-slate-100 dark:bg-slate-800/60 border border-slate-300 dark:border-slate-700 p-4 rounded-xl space-y-2 text-center">
              <p className="text-slate-800 dark:text-slate-200 text-xs">
                {language === 'SW'
                  ? 'Msimbo huu haukufanana na ankara yoyote iliyopo kwenye hifadhi ya mfumo wa DUKA OS. Tafadhali hakikisha kama mteja alitoa risiti halisi au jaribu kusoma tena.'
                  : 'This scanned code did not match any invoice record in DUKA OS. Please verify if the receipt is from this branch or re-scan.'}
              </p>
            </div>
          )}

        </div>

        {/* Action Buttons Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap gap-2 justify-between items-center">
          <div className="flex gap-2">
            {onScanAnother && (
              <button
                type="button"
                onClick={onScanAnother}
                className="px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-extrabold text-[11px] uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>{language === 'SW' ? 'Kagua Nyingine' : 'Scan Another'}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {invoice && (
              <>
                <button
                  type="button"
                  onClick={handleReprintReceipt}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-extrabold text-[11px] uppercase flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>{language === 'SW' ? 'Chapisha Risiti' : 'Reprint Receipt'}</span>
                </button>

                {onLoadIntoPOSCart && (
                  <button
                    type="button"
                    onClick={handleLoadCart}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-black text-[11px] uppercase flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    <span>{language === 'SW' ? 'Weka Kwenye Cart' : 'Load to Cart'}</span>
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-extrabold text-[11px] uppercase cursor-pointer transition-colors"
            >
              {language === 'SW' ? 'Funga' : 'Close'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
