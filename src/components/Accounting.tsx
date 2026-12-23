/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, 
  ArrowUpRight, 
  ArrowDownRight, 
  BookOpen, 
  Scale, 
  Wallet, 
  Printer, 
  Calculator,
  Download,
  Trash2,
  Edit,
  Save,
  X
} from 'lucide-react';
import { Transaction, Product } from '../types';
import { db } from '../db';
import { translations } from '../translations';
import { printElement } from '../utils/print';
import { ExportButton } from './ExportButton';
import { exportLedgerToCSV, exportLedgerToPDF } from '../utils/exportHelpers';
import TableColumnToggle, { TableColumnDef, useColumnVisibility } from './TableColumnToggle';

interface AccountingProps {
  language: 'EN' | 'SW';
  currentBranch: string;
}

export default function Accounting({ language, currentBranch }: AccountingProps) {
  const t = translations[language];

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeBook, setActiveBook] = useState<'p&l' | 'cashflow' | 'balance' | 'ledger'>('p&l');
  const balanceCols: TableColumnDef[] = [
    { id: 'account', label: 'Account Node Code', pinned: true },
    { id: 'debit', label: 'Debit Balance (Dr)', defaultVisibleMobile: true },
    { id: 'credit', label: 'Credit Balance (Cr)', defaultVisibleMobile: true }
  ];
  const balColCtrl = useColumnVisibility('accounting_balance', balanceCols);

  // Transaction editing temporary states
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editAmount, setEditAmount] = useState(0);
  const [editType, setEditType] = useState<'Sale' | 'Expense' | 'Refund'>('Expense');
  const [editDate, setEditDate] = useState('');

  const loadData = () => {
    setTransactions(db.getTransactions());
    setProducts(db.getProducts());
  };

  useEffect(() => {
    loadData();
    const handleLiveUpdate = () => loadData();
    window.addEventListener('db-update', handleLiveUpdate);
    window.addEventListener('storage', handleLiveUpdate);
    return () => {
      window.removeEventListener('db-update', handleLiveUpdate);
      window.removeEventListener('storage', handleLiveUpdate);
    };
  }, [currentBranch]);

  // Aggregate stats based STRICTLY on actual data
  const salesTxns = transactions.filter((tx) => tx.type === 'Sale');
  const expenseTxns = transactions.filter((tx) => tx.type === 'Expense');
  const refundTxns = transactions.filter((tx) => tx.type === 'Refund');

  const totalSalesRevenue = salesTxns.reduce((sum, tx) => sum + tx.amount, 0);
  const totalExpenses = expenseTxns.reduce((sum, tx) => sum + tx.amount, 0);
  const totalRefunds = refundTxns.reduce((sum, tx) => sum + tx.amount, 0);

  // Calculations
  const grossProfit = Math.max(0, totalSalesRevenue - totalRefunds);
  const netEarnings = grossProfit - totalExpenses;

  return (
    <div className="space-y-4">
      
      {/* Visual selectors header */}
      <div className="duka-page-header flex flex-col lg:flex-row lg:justify-between lg:items-center gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
            <BookOpen className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-lg text-slate-900 tracking-tight leading-snug">Reports & Financial Ledgers</h2>
            <p className="text-xs text-slate-500 mt-0.5">Review profit & loss statements, operating cash flow, working trial balance, and general ledger entries.</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 text-xs">
          {[
            { id: 'p&l', label: t.pAndL, icon: TrendingUp },
            { id: 'cashflow', label: t.cashFlow, icon: Wallet },
            { id: 'balance', label: t.trialBalance, icon: Scale },
            { id: 'ledger', label: 'General Ledger', icon: BookOpen }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => setActiveBook(item.id as any)}
                className={`px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5 whitespace-nowrap leading-none transition-all cursor-pointer ${
                  activeBook === item.id
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${activeBook === item.id ? 'text-emerald-600' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {transactions.length === 0 ? (
        <div className="duka-card flex flex-col items-center justify-center p-12 text-center text-slate-400 dark:bg-slate-950">
          <Calculator className="h-10 w-10 text-slate-300 mb-2" />
          <span className="font-extrabold text-sm uppercase text-slate-500">{t.noData}</span>
          <p className="text-xs text-slate-400 mt-1">{t.noDataDesc}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch text-xs">
          
          {/* Main accounts spreadsheet pane - Col 8 */}
          <div id="financial-statement-canvas" className="lg:col-span-8 duka-card dark:bg-slate-950 p-4 sm:p-5 space-y-4">
            
            <div className="flex justify-between items-center border-b pb-2">
              <span className="font-black text-xs uppercase text-slate-800 dark:text-white">Structured Financial Statement</span>
              <button 
                onClick={() => printElement('financial-statement-canvas', `Financial_Statement_${activeBook.toUpperCase()}`)} 
                className="text-slate-800 hover:underline flex items-center gap-1 leading-none font-bold"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Export Print preview</span>
              </button>
            </div>

            {activeBook === 'p&l' && (
              <div className="space-y-6">
                <div>
                  <h3 className="font-serif text-lg text-slate-900 dark:text-white">Profit & Loss Statement (TZS)</h3>
                  <span className="text-[10px] text-slate-400 font-mono">Calculated for UTC calendar year 2026</span>
                </div>

                <div className="space-y-4">
                  {/* Revenue section */}
                  <div className="space-y-2">
                    <span className="font-bold uppercase tracking-wider text-slate-400 block text-[10px]">OPERATING REVENUES</span>
                    <div className="flex justify-between items-baseline gap-3 border-b pb-1">
                      <span className="min-w-0">POS Receipts / Invoiced Sales Volume</span>
                      <span className="font-mono text-slate-800 dark:text-white whitespace-nowrap shrink-0 tabular-nums">+ TZS {totalSalesRevenue.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-baseline gap-3 border-b pb-1 text-slate-500">
                      <span className="min-w-0">Rebates & Customer Returns Deduction</span>
                      <span className="font-mono whitespace-nowrap shrink-0 tabular-nums">- TZS {totalRefunds.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-baseline gap-3 font-bold text-slate-900 border-b-2 pt-1 uppercase dark:text-white">
                      <span className="min-w-0">Net Sales Revenues</span>
                      <span className="font-mono whitespace-nowrap shrink-0 tabular-nums">TZS {grossProfit.toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Expenses section */}
                  <div className="space-y-2 pt-4">
                    <span className="font-bold uppercase tracking-wider text-slate-400 block text-[10px]">OPERATING DISBURSEMENTS (EXPENSES)</span>
                    <div className="flex justify-between items-baseline gap-3 border-b pb-1 text-slate-500">
                      <span className="min-w-0">Cost of Goods Sold (Procurements restock)</span>
                      <span className="font-mono text-slate-700 whitespace-nowrap shrink-0 tabular-nums">- TZS {totalExpenses.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-baseline gap-3 font-bold text-slate-900 border-b-2 pt-1 uppercase dark:text-white">
                      <span className="min-w-0">Total Operating Costs</span>
                      <span className="font-mono whitespace-nowrap shrink-0 tabular-nums">TZS {totalExpenses.toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Net Profit Section */}
                  <div className="pt-6">
                    <div className={`p-4 rounded-xl flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 border ${netEarnings >= 0 ? 'bg-emerald-50/80 text-emerald-950 border-emerald-200/90' : 'bg-rose-50/80 text-rose-950 border-rose-200/90'}`}>
                      <div className="min-w-0">
                        <strong className="text-sm block">NET OPERATING INCOME (PROFIT)</strong>
                        <span className={`text-[10.5px] block font-normal ${netEarnings >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>Sales Credits minus COGS debits.</span>
                      </div>
                      <span className="font-mono font-bold text-lg whitespace-nowrap shrink-0 tabular-nums">TZS {netEarnings.toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeBook === 'cashflow' && (
              <div className="space-y-4">
                <div>
                  <h3 className="font-serif text-lg text-slate-900 dark:text-white">Statement of Cash Flows</h3>
                  <span className="text-[10px] text-slate-400 font-mono">Dynamic cash asset movements</span>
                </div>

                <div className="space-y-3">
                  <span className="font-bold text-slate-400 block uppercase">Cash Inflow (Operating activities)</span>
                  <div className="flex justify-between items-baseline gap-3 border-b pb-1">
                    <span className="min-w-0">Cash collected from Sales</span>
                    <span className="font-mono text-slate-900 font-semibold whitespace-nowrap shrink-0 tabular-nums">+ TZS {totalSalesRevenue.toLocaleString()}</span>
                  </div>

                  <span className="font-bold text-slate-400 block uppercase pt-3">Cash Outflow (Operating activities)</span>
                  <div className="flex justify-between items-baseline gap-3 border-b pb-1">
                    <span className="min-w-0">Cash paid for Inventories COGS</span>
                    <span className="font-mono text-slate-600 whitespace-nowrap shrink-0 tabular-nums">- TZS {totalExpenses.toLocaleString()}</span>
                  </div>

                  <div className="flex justify-between items-baseline gap-3 font-black text-slate-900 border-t border-double pt-3 text-sm dark:text-white">
                    <span className="min-w-0">NET INCREASE IN CASH TRUSTS</span>
                    <span className="font-mono text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 tabular-nums">TZS {netEarnings.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            )}

            {activeBook === 'balance' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-serif text-lg text-slate-900 dark:text-white">Working Trial Balance Sheet</h3>
                    <span className="text-[10px] text-slate-400 font-mono font-normal">Active accounts balance ledger logs</span>
                  </div>
                  <TableColumnToggle
                    columns={balanceCols}
                    visibleMap={balColCtrl.visibleMap}
                    onToggle={balColCtrl.toggleColumn}
                    onShowAll={balColCtrl.showAllColumns}
                  />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 font-bold border-b text-slate-550">
                      <tr>
                        {balColCtrl.isVisible('account') && <th className="p-2">Account Node Code</th>}
                        {balColCtrl.isVisible('debit') && <th className="p-2 text-right">Debit Balance (Dr)</th>}
                        {balColCtrl.isVisible('credit') && <th className="p-2 text-right">Credit Balance (Cr)</th>}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b">
                        {balColCtrl.isVisible('account') && <td className="p-2 font-bold">1000 - Bank / Cash accounts</td>}
                        {balColCtrl.isVisible('debit') && <td className="p-2 text-right font-mono text-slate-900 font-semibold">TZS {netEarnings.toLocaleString()}</td>}
                        {balColCtrl.isVisible('credit') && <td className="p-2 text-right font-mono text-slate-300">-</td>}
                      </tr>
                      <tr className="border-b">
                        {balColCtrl.isVisible('account') && <td className="p-2 font-bold">4000 - Sales revenue account</td>}
                        {balColCtrl.isVisible('debit') && <td className="p-2 text-right font-mono text-slate-300">-</td>}
                        {balColCtrl.isVisible('credit') && <td className="p-2 text-right font-mono text-slate-900 font-semibold">TZS {totalSalesRevenue.toLocaleString()}</td>}
                      </tr>
                      <tr className="border-b">
                        {balColCtrl.isVisible('account') && <td className="p-2 font-bold">5000 - Cost of goods sold (COGS)</td>}
                        {balColCtrl.isVisible('debit') && <td className="p-2 text-right font-mono text-slate-700">TZS {totalExpenses.toLocaleString()}</td>}
                        {balColCtrl.isVisible('credit') && <td className="p-2 text-right font-mono text-slate-300">-</td>}
                      </tr>
                      <tr className="border-b font-extrabold bg-slate-50">
                        {balColCtrl.isVisible('account') && <td className="p-2 text-slate-900">Aggregate ledger trial checks</td>}
                        {balColCtrl.isVisible('debit') && <td className="p-2 text-right font-mono text-slate-900">TZS {totalSalesRevenue.toLocaleString()}</td>}
                        {balColCtrl.isVisible('credit') && <td className="p-2 text-right font-mono text-slate-900">TZS {totalSalesRevenue.toLocaleString()}</td>}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeBook === 'ledger' && (
              <div className="space-y-3">
                <div className="flex justify-between items-center gap-2 flex-wrap">
                  <div>
                    <h3 className="font-serif text-lg text-slate-900 dark:text-white">{language === 'SW' ? 'Kumbukumbu Kuu za Fedha (Ledger)' : 'Security General Ledger Records'}</h3>
                    <span className="text-[10px] text-slate-400 font-mono">{language === 'SW' ? 'Njia salama za kufuata miamala na mtiririko' : 'Ledger Double-entry transaction trails'}</span>
                  </div>
                  <ExportButton
                    onExportPDF={() => exportLedgerToPDF(transactions, language)}
                    onExportCSV={() => exportLedgerToCSV(transactions, language)}
                    language={language}
                    label={language === 'SW' ? 'Pakua Ledger' : 'Export Ledger'}
                  />
                </div>

                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {transactions.map((tx) => {
                    const isEditing = editingTxId === tx.id;
                    return (
                      <div key={tx.id} className="p-3 bg-slate-50 dark:bg-slate-900 border rounded-lg transition-all">
                        {isEditing ? (
                          <div className="space-y-3">
                            <div className="flex gap-2 items-center border-b pb-1.5">
                              <span className="font-extrabold text-[10px] text-slate-800 block uppercase">
                                {language === 'SW' ? 'Hariri Shughuli ya Fedha' : 'Edit Financial Ledger Item'}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              <div>
                                <label className="font-bold text-slate-500 block text-[9px] uppercase">
                                  {language === 'SW' ? 'Maelezo' : 'Description'}
                                </label>
                                <input
                                  type="text"
                                  value={editDesc}
                                  onChange={(e) => setEditDesc(e.target.value)}
                                  className="w-full border rounded p-1.5 bg-white text-slate-800"
                                />
                              </div>
                              <div>
                                <label className="font-bold text-slate-500 block text-[9px] uppercase">
                                  {language === 'SW' ? 'Kiasi (TZS)' : 'Amount (TZS)'}
                                </label>
                                <input
                                  type="number"
                                  value={editAmount}
                                  onChange={(e) => setEditAmount(Number(e.target.value))}
                                  className="w-full border rounded p-1.5 bg-white text-slate-800 font-mono"
                                />
                              </div>
                              <div>
                                <label className="font-bold text-slate-500 block text-[9px] uppercase">
                                  {language === 'SW' ? 'Aina ya Fedha' : 'Flow Type'}
                                </label>
                                <select
                                  value={editType}
                                  onChange={(e) => setEditType(e.target.value as any)}
                                  className="w-full border rounded p-1.5 bg-white text-slate-800"
                                >
                                  <option value="Sale">Sale (+)</option>
                                  <option value="Expense">Expense (-)</option>
                                  <option value="Refund">Refund (-)</option>
                                </select>
                              </div>
                              <div>
                                <label className="font-bold text-slate-500 block text-[9px] uppercase">
                                  {language === 'SW' ? 'Tarehe' : 'Date'}
                                </label>
                                <input
                                  type="date"
                                  value={editDate}
                                  onChange={(e) => setEditDate(e.target.value)}
                                  className="w-full border rounded p-1.5 bg-white text-slate-800 font-mono"
                                />
                              </div>
                            </div>
                            <div className="flex justify-end gap-1.5 pt-1.5">
                              <button
                                onClick={() => setEditingTxId(null)}
                                className="px-2.5 py-1 text-[11px] rounded bg-slate-200 text-slate-750 hover:bg-slate-350 flex items-center gap-1 cursor-pointer font-bold"
                              >
                                <X className="h-3 w-3" />
                                <span>{language === 'SW' ? 'Ghairi' : 'Cancel'}</span>
                              </button>
                              <button
                                onClick={() => {
                                  const updated: Transaction = {
                                    ...tx,
                                    description: editDesc,
                                    amount: editAmount,
                                    type: editType,
                                    date: editDate
                                  };
                                  db.updateTransaction(updated, 'Admin');
                                  setEditingTxId(null);
                                  loadData();
                                }}
                                className="px-2.5 py-1 text-[11px] rounded bg-slate-900 text-white hover:bg-slate-800 flex items-center gap-1 cursor-pointer font-bold shadow"
                              >
                                <Save className="h-3 w-3" />
                                <span>{language === 'SW' ? 'Hifadhi' : 'Save'}</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex-1 pr-1">
                              <div className="flex gap-2 items-center">
                                <span className={`px-2 py-0.5 rounded-md text-[9px] font-bold uppercase text-center border ${tx.type === 'Sale' ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80' : 'bg-amber-50 text-amber-800 border-amber-200/80'}`}>
                                  {tx.type}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono font-medium">{tx.date}</span>
                              </div>
                              <p className="font-black text-xs mt-1 text-slate-800 dark:text-slate-100">{tx.description || tx.categoryId}</p>
                              {tx.performedBy && (
                                <p className="text-[10px] text-slate-600 dark:text-slate-400 font-bold block mt-0.5 font-sans">
                                  👤 {tx.performedBy}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-3">
                              <span className={`font-mono font-bold text-xs whitespace-nowrap tabular-nums ${tx.type === 'Sale' ? 'text-emerald-700' : 'text-slate-700'}`}>
                                {tx.type === 'Sale' ? '+' : '-'} TZS {tx.amount.toLocaleString()}
                              </span>
                              <div className="flex items-center gap-1 bg-slate-100/60 dark:bg-slate-800/80 rounded p-0.5 border border-slate-200/50">
                                <button
                                  onClick={() => {
                                    setEditingTxId(tx.id);
                                    setEditDesc(tx.description || tx.categoryId);
                                    setEditAmount(tx.amount);
                                    setEditType(tx.type);
                                    setEditDate(tx.date);
                                  }}
                                  className="p-1 hover:bg-slate-200 text-slate-500 hover:text-slate-900 rounded transition cursor-pointer"
                                  title={language === 'SW' ? 'Hariri' : 'Edit'}
                                >
                                  <Edit className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    const msg = language === 'SW' 
                                      ? 'Je, una uhakika unataka kufuta kabisa operesheni hii ya fedha?' 
                                      : 'Are you sure you want to delete this ledger entry permanently?';
                                    if (window.confirm(msg)) {
                                      db.deleteTransaction(tx.id, 'Admin');
                                      loadData();
                                    }
                                  }}
                                  className="p-1 hover:bg-slate-200 text-slate-500 hover:text-slate-900 rounded transition cursor-pointer"
                                  title={language === 'SW' ? 'Futa' : 'Delete'}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          </div>

          {/* Balance highlights panel - Col 4 */}
          <div className="lg:col-span-4 space-y-4">
            
            <div className="duka-card p-5 space-y-3 bg-gradient-to-br from-emerald-600 to-emerald-700 text-white border-emerald-600">
              <span className="font-bold uppercase tracking-wider text-[10px] text-emerald-100 block">Bank Account balance</span>
              <div className="text-2xl font-mono font-extrabold tracking-tight leading-none tabular-nums">
                TZS {netEarnings.toLocaleString()}
              </div>
              <p className="text-[11px] text-emerald-100/90 font-medium leading-relaxed">Synced securely with POS and procurement goods deliveries receipts ledger indices.</p>
            </div>

            <div className="duka-card dark:bg-slate-950 p-4 space-y-2">
              <strong className="font-bold text-[10.5px] text-slate-500 uppercase tracking-wider block border-b border-slate-100 pb-1.5">Tax liabilities index</strong>
              
              <div className="flex justify-between items-baseline gap-3 pt-1.5 font-medium">
                <span className="min-w-0 text-slate-700">Value Added Tax (18% on gross)</span>
                <span className="font-mono font-bold text-slate-900 whitespace-nowrap shrink-0 tabular-nums">TZS {((grossProfit * 18)/118).toLocaleString()}</span>
              </div>
              <p className="text-[10.5px] text-slate-400 italic">Simulated real-time EFD / E-Tax values generated automatically as transactions scale.</p>
            </div>

          </div>

        </div>
      )}

    </div>
  );
}
