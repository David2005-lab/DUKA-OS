/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  RefreshCw,
  AlertCircle,
  FilePieChart,
  Lightbulb,
  CheckCircle,
  Database,
  TrendingUp,
  TrendingDown,
  Package,
  Percent,
  Award,
  BarChart3
} from 'lucide-react';
import { db } from '../db';

interface AIAssistantProps {
  language?: 'EN' | 'SW';
}

export default function AIAssistant(_props: AIAssistantProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [auditData, setAuditData] = useState<{
    totalSales: number;
    totalExpenses: number;
    netCash: number;
    cashSales: number;
    mobileSales: number;
    bankSales: number;
    totalProducts: number;
    totalInvoices: number;
    outstandingReceivables: number;
    lowStock: any[];
    highMargin: any[];
    recommendations: { title: string; detail: string; category: string }[];
  } | null>(null);

  const runPerformanceAnalysis = async () => {
    setLoading(true);
    setErrorMsg('');

    await new Promise(resolve => setTimeout(resolve, 350));

    const products = db.getProducts();
    const transactions = db.getTransactions();
    const invoices = db.getInvoices();

    try {
      const totalProducts = products.length;

      let totalSales = 0;
      let totalExpenses = 0;
      let cashSales = 0;
      let bankSales = 0;
      let mobileSales = 0;

      transactions.forEach(t => {
        const amt = Number(t.amount) || 0;
        if (t.type === 'Sale') {
          totalSales += amt;
          const pm = (t.paymentMethod || 'Cash').toLowerCase();
          if (pm.includes('cash')) {
            cashSales += amt;
          } else if (
            pm.includes('mobile') ||
            pm.includes('tigopesa') ||
            pm.includes('mpesa') ||
            pm.includes('m-pesa') ||
            pm.includes('airtel') ||
            pm.includes('money')
          ) {
            mobileSales += amt;
          } else {
            bankSales += amt;
          }
        } else if (t.type === 'Expense') {
          totalExpenses += amt;
        }
      });

      const netCash = totalSales - totalExpenses;

      const lowStockProducts = products.filter(p => {
        const level = typeof p.reorderLevel === 'number' ? p.reorderLevel : 5;
        return p.quantity <= level;
      });

      const marginProducts = products
        .map(p => {
          const bp = Number(p.costPrice) || 0;
          const rp = Number(p.sellingPrice) || 0;
          let margin = 0;
          if (rp > 0 && bp > 0) {
            margin = ((rp - bp) / rp) * 100;
          } else if (rp > 0 && bp === 0) {
            margin = 100;
          }
          return { ...p, margin, bp, rp };
        })
        .filter(p => p.margin > 0)
        .sort((a, b) => b.margin - a.margin);

      const highMarginProducts = marginProducts.slice(0, 5);

      const unpaidInvoices = invoices.filter(inv => inv.status !== 'Paid' && inv.status !== 'Cancelled');
      const outstandingReceivables = unpaidInvoices.reduce(
        (sum, inv) => sum + Math.max(0, (inv.grandTotal || 0) - (inv.amountPaid || 0)),
        0
      );

      const recommendations: { title: string; detail: string; category: string }[] = [];

      if (netCash > 0 && lowStockProducts.length > 0) {
        recommendations.push({
          category: 'Inventory & Working Capital',
          title: 'Restock High-Velocity Low-Stock Items',
          detail: `Your net operating cash flow is TZS ${netCash.toLocaleString()}, and ${lowStockProducts.length} product(s) are at or below their reorder threshold. Prioritize replenishing top-margin items such as ${highMarginProducts[0]?.name || lowStockProducts[0]?.name} to prevent stockouts.`
        });
      } else if (netCash <= 0 && transactions.length > 0) {
        recommendations.push({
          category: 'Cash Flow Management',
          title: 'Monitor Operating Expenses vs. Sales Volume',
          detail: `Net cash flow is currently TZS ${netCash.toLocaleString()}. Review recent procurement expenses and focus on clearing available in-stock inventory before issuing new non-essential purchase orders.`
        });
      } else {
        recommendations.push({
          category: 'Inventory Stability',
          title: 'Stock Thresholds Are Balanced',
          detail:
            totalProducts > 0
              ? `All ${totalProducts} registered products are currently above their minimum reorder thresholds.`
              : 'No products are registered in the catalog yet. Add products in Inventory & Transfers to begin tracking stock health.'
        });
      }

      if (highMarginProducts.length > 0) {
        recommendations.push({
          category: 'Profitability & Pricing',
          title: `Highlight Top-Margin Product (${highMarginProducts[0].margin.toFixed(1)}% Gross Margin)`,
          detail: `${highMarginProducts[0].name} generates a gross margin of ${highMarginProducts[0].margin.toFixed(1)}% (Cost: TZS ${highMarginProducts[0].bp.toLocaleString()} → Retail: TZS ${highMarginProducts[0].rp.toLocaleString()}). Ensure consistent stock availability at all branches.`
        });
      } else {
        recommendations.push({
          category: 'Pricing Data Completeness',
          title: 'Complete Product Cost & Retail Pricing',
          detail:
            'Enter both acquisition cost prices and retail selling prices for your products to unlock gross margin rankings.'
        });
      }

      if (outstandingReceivables > 0) {
        recommendations.push({
          category: 'Accounts Receivable',
          title: `Follow Up on Outstanding Invoices (TZS ${outstandingReceivables.toLocaleString()})`,
          detail: `You have ${unpaidInvoices.length} open invoice(s) totaling TZS ${outstandingReceivables.toLocaleString()} awaiting payment. Review the Invoices & Billing module to record partial or full collections.`
        });
      } else {
        recommendations.push({
          category: 'Accounts Receivable',
          title: 'No Overdue Receivables Detected',
          detail: 'All issued invoices are currently settled or no pending balances remain open.'
        });
      }

      setAuditData({
        totalSales,
        totalExpenses,
        netCash,
        cashSales,
        mobileSales,
        bankSales,
        totalProducts,
        totalInvoices: invoices.length,
        outstandingReceivables,
        lowStock: lowStockProducts,
        highMargin: highMarginProducts,
        recommendations
      });
      setLastUpdated(new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to complete local business analysis.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runPerformanceAnalysis();
  }, []);

  return (
    <div className="space-y-6 text-xs">
      {/* Page Header */}
      <div className="bg-white border border-slate-200 p-6 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold uppercase tracking-wider">
              Business Intelligence
            </span>
            {lastUpdated && (
              <span className="text-[11px] text-slate-400 font-medium">Last analyzed at {lastUpdated}</span>
            )}
          </div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            Business Performance & Financial Insights
          </h1>
          <p className="text-xs text-slate-500 max-w-2xl">
            Automated analysis of your cash flow, payment channels, gross product margins, and inventory reorder needs based on live business data.
          </p>
        </div>

        <button
          onClick={runPerformanceAnalysis}
          disabled={loading}
          className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Analyzing Data...' : 'Run Performance Analysis'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Context & Data Sources Column */}
        <div className="lg:col-span-3 space-y-4 bg-white p-5 border border-slate-200 rounded-xl">
          <h2 className="font-bold text-xs text-slate-900 uppercase tracking-wider border-b border-slate-100 pb-2.5">
            Data Sources Analyzed
          </h2>

          <div className="space-y-3.5">
            <div className="flex gap-2.5">
              <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block text-slate-900">General Ledger</strong>
                <span className="text-[11px] text-slate-500 block leading-snug mt-0.5">
                  Evaluates recorded POS sales, invoice payments, and procurement expenses.
                </span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <Database className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block text-slate-900">Inventory Catalog</strong>
                <span className="text-[11px] text-slate-500 block leading-snug mt-0.5">
                  Compares branch stock quantities against configured reorder thresholds and unit margins.
                </span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <BarChart3 className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block text-slate-900">Accounts Receivable</strong>
                <span className="text-[11px] text-slate-500 block leading-snug mt-0.5">
                  Monitors unpaid and partially paid customer invoices to highlight outstanding balances.
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
            All calculations run directly against your active workspace records without sending financial data to third-party servers.
          </div>
        </div>

        {/* Right Main Analysis Report */}
        <div className="lg:col-span-9 bg-white p-6 rounded-xl border border-slate-200 min-h-[420px]">
          {loading && (
            <div className="flex flex-col items-center justify-center py-20 text-center space-y-3 text-slate-500">
              <RefreshCw className="h-8 w-8 text-blue-600 animate-spin" />
              <p className="font-semibold text-sm text-slate-800">Analyzing business ledger and inventory records...</p>
              <p className="text-xs text-slate-500">
                Computing cash flow totals, payment channel distribution, and product margins.
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="p-4 bg-rose-50 text-rose-900 border border-rose-200 rounded-xl space-y-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-rose-600" />
                <strong className="font-bold text-xs uppercase block">Analysis Interrupted</strong>
              </div>
              <p className="text-xs leading-relaxed">{errorMsg}</p>
            </div>
          )}

          {!loading && !errorMsg && auditData && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex flex-wrap justify-between items-center border-b border-slate-100 pb-3 gap-2">
                <div className="flex items-center gap-2">
                  <FilePieChart className="h-4 w-4 text-blue-600" />
                  <h2 className="font-bold text-sm text-slate-900">Executive Performance Summary</h2>
                </div>
                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] px-2.5 py-0.5 rounded-md font-semibold">
                  Verified Workspace Data
                </span>
              </div>

              {/* Financial Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="flex justify-between items-center text-slate-500 font-semibold text-xs">
                    <span>Total Sales Revenue</span>
                    <TrendingUp className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="font-mono font-bold text-lg text-slate-900">
                    TZS {auditData.totalSales.toLocaleString()}
                  </div>
                  <span className="text-[11px] text-slate-500 block">Recorded sales transactions</span>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="flex justify-between items-center text-slate-500 font-semibold text-xs">
                    <span>Operating Expenses</span>
                    <TrendingDown className="h-4 w-4 text-rose-600" />
                  </div>
                  <div className="font-mono font-bold text-lg text-slate-900">
                    TZS {auditData.totalExpenses.toLocaleString()}
                  </div>
                  <span className="text-[11px] text-slate-500 block">Recorded procurement & expenses</span>
                </div>

                <div
                  className={`p-4 border rounded-xl space-y-1.5 ${
                    auditData.netCash >= 0
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : 'bg-rose-50/50 border-rose-200'
                  }`}
                >
                  <div className="flex justify-between items-center text-slate-600 font-semibold text-xs">
                    <span>Net Operating Cash Flow</span>
                    <Percent
                      className={`h-4 w-4 ${auditData.netCash >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}
                    />
                  </div>
                  <div
                    className={`font-mono font-bold text-lg ${
                      auditData.netCash >= 0 ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    TZS {auditData.netCash.toLocaleString()}
                  </div>
                  <span className="text-[11px] text-slate-500 block">
                    {auditData.netCash >= 0 ? 'Net operating surplus' : 'Net operating deficit'}
                  </span>
                </div>
              </div>

              {/* Payment Channel Breakdown */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <h3 className="font-bold text-xs text-slate-800">Revenue by Payment Method</h3>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1 font-medium text-slate-700">
                      <span>Cash Payments</span>
                      <span className="font-mono font-bold">TZS {auditData.cashSales.toLocaleString()}</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-emerald-500 h-2 rounded-full"
                        style={{
                          width: `${auditData.totalSales > 0 ? (auditData.cashSales / auditData.totalSales) * 100 : 0}%`
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1 font-medium text-slate-700">
                      <span>Mobile Money</span>
                      <span className="font-mono font-bold">TZS {auditData.mobileSales.toLocaleString()}</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-blue-600 h-2 rounded-full"
                        style={{
                          width: `${
                            auditData.totalSales > 0 ? (auditData.mobileSales / auditData.totalSales) * 100 : 0
                          }%`
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1 font-medium text-slate-700">
                      <span>Bank Transfer & Invoiced Payments</span>
                      <span className="font-mono font-bold">TZS {auditData.bankSales.toLocaleString()}</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-amber-500 h-2 rounded-full"
                        style={{
                          width: `${auditData.totalSales > 0 ? (auditData.bankSales / auditData.totalSales) * 100 : 0}%`
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Inventory Alerts & High-Margin Products */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                      <Package className="h-4 w-4 text-amber-600" />
                      <span>Low Stock Threshold Alerts</span>
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-slate-500">
                      {auditData.lowStock.length} items
                    </span>
                  </div>

                  {auditData.lowStock.length === 0 ? (
                    <div className="text-center py-8 text-slate-500">
                      <span className="text-xs font-medium">
                        All registered products are above their reorder thresholds.
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                      {auditData.lowStock.map((p, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 border border-slate-200 rounded-lg bg-slate-50 flex justify-between items-center text-xs"
                        >
                          <div className="min-w-0 pr-2">
                            <strong className="text-slate-900 block truncate">{p.name}</strong>
                            <p className="text-[11px] text-slate-500 font-mono">SKU: {p.sku}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-rose-600 font-bold font-mono">{p.quantity} units</span>
                            <p className="text-[10px] text-slate-500">Reorder at {p.reorderLevel || 5}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* High Margin Products */}
                <div className="p-4 bg-white border border-slate-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                      <Award className="h-4 w-4 text-blue-600" />
                      <span>Highest Gross Margin Products</span>
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-slate-500">Top ROI</span>
                  </div>

                  {auditData.highMargin.length === 0 ? (
                    <div className="text-center py-8 text-slate-500">
                      <span className="text-xs font-medium">
                        Add products with cost and retail prices to view margin rankings.
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar text-xs">
                      {auditData.highMargin.map((p, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 border border-slate-200 rounded-lg bg-slate-50 flex justify-between items-center gap-2"
                        >
                          <div className="min-w-0">
                            <strong className="text-slate-900 block truncate">
                              {idx + 1}. {p.name}
                            </strong>
                            <p className="text-[11px] text-slate-500 font-mono">
                              Cost: TZS {p.bp.toLocaleString()} → Retail: TZS {p.rp.toLocaleString()}
                            </p>
                          </div>
                          <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-2 py-0.5 rounded-md font-mono shrink-0">
                            {p.margin.toFixed(1)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Actionable Recommendations */}
              <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <h3 className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  <span>Recommended Business Actions</span>
                </h3>

                <div className="space-y-2.5 text-xs leading-relaxed">
                  {auditData.recommendations.map((rec, i) => (
                    <div
                      key={i}
                      className="p-3.5 bg-white border border-slate-200 rounded-lg space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="font-bold text-slate-900">{rec.title}</strong>
                        <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                          {rec.category}
                        </span>
                      </div>
                      <p className="text-slate-600">{rec.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
