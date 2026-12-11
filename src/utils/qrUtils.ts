/**
 * QR Code & Label Generation Utilities
 * Provides helpers for building high-contrast, fast-scanning, detail-complete QR payloads
 * for Products, Invoices, POS Receipts, and Quotations, as well as opening
 * the QR Studio modal, exporting PNG/SVG with proper quiet zones, copying, sharing, and printing.
 */

import { Product, Invoice, BusinessConfig } from '../types';

export type QRTargetType = 'product' | 'invoice' | 'custom';

export interface QRGeneratorEventDetail {
  type?: QRTargetType;
  product?: Product;
  invoice?: Invoice;
  customCode?: string;
  customTitle?: string;
}

const OPEN_QR_MODAL_EVENT = 'duka-open-qr-studio';

const PUBLIC_QR_ORIGIN = 'https://duka-os-v6bh.onrender.com';

function getPublicQrOrigin(): string {
  if (typeof window === 'undefined') return PUBLIC_QR_ORIGIN;
  const host = window.location.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('ais-dev-') ||
    host.startsWith('ais-pre-')
  ) {
    return PUBLIC_QR_ORIGIN;
  }
  return window.location.origin;
}

/**
 * Build a fast-scanning, detail-complete QR payload for an Inventory Product.
 * Kept compact (~110-140 chars) so QR modules remain large and scan instantly on any camera.
 */
export function buildProductQrPayload(
  product: Product,
  profile?: BusinessConfig | null,
  currentBranch: string = 'branch-main',
  mode: 'details' | 'url' | 'json' | 'barcode' | 'sku' = 'details'
): string {
  const company = (profile?.name || 'Duka OS').slice(0, 28);
  const barcode = product.barcode || product.sku;
  const stock = product.branchStock?.[currentBranch] ?? product.quantity ?? 0;
  const unit = product.unit || 'pcs';
  const wholesale = product.wholesalePrice || product.sellingPrice;
  const origin = getPublicQrOrigin();

  if (mode === 'barcode') {
    return barcode;
  }
  if (mode === 'sku') {
    return product.sku;
  }
  if (mode === 'json') {
    return JSON.stringify({
      type: 'PRODUCT',
      store: company,
      name: product.name,
      sku: product.sku,
      barcode,
      category: product.category || 'General',
      price: product.sellingPrice,
      wholesale,
      stock: `${stock} ${unit}`
    });
  }
  if (mode === 'url') {
    const params = new URLSearchParams({
      type: 'product',
      ref: product.sku,
      barcode,
      client: product.name.slice(0, 40),
      amount: String(product.sellingPrice),
      wholesale: String(wholesale),
      date: product.category || 'General',
      stock: `${stock} ${unit}`,
      company
    });
    return `${origin}/verify?${params.toString()}`;
  }

  // Default 'details': Compact, high-contrast human-readable product card (scans instantly)
  return (
    `DUKA OS PRODUCT\n` +
    `ITEM: ${product.name}\n` +
    `SKU: ${product.sku} | BAR: ${barcode}\n` +
    `PRICE: TZS ${product.sellingPrice.toLocaleString()}\n` +
    `W/SALE: TZS ${wholesale.toLocaleString()}\n` +
    `STOCK: ${stock} ${unit} | CAT: ${product.category || 'General'}\n` +
    `STORE: ${company}`
  );
}

/**
 * Build a fast-scanning, detail-complete QR payload for a Commercial Invoice.
 * Kept compact (~130-165 chars) so QR modules remain large and scan instantly on any camera.
 */
export function buildInvoiceQrPayload(
  invoice: Invoice,
  profile?: BusinessConfig | null,
  mode: 'details' | 'verifyUrl' | 'tra' | 'id' = 'details'
): string {
  const company = (profile?.name || 'Duka OS').slice(0, 28);
  const tin = profile?.tinNumber || '111-222-333';
  const origin = getPublicQrOrigin();
  const clientName = (invoice.customerDetails?.fullName || 'Walk-In Customer').slice(0, 32);
  const clientPhone = invoice.customerDetails?.phone || '';
  const itemsList = (invoice.items || [])
    .slice(0, 3)
    .map(i => `${i.quantity}x ${i.productName.slice(0, 18)}`)
    .join(', ');
  const balanceDue = Math.max(0, (invoice.grandTotal || 0) - (invoice.amountPaid || 0));

  if (mode === 'id') {
    return invoice.invoiceNumber;
  }

  if (mode === 'tra') {
    return (
      `TIN:${tin}|INV:${invoice.invoiceNumber}|CLIENT:${clientName}` +
      `|TOTAL:TZS ${invoice.grandTotal.toLocaleString()}|STATUS:${invoice.status}` +
      `|DATE:${invoice.invoiceDate}`
    );
  }

  if (mode === 'verifyUrl') {
    const params = new URLSearchParams({
      type: 'invoice',
      invoice: invoice.invoiceNumber,
      ref: invoice.refNumber || invoice.id,
      client: clientName,
      amount: String(invoice.grandTotal || 0),
      status: invoice.status || 'Paid',
      date: invoice.invoiceDate || '',
      items: String((invoice.items || []).length),
      company
    });
    return `${origin}/verify?${params.toString()}`;
  }

  // Default 'details': Compact, high-contrast human-readable invoice summary
  return (
    `DUKA OS INVOICE\n` +
    `INV: ${invoice.invoiceNumber} | REF: ${invoice.refNumber || invoice.id}\n` +
    `CLIENT: ${clientName}${clientPhone && clientPhone !== 'Walk-In' ? ` (${clientPhone})` : ''}\n` +
    `ITEMS (${(invoice.items || []).length}): ${itemsList || 'Sale Items'}\n` +
    `TOTAL: TZS ${(invoice.grandTotal || 0).toLocaleString()} (${invoice.status})\n` +
    (balanceDue > 0 ? `BAL DUE: TZS ${balanceDue.toLocaleString()}\n` : '') +
    `DATE: ${invoice.invoiceDate} | STORE: ${company}`
  );
}

/**
 * Build a fast-scanning, detail-complete QR payload for a POS Sales Receipt.
 */
export function buildReceiptQrPayload(
  receipt: {
    orderId?: string;
    id?: string;
    invoiceNumber: string;
    timestamp: string;
    grandTotal: number;
    cashierName?: string;
    shiftName?: string;
    customerName?: string;
    paymentMethod?: string;
    items?: { name?: string; productName?: string; quantity: number; price?: number; unitPrice?: number }[];
  },
  profile?: BusinessConfig | null,
  mode: 'details' | 'verifyUrl' = 'details'
): string {
  const company = (profile?.name || 'Duka OS').slice(0, 28);
  const origin = getPublicQrOrigin();
  const orderRef = receipt.orderId || receipt.id || receipt.invoiceNumber;
  const cashier = receipt.cashierName || 'POS Cashier';
  const customer = receipt.customerName || 'Walk-In Customer';
  const method = receipt.paymentMethod || 'Cash';
  const itemsSummary = (receipt.items || [])
    .slice(0, 3)
    .map(it => `${it.quantity}x ${(it.name || it.productName || 'Item').slice(0, 18)}`)
    .join(', ');

  if (mode === 'verifyUrl') {
    const params = new URLSearchParams({
      type: 'receipt',
      invoice: receipt.invoiceNumber,
      ref: orderRef,
      client: customer,
      amount: String(receipt.grandTotal || 0),
      method,
      date: receipt.timestamp,
      cashier,
      company
    });
    return `${origin}/verify?${params.toString()}`;
  }

  return (
    `DUKA OS POS RECEIPT\n` +
    `RECEIPT: ${receipt.invoiceNumber} | REF: ${orderRef}\n` +
    `CLIENT: ${customer}\n` +
    (itemsSummary ? `ITEMS: ${itemsSummary}\n` : '') +
    `PAID: TZS ${(receipt.grandTotal || 0).toLocaleString()} (${method})\n` +
    `CASHIER: ${cashier}\n` +
    `DATE: ${receipt.timestamp} | STORE: ${company}`
  );
}

/**
 * Build a fast-scanning, detail-complete QR payload for a Proforma Quotation.
 */
export function buildQuotationQrPayload(
  quotation: {
    id?: string;
    quotationNumber: string;
    clientName: string;
    date: string;
    pricingType: string;
    grandTotal: number;
    salesperson?: string;
    items?: { productName?: string; name?: string; qty?: number; quantity?: number; price?: number }[];
  },
  profile?: BusinessConfig | null,
  mode: 'details' | 'verifyUrl' = 'details'
): string {
  const company = (profile?.name || 'Duka OS').slice(0, 28);
  const origin = getPublicQrOrigin();
  const client = (quotation.clientName || 'Valued Client').slice(0, 32);
  const itemsList = (quotation.items || [])
    .slice(0, 3)
    .map(it => `${it.qty ?? it.quantity ?? 1}x ${(it.productName || it.name || 'Item').slice(0, 18)}`)
    .join(', ');

  if (mode === 'verifyUrl') {
    const params = new URLSearchParams({
      type: 'quotation',
      ref: quotation.quotationNumber,
      client,
      amount: String(quotation.grandTotal || 0),
      date: quotation.date,
      tier: quotation.pricingType || 'Retail',
      items: String((quotation.items || []).length),
      company
    });
    return `${origin}/verify?${params.toString()}`;
  }

  return (
    `DUKA OS QUOTATION\n` +
    `QUOTE: ${quotation.quotationNumber}\n` +
    `CLIENT: ${client}\n` +
    `TIER: ${(quotation.pricingType || 'Retail').toUpperCase()} | ITEMS (${(quotation.items || []).length}): ${itemsList || 'Catalog'}\n` +
    `TOTAL: TZS ${(quotation.grandTotal || 0).toLocaleString()}\n` +
    `DATE: ${quotation.date} | STORE: ${company}`
  );
}

export interface ParsedQrSummary {
  docType: string;
  reference: string;
  title: string;
  client?: string;
  amountText?: string;
  statusText?: string;
  itemsText?: string;
  dateText?: string;
  cashierText?: string;
  storeText?: string;
  extraRows: { label: string; value: string }[];
}

/**
 * Parse any scanned QR code payload (compact details card, URL, JSON, TRA pipe format, or raw code)
 * into structured identifiers AND a full display summary so POS, Inventory, and Verification modals
 * can recognize and display every DUKA OS QR code.
 */
export function parseScannedQrPayload(rawText: string): {
  kind: 'invoice' | 'receipt' | 'quotation' | 'product' | 'custom' | 'raw';
  primaryCode: string;
  sku?: string;
  barcode?: string;
  invoiceNumber?: string;
  refId?: string;
  summary?: ParsedQrSummary;
} {
  const text = (rawText || '').trim();
  if (!text) return { kind: 'raw', primaryCode: '' };

  // Helper to read a key from multi-line text
  const extractField = (pattern: RegExp): string | undefined => {
    const m = text.match(pattern);
    return m && m[1] ? m[1].trim() : undefined;
  };

  // 1. Check if JSON payload
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const parsed = JSON.parse(text);
      if (parsed.sku || parsed.barcode || parsed.type === 'PRODUCT') {
        return {
          kind: 'product',
          primaryCode: parsed.barcode || parsed.sku,
          sku: parsed.sku,
          barcode: parsed.barcode,
          summary: {
            docType: 'Verified Product QR',
            reference: parsed.sku || parsed.barcode || 'PRODUCT',
            title: parsed.name || 'Inventory Product',
            amountText: parsed.price ? `TZS ${Number(parsed.price).toLocaleString()}` : undefined,
            storeText: parsed.store,
            extraRows: [
              { label: 'Product Name', value: parsed.name || 'N/A' },
              { label: 'SKU / Barcode', value: `${parsed.sku || 'N/A'} / ${parsed.barcode || 'N/A'}` },
              { label: 'Retail Price', value: parsed.price ? `TZS ${Number(parsed.price).toLocaleString()}` : 'N/A' },
              { label: 'Category', value: parsed.category || 'General' },
              { label: 'Stock', value: String(parsed.stock || 'Available') }
            ]
          }
        };
      }
    } catch {
      // fall through
    }
  }

  // 2. Check if DUKA OS PRODUCT multi-line format
  if (
    text.includes('DUKA OS PRODUCT') ||
    text.includes('DUKA OS VERIFIED PRODUCT') ||
    (text.includes('SKU:') && (text.includes('BAR:') || text.includes('Barcode:')))
  ) {
    const itemName = extractField(/^(?:ITEM|Product):\s*(.+)$/m) || 'Verified Product';
    const skuLine = extractField(/^SKU:\s*([^|\n]+)/m);
    const barLine = extractField(/(?:BAR|Barcode):\s*([^\n|]+)/m);
    const priceLine = extractField(/^(?:PRICE|Retail Price):\s*(.+)$/m);
    const wsaleLine = extractField(/^(?:W\/SALE|Wholesale Price):\s*(.+)$/m);
    const stockLine = extractField(/^(?:STOCK|Stock):\s*([^|\n]+)/m);
    const catLine = extractField(/(?:CAT|Category):\s*([^\n|]+)/m);
    const storeLine = extractField(/^(?:STORE|Store):\s*(.+)$/m);

    return {
      kind: 'product',
      primaryCode: barLine || skuLine || text,
      sku: skuLine,
      barcode: barLine || skuLine,
      summary: {
        docType: 'Verified Product QR',
        reference: skuLine || barLine || 'PRODUCT',
        title: itemName,
        amountText: priceLine,
        statusText: stockLine ? `Stock: ${stockLine}` : 'In Catalog',
        storeText: storeLine,
        extraRows: [
          { label: 'Product Name', value: itemName },
          { label: 'SKU', value: skuLine || 'N/A' },
          { label: 'Barcode', value: barLine || skuLine || 'N/A' },
          ...(priceLine ? [{ label: 'Retail Price', value: priceLine }] : []),
          ...(wsaleLine ? [{ label: 'Wholesale Price', value: wsaleLine }] : []),
          ...(stockLine ? [{ label: 'Available Stock', value: stockLine }] : []),
          ...(catLine ? [{ label: 'Category', value: catLine }] : []),
          ...(storeLine ? [{ label: 'Store', value: storeLine }] : [])
        ]
      }
    };
  }

  // 3. Check if DUKA OS INVOICE / POS RECEIPT / QUOTATION multi-line format
  if (
    text.includes('DUKA OS INVOICE') ||
    text.includes('DUKA OS COMMERCIAL INVOICE') ||
    text.includes('DUKA OS POS RECEIPT') ||
    text.includes('DUKA OS POS SALES RECEIPT') ||
    text.includes('DUKA OS QUOTATION') ||
    text.includes('DUKA OS PROFORMA QUOTATION') ||
    text.includes('INV:') ||
    text.includes('RECEIPT:') ||
    text.includes('QUOTE:')
  ) {
    const isReceipt = text.includes('RECEIPT');
    const isQuote = text.includes('QUOTATION') || text.includes('QUOTE:');

    // Also support TRA pipe format TIN:...|INV:...|...
    if (text.includes('|INV:')) {
      const parts = Object.fromEntries(
        text.split('|').map(p => {
          const idx = p.indexOf(':');
          return idx > -1 ? [p.slice(0, idx).trim(), p.slice(idx + 1).trim()] : [p, ''];
        })
      );
      const invNo = parts.INV || text;
      return {
        kind: 'invoice',
        primaryCode: invNo,
        invoiceNumber: invNo,
        refId: parts.REF || invNo,
        summary: {
          docType: 'TRA Fiscal Invoice QR',
          reference: invNo,
          title: `Invoice ${invNo}`,
          client: parts.CLIENT,
          amountText: parts.TOTAL || (parts.AMT ? `TZS ${Number(parts.AMT).toLocaleString()}` : undefined),
          statusText: parts.STATUS || 'VERIFIED',
          dateText: parts.DATE,
          extraRows: Object.entries(parts).map(([k, v]) => ({ label: k, value: String(v) }))
        }
      };
    }

    const invNo =
      extractField(/^(?:INV|Invoice No|RECEIPT|Receipt No|QUOTE|Quotation No):\s*([^|\n]+)/m) || text.split('\n')[0];
    const refId = extractField(/(?:REF|Ref ID|Order Ref):\s*([^\n|]+)/m) || invNo;
    const client = extractField(/^(?:CLIENT|Customer|Prepared For):\s*(.+)$/m) || 'Walk-In Customer';
    const items = extractField(/^ITEMS[^:]*:\s*(.+)$/m);
    const total = extractField(/^(?:TOTAL|PAID|Grand Total|Total Paid|Estimated Total):\s*(.+)$/m);
    const balDue = extractField(/^(?:BAL DUE|Balance):\s*(.+)$/m);
    const cashier = extractField(/^(?:CASHIER|Cashier|Served By|Prepared By):\s*(.+)$/m);
    const tier = extractField(/^TIER:\s*([^|\n]+)/m);
    const dateLine = extractField(/^(?:DATE|Date):\s*([^|\n]+)/m);
    const storeLine = extractField(/(?:STORE|Store|Business):\s*([^\n|]+)/m);

    return {
      kind: isQuote ? 'quotation' : isReceipt ? 'receipt' : 'invoice',
      primaryCode: invNo,
      invoiceNumber: invNo,
      refId,
      summary: {
        docType: isQuote ? 'Proforma Quotation' : isReceipt ? 'POS Sales Receipt' : 'Commercial Invoice',
        reference: invNo,
        title: `${isQuote ? 'Quotation' : isReceipt ? 'Receipt' : 'Invoice'} ${invNo}`,
        client,
        amountText: total,
        statusText: isQuote ? (tier || 'QUOTATION') : isReceipt ? 'PAID' : 'VERIFIED',
        itemsText: items,
        dateText: dateLine,
        cashierText: cashier,
        storeText: storeLine,
        extraRows: [
          { label: isQuote ? 'Quotation No' : isReceipt ? 'Receipt No' : 'Invoice No', value: invNo },
          ...(refId && refId !== invNo ? [{ label: 'Reference ID', value: refId }] : []),
          { label: 'Customer / Client', value: client },
          ...(items ? [{ label: 'Items', value: items }] : []),
          ...(total ? [{ label: 'Total Amount', value: total }] : []),
          ...(balDue ? [{ label: 'Balance Due', value: balDue }] : []),
          ...(tier ? [{ label: 'Pricing Tier', value: tier }] : []),
          ...(cashier ? [{ label: 'Cashier / Staff', value: cashier }] : []),
          ...(dateLine ? [{ label: 'Date', value: dateLine }] : []),
          ...(storeLine ? [{ label: 'Business / Store', value: storeLine }] : [])
        ]
      }
    };
  }

  // 4. Check if DUKA OS Custom Business QR
  if (text.includes('DUKA OS BUSINESS QR')) {
    const storeLine = extractField(/^(?:Store|Business):\s*(.+)$/m);
    const titleLine = extractField(/^Title:\s*(.+)$/m) || 'Business QR';
    const detailsLine = extractField(/^Details:\s*(.+)$/m) || text;
    const dateLine = extractField(/^Date:\s*(.+)$/m);
    return {
      kind: 'custom',
      primaryCode: detailsLine,
      summary: {
        docType: 'Verified Business QR',
        reference: titleLine,
        title: titleLine,
        storeText: storeLine,
        dateText: dateLine,
        extraRows: [
          ...(storeLine ? [{ label: 'Business Name', value: storeLine }] : []),
          { label: 'Title', value: titleLine },
          { label: 'Details', value: detailsLine },
          ...(dateLine ? [{ label: 'Date', value: dateLine }] : [])
        ]
      }
    };
  }

  // 5. Check if URL containing query params
  if (text.includes('/verify') || text.includes('?')) {
    try {
      const urlLine = text.split('\n').find(l => l.includes('http') || l.includes('/verify')) || text;
      const cleanUrl = urlLine.replace(/^Verify:\s*/i, '').trim();
      const urlObj = new URL(cleanUrl.startsWith('http') ? cleanUrl : `https://dukaos.local/${cleanUrl.replace(/^\//, '')}`);
      const type = urlObj.searchParams.get('type');
      const invoice = urlObj.searchParams.get('invoice') || urlObj.searchParams.get('verify') || undefined;
      const ref = urlObj.searchParams.get('ref') || undefined;
      const id = urlObj.searchParams.get('id') || undefined;
      const barcode = urlObj.searchParams.get('barcode') || undefined;
      const product = urlObj.searchParams.get('product') || undefined;
      const client = urlObj.searchParams.get('client') || urlObj.searchParams.get('customer') || undefined;
      const amount = urlObj.searchParams.get('amount') || urlObj.searchParams.get('total') || undefined;
      const status = urlObj.searchParams.get('status') || urlObj.searchParams.get('tier') || undefined;
      const date = urlObj.searchParams.get('date') || undefined;
      const company = urlObj.searchParams.get('company') || undefined;
      const stock = urlObj.searchParams.get('stock') || undefined;

      const extraRows: { label: string; value: string }[] = [];
      if (company) extraRows.push({ label: 'Business / Store', value: company });
      if (invoice || ref) extraRows.push({ label: 'Reference / Code', value: invoice || ref || '' });
      if (client) extraRows.push({ label: type === 'product' ? 'Product Name' : 'Customer', value: client });
      if (amount) extraRows.push({ label: type === 'product' ? 'Price' : 'Amount', value: `TZS ${Number(amount).toLocaleString()}` });
      if (stock) extraRows.push({ label: 'Stock', value: stock });
      if (status) extraRows.push({ label: 'Status', value: status });
      if (date) extraRows.push({ label: type === 'product' ? 'Category' : 'Date', value: date });

      if (type === 'product' || product) {
        return {
          kind: 'product',
          primaryCode: barcode || ref || product || id || text,
          sku: ref || product,
          barcode: barcode || ref,
          summary: {
            docType: 'Verified Product QR',
            reference: ref || barcode || 'PRODUCT',
            title: client || 'Inventory Product',
            amountText: amount ? `TZS ${Number(amount).toLocaleString()}` : undefined,
            storeText: company,
            extraRows
          }
        };
      }
      if (type === 'invoice' || type === 'receipt' || invoice) {
        return {
          kind: type === 'receipt' ? 'receipt' : 'invoice',
          primaryCode: invoice || ref || id || text,
          invoiceNumber: invoice || ref,
          refId: id || ref,
          summary: {
            docType: type === 'receipt' ? 'POS Sales Receipt' : 'Commercial Invoice',
            reference: invoice || ref || id || 'INVOICE',
            title: `${type === 'receipt' ? 'Receipt' : 'Invoice'} ${invoice || ref || ''}`,
            client,
            amountText: amount ? `TZS ${Number(amount).toLocaleString()}` : undefined,
            statusText: status || 'VERIFIED',
            dateText: date,
            storeText: company,
            extraRows
          }
        };
      }
      if (type === 'quotation') {
        return {
          kind: 'quotation',
          primaryCode: ref || id || text,
          refId: ref || id,
          summary: {
            docType: 'Proforma Quotation',
            reference: ref || id || 'QUOTE',
            title: `Quotation ${ref || ''}`,
            client,
            amountText: amount ? `TZS ${Number(amount).toLocaleString()}` : undefined,
            statusText: status || 'QUOTATION',
            dateText: date,
            storeText: company,
            extraRows
          }
        };
      }
      const storeParam = urlObj.searchParams.get('store') || undefined;
      const orderParam = urlObj.searchParams.get('order') || undefined;

      if (orderParam || storeParam) {
        return {
          kind: 'receipt',
          primaryCode: orderParam || storeParam || text,
          refId: orderParam || storeParam,
          summary: {
            docType: orderParam ? 'Customer Order Receipt QR' : 'Online Storefront QR',
            reference: orderParam || storeParam || 'STORE',
            title: orderParam ? `Order Ref ${orderParam}` : 'Digital Storefront Link',
            statusText: orderParam ? 'TRACKABLE' : 'LIVE STORE',
            extraRows: [
              ...(storeParam ? [{ label: 'Store ID', value: storeParam }] : []),
              ...(orderParam ? [{ label: 'Order ID', value: orderParam }] : []),
              { label: 'URL', value: cleanUrl }
            ]
          }
        };
      }
    } catch {
      // fall through
    }
  }

  return { kind: 'raw', primaryCode: text };
}

/**
 * Dispatch global event to open the QR Generator Modal
 */
export function openQRGenerator(detail?: QRGeneratorEventDetail) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<QRGeneratorEventDetail>(OPEN_QR_MODAL_EVENT, { detail }));
  }
}

/**
 * Subscribe to open QR Generator events
 */
export function onOpenQRGenerator(callback: (detail: QRGeneratorEventDetail) => void) {
  if (typeof window === 'undefined') return () => {};

  const handler = (e: Event) => {
    const customEvent = e as CustomEvent<QRGeneratorEventDetail>;
    callback(customEvent.detail || {});
  };

  window.addEventListener(OPEN_QR_MODAL_EVENT, handler);
  return () => window.removeEventListener(OPEN_QR_MODAL_EVENT, handler);
}

/**
 * Convert an SVG DOM Element to a high-resolution PNG Blob with a guaranteed
 * white quiet-zone border around all 4 sides so every QR scanner can read it.
 */
export async function svgToPngBlob(
  svgElement: SVGSVGElement,
  scale: number = 4,
  backgroundColor: string = '#ffffff'
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      const xmlSerializer = new XMLSerializer();
      let svgString = xmlSerializer.serializeToString(svgElement);
      if (!svgString.includes('xmlns="http://www.w3.org/2000/svg"')) {
        svgString = svgString.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      }

      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);

      const img = new Image();
      img.onload = () => {
        const baseWidth = svgElement.clientWidth || Number(svgElement.getAttribute('width')) || 220;
        const baseHeight = svgElement.clientHeight || Number(svgElement.getAttribute('height')) || 220;
        const quietZonePadding = 24 * scale;
        const qrDrawWidth = baseWidth * scale;
        const qrDrawHeight = baseHeight * scale;

        const canvas = document.createElement('canvas');
        canvas.width = qrDrawWidth + quietZonePadding * 2;
        canvas.height = qrDrawHeight + quietZonePadding * 2;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Failed to get 2d context for canvas'));
          return;
        }

        // Fill solid white background including the mandatory 4-side quiet zone
        ctx.fillStyle = backgroundColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw crisp QR image centered inside the quiet zone
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, quietZonePadding, quietZonePadding, qrDrawWidth, qrDrawHeight);
        URL.revokeObjectURL(url);

        canvas.toBlob((blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error('Canvas toBlob failed'));
          }
        }, 'image/png');
      };

      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };

      img.src = url;
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Download a Blob or DataURL as a file
 */
export function downloadFile(blobOrUrl: Blob | string, filename: string) {
  const link = document.createElement('a');
  if (typeof blobOrUrl === 'string') {
    link.href = blobOrUrl;
  } else {
    link.href = URL.createObjectURL(blobOrUrl);
  }
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (typeof blobOrUrl !== 'string') {
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
}

/**
 * Copy image Blob directly to system clipboard
 */
export async function copyImageToClipboard(blob: Blob): Promise<boolean> {
  try {
    if (navigator.clipboard && window.ClipboardItem) {
      const item = new ClipboardItem({ 'image/png': blob });
      await navigator.clipboard.write([item]);
      return true;
    }
    return false;
  } catch (err) {
    console.warn('Clipboard image copy not supported or permitted in this context', err);
    return false;
  }
}

/**
 * Copy plain text to clipboard
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const input = document.createElement('textarea');
    input.value = text;
    document.body.appendChild(input);
    input.select();
    const success = document.execCommand('copy');
    document.body.removeChild(input);
    return success;
  } catch (err) {
    console.warn('Failed to copy text to clipboard', err);
    return false;
  }
}

/**
 * Share image and payload via native Web Share API
 */
export async function shareQRCode(
  title: string,
  text: string,
  imageBlob?: Blob,
  url?: string
): Promise<boolean> {
  if (typeof navigator.share !== 'function') {
    return false;
  }

  try {
    const shareData: ShareData = {
      title,
      text,
      url: url || window.location.origin
    };

    if (imageBlob && navigator.canShare) {
      const file = new File([imageBlob], 'duka-qr-code.png', { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        shareData.files = [file];
      }
    }

    await navigator.share(shareData);
    return true;
  } catch (err: any) {
    if (err.name === 'AbortError') {
      return true;
    }
    console.warn('Web Share failed', err);
    return false;
  }
}

/**
 * Print a target element or thermal tag
 */
export function printLabelElement(containerElement: HTMLElement, title: string = 'Label'): void {
  const printWindow = window.open('', '_blank', 'width=600,height=600');
  if (!printWindow) {
    window.print();
    return;
  }

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>${title}</title>
        <style>
          @page {
            margin: 3mm;
            size: auto;
          }
          * {
            box-sizing: border-box;
            margin: 0;
            padding: 0;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          }
          body {
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: 100vh;
            background: #ffffff;
            color: #000000;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .printable-label {
            width: 100%;
            max-width: 320px;
            margin: 0 auto;
            page-break-inside: avoid;
          }
          @media print {
            body {
              min-height: auto;
            }
          }
        </style>
      </head>
      <body>
        <div class="printable-label">
          ${containerElement.innerHTML}
        </div>
        <script>
          window.onload = function() {
            window.focus();
            setTimeout(function() {
              window.print();
              setTimeout(function() { window.close(); }, 500);
            }, 300);
          };
        </script>
      </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}
