/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from 'jspdf';
import { Transaction, Product, BusinessConfig } from '../types';
import { db } from '../db';

/**
 * Exports Ledger Transactions to a formatted CSV file in 100% English.
 */
export const exportLedgerToCSV = (
  transactions: Transaction[],
  _language?: 'EN' | 'SW',
  filename?: string
) => {
  const headers = [
    'Transaction ID',
    'Date',
    'Type',
    'Category / Description',
    'Amount (TZS)',
    'Branch ID'
  ];

  let csvContent = '\uFEFF'; // UTF-8 BOM
  csvContent += headers.map(h => `"${h}"`).join(',') + '\n';

  transactions.forEach((tx) => {
    const row = [
      `"${tx.id || ''}"`,
      `"${tx.date || ''}"`,
      `"${tx.type || ''}"`,
      `"${(tx.categoryId || tx.description || '').replace(/"/g, '""')}"`,
      tx.amount || 0,
      `"${tx.branchId || 'HQ'}"`
    ];
    csvContent += row.join(',') + '\n';
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename || `General_Ledger_Transactions_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Exports Ledger Transactions to a formatted PDF document using jsPDF in 100% English.
 */
export const exportLedgerToPDF = (
  transactions: Transaction[],
  _language?: 'EN' | 'SW',
  profile?: BusinessConfig | null
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const bizProfile = profile || db.getProfile();
  const leftMargin = 14;
  const rightMargin = 196;
  const pageHeight = 297;
  let y = 18;

  // Colors (Monochrome Enterprise Slate)
  const colPrimary = [15, 23, 42];
  const colTextDark = [15, 23, 42];
  const colTextMuted = [100, 116, 139];
  const colSuccess = [15, 23, 42];
  const colDanger = [51, 65, 85];

  // --- HEADER ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  doc.text((bizProfile?.name || 'DUKA OS ENTERPRISE').toUpperCase(), leftMargin, y);

  doc.setFontSize(13);
  doc.text(
    'GENERAL LEDGER TRANSACTIONS REPORT',
    rightMargin,
    y,
    { align: 'right' }
  );

  y += 6;

  // Subheaders & Company Info
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
  const addr = `${bizProfile?.address || 'Dar es Salaam'}, ${bizProfile?.country || 'Tanzania'}`;
  const contacts = `TIN: ${bizProfile?.tinNumber || '111-222-333'} | Phone: ${bizProfile?.phone || '+255 754 000 111'}`;
  doc.text(addr, leftMargin, y);
  doc.text(contacts, leftMargin, y + 4);

  const dateStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  doc.text(`Generated Date: ${dateStr}`, rightMargin, y + 4, { align: 'right' });

  y += 12;

  // Divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(leftMargin, y, rightMargin, y);

  y += 7;

  // --- EXECUTIVE SUMMARY STATS BLOCK ---
  const salesTxns = transactions.filter(t => t.type === 'Sale');
  const expenseTxns = transactions.filter(t => t.type === 'Expense');
  const refundTxns = transactions.filter(t => t.type === 'Refund');

  const totalSales = salesTxns.reduce((sum, t) => sum + t.amount, 0);
  const totalExpenses = expenseTxns.reduce((sum, t) => sum + t.amount, 0);
  const totalRefunds = refundTxns.reduce((sum, t) => sum + t.amount, 0);
  const netEarnings = totalSales - totalRefunds - totalExpenses;

  doc.setFillColor(248, 250, 252);
  doc.roundedRect(leftMargin, y, rightMargin - leftMargin, 18, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(leftMargin, y, rightMargin - leftMargin, 18);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);

  const colWidth = (rightMargin - leftMargin) / 4;
  doc.text('TOTAL SALES', leftMargin + 4, y + 5);
  doc.text('TOTAL EXPENSES', leftMargin + colWidth + 4, y + 5);
  doc.text('TOTAL REFUNDS', leftMargin + colWidth * 2 + 4, y + 5);
  doc.text('NET INCOME', leftMargin + colWidth * 3 + 4, y + 5);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');

  doc.setTextColor(colSuccess[0], colSuccess[1], colSuccess[2]);
  doc.text(`TZS ${totalSales.toLocaleString()}`, leftMargin + 4, y + 13);

  doc.setTextColor(colDanger[0], colDanger[1], colDanger[2]);
  doc.text(`TZS ${totalExpenses.toLocaleString()}`, leftMargin + colWidth + 4, y + 13);

  doc.setTextColor(71, 85, 105);
  doc.text(`TZS ${totalRefunds.toLocaleString()}`, leftMargin + colWidth * 2 + 4, y + 13);

  if (netEarnings >= 0) {
    doc.setTextColor(colSuccess[0], colSuccess[1], colSuccess[2]);
  } else {
    doc.setTextColor(colDanger[0], colDanger[1], colDanger[2]);
  }
  doc.text(`TZS ${netEarnings.toLocaleString()}`, leftMargin + colWidth * 3 + 4, y + 13);

  y += 24;

  // --- TABLE HEADER ---
  doc.setFillColor(15, 23, 42);
  doc.rect(leftMargin, y, rightMargin - leftMargin, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);

  const cDate = 18;
  const cRef = 46;
  const cType = 82;
  const cDesc = 108;
  const cAmount = 192;

  doc.text('Date', cDate, y + 5.5);
  doc.text('Transaction Ref', cRef, y + 5.5);
  doc.text('Type', cType, y + 5.5);
  doc.text('Description / Category', cDesc, y + 5.5);
  doc.text('Amount (TZS)', cAmount, y + 5.5, { align: 'right' });

  y += 11;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  transactions.forEach((tx, idx) => {
    if (y > 265) {
      doc.setFontSize(7.5);
      doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
      doc.text('Duka OS Enterprise Ledger System', leftMargin, pageHeight - 10);
      doc.addPage();
      y = 18;

      doc.setFillColor(15, 23, 42);
      doc.rect(leftMargin, y, rightMargin - leftMargin, 8, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text('Date', cDate, y + 5.5);
      doc.text('Transaction Ref', cRef, y + 5.5);
      doc.text('Type', cType, y + 5.5);
      doc.text('Description / Category', cDesc, y + 5.5);
      doc.text('Amount (TZS)', cAmount, y + 5.5, { align: 'right' });

      y += 11;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(leftMargin, y - 3.5, rightMargin - leftMargin, 6.5, 'F');
    }

    const txRef = tx.id.length > 16 ? `${tx.id.substring(0, 14)}...` : tx.id;
    const txDesc = tx.categoryId || tx.description || 'N/A';
    const shortDesc = txDesc.length > 42 ? `${txDesc.substring(0, 40)}...` : txDesc;

    doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);
    doc.text(tx.date || '---', cDate, y);
    doc.setFont('helvetica', 'bold');
    doc.text(txRef, cRef, y);
    doc.setFont('helvetica', 'normal');

    if (tx.type === 'Sale') {
      doc.setTextColor(colSuccess[0], colSuccess[1], colSuccess[2]);
    } else if (tx.type === 'Expense') {
      doc.setTextColor(colDanger[0], colDanger[1], colDanger[2]);
    } else {
      doc.setTextColor(71, 85, 105);
    }
    doc.text(tx.type, cType, y);

    doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);
    doc.text(shortDesc, cDesc, y);

    if (tx.type === 'Sale') {
      doc.setTextColor(colSuccess[0], colSuccess[1], colSuccess[2]);
    } else {
      doc.setTextColor(colDanger[0], colDanger[1], colDanger[2]);
    }
    doc.setFont('helvetica', 'bold');
    const prefix = tx.type === 'Sale' ? '+' : '-';
    doc.text(`${prefix}TZS ${tx.amount.toLocaleString()}`, cAmount, y, { align: 'right' });

    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.3);
    doc.line(leftMargin, y + 3, rightMargin, y + 3);

    y += 7;
  });

  // Footer / Compliance
  y += 6;
  if (y > 260) {
    doc.addPage();
    y = 20;
  }

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.rect(leftMargin, y, rightMargin - leftMargin, 16);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);
  doc.text('LEDGER INTEGRITY & COMPLIANCE STAMP', leftMargin + 4, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
  doc.text(
    `Electronic Verification Seal: "${bizProfile?.companyStamp || 'DUKA OS HQ'}" | Total Records: ${transactions.length} | Powered by DEV TEK INNOVATION`,
    leftMargin + 4,
    y + 11
  );

  doc.save(`General_Ledger_Report_${new Date().toISOString().split('T')[0]}.pdf`);
};

/**
 * Exports Inventory Products list to a formatted CSV file in 100% English.
 */
export const exportInventoryToCSV = (
  products: Product[],
  currentBranch: string,
  _language?: 'EN' | 'SW',
  filename?: string
) => {
  const headers = [
    'SKU',
    'Product Name',
    'Category',
    'Brand',
    'Cost Price (TZS)',
    'Selling Price (TZS)',
    'Branch Stock',
    'Total Stock',
    'Reorder Level',
    'Status'
  ];

  let csvContent = '\uFEFF'; // UTF-8 BOM
  csvContent += headers.map(h => `"${h}"`).join(',') + '\n';

  products.forEach((p) => {
    const bQty = p.branchStock[currentBranch] ?? p.quantity;
    const status = bQty <= 0 ? 'Out of Stock' : bQty <= p.reorderLevel ? 'Low Stock' : 'In Stock';

    const row = [
      `"${p.sku || ''}"`,
      `"${(p.name || '').replace(/"/g, '""')}"`,
      `"${(p.category || 'General').replace(/"/g, '""')}"`,
      `"${(p.brand || '').replace(/"/g, '""')}"`,
      p.costPrice || 0,
      p.sellingPrice || 0,
      bQty,
      p.quantity || 0,
      p.reorderLevel || 5,
      `"${status}"`
    ];
    csvContent += row.join(',') + '\n';
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename || `Inventory_Stock_Report_${currentBranch}_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/**
 * Exports Inventory Products to a formatted PDF document using jsPDF in 100% English.
 */
export const exportInventoryToPDF = (
  products: Product[],
  currentBranch: string,
  _language?: 'EN' | 'SW',
  profile?: BusinessConfig | null
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const bizProfile = profile || db.getProfile();
  const leftMargin = 14;
  const rightMargin = 196;
  const pageHeight = 297;
  let y = 18;

  // Colors (Monochrome Enterprise Slate)
  const colPrimary = [15, 23, 42];
  const colTextDark = [15, 23, 42];
  const colTextMuted = [100, 116, 139];
  const colSuccess = [15, 23, 42];
  const colDanger = [51, 65, 85];

  // --- HEADER ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  doc.text((bizProfile?.name || 'DUKA OS ENTERPRISE').toUpperCase(), leftMargin, y);

  doc.setFontSize(13);
  doc.text(
    'INVENTORY STOCK CATALOG REPORT',
    rightMargin,
    y,
    { align: 'right' }
  );

  y += 6;

  // Subheaders & Company Info
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
  const addr = `${bizProfile?.address || 'Dar es Salaam'}, ${bizProfile?.country || 'Tanzania'}`;
  const branchInfo = `Branch: ${currentBranch} | TIN: ${bizProfile?.tinNumber || '111-222-333'}`;
  doc.text(addr, leftMargin, y);
  doc.text(branchInfo, leftMargin, y + 4);

  const dateStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  doc.text(`Generated Date: ${dateStr}`, rightMargin, y + 4, { align: 'right' });

  y += 12;

  // Divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(leftMargin, y, rightMargin, y);

  y += 7;

  // --- METRICS SUMMARY ---
  const branchProducts = products.map(p => ({
    ...p,
    branchQty: p.branchStock[currentBranch] ?? p.quantity
  }));

  const totalBuyingVal = branchProducts.reduce((sum, p) => sum + (p.costPrice * p.branchQty), 0);
  const totalSellingVal = branchProducts.reduce((sum, p) => sum + (p.sellingPrice * p.branchQty), 0);
  const lowStockItems = branchProducts.filter(p => p.branchQty <= p.reorderLevel).length;

  doc.setFillColor(248, 250, 252);
  doc.roundedRect(leftMargin, y, rightMargin - leftMargin, 18, 2, 2, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(leftMargin, y, rightMargin - leftMargin, 18);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);

  const colWidth = (rightMargin - leftMargin) / 4;
  doc.text('REGISTERED SKUS', leftMargin + 4, y + 5);
  doc.text('COST VALUE', leftMargin + colWidth + 4, y + 5);
  doc.text('RETAIL VALUE', leftMargin + colWidth * 2 + 4, y + 5);
  doc.text('LOW STOCK ALERTS', leftMargin + colWidth * 3 + 4, y + 5);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');

  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  doc.text(`${products.length} Items`, leftMargin + 4, y + 13);

  doc.setTextColor(colSuccess[0], colSuccess[1], colSuccess[2]);
  doc.text(`TZS ${totalBuyingVal.toLocaleString()}`, leftMargin + colWidth + 4, y + 13);

  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  doc.text(`TZS ${totalSellingVal.toLocaleString()}`, leftMargin + colWidth * 2 + 4, y + 13);

  if (lowStockItems > 0) {
    doc.setTextColor(colDanger[0], colDanger[1], colDanger[2]);
  } else {
    doc.setTextColor(colSuccess[0], colSuccess[1], colSuccess[2]);
  }
  doc.text(`${lowStockItems} Items`, leftMargin + colWidth * 3 + 4, y + 13);

  y += 24;

  // --- TABLE HEADER ---
  doc.setFillColor(15, 23, 42);
  doc.rect(leftMargin, y, rightMargin - leftMargin, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);

  const cSku = 18;
  const cName = 48;
  const cCat = 105;
  const cCost = 142;
  const cSell = 168;
  const cQty = 192;

  doc.text('SKU', cSku, y + 5.5);
  doc.text('Product Name', cName, y + 5.5);
  doc.text('Category', cCat, y + 5.5);
  doc.text('Cost Price', cCost, y + 5.5, { align: 'right' });
  doc.text('Selling Price', cSell, y + 5.5, { align: 'right' });
  doc.text('Stock Qty', cQty, y + 5.5, { align: 'right' });

  y += 11;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  branchProducts.forEach((p, idx) => {
    if (y > 265) {
      doc.setFontSize(7.5);
      doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
      doc.text('Duka OS Enterprise Stock Control System', leftMargin, pageHeight - 10);
      doc.addPage();
      y = 18;

      doc.setFillColor(15, 23, 42);
      doc.rect(leftMargin, y, rightMargin - leftMargin, 8, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text('SKU', cSku, y + 5.5);
      doc.text('Product Name', cName, y + 5.5);
      doc.text('Category', cCat, y + 5.5);
      doc.text('Cost Price', cCost, y + 5.5, { align: 'right' });
      doc.text('Selling Price', cSell, y + 5.5, { align: 'right' });
      doc.text('Stock Qty', cQty, y + 5.5, { align: 'right' });

      y += 11;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(leftMargin, y - 3.5, rightMargin - leftMargin, 6.5, 'F');
    }

    const shortName = p.name.length > 32 ? `${p.name.substring(0, 30)}...` : p.name;
    const catLabel = p.category || 'General';
    const shortCat = catLabel.length > 18 ? `${catLabel.substring(0, 16)}...` : catLabel;

    doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);
    doc.setFont('helvetica', 'bold');
    doc.text(p.sku || 'N/A', cSku, y);
    doc.setFont('helvetica', 'normal');
    doc.text(shortName, cName, y);
    doc.text(shortCat, cCat, y);
    doc.text(p.costPrice.toLocaleString(), cCost, y, { align: 'right' });
    doc.text(p.sellingPrice.toLocaleString(), cSell, y, { align: 'right' });

    if (p.branchQty <= p.reorderLevel) {
      doc.setTextColor(colDanger[0], colDanger[1], colDanger[2]);
      doc.setFont('helvetica', 'bold');
    } else {
      doc.setTextColor(colSuccess[0], colSuccess[1], colSuccess[2]);
      doc.setFont('helvetica', 'bold');
    }
    doc.text(`${p.branchQty} ${p.unit || 'pcs'}`, cQty, y, { align: 'right' });

    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.3);
    doc.line(leftMargin, y + 3, rightMargin, y + 3);

    y += 7;
  });

  // Footer / Compliance
  y += 6;
  if (y > 260) {
    doc.addPage();
    y = 20;
  }

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.rect(leftMargin, y, rightMargin - leftMargin, 16);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);
  doc.text('INVENTORY AUDIT INTEGRITY SEAL', leftMargin + 4, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
  doc.text(
    `Branch Seal: "${bizProfile?.companyStamp || 'DUKA OS HQ'}" | Active Branch: ${currentBranch} | Powered by DEV TEK INNOVATION`,
    leftMargin + 4,
    y + 11
  );

  doc.save(`Inventory_Report_${currentBranch}_${new Date().toISOString().split('T')[0]}.pdf`);
};

export interface DashboardKpiReportData {
  branchName: string;
  userEmail: string;
  totalRevenueSum: number;
  totalSalesCount: number;
  avgTicketValue: number;
  totalInvoicesCount: number;
  totalRegisteredClients: number;
  activeCustomersCount: number;
  avgRevenuePerCustomer: number;
  totalPendingBills: number;
  pendingInvoicesTotal: number;
  lowStockCount: number;
  zeroStockCount: number;
  totalCatalogProducts: number;
  fiveDayTrend?: { label: string; sales: number; expenses: number }[];
}

/**
 * Exports Dashboard KPI Summary Cards metrics to a clean, executive PDF report in 100% English.
 */
export const exportKpiSummaryToPDF = (
  data: DashboardKpiReportData,
  profile?: BusinessConfig | null
) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const bizProfile = profile || db.getProfile();
  const leftMargin = 14;
  const rightMargin = 196;
  const contentWidth = rightMargin - leftMargin;
  let y = 18;

  const colPrimary = [15, 23, 42]; // Slate 900
  const colTextMuted = [100, 116, 139]; // Slate 500
  const colSuccess = [15, 23, 42]; // Slate 900
  const colBlue = [51, 65, 85]; // Slate 700
  const colAmber = [71, 85, 105]; // Slate 600
  const colDanger = [30, 41, 59]; // Slate 800

  // --- HEADER ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  doc.text((bizProfile?.name || 'DUKA OS ENTERPRISE').toUpperCase(), leftMargin, y);

  doc.setFontSize(12.5);
  doc.text('EXECUTIVE KPI SUMMARY REPORT', rightMargin, y, { align: 'right' });

  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
  const addr = `${bizProfile?.address || 'Dar es Salaam'}, ${bizProfile?.country || 'Tanzania'}`;
  const metaLine = `Branch: ${data.branchName} | TIN: ${bizProfile?.tinNumber || '111-222-333'} | VAT: ${bizProfile?.vatNumber || 'VAT-444-555'}`;
  doc.text(addr, leftMargin, y);
  doc.text(metaLine, leftMargin, y + 4.2);

  const now = new Date();
  const dateStr = now.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
  doc.text(`Generated: ${dateStr} at ${timeStr}`, rightMargin, y, { align: 'right' });
  doc.text(`Prepared By: ${data.userEmail || 'System Administrator'}`, rightMargin, y + 4.2, { align: 'right' });

  y += 11;

  // Divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(leftMargin, y, rightMargin, y);

  y += 8;

  // --- SECTION 1: 2x2 KPI SUMMARY CARDS GRID ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  doc.text('KEY PERFORMANCE INDICATORS (KPI OVERVIEW)', leftMargin, y);

  y += 5;

  const cardGap = 6;
  const cardWidth = (contentWidth - cardGap) / 2;
  const cardHeight = 28;

  const drawKpiCard = (
    xPos: number,
    yPos: number,
    title: string,
    mainValue: string,
    subText: string,
    accentColor: number[]
  ) => {
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(xPos, yPos, cardWidth, cardHeight, 2.5, 2.5, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.roundedRect(xPos, yPos, cardWidth, cardHeight, 2.5, 2.5, 'S');

    // Left accent bar
    doc.setFillColor(accentColor[0], accentColor[1], accentColor[2]);
    doc.rect(xPos, yPos + 3, 1.5, cardHeight - 6, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
    doc.text(title.toUpperCase(), xPos + 5, yPos + 7);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
    doc.text(mainValue, xPos + 5, yPos + 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(accentColor[0], accentColor[1], accentColor[2]);
    doc.text(subText, xPos + 5, yPos + 23);
  };

  // Row 1
  drawKpiCard(
    leftMargin,
    y,
    'Total Revenue',
    `TZS ${data.totalRevenueSum.toLocaleString()}`,
    `${data.totalSalesCount} recorded sales | Avg: TZS ${data.avgTicketValue.toLocaleString()}`,
    colSuccess
  );

  drawKpiCard(
    leftMargin + cardWidth + cardGap,
    y,
    'Registered Customers',
    `${data.totalRegisteredClients.toLocaleString()} Accounts`,
    `${data.activeCustomersCount} active buyers | Avg: TZS ${data.avgRevenuePerCustomer.toLocaleString()}`,
    colBlue
  );

  y += cardHeight + 5;

  // Row 2
  drawKpiCard(
    leftMargin,
    y,
    'Pending Invoices',
    `${data.totalPendingBills} ${data.totalPendingBills === 1 ? 'Invoice' : 'Invoices'}`,
    `Balance Due: TZS ${data.pendingInvoicesTotal.toLocaleString()}`,
    colAmber
  );

  drawKpiCard(
    leftMargin + cardWidth + cardGap,
    y,
    'Inventory Alerts',
    `${data.lowStockCount} ${data.lowStockCount === 1 ? 'Item' : 'Items'}`,
    `${data.zeroStockCount} out of stock | ${data.totalCatalogProducts} total SKUs`,
    data.lowStockCount > 0 ? colDanger : colSuccess
  );

  y += cardHeight + 10;

  // --- SECTION 2: DETAILED KPI BREAKDOWN TABLE ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  doc.text('DETAILED METRIC BREAKDOWN', leftMargin, y);

  y += 4;

  doc.setFillColor(15, 23, 42);
  doc.rect(leftMargin, y, contentWidth, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('KPI Category', leftMargin + 4, y + 5.5);
  doc.text('Metric Description', leftMargin + 56, y + 5.5);
  doc.text('Current Value', rightMargin - 4, y + 5.5, { align: 'right' });

  y += 11;

  const breakdownRows: [string, string, string][] = [
    ['Revenue & Sales', 'Total Gross Revenue (All-Time)', `TZS ${data.totalRevenueSum.toLocaleString()}`],
    ['Revenue & Sales', 'Completed Sales Transactions', `${data.totalSalesCount} transactions`],
    ['Revenue & Sales', 'Average Sale Ticket Value', `TZS ${data.avgTicketValue.toLocaleString()}`],
    ['Revenue & Sales', 'Total Invoice Records Issued', `${data.totalInvoicesCount} records`],
    ['Customer CRM', 'Total Registered Customer Accounts', `${data.totalRegisteredClients} accounts`],
    ['Customer CRM', 'Active Purchasing Customers', `${data.activeCustomersCount} customers`],
    ['Customer CRM', 'Average Revenue per Customer', `TZS ${data.avgRevenuePerCustomer.toLocaleString()}`],
    ['Accounts Receivable', 'Open / Pending Invoices Count', `${data.totalPendingBills} invoices`],
    ['Accounts Receivable', 'Total Outstanding Balance Due', `TZS ${data.pendingInvoicesTotal.toLocaleString()}`],
    ['Inventory Health', 'SKUs at or Below Reorder Threshold', `${data.lowStockCount} SKUs`],
    ['Inventory Health', 'Depleted / Out-of-Stock Items (0 Qty)', `${data.zeroStockCount} items`],
    ['Inventory Health', 'Total Registered Catalog Products', `${data.totalCatalogProducts} products`],
  ];

  doc.setFontSize(8.2);
  breakdownRows.forEach(([category, desc, val], idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(leftMargin, y - 4, contentWidth, 6.5, 'F');
    }

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
    doc.text(category, leftMargin + 4, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
    doc.text(desc, leftMargin + 56, y);

    doc.setFont('helvetica', 'bold');
    doc.text(val, rightMargin - 4, y, { align: 'right' });

    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.25);
    doc.line(leftMargin, y + 2.5, rightMargin, y + 2.5);

    y += 6.5;
  });

  // --- SECTION 3: 5-DAY FINANCIAL TREND (IF AVAILABLE) ---
  if (data.fiveDayTrend && data.fiveDayTrend.length > 0) {
    y += 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
    doc.text('5-DAY FINANCIAL TREND (SALES VS. EXPENSES)', leftMargin, y);

    y += 4;

    doc.setFillColor(15, 23, 42);
    doc.rect(leftMargin, y, contentWidth, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text('Date', leftMargin + 4, y + 5);
    doc.text('Sales Revenue (TZS)', leftMargin + 75, y + 5, { align: 'right' });
    doc.text('Operating Expenses (TZS)', leftMargin + 130, y + 5, { align: 'right' });
    doc.text('Net Daily Flow (TZS)', rightMargin - 4, y + 5, { align: 'right' });

    y += 10.5;

    data.fiveDayTrend.forEach((day, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(leftMargin, y - 3.8, contentWidth, 6, 'F');
      }
      const net = day.sales - day.expenses;
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
      doc.text(day.label, leftMargin + 4, y);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(colSuccess[0], colSuccess[1], colSuccess[2]);
      doc.text(`TZS ${day.sales.toLocaleString()}`, leftMargin + 75, y, { align: 'right' });

      doc.setTextColor(colDanger[0], colDanger[1], colDanger[2]);
      doc.text(`TZS ${day.expenses.toLocaleString()}`, leftMargin + 130, y, { align: 'right' });

      doc.setFont('helvetica', 'bold');
      if (net >= 0) {
        doc.setTextColor(colSuccess[0], colSuccess[1], colSuccess[2]);
      } else {
        doc.setTextColor(colDanger[0], colDanger[1], colDanger[2]);
      }
      doc.text(`${net >= 0 ? '+' : ''}TZS ${net.toLocaleString()}`, rightMargin - 4, y, { align: 'right' });

      y += 6;
    });
  }

  // --- FOOTER STAMP ---
  y = Math.max(y + 8, 264);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.rect(leftMargin, y, contentWidth, 15);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  doc.text('EXECUTIVE DASHBOARD KPI VERIFICATION SEAL', leftMargin + 4, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
  doc.text(
    `Official Stamp: "${bizProfile?.companyStamp || 'DUKA OS HQ'}" | Branch: ${data.branchName} | Powered by DEV TEK INNOVATION`,
    leftMargin + 4,
    y + 11
  );

  const fileDate = now.toISOString().split('T')[0];
  doc.save(`Dashboard_KPI_Summary_Report_${fileDate}.pdf`);
};

