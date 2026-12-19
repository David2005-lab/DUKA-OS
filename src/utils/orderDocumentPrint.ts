/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Executive A4 PDF & 58mm/80mm Thermal Receipt Generator with Embedded QR Verification
 * plus Executive A4 Counter QR Poster PDF Exporter.
 */

import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { QRCodeSVG } from 'qrcode.react';
import type { PublicOrderStatus, PublicStoreOrder } from './firebaseSync';

export interface OrderPrintShopMeta {
  shopName?: string;
  branchName?: string;
  address?: string;
  region?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  tinNumber?: string;
  logoUrl?: string;
  lipaNamba?: string;
  lipaNetwork?: string;
  lipaAccountName?: string;
}

export interface OrderStatusPresentation {
  label: string;
  badgeText: string;
  badgeClasses: string;
  bannerClasses: string;
  rgb: [number, number, number];
  bgRgb: [number, number, number];
  description: string;
}

export function getOrderStatusMeta(
  status: PublicOrderStatus | string | undefined,
  sw: boolean
): OrderStatusPresentation {
  switch (status) {
    case 'Received':
      return {
        label: sw ? 'Oda Imepokelewa na Muuzaji' : 'Received by Seller',
        badgeText: sw ? 'IMEPOKELEWA' : 'RECEIVED',
        badgeClasses: 'bg-slate-100 text-slate-800 border-slate-300',
        bannerClasses: 'bg-slate-50 border-slate-300 text-slate-900',
        rgb: [30, 41, 59],
        bgRgb: [241, 245, 249],
        description: sw
          ? 'Muuzaji ameona na kupokea oda yako. Anaendelea kuiandaa.'
          : 'The shop has received your order and is reviewing items.'
      };
    case 'Confirmed':
      return {
        label: sw ? 'Oda Imethibitishwa' : 'Order Confirmed',
        badgeText: sw ? 'IMETHIBITISHWA' : 'CONFIRMED',
        badgeClasses: 'bg-slate-200 text-slate-900 border-slate-400',
        bannerClasses: 'bg-slate-100 border-slate-300 text-slate-900',
        rgb: [15, 23, 42],
        bgRgb: [226, 232, 240],
        description: sw
          ? 'Bidhaa zako zimethibitishwa na ziko tayari kwa hatua inayofuata.'
          : 'Your selected items are confirmed and reserved.'
      };
    case 'Completed':
      return {
        label: sw ? 'Oda Imekamilika' : 'Order Completed',
        badgeText: sw ? 'IMEKAMILIKA' : 'COMPLETED',
        badgeClasses: 'bg-slate-900 text-white border-slate-900',
        bannerClasses: 'bg-slate-900 border-slate-900 text-white',
        rgb: [255, 255, 255],
        bgRgb: [15, 23, 42],
        description: sw
          ? 'Oda hii imekamilika kikamilifu. Asante kwa kununua nasi!'
          : 'This order is completed. Thank you for shopping with us!'
      };
    case 'Rejected':
      return {
        label: sw ? 'Oda Imekataliwa' : 'Order Rejected',
        badgeText: sw ? 'IMEKATALIWA' : 'REJECTED',
        badgeClasses: 'bg-white text-slate-950 border-slate-900',
        bannerClasses: 'bg-slate-100 border-slate-800 text-slate-950',
        rgb: [15, 23, 42],
        bgRgb: [226, 232, 240],
        description: sw
          ? 'Samahani, oda hii haijakubaliwa. Angalia maoni ya muuzaji hapa chini.'
          : 'Sorry, this order was rejected. Check the seller comment below.'
      };
    case 'Cancelled':
      return {
        label: sw ? 'Oda Imeghairiwa' : 'Order Cancelled',
        badgeText: sw ? 'IMEGHAIRIWA' : 'CANCELLED',
        badgeClasses: 'bg-slate-100 text-slate-700 border-slate-300',
        bannerClasses: 'bg-slate-100 border-slate-300 text-slate-900',
        rgb: [100, 116, 139],
        bgRgb: [241, 245, 249],
        description: sw ? 'Oda hii imeghairiwa.' : 'This order has been cancelled.'
      };
    case 'Pending':
    default:
      return {
        label: sw ? 'Inasubiri Kupokelewa' : 'Pending Review',
        badgeText: sw ? 'INASUBIRI' : 'PENDING',
        badgeClasses: 'bg-slate-50 text-slate-800 border-slate-300 border-dashed',
        bannerClasses: 'bg-slate-50 border-slate-300 text-slate-900',
        rgb: [51, 65, 85],
        bgRgb: [241, 245, 249],
        description: sw
          ? 'Oda yako imetumwa dukani. Utapokea taarifa hapa punde ikipokelewa.'
          : 'Your order is queued at the shop. Updates will appear here live.'
      };
  }
}

const PUBLIC_RENDER_ORIGIN = 'https://duka-os-v6bh.onrender.com';

function resolvePublicOrigin(): string {
  if (typeof window === 'undefined') return PUBLIC_RENDER_ORIGIN;
  const host = window.location.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host.startsWith('ais-dev-') ||
    host.startsWith('ais-pre-')
  ) {
    return PUBLIC_RENDER_ORIGIN;
  }
  return window.location.origin;
}

export function buildOrderQrVerificationUrl(order: PublicStoreOrder): string {
  const origin = resolvePublicOrigin();
  const hasPublicStore =
    Boolean(order.storeId) &&
    order.storeId !== 'local' &&
    order.ownerUid !== 'local' &&
    !order.id.startsWith('kiosk-');

  if (hasPublicStore) {
    return `${origin}/?store=${encodeURIComponent(order.storeId)}&order=${encodeURIComponent(order.id)}`;
  }

  return (
    `DUKA OS ORDER RECEIPT\n` +
    `ORDER: ${order.orderNumber}\n` +
    `CLIENT: ${order.customerName}\n` +
    `STATUS: ${order.status}\n` +
    `TOTAL: TZS ${Number(order.totalAmount || 0).toLocaleString()}\n` +
    `SHOP: ${order.shopName} (${order.branchName || 'Main'})`
  );
}

export function renderQrSvgMarkup(value: string, size = 168): string {
  const container = document.createElement('div');
  const root = createRoot(container);
  flushSync(() => {
    root.render(
      React.createElement(QRCodeSVG, {
        value,
        size,
        level: 'M',
        fgColor: '#0f172a',
        bgColor: '#ffffff',
        includeMargin: true
      })
    );
  });
  const svgMarkup = container.innerHTML;
  root.unmount();
  return svgMarkup;
}

async function svgMarkupToPngDataUrl(svgMarkup: string, px = 360): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      let normalized = svgMarkup;
      if (!normalized.includes('xmlns="http://www.w3.org/2000/svg"')) {
        normalized = normalized.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      }
      const blob = new Blob([normalized], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = px;
        canvas.height = px;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, px, px);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, px, px);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = err => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    } catch (err) {
      reject(err);
    }
  });
}

function escapeHtml(raw: string | undefined | null): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function printHtmlDocumentViaWrapper(
  bodyHtml: string,
  docTitle: string,
  pageRuleCss: string,
  wrapperExtraCss: string
): void {
  const originalTitle = document.title;
  document.title = docTitle;

  const wrapper = document.createElement('div');
  wrapper.id = 'direct-print-wrapper';
  wrapper.innerHTML = bodyHtml;

  const style = document.createElement('style');
  style.id = 'order-doc-print-style';
  style.innerHTML = `
    #direct-print-wrapper {
      display: none;
    }
    @media print {
      body > :not(#direct-print-wrapper) {
        display: none !important;
        visibility: hidden !important;
      }
      body, html {
        background: #ffffff !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      body > #direct-print-wrapper {
        display: block !important;
        visibility: visible !important;
        position: static !important;
        background: #ffffff !important;
        color: #0f172a !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        ${wrapperExtraCss}
      }
      ${pageRuleCss}
    }
  `;

  document.head.appendChild(style);
  document.body.appendChild(wrapper);

  try {
    window.print();
  } catch (err) {
    console.error('Order document print failed:', err);
  } finally {
    setTimeout(() => {
      document.title = originalTitle;
      if (wrapper.parentNode) wrapper.parentNode.removeChild(wrapper);
      if (style.parentNode) style.parentNode.removeChild(style);
    }, 1200);
  }
}

/**
 * Generates & downloads a crisp A4 PDF Order Receipt/Slip with shop details,
 * status badge, seller comment, itemized breakdown, and embedded verification QR code.
 */
export async function downloadOrderA4Pdf(
  order: PublicStoreOrder,
  shopMeta: OrderPrintShopMeta = {},
  sw: boolean = true
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageWidth = 210;
  const pageHeight = 297;
  const left = 14;
  const right = 196;
  const contentW = right - left;

  const shopName = (shopMeta.shopName || order.shopName || 'Duka OS Shop').trim();
  const branchName = (shopMeta.branchName || order.branchName || '').trim();
  const statusInfo = getOrderStatusMeta(order.status, sw);

  const qrValue = buildOrderQrVerificationUrl(order);
  const qrSvg = renderQrSvgMarkup(qrValue, 180);
  let qrPng = '';
  try {
    qrPng = await svgMarkupToPngDataUrl(qrSvg, 360);
  } catch {
    qrPng = '';
  }

  // Executive Navy Top Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 34, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(shopName.toUpperCase(), left, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const subLine1 = [
    branchName ? `${sw ? 'Tawi' : 'Branch'}: ${branchName}` : '',
    [shopMeta.address, shopMeta.region].filter(Boolean).join(', ')
  ]
    .filter(Boolean)
    .join('  |  ');
  if (subLine1) doc.text(subLine1.slice(0, 92), left, 19.5);

  const subLine2 = [
    shopMeta.phone ? `Tel: ${shopMeta.phone}` : '',
    shopMeta.email ? `Email: ${shopMeta.email}` : '',
    shopMeta.tinNumber ? `TIN: ${shopMeta.tinNumber}` : ''
  ]
    .filter(Boolean)
    .join('  |  ');
  if (subLine2) doc.text(subLine2.slice(0, 92), left, 25);

  // Right title in banner
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(sw ? 'RISITI YA ODA' : 'ORDER RECEIPT', right, 13, { align: 'right' });

  doc.setFontSize(10.5);
  doc.setTextColor(226, 232, 240);
  doc.text(`#${order.orderNumber}`, right, 20.5, { align: 'right' });

  // Status badge pill
  doc.setFillColor(statusInfo.bgRgb[0], statusInfo.bgRgb[1], statusInfo.bgRgb[2]);
  doc.roundedRect(right - 40, 23, 40, 7, 1.8, 1.8, 'F');
  doc.setTextColor(statusInfo.rgb[0], statusInfo.rgb[1], statusInfo.rgb[2]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(statusInfo.badgeText, right - 20, 27.6, { align: 'center' });

  let y = 42;

  // Order & Customer Metadata Card
  const hasPayInfo = Boolean(order.paymentReference || order.paymentNetwork || shopMeta.lipaNamba);
  const metaCardH = hasPayInfo ? 38 : 30;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(left, y, contentW, metaCardH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(sw ? 'TAARIFA ZA MTEJA' : 'CUSTOMER DETAILS', left + 4, y + 6);
  doc.text(sw ? 'MAELEZO YA ODA' : 'ORDER SUMMARY', left + 100, y + 6);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.text(order.customerName || 'Customer', left + 4, y + 12.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`${sw ? 'Simu:' : 'Phone:'} ${order.customerPhone || '-'}`, left + 4, y + 18);
  const methodText =
    order.fulfillmentMode === 'pickup'
      ? sw
        ? 'Njia: Kuchukulia Dukani'
        : 'Method: Shop Pickup'
      : `${sw ? 'Kupeleka:' : 'Delivery:'} ${order.deliveryAddress || '-'}`;
  doc.text(methodText.slice(0, 52), left + 4, y + 23.5);

  if (order.paymentReference || order.paymentNetwork) {
    const payLine = [
      order.paymentNetwork || (sw ? 'Simu' : 'Mobile'),
      order.paymentReference ? `Ref: ${order.paymentReference}` : ''
    ]
      .filter(Boolean)
      .join(' · ');
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`${sw ? 'Malipo:' : 'Payment:'} ${payLine}`.slice(0, 52), left + 4, y + 30);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
  }

  const createdStr = order.createdAtClient
    ? new Date(order.createdAtClient).toLocaleString()
    : new Date().toLocaleString();
  doc.text(`${sw ? 'Tarehe:' : 'Date:'} ${createdStr}`, left + 100, y + 12.5);
  doc.text(`${sw ? 'Hali:' : 'Status:'} ${statusInfo.label}`, left + 100, y + 18);
  if (order.note) {
    doc.text(`${sw ? 'Maelezo:' : 'Note:'} ${order.note}`.slice(0, 48), left + 100, y + 23.5);
  }
  if (shopMeta.lipaNamba) {
    const lipaLine = `${shopMeta.lipaNetwork || 'Lipa Namba'}: ${shopMeta.lipaNamba}${
      shopMeta.lipaAccountName ? ` (${shopMeta.lipaAccountName})` : ''
    }`;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(lipaLine.slice(0, 48), left + 100, y + 30);
  }

  y += metaCardH + 5;

  // Seller Comment Callout Box (always prominent if provided)
  if (order.sellerComment && order.sellerComment.trim()) {
    const commentLines = doc.splitTextToSize(order.sellerComment.trim(), contentW - 10) as string[];
    const boxH = Math.max(15, 9 + commentLines.length * 4.5);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(148, 163, 184);
    doc.roundedRect(left, y, contentW, boxH, 2.2, 2.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(sw ? 'MAONI YA MUUZAJI:' : 'SELLER COMMENT:', left + 4, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(commentLines, left + 4, y + 11);
    y += boxH + 5;
  }

  // Table Header
  const drawTableHeader = (currY: number) => {
    doc.setFillColor(15, 23, 42);
    doc.rect(left, currY, contentW, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('#', left + 3, currY + 5.4);
    doc.text(sw ? 'BIDHAA / MAELEZO' : 'ITEM DESCRIPTION', left + 12, currY + 5.4);
    doc.text(sw ? 'KIASI' : 'QTY', left + 114, currY + 5.4, { align: 'right' });
    doc.text(sw ? 'BEI (TZS)' : 'PRICE (TZS)', left + 148, currY + 5.4, { align: 'right' });
    doc.text(sw ? 'JUMLA (TZS)' : 'TOTAL (TZS)', right - 3, currY + 5.4, { align: 'right' });
    return currY + 8;
  };

  y = drawTableHeader(y);

  // Item rows
  order.items.forEach((it, idx) => {
    if (y > pageHeight - 62) {
      doc.addPage();
      y = 18;
      y = drawTableHeader(y);
    }

    const rowH = 8;
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(left, y, contentW, rowH, 'F');
    }
    doc.setDrawColor(226, 232, 240);
    doc.line(left, y + rowH, right, y + rowH);

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(String(idx + 1), left + 3, y + 5.3);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    const itemName = `${it.name}${it.sku ? ` (${it.sku})` : ''}`.slice(0, 48);
    doc.text(itemName, left + 12, y + 5.3);

    doc.setFont('helvetica', 'normal');
    doc.text(`${it.quantity} ${it.unit || 'pcs'}`, left + 114, y + 5.3, { align: 'right' });
    doc.text(Number(it.sellingPrice || 0).toLocaleString(), left + 148, y + 5.3, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    const lineTotal = Number(it.sellingPrice || 0) * Number(it.quantity || 1);
    doc.text(lineTotal.toLocaleString(), right - 3, y + 5.3, { align: 'right' });

    y += rowH;
  });

  y += 7;
  if (y > pageHeight - 58) {
    doc.addPage();
    y = 20;
  }

  // Bottom section: QR Verification Box (left) + Totals Box (right)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(left, y, 95, 36, 2.5, 2.5, 'FD');

  if (qrPng) {
    doc.addImage(qrPng, 'PNG', left + 3, y + 3, 30, 30);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(sw ? 'THIBITISHA & FUATILIA ODA' : 'SCAN TO VERIFY & TRACK', left + 36, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  const qrExplain = doc.splitTextToSize(
    sw
      ? `Skani QR Code hii kuona hali ya sasa ya oda #${order.orderNumber} na maoni ya muuzaji.`
      : `Scan this QR code to check live order status for #${order.orderNumber} and seller notes.`,
    55
  ) as string[];
  doc.text(qrExplain, left + 36, y + 16);

  // Totals Card on Right
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(right - 82, y, 82, 36, 2.5, 2.5, 'F');

  const totalItemsQty = order.items.reduce((s, it) => s + Number(it.quantity || 1), 0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(sw ? 'Idadi ya Bidhaa:' : 'Total Items:', right - 77, y + 10);
  doc.text(String(totalItemsQty), right - 5, y + 10, { align: 'right' });

  doc.setDrawColor(51, 65, 85);
  doc.line(right - 77, y + 15, right - 5, y + 15);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(sw ? 'JUMLA KUU YA ODA' : 'GRAND ORDER TOTAL', right - 77, y + 22);

  doc.setFontSize(13.5);
  doc.setTextColor(255, 255, 255);
  doc.text(`TZS ${Number(order.totalAmount || 0).toLocaleString()}`, right - 5, y + 30, {
    align: 'right'
  });

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const footerText = [
    shopName,
    branchName,
    shopMeta.phone || '',
    shopMeta.website || ''
  ]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(footerText, pageWidth / 2, pageHeight - 10, { align: 'center' });

  doc.save(`Order_${order.orderNumber}.pdf`);
}

/**
 * Prints a high-contrast 80mm or 58mm Thermal Order Receipt with verification QR Code.
 */
export function printOrderThermalSlip(
  order: PublicStoreOrder,
  shopMeta: OrderPrintShopMeta = {},
  sw: boolean = true,
  paperWidthMm: 80 | 58 = 80
): void {
  const shopName = shopMeta.shopName || order.shopName || 'Duka OS Shop';
  const branchName = shopMeta.branchName || order.branchName || '';
  const statusInfo = getOrderStatusMeta(order.status, sw);
  const qrValue = buildOrderQrVerificationUrl(order);
  const qrSvg = renderQrSvgMarkup(qrValue, paperWidthMm === 58 ? 115 : 138);
  const createdStr = order.createdAtClient
    ? new Date(order.createdAtClient).toLocaleString()
    : new Date().toLocaleString();

  const itemsHtml = order.items
    .map(
      it => `
      <div style="margin-bottom:6px;">
        <div style="font-weight:700;font-size:11px;line-height:1.25;">${escapeHtml(it.name)}</div>
        <div style="display:flex;justify-content:space-between;font-family:monospace;font-size:10.5px;color:#1e293b;">
          <span>${it.quantity} ${escapeHtml(it.unit || 'pcs')} x ${Number(it.sellingPrice || 0).toLocaleString()}</span>
          <strong>${(Number(it.sellingPrice || 0) * Number(it.quantity || 1)).toLocaleString()}</strong>
        </div>
      </div>`
    )
    .join('');

  const html = `
    <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;color:#000000;background:#ffffff;width:100%;font-size:11px;line-height:1.35;">
      <div style="text-align:center;border-bottom:1.5px dashed #000;padding-bottom:8px;margin-bottom:8px;">
        <div style="font-size:14px;font-weight:900;letter-spacing:0.3px;">${escapeHtml(shopName.toUpperCase())}</div>
        ${branchName ? `<div style="font-size:11px;font-weight:700;">${escapeHtml(branchName)}</div>` : ''}
        ${shopMeta.address || shopMeta.region ? `<div style="font-size:10px;">${escapeHtml([shopMeta.address, shopMeta.region].filter(Boolean).join(', '))}</div>` : ''}
        ${shopMeta.phone ? `<div style="font-size:10px;">Tel: ${escapeHtml(shopMeta.phone)}</div>` : ''}
        ${shopMeta.tinNumber ? `<div style="font-size:9.5px;">TIN: ${escapeHtml(shopMeta.tinNumber)}</div>` : ''}
        ${shopMeta.lipaNamba ? `<div style="font-size:10px;font-weight:800;margin-top:2px;">${escapeHtml(shopMeta.lipaNetwork || 'LIPA NAMBA')}: ${escapeHtml(shopMeta.lipaNamba)}${shopMeta.lipaAccountName ? ` (${escapeHtml(shopMeta.lipaAccountName)})` : ''}</div>` : ''}
      </div>

      <div style="text-align:center;margin-bottom:8px;">
        <div style="font-size:10px;font-weight:700;letter-spacing:0.8px;">${sw ? 'RISITI YA ODA YA MTEJA' : 'CUSTOMER ORDER RECEIPT'}</div>
        <div style="font-size:14px;font-weight:900;margin:2px 0;">#${escapeHtml(order.orderNumber)}</div>
        <div style="display:inline-block;border:1.5px solid #000;padding:2px 8px;font-size:10px;font-weight:800;margin-top:2px;">
          ${escapeHtml(statusInfo.badgeText)}
        </div>
        <div style="font-size:9.5px;margin-top:3px;">${escapeHtml(createdStr)}</div>
      </div>

      <div style="border-top:1px dashed #000;border-bottom:1px dashed #000;padding:6px 0;margin-bottom:8px;font-size:10.5px;">
        <div><strong>${sw ? 'Mteja:' : 'Customer:'}</strong> ${escapeHtml(order.customerName)}</div>
        <div><strong>${sw ? 'Simu:' : 'Phone:'}</strong> ${escapeHtml(order.customerPhone)}</div>
        <div><strong>${sw ? 'Njia:' : 'Method:'}</strong> ${escapeHtml(
          order.fulfillmentMode === 'pickup'
            ? sw
              ? 'Kuchukulia Dukani'
              : 'Shop Pickup'
            : order.deliveryAddress || 'Delivery'
        )}</div>
        ${order.paymentNetwork ? `<div><strong>${sw ? 'Mtandao:' : 'Network:'}</strong> ${escapeHtml(order.paymentNetwork)}</div>` : ''}
        ${order.paymentReference ? `<div><strong>${sw ? 'Muamala (Ref):' : 'Transaction ID:'}</strong> ${escapeHtml(order.paymentReference)}</div>` : ''}
        ${order.note ? `<div><strong>${sw ? 'Maelezo:' : 'Note:'}</strong> ${escapeHtml(order.note)}</div>` : ''}
      </div>

      ${
        order.sellerComment && order.sellerComment.trim()
          ? `<div style="border:1.5px solid #000;padding:6px;margin-bottom:8px;font-size:10.5px;">
               <div style="font-weight:900;text-transform:uppercase;font-size:9.5px;margin-bottom:2px;">${sw ? 'MAONI YA MUUZAJI:' : 'SELLER COMMENT:'}</div>
               <div>${escapeHtml(order.sellerComment)}</div>
             </div>`
          : ''
      }

      <div style="border-bottom:1.5px dashed #000;padding-bottom:6px;margin-bottom:6px;">
        ${itemsHtml}
      </div>

      <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:900;border-bottom:1.5px dashed #000;padding-bottom:8px;margin-bottom:10px;">
        <span>${sw ? 'JUMLA:' : 'TOTAL:'}</span>
        <span>TZS ${Number(order.totalAmount || 0).toLocaleString()}</span>
      </div>

      <div style="text-align:center;">
        <div style="display:inline-block;padding:4px;border:1px solid #000;background:#fff;">
          ${qrSvg}
        </div>
        <div style="font-size:9.5px;font-weight:700;margin-top:4px;">
          ${sw ? 'Skani QR kuona hali ya oda na risiti' : 'Scan QR for live status & receipt'}
        </div>
        <div style="font-size:9.5px;margin-top:6px;">
          ${sw ? 'Asante kwa kuagiza nasi!' : 'Thank you for your order!'}
        </div>
      </div>
    </div>
  `;

  printHtmlDocumentViaWrapper(
    html,
    `Thermal_${order.orderNumber}`,
    `@page { size: ${paperWidthMm}mm auto; margin: 2mm; }`,
    `width: ${paperWidthMm - 4}mm !important; max-width: ${paperWidthMm - 4}mm !important; margin: 0 auto !important; padding: 2mm !important;`
  );
}

/**
 * Generates and downloads a publication-grade A4 PDF Counter QR Poster.
 */
export async function downloadQrCounterPosterPdf(opts: {
  shopName: string;
  branchName: string;
  address?: string;
  region?: string;
  manager?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  tinNumber?: string;
  lipaNamba?: string;
  lipaNetwork?: string;
  lipaAccountName?: string;
  qrUrl: string;
  sw?: boolean;
}): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const sw = opts.sw ?? true;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = 210;
  const pageHeight = 297;

  const qrSvg = renderQrSvgMarkup(opts.qrUrl, 240);
  const qrPng = await svgMarkupToPngDataUrl(qrSvg, 600);

  // Outer Navy Frame Accent
  doc.setFillColor(248, 250, 252);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(1.2);
  doc.roundedRect(12, 12, pageWidth - 24, pageHeight - 24, 6, 6, 'FD');

  // Executive Navy Top Header Block
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(12, 12, pageWidth - 24, 56, 6, 6, 'F');
  doc.rect(12, 50, pageWidth - 24, 18, 'F');

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    sw ? 'DUKA LA MTANDAONI  ·  SKANI HAPA KWA SIMU YAKO' : 'DIGITAL STOREFRONT  ·  SCAN WITH YOUR PHONE',
    pageWidth / 2,
    24,
    { align: 'center' }
  );

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text((opts.shopName || 'Duka OS Shop').toUpperCase().slice(0, 34), pageWidth / 2, 39, {
    align: 'center'
  });

  // Branch Pill inside Header
  const branchText = (opts.branchName || (sw ? 'Tawi Kuu' : 'Main Branch')).slice(0, 42);
  doc.setFillColor(51, 65, 85);
  doc.roundedRect(pageWidth / 2 - 42, 46, 84, 9, 4.5, 4.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.text(branchText, pageWidth / 2, 52.2, { align: 'center' });

  const locationLine = [opts.address, opts.region].filter(Boolean).join(', ');
  if (locationLine) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(203, 213, 225);
    doc.text(locationLine.slice(0, 75), pageWidth / 2, 62.5, { align: 'center' });
  }

  // Hero QR Code Frame
  const qrCardSize = 108;
  const qrCardX = (pageWidth - qrCardSize) / 2;
  const qrCardY = 82;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.6);
  doc.roundedRect(qrCardX - 6, qrCardY - 6, qrCardSize + 12, qrCardSize + 12, 6, 6, 'FD');

  // Corner Accent Brackets
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(1.8);
  const bLen = 12;
  const x1 = qrCardX - 6;
  const y1 = qrCardY - 6;
  const x2 = qrCardX + qrCardSize + 6;
  const y2 = qrCardY + qrCardSize + 6;
  doc.line(x1, y1 + bLen, x1, y1);
  doc.line(x1, y1, x1 + bLen, y1);
  doc.line(x2 - bLen, y1, x2, y1);
  doc.line(x2, y1, x2, y1 + bLen);
  doc.line(x1, y2 - bLen, x1, y2);
  doc.line(x1, y2, x1 + bLen, y2);
  doc.line(x2 - bLen, y2, x2, y2);
  doc.line(x2, y2 - bLen, x2, y2);

  doc.addImage(qrPng, 'PNG', qrCardX, qrCardY, qrCardSize, qrCardSize);

  // Caption below QR
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(
    sw ? 'ELEKEZA KAMERA YA SIMU HAPA' : 'POINT YOUR PHONE CAMERA HERE',
    pageWidth / 2,
    207,
    { align: 'center' }
  );

  // 3 Steps Cards
  const steps = sw
    ? [
        ['1. SKANI QR', 'Fungua kamera ya simu au QR scanner'],
        ['2. CHAGUA BIDHAA', 'Ona bei za sasa, picha & stoki'],
        ['3. POKEA #ORD', 'Tuma oda & fuatilia status moja kwa moja']
      ]
    : [
        ['1. SCAN CODE', 'Open your phone camera or scanner'],
        ['2. PICK ITEMS', 'Browse live prices, photos & stock'],
        ['3. TRACK #ORD', 'Get Order No. & live seller updates']
      ];

  const cardW = 54;
  const gap = 6;
  const startX = (pageWidth - (cardW * 3 + gap * 2)) / 2;
  const stepY = 216;

  steps.forEach(([title, sub], idx) => {
    const cx = startX + idx * (cardW + gap);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.roundedRect(cx, stepY, cardW, 24, 3, 3, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(title, cx + cardW / 2, stepY + 8, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(sub, cardW - 6) as string[];
    doc.text(lines, cx + cardW / 2, stepY + 14.5, { align: 'center' });
  });

  // Contact Footer Card
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(20, 250, pageWidth - 40, 26, 4, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  const contactTop = [
    opts.phone ? `Tel: ${opts.phone}` : '',
    opts.whatsapp ? `WhatsApp: ${opts.whatsapp}` : ''
  ]
    .filter(Boolean)
    .join('    |    ');
  doc.text(contactTop || opts.shopName, pageWidth / 2, 260, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  const contactBot = [
    opts.lipaNamba
      ? `${opts.lipaNetwork || 'Lipa Namba'}: ${opts.lipaNamba}${opts.lipaAccountName ? ` (${opts.lipaAccountName})` : ''}`
      : '',
    opts.manager ? `${sw ? 'Msimamizi' : 'Manager'}: ${opts.manager}` : '',
    opts.email || '',
    opts.website || '',
    opts.tinNumber ? `TIN: ${opts.tinNumber}` : ''
  ]
    .filter(Boolean)
    .join('  ·  ');
  if (contactBot) {
    doc.text(contactBot.slice(0, 95), pageWidth / 2, 269, { align: 'center' });
  }

  const safeFile = `${opts.shopName}_${opts.branchName}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 48);
  doc.save(`QR_Poster_${safeFile || 'Shop'}.pdf`);
}
