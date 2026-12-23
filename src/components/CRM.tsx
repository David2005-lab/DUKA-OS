/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Users, 
  Plus, 
  Trash2, 
  Award, 
  Coins, 
  PhoneCall, 
  MessageCircle,
  CheckCircle2,
  AlertCircle,
  Wallet,
  Copy,
  Check,
  LayoutGrid,
  Table2
} from 'lucide-react';
import { Customer, Invoice } from '../types';
import { db } from '../db';
import { translations } from '../translations';

interface CRMProps {
  language: 'EN' | 'SW';
  currentBranch: string;
  userEmail: string;
}

export default function CRM({ language, currentBranch, userEmail }: CRMProps) {
  const t = translations[language];
  const isSw = language === 'SW';

  // States
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [crmSearch, setCrmSearch] = useState('');
  const [debtFilter, setDebtFilter] = useState<'all' | 'debtors'>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [copiedCustId, setCopiedCustId] = useState<string | null>(null);
  const [creditInputCustomerId, setCreditInputCustomerId] = useState<string | null>(null);
  const [creditInputAmount, setCreditInputAmount] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Form states
  const [fullName, setFullName] = useState('');
  const [compName, setCompName] = useState('');
  const [tin, setTin] = useState('');
  const [vat, setVat] = useState('');
  const [reg, setReg] = useState('');
  const [address, setAddress] = useState('');
  const [region, setRegion] = useState('');
  const [country, setCountry] = useState('Tanzania');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [initialCredit, setInitialCredit] = useState('');

  const loadCRMData = () => {
    const custs = db.getCustomers();
    setCustomers(custs);
    setInvoices(db.getInvoices());

    const targetCustId = localStorage.getItem('SmartERP_CRM_SelectedCustomerId');
    if (targetCustId) {
      const match = custs.find((c) => c.id === targetCustId);
      if (match) {
        setCrmSearch(match.fullName);
      }
      localStorage.removeItem('SmartERP_CRM_SelectedCustomerId');
    }
  };

  useEffect(() => {
    loadCRMData();
    const handleLiveUpdate = () => loadCRMData();
    window.addEventListener('db-update', handleLiveUpdate);
    window.addEventListener('storage', handleLiveUpdate);
    return () => {
      window.removeEventListener('db-update', handleLiveUpdate);
      window.removeEventListener('storage', handleLiveUpdate);
    };
  }, [currentBranch]);

  const handleSubmitCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName || !phone) {
      setStatusNotice(isSw ? 'Jina Kamili na Namba ya Simu vinahitajika.' : 'Full Name and Phone Number are required.');
      return;
    }

    const newCust: Customer = {
      id: `cust-${Date.now()}`,
      fullName,
      companyName: compName,
      tinNumber: tin,
      vatNumber: vat,
      regNumber: reg,
      address,
      region,
      country,
      phone,
      email,
      photoUrl: '',
      loyaltyPoints: 100,
      creditBalance: Math.max(0, Number(initialCredit) || 0),
      notes
    };

    db.addCustomer(newCust, userEmail);
    
    // Reset Form
    setFullName('');
    setCompName('');
    setTin('');
    setVat('');
    setReg('');
    setAddress('');
    setRegion('');
    setPhone('');
    setEmail('');
    setNotes('');
    setInitialCredit('');
    setShowAddForm(false);
    
    loadCRMData();
    setStatusNotice(
      isSw
        ? `Mteja "${newCust.fullName}" amesajiliwa na pointi 100 za uaminifu.`
        : `Customer "${newCust.fullName}" registered with 100 loyalty points.`
    );
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const getCustomerMetrics = (cust: Customer) => {
    const matchingInvoices = invoices.filter(
      (i) =>
        i.customerId === cust.id ||
        (i.customerDetails?.fullName &&
          i.customerDetails.fullName.toLowerCase() === cust.fullName.toLowerCase())
    );
    const paidInvoices = matchingInvoices.filter((i) => i.status === 'Paid');
    const unpaidInvoices = matchingInvoices.filter(
      (i) =>
        i.status !== 'Paid' &&
        i.status !== 'Cancelled' &&
        Math.max(0, (i.grandTotal || 0) - (i.amountPaid || 0)) > 0
    );

    const totalSpent = paidInvoices.reduce((sum, i) => sum + i.grandTotal, 0);
    const totalContracts = paidInvoices.length;
    const invoiceDebt = unpaidInvoices.reduce(
      (sum, i) => sum + Math.max(0, (i.grandTotal || 0) - (i.amountPaid || 0)),
      0
    );
    const directCredit = Math.max(0, Number(cust.creditBalance) || 0);
    const outstandingDebt = invoiceDebt + directCredit;

    return {
      totalSpent,
      totalContracts,
      unpaidInvoices,
      invoiceDebt,
      directCredit,
      outstandingDebt
    };
  };

  const formatWhatsAppPhone = (rawPhone: string) => {
    const digits = rawPhone.replace(/\D/g, '');
    if (digits.startsWith('0') && digits.length === 10) {
      return `255${digits.slice(1)}`;
    }
    if (digits.length === 9) {
      return `255${digits}`;
    }
    return digits || '255620617098';
  };

  const buildDebtReminderMessage = (cust: Customer): string => {
    const metrics = getCustomerMetrics(cust);
    const profile = db.getProfile();
    const shopName = profile?.name || 'DUKA OS Enterprise';
    const invNumbers =
      metrics.unpaidInvoices.length > 0
        ? metrics.unpaidInvoices.map((i) => i.invoiceNumber).join(', ')
        : isSw ? 'Akaunti ya Mkopo wa Duka' : 'Store Credit Account';
    const lipaLine = profile?.lipaNamba?.trim()
      ? isSw
        ? `*Lipa Namba (${profile.lipaNetwork || 'Mobile Money'}):* ${profile.lipaNamba.trim()}${profile.lipaAccountName ? ` (${profile.lipaAccountName})` : ''}`
        : `*Lipa Namba / Till (${profile.lipaNetwork || 'Mobile Money'}):* ${profile.lipaNamba.trim()}${profile.lipaAccountName ? ` (${profile.lipaAccountName})` : ''}`
      : '';

    return isSw
      ? [
          `Habari *${cust.fullName}*,`,
          `Huu ni ukumbusho rasmi wa malipo kutoka *${shopName}*.`,
          ``,
          `*Deni Lililobaki:* TZS ${metrics.outstandingDebt.toLocaleString()}`,
          `*Kumbukumbu / Ankara:* ${invNumbers}`,
          lipaLine,
          `*Namba ya Mawasiliano:* ${profile?.whatsapp || profile?.phone || '+255 620 617 098'}`,
          profile?.tinNumber ? `*TIN ya Biashara:* ${profile.tinNumber}` : '',
          ``,
          `Tafadhali tujulishe au tuma uthibitisho ukikamilisha malipo. Asante kwa kuendelea kuwa mteja wetu!`
        ]
          .filter(Boolean)
          .join('\n')
      : [
          `Hello *${cust.fullName}*,`,
          `This is an official payment reminder from *${shopName}*.`,
          ``,
          `*Outstanding Balance:* TZS ${metrics.outstandingDebt.toLocaleString()}`,
          `*Invoice / Reference:* ${invNumbers}`,
          lipaLine,
          `*Contact Phone:* ${profile?.whatsapp || profile?.phone || '+255 620 617 098'}`,
          profile?.tinNumber ? `*Business TIN:* ${profile.tinNumber}` : '',
          ``,
          `Please share confirmation once payment is completed. Thank you for your business!`
        ]
          .filter(Boolean)
          .join('\n');
  };

  const buildDebtReminderUrl = (cust: Customer) => {
    const message = buildDebtReminderMessage(cust);
    return `https://api.whatsapp.com/send?phone=${formatWhatsAppPhone(cust.phone)}&text=${encodeURIComponent(message)}`;
  };

  const handleCopyDebtMessage = (cust: Customer) => {
    const msg = buildDebtReminderMessage(cust);
    navigator.clipboard.writeText(msg).then(() => {
      setCopiedCustId(cust.id);
      setTimeout(() => setCopiedCustId(null), 2200);
    });
  };

  const handleSettleCustomerDebt = (cust: Customer) => {
    const metrics = getCustomerMetrics(cust);
    if (metrics.outstandingDebt <= 0) return;

    metrics.unpaidInvoices.forEach((inv) => {
      db.updateInvoiceStatus(inv.id, 'Paid', inv.grandTotal, userEmail);
    });

    if (metrics.directCredit > 0) {
      db.updateCustomer({ ...cust, creditBalance: 0 }, userEmail);
      db.addTransaction(
        {
          id: `txn-debt-${cust.id}-${Date.now()}`,
          type: 'Sale',
          date: new Date().toISOString().split('T')[0],
          categoryId: 'Customer Debt Settlement',
          description: `Collected store credit balance from ${cust.fullName}`,
          amount: metrics.directCredit,
          paymentMethod: 'Cash',
          referenceId: cust.id,
          branchId: currentBranch || 'branch-main',
          performedBy: userEmail
        },
        userEmail
      );
    }

    loadCRMData();
    setStatusNotice(
      isSw
        ? `Deni la TZS ${metrics.outstandingDebt.toLocaleString()} limekamilishwa kwa ${cust.fullName}.`
        : `Settled TZS ${metrics.outstandingDebt.toLocaleString()} outstanding balance for ${cust.fullName}.`
    );
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const handleAddCreditDebt = (cust: Customer) => {
    const addAmt = Math.max(0, Number(creditInputAmount) || 0);
    if (addAmt <= 0) return;

    const updatedCredit = (Number(cust.creditBalance) || 0) + addAmt;
    db.updateCustomer({ ...cust, creditBalance: updatedCredit }, userEmail);
    setCreditInputCustomerId(null);
    setCreditInputAmount('');
    loadCRMData();
    setStatusNotice(
      isSw
        ? `Mkopo wa TZS ${addAmt.toLocaleString()} umeongezwa kwenye daftari la ${cust.fullName}.`
        : `Added TZS ${addAmt.toLocaleString()} store credit debt to ${cust.fullName}'s ledger.`
    );
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const allMetrics = customers.map((c) => ({
    customer: c,
    metrics: getCustomerMetrics(c)
  }));
  const totalReceivables = allMetrics.reduce((sum, item) => sum + item.metrics.outstandingDebt, 0);
  const totalDebtorsCount = allMetrics.filter((item) => item.metrics.outstandingDebt > 0).length;
  const totalLifetimeCollected = allMetrics.reduce((sum, item) => sum + item.metrics.totalSpent, 0);
  const filteredCustomerRows = allMetrics
    .filter(({ customer: c, metrics }) => {
      if (debtFilter === 'debtors' && metrics.outstandingDebt <= 0) return false;
      if (!crmSearch) return true;
      const term = crmSearch.toLowerCase().trim();
      return (
        c.fullName.toLowerCase().includes(term) ||
        (c.companyName && c.companyName.toLowerCase().includes(term)) ||
        c.phone.includes(term) ||
        metrics.unpaidInvoices.some((inv) => inv.invoiceNumber.toLowerCase().includes(term))
      );
    })
    .sort((a, b) => b.metrics.outstandingDebt - a.metrics.outstandingDebt);

  return (
    <div className="space-y-4">

      <div className="duka-page-header flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
            <Users className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-bold text-lg text-slate-900 tracking-tight leading-snug">
              {isSw ? 'Wateja, Daftari la Mikopo & Vikumbusho vya WhatsApp' : 'Customers, Credit Ledger & WhatsApp Debt Reminders'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSw
                ? 'Simamia akaunti za wateja, madeni yanayodaiwa, vikumbusho vya WhatsApp kwa kubofya mara 1, na pointi za uaminifu.'
                : 'Manage corporate buyer accounts, outstanding debt balances, 1-click WhatsApp payment reminders, and loyalty points.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <div className="relative w-full sm:w-56">
            <input
              type="text"
              placeholder={isSw ? 'Tafuta mteja...' : 'Search customers...'}
              className="w-full bg-slate-50/80 border border-slate-200/90 rounded-lg px-3 py-2 text-xs text-slate-800 pr-7"
              value={crmSearch}
              onChange={(e) => setCrmSearch(e.target.value)}
            />
            {crmSearch && (
              <button 
                onClick={() => setCrmSearch('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs"
              >
                ✕
              </button>
            )}
          </div>

          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold px-4 py-2.5 rounded-lg flex items-center gap-1.5 shadow-xs shrink-0 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            <span>{isSw ? 'Sajili Mteja' : 'Add Customer'}</span>
          </button>
        </div>
      </div>

      {/* Customer Debt & Receivables Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-stretch">
        <div className="duka-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              {isSw ? 'Jumla ya Madeni ya Wateja' : 'Total Customer Debt'}
            </span>
            <p className="text-lg font-extrabold text-slate-900 font-mono mt-0.5 tabular-nums whitespace-nowrap">
              TZS {totalReceivables.toLocaleString()}
            </p>
            <span className="text-[11px] text-slate-500">
              {isSw ? `Wateja ${totalDebtorsCount} wenye deni` : `${totalDebtorsCount} customer(s) with unpaid balance`}
            </span>
          </div>
          <div className="h-10 w-10 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-700 shrink-0">
            <AlertCircle className="h-5 w-5" />
          </div>
        </div>

        <div className="duka-card p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              {isSw ? 'Mapato Yaliyokusanywa' : 'Lifetime Paid Revenue'}
            </span>
            <p className="text-lg font-extrabold text-slate-900 font-mono mt-0.5 tabular-nums whitespace-nowrap">
              TZS {totalLifetimeCollected.toLocaleString()}
            </p>
            <span className="text-[11px] text-slate-500">
              {isSw ? 'Ankara za wateja zilizolipwa' : 'Settled customer invoices'}
            </span>
          </div>
          <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
            <Wallet className="h-5 w-5" />
          </div>
        </div>

        <div className="md:col-span-2 duka-card p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              {isSw ? 'Kichujio cha Madeni & Mikopo' : 'Credit & Debt Ledger Filter'}
            </span>
            <p className="text-xs text-slate-600 mt-0.5">
              {isSw
                ? 'Chuja wadaiwa kutuma vikumbusho vya WhatsApp au kurekodi malipo ya madeni.'
                : 'Filter debtors to send 1-click WhatsApp reminders or record debt payments.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80">
              <button
                type="button"
                onClick={() => setDebtFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  debtFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isSw ? `Wateja Wote (${customers.length})` : `All Customers (${customers.length})`}
              </button>
              <button
                type="button"
                onClick={() => setDebtFilter('debtors')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  debtFilter === 'debtors'
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {isSw ? `Wenye Madeni (${totalDebtorsCount})` : `With Debt (${totalDebtorsCount})`}
              </button>
            </div>

            <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'cards'
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title={isSw ? 'Mwonekano wa Kadi' : 'Card View'}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>{isSw ? 'Kadi' : 'Cards'}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  viewMode === 'table'
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200/70'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title={isSw ? 'Orodha ya Haraka ya Kudai Madeni' : 'Quick Debt Collection Table'}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span>{isSw ? 'Jedwali la Madeni' : 'Debt Table'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {statusNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {showAddForm && (
        <form onSubmit={handleSubmitCustomer} className="duka-card dark:bg-slate-950 p-6 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="md:col-span-3 border-b pb-1.5 mb-2">
            <span className="font-extrabold text-xs uppercase text-slate-800">
              {isSw ? 'Fomu ya Kusajili Mteja Mpya' : 'Add Account Client Sheet'}
            </span>
          </div>

          <div>
            <label className="font-bold text-slate-700">{isSw ? 'Jina Kamili la Mteja *' : 'Customer Full Name *'}</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full bg-slate-50 border p-2 mt-1 rounded-lg"
              placeholder={isSw ? 'mf. Juma Hassan' : 'e.g. Frederick David'}
            />
          </div>

          <div>
            <label className="font-bold text-slate-700">{isSw ? 'Jina la Kampuni / Biashara' : 'Company Name'}</label>
            <input
              type="text"
              value={compName}
              onChange={(e) => setCompName(e.target.value)}
              className="w-full bg-slate-50 border p-2 mt-1 rounded-lg"
              placeholder={isSw ? 'mf. Kariakoo Traders Ltd' : 'e.g. Tanzania Highway Contractors'}
            />
          </div>

          <div>
            <label className="font-bold text-slate-700">{isSw ? 'Namba ya TIN ya Mteja' : 'Customer TIN Number'}</label>
            <input
              type="text"
              value={tin}
              onChange={(e) => setTin(e.target.value)}
              className="w-full bg-slate-50 border p-2 mt-1 rounded-lg font-mono"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700">{isSw ? 'Namba ya VAT ya Mteja' : 'Customer VAT Number'}</label>
            <input
              type="text"
              value={vat}
              onChange={(e) => setVat(e.target.value)}
              className="w-full bg-slate-50 border p-2 mt-1 rounded-lg font-mono"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700">{isSw ? 'Deni la Awali / Mkopo (TZS)' : 'Opening Debt / Credit Balance (TZS)'}</label>
            <input
              type="number"
              min="0"
              value={initialCredit}
              onChange={(e) => setInitialCredit(e.target.value)}
              className="w-full bg-slate-50 border p-2 mt-1 rounded-lg font-mono"
              placeholder="0"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700">{isSw ? 'Anwani / Mtaa' : 'Address'}</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full bg-slate-50 border p-2 mt-1 rounded-lg"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700">{isSw ? 'Mkoa / Wilaya' : 'Region / Province'}</label>
            <input
              type="text"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="w-full bg-slate-50 border p-2 mt-1 rounded-lg"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700">{isSw ? 'Namba ya Simu (WhatsApp) *' : 'Phone Number (WhatsApp) *'}</label>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full bg-slate-50 border p-2 mt-1 rounded-lg font-semibold"
              placeholder="e.g. +255 754 000 000"
            />
          </div>

          <div>
            <label className="font-bold text-slate-700">{isSw ? 'Barua Pepe (Email)' : 'Email Address'}</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-50 border p-2 mt-1 rounded-lg"
            />
          </div>

          <div className="md:col-span-3">
            <label className="font-bold text-slate-700">{isSw ? 'Maelezo ya Mauzo / Makubaliano ya Mkopo' : 'Sales Notes / Credit Guidelines'}</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-50 border p-2 mt-1 rounded-lg h-16"
              placeholder={isSw ? 'Hali ya mkopo, makubaliano maalum ya mteja...' : 'Credit status, special corporate agreements...'}
            />
          </div>

          <div className="md:col-span-3 flex justify-end">
            <button
              type="submit"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-6 rounded-lg leading-none shadow-xs cursor-pointer"
            >
              {isSw ? 'Thibitisha & Sajili Mteja' : 'Verify & Register Client Profile'}
            </button>
          </div>
        </form>
      )}

      {/* CRM database records */}
      {customers.length === 0 ? (
        <div className="duka-card flex flex-col items-center justify-center p-12 text-center text-slate-400 dark:bg-slate-950">
          <Users className="h-10 w-10 text-slate-300 mb-2" />
          <span className="font-extrabold text-sm uppercase text-slate-500">{t.noData}</span>
          <p className="text-xs text-slate-400 mt-1">{t.noDataDesc}</p>
        </div>
      ) : viewMode === 'table' ? (
        <div className="duka-card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                {isSw ? 'Jedwali la Kudai Madeni kwa Kubofya Mara 1 (WhatsApp)' : '1-Click WhatsApp Debt Collection Ledger'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isSw
                  ? 'Ujumbe wa WhatsApp unajumuisha jina la mteja, namba za ankara, deni kamili na Lipa Namba ya duka.'
                  : 'WhatsApp messages auto-include customer name, unpaid invoice numbers, exact balance and shop Lipa Namba.'}
              </p>
            </div>
            <span className="text-[11px] font-mono font-bold text-slate-700 tabular-nums">
              {isSw ? `Rekodi ${filteredCustomerRows.length}` : `${filteredCustomerRows.length} record(s)`}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4">{isSw ? 'Mteja / Simu' : 'Customer / Phone'}</th>
                  <th className="py-2.5 px-3">{isSw ? 'Ankara Zisizolipwa' : 'Unpaid Invoices'}</th>
                  <th className="py-2.5 px-3 text-right">{isSw ? 'Deni Lililobaki' : 'Outstanding Debt'}</th>
                  <th className="py-2.5 px-3 text-right">{isSw ? 'Malipo Yaliyofanywa' : 'Lifetime Paid'}</th>
                  <th className="py-2.5 px-4 text-right">{isSw ? 'Hatua ya Haraka' : 'Quick Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCustomerRows.map(({ customer: c, metrics }) => {
                  const hasDebt = metrics.outstandingDebt > 0;
                  const invRefs = metrics.unpaidInvoices.map((i) => i.invoiceNumber).join(', ');
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{c.fullName}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {c.phone} {c.companyName ? `• ${c.companyName}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-700">
                        {invRefs || (metrics.directCredit > 0 ? (isSw ? 'Mkopo wa Duka' : 'Store Credit') : '-')}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                        <span className={hasDebt ? 'text-slate-950 underline decoration-slate-400' : 'text-slate-600'}>
                          TZS {metrics.outstandingDebt.toLocaleString()}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        TZS {metrics.totalSpent.toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {hasDebt ? (
                            <>
                              <a
                                href={buildDebtReminderUrl(c)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors whitespace-nowrap"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                <span>{isSw ? 'Dai WhatsApp' : 'WhatsApp'}</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => handleCopyDebtMessage(c)}
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                title={isSw ? 'Nakili ujumbe wa deni' : 'Copy debt reminder message'}
                              >
                                {copiedCustId === c.id ? (
                                  <Check className="h-3 w-3 text-emerald-600" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                                <span>{copiedCustId === c.id ? (isSw ? 'Imenakiliwa' : 'Copied') : isSw ? 'Nakili' : 'Copy'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSettleCustomerDebt(c)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                <span>{isSw ? 'Lipa Deni' : 'Settle'}</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] font-semibold text-emerald-700">
                              {isSw ? 'Hana Deni' : 'Clear'}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCustomerRows.map(({ customer: c, metrics }) => {
            const hasDebt = metrics.outstandingDebt > 0;
            return (
              <div key={c.id} className={`duka-card dark:bg-slate-950 p-4 flex flex-col justify-between transition-all relative ${
                hasDebt ? 'border-amber-300/90 dark:border-amber-700' : ''
              }`}>
                
                {/* Account card header */}
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`h-10 w-10 rounded-xl flex items-center justify-center text-sm font-bold uppercase shrink-0 border ${
                        hasDebt ? 'bg-amber-50 text-amber-800 border-amber-200/80' : 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                      }`}>
                        {c.fullName[0]}{c.fullName.split(' ')?.[1]?.[0] || ''}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-slate-900 dark:text-white text-xs leading-snug truncate">{c.fullName}</h3>
                        <span className="text-[10.5px] text-slate-500 font-medium block mt-0.5 line-clamp-1">{c.companyName || (isSw ? 'Mteja Binafsi' : 'Individual Contact')}</span>
                      </div>
                    </div>

                    <span className="bg-slate-50 border border-slate-200/80 text-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1 leading-none tabular-nums shrink-0">
                      <Award className="h-3 w-3 text-emerald-600" />
                      <span>{c.loyaltyPoints} {isSw ? 'pointi' : 'pts'}</span>
                    </span>
                  </div>

                  {/* Body contact cards */}
                  <div className="mt-4 space-y-1.5 text-slate-500 text-xs">
                    <div className="flex items-center gap-2"><PhoneCall className="h-3 w-3 text-slate-400" /> <span className="font-semibold text-slate-700 dark:text-slate-300">{c.phone}</span></div>
                    {c.email && <div className="text-[11px] font-mono break-all">{c.email}</div>}
                    <div className="text-[11px] italic font-medium">{c.address}, {c.region}</div>
                    {c.tinNumber && <div className="text-[10px] font-mono"><span className="text-slate-400 font-sans">TIN:</span> {c.tinNumber}</div>}
                  </div>

                  {/* Customer Debt / Credit Ledger Box */}
                  <div className={`mt-3.5 p-3 rounded-xl border text-xs ${
                    hasDebt
                      ? 'bg-amber-50/75 border-amber-200/90 text-amber-950'
                      : 'bg-emerald-50/50 border-emerald-200/70 text-emerald-950'
                  }`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider">
                        {hasDebt
                          ? (isSw ? 'Deni Lililobaki' : 'Outstanding Debt Balance')
                          : (isSw ? 'Hali ya Mkopo' : 'Credit Status')}
                      </span>
                      <span className={`font-mono font-bold text-xs tabular-nums whitespace-nowrap ${hasDebt ? 'text-amber-900' : 'text-emerald-700'}`}>
                        {hasDebt ? `TZS ${metrics.outstandingDebt.toLocaleString()}` : (isSw ? 'SAFI (TZS 0)' : 'CLEAR (0 TZS)')}
                      </span>
                    </div>

                    {metrics.unpaidInvoices.length > 0 && (
                      <div className="mt-1.5 text-[10px] text-amber-800 font-mono">
                        {isSw ? `Ankara Zisizolipwa (${metrics.unpaidInvoices.length}):` : `Unpaid Invoices (${metrics.unpaidInvoices.length}):`}{' '}
                        {metrics.unpaidInvoices.map((i) => i.invoiceNumber).join(', ')}
                      </div>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {hasDebt && (
                        <>
                          <a
                            href={buildDebtReminderUrl(c)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-semibold transition-colors shadow-2xs whitespace-nowrap"
                            title={isSw ? 'Tuma Kikumbusho cha Deni WhatsApp' : 'Send 1-Click WhatsApp Debt Payment Reminder'}
                          >
                            <MessageCircle className="h-3 w-3" />
                            <span>{isSw ? 'Kikumbusho WhatsApp' : 'WhatsApp Reminder'}</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyDebtMessage(c)}
                            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-[10.5px] font-semibold transition-colors cursor-pointer"
                            title={isSw ? 'Nakili Ujumbe wa Deni' : 'Copy Debt Message'}
                          >
                            {copiedCustId === c.id ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSettleCustomerDebt(c)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                            title={isSw ? 'Weka deni kuwa limelipwa' : 'Mark customer debt and unpaid invoices as Paid'}
                          >
                            <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                            <span>{isSw ? 'Lipa Deni' : 'Settle Debt'}</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setCreditInputCustomerId(creditInputCustomerId === c.id ? null : c.id);
                          setCreditInputAmount('');
                        }}
                        className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-[10px] font-semibold transition-colors cursor-pointer"
                      >
                        <Coins className="h-3 w-3 text-slate-600" />
                        <span>{isSw ? '+ Rekodi Mkopo' : '+ Record Credit'}</span>
                      </button>
                    </div>

                    {creditInputCustomerId === c.id && (
                      <div className="mt-2 pt-2 border-t border-slate-200/80 flex items-center gap-1.5">
                        <input
                          type="number"
                          min="1"
                          placeholder={isSw ? 'Kiasi kwa TZS...' : 'Amount in TZS...'}
                          value={creditInputAmount}
                          onChange={(e) => setCreditInputAmount(e.target.value)}
                          className="flex-1 bg-white border border-slate-300 rounded px-2 py-1 text-[11px] font-mono text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddCreditDebt(c)}
                          className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold cursor-pointer"
                        >
                          {isSw ? 'Hifadhi Deni' : 'Save Debt'}
                        </button>
                      </div>
                    )}
                  </div>

                  {c.notes && (
                    <div className="mt-3 bg-slate-50 dark:bg-slate-900/40 p-2.5 rounded text-[11px] italic border text-slate-500">
                      <strong>{isSw ? 'Maelezo:' : 'Notes:'}</strong> {c.notes}
                    </div>
                  )}

                </div>

                 {/* Lifetime metrics logs and admin delete */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-[11px] font-mono">
                  <div>
                    <span className="text-slate-400 block font-sans text-[10px] uppercase">{isSw ? 'Malipo Aliyofanya' : 'Paid Spendings'}</span>
                    <strong className="text-slate-900 dark:text-white text-xs tabular-nums">TZS {metrics.totalSpent.toLocaleString()}</strong>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        db.deleteCustomer(c.id, userEmail);
                        setCustomers(db.getCustomers());
                      }}
                      className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-900 transition cursor-pointer"
                      title={isSw ? 'Futa mteja huyu' : 'Delete this customer'}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>

                    <div className="text-right">
                      <span className="text-slate-400 block font-sans text-[10px] uppercase">{isSw ? 'Ankara Zilizolipwa' : 'Paid Invoices'}</span>
                      <strong className="text-slate-900 dark:text-white text-xs tabular-nums">{metrics.totalContracts} {isSw ? 'ankara' : 'invoices'}</strong>
                    </div>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

    </div>
  );
}
