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

export default function AIAssistant({ language = 'SW' }: AIAssistantProps) {
  const isSw = language === 'SW';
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

  const runPerformanceAnalysis = async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setErrorMsg('');
      await new Promise(resolve => setTimeout(resolve, 350));
    }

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
          category: isSw ? 'Stoki & Mtaji' : 'Inventory & Working Capital',
          title: isSw ? 'Ongeza Bidhaa Zinazokwisha Haraka' : 'Restock High-Velocity Low-Stock Items',
          detail: isSw
            ? `Salio lako halisi la fedha ni TZS ${netCash.toLocaleString()}, na bidhaa ${lowStockProducts.length} zimefikia au ziko chini ya kiwango cha chini cha stoki. Ongeza mzigo wa bidhaa zenye faida kubwa kama ${highMarginProducts[0]?.name || lowStockProducts[0]?.name} kuepuka kukosa bidhaa.`
            : `Your net operating cash flow is TZS ${netCash.toLocaleString()}, and ${lowStockProducts.length} product(s) are at or below their reorder threshold. Prioritize replenishing top-margin items such as ${highMarginProducts[0]?.name || lowStockProducts[0]?.name} to prevent stockouts.`
        });
      } else if (netCash <= 0 && transactions.length > 0) {
        recommendations.push({
          category: isSw ? 'Usimamizi wa Fedha' : 'Cash Flow Management',
          title: isSw ? 'Fuatilia Matumizi dhidi ya Mauzo' : 'Monitor Operating Expenses vs. Sales Volume',
          detail: isSw
            ? `Mtiririko halisi wa fedha ni TZS ${netCash.toLocaleString()}. Kagua gharama za manunuzi za hivi karibuni na lenga kuuza stoki iliyopo kabla ya kuagiza mizigo mingine isiyo ya lazima.`
            : `Net cash flow is currently TZS ${netCash.toLocaleString()}. Review recent procurement expenses and focus on clearing available in-stock inventory before issuing new non-essential purchase orders.`
        });
      } else {
        recommendations.push({
          category: isSw ? 'Utulivu wa Stoki' : 'Inventory Stability',
          title: isSw ? 'Viwango vya Stoki Viko Salama' : 'Stock Thresholds Are Balanced',
          detail:
            totalProducts > 0
              ? (isSw
                  ? `Bidhaa zote ${totalProducts} zilizosajiliwa zipo juu ya kiwango chake cha chini cha stoki.`
                  : `All ${totalProducts} registered products are currently above their minimum reorder thresholds.`)
              : (isSw
                  ? 'Hakuna bidhaa iliyosajiliwa bado. Ongeza bidhaa katika moduli ya Stoki ili kuanza kufuatilia afya ya biashara.'
                  : 'No products are registered in the catalog yet. Add products in Inventory & Transfers to begin tracking stock health.')
        });
      }

      if (highMarginProducts.length > 0) {
        recommendations.push({
          category: isSw ? 'Faida & Bei' : 'Profitability & Pricing',
          title: isSw
            ? `Angazia Bidhaa Yenye Faida Kubwa Zaidi (Faida ya ${highMarginProducts[0].margin.toFixed(1)}%)`
            : `Highlight Top-Margin Product (${highMarginProducts[0].margin.toFixed(1)}% Gross Margin)`,
          detail: isSw
            ? `${highMarginProducts[0].name} inaleta faida ghafi ya ${highMarginProducts[0].margin.toFixed(1)}% (Bei ya Kununua: TZS ${highMarginProducts[0].bp.toLocaleString()} → Bei ya Kuuza: TZS ${highMarginProducts[0].rp.toLocaleString()}). Hakikisha inapatikana muda wote kwenye matawi.`
            : `${highMarginProducts[0].name} generates a gross margin of ${highMarginProducts[0].margin.toFixed(1)}% (Cost: TZS ${highMarginProducts[0].bp.toLocaleString()} → Retail: TZS ${highMarginProducts[0].rp.toLocaleString()}). Ensure consistent stock availability at all branches.`
        });
      } else {
        recommendations.push({
          category: isSw ? 'Ukamilifu wa Bei' : 'Pricing Data Completeness',
          title: isSw ? 'Kamilisha Bei ya Kununua & Kuuza' : 'Complete Product Cost & Retail Pricing',
          detail: isSw
            ? 'Jaza bei za kununulia na bei za kuuzia kwa bidhaa zako ili mfumo uhesabu viwango vya faida.'
            : 'Enter both acquisition cost prices and retail selling prices for your products to unlock gross margin rankings.'
        });
      }

      if (outstandingReceivables > 0) {
        recommendations.push({
          category: isSw ? 'Madeni Yanayodaiwa' : 'Accounts Receivable',
          title: isSw
            ? `Fuatilia Ankara Zisizolipwa (TZS ${outstandingReceivables.toLocaleString()})`
            : `Follow Up on Outstanding Invoices (TZS ${outstandingReceivables.toLocaleString()})`,
          detail: isSw
            ? `Una ankara ${unpaidInvoices.length} zilizowazi zenye jumla ya TZS ${outstandingReceivables.toLocaleString()} zinazosubiri malipo. Kagua moduli ya Ankara au Wateja ili kukusanya malipo.`
            : `You have ${unpaidInvoices.length} open invoice(s) totaling TZS ${outstandingReceivables.toLocaleString()} awaiting payment. Review the Invoices & Billing module to record partial or full collections.`
        });
      } else {
        recommendations.push({
          category: isSw ? 'Madeni Yanayodaiwa' : 'Accounts Receivable',
          title: isSw ? 'Hakuna Madeni Yaliyochelewa' : 'No Overdue Receivables Detected',
          detail: isSw
            ? 'Ankara zote zilizotolewa zimelipwa au hakuna salio linalosubiri malipo.'
            : 'All issued invoices are currently settled or no pending balances remain open.'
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
      setErrorMsg(err.message || (isSw ? 'Imeshindikana kukamilisha uchambuzi wa biashara.' : 'Unable to complete local business analysis.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runPerformanceAnalysis(false);
    const handleLiveUpdate = () => {
      void runPerformanceAnalysis(true);
    };
    window.addEventListener('db-update', handleLiveUpdate);
    window.addEventListener('storage', handleLiveUpdate);
    return () => {
      window.removeEventListener('db-update', handleLiveUpdate);
      window.removeEventListener('storage', handleLiveUpdate);
    };
  }, [language]);

  return (
    <div className="space-y-6 text-xs">
      {/* Page Header */}
      <div className="bg-white border border-slate-200 p-6 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200 text-[10px] font-semibold uppercase tracking-wider">
              {isSw ? 'Uchambuzi wa Biashara' : 'Business Intelligence'}
            </span>
            {lastUpdated && (
              <span className="text-[11px] text-slate-400 font-medium">
                {isSw ? `Imechambuliwa saa ${lastUpdated}` : `Last analyzed at ${lastUpdated}`}
              </span>
            )}
          </div>
          <h1 className="text-lg font-bold text-slate-900 tracking-tight">
            {isSw ? 'Ufanisi wa Biashara & Taarifa za Kifedha' : 'Business Performance & Financial Insights'}
          </h1>
          <p className="text-xs text-slate-500 max-w-2xl">
            {isSw
              ? 'Uchambuzi wa moja kwa moja wa mzunguko wa fedha, njia za malipo, faida za bidhaa, na mahitaji ya kuongeza stoki.'
              : 'Automated analysis of your cash flow, payment channels, gross product margins, and inventory reorder needs based on live business data.'}
          </p>
        </div>

        <button
          onClick={() => void runPerformanceAnalysis(false)}
          disabled={loading}
          className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>
            {loading
              ? (isSw ? 'Inachambua Data...' : 'Analyzing Data...')
              : (isSw ? 'Chambua Ufanisi Sasa' : 'Run Performance Analysis')}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Context & Data Sources Column */}
        <div className="lg:col-span-3 space-y-4 bg-white p-5 border border-slate-200 rounded-xl">
          <h2 className="font-bold text-xs text-slate-900 uppercase tracking-wider border-b border-slate-100 pb-2.5">
            {isSw ? 'Vyanzo vya Data Vilivyochambuliwa' : 'Data Sources Analyzed'}
          </h2>

          <div className="space-y-3.5">
            <div className="flex gap-2.5">
              <CheckCircle className="h-4 w-4 text-slate-800 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block text-slate-900">{isSw ? 'Leja Kuu ya Fedha' : 'General Ledger'}</strong>
                <span className="text-[11px] text-slate-500 block leading-snug mt-0.5">
                  {isSw
                    ? 'Hupima mauzo ya POS, malipo ya ankara, na gharama za manunuzi zilizorekodiwa.'
                    : 'Evaluates recorded POS sales, invoice payments, and procurement expenses.'}
                </span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <Database className="h-4 w-4 text-slate-700 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block text-slate-900">{isSw ? 'Orodha ya Stoki' : 'Inventory Catalog'}</strong>
                <span className="text-[11px] text-slate-500 block leading-snug mt-0.5">
                  {isSw
                    ? 'Hulinganisha idadi ya stoki ya matawi na viwango vya chini pamoja na faida ya bidhaa.'
                    : 'Compares branch stock quantities against configured reorder thresholds and unit margins.'}
                </span>
              </div>
            </div>

            <div className="flex gap-2.5">
              <BarChart3 className="h-4 w-4 text-slate-700 shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold block text-slate-900">{isSw ? 'Madeni ya Wateja' : 'Accounts Receivable'}</strong>
                <span className="text-[11px] text-slate-500 block leading-snug mt-0.5">
                  {isSw
                    ? 'Hufuatilia ankara ambazo hazijalipwa ili kuonesha salio linalodaiwa.'
                    : 'Monitors unpaid and partially paid customer invoices to highlight outstanding balances.'}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 leading-relaxed">
            {isSw
              ? 'Mahesabu yote yanafanyika moja kwa moja kwenye data zako za biashara bila kutuma taarifa nje.'
              : 'All calculations run directly against your active workspace records without sending financial data to third-party servers.'}
          </div>
        </div>

        {/* Right Main Analysis Report */}
        <div className="lg:col-span-9 bg-white p-6 rounded-xl border border-slate-200 min-h-[420px]">
          {loading && (
            <div className="flex flex-col items-center justify-center py-20 text-center space-y-3 text-slate-500">
              <RefreshCw className="h-8 w-8 text-slate-800 animate-spin" />
              <p className="font-semibold text-sm text-slate-800">
                {isSw ? 'Inachambua daftari la fedha na kumbukumbu za stoki...' : 'Analyzing business ledger and inventory records...'}
              </p>
              <p className="text-xs text-slate-500">
                {isSw ? 'Inakokotoa mtiririko wa fedha, njia za malipo na faida za bidhaa.' : 'Computing cash flow totals, payment channel distribution, and product margins.'}
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="p-4 bg-slate-100 text-slate-950 border border-slate-400 rounded-xl space-y-2">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-slate-900" />
                <strong className="font-bold text-xs uppercase block">{isSw ? 'Uchambuzi Umesitishwa' : 'Analysis Interrupted'}</strong>
              </div>
              <p className="text-xs leading-relaxed">{errorMsg}</p>
            </div>
          )}

          {!loading && !errorMsg && auditData && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex flex-wrap justify-between items-center border-b border-slate-100 pb-3 gap-2">
                <div className="flex items-center gap-2">
                  <FilePieChart className="h-4 w-4 text-slate-800" />
                  <h2 className="font-bold text-sm text-slate-900">
                    {isSw ? 'Muhtasari Mkuu wa Ufanisi' : 'Executive Performance Summary'}
                  </h2>
                </div>
                <span className="bg-slate-100 text-slate-800 border border-slate-200 text-[11px] px-2.5 py-0.5 rounded-md font-semibold">
                  {isSw ? 'Data Halisi ya Biashara' : 'Verified Workspace Data'}
                </span>
              </div>

              {/* Financial Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="flex justify-between items-center text-slate-500 font-semibold text-xs">
                    <span>{isSw ? 'Jumla ya Mapato ya Mauzo' : 'Total Sales Revenue'}</span>
                    <TrendingUp className="h-4 w-4 text-slate-800" />
                  </div>
                  <div className="font-mono font-bold text-lg text-slate-900">
                    TZS {auditData.totalSales.toLocaleString()}
                  </div>
                  <span className="text-[11px] text-slate-500 block">
                    {isSw ? 'Miamala ya mauzo iliyorekodiwa' : 'Recorded sales transactions'}
                  </span>
                </div>

                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="flex justify-between items-center text-slate-500 font-semibold text-xs">
                    <span>{isSw ? 'Matumizi ya Uendeshaji' : 'Operating Expenses'}</span>
                    <TrendingDown className="h-4 w-4 text-slate-600" />
                  </div>
                  <div className="font-mono font-bold text-lg text-slate-900">
                    TZS {auditData.totalExpenses.toLocaleString()}
                  </div>
                  <span className="text-[11px] text-slate-500 block">
                    {isSw ? 'Manunuzi & gharama zilizorekodiwa' : 'Recorded procurement & expenses'}
                  </span>
                </div>

                <div
                  className={`p-4 border rounded-xl space-y-1.5 ${
                    auditData.netCash >= 0
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-slate-100 border-slate-400 text-slate-950'
                  }`}
                >
                  <div className={`flex justify-between items-center font-semibold text-xs ${auditData.netCash >= 0 ? 'text-slate-300' : 'text-slate-600'}`}>
                    <span>{isSw ? 'Mtiririko Halisi wa Fedha' : 'Net Operating Cash Flow'}</span>
                    <Percent
                      className={`h-4 w-4 ${auditData.netCash >= 0 ? 'text-white' : 'text-slate-900'}`}
                    />
                  </div>
                  <div
                    className={`font-mono font-bold text-lg ${
                      auditData.netCash >= 0 ? 'text-white' : 'text-slate-950'
                    }`}
                  >
                    TZS {auditData.netCash.toLocaleString()}
                  </div>
                  <span className={`text-[11px] block ${auditData.netCash >= 0 ? 'text-slate-300' : 'text-slate-600'}`}>
                    {auditData.netCash >= 0
                      ? (isSw ? 'Ziada ya uendeshaji' : 'Net operating surplus')
                      : (isSw ? 'Upungufu wa uendeshaji' : 'Net operating deficit')}
                  </span>
                </div>
              </div>

              {/* Payment Channel Breakdown */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <h3 className="font-bold text-xs text-slate-800">
                  {isSw ? 'Mapato kwa Njia ya Malipo' : 'Revenue by Payment Method'}
                </h3>
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1 font-medium text-slate-700">
                      <span>{isSw ? 'Malipo ya Taslimu (Cash)' : 'Cash Payments'}</span>
                      <span className="font-mono font-bold">TZS {auditData.cashSales.toLocaleString()}</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-slate-900 h-2 rounded-full"
                        style={{
                          width: `${auditData.totalSales > 0 ? (auditData.cashSales / auditData.totalSales) * 100 : 0}%`
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1 font-medium text-slate-700">
                      <span>{isSw ? 'Pesa kwa Simu (M-Pesa / Tigo / Airtel)' : 'Mobile Money'}</span>
                      <span className="font-mono font-bold">TZS {auditData.mobileSales.toLocaleString()}</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-slate-600 h-2 rounded-full"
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
                      <span>{isSw ? 'Benki & Malipo ya Ankara' : 'Bank Transfer & Invoiced Payments'}</span>
                      <span className="font-mono font-bold">TZS {auditData.bankSales.toLocaleString()}</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-slate-400 h-2 rounded-full"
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
                      <Package className="h-4 w-4 text-slate-700" />
                      <span>{isSw ? 'Tahadhari ya Stoki Ndogo' : 'Low Stock Threshold Alerts'}</span>
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-slate-500">
                      {auditData.lowStock.length} {isSw ? 'bidhaa' : 'items'}
                    </span>
                  </div>

                  {auditData.lowStock.length === 0 ? (
                    <div className="text-center py-8 text-slate-500">
                      <span className="text-xs font-medium">
                        {isSw
                          ? 'Bidhaa zote zilizosajiliwa zipo juu ya kiwango cha chini.'
                          : 'All registered products are above their reorder thresholds.'}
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
                            <span className="text-slate-950 font-bold font-mono">{p.quantity} {isSw ? 'zilizobaki' : 'units'}</span>
                            <p className="text-[10px] text-slate-500">{isSw ? 'Ongeza ikifika' : 'Reorder at'} {p.reorderLevel || 5}</p>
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
                      <Award className="h-4 w-4 text-slate-800" />
                      <span>{isSw ? 'Bidhaa Zenye Faida Kubwa Zaidi' : 'Highest Gross Margin Products'}</span>
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-slate-500">{isSw ? 'Faida Bora' : 'Top ROI'}</span>
                  </div>

                  {auditData.highMargin.length === 0 ? (
                    <div className="text-center py-8 text-slate-500">
                      <span className="text-xs font-medium">
                        {isSw
                          ? 'Ongeza bidhaa zenye bei ya kununua na kuuza ili kuona orodha ya faida.'
                          : 'Add products with cost and retail prices to view margin rankings.'}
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
                              {isSw ? 'Ununuzi:' : 'Cost:'} TZS {p.bp.toLocaleString()} → {isSw ? 'Uuzaji:' : 'Retail:'} TZS {p.rp.toLocaleString()}
                            </p>
                          </div>
                          <span className="bg-slate-900 text-white border border-slate-900 text-xs font-bold px-2 py-0.5 rounded-md font-mono shrink-0">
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
                  <Lightbulb className="h-4 w-4 text-slate-700" />
                  <span>{isSw ? 'Hatua Zinazopendekezwa kwa Biashara' : 'Recommended Business Actions'}</span>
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
