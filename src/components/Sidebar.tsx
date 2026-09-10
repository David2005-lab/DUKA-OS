/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Building2, 
  LayoutDashboard, 
  ShoppingCart, 
  Package, 
  FileSpreadsheet, 
  FileText,
  Users, 
  Contact, 
  TrendingUp, 
  Cpu, 
  Globe, 
  Bell, 
  Settings, 
  Menu, 
  X,
  Lock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  UserCheck,
  Tag,
  Database,
  Wifi,
  WifiOff,
  ArrowRight,
  QrCode
} from 'lucide-react';
import { LanguageCode, ThemeMode, UserRole, Branch, Notification } from '../types';
import { db } from '../db';
import { translations } from '../translations';
import { openQRGenerator } from '../utils/qrUtils';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  currentBranch: string;
  setCurrentBranch: (branch: string) => void;
  currentUser: { email: string; role: UserRole };
  setCurrentUser: (usr: { email: string; role: UserRole }) => void;
  branches: Branch[];
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
}

export default function Sidebar({
  activeTab,
  setActiveTab,
  language,
  setLanguage,
  currentBranch,
  setCurrentBranch,
  currentUser,
  setCurrentUser,
  branches,
  isCollapsed,
  setIsCollapsed
}: SidebarProps) {
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Cashier and shift state persistence
  const [activeOperator, setActiveOperator] = useState(() => localStorage.getItem('SmartERP_ActiveOperator') || '');
  const [activeShift, setActiveShift] = useState(() => localStorage.getItem('SmartERP_ActiveShift') || 'Shift ya Asubuhi');
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [customOperatorInput, setCustomOperatorInput] = useState('');
  const [customShiftSelect, setCustomShiftSelect] = useState('Shift ya Asubuhi');
  const [cashierRoster, setCashierRoster] = useState<{name: string, shift: string}[]>(() => {
    const saved = localStorage.getItem('SmartERP_CashierRoster');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return [];
  });

  const handleConfirmShift = (name: string, shift: string) => {
    localStorage.setItem('SmartERP_ActiveOperator', name);
    localStorage.setItem('SmartERP_ActiveShift', shift);
    setActiveOperator(name);
    setActiveShift(shift);
    db.logAudit('LOGIN', 'UserSession', `Supermarket Shift active sign-on updated to ${name} for ${shift}`, currentUser.email);
    setShowShiftModal(false);
    window.dispatchEvent(new Event('storage'));
  };

  const t = translations[language];

  useEffect(() => {
    const loadNotif = () => {
      setNotifications(db.getNotifications());
    };
    loadNotif();
    
    window.addEventListener('db-update', loadNotif);
    const interval = setInterval(loadNotif, 15000);
    
    return () => {
      window.removeEventListener('db-update', loadNotif);
      clearInterval(interval);
    };
  }, []);

  // Close search on clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setSearchFocused(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Safe global search query execution
  const queryAll = () => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return { products: [], customers: [], invoices: [] };

    const matchedProducts = db.getProducts().filter(p => 
      p.name.toLowerCase().includes(q) || 
      p.sku.toLowerCase().includes(q) || 
      p.category.toLowerCase().includes(q) ||
      (p.brand && p.brand.toLowerCase().includes(q))
    ).slice(0, 4);

    const matchedCustomers = db.getCustomers().filter(c => 
      c.fullName.toLowerCase().includes(q) || 
      c.phone.includes(q) || 
      (c.companyName && c.companyName.toLowerCase().includes(q)) ||
      (c.email && c.email.toLowerCase().includes(q))
    ).slice(0, 4);

    const matchedInvoices = db.getInvoices().filter(i => 
      i.invoiceNumber.toLowerCase().includes(q) || 
      i.customerDetails.fullName.toLowerCase().includes(q) ||
      (i.customerDetails.companyName && i.customerDetails.companyName.toLowerCase().includes(q)) ||
      i.status.toLowerCase().includes(q)
    ).slice(0, 4);

    return { 
      products: matchedProducts, 
      customers: matchedCustomers, 
      invoices: matchedInvoices 
    };
  };

  const searchResults = queryAll();
  const hasSearchResults = searchQuery.trim().length > 0 && 
    (searchResults.products.length > 0 || searchResults.customers.length > 0 || searchResults.invoices.length > 0);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const roles: UserRole[] = [
    'Super Admin',
    'Owner',
    'Manager',
    'Accountant',
    'Cashier',
    'Salesperson',
    'Storekeeper'
  ];

  const handleRoleChange = (role: UserRole) => {
    const email = role.toLowerCase().replace(' ', '') + '@enterprise-erp.com';
    db.setCurrentUser(email, role);
    setCurrentUser({ email, role });
    db.logAudit('LOGIN', 'UserSession', `Switched security persona role to ${role}`, email);
  };

  const profile = db.getProfile();

  const handleMarkRead = () => {
    db.markNotificationsAsRead();
    setNotifications(db.getNotifications());
    setShowNotifications(false);
  };

  const handleSelectProductPOS = (product: any) => {
    localStorage.setItem('SmartERP_AddProductToPOSId', product.id);
    setActiveTab('pos');
    setSearchQuery('');
    setSearchFocused(false);
  };

  const handleSelectProductInventory = (product: any) => {
    localStorage.setItem('SmartERP_Inventory_SkuFilter', product.sku);
    setActiveTab('inventory');
    setSearchQuery('');
    setSearchFocused(false);
  };

  const handleSelectCustomer = (customer: any) => {
    localStorage.setItem('SmartERP_CRM_SelectedCustomerId', customer.id);
    setActiveTab('crm');
    setSearchQuery('');
    setSearchFocused(false);
  };

  const handleSelectInvoice = (invoice: any) => {
    localStorage.setItem('SmartERP_SelectedInvoiceId', invoice.id);
    setActiveTab('invoices');
    setSearchQuery('');
    setSearchFocused(false);
  };

  const groups = [
    {
      title: language === 'EN' ? 'RETAIL & COMMERCE' : 'MAUZO & MFUMO POS',
      color: 'text-blue-600',
      items: [
        { id: 'dashboard', label: t.dashboard, desc: language === 'EN' ? 'Business status & performance charts' : 'Profaili na grafu za biashara leo', icon: LayoutDashboard, roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson', 'Storekeeper'] },
        { id: 'pos', label: t.pos, desc: language === 'EN' ? 'High-speed cashier checkout terminal' : 'Chombo cha mauzo ya reja reja haraka', icon: ShoppingCart, roles: ['Super Admin', 'Owner', 'Manager', 'Cashier', 'Salesperson'] },
        { id: 'prices', label: language === 'EN' ? 'Price Menu' : 'Orodha ya Bei', desc: language === 'EN' ? 'Broadcast wholesale & retail price list' : 'Katalugu ya bei za Jumla na Reja Reja', icon: Tag, roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson'] },
        { id: 'invoices', label: t.invoices, desc: language === 'EN' ? 'TIN/VAT compliant custom invoices' : 'Mhariri wa ankara na kodi za Serikali', icon: FileSpreadsheet, roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson'] },
        { id: 'documents', label: language === 'EN' ? 'Document Center' : 'Kikasha cha Nyaraka', desc: language === 'EN' ? 'Access invoice, receipt & quotation PDFs' : 'Kikasha cha risiti na ankara za PDF', icon: FileText, roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson'] },
        { id: 'ecommerce', label: t.ecommerce, desc: language === 'EN' ? 'Live public catalog and web orders' : 'Duka la mtandaoni lililounganishwa na stoki', icon: Globe, roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson', 'Storekeeper'] },
      ]
    },
    {
      title: language === 'EN' ? 'LOGISTICS & CRM' : 'STOKI NA WATEJA',
      color: 'text-emerald-600',
      items: [
        { id: 'inventory', label: t.inventory, desc: language === 'EN' ? 'Stock balancing & branch transfers' : 'Usimamizi wa stoki na uhamisho tawi', icon: Package, roles: ['Super Admin', 'Owner', 'Manager', 'Storekeeper', 'Accountant'] },
        { id: 'crm', label: t.crm, desc: language === 'EN' ? 'Manage customer debt & sales record' : 'Fuatilia madeni ya wateja na masoko', icon: Users, roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson'] },
        { id: 'suppliers', label: t.suppliers, desc: language === 'EN' ? 'Supplier ledgers & staff attendance' : 'Hesabu za wauzaji na mahudhurio ya kazi', icon: Contact, roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Storekeeper'] },
      ]
    },
    {
      title: language === 'EN' ? 'FINANCE & CORES' : 'UHASIBU NA MIFUMO',
      color: 'text-indigo-600',
      items: [
        { id: 'accounting', label: t.accounting, desc: language === 'EN' ? 'Trial balances, Cash-flow & ledger' : 'Taarifa za hesabu na mtiririko wa fedha', icon: TrendingUp, roles: ['Super Admin', 'Owner', 'Manager', 'Accountant'] },
        { id: 'aiAssistant', label: t.aiAssistant, desc: language === 'EN' ? 'Virtual executive business intelligence' : 'Mshauri wa AI wa mienendo ya faida', icon: Cpu, roles: ['Super Admin', 'Owner', 'Manager', 'Accountant'] },
        { id: 'settings', label: t.settings, desc: language === 'EN' ? 'TIN settings, signatures, logs & seal' : 'Nembo ya biashara na kumbukumbu za ulinzi', icon: Settings, roles: ['Super Admin', 'Owner', 'Manager'] },
        { id: 'backup', label: language === 'EN' ? 'Backup & Data' : 'Hifadhi Backup', desc: language === 'EN' ? 'Configure auto-backups and reports' : 'Meneja wa hifadhi ya stoki na mauzo', icon: Database, roles: ['Super Admin', 'Owner', 'Manager'] }
      ]
    }
  ];

  const handleSelectTab = (tabId: string, hasAuth: boolean) => {
    if (!hasAuth) return;
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* =========================================================================
          1. DEDICATED MOBILE TOP BAR (Fixed at top on screens < md)
          ========================================================================= */}
      <header className="md:hidden fixed top-0 left-0 right-0 h-14 bg-white border-b border-slate-200 z-40 px-3 flex items-center justify-between shadow-xs">
        {/* Left: Hamburger button + Logo */}
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="h-10 w-10 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-800 transition-all cursor-pointer border border-slate-200/80"
            id="mobile-nav-toggle"
            aria-label="Fungua Menyu"
            title={language === 'EN' ? 'Open Menu' : 'Fungua Menyu'}
          >
            <Menu className="h-5 w-5 text-blue-600" />
          </button>
          
          <div className="flex items-center gap-1.5">
            {profile?.logoUrl ? (
              <img src={profile.logoUrl} className="h-7 w-7 object-contain rounded-md border border-slate-200" alt="Logo" referrerPolicy="no-referrer" />
            ) : (
              <div className="h-7 w-7 bg-blue-600 rounded-md flex items-center justify-center text-white font-black text-xs shadow-xs">
                DK
              </div>
            )}
            <span className="font-sans font-black text-sm text-slate-900 tracking-tight">DUKA OS</span>
          </div>
        </div>

        {/* Right: Status badge, Cashier indicator, Language switch */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Online badge */}
          <span 
            className={`hidden sm:flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold border ${
              isOnline 
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                : 'bg-amber-50 text-amber-700 border-amber-300'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
            <span>{isOnline ? 'ONLINE' : 'OFFLINE'}</span>
          </span>

          {/* Cashier button */}
          <button
            onClick={() => setShowShiftModal(true)}
            className="h-8 px-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center gap-1 text-[10px] font-bold transition-colors cursor-pointer"
            title={language === 'SW' ? 'Muuzaji / Shift' : 'Operator / Shift'}
          >
            <UserCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            <span className="max-w-[65px] truncate">{activeOperator || 'Cashier'}</span>
          </button>

          {/* QR Studio button */}
          <button
            type="button"
            onClick={() => openQRGenerator()}
            className="h-8 w-8 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 flex items-center justify-center transition-colors cursor-pointer"
            title={language === 'SW' ? 'Kizalisha QR Code na Lebo' : 'QR Code & Label Studio'}
          >
            <QrCode className="h-4 w-4" />
          </button>

          {/* Language Switch */}
          <button
            onClick={() => {
              const next = language === 'EN' ? 'SW' : 'EN';
              db.setLanguage(next);
              setLanguage(next);
            }}
            className="h-8 px-2 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 font-extrabold text-[10px] transition-colors cursor-pointer"
            title="Badili Lugha"
          >
            {language === 'EN' ? 'EN' : 'SW'}
          </button>
        </div>
      </header>

      {/* =========================================================================
          2. MOBILE SLIDE-OUT DRAWER (Touch-friendly & Clean - NO THEME STYLE)
          ========================================================================= */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          {/* Backdrop overlay */}
          <div 
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity animate-fade-in"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Drawer Panel */}
          <div 
            className="relative w-80 max-w-[85vw] h-full bg-white flex flex-col shadow-2xl border-r border-slate-200 z-50"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="p-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                {profile?.logoUrl ? (
                  <img src={profile.logoUrl} className="h-8 w-8 object-contain rounded-lg border border-slate-200" alt="Logo" referrerPolicy="no-referrer" />
                ) : (
                  <div className="h-8 w-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-black text-xs shadow-xs">
                    DK
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-sans font-black text-sm text-slate-900">DUKA OS</span>
                    <span className="text-[9px] bg-blue-50 text-blue-600 font-extrabold px-1.5 py-0.2 rounded border border-blue-200/60">v4.2</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-medium block">
                    {language === 'SW' ? 'Menyu ya Uendeshaji' : 'Operations Directory'}
                  </span>
                </div>
              </div>

              <button 
                onClick={() => setMobileMenuOpen(false)} 
                className="h-8 w-8 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center cursor-pointer transition-colors shadow-2xs"
                title="Funga"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            {/* Mobile Search Bar */}
            <div className="p-3 border-b border-slate-150">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder={language === 'EN' ? "Search services, items..." : "Tafuta huduma, bidhaa..."}
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button 
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Search results tray if active */}
            {searchQuery.trim() && (
              <div className="bg-slate-50 border-b border-slate-200 p-2.5 max-h-48 overflow-y-auto space-y-2 text-[11px]">
                {!hasSearchResults ? (
                  <span className="text-slate-400 block text-center py-2 font-medium">Hakuna matokeo</span>
                ) : (
                  <>
                    {searchResults.products.map(p => (
                      <div key={p.id} className="flex justify-between items-center gap-2 border-b border-slate-200/60 pb-1">
                        <span className="font-bold truncate max-w-[130px] text-slate-800">{p.name}</span>
                        <button 
                          onClick={() => { handleSelectProductPOS(p); setMobileMenuOpen(false); }} 
                          className="bg-blue-600 text-white font-extrabold px-2 py-0.5 rounded text-[9px]"
                        >
                          POS
                        </button>
                      </div>
                    ))}
                    {searchResults.customers.map(c => (
                      <div key={c.id} onClick={() => { handleSelectCustomer(c); setMobileMenuOpen(false); }} className="flex justify-between items-center gap-2 border-b border-slate-200/60 pb-1 cursor-pointer">
                        <span className="font-bold truncate text-blue-600">{c.fullName}</span>
                        <span className="text-[9px] text-slate-400 uppercase font-bold">Wateja</span>
                      </div>
                    ))}
                    {searchResults.invoices.map(inv => (
                      <div key={inv.id} onClick={() => { handleSelectInvoice(inv); setMobileMenuOpen(false); }} className="flex justify-between items-center gap-2 border-b border-slate-200/60 pb-1 cursor-pointer">
                        <span className="font-mono text-indigo-600">{inv.invoiceNumber}</span>
                        <span className="text-[9px] text-slate-500 font-mono">TZS {inv.grandTotal.toLocaleString()}</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}

            {/* Navigation Groups List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-4 select-none">
              {groups.map((group, gIdx) => (
                <div key={gIdx} className="space-y-1">
                  <span className="text-[10px] font-black tracking-wider text-slate-400 uppercase block px-2 mb-1">
                    {group.title}
                  </span>
                  {group.items.map((item) => {
                    const hasAuth = item.roles.includes(currentUser.role);
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        disabled={!hasAuth}
                        onClick={() => handleSelectTab(item.id, hasAuth)}
                        className={`w-full flex items-center justify-between p-2.5 rounded-xl text-xs font-bold transition-all ${
                          !hasAuth 
                            ? 'opacity-30 cursor-not-allowed text-slate-400' 
                            : active 
                              ? 'bg-blue-600 text-white shadow-sm' 
                              : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <Icon className={`h-4.5 w-4.5 ${active ? 'text-white' : 'text-slate-500'}`} />
                          <div className="text-left leading-tight">
                            <span className="block">{item.label}</span>
                            <span className={`text-[9.5px] font-normal block mt-0.5 ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                              {item.desc}
                            </span>
                          </div>
                        </div>
                        {!hasAuth && <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Mobile Bottom Quick Controls (Branch, Operator, Role - NO THEME STYLE) */}
            <div className="p-3 border-t border-slate-200 bg-slate-50 space-y-2.5 shrink-0 text-xs">
              {/* Branch Selector */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wide">
                  {language === 'SW' ? 'Tawi' : 'Branch'}
                </span>
                <select
                  value={currentBranch}
                  onChange={(e) => {
                    db.setCurrentBranch(e.target.value);
                    setCurrentBranch(e.target.value);
                  }}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800"
                >
                  <option value="branch-main">HQ / Main</option>
                  {branches.filter(b => b.id !== 'branch-main').map(b => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>

              {/* Role Persona Selector */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-wide">
                  {language === 'SW' ? 'Wajibu' : 'Role'}
                </span>
                <select
                  value={currentUser.role}
                  onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-bold text-slate-800"
                >
                  {roles.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {/* Shift/Cashier Action Button */}
              <button
                onClick={() => {
                  setShowShiftModal(true);
                  setMobileMenuOpen(false);
                }}
                className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-slate-800 flex items-center justify-between font-bold cursor-pointer hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-emerald-600" />
                  <span>{language === 'SW' ? 'Muuzaji:' : 'Cashier:'}</span>
                  <span className="text-emerald-700 font-extrabold">{activeOperator || 'Set Cashier'}</span>
                </div>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          3. DESKTOP VERTICAL PERSISTENT SIDEBAR (Zero Overlap, Clean Minimize)
          ========================================================================= */}
      <aside 
        className={`hidden md:flex flex-col fixed top-0 left-0 bottom-0 border-r border-slate-200 bg-white transition-all duration-300 ease-in-out z-30 ${
          isCollapsed ? 'w-16' : 'w-64'
        } overflow-hidden justify-between select-none shadow-xs`}
      >
        {/* Header inside Sidebar: Branding & Toggle Button */}
        <div className="p-3 border-b border-slate-100 shrink-0 space-y-2.5">
          {isCollapsed ? (
            /* Collapsed State: Logo + Direct Expand Button */
            <div className="flex flex-col items-center gap-2 py-0.5">
              {profile?.logoUrl ? (
                <img src={profile.logoUrl} className="h-8 w-8 object-contain rounded-lg border border-slate-200" alt="Logo" referrerPolicy="no-referrer" />
              ) : (
                <div className="h-8 w-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-black text-xs shadow-xs">
                  DK
                </div>
              )}
              <button
                onClick={() => setIsCollapsed(false)}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-500 hover:text-blue-600 transition-colors cursor-pointer border border-slate-200"
                title={language === 'EN' ? 'Expand sidebar' : 'Kunjua menyu'}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            /* Expanded State: Full Logo, Title, and Minimize Button */
            <>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 overflow-hidden">
                  {profile?.logoUrl ? (
                    <img src={profile.logoUrl} className="h-8 w-8 object-contain rounded-lg border border-slate-200 shrink-0" alt="Logo" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="h-8 w-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-black text-xs shadow-xs shrink-0">
                      DK
                    </div>
                  )}
                  <div className="leading-tight shrink-0">
                    <h1 className="font-sans font-black text-sm tracking-tight text-slate-900 flex items-center gap-1.5">
                      <span className="text-blue-600">DUKA OS</span>
                      <span className="text-[9px] bg-slate-100 text-slate-500 font-bold px-1.5 py-0.5 rounded border border-slate-200 uppercase tracking-wide">v4.2</span>
                    </h1>
                    <span className="text-[9px] font-bold text-slate-400 block truncate">
                      Enterprise Suite
                    </span>
                  </div>
                </div>

                {/* Collapse Toggle Button */}
                <button
                  onClick={() => setIsCollapsed(true)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer border border-transparent hover:border-slate-200"
                  title={language === 'EN' ? 'Collapse sidebar' : 'Kunja menyu'}
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>

              {/* Predictive Search Bar in Sidebar when expanded */}
              <div ref={searchRef} className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder={language === 'EN' ? "Search..." : "Tafuta..."}
                  className="w-full pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-900"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  onFocus={() => setSearchFocused(true)}
                />
                {searchQuery && (
                  <button 
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}

                {/* Search results overlay */}
                {searchFocused && searchQuery.trim() && (
                  <div className="absolute top-full left-0 right-0 mt-1 max-h-[280px] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl p-2 space-y-2 z-50">
                    {!hasSearchResults ? (
                      <p className="text-center py-3 text-slate-400 text-[11px]">{language === 'EN' ? 'No matches' : 'Hakuna matokeo'}</p>
                    ) : (
                      <div className="space-y-1.5 text-[11px]">
                        {searchResults.products.map(p => (
                          <div key={p.id} className="p-1.5 rounded hover:bg-slate-100 flex justify-between items-center">
                            <span className="font-bold truncate text-slate-800 max-w-[120px]">{p.name}</span>
                            <button onClick={() => handleSelectProductPOS(p)} className="bg-blue-600 text-white px-1.5 py-0.5 rounded text-[9px] font-bold">POS</button>
                          </div>
                        ))}
                        {searchResults.customers.map(c => (
                          <div key={c.id} onClick={() => handleSelectCustomer(c)} className="p-1.5 rounded hover:bg-slate-100 cursor-pointer font-bold text-blue-600 truncate">
                            {c.fullName}
                          </div>
                        ))}
                        {searchResults.invoices.map(inv => (
                          <div key={inv.id} onClick={() => handleSelectInvoice(inv)} className="p-1.5 rounded hover:bg-slate-100 cursor-pointer flex justify-between">
                            <span className="font-mono text-slate-700">{inv.invoiceNumber}</span>
                            <span className="text-[9px] text-slate-500 font-mono">TZS {inv.grandTotal.toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Navigation List Container */}
        <div className="flex-1 overflow-y-auto py-2 px-2 space-y-3 custom-scrollbar">
          {groups.map((group, groupIdx) => (
            <div key={groupIdx} className="space-y-1">
              {/* Group Section Header */}
              {!isCollapsed ? (
                <span className="text-[9px] font-black tracking-widest text-slate-400 uppercase block px-2 mt-2 mb-1">
                  {group.title}
                </span>
              ) : groupIdx > 0 ? (
                <div className="border-t border-slate-150 my-2 mx-1" />
              ) : null}
              
              {group.items.map((item) => {
                const hasAuth = item.roles.includes(currentUser.role);
                const Icon = item.icon;
                const active = activeTab === item.id;

                return (
                  <button
                    key={item.id}
                    disabled={!hasAuth}
                    onClick={() => handleSelectTab(item.id, hasAuth)}
                    className={`w-full group/item relative rounded-xl flex items-center transition-all duration-150 p-2.5 ${
                      !hasAuth 
                        ? 'opacity-30 cursor-not-allowed text-slate-400' 
                        : active 
                          ? 'bg-blue-600 text-white shadow-xs font-bold' 
                          : 'hover:bg-slate-100 text-slate-600'
                    } ${!isCollapsed ? 'px-3 gap-3' : 'justify-center'}`}
                    title={isCollapsed ? item.label : undefined}
                  >
                    <Icon className={`h-4.5 w-4.5 shrink-0 transition-transform duration-100 group-hover/item:scale-105 ${active ? 'text-white' : 'text-slate-500'}`} />
                    
                    {/* Item label (when expanded) */}
                    {!isCollapsed && (
                      <div className="leading-tight text-left overflow-hidden">
                        <span className={`text-[11.5px] font-bold block whitespace-nowrap ${active ? 'text-white' : 'text-slate-800'}`}>
                          {item.label}
                        </span>
                      </div>
                    )}

                    {/* Smooth collapsed tooltip overlay on hover */}
                    {isCollapsed && (
                      <div className="absolute left-full ml-3 px-3 py-2 bg-slate-900 text-white rounded-xl text-[11px] font-semibold whitespace-nowrap opacity-0 group-hover/item:opacity-100 pointer-events-none transition-all duration-150 transform translate-x-2 group-hover/item:translate-x-0 shadow-xl border border-slate-700/30 z-[100] leading-normal min-w-[140px]">
                        <div className="font-bold text-blue-400 text-xs">{item.label}</div>
                        <div className="text-[9.5px] text-slate-300 mt-0.5 leading-tight">{item.desc}</div>
                      </div>
                    )}

                    {/* Auth Lock Symbol */}
                    {!hasAuth && (
                      <Lock className={`h-3 w-3 text-slate-400 shrink-0 ${isCollapsed ? 'absolute bottom-1 right-1' : 'ml-auto'}`} />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Lower Persistent Controls Panel */}
        <div className="p-2.5 border-t border-slate-200 bg-slate-50/60 shrink-0 space-y-2">
          {/* Active Cashier Pill */}
          {!isCollapsed ? (
            <button
              onClick={() => setShowShiftModal(true)}
              className={`w-full p-2 border rounded-xl flex items-center justify-between text-left transition-all cursor-pointer ${
                activeOperator 
                  ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200' 
                  : 'bg-rose-50 hover:bg-rose-100 border-rose-200'
              }`}
              title={language === 'SW' ? 'Badili Muuzaji / Shift' : 'Switch Operator / Shift'}
            >
              <div className="flex items-center gap-2 overflow-hidden">
                <div className={`h-7 w-7 rounded-lg flex items-center justify-center text-white font-black text-[10px] shadow-xs shrink-0 ${
                  activeOperator ? 'bg-emerald-500' : 'bg-rose-500'
                }`}>
                  {activeOperator ? activeOperator.substring(0, 2).toUpperCase() : '?'}
                </div>
                <div className="leading-tight overflow-hidden">
                  <div className="text-[8px] font-black text-slate-400 uppercase tracking-widest leading-none">CASHIER</div>
                  <div className="text-[10.5px] font-extrabold text-slate-800 truncate mt-0.5 leading-none">
                    {activeOperator || (language === 'SW' ? 'Weka Muuzaji' : 'Set Cashier')}
                  </div>
                </div>
              </div>
              <UserCheck className={`h-4 w-4 shrink-0 ${activeOperator ? 'text-emerald-600' : 'text-rose-600'}`} />
            </button>
          ) : (
            <div 
              onClick={() => setShowShiftModal(true)}
              className="h-9 w-9 mx-auto rounded-xl bg-emerald-500 hover:bg-emerald-600 flex items-center justify-center text-white font-black text-xs shadow-xs cursor-pointer transition-all shrink-0 active:scale-95"
              title={`${activeOperator || 'Cashier'} | ${activeShift}`}
            >
              {activeOperator ? activeOperator.substring(0, 2).toUpperCase() : '?'}
            </div>
          )}

          {/* Role & Branch Selectors when expanded */}
          {!isCollapsed && (
            <div className="space-y-1.5 pt-1 border-t border-slate-200/80 text-left">
              {/* Role Persona Selector */}
              <div className="flex items-center justify-between gap-1 text-[10.5px]">
                <span className="text-[8.5px] font-black text-slate-400 uppercase tracking-widest shrink-0">{language === 'EN' ? 'ROLE' : 'WAJIBU'}</span>
                <select
                  value={currentUser.role}
                  onChange={(e) => handleRoleChange(e.target.value as UserRole)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[10.5px] font-extrabold focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 max-w-[130px] truncate"
                >
                  {roles.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              {/* Branch Selector */}
              <div className="flex items-center justify-between gap-1 text-[10.5px]">
                <span className="text-[8.5px] font-black text-slate-400 uppercase tracking-widest shrink-0">{language === 'EN' ? 'BRANCH' : 'TAWI'}</span>
                <select
                  value={currentBranch}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    db.setCurrentBranch(nextVal);
                    setCurrentBranch(nextVal);
                  }}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-[10.5px] font-extrabold focus:outline-none focus:ring-1 focus:ring-blue-500 text-slate-800 max-w-[130px] truncate"
                >
                  <option value="branch-main">HQ / Main</option>
                  {branches.filter((b) => b.id !== 'branch-main').map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>

              {/* Toolbar: Online Status + Language Switcher + Notification Bell */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-200/80">
                <div 
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-extrabold ${
                    isOnline 
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200' 
                      : 'bg-amber-50 text-amber-700 border-amber-300'
                  }`}
                  title={isOnline ? "Online" : "Offline"}
                >
                  {isOnline ? <Wifi className="h-3.5 w-3.5 text-emerald-500" /> : <WifiOff className="h-3.5 w-3.5 text-rose-500" />}
                  <span>{isOnline ? 'ONLINE' : 'OFFLINE'}</span>
                </div>

                {/* Translate EN/SW */}
                <button
                  onClick={() => {
                    const next = language === 'EN' ? 'SW' : 'EN';
                    db.setLanguage(next);
                    setLanguage(next);
                  }}
                  className="px-2 py-1 border border-slate-200 bg-white rounded-lg text-[10px] font-black text-blue-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  title="Switch Language"
                >
                  {language === 'EN' ? '🇬🇧 EN' : '🇹🇿 SW'}
                </button>

                {/* Notifications Bell */}
                <div className="relative">
                  <button
                    onClick={() => setShowNotifications(!showNotifications)}
                    className="p-1.5 border border-slate-200 bg-white rounded-full relative text-slate-600 cursor-pointer hover:bg-slate-100"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-red-600 text-white rounded-full text-[8px] w-3.5 h-3.5 flex items-center justify-center font-bold">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {showNotifications && (
                    <div className="absolute left-full bottom-0 ml-2 w-72 max-h-80 overflow-y-auto rounded-xl shadow-2xl border bg-white border-slate-200 z-50 p-3">
                      <div className="flex items-center justify-between border-b pb-2 mb-2">
                        <span className="font-bold text-xs">Arifa za Mfumo</span>
                        {unreadCount > 0 && (
                          <button onClick={handleMarkRead} className="text-blue-600 hover:underline text-[10px] font-semibold">
                            Soma zote
                          </button>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        {notifications.length === 0 ? (
                          <p className="text-center text-xs text-slate-400 py-3">Hakuna arifa mpya.</p>
                        ) : (
                          notifications.map((n) => (
                            <div key={n.id} className={`p-2 rounded border text-[10px] ${n.read ? 'bg-slate-50 border-slate-100 text-slate-500' : 'bg-blue-50 border-blue-200 text-slate-900 font-medium'}`}>
                              <div className="font-bold">{n.title}</div>
                              <p className="text-slate-500 mt-0.5">{n.message}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Quick QR Studio Launcher */}
          {isCollapsed ? (
            <button
              type="button"
              onClick={() => openQRGenerator()}
              className="w-full h-8 flex items-center justify-center rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer transition-colors border border-blue-200 mb-1.5"
              title={language === 'SW' ? 'Kizalisha QR Code na Lebo' : 'QR Code & Label Studio'}
            >
              <QrCode className="h-4 w-4 text-blue-600" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openQRGenerator()}
              className="w-full py-1.5 px-2.5 flex items-center justify-between rounded-xl bg-blue-50/80 hover:bg-blue-100 text-blue-700 cursor-pointer transition-colors text-[11px] font-bold border border-blue-200 mb-1.5"
              title={language === 'SW' ? 'Kizalisha QR Code na Lebo za Rafu' : 'QR Code & Label Studio'}
            >
              <div className="flex items-center gap-1.5">
                <QrCode className="h-3.5 w-3.5 text-blue-600" />
                <span>{language === 'SW' ? 'Kizalisha QR' : 'QR Studio'}</span>
              </div>
              <span className="text-[9px] bg-blue-200/80 text-blue-800 px-1.5 py-0.5 rounded font-extrabold">NEW</span>
            </button>
          )}

          {/* Explicit Expand / Collapse Footer Action */}
          {isCollapsed ? (
            <button
              onClick={() => setIsCollapsed(false)}
              className="w-full h-8 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-blue-50 text-slate-500 hover:text-blue-600 cursor-pointer transition-colors border border-slate-200"
              title={language === 'EN' ? 'Expand sidebar' : 'Kunjua menyu'}
            >
              <ArrowRight className="h-4 w-4 text-blue-600" />
            </button>
          ) : (
            <button
              onClick={() => setIsCollapsed(true)}
              className="w-full py-1.5 px-2 flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer transition-colors text-[11px] font-bold border border-slate-200"
              title={language === 'EN' ? 'Minimize sidebar' : 'Kunja menyu'}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>{language === 'EN' ? 'Minimize Sidebar' : 'Kunja Menyu'}</span>
            </button>
          )}
        </div>
      </aside>

      {/* =========================================================================
          4. SUPERMARKET SHIFT & CASHIER DESK MODAL
          ========================================================================= */}
      {showShiftModal && (
        <div className="fixed inset-0 bg-slate-950/70 z-[9999] flex items-center justify-center p-4 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 p-5 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-emerald-600" />
                <h3 className="font-extrabold text-xs uppercase tracking-wider text-slate-800">
                  {language === 'SW' ? 'Usimamizi wa Muuzaji / Shift' : 'Cashier Shift Management'}
                </h3>
              </div>
              <button 
                onClick={() => setShowShiftModal(false)} 
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1.5">
                  {language === 'SW' ? 'Muuzaji wa Sasa' : 'Current Terminal Operator'}
                </label>
                <div className={`rounded-xl p-3 border flex items-center gap-3 ${
                  activeOperator 
                    ? 'bg-emerald-50 border-emerald-200' 
                    : 'bg-rose-50 border-rose-200'
                }`}>
                  <div className={`h-9 w-9 rounded-lg flex items-center justify-center text-white font-black text-xs shadow-xs shrink-0 select-none ${
                    activeOperator ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}>
                    {activeOperator ? activeOperator.substring(0, 2).toUpperCase() : '??'}
                  </div>
                  <div className="leading-tight">
                    <div className="font-extrabold text-slate-900 text-xs">
                      {activeOperator || (language === 'SW' ? 'Hakuna Muuzaji' : 'No Operational Cashier')}
                    </div>
                    <div className={`text-[10px] font-extrabold mt-0.5 ${activeOperator ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {activeOperator ? activeShift : (language === 'SW' ? 'Tafadhali sajili jina hapa chini' : 'Please enter name below')}
                    </div>
                  </div>
                </div>
              </div>

              {/* Select from pre-saved rosters */}
              <div className="space-y-1.5">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">
                  {language === 'SW' ? 'Wauzaji Waliosajiliwa' : 'Registered Cashier List'}
                </label>
                
                {cashierRoster.length === 0 ? (
                  <div className="text-center py-4 bg-slate-50 text-slate-400 rounded-xl border border-dashed border-slate-200">
                    <p className="text-[10px] font-medium leading-relaxed">
                      {language === 'SW' 
                        ? 'Hakuna muuzaji aliyesajiliwa.\nAndika jina hapo chini kusajili.' 
                        : 'No cashiers registered yet.\nEnter a name below to register.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-1.5 max-h-40 overflow-y-auto pr-1">
                    {cashierRoster.map((cashierOption, index) => (
                      <div
                        key={cashierOption.name + '-' + index}
                        className={`flex items-center justify-between p-2 rounded-xl border text-[11px] font-extrabold transition-all ${
                          activeOperator === cashierOption.name
                            ? 'bg-blue-50 border-blue-400 text-blue-700'
                            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleConfirmShift(cashierOption.name, cashierOption.shift)}
                          className="flex-1 text-left flex items-center gap-2 py-0.5"
                        >
                          <span className={`w-2 h-2 rounded-full ${activeOperator === cashierOption.name ? 'bg-blue-500' : 'bg-slate-400'}`}></span>
                          <span>{cashierOption.name}</span>
                          <span className="text-[8.5px] opacity-70 uppercase tracking-wider ml-1 font-semibold">({cashierOption.shift})</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const updated = cashierRoster.filter((_, idx) => idx !== index);
                            setCashierRoster(updated);
                            localStorage.setItem('SmartERP_CashierRoster', JSON.stringify(updated));
                            if (activeOperator === cashierOption.name) {
                              localStorage.removeItem('SmartERP_ActiveOperator');
                              setActiveOperator('');
                              window.dispatchEvent(new Event('storage'));
                            }
                          }}
                          className="p-1 text-slate-400 hover:text-red-500 rounded hover:bg-slate-100"
                          title={language === 'SW' ? 'Futa' : 'Delete'}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Enter custom manual name (Dynamic Shift Change) */}
              <div className="border-t border-slate-100 pt-3.5 space-y-2">
                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">
                  {language === 'SW' ? 'Sajili Muuzaji Mpya' : 'Add New Cashier'}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder={language === 'SW' ? "Andika jina kamili..." : "Enter full name..."}
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    value={customOperatorInput}
                    onChange={(e) => setCustomOperatorInput(e.target.value)}
                  />
                  <select
                    className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] text-slate-800 font-extrabold focus:outline-none"
                    value={customShiftSelect}
                    onChange={(e) => setCustomShiftSelect(e.target.value)}
                  >
                    <option value="Shift ya Asubuhi">{language === 'SW' ? 'Asubuhi' : 'Morning'}</option>
                    <option value="Shift ya Mchana">{language === 'SW' ? 'Mchana' : 'Afternoon'}</option>
                    <option value="Shift ya Usiku">{language === 'SW' ? 'Usiku' : 'Night'}</option>
                  </select>
                  <button
                    onClick={() => {
                      if (customOperatorInput.trim()) {
                        const updated = [...cashierRoster, { name: customOperatorInput.trim(), shift: customShiftSelect }];
                        setCashierRoster(updated);
                        localStorage.setItem('SmartERP_CashierRoster', JSON.stringify(updated));
                        handleConfirmShift(customOperatorInput.trim(), customShiftSelect);
                        setCustomOperatorInput('');
                      }
                    }}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-black text-[10px] px-3 rounded-lg flex items-center shrink-0 uppercase tracking-wide cursor-pointer"
                  >
                    {language === 'SW' ? 'Weka' : 'Add'}
                  </button>
                </div>
              </div>

              <div className="text-[9.5px] leading-relaxed text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                ℹ️ {language === 'SW' 
                  ? 'Mauzo yote ya risiti (POS) na Ankara yatarekodiwa chini ya jina la muuzaji huyu.' 
                  : 'All sales receipts and Invoices will be registered under this cashier.'}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
