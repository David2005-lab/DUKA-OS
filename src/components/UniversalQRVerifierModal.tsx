/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Universal Public & Workspace QR Receipt, Invoice, Quotation & Product Verifier
 * Powered by DEV TEK INNOVATION
 */

import React, { useState } from 'react';
import {
  ShieldCheck,
  QrCode,
  Camera,
  Upload,
  Search,
  CheckCircle2,
  AlertTriangle,
  Printer,
  Copy,
  Check,
  X,
  Sparkles,
  FileText,
  Package,
  Receipt
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Html5Qrcode } from 'html5-qrcode';
import { db } from '../db';
import { Invoice, Product, Quotation } from '../types';
import {
  parseScannedQrPayload,
  buildInvoiceQrPayload,
  buildProductQrPayload,
  buildQuotationQrPayload,
  buildReceiptQrPayload
} from '../utils/qrUtils';
import CameraBarcodeScannerModal from './CameraBarcodeScannerModal';

interface UniversalQRVerifierModalProps {
  isOpen: boolean;
  onClose: () => void;
  allProducts: Product[];
  allInvoices: Invoice[];
  language?: 'EN' | 'SW';
}

interface VerifiedDocumentView {
  isAuthentic: boolean;
  sourceLabel: string;
  docCategory: 'INVOICE' | 'POS RECEIPT' | 'QUOTATION' | 'PRODUCT' | 'CUSTOM RECORD' | 'UNVERIFIED';
  referenceCode: string;
  headline: string;
  subHeadline: string;
  amountLabel?: string;
  statusBadge: string;
  qrPayload: string;
  rows: { label: string; value: string }[];
  itemsList?: { name: string; qty: string; price: string }[];
}

export default function UniversalQRVerifierModal({
  isOpen,
  onClose,
  allProducts,
  allInvoices,
  language
}: UniversalQRVerifierModalProps) {
  const effectiveLang = language || db.getLanguage();
  const isSw = effectiveLang === 'SW';
  const [queryInput, setQueryInput] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [scanNotice, setScanNotice] = useState<{ text: string; type: 'info' | 'error' | 'success' } | null>(null);
  const [verifiedDoc, setVerifiedDoc] = useState<VerifiedDocumentView | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  if (!isOpen) return null;

  const profile = db.getProfile();
  const companyName = profile?.name || 'DUKA OS ENTERPRISE';
  const quotations: Quotation[] = db.getQuotations ? db.getQuotations() : [];
  const transactions = db.getTransactions ? db.getTransactions() : [];

  const evaluatePayloadOrCode = (rawInput: string) => {
    const cleaned = (rawInput || '').trim();
    if (!cleaned) return;

    const parsed = parseScannedQrPayload(cleaned);
    const lookupRef = (parsed.primaryCode || cleaned).trim();
    const lowerRef = lookupRef.toLowerCase();

    // 1. Check matching Commercial Invoice / POS Receipt in Invoices table
    const matchedInv = allInvoices.find(
      inv =>
        inv.invoiceNumber.toLowerCase() === lowerRef ||
        inv.id.toLowerCase() === lowerRef ||
        (inv.refNumber && inv.refNumber.toLowerCase() === lowerRef) ||
        (inv.verificationId && inv.verificationId.toLowerCase() === lowerRef) ||
        (parsed.refId && inv.id.toLowerCase() === parsed.refId.toLowerCase())
    );

    if (matchedInv) {
      const balance = Math.max(0, (matchedInv.grandTotal || 0) - (matchedInv.amountPaid || 0));
      setVerifiedDoc({
        isAuthentic: true,
        sourceLabel: 'Verified in DUKA OS Master Fiscal Ledger',
        docCategory: matchedInv.invoiceNumber.startsWith('POS-') ? 'POS RECEIPT' : 'INVOICE',
        referenceCode: matchedInv.invoiceNumber,
        headline: matchedInv.customerDetails?.fullName || 'Walk-In Customer',
        subHeadline: `Ref: ${matchedInv.refNumber || matchedInv.id} • Issued: ${matchedInv.invoiceDate}`,
        amountLabel: `TZS ${matchedInv.grandTotal.toLocaleString()}`,
        statusBadge: `${matchedInv.status.toUpperCase()} (${matchedInv.paymentMethod || 'Cash'})`,
        qrPayload: buildInvoiceQrPayload(matchedInv, profile, 'details'),
        rows: [
          { label: 'Business / Store', value: `${companyName} (TIN: ${profile?.tinNumber || '111-222-333'})` },
          { label: 'Invoice / Receipt No', value: matchedInv.invoiceNumber },
          { label: 'Reference Hash', value: matchedInv.refNumber || matchedInv.id },
          { label: 'Customer / Client', value: matchedInv.customerDetails?.fullName || 'Walk-In Customer' },
          { label: 'Customer Phone', value: matchedInv.customerDetails?.phone || 'N/A' },
          { label: 'Total Amount', value: `TZS ${matchedInv.grandTotal.toLocaleString()}` },
          {
            label: 'Paid / Balance Due',
            value: `Paid: TZS ${(matchedInv.amountPaid ?? matchedInv.grandTotal).toLocaleString()} | Due: TZS ${balance.toLocaleString()}`
          },
          { label: 'Payment Status', value: `${matchedInv.status} (${matchedInv.paymentMethod || 'Cash'})` },
          { label: 'Issued By / Cashier', value: matchedInv.salesperson || 'Authorized Operator' },
          { label: 'Issue Date', value: matchedInv.invoiceDate }
        ],
        itemsList: (matchedInv.items || []).map(it => ({
          name: it.productName,
          qty: `${it.quantity}`,
          price: `TZS ${(it.total || it.unitPrice * it.quantity).toLocaleString()}`
        }))
      });
      setScanNotice({ text: `Verified authentic record: ${matchedInv.invoiceNumber}`, type: 'success' });
      return;
    }

    // 2. Check matching POS Transaction in ledger
    type ExtendedTx = typeof transactions[number] & {
      invoiceNumber?: string;
      orderId?: string;
      grandTotal?: number;
      timestamp?: string;
      cashierName?: string;
      shiftName?: string;
    };
    const matchedTx = (transactions as ExtendedTx[]).find(
      tx =>
        (tx.invoiceNumber && tx.invoiceNumber.toLowerCase() === lowerRef) ||
        (tx.orderId && tx.orderId.toLowerCase() === lowerRef) ||
        tx.id.toLowerCase() === lowerRef
    );

    if (matchedTx) {
      const recNo = matchedTx.invoiceNumber || matchedTx.orderId || matchedTx.id;
      const totalAmt = matchedTx.grandTotal || matchedTx.amount || 0;
      setVerifiedDoc({
        isAuthentic: true,
        sourceLabel: 'Verified in DUKA OS POS Transaction Ledger',
        docCategory: 'POS RECEIPT',
        referenceCode: recNo,
        headline: matchedTx.description || 'POS Retail Sale',
        subHeadline: `Order ID: ${matchedTx.orderId || matchedTx.id} • Date: ${matchedTx.timestamp || matchedTx.date}`,
        amountLabel: `TZS ${totalAmt.toLocaleString()}`,
        statusBadge: `PAID (${matchedTx.paymentMethod || 'Cash'})`,
        qrPayload: buildReceiptQrPayload(
          {
            orderId: matchedTx.orderId || matchedTx.id,
            invoiceNumber: recNo,
            timestamp: matchedTx.timestamp || matchedTx.date,
            grandTotal: totalAmt,
            cashierName: matchedTx.cashierName || 'POS Cashier',
            shiftName: matchedTx.shiftName,
            paymentMethod: matchedTx.paymentMethod || 'Cash'
          },
          profile,
          'details'
        ),
        rows: [
          { label: 'Business / Store', value: `${companyName} (TIN: ${profile?.tinNumber || '111-222-333'})` },
          { label: 'Receipt Number', value: recNo },
          { label: 'Transaction Ref', value: matchedTx.orderId || matchedTx.id },
          { label: 'Total Paid', value: `TZS ${totalAmt.toLocaleString()}` },
          { label: 'Payment Method', value: matchedTx.paymentMethod || 'Cash' },
          { label: 'Cashier / Shift', value: `${matchedTx.cashierName || 'POS Cashier'} ${matchedTx.shiftName ? `(${matchedTx.shiftName})` : ''}` },
          { label: 'Date & Time', value: matchedTx.timestamp || matchedTx.date }
        ]
      });
      setScanNotice({ text: `Verified POS Receipt: ${recNo}`, type: 'success' });
      return;
    }

    // 3. Check matching Proforma Quotation
    const matchedQuote = quotations.find(
      q => q.quotationNumber.toLowerCase() === lowerRef || q.id.toLowerCase() === lowerRef
    );

    if (matchedQuote) {
      setVerifiedDoc({
        isAuthentic: true,
        sourceLabel: 'Verified in DUKA OS Quotation Register',
        docCategory: 'QUOTATION',
        referenceCode: matchedQuote.quotationNumber,
        headline: matchedQuote.clientName || 'Valued Client',
        subHeadline: `Pricing Tier: ${matchedQuote.pricingType.toUpperCase()} • Date: ${matchedQuote.date}`,
        amountLabel: `TZS ${matchedQuote.grandTotal.toLocaleString()}`,
        statusBadge: `VALID QUOTE (${matchedQuote.pricingType.toUpperCase()})`,
        qrPayload: buildQuotationQrPayload(matchedQuote, profile, 'details'),
        rows: [
          { label: 'Business / Store', value: `${companyName} (TIN: ${profile?.tinNumber || '111-222-333'})` },
          { label: 'Quotation Number', value: matchedQuote.quotationNumber },
          { label: 'Prepared For Client', value: matchedQuote.clientName },
          { label: 'Pricing Tier', value: matchedQuote.pricingType.toUpperCase() },
          { label: 'Estimated Budget', value: `TZS ${matchedQuote.grandTotal.toLocaleString()}` },
          { label: 'Total Quoted Items', value: `${matchedQuote.items?.length || 0} Item(s)` },
          { label: 'Date Issued', value: matchedQuote.date }
        ],
        itemsList: (matchedQuote.items || []).map(it => ({
          name: it.productName,
          qty: `${it.qty}`,
          price: `TZS ${(it.price * it.qty).toLocaleString()}`
        }))
      });
      setScanNotice({ text: `Verified Proforma Quotation: ${matchedQuote.quotationNumber}`, type: 'success' });
      return;
    }

    // 4. Check matching Product in Catalog
    const prodCode = (parsed.barcode || parsed.sku || lookupRef).toLowerCase();
    const matchedProd = allProducts.find(
      p =>
        p.sku.toLowerCase() === prodCode ||
        (p.barcode && p.barcode.toLowerCase() === prodCode) ||
        p.name.toLowerCase() === prodCode
    );

    if (matchedProd) {
      const totalStock = Object.values(matchedProd.branchStock || {}).reduce((a, b) => a + b, 0) || matchedProd.quantity || 0;
      setVerifiedDoc({
        isAuthentic: true,
        sourceLabel: 'Verified in DUKA OS Master Product Catalog',
        docCategory: 'PRODUCT',
        referenceCode: matchedProd.sku,
        headline: matchedProd.name,
        subHeadline: `Barcode: ${matchedProd.barcode || matchedProd.sku} • Category: ${matchedProd.category}`,
        amountLabel: `TZS ${matchedProd.sellingPrice.toLocaleString()}`,
        statusBadge: totalStock > 0 ? `IN STOCK (${totalStock} ${matchedProd.unit || 'pcs'})` : 'OUT OF STOCK',
        qrPayload: buildProductQrPayload(matchedProd, profile, 'details'),
        rows: [
          { label: 'Business / Store', value: companyName },
          { label: 'Product Name', value: matchedProd.name },
          { label: 'SKU Code', value: matchedProd.sku },
          { label: 'Barcode', value: matchedProd.barcode || matchedProd.sku },
          { label: 'Category & Brand', value: `${matchedProd.category}${matchedProd.brand ? ` • ${matchedProd.brand}` : ''}` },
          { label: 'Retail Selling Price', value: `TZS ${matchedProd.sellingPrice.toLocaleString()}` },
          {
            label: 'Wholesale Price',
            value: `TZS ${(matchedProd.wholesalePrice || matchedProd.sellingPrice).toLocaleString()}`
          },
          { label: 'Available Stock', value: `${totalStock} ${matchedProd.unit || 'pcs'}` }
        ]
      });
      setScanNotice({ text: `Verified Product Record: ${matchedProd.name}`, type: 'success' });
      return;
    }

    // 5. Check if the scanned QR itself contains a structured DUKA OS summary payload
    if (parsed.summary) {
      const s = parsed.summary;
      setVerifiedDoc({
        isAuthentic: true,
        sourceLabel: 'Verified from Embedded DUKA OS Digital QR Signature',
        docCategory:
          s.docType === 'INVOICE'
            ? 'INVOICE'
            : s.docType === 'POS RECEIPT'
            ? 'POS RECEIPT'
            : s.docType === 'QUOTATION'
            ? 'QUOTATION'
            : s.docType === 'PRODUCT'
            ? 'PRODUCT'
            : 'CUSTOM RECORD',
        referenceCode: s.reference,
        headline: s.title,
        subHeadline: `${s.storeText || companyName}${s.dateText ? ` • ${s.dateText}` : ''}`,
        amountLabel: s.amountText,
        statusBadge: s.statusText || 'VERIFIED QR RECORD',
        qrPayload: cleaned,
        rows: s.extraRows.length > 0 ? s.extraRows : [{ label: 'Decoded Payload', value: cleaned }]
      });
      setScanNotice({ text: `Verified Embedded DUKA OS QR Record (${s.docType})`, type: 'success' });
      return;
    }

    // 6. Unrecognized external code
    setVerifiedDoc({
      isAuthentic: false,
      sourceLabel: 'No Matching Record in Local DUKA OS Database',
      docCategory: 'UNVERIFIED',
      referenceCode: cleaned.slice(0, 48),
      headline: 'Unrecognized or External QR / Barcode',
      subHeadline: 'This code was decoded successfully but does not match an active local invoice, receipt, quotation, or product.',
      statusBadge: 'UNVERIFIED EXTERNAL CODE',
      qrPayload: cleaned,
      rows: [{ label: 'Raw Decoded Content', value: cleaned }]
    });
    setScanNotice({
      text: 'Code scanned, but no matching DUKA OS record was found in this branch database.',
      type: 'error'
    });
  };

  const padImageFileWithQuietZone = (file: File): Promise<File> => {
    return new Promise((resolve) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const pad = Math.max(48, Math.round(Math.max(img.width, img.height) * 0.15));
        const canvas = document.createElement('canvas');
        canvas.width = img.width + pad * 2;
        canvas.height = img.height + pad * 2;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, pad, pad);
        canvas.toBlob(blob => {
          if (!blob) {
            resolve(file);
            return;
          }
          resolve(new File([blob], file.name || 'qr-verify.png', { type: 'image/png' }));
        }, 'image/png');
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    });
  };

  const handleUploadQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanNotice({ text: 'Decoding QR / barcode from uploaded image...', type: 'info' });

    // 1. Native BarcodeDetector API if supported
    try {
      const NativeDetector = (window as unknown as {
        BarcodeDetector?: new (opts?: { formats: string[] }) => {
          detect: (source: ImageBitmap) => Promise<{ rawValue?: string }[]>;
        };
      }).BarcodeDetector;

      if (NativeDetector) {
        const detector = new NativeDetector({
          formats: ['qr_code', 'code_128', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_39', 'data_matrix']
        });
        const bitmap = await createImageBitmap(file);
        const res = await detector.detect(bitmap);
        if (res && res.length > 0 && res[0].rawValue) {
          setQueryInput(res[0].rawValue);
          evaluatePayloadOrCode(res[0].rawValue);
          return;
        }
      }
    } catch {
      // Fallback to Html5Qrcode below
    }

    // 2. Html5Qrcode file scan with quiet-zone padded fallback
    try {
      const scanner = new Html5Qrcode('duka-universal-verifier-file-temp', {
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        verbose: false
      });
      try {
        const decoded = await scanner.scanFile(file, false);
        scanner.clear();
        if (decoded) {
          setQueryInput(decoded);
          evaluatePayloadOrCode(decoded);
          return;
        }
      } catch {
        const padded = await padImageFileWithQuietZone(file);
        const decodedPadded = await scanner.scanFile(padded, false);
        scanner.clear();
        if (decodedPadded) {
          setQueryInput(decodedPadded);
          evaluatePayloadOrCode(decodedPadded);
          return;
        }
      }
    } catch {
      setScanNotice({
        text: 'Could not detect a clear QR code in that image. Try uploading a sharper image or use Live Camera / Reference No.',
        type: 'error'
      });
    }
  };

  const handleCopySummary = () => {
    if (!verifiedDoc) return;
    const text = [
      `DUKA OS DIGITAL VERIFICATION CERTIFICATE`,
      `Status: ${verifiedDoc.isAuthentic ? 'AUTHENTIC & VERIFIED (100%)' : 'UNVERIFIED'}`,
      `Category: ${verifiedDoc.docCategory}`,
      `Reference: ${verifiedDoc.referenceCode}`,
      ...verifiedDoc.rows.map(r => `${r.label}: ${r.value}`),
      `Powered by DEV TEK INNOVATION`
    ].join('\n');
    navigator.clipboard.writeText(text);
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handlePrintCertificate = () => {
    if (!verifiedDoc) return;
    window.dispatchEvent(
      new CustomEvent('open-print-preview', {
        detail: {
          elementId: 'duka-universal-verification-certificate',
          docTitle: `Verification_${verifiedDoc.referenceCode}`,
          preferredFormat: 'A4'
        }
      })
    );
  };

  const sampleButtons: { label: string; code: string; kind: string }[] = [
    ...(allInvoices.slice(0, 2).map(inv => ({
      label: inv.invoiceNumber,
      code: buildInvoiceQrPayload(inv, profile, 'details'),
      kind: 'Invoice'
    }))),
    ...(allProducts.slice(0, 2).map(prod => ({
      label: prod.sku,
      code: buildProductQrPayload(prod, profile, 'details'),
      kind: 'Product'
    }))),
    ...(quotations.slice(0, 1).map(q => ({
      label: q.quotationNumber,
      code: buildQuotationQrPayload(q, profile, 'details'),
      kind: 'Quote'
    })))
  ];

  return (
    <div className="fixed inset-0 z-[125] flex items-center justify-center p-3 sm:p-4 bg-slate-950/45 backdrop-blur-sm">
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden text-slate-900">
        {/* Offscreen canvas container for Html5Qrcode file scanning */}
        <div
          id="duka-universal-verifier-file-temp"
          className="fixed -left-[9999px] top-0 w-[360px] h-[360px] overflow-hidden opacity-0 pointer-events-none"
        />

        {/* Modal Header */}
        <div className="px-5 py-4 bg-slate-50/90 text-slate-900 flex items-center justify-between border-b border-slate-200/80">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm tracking-tight text-slate-900">
                  {isSw ? 'Kihakiki cha Risiti, Ankara & Bidhaa (QR)' : 'Universal QR Receipt, Invoice & Product Verifier'}
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-bold uppercase">
                  {isSw ? 'Mtandaoni & Offline' : 'Online & Offline'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isSw
                  ? 'Skani QR kodi kwa kamera, pakia picha ya QR, au ingiza namba ya risiti/ankara/SKU kuhakiki uhalali.'
                  : 'Scan any QR code via camera, upload a QR image, or enter a receipt/invoice/SKU reference to verify authenticity.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* 3 Verification Input Channels: Camera, Photo Upload, Manual Reference */}
          <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>{isSw ? 'Skani kwa Kamera' : 'Scan with Live Camera'}</span>
              </button>

              <label className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer">
                <Upload className="h-4 w-4 text-emerald-600" />
                <span>{isSw ? 'Pakia Picha ya QR / PNG' : 'Upload QR Photo / PNG'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadQrImage}
                  className="hidden"
                />
              </label>
            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                evaluatePayloadOrCode(queryInput);
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={queryInput}
                  onChange={e => setQueryInput(e.target.value)}
                  placeholder={isSw ? 'Weka Namba ya Risiti (POS-...), Ankara (INV-...), Nukuu (QT-...), SKU...' : 'Enter Receipt # (POS-...), Invoice # (INV-...), Quote # (QT-...), SKU, or paste QR text...'}
                  className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <button
                type="submit"
                disabled={!queryInput.trim()}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs cursor-pointer transition-colors"
              >
                {isSw ? 'Hakiki Sasa' : 'Verify Now'}
              </button>
            </form>

            {/* Quick One-Tap Sample Records */}
            {sampleButtons.length > 0 && (
              <div className="pt-1 flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1 mr-1">
                  <Sparkles className="h-3 w-3 text-emerald-600" />
                  <span>{isSw ? 'Majaribio ya Haraka:' : 'Quick Test Verify:'}</span>
                </span>
                {sampleButtons.map((btn, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setQueryInput(btn.label);
                      evaluatePayloadOrCode(btn.code);
                    }}
                    className="px-2 py-1 rounded-md bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-[10px] font-mono font-semibold text-slate-700 cursor-pointer transition-colors"
                  >
                    <span className="text-slate-400 mr-1">{btn.kind}:</span>
                    <span>{btn.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Scan Notice Banner */}
          {scanNotice && (
            <div
              className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-semibold ${
                scanNotice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : scanNotice.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {scanNotice.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                )}
                <span>{scanNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setScanNotice(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Verified Document Certificate View */}
          {verifiedDoc ? (
            <div
              id="duka-universal-verification-certificate"
              className={`rounded-2xl border-2 p-4 sm:p-5 space-y-4 ${
                verifiedDoc.isAuthentic
                  ? 'bg-white border-emerald-500/70 shadow-sm'
                  : 'bg-slate-50 border-rose-200'
              }`}
            >
              {/* Top Certificate Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div className="flex items-start gap-3">
                  <div
                    className={`p-2.5 rounded-xl text-white shrink-0 ${
                      verifiedDoc.isAuthentic ? 'bg-emerald-600' : 'bg-rose-600'
                    }`}
                  >
                    {verifiedDoc.docCategory === 'PRODUCT' ? (
                      <Package className="h-5 w-5" />
                    ) : verifiedDoc.docCategory === 'POS RECEIPT' ? (
                      <Receipt className="h-5 w-5" />
                    ) : (
                      <FileText className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-mono font-bold text-[10px] uppercase">
                        {verifiedDoc.docCategory}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold text-[10px] uppercase ${
                          verifiedDoc.isAuthentic
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {verifiedDoc.isAuthentic ? '✓ AUTHENTIC • 100% VERIFIED' : 'UNVERIFIED'}
                      </span>
                    </div>
                    <h4 className="font-bold text-base text-slate-900 mt-1">{verifiedDoc.headline}</h4>
                    <p className="text-[11px] text-slate-500 font-mono">{verifiedDoc.subHeadline}</p>
                  </div>
                </div>

                {/* High-contrast Scannable Verification QR */}
                <div className="flex items-center gap-3 self-end sm:self-center">
                  {verifiedDoc.amountLabel && (
                    <div className="text-right">
                      <span className="text-[9px] font-bold uppercase text-slate-400 block">
                        {verifiedDoc.docCategory === 'PRODUCT' ? 'Unit Price' : 'Verified Total'}
                      </span>
                      <strong className="font-mono font-black text-sm text-slate-900">
                        {verifiedDoc.amountLabel}
                      </strong>
                      <span className="block text-[9px] font-bold text-slate-500 uppercase">
                        {verifiedDoc.statusBadge}
                      </span>
                    </div>
                  )}
                  <div className="p-1.5 bg-white rounded-xl border border-slate-200 shadow-2xs shrink-0">
                    <QRCodeSVG
                      value={verifiedDoc.qrPayload}
                      size={96}
                      level="L"
                      fgColor="#000000"
                      bgColor="#ffffff"
                      includeMargin={true}
                    />
                  </div>
                </div>
              </div>

              {/* Structured Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {verifiedDoc.rows.map((row, idx) => (
                  <div
                    key={idx}
                    className="bg-slate-50 p-2.5 rounded-xl border border-slate-200/80 flex flex-col justify-between"
                  >
                    <span className="text-[9.5px] font-bold uppercase text-slate-400 tracking-wider">
                      {row.label}
                    </span>
                    <strong className="font-mono text-xs text-slate-900 mt-0.5 break-words">
                      {row.value}
                    </strong>
                  </div>
                ))}
              </div>

              {/* Line Items Table if present */}
              {verifiedDoc.itemsList && verifiedDoc.itemsList.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-slate-100 px-3 py-2 text-[10px] font-bold uppercase text-slate-600 grid grid-cols-12">
                    <span className="col-span-7">Item Description</span>
                    <span className="col-span-2 text-center">Qty</span>
                    <span className="col-span-3 text-right">Amount</span>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-36 overflow-y-auto">
                    {verifiedDoc.itemsList.map((item, i) => (
                      <div key={i} className="px-3 py-2 grid grid-cols-12 text-xs font-mono">
                        <span className="col-span-7 font-sans font-semibold text-slate-800 truncate">
                          {item.name}
                        </span>
                        <span className="col-span-2 text-center text-slate-600">{item.qty}</span>
                        <span className="col-span-3 text-right font-bold text-slate-900">{item.price}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Certificate Seal Footer */}
              <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-emerald-900 font-mono text-[10px] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>{verifiedDoc.sourceLabel}</span>
                </div>
                <span className="font-bold">POWERED BY DEV TEK INNOVATION</span>
              </div>
            </div>
          ) : (
            <div className="p-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 text-center space-y-2">
              <div className="h-12 w-12 rounded-2xl bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center mx-auto shadow-2xs">
                <QrCode className="h-6 w-6" />
              </div>
              <h4 className="font-bold text-sm text-slate-800">
                {isSw ? 'Tayari Kuhakiki QR Kodi au Risiti Yoyote ya DUKA OS' : 'Ready to Verify Any DUKA OS QR Code or Receipt'}
              </h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                {isSw
                  ? <>Bonyeza <strong>Skani kwa Kamera</strong> kuchanganua risiti au lebo ya bidhaa, <strong>Pakia Picha ya QR</strong>, au bonyeza moja ya vitufe vya <strong>Majaribio ya Haraka</strong> hapo juu.</>
                  : <>Click <strong>Scan with Live Camera</strong> to scan a printed receipt or product tag, <strong>Upload QR Photo / PNG</strong> to verify a downloaded QR image, or click one of the <strong>Quick Test Verify</strong> buttons above.</>}
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            DUKA OS Fiscal &amp; Product Authenticator • DEV TEK INNOVATION
          </span>
          <div className="flex items-center gap-2">
            {verifiedDoc && (
              <>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {copiedSummary ? <Check className="h-3.5 w-3.5 text-slate-900" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedSummary ? (isSw ? 'Imenakiliwa!' : 'Copied!') : (isSw ? 'Nakili Maelezo' : 'Copy Details')}</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintCertificate}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>{isSw ? 'Chapa Cheti' : 'Print Certificate'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
            >
              {isSw ? 'Funga' : 'Close'}
            </button>
          </div>
        </div>
      </div>

      {/* Live Camera QR & Barcode Scanner Modal */}
      <CameraBarcodeScannerModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onScan={decoded => {
          setCameraOpen(false);
          setQueryInput(decoded);
          evaluatePayloadOrCode(decoded);
        }}
        title={isSw ? 'Hakiki Risiti, Ankara, Nukuu au Bidhaa (QR)' : 'Verify Any Receipt, Invoice, Quotation or Product QR'}
        subtitle={isSw ? 'Elekeza QR kodi au barcode ndani ya fremu ya mraba' : 'Align QR code or barcode inside the square frame'}
        language={effectiveLang}
        mode="all"
        suggestedItems={sampleButtons.map(s => ({ label: s.label, code: s.code }))}
      />
    </div>
  );
}
