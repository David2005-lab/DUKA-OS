/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * End-of-Day Z-Report & Cashier Shift Reconciliation Modal
 * Powered by DEV TEK INNOVATION
 */

import React, { useState, useEffect } from 'react';
import {
  Receipt,
  Printer,
  Send,
  CheckCircle2,
  X,
  Coins,
  Smartphone,
  Building2,
  CreditCard,
  Clock,
  ShieldCheck,
  Bluetooth,
  History
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { db } from '../db';
import { Invoice, Transaction, LanguageCode } from '../types';
import { vaultPut } from '../utils/indexedDbVault';
import {
  isBluetoothSupported,
  getPrinterPaperWidth,
  printZReportThermal
} from '../utils/bluetoothPrinter';

export interface ShiftClosingRecord {
  id: string;
  reportRef: string;
  date: string;
  closedAt: string;
  branchId: string;
  branchName: string;
  cashier: string;
  shift: string;
  totalRevenue: number;
  expectedDrawerCash: number;
  countedCash: number;
  variance: number;
  expectedMobileMoney?: number;
  countedMobileMoney?: number;
  mobileVariance?: number;
  notes?: string;
}

const SHIFT_CLOSINGS_KEY = 'SmartERP_ShiftClosings_v1';

interface ZReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: LanguageCode;
  currentBranch: string;
  activeCashier: string;
  activeShift: string;
  userEmail: string;
}

export default function ZReportModal({
  isOpen,
  onClose,
  language = 'EN',
  currentBranch,
  activeCashier,
  activeShift,
  userEmail
}: ZReportModalProps) {
  const sw = language === 'SW';
  const [openingFloat, setOpeningFloat] = useState<number>(0);
  const [countedPhysicalCash, setCountedPhysicalCash] = useState<string>('');
  const [countedMobileMoney, setCountedMobileMoney] = useState<string>('');
  const [shiftNotes, setShiftNotes] = useState<string>('');
  const [shiftClosedBanner, setShiftClosedBanner] = useState<boolean>(false);
  const [btStatusMsg, setBtStatusMsg] = useState<string | null>(null);
  const [btPrinting, setBtPrinting] = useState(false);
  const [recentClosings, setRecentClosings] = useState<ShiftClosingRecord[]>([]);

  useEffect(() => {
    if (isOpen) {
      try {
        const raw = localStorage.getItem(SHIFT_CLOSINGS_KEY);
        const parsed = raw ? (JSON.parse(raw) as ShiftClosingRecord[]) : [];
        setRecentClosings(Array.isArray(parsed) ? parsed : []);
      } catch {
        setRecentClosings([]);
      }
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const profile = db.getProfile();
  const todayStr = new Date().toISOString().split('T')[0];
  const branches = db.getBranches();
  const branchName =
    currentBranch === 'branch-main'
      ? sw
        ? 'Makao Makuu / Tawi Kuu'
        : 'HQ / Main Branch'
      : branches.find(b => b.id === currentBranch)?.name || currentBranch;

  const allTransactions: (Transaction & { paymentMethod?: string; cashierName?: string; shiftName?: string })[] =
    db.getTransactions();
  const allInvoices: Invoice[] = db.getInvoices();

  const todayBranchTx = allTransactions.filter(
    tx => tx.date === todayStr && (!tx.branchId || tx.branchId === currentBranch)
  );
  const todaySalesTx = todayBranchTx.filter(tx => tx.type === 'Sale');
  const todayExpenseTx = todayBranchTx.filter(tx => tx.type === 'Expense');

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
  const countedMobileNumeric =
    countedMobileMoney.trim() === '' ? mobileMoneySales : Number(countedMobileMoney) || 0;
  const mobileVariance = countedMobileNumeric - mobileMoneySales;
  const combinedVariance = cashVariance + mobileVariance;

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
    const varianceLabel = sw
      ? cashVariance === 0
        ? 'HESABU SAWA (TZS 0)'
        : cashVariance > 0
        ? `ZIADA (+TZS ${cashVariance.toLocaleString()})`
        : `PUNGUFU (-TZS ${Math.abs(cashVariance).toLocaleString()})`
      : cashVariance === 0
      ? 'BALANCED (TZS 0)'
      : cashVariance > 0
      ? `SURPLUS (+TZS ${cashVariance.toLocaleString()})`
      : `SHORTAGE (-TZS ${Math.abs(cashVariance).toLocaleString()})`;

    const mobileVarianceLabel = sw
      ? mobileVariance === 0
        ? 'SIMU SAWA (TZS 0)'
        : mobileVariance > 0
        ? `ZIADA SIMU (+TZS ${mobileVariance.toLocaleString()})`
        : `PUNGUFU SIMU (-TZS ${Math.abs(mobileVariance).toLocaleString()})`
      : mobileVariance === 0
      ? 'MOBILE BALANCED (TZS 0)'
      : mobileVariance > 0
      ? `MOBILE SURPLUS (+TZS ${mobileVariance.toLocaleString()})`
      : `MOBILE SHORTAGE (-TZS ${Math.abs(mobileVariance).toLocaleString()})`;

    const msg = sw
      ? `📊 *RIPOTI YA KUFUNGA SIKU (Z-REPORT) — ${(profile?.name || 'DUKA OS').toUpperCase()}*\n` +
        `📅 *Tarehe:* ${todayStr} | *Namba:* ${zReportRef}\n` +
        `🏢 *Tawi:* ${branchName}\n` +
        `👤 *Cashier / Zamu:* ${activeCashier || 'Cashier wa POS'} (${activeShift})\n` +
        `----------------------------------------\n` +
        `💵 *Mauzo ya Cash:* TZS ${cashSales.toLocaleString()}\n` +
        `📱 *Malipo ya Simu (M-Pesa/Tigo/Airtel):* TZS ${mobileMoneySales.toLocaleString()}\n` +
        `🏦 *Benki / Kadi:* TZS ${bankCardSales.toLocaleString()}\n` +
        `📝 *Mikopo / Madeni Mapya Leo:* TZS ${creditIssuedTotal.toLocaleString()} (${todayCreditInvoices.length} ankara)\n` +
        `📉 *Matumizi ya Leo:* TZS ${totalExpensesToday.toLocaleString()}\n` +
        `----------------------------------------\n` +
        `💰 *JUMLA YA MAPATO YALIYOPOKEWA:* TZS ${totalGrossRevenueToday.toLocaleString()}\n` +
        `🗄️ *Pesa Inayotakiwa Drooni:* TZS ${expectedCashInDrawer.toLocaleString()}\n` +
        `✅ *Cash Iliyohesabiwa:* TZS ${countedNumeric.toLocaleString()} (${varianceLabel})\n` +
        `📲 *Simu Iliyopokelewa:* TZS ${countedMobileNumeric.toLocaleString()} (${mobileVarianceLabel})\n` +
        (shiftNotes.trim() ? `📌 *Maelezo ya Cashier:* ${shiftNotes.trim()}\n` : '') +
        `----------------------------------------\n` +
        `_Imetengenezwa na DUKA OS Enterprise — DEV TEK INNOVATION_`
      : `📊 *END-OF-DAY Z-REPORT & SHIFT CLOSING — ${(profile?.name || 'DUKA OS').toUpperCase()}*\n` +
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
        `✅ *Actual Counted Cash:* TZS ${countedNumeric.toLocaleString()} (${varianceLabel})\n` +
        `📲 *Actual Mobile Money:* TZS ${countedMobileNumeric.toLocaleString()} (${mobileVarianceLabel})\n` +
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
      setBtStatusMsg(
        sw
          ? `Z-Report (${zReportRef}) imechapishwa kupitia Bluetooth (${getPrinterPaperWidth()}).`
          : `Z-Report (${zReportRef}) printed via Bluetooth Thermal (${getPrinterPaperWidth()}).`
      );
    } catch (err) {
      setBtStatusMsg(
        err instanceof Error
          ? err.message
          : sw
          ? 'Imeshindwa kuchapisha kupitia Bluetooth printer.'
          : 'Unable to print via Bluetooth printer.'
      );
    } finally {
      setBtPrinting(false);
    }
  };

  const handleConfirmCloseShift = () => {
    const newClosing: ShiftClosingRecord = {
      id: `shift-${Date.now()}`,
      reportRef: zReportRef,
      date: todayStr,
      closedAt: new Date().toISOString(),
      branchId: currentBranch,
      branchName,
      cashier: activeCashier || 'POS Cashier',
      shift: activeShift,
      totalRevenue: totalGrossRevenueToday,
      expectedDrawerCash: expectedCashInDrawer,
      countedCash: countedNumeric,
      variance: cashVariance,
      expectedMobileMoney: mobileMoneySales,
      countedMobileMoney: countedMobileNumeric,
      mobileVariance,
      notes: shiftNotes.trim() || undefined
    };

    const nextClosings = [newClosing, ...recentClosings].slice(0, 60);
    setRecentClosings(nextClosings);
    try {
      const serializedClosings = JSON.stringify(nextClosings);
      localStorage.setItem(SHIFT_CLOSINGS_KEY, serializedClosings);
      void vaultPut(SHIFT_CLOSINGS_KEY, serializedClosings);
    } catch {
      // ignore storage warning
    }

    db.logAudit(
      'CREATE',
      'ShiftReconciliation',
      `Closed ${activeShift} for ${activeCashier} (${zReportRef}): Revenue TZS ${totalGrossRevenueToday.toLocaleString()}, Counted Cash TZS ${countedNumeric.toLocaleString()} (Var ${cashVariance.toLocaleString()}), Mobile Money TZS ${countedMobileNumeric.toLocaleString()} (Var ${mobileVariance.toLocaleString()})`,
      userEmail
    );
    setShiftClosedBanner(true);
    setTimeout(() => setShiftClosedBanner(false), 5000);
  };

  return (
    <div className="fixed inset-0 z-[135] flex items-center justify-center p-3 sm:p-4 bg-slate-950/45 backdrop-blur-sm">
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden text-slate-900">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-50/90 border-b border-slate-200/80 text-slate-900 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
              <Receipt className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-slate-900">
                  {sw ? 'Funga Siku & Hesabu ya Shift (Z-Report)' : 'End-of-Day Z-Report & Shift Reconciliation'}
                </h3>
                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200/70 text-slate-700">
                  {zReportRef}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {branchName} • {sw ? 'Cashier:' : 'Cashier:'}{' '}
                <strong className="text-slate-900">{activeCashier || 'POS Cashier'}</strong> ({activeShift})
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
          {shiftClosedBanner && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                {sw
                  ? 'Hesabu ya kufunga siku imehifadhiwa kwenye kumbukumbu za kudumu! Sasa unaweza kuchapisha au kutuma WhatsApp.'
                  : 'Shift Z-Report recorded in the permanent audit ledger! You may now print or send via WhatsApp.'}
              </span>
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
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between text-slate-700">
                <span className="text-[10px] font-bold uppercase">{sw ? 'Mauzo ya Cash' : 'Cash Sales'}</span>
                <Coins className="h-4 w-4" />
              </div>
              <strong className="font-mono text-sm font-black text-slate-900 block">
                TZS {cashSales.toLocaleString()}
              </strong>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between text-slate-700">
                <span className="text-[10px] font-bold uppercase">{sw ? 'Lipa kwa Simu' : 'Mobile Money'}</span>
                <Smartphone className="h-4 w-4" />
              </div>
              <strong className="font-mono text-sm font-black text-slate-900 block">
                TZS {mobileMoneySales.toLocaleString()}
              </strong>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between text-slate-700">
                <span className="text-[10px] font-bold uppercase">{sw ? 'Benki / Kadi' : 'Bank / Card'}</span>
                <Building2 className="h-4 w-4" />
              </div>
              <strong className="font-mono text-sm font-black text-slate-900 block">
                TZS {bankCardSales.toLocaleString()}
              </strong>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between text-slate-700">
                <span className="text-[10px] font-bold uppercase">{sw ? 'Mikopo / Madeni' : 'Credit / Debt'}</span>
                <CreditCard className="h-4 w-4" />
              </div>
              <strong className="font-mono text-sm font-black text-slate-900 block">
                TZS {creditIssuedTotal.toLocaleString()}
              </strong>
            </div>
          </div>

          {/* Cash & Mobile Money Reconciliation Inputs */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="font-bold text-slate-800 uppercase text-[10px] tracking-wider flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-slate-800" />
              <span>{sw ? 'Kikokotoo cha Kuhakiki Cash vs Pesa ya Simu' : 'Cash vs Mobile Money Reconciliation Calculator'}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  {sw ? 'Pesa ya Kuanzia Shift (TZS)' : 'Opening Float (TZS)'}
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
                  {sw ? 'Cash Iliyohesabiwa (TZS)' : 'Counted Physical Cash (TZS)'}
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder={String(expectedCashInDrawer)}
                  value={countedPhysicalCash}
                  onChange={e => setCountedPhysicalCash(e.target.value)}
                  className="w-full bg-white border border-slate-400 rounded-lg px-3 py-2 font-mono text-xs font-bold focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  {sw ? 'Pesa ya Simu / Lipa Iliyopokelewa' : 'Actual Mobile Money (TZS)'}
                </label>
                <input
                  type="number"
                  min={0}
                  placeholder={String(mobileMoneySales)}
                  value={countedMobileMoney}
                  onChange={e => setCountedMobileMoney(e.target.value)}
                  className="w-full bg-white border border-slate-400 rounded-lg px-3 py-2 font-mono text-xs font-bold focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                  {sw ? 'Maelezo ya Shift' : 'Shift Closing Note'}
                </label>
                <input
                  type="text"
                  placeholder={sw ? 'Mf. Nimekabidhi kwa Meneja' : 'e.g. Handed over'}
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
                  TIN: {profile?.tinNumber || '111-222-333'} • {sw ? 'Tawi' : 'Branch'}: {branchName}
                </div>
                <div className="text-[11px] font-bold text-slate-800 mt-1">
                  {sw ? `RIPOTI YA KUFUNGA SIKU (${todayStr})` : `END-OF-DAY Z-REPORT (${todayStr})`}
                </div>
                <div className="text-[10px] text-slate-600">
                  Cashier: <strong>{activeCashier || 'POS Cashier'}</strong> • {sw ? 'Zamu' : 'Shift'}:{' '}
                  <strong>{activeShift}</strong>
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
                <span className="text-slate-500">
                  {sw ? 'Jumla ya Risiti za Leo:' : 'Total Sales Transactions Today:'}
                </span>
                <strong>
                  {todaySalesTx.length} {sw ? 'Risiti' : 'Receipt(s)'}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{sw ? 'Mauzo ya Cash:' : 'Cash Sales Collected:'}</span>
                <strong>TZS {cashSales.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {sw ? 'Malipo ya Simu (M-Pesa / Tigo / Airtel):' : 'Mobile Money (M-Pesa / Tigo / Airtel):'}
                </span>
                <strong>TZS {mobileMoneySales.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{sw ? 'Malipo ya Benki / Kadi:' : 'Bank / Card Payments:'}</span>
                <strong>TZS {bankCardSales.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>
                  {sw
                    ? `Ankara za Mkopo Leo (${todayCreditInvoices.length}):`
                    : `Unpaid Credit Invoices Issued Today (${todayCreditInvoices.length}):`}
                </span>
                <strong>TZS {creditIssuedTotal.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>
                  {sw
                    ? `Matumizi ya Fedha Taslimu Leo (${todayExpenseTx.length}):`
                    : `Recorded Cash Expenses Today (${todayExpenseTx.length}):`}
                </span>
                <strong>- TZS {totalExpensesToday.toLocaleString()}</strong>
              </div>
            </div>

            <div className="border-t border-dashed border-slate-300 pt-2.5 space-y-1.5 text-xs">
              <div className="flex justify-between font-bold text-slate-900">
                <span>
                  {sw ? 'JUMLA YA MAPATO (CASH + SIMU + BENKI):' : 'TOTAL COLLECTED REVENUE (CASH + MOBILE + BANK):'}
                </span>
                <span>TZS {totalGrossRevenueToday.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>
                  {sw
                    ? 'Cash Inayotarajiwa Drooni (Mtaji + Cash - Matumizi):'
                    : 'Expected Cash in Drawer (Float + Cash - Expenses):'}
                </span>
                <strong>TZS {expectedCashInDrawer.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between text-slate-900">
                <span>{sw ? 'Pesa Taslimu Iliyohesabiwa:' : 'Actual Physical Cash Counted:'}</span>
                <strong>TZS {countedNumeric.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between items-center pt-0.5">
                <span className="font-bold">{sw ? 'Tofauti ya Cash (Droo):' : 'Cash Drawer Variance:'}</span>
                <span
                  className={`font-bold text-[11px] uppercase ${
                    cashVariance === 0
                      ? 'text-slate-900'
                      : cashVariance > 0
                      ? 'text-slate-700'
                      : 'text-slate-900'
                  }`}
                >
                  {cashVariance === 0
                    ? sw
                      ? '✓ CASH SAWA (TZS 0)'
                      : '✓ BALANCED (TZS 0)'
                    : cashVariance > 0
                    ? sw
                      ? `ZIADA (+TZS ${cashVariance.toLocaleString()})`
                      : `SURPLUS (+TZS ${cashVariance.toLocaleString()})`
                    : sw
                    ? `PUNGUFU (-TZS ${Math.abs(cashVariance).toLocaleString()})`
                    : `SHORTAGE (-TZS ${Math.abs(cashVariance).toLocaleString()})`}
                </span>
              </div>
              <div className="flex justify-between text-slate-900 pt-1 border-t border-dashed border-slate-200">
                <span>{sw ? 'Pesa ya Simu Iliyopokelewa:' : 'Actual Mobile Money Received:'}</span>
                <strong>TZS {countedMobileNumeric.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-bold">{sw ? 'Tofauti ya Simu (M-Pesa/Lipa):' : 'Mobile Money Variance:'}</span>
                <span
                  className={`font-bold text-[11px] uppercase ${
                    mobileVariance === 0
                      ? 'text-slate-900'
                      : mobileVariance > 0
                      ? 'text-slate-700'
                      : 'text-slate-900'
                  }`}
                >
                  {mobileVariance === 0
                    ? sw
                      ? '✓ SIMU SAWA (TZS 0)'
                      : '✓ BALANCED (TZS 0)'
                    : mobileVariance > 0
                    ? sw
                      ? `ZIADA (+TZS ${mobileVariance.toLocaleString()})`
                      : `SURPLUS (+TZS ${mobileVariance.toLocaleString()})`
                    : sw
                    ? `PUNGUFU (-TZS ${Math.abs(mobileVariance).toLocaleString()})`
                    : `SHORTAGE (-TZS ${Math.abs(mobileVariance).toLocaleString()})`}
                </span>
              </div>
              <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                <span className="font-bold">{sw ? 'Tofauti ya Jumla (Cash + Simu):' : 'Combined Shift Variance:'}</span>
                <span
                  className={`font-bold text-[11px] uppercase ${
                    combinedVariance === 0
                      ? 'text-slate-900'
                      : combinedVariance > 0
                      ? 'text-slate-700'
                      : 'text-slate-900'
                  }`}
                >
                  {combinedVariance === 0
                    ? sw
                      ? '✓ HESABU KAMILI SAWA'
                      : '✓ ALL BALANCED (TZS 0)'
                    : combinedVariance > 0
                    ? `+TZS ${combinedVariance.toLocaleString()}`
                    : `-TZS ${Math.abs(combinedVariance).toLocaleString()}`}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-[9px] text-slate-400">
              <span>Ref: {zReportRef}</span>
              <span>DUKA OS • DEV TEK INNOVATION</span>
            </div>
          </div>

          {recentClosings.length > 0 && (
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                <History className="h-3.5 w-3.5 text-slate-500" />
                <span>{sw ? 'Historia ya Kufunga Shift za Hivi Karibuni' : 'Recent Saved Shift Closings'}</span>
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1.5">
                {recentClosings.slice(0, 5).map(rec => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px]"
                  >
                    <div className="min-w-0 truncate">
                      <strong className="text-slate-800">{rec.date}</strong> · {rec.cashier} ({rec.shift})
                    </div>
                    <div className="font-mono shrink-0 flex items-center gap-2">
                      <span className="text-slate-700 font-semibold">
                        TZS {rec.countedCash.toLocaleString()}
                      </span>
                      {typeof rec.countedMobileMoney === 'number' && (
                        <span className="text-slate-600 text-[10px]">
                          · Simu {rec.countedMobileMoney.toLocaleString()}
                        </span>
                      )}
                      <span
                        className={`font-bold ${
                          rec.variance + (rec.mobileVariance || 0) === 0
                            ? 'text-slate-900'
                            : rec.variance + (rec.mobileVariance || 0) > 0
                            ? 'text-slate-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {rec.variance + (rec.mobileVariance || 0) === 0
                          ? sw
                            ? 'Sawa'
                            : 'Balanced'
                          : rec.variance + (rec.mobileVariance || 0) > 0
                          ? `+${(rec.variance + (rec.mobileVariance || 0)).toLocaleString()}`
                          : (rec.variance + (rec.mobileVariance || 0)).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-50/90 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleConfirmCloseShift}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
          >
            <ShieldCheck className="h-4 w-4 text-white" />
            <span>{sw ? 'Hifadhi & Funga Shift' : 'Log & Reconcile Shift'}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSendWhatsAppToOwner}
              className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{sw ? 'Tuma WhatsApp Kwa Mmiliki' : 'Send Z-Report to Owner WhatsApp'}</span>
            </button>

            {isBluetoothSupported() && (
              <button
                type="button"
                disabled={btPrinting}
                onClick={() => void handleBluetoothThermalZReport()}
                className="px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
              >
                <Bluetooth className="h-3.5 w-3.5" />
                <span>{btPrinting ? (sw ? 'Inachapisha...' : 'Printing BT...') : `BT (${getPrinterPaperWidth()})`}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrintZReport}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{sw ? 'Chapa Z-Report' : 'Print Z-Report'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
            >
              {sw ? 'Funga' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
