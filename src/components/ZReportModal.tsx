/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * End-of-Day Z-Report & Cashier Shift Reconciliation Modal
 * Powered by DEV TEK INNOVATION
 */

import React, { useState } from 'react';
import {
  Receipt,
  Printer,
  Send,
  CheckCircle2,
  AlertTriangle,
  X,
  Coins,
  Smartphone,
  Building2,
  CreditCard,
  Clock,
  ShieldCheck,
  Bluetooth
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { db } from '../db';
import { Invoice, Transaction } from '../types';
import {
  isBluetoothSupported,
  getPrinterPaperWidth,
  printZReportThermal
} from '../utils/bluetoothPrinter';

interface ZReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBranch: string;
  activeCashier: string;
  activeShift: string;
  userEmail: string;
}

export default function ZReportModal({
  isOpen,
  onClose,
  currentBranch,
  activeCashier,
  activeShift,
  userEmail
}: ZReportModalProps) {
  const [openingFloat, setOpeningFloat] = useState<number>(0);
  const [countedPhysicalCash, setCountedPhysicalCash] = useState<string>('');
  const [shiftNotes, setShiftNotes] = useState<string>('');
  const [shiftClosedBanner, setShiftClosedBanner] = useState<boolean>(false);
  const [btStatusMsg, setBtStatusMsg] = useState<string | null>(null);
  const [btPrinting, setBtPrinting] = useState(false);

  if (!isOpen) return null;

  const profile = db.getProfile();
  const todayStr = new Date().toISOString().split('T')[0];
  const branches = db.getBranches();
  const branchName =
    currentBranch === 'branch-main'
      ? 'HQ / Main Branch'
      : branches.find(b => b.id === currentBranch)?.name || currentBranch;

  const allTransactions: (Transaction & { paymentMethod?: string; cashierName?: string; shiftName?: string })[] =
    db.getTransactions();
  const allInvoices: Invoice[] = db.getInvoices();

  // Filter today's transactions for current branch
  const todayBranchTx = allTransactions.filter(
    tx => tx.date === todayStr && (!tx.branchId || tx.branchId === currentBranch)
  );
  const todaySalesTx = todayBranchTx.filter(tx => tx.type === 'Sale');
  const todayExpenseTx = todayBranchTx.filter(tx => tx.type === 'Expense');

  // Group sales by payment method
  let cashSales = 0;
  let mobileMoneySales = 0;
  let bankCardSales = 0;

  todaySalesTx.forEach(tx => {
    const method = (tx.paymentMethod || 'Cash').toLowerCase();
    if (
      method.includes('m-pesa') ||
      method.includes('mpesa') ||
      method.includes('tigo') ||
      method.includes('airtel') ||
      method.includes('mobile') ||
      method.includes('lipa') ||
      method.includes('halo')
    ) {
      mobileMoneySales += tx.amount;
    } else if (
      method.includes('bank') ||
      method.includes('card') ||
      method.includes('crdb') ||
      method.includes('nmb') ||
      method.includes('cheque')
    ) {
      bankCardSales += tx.amount;
    } else {
      cashSales += tx.amount;
    }
  });

  // Check today's credit / unpaid invoices
  const todayCreditInvoices = allInvoices.filter(
    inv =>
      inv.invoiceDate === todayStr &&
      (!inv.branchId || inv.branchId === currentBranch) &&
      inv.status !== 'Paid'
  );
  const creditIssuedTotal = todayCreditInvoices.reduce(
    (sum, inv) => sum + Math.max(0, (inv.grandTotal || 0) - (inv.amountPaid || 0)),
    0
  );

  const totalExpensesToday = todayExpenseTx.reduce((sum, tx) => sum + tx.amount, 0);
  const totalGrossRevenueToday = cashSales + mobileMoneySales + bankCardSales;
  const expectedCashInDrawer = Math.max(0, openingFloat + cashSales - totalExpensesToday);

  const countedNumeric = countedPhysicalCash.trim() === '' ? expectedCashInDrawer : Number(countedPhysicalCash) || 0;
  const cashVariance = countedNumeric - expectedCashInDrawer;

  const zReportRef = `ZREP-${todayStr.replace(/-/g, '')}-${currentBranch.slice(-4).toUpperCase()}`;
  const zQrPayload = [
    `DUKA OS END-OF-DAY Z-REPORT`,
    `Store: ${profile?.name || 'Duka OS Enterprise'}`,
    `Ref: ${zReportRef}`,
    `Branch: ${branchName}`,
    `Cashier: ${activeCashier || 'POS Cashier'} (${activeShift})`,
    `Cash Sales: TZS ${cashSales.toLocaleString()}`,
    `Mobile Money: TZS ${mobileMoneySales.toLocaleString()}`,
    `Bank/Card: TZS ${bankCardSales.toLocaleString()}`,
    `Credit Issued: TZS ${creditIssuedTotal.toLocaleString()}`,
    `Expenses: TZS ${totalExpensesToday.toLocaleString()}`,
    `Expected Drawer Cash: TZS ${expectedCashInDrawer.toLocaleString()}`,
    `Counted Cash: TZS ${countedNumeric.toLocaleString()}`,
    `Date: ${todayStr}`
  ].join('\n');

  const handleSendWhatsAppToOwner = () => {
    const ownerPhone = (profile?.whatsapp || profile?.phone || '+255620617098').replace(/\D/g, '');
    const varianceLabel =
      cashVariance === 0
        ? 'BALANCED (TZS 0)'
        : cashVariance > 0
        ? `SURPLUS (+TZS ${cashVariance.toLocaleString()})`
        : `SHORTAGE (-TZS ${Math.abs(cashVariance).toLocaleString()})`;

    const msg =
      `📊 *END-OF-DAY Z-REPORT & SHIFT CLOSING — ${(profile?.name || 'DUKA OS').toUpperCase()}*\n` +
      `📅 *Date:* ${todayStr} | *Ref:* ${zReportRef}\n` +
      `🏢 *Branch:* ${branchName}\n` +
      `👤 *Cashier / Shift:* ${activeCashier || 'POS Cashier'} (${activeShift})\n` +
      `----------------------------------------\n` +
      `💵 *Cash Sales:* TZS ${cashSales.toLocaleString()}\n` +
      `📱 *Mobile Money (M-Pesa/Tigo/Airtel):* TZS ${mobileMoneySales.toLocaleString()}\n` +
      `🏦 *Bank / Card Transfers:* TZS ${bankCardSales.toLocaleString()}\n` +
      `📝 *New Credit / Debt Issued:* TZS ${creditIssuedTotal.toLocaleString()} (${todayCreditInvoices.length} invoices)\n` +
      `📉 *Today's Expenses:* TZS ${totalExpensesToday.toLocaleString()}\n` +
      `----------------------------------------\n` +
      `💰 *TOTAL COLLECTED REVENUE:* TZS ${totalGrossRevenueToday.toLocaleString()}\n` +
      `🗄️ *Expected Cash in Drawer:* TZS ${expectedCashInDrawer.toLocaleString()}\n` +
      `✅ *Actual Counted Cash:* TZS ${countedNumeric.toLocaleString()}\n` +
      `⚖️ *Drawer Reconciliation:* ${varianceLabel}\n` +
      (shiftNotes.trim() ? `📌 *Cashier Notes:* ${shiftNotes.trim()}\n` : '') +
      `----------------------------------------\n` +
      `_Generated by DUKA OS Enterprise — Powered by DEV TEK INNOVATION_`;

    const waUrl = `https://api.whatsapp.com/send?phone=${ownerPhone}&text=${encodeURIComponent(msg)}`;
    const link = document.createElement('a');
    link.href = waUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    db.logAudit(
      'CREATE',
      'ZReportWhatsApp',
      `Dispatched End-of-Day Z-Report (${zReportRef}) for ${activeCashier} to Owner WhatsApp`,
      userEmail
    );
  };

  const handlePrintZReport = () => {
    window.dispatchEvent(
      new CustomEvent('open-print-preview', {
        detail: {
          elementId: 'printable-z-report-slip',
          docTitle: `Z_Report_${zReportRef}`,
          preferredFormat: 'Thermal'
        }
      })
    );
  };

  const handleBluetoothThermalZReport = async () => {
    setBtPrinting(true);
    setBtStatusMsg(null);
    try {
      await printZReportThermal({
        shopName: profile?.name || 'DUKA OS ENTERPRISE',
        branchName,
        reportRef: zReportRef,
        date: todayStr,
        cashier: activeCashier || 'POS Cashier',
        shift: activeShift,
        salesCount: todaySalesTx.length,
        cashSales,
        mobileMoneySales,
        bankCardSales,
        creditIssuedTotal,
        expensesTotal: totalExpensesToday,
        totalCollected: totalGrossRevenueToday,
        expectedDrawerCash: expectedCashInDrawer,
        countedCash: countedNumeric,
        variance: cashVariance
      });
      setBtStatusMsg(`Z-Report (${zReportRef}) printed via Bluetooth Thermal (${getPrinterPaperWidth()}).`);
    } catch (err) {
      setBtStatusMsg(err instanceof Error ? err.message : 'Unable to print via Bluetooth printer.');
    } finally {
      setBtPrinting(false);
    }
  };

  const handleConfirmCloseShift = () => {
    db.logAudit(
      'CREATE',
      'ShiftReconciliation',
      `Closed ${activeShift} for ${activeCashier} (${zReportRef}): Revenue TZS ${totalGrossRevenueToday.toLocaleString()}, Counted Cash TZS ${countedNumeric.toLocaleString()}, Variance TZS ${cashVariance.toLocaleString()}`,
      userEmail
    );
    setShiftClosedBanner(true);
    setTimeout(() => setShiftClosedBanner(false), 5000);
  };

  return (
    <div className="fixed inset-0 z-[135] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden text-slate-900">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-white">End-of-Day Z-Report & Shift Reconciliation</h3>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
                  {zReportRef}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {branchName} • Cashier: <strong className="text-white">{activeCashier || 'POS Cashier'}</strong> ({activeShift})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {shiftClosedBanner && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Shift Z-Report recorded in the permanent audit ledger! You may now print or send via WhatsApp.</span>
            </div>
          )}

          {btStatusMsg && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 font-semibold flex items-center gap-2">
              <Bluetooth className="h-4 w-4 text-blue-600 shrink-0" />
              <span>{btStatusMsg}</span>
            </div>
          )}

          {/* Payment Channel Breakdown Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
              <div className="flex items-center justify-between text-emerald-700">
                <span className="text-[10px] font-bold uppercase">Cash Sales</span>
                <Coins className="h-4 w-4" />
              </div>
              <strong className="font-mono text-sm font-black text-slate-900 block">
                TZS {cashSales.toLocaleString()}
              </strong>
            </div>

            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-1">
              <div className="flex items-center justify-between text-blue-700">
                <span className="text-[10px] font-bold uppercase">Mobile Money</span>
                <Smartphone className="h-4 w-4" />
              </div>
              <strong className="font-mono text-sm font-black text-slate-900 block">
                TZS {mobileMoneySales.toLocaleString()}
              </strong>
            </div>

            <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-1">
              <div className="flex items-center justify-between text-indigo-700">
                <span className="text-[10px] font-bold uppercase">Bank / Card</span>
                <Building2 className="h-4 w-4" />
              </div>
              <strong className="font-mono text-sm font-black text-slate-900 block">
                TZS {bankCardSales.toLocaleString()}
              </strong>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
              <div className="flex items-center justify-between text-amber-700">
                <span className="text-[10px] font-bold uppercase">Credit / Debt</span>
                <CreditCard className="h-4 w-4" />
              </div>
              <strong className="font-mono text-sm font-black text-slate-900 block">
                TZS {creditIssuedTotal.toLocaleString()}
              </strong>
            </div>
          </div>

          {/* Cash Drawer Reconciliation Inputs */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="font-bold text-slate-800 uppercase text-[10px] tracking-wider flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-blue-600" />
              <span>Cash Drawer Reconciliation Calculator</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Opening Drawer Float (TZS)
                </label>
                <input
                  type="number"
                  min={0}
                  value={openingFloat}
                  onChange={e => setOpeningFloat(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-mono text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Actual Physical Cash Counted (TZS)
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder={String(expectedCashInDrawer)}
                  value={countedPhysicalCash}
                  onChange={e => setCountedPhysicalCash(e.target.value)}
                  className="w-full bg-white border border-blue-400 rounded-lg px-3 py-2 font-mono text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  Shift Closing Note (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Handed over to Manager"
                  value={shiftNotes}
                  onChange={e => setShiftNotes(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Printable Z-Report Slip */}
          <div
            id="printable-z-report-slip"
            className="bg-white border-2 border-slate-900 rounded-xl p-4 font-mono text-xs space-y-3"
          >
            <div className="flex items-start justify-between border-b border-dashed border-slate-300 pb-3">
              <div>
                <div className="font-sans font-black text-sm text-slate-900 uppercase">
                  {profile?.name || 'DUKA OS ENTERPRISE'}
                </div>
                <div className="text-[10px] text-slate-500">
                  TIN: {profile?.tinNumber || '111-222-333'} • Branch: {branchName}
                </div>
                <div className="text-[11px] font-bold text-slate-800 mt-1">
                  END-OF-DAY Z-REPORT ({todayStr})
                </div>
                <div className="text-[10px] text-slate-600">
                  Cashier: <strong>{activeCashier || 'POS Cashier'}</strong> • Shift: <strong>{activeShift}</strong>
                </div>
              </div>

              <div className="p-1 bg-white border border-slate-200 rounded-lg shrink-0">
                <QRCodeSVG
                  value={zQrPayload}
                  size={96}
                  level="L"
                  fgColor="#000000"
                  bgColor="#ffffff"
                  includeMargin={true}
                />
              </div>
            </div>

            <div className="space-y-1.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Total Sales Transactions Today:</span>
                <strong>{todaySalesTx.length} Receipt(s)</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cash Sales Collected:</span>
                <strong>TZS {cashSales.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Mobile Money (M-Pesa / Tigo / Airtel):</span>
                <strong>TZS {mobileMoneySales.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Bank / Card Payments:</span>
                <strong>TZS {bankCardSales.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between text-amber-700">
                <span>Unpaid Credit Invoices Issued Today ({todayCreditInvoices.length}):</span>
                <strong>TZS {creditIssuedTotal.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between text-rose-600">
                <span>Recorded Cash Expenses Today ({todayExpenseTx.length}):</span>
                <strong>- TZS {totalExpensesToday.toLocaleString()}</strong>
              </div>
            </div>

            <div className="border-t border-dashed border-slate-300 pt-2.5 space-y-1.5 text-xs">
              <div className="flex justify-between font-bold text-slate-900">
                <span>TOTAL COLLECTED REVENUE (CASH + MOBILE + BANK):</span>
                <span>TZS {totalGrossRevenueToday.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>Expected Cash in Drawer (Float + Cash - Expenses):</span>
                <strong>TZS {expectedCashInDrawer.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between text-slate-900">
                <span>Actual Physical Cash Counted:</span>
                <strong>TZS {countedNumeric.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between items-center pt-1">
                <span className="font-bold">Drawer Variance / Status:</span>
                <span
                  className={`px-2 py-0.5 rounded font-bold text-[10px] uppercase ${
                    cashVariance === 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : cashVariance > 0
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {cashVariance === 0
                    ? '✓ BALANCED (TZS 0)'
                    : cashVariance > 0
                    ? `SURPLUS (+TZS ${cashVariance.toLocaleString()})`
                    : `SHORTAGE (-TZS ${Math.abs(cashVariance).toLocaleString()})`}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[9px] text-slate-400">
              <span>Ref: {zReportRef}</span>
              <span>DUKA OS • DEV TEK INNOVATION</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleConfirmCloseShift}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>Log & Reconcile Shift</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSendWhatsAppToOwner}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send Z-Report to Owner WhatsApp</span>
            </button>

            {isBluetoothSupported() && (
              <button
                type="button"
                disabled={btPrinting}
                onClick={() => void handleBluetoothThermalZReport()}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs disabled:opacity-50"
              >
                <Bluetooth className="h-3.5 w-3.5" />
                <span>{btPrinting ? 'Printing BT...' : `BT Thermal (${getPrinterPaperWidth()})`}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrintZReport}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Z-Report</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
