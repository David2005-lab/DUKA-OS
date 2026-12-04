/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  HelpCircle,
  LayoutDashboard,
  ShoppingCart,
  FileSpreadsheet,
  Package,
  Users,
  Contact,
  TrendingUp,
  Cpu,
  Settings,
  Database,
  Maximize2,
  QrCode,
  Tag,
  FileText,
  Globe
} from 'lucide-react';
import { LanguageCode, ThemeMode, UserRole } from '../types';
import { openQRGenerator } from '../utils/qrUtils';

interface CommandPaletteProps {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  language?: LanguageCode;
  setLanguage?: (lang: LanguageCode) => void;
  theme?: ThemeMode;
  setTheme?: (theme: ThemeMode) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  currentUser: { email: string; role: UserRole };
}

export default function CommandPalette({
  isOpen,
  setIsOpen,
  activeTab,
  setActiveTab,
  sidebarCollapsed,
  setSidebarCollapsed,
  currentUser
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
  };

  const items = [
    {
      id: 'dashboard',
      category: 'Sales & Commerce',
      title: 'Go to Dashboard',
      desc: 'View business summary, financial chart, and ledger overview',
      icon: LayoutDashboard,
      shortcut: 'Alt + 1',
      action: () => setActiveTab('dashboard')
    },
    {
      id: 'pos',
      category: 'Sales & Commerce',
      title: 'Go to Point of Sale (POS)',
      desc: 'Process customer checkouts and print thermal receipts',
      icon: ShoppingCart,
      shortcut: 'Alt + 2',
      action: () => setActiveTab('pos')
    },
    {
      id: 'prices',
      category: 'Sales & Commerce',
      title: 'Go to Price Catalog',
      desc: 'View retail and wholesale price lists and create quotations',
      icon: Tag,
      shortcut: 'Catalog',
      action: () => setActiveTab('prices')
    },
    {
      id: 'invoices',
      category: 'Sales & Commerce',
      title: 'Go to Invoices & Billing',
      desc: 'Create and manage tax-compliant customer invoices',
      icon: FileSpreadsheet,
      shortcut: 'Alt + 3',
      action: () => setActiveTab('invoices')
    },
    {
      id: 'documents',
      category: 'Sales & Commerce',
      title: 'Go to Document Center',
      desc: 'Preview and export PDF invoices, receipts, and quotations',
      icon: FileText,
      shortcut: 'PDFs',
      action: () => setActiveTab('documents')
    },
    {
      id: 'ecommerce',
      category: 'Sales & Commerce',
      title: 'Go to Online Storefront',
      desc: 'View digital product catalog and web customer orders',
      icon: Globe,
      shortcut: 'Store',
      action: () => setActiveTab('ecommerce')
    },
    {
      id: 'inventory',
      category: 'Inventory & Relationships',
      title: 'Go to Inventory & Transfers',
      desc: 'Manage product catalog, stock levels, and branch transfers',
      icon: Package,
      shortcut: 'Alt + 4',
      action: () => setActiveTab('inventory')
    },
    {
      id: 'crm',
      category: 'Inventory & Relationships',
      title: 'Go to Customers & CRM',
      desc: 'Manage customer profiles, credit balances, and purchase history',
      icon: Users,
      shortcut: 'Alt + 5',
      action: () => setActiveTab('crm')
    },
    {
      id: 'suppliers',
      category: 'Inventory & Relationships',
      title: 'Go to Suppliers & Staff',
      desc: 'Manage purchase orders, supplier accounts, and staff attendance',
      icon: Contact,
      shortcut: 'Alt + 6',
      action: () => setActiveTab('suppliers')
    },
    {
      id: 'accounting',
      category: 'Finance & Administration',
      title: 'Go to Reports & Accounting',
      desc: 'View profit & loss, balance sheet, cash flow, and general ledger',
      icon: TrendingUp,
      shortcut: 'Alt + 7',
      action: () => setActiveTab('accounting')
    },
    {
      id: 'aiAssistant',
      category: 'Finance & Administration',
      title: 'Go to Business Intelligence',
      desc: 'Run automated performance and financial health analysis',
      icon: Cpu,
      shortcut: 'Alt + 8',
      action: () => setActiveTab('aiAssistant')
    },
    {
      id: 'settings',
      category: 'Finance & Administration',
      title: 'Go to Settings & Audit Log',
      desc: 'Configure business profile, branches, and security audit trail',
      icon: Settings,
      shortcut: 'Alt + 9',
      action: () => setActiveTab('settings')
    },
    {
      id: 'backup',
      category: 'Finance & Administration',
      title: 'Go to Backup & Data',
      desc: 'Export data backups, CSV reports, and restore snapshots',
      icon: Database,
      shortcut: 'Alt + 0',
      action: () => setActiveTab('backup')
    },
    {
      id: 'toggle-sidebar',
      category: 'Workspace Actions',
      title: 'Toggle Sidebar Collapse',
      desc: 'Expand or collapse the left navigation sidebar',
      icon: Maximize2,
      shortcut: 'Alt + S',
      action: () => {
        setSidebarCollapsed(!sidebarCollapsed);
      }
    },
    {
      id: 'open-qr-studio',
      category: 'Workspace Actions',
      title: 'Open QR Code & Label Studio',
      desc: 'Generate and print QR codes and shelf labels for products and invoices',
      icon: QrCode,
      shortcut: 'QR Studio',
      action: () => {
        close();
        openQRGenerator();
      }
    }
  ];

  const filtered = items.filter(
    item =>
      item.title.toLowerCase().includes(query.toLowerCase()) ||
      item.desc.toLowerCase().includes(query.toLowerCase()) ||
      item.category.toLowerCase().includes(query.toLowerCase())
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleKeys = (e: KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex(prev => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex(prev => (filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filtered[selectedIndex]) {
          filtered[selectedIndex].action();
          close();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    };

    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, [isOpen, filtered, selectedIndex]);

  useEffect(() => {
    if (scrollRef.current) {
      const parent = scrollRef.current;
      const activeElement = parent.querySelector(`[data-index="${selectedIndex}"]`) as HTMLElement;
      if (activeElement) {
        const parentRect = parent.getBoundingClientRect();
        const activeRect = activeElement.getBoundingClientRect();
        if (activeRect.bottom > parentRect.bottom) {
          parent.scrollTop += activeRect.bottom - parentRect.bottom;
        } else if (activeRect.top < parentRect.top) {
          parent.scrollTop -= parentRect.top - activeRect.top;
        }
      }
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-950/60 z-[10000] flex items-start justify-center pt-20 px-4 backdrop-blur-xs select-none"
      onClick={close}
      id="command-palette-modal"
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden flex flex-col animate-fade-in"
        onClick={e => e.stopPropagation()}
      >
        <div className="relative border-b border-slate-200 p-4">
          <Search className="absolute left-4 top-5 h-4 w-4 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            className="w-full pl-9 pr-12 py-1 text-xs font-medium focus:outline-none placeholder-slate-400 text-slate-900 bg-transparent"
            placeholder="Search modules, actions, or tools..."
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
          />
          <kbd className="absolute right-4 top-4 px-2 py-0.5 text-[10px] font-mono font-semibold border rounded bg-slate-50 text-slate-500 border-slate-200 select-none">
            ESC
          </kbd>
        </div>

        <div className="px-4 py-2 bg-slate-50 text-[10px] text-slate-500 font-semibold border-b border-slate-100 flex justify-between items-center">
          <span>Quick Navigation & Actions</span>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <span className="border border-slate-200 px-1 rounded bg-white text-[9px] font-mono">↑↓</span> Navigate
            </span>
            <span className="flex items-center gap-1">
              <span className="border border-slate-200 px-1 rounded bg-white text-[9px] font-mono">ENTER</span> Open
            </span>
          </div>
        </div>

        <div ref={scrollRef} className="max-h-[320px] overflow-y-auto p-2 space-y-0.5 custom-scrollbar">
          {filtered.length === 0 ? (
            <div className="text-center py-10 text-slate-500 text-xs flex flex-col items-center justify-center gap-2">
              <HelpCircle className="h-6 w-6 text-slate-300" />
              <span>No matching modules or commands found</span>
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              const isItemActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  data-index={idx}
                  onClick={() => {
                    item.action();
                    close();
                  }}
                  className={`w-full text-left p-2.5 rounded-xl flex items-center justify-between transition-colors outline-none select-none cursor-pointer ${
                    isSelected ? 'bg-slate-900 text-white' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={`p-1.5 rounded-lg shrink-0 ${
                        isSelected
                          ? 'bg-white/15 text-white'
                          : isItemActive
                            ? 'bg-blue-50 text-blue-600'
                            : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="text-left min-w-0 pr-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-xs font-semibold leading-tight truncate ${
                            isSelected ? 'text-white' : 'text-slate-900'
                          }`}
                        >
                          {item.title}
                        </span>
                        {isItemActive && (
                          <span
                            className={`text-[9px] font-semibold px-1.5 py-0.2 rounded ${
                              isSelected ? 'bg-white/20 text-white' : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            Current
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[11px] block mt-0.5 leading-tight truncate ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {item.desc}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[10px] font-mono font-semibold border rounded px-1.5 py-0.5 ${
                        isSelected
                          ? 'bg-white/15 text-white border-white/20'
                          : 'bg-slate-50 text-slate-500 border-slate-200'
                      }`}
                    >
                      {item.shortcut}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="p-3 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-500 flex items-center justify-between">
          <span>Duka OS Enterprise Suite</span>
          <span>
            Active Role: <strong className="text-slate-800">{currentUser.role}</strong>
          </span>
        </div>
      </div>
    </div>
  );
}
