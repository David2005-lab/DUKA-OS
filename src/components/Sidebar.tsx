/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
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
  ChevronLeft,
  ChevronRight,
  Search,
  UserCheck,
  Tag,
  Database,
  Wifi,
  WifiOff,
  QrCode,
  Building2,
  ShieldCheck,
  KeyRound,
  Store,
  MoreVertical
} from 'lucide-react';
import { LanguageCode, ThemeMode, UserRole, Branch, Notification } from '../types';
import { db } from '../db';
import { openQRGenerator } from '../utils/qrUtils';
import {
  LicenseInfo,
  LicenseTier,
  isTabAllowedForTier,
  getRequiredTierForTab,
  getActiveLicense,
  getEffectiveMaxBranches
} from '../utils/licenseManager';
import OwnerPinModal, { isPrivilegedRole } from './OwnerPinModal';
import {
  ASSIGNABLE_STAFF_ROLES,
  UnifiedStaffMember,
  getAllUnifiedStaff,
  getRoleCountsMap,
  openStaffRolesDirectory,
  registerUnifiedStaffMember,
  removeUnifiedStaffMember,
  updateUnifiedStaffPin
} from '../utils/staffDirectory';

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
  activeLicense?: LicenseInfo;
  onOpenSubscription?: () => void;
  onLockedFeatureClick?: (featureLabel: string, requiredTier: LicenseTier) => void;
}

const normalizeShiftName = (shift: string): string => {
  if (!shift || shift === 'Shift ya Asubuhi') return 'Morning Shift';
  if (shift === 'Shift ya Mchana') return 'Afternoon Shift';
  if (shift === 'Shift ya Usiku') return 'Night Shift';
  return shift;
};

const translateShiftDisplay = (shift: string, sw: boolean): string => {
  const norm = normalizeShiftName(shift);
  if (!sw) return norm;
  if (norm === 'Morning Shift') return 'Zamu ya Asubuhi';
  if (norm === 'Afternoon Shift') return 'Zamu ya Mchana';
  if (norm === 'Night Shift') return 'Zamu ya Usiku';
  return norm;
};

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
  setIsCollapsed,
  activeLicense: propLicense,
  onOpenSubscription,
  onLockedFeatureClick
}: SidebarProps) {
  const sw = language === 'SW';
  const activeLicense = propLicense || getActiveLicense();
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
  const [unlistedPendingCount, setUnlistedPendingCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showQuickControls, setShowQuickControls] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRefMobile = useRef<HTMLDivElement>(null);
  const notifRefDesktop = useRef<HTMLDivElement>(null);
  const quickControlsRefMobile = useRef<HTMLDivElement>(null);
  const quickControlsRefDesktop = useRef<HTMLDivElement>(null);

  // Operator and shift state persistence
  const [activeOperator, setActiveOperator] = useState(() => localStorage.getItem('SmartERP_ActiveOperator') || '');
  const [activeShift, setActiveShift] = useState(() => {
    const saved = localStorage.getItem('SmartERP_ActiveShift') || 'Morning Shift';
    const normalized = normalizeShiftName(saved);
    if (normalized !== saved) {
      localStorage.setItem('SmartERP_ActiveShift', normalized);
    }
    return normalized;
  });
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [customOperatorInput, setCustomOperatorInput] = useState('');
  const [customShiftSelect, setCustomShiftSelect] = useState('Morning Shift');
  const [customRoleSelect, setCustomRoleSelect] = useState<Exclude<UserRole, 'Super Admin'>>('Cashier');
  const [customPhoneInput, setCustomPhoneInput] = useState('');
  const [customPinInput, setCustomPinInput] = useState('');
  const [cashierRoster, setCashierRoster] = useState<UnifiedStaffMember[]>(() =>
    getAllUnifiedStaff('Morning Shift')
  );
  const [pendingCashierSwitch, setPendingCashierSwitch] = useState<{
    name: string;
    shift: string;
    pin?: string;
  } | null>(null);
  const [roleStaffPicker, setRoleStaffPicker] = useState<{
    targetRole: UserRole;
    candidates: {
      id?: string;
      name: string;
      email: string;
      role: UserRole;
      pin?: string;
      phone?: string;
      shift?: string;
    }[];
  } | null>(null);
  const [pendingStaffAccount, setPendingStaffAccount] = useState<{
    id?: string;
    name: string;
    email: string;
    role: UserRole;
    pin?: string;
    shift?: string;
  } | null>(null);
  const [editingCashierIdx, setEditingCashierIdx] = useState<number | null>(null);
  const [editCashierPinInput, setEditCashierPinInput] = useState('');
  const [editCashierFeedback, setEditCashierFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [pendingCashierPinResetIdx, setPendingCashierPinResetIdx] = useState<number | null>(null);

  const handleConfirmShift = (name: string, shift: string) => {
    const cleanShift = normalizeShiftName(shift);
    localStorage.setItem('SmartERP_ActiveOperator', name);
    localStorage.setItem('SmartERP_ActiveShift', cleanShift);
    setActiveOperator(name);
    setActiveShift(cleanShift);
    const netTag = typeof navigator !== 'undefined' && navigator.onLine ? 'Online' : 'Offline';
    db.logAudit(
      'LOGIN',
      'UserSession',
      `Active operator ${name} started ${cleanShift} (${currentUser.role}) [${netTag}]`,
      `${name} (${currentUser.email})`
    );
    setShowShiftModal(false);
    window.dispatchEvent(new Event('storage'));
  };

  const handleSelectCashierOption = (cashierOption: { name: string; shift: string; pin?: string }) => {
    if (activeOperator !== cashierOption.name) {
      setPendingCashierSwitch({
        name: cashierOption.name,
        shift: cashierOption.shift,
        pin: cashierOption.pin && /^\d{4}$/.test(cashierOption.pin) ? cashierOption.pin : undefined
      });
      setPendingRole(null);
      setPendingStaffAccount(null);
      setPinModalOpen(true);
      return;
    }
    handleConfirmShift(cashierOption.name, cashierOption.shift);
  };

  const handleRequestEditCashierPin = (index: number) => {
    setEditCashierFeedback(null);
    if (!isPrivilegedRole(currentUser.role)) {
      setPendingCashierPinResetIdx(index);
      setPendingCashierSwitch(null);
      setPendingRole(null);
      setPinModalOpen(true);
      return;
    }
    setEditingCashierIdx(index);
    setEditCashierPinInput('');
  };

  const handleSaveCashierPin = (index: number, newPin?: string) => {
    const target = cashierRoster[index];
    if (!target) return;

    if (newPin !== undefined && !/^\d{4}$/.test(newPin)) {
      setEditCashierFeedback({
        type: 'err',
        text: sw ? 'PIN lazima iwe tarakimu 4 za namba pekee.' : 'PIN must be exactly 4 numeric digits.'
      });
      return;
    }

    updateUnifiedStaffPin(target, newPin, currentUser.email);
    setCashierRoster(getAllUnifiedStaff(activeShift));
    db.logAudit(
      'UPDATE',
      'CashierPIN',
      newPin
        ? `Reset 4-digit PIN for cashier ${target.name}`
        : `Removed 4-digit PIN lock for cashier ${target.name}`,
      currentUser.email
    );
    setEditingCashierIdx(null);
    setEditCashierPinInput('');
    setEditCashierFeedback({
      type: 'ok',
      text: newPin
        ? sw
          ? `PIN mpya ya ${target.name} imehifadhiwa.`
          : `New 4-digit PIN saved for ${target.name}.`
        : sw
        ? `Kufuli ya PIN imeondolewa kwa ${target.name}.`
        : `PIN lock removed for ${target.name}.`
    });
  };

  useEffect(() => {
    const loadNotif = () => {
      setNotifications(db.getNotifications());
      setUnlistedPendingCount(db.getUnlistedSales().filter((a) => a.status === 'Pending').length);
      setCashierRoster(getAllUnifiedStaff(activeShift));
      setActiveOperator(localStorage.getItem('SmartERP_ActiveOperator') || '');
    };
    loadNotif();

    window.addEventListener('db-update', loadNotif);
    window.addEventListener('storage', loadNotif);
    const interval = setInterval(loadNotif, 15000);

    return () => {
      window.removeEventListener('db-update', loadNotif);
      window.removeEventListener('storage', loadNotif);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchFocused(false);
      }
      const insideMobileNotif = notifRefMobile.current?.contains(target);
      const insideDesktopNotif = notifRefDesktop.current?.contains(target);
      if (!insideMobileNotif && !insideDesktopNotif) {
        setShowNotifications(false);
      }
      const insideMobileQuick = quickControlsRefMobile.current?.contains(target);
      const insideDesktopQuick = quickControlsRefDesktop.current?.contains(target);
      if (!insideMobileQuick && !insideDesktopQuick) {
        setShowQuickControls(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const currentBranchShortLabel =
    currentBranch === 'branch-main'
      ? sw
        ? 'Tawi Kuu'
        : 'HQ'
      : branches.find(b => b.id === currentBranch)?.name || (sw ? 'Tawi' : 'Branch');

  const renderQuickControlsMenu = (isMobile: boolean) => (
    <div
      className={`${
        isMobile
          ? 'absolute right-0 bottom-full mb-2 w-72 max-w-[calc(100vw-2rem)]'
          : isCollapsed
            ? 'fixed bottom-3 left-[80px] w-72'
            : 'fixed bottom-3 left-[296px] w-72'
      } rounded-2xl duka-glass-popover z-[9990] p-3.5 space-y-2.5 text-xs`}
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-2">
        <span className="font-semibold text-xs text-slate-900">
          {sw ? 'Vidhibiti vya Haraka' : 'Quick Controls'}
        </span>
        <button
          type="button"
          onClick={() => setShowQuickControls(false)}
          className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
          aria-label={sw ? 'Funga' : 'Close'}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Shift & PIN Quick Row */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setShowQuickControls(false);
            if (isMobile) setMobileMenuOpen(false);
            setShowShiftModal(true);
          }}
          className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <UserCheck className={`h-3.5 w-3.5 ${activeOperator ? 'text-emerald-600' : 'text-slate-500'}`} />
          <span className="truncate">{translateShiftDisplay(activeShift, sw)}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowQuickControls(false);
            setPendingRole(null);
            setPendingCashierSwitch(null);
            setPinModalOpen(true);
          }}
          className="py-1.5 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 font-semibold flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
          title={sw ? 'Dhibiti PIN ya Mmiliki' : 'Manage 4-digit Owner Security PIN'}
        >
          <KeyRound className="h-3.5 w-3.5 text-slate-500" />
          <span>PIN</span>
        </button>
      </div>

      {/* Role & Branch Selectors */}
      <div className="grid grid-cols-1 gap-2">
        <div className="bg-slate-50/70 border border-slate-200 rounded-lg px-2.5 py-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1">
              <ShieldCheck className="h-3 w-3 text-slate-400" />
              {sw ? 'Cheo' : 'Role'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowQuickControls(false);
                  handleRoleChange(currentUser.role);
                }}
                className="text-[10px] font-semibold text-blue-600 hover:underline cursor-pointer"
                title={sw ? 'Onyesha wafanyakazi wa cheo hiki' : 'Show staff registered for this role'}
              >
                {sw ? 'Chagua' : 'Switch'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowQuickControls(false);
                  if (isMobile) setMobileMenuOpen(false);
                  openStaffRolesDirectory(setActiveTab);
                }}
                className="text-[10px] font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                title={sw ? 'Simamia wafanyakazi na vyeo' : 'Manage staff and roles'}
              >
                {sw ? 'Dhibiti' : 'Manage'}
              </button>
            </div>
          </div>
          <select
            value={currentUser.role}
            onChange={e => {
              setShowQuickControls(false);
              handleRoleChange(e.target.value as UserRole);
            }}
            className="w-full bg-transparent text-xs font-semibold text-slate-800 focus:outline-none truncate cursor-pointer mt-0.5"
          >
            {(() => {
              const counts = getRoleCountsMap();
              return roles.map(r => (
                <option key={r} value={r}>
                  {counts[r] > 0 ? `${r} (${counts[r]})` : r}
                </option>
              ));
            })()}
          </select>
        </div>

        <div className="bg-slate-50/70 border border-slate-200 rounded-lg px-2.5 py-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1">
            <Building2 className="h-3 w-3 text-slate-400" />
            {sw ? 'Tawi' : 'Branch'}
          </span>
          <select
            value={currentBranch}
            onChange={e => {
              const nextVal = e.target.value;
              setShowQuickControls(false);
              if (nextVal === '__upgrade__') {
                if (isMobile) setMobileMenuOpen(false);
                if (onOpenSubscription) onOpenSubscription();
                return;
              }
              db.setCurrentBranch(nextVal);
              setCurrentBranch(nextVal);
            }}
            className="w-full bg-transparent text-xs font-semibold text-slate-800 focus:outline-none truncate cursor-pointer mt-0.5"
          >
            <option value="branch-main">{sw ? 'Tawi Kuu (HQ)' : 'HQ / Main'}</option>
            {branches
              .filter(b => b.id !== 'branch-main')
              .slice(0, Math.max(0, getEffectiveMaxBranches(activeLicense) - 1))
              .map(b => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            {branches.length > getEffectiveMaxBranches(activeLicense) && (
              <option value="__upgrade__">{sw ? '🔒 + Fungua Matawi' : '🔒 + Unlock Branches'}</option>
            )}
          </select>
        </div>
      </div>

      {/* Language, Plan & QR Studio */}
      <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
        <div className="flex items-center p-0.5 rounded-md bg-slate-100 border border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setLanguage('SW')}
            className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
              sw ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
            title="Tumia Kiswahili 100%"
          >
            SW
          </button>
          <button
            type="button"
            onClick={() => setLanguage('EN')}
            className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
              !sw ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
            title="Switch to English"
          >
            EN
          </button>
        </div>

        {onOpenSubscription && (
          <button
            type="button"
            onClick={() => {
              setShowQuickControls(false);
              if (isMobile) setMobileMenuOpen(false);
              onOpenSubscription();
            }}
            className="flex-1 py-1.5 px-2 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-200 flex items-center justify-center gap-1 text-[11px] font-semibold text-blue-700 transition-colors cursor-pointer truncate"
            title={sw ? 'Dhibiti Kifurushi & Namba ya Usajili' : 'Manage Subscription Package & Enter Activation Code'}
          >
            <KeyRound className="h-3 w-3 text-blue-600 shrink-0" />
            <span className="truncate">{activeLicense.tier}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setShowQuickControls(false);
            if (isMobile) setMobileMenuOpen(false);
            openQRGenerator();
          }}
          className="py-1.5 px-2.5 flex items-center justify-center gap-1 rounded-md bg-white hover:bg-slate-50 text-slate-700 cursor-pointer transition-colors text-[11px] font-semibold border border-slate-200 shrink-0"
          title={sw ? 'Studio ya QR Code' : 'Open QR Code & Label Studio'}
        >
          <QrCode className="h-3.5 w-3.5 text-slate-700" />
          <span>QR</span>
        </button>
      </div>
    </div>
  );

  const queryAll = () => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return { products: [], customers: [], invoices: [] };

    const matchedProducts = db
      .getProducts()
      .filter(
        p =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.brand && p.brand.toLowerCase().includes(q))
      )
      .slice(0, 4);

    const matchedCustomers = db
      .getCustomers()
      .filter(
        c =>
          c.fullName.toLowerCase().includes(q) ||
          c.phone.includes(q) ||
          (c.companyName && c.companyName.toLowerCase().includes(q)) ||
          (c.email && c.email.toLowerCase().includes(q))
      )
      .slice(0, 4);

    const matchedInvoices = db
      .getInvoices()
      .filter(
        i =>
          i.invoiceNumber.toLowerCase().includes(q) ||
          i.customerDetails.fullName.toLowerCase().includes(q) ||
          (i.customerDetails.companyName && i.customerDetails.companyName.toLowerCase().includes(q)) ||
          i.status.toLowerCase().includes(q)
      )
      .slice(0, 4);

    return {
      products: matchedProducts,
      customers: matchedCustomers,
      invoices: matchedInvoices
    };
  };

  const searchResults = queryAll();
  const hasSearchResults =
    searchQuery.trim().length > 0 &&
    (searchResults.products.length > 0 || searchResults.customers.length > 0 || searchResults.invoices.length > 0);

  const unreadCount = notifications.filter(n => !n.read).length;

  const roles: UserRole[] = [
    'Super Admin',
    'Owner',
    'Manager',
    'Accountant',
    'Cashier',
    'Salesperson',
    'Storekeeper'
  ];

  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pendingRole, setPendingRole] = useState<UserRole | null>(null);

  const buildCandidatesForRole = (role: UserRole) => {
    const unified = getAllUnifiedStaff(activeShift).filter(m => m.role === role);
    return unified.map(m => ({
      id: m.id,
      name: m.name,
      email: m.email,
      role: m.role,
      pin: m.pin,
      phone: m.phone,
      shift: m.shift
    }));
  };

  const applyRoleChange = (
    role: UserRole,
    staff?: {
      name: string;
      email: string;
      role: UserRole;
      shift?: string;
    } | null
  ) => {
    const email = staff?.email || role.toLowerCase().replace(/\s+/g, '') + '@enterprise-erp.com';
    db.setCurrentUser(email, role);
    setCurrentUser({ email, role });

    if (staff?.name) {
      localStorage.setItem('SmartERP_ActiveOperator', staff.name);
      setActiveOperator(staff.name);
      if (staff.shift) {
        const normShift = normalizeShiftName(staff.shift);
        localStorage.setItem('SmartERP_ActiveShift', normShift);
        setActiveShift(normShift);
      }
      window.dispatchEvent(new Event('storage'));
    }

    const netTag = typeof navigator !== 'undefined' && navigator.onLine ? 'Online' : 'Offline';
    const actorLabel = staff?.name ? `${staff.name} (${role})` : role;
    db.logAudit(
      'LOGIN',
      'UserSession',
      `Staff login: ${actorLabel} entered workspace via PIN [${netTag}]`,
      staff?.name ? `${staff.name} (${email})` : email
    );

    if (role === 'Cashier' || role === 'Salesperson') {
      setActiveTab('pos');
    } else if (role === 'Storekeeper' && !['dashboard', 'inventory', 'suppliers', 'ecommerce', 'backup'].includes(activeTab)) {
      setActiveTab('inventory');
    } else if (role === 'Accountant' && !['dashboard', 'accounting', 'invoices', 'documents', 'crm', 'prices', 'backup'].includes(activeTab)) {
      setActiveTab('accounting');
    }
  };

  const handleRoleChange = (role: UserRole) => {
    const candidates = buildCandidatesForRole(role);
    setRoleStaffPicker({ targetRole: role, candidates });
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

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({
    sales: false,
    operations: false,
    insights: false,
    system: false
  });

  const toggleGroup = (key: string) => {
    setCollapsedGroups(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const groups = [
    {
      key: 'sales',
      title: sw ? 'Mauzo & Biashara' : 'Sales & Commerce',
      items: [
        {
          id: 'dashboard',
          label: sw ? 'Dashibodi Kuu' : 'Dashboard',
          desc: sw ? 'Muhtasari wa biashara' : 'Business overview',
          icon: LayoutDashboard,
          roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson', 'Storekeeper']
        },
        {
          id: 'pos',
          label: sw ? 'Mauzo (POS)' : 'Point of Sale',
          desc: sw ? 'Keshia & risiti' : 'Checkout terminal',
          icon: ShoppingCart,
          roles: ['Super Admin', 'Owner', 'Manager', 'Cashier', 'Salesperson']
        },
        {
          id: 'prices',
          label: sw ? 'Orodha ya Bei' : 'Price Catalog',
          desc: sw ? 'Bei & nukuu (Quotes)' : 'Price lists & quotes',
          icon: Tag,
          roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson']
        },
        {
          id: 'invoices',
          label: sw ? 'Ankara & Malipo' : 'Invoices & Billing',
          desc: sw ? 'Ankara za kodi & madai' : 'Invoices & receivables',
          icon: FileSpreadsheet,
          roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson']
        },
        {
          id: 'documents',
          label: sw ? 'Kituo cha Nyaraka' : 'Document Center',
          desc: sw ? 'PDF za risiti & nukuu' : 'PDF receipts & quotes',
          icon: FileText,
          roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson']
        },
        {
          id: 'ecommerce',
          label: sw ? 'Duka la Mtandaoni' : 'Online Storefront',
          desc: sw ? 'Katalogi & oda mtandaoni' : 'Digital storefront',
          icon: Globe,
          roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson', 'Storekeeper']
        }
      ]
    },
    {
      key: 'operations',
      title: sw ? 'Stoki & Mahusiano' : 'Inventory & CRM',
      items: [
        {
          id: 'inventory',
          label: sw ? 'Stoki & Uhamisho' : 'Inventory & Transfers',
          desc: sw ? 'Bidhaa & matawi' : 'Stock & transfers',
          icon: Package,
          roles: ['Super Admin', 'Owner', 'Manager', 'Storekeeper', 'Accountant']
        },
        {
          id: 'crm',
          label: sw ? 'Wateja & Madeni' : 'Customers & CRM',
          desc: sw ? 'Wateja & mikopo' : 'Profiles & credit',
          icon: Users,
          roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Cashier', 'Salesperson']
        },
        {
          id: 'suppliers',
          label: sw ? 'Wazabuni & Wafanyakazi' : 'Suppliers & Staff',
          desc: sw ? 'Manunuzi & mahudhurio' : 'POs & staff roster',
          icon: Contact,
          roles: ['Super Admin', 'Owner', 'Manager', 'Accountant', 'Storekeeper']
        }
      ]
    },
    {
      key: 'insights',
      title: sw ? 'Fedha & Uchambuzi' : 'Finance & Insights',
      items: [
        {
          id: 'accounting',
          label: sw ? 'Fedha & Leja Kuu' : 'Finance & Ledger',
          desc: sw ? 'Taarifa za fedha & faida' : 'Statements & ledgers',
          icon: TrendingUp,
          roles: ['Super Admin', 'Owner', 'Manager', 'Accountant']
        },
        {
          id: 'aiAssistant',
          label: sw ? 'Uchambuzi wa Biashara' : 'Business Intelligence',
          desc: sw ? 'Takwimu & mwenendo' : 'Analytics & insights',
          icon: Cpu,
          roles: ['Super Admin', 'Owner', 'Manager', 'Accountant']
        }
      ]
    },
    {
      key: 'system',
      title: sw ? 'Mfumo & Backup' : 'System & Backup',
      items: [
        {
          id: 'settings',
          label: sw ? 'Mipangilio & Ukaguzi' : 'Settings & Audit Log',
          desc: sw ? 'Duka, matawi & usalama' : 'Profile & security logs',
          icon: Settings,
          roles: ['Super Admin', 'Owner', 'Manager']
        },
        {
          id: 'backup',
          label: sw ? 'Backup & Data' : 'Backup & Data',
          desc: sw ? 'Hifadhi & kurejesha' : 'Export & restoration',
          icon: Database,
          roles: ['Super Admin', 'Owner', 'Manager']
        }
      ]
    }
  ];

  const handleSelectTab = (tabId: string, hasAuth: boolean, itemLabel?: string) => {
    if (!hasAuth) return;
    const allowedByTier = isTabAllowedForTier(tabId, activeLicense.tier);
    if (!allowedByTier) {
      const reqTier = getRequiredTierForTab(tabId);
      setMobileMenuOpen(false);
      if (onLockedFeatureClick) {
        onLockedFeatureClick(itemLabel || tabId, reqTier);
      } else if (onOpenSubscription) {
        onOpenSubscription();
      }
      return;
    }
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* =========================================================================
          1. DEDICATED MOBILE TOP BAR (Fixed at top on screens < md)
          ========================================================================= */}
      <header className="md:hidden fixed top-0 left-0 right-0 h-14 bg-white/85 backdrop-blur-md border-b border-slate-200/80 z-40 px-3 flex items-center justify-between gap-2 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="h-9 w-9 flex items-center justify-center rounded-xl bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer border border-slate-200/90 shrink-0 shadow-2xs"
            id="mobile-nav-toggle"
            aria-label={sw ? 'Fungua Menyu' : 'Open Navigation Menu'}
            title={sw ? 'Fungua Menyu' : 'Open Navigation Menu'}
          >
            <Menu className="h-4.5 w-4.5 text-slate-700" />
          </button>

          <div className="flex items-center gap-2 min-w-0">
            {profile?.logoUrl ? (
              <img
                src={profile.logoUrl}
                className="h-7 w-7 object-contain rounded-lg border border-slate-200/90 shrink-0 bg-white"
                alt="Business Logo"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="h-7 w-7 bg-emerald-600 rounded-lg flex items-center justify-center text-white shrink-0 shadow-2xs">
                <Store className="h-4 w-4" />
              </div>
            )}
            <span className="hidden min-[380px]:inline font-sans font-bold text-sm text-slate-900 tracking-tight truncate">Duka OS</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
              isOnline
                ? 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80'
                : 'bg-amber-50/90 text-amber-800 border-amber-200/80'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span className="hidden min-[400px]:inline">{isOnline ? (sw ? 'Mtandaoni' : 'Online') : 'Offline'}</span>
          </span>

          <button
            onClick={() => setShowShiftModal(true)}
            className="h-9 px-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-800 flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
            title={sw ? 'Cashier na Zamu ya Sasa' : 'Active Cashier & Shift'}
          >
            <UserCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            <span className="max-w-[68px] truncate">{activeOperator || (sw ? 'Cashier' : 'Cashier')}</span>
          </button>

          <button
            type="button"
            onClick={() => openQRGenerator()}
            className="h-9 w-9 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0 shadow-2xs"
            title={sw ? 'Studio ya QR Code & Lebo' : 'QR Code & Label Studio'}
          >
            <QrCode className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* =========================================================================
          2. MOBILE SLIDE-OUT DRAWER (Mirrors Desktop Sidebar 1:1)
          ========================================================================= */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs transition-opacity animate-fade-in"
            onClick={() => setMobileMenuOpen(false)}
          />

          <div
            className="relative w-80 max-w-[88vw] h-full bg-[#f4f6f9]/95 backdrop-blur-xl flex flex-col shadow-2xl border-r border-slate-200/90 z-50 select-none justify-between"
            onClick={e => e.stopPropagation()}
          >
            {/* Top Section: Brand & Global Search (Matches Desktop Sidebar) */}
            <div className="px-3.5 py-3.5 border-b border-slate-200/70 shrink-0 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 overflow-hidden">
                  {profile?.logoUrl ? (
                    <img
                      src={profile.logoUrl}
                      className="h-9 w-9 object-contain rounded-xl border border-slate-200/90 shrink-0 shadow-2xs bg-white"
                      alt="Business Logo"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="h-9 w-9 bg-emerald-600 rounded-xl flex items-center justify-center text-white shrink-0 shadow-[0_2px_6px_rgba(5,150,105,0.28)]">
                      <Store className="h-5 w-5" />
                    </div>
                  )}
                  <div className="leading-tight overflow-hidden">
                    <h2 className="font-sans font-bold text-sm tracking-tight text-slate-900 flex items-center gap-1.5">
                      <span>Duka OS</span>
                      <span className="text-[11px] font-semibold text-emerald-700">
                        · Enterprise
                      </span>
                    </h2>
                    <span className="text-[11px] font-medium text-slate-500 block truncate mt-0.5">
                      {profile?.name || (sw ? 'Eneo la Biashara' : 'Business Suite')}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-8 w-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/80 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  title={sw ? 'Funga Menyu' : 'Close Menu'}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Global Search Input */}
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder={sw ? 'Tafuta bidhaa, ankara, wateja...' : 'Search products, invoices, clients...'}
                  className="w-full pl-8.5 pr-7 py-2 bg-white border border-slate-200/90 rounded-xl text-xs font-medium placeholder-slate-400 focus:outline-none text-slate-800 transition-all shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}

                {searchQuery.trim() && (
                  <div className="absolute top-full left-0 right-0 mt-1.5 max-h-[260px] overflow-y-auto rounded-xl duka-glass-popover p-2 space-y-2 z-50">
                    {!hasSearchResults ? (
                      <p className="text-center py-3 text-slate-500 text-xs">
                        {sw ? 'Hakuna taarifa iliyolingana' : 'No matching records found'}
                      </p>
                    ) : (
                      <div className="space-y-1.5 text-xs">
                        {searchResults.products.map(p => (
                          <div
                            key={p.id}
                            className="p-1.5 rounded-lg hover:bg-slate-50 flex justify-between items-center gap-2"
                          >
                            <span className="font-medium truncate text-slate-800 max-w-[155px]">{p.name}</span>
                            <button
                              onClick={() => {
                                handleSelectProductPOS(p);
                                setMobileMenuOpen(false);
                              }}
                              className="bg-emerald-600 text-white px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 cursor-pointer"
                            >
                              POS
                            </button>
                          </div>
                        ))}
                        {searchResults.customers.map(c => (
                          <div
                            key={c.id}
                            onClick={() => {
                              handleSelectCustomer(c);
                              setMobileMenuOpen(false);
                            }}
                            className="p-1.5 rounded-lg hover:bg-slate-50 cursor-pointer flex justify-between items-center"
                          >
                            <span className="font-medium text-slate-800 truncate">{c.fullName}</span>
                            <span className="text-[11px] text-slate-500">{sw ? 'Mteja' : 'Customer'}</span>
                          </div>
                        ))}
                        {searchResults.invoices.map(inv => (
                          <div
                            key={inv.id}
                            onClick={() => {
                              handleSelectInvoice(inv);
                              setMobileMenuOpen(false);
                            }}
                            className="p-1.5 rounded-lg hover:bg-slate-50 cursor-pointer flex justify-between items-center"
                          >
                            <span className="font-mono text-slate-800 font-medium">{inv.invoiceNumber}</span>
                            <span className="text-[11px] text-slate-500 font-mono">
                              TZS {inv.grandTotal.toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Collapsible Navigation Groups (Matches Desktop Sidebar 1:1) */}
            <div className="flex-1 min-h-0 overflow-y-auto py-3 px-3 space-y-4 custom-scrollbar">
              {groups.map((group, groupIdx) => {
                const isGroupCollapsed = Boolean(collapsedGroups[group.key]);
                return (
                  <div key={groupIdx} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.key)}
                      className="w-full flex items-center justify-between px-2.5 py-1 group/header cursor-pointer select-none"
                    >
                      <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase group-hover/header:text-slate-600 transition-colors">
                        {group.title}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-400">{group.items.length}</span>
                        <ChevronRight
                          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
                            isGroupCollapsed ? '' : 'rotate-90'
                          }`}
                        />
                      </div>
                    </button>

                    {!isGroupCollapsed && (
                      <div className="space-y-0.5">
                        {group.items.map(item => {
                          const hasAuth = item.roles.includes(currentUser.role);
                          const allowedByTier = isTabAllowedForTier(item.id, activeLicense.tier);
                          const reqTier = getRequiredTierForTab(item.id);
                          const Icon = item.icon;
                          const active = activeTab === item.id;

                          return (
                            <button
                              key={item.id}
                              disabled={!hasAuth}
                              onClick={() => handleSelectTab(item.id, hasAuth, item.label)}
                              className={`w-full group/item relative rounded-xl flex items-center px-2.5 py-2 gap-2.5 transition-all duration-150 cursor-pointer ${
                                !hasAuth
                                  ? 'opacity-40 cursor-not-allowed text-slate-400'
                                  : active
                                    ? 'bg-white text-slate-950 border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)]'
                                    : 'border border-transparent hover:bg-white/75 hover:border-slate-200/60 text-slate-700 hover:text-slate-950'
                              }`}
                            >
                              <div
                                className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                  active
                                    ? 'bg-emerald-600 text-white shadow-[0_1px_2px_rgba(5,150,105,0.28)]'
                                    : !allowedByTier
                                      ? 'bg-amber-50 text-amber-600 border border-amber-200/70'
                                      : 'bg-white/80 border border-slate-200/70 text-slate-500 group-hover/item:bg-white group-hover/item:text-emerald-700 group-hover/item:border-slate-200'
                                }`}
                              >
                                <Icon className="h-4 w-4 shrink-0" />
                              </div>

                              <div className="leading-tight text-left overflow-hidden flex-1 min-w-0">
                                <span className={`text-[13px] block truncate ${active ? 'font-bold text-slate-950' : 'font-semibold text-slate-800'}`}>
                                  {item.label}
                                </span>
                                <span
                                  className={`text-[11px] block truncate mt-0.5 ${
                                    active ? 'text-slate-500 font-medium' : 'text-slate-500 font-normal'
                                  }`}
                                >
                                  {item.desc}
                                </span>
                              </div>

                              {!hasAuth ? (
                                <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0 ml-auto" />
                              ) : !allowedByTier ? (
                                <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold uppercase shrink-0 ml-auto">
                                  {reqTier === 'Professional' ? 'PRO' : 'ENT'}
                                </span>
                              ) : item.id === 'inventory' && unlistedPendingCount > 0 ? (
                                <span
                                  className="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold shrink-0 ml-auto"
                                  title={sw ? `${unlistedPendingCount} bidhaa zilizouzwa POS zinahitaji usajili wa Stoki` : `${unlistedPendingCount} unlisted POS item(s) waiting for Stock registration`}
                                >
                                  {unlistedPendingCount}
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Streamlined Single-Row Footer (Matches Desktop) */}
            <div className="p-2.5 border-t border-slate-200/80 bg-white/70 backdrop-blur-sm shrink-0 space-y-1.5 relative">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowShiftModal(true);
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 min-w-0 p-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2 text-left transition-colors cursor-pointer"
                  title={`${activeOperator || (sw ? 'Weka Cashier' : 'Assign Cashier')} · ${translateShiftDisplay(activeShift, sw)}`}
                >
                  <div
                    className={`h-7 w-7 rounded-md flex items-center justify-center text-white font-bold text-xs shrink-0 ${
                      activeOperator ? 'bg-emerald-600' : 'bg-slate-500'
                    }`}
                  >
                    {activeOperator ? activeOperator.substring(0, 2).toUpperCase() : 'OP'}
                  </div>
                  <div className="leading-none overflow-hidden min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {activeOperator || (sw ? 'Weka Cashier' : 'Assign Cashier')}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                      {currentUser.role} · {currentBranchShortLabel}
                    </div>
                  </div>
                </button>

                {isPrivilegedRole(currentUser.role) ? (
                  <button
                    type="button"
                    onClick={() => applyRoleChange('Cashier')}
                    className="h-9 w-9 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    title={sw ? 'Funga mfumo uwe wa Cashier (utahitaji PIN kufungua)' : 'Lock terminal into Cashier Mode'}
                    aria-label={sw ? 'Funga' : 'Lock'}
                  >
                    <Lock className="h-3.5 w-3.5 text-amber-600" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setPendingRole('Owner');
                      setPendingCashierSwitch(null);
                      setPinModalOpen(true);
                    }}
                    className="h-9 w-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    title={sw ? 'Fungua hali ya Mmiliki kwa PIN' : 'Unlock Owner Mode with PIN'}
                    aria-label={sw ? 'Fungua' : 'Unlock'}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                  </button>
                )}

                {/* Notifications Popover */}
                <div ref={notifRefMobile} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickControls(false);
                      setShowNotifications(prev => !prev);
                    }}
                    className="h-9 w-9 border border-slate-200 bg-white rounded-lg relative text-slate-700 flex items-center justify-center cursor-pointer hover:bg-slate-50 transition-colors"
                    title={sw ? 'Taarifa za Mfumo' : 'System Notifications'}
                    aria-label={sw ? 'Taarifa' : 'Notifications'}
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-blue-600 text-white rounded-full text-[9.5px] min-w-[16px] h-4 px-1 flex items-center justify-center font-bold border border-white">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {showNotifications && (
                    <div className="absolute right-0 bottom-full mb-2 w-72 max-w-[calc(100vw-2rem)] max-h-72 overflow-y-auto rounded-2xl duka-glass-popover z-[9990] p-3">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2 gap-2">
                        <span className="font-semibold text-xs text-slate-900">
                          {sw ? 'Taarifa & Arifa' : 'Notifications'}
                        </span>
                        <div className="flex items-center gap-2">
                          {unreadCount > 0 && (
                            <button
                              type="button"
                              onClick={handleMarkRead}
                              className="text-blue-600 hover:underline text-xs font-medium cursor-pointer"
                            >
                              {sw ? 'Soma zote' : 'Mark read'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowNotifications(false)}
                            className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        {notifications.length === 0 ? (
                          <p className="text-center text-xs text-slate-500 py-4">
                            {sw ? 'Hakuna taarifa mpya.' : 'No new notifications.'}
                          </p>
                        ) : (
                          notifications.map(n => (
                            <div
                              key={n.id}
                              className={`p-2 rounded-lg border text-xs ${
                                n.read
                                  ? 'bg-slate-50 border-slate-100 text-slate-600'
                                  : 'bg-blue-50 border-blue-200 text-slate-900 font-medium'
                              }`}
                            >
                              <div className="font-semibold text-slate-900">{n.title}</div>
                              <p className="text-slate-600 text-[11px] mt-0.5 leading-snug">{n.message}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Controls Popover Trigger */}
                <div ref={quickControlsRefMobile} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      setShowQuickControls(prev => !prev);
                    }}
                    className={`h-9 w-9 border rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                      showQuickControls
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                    title={sw ? 'Vidhibiti vya Haraka (PIN, Cheo, Tawi, Lugha, Kifurushi, QR)' : 'Quick Controls (PIN, Role, Branch, Language, Plan, QR)'}
                    aria-label={sw ? 'Vidhibiti vya Haraka' : 'Quick Controls'}
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                  {showQuickControls && renderQuickControlsMenu(true)}
                </div>
              </div>

              <div className="pt-1 border-t border-slate-200/70 text-center">
                <span className="text-[10px] font-semibold tracking-wider uppercase text-slate-400 block truncate">
                  Powered by <strong className="text-slate-700 font-bold">DEV TEK INNOVATION</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          3. DESKTOP VERTICAL PERSISTENT SIDEBAR
          ========================================================================= */}
      <aside
        className={`hidden md:flex flex-col fixed top-0 left-0 bottom-0 h-screen min-h-screen border-r duka-glass-rail transition-all duration-200 ease-in-out z-40 ${
          isCollapsed ? 'w-18' : 'w-72'
        } overflow-visible justify-between select-none`}
      >
        {/* Top Section: Brand & Search */}
        <div className="px-3.5 py-3.5 border-b border-slate-200/70 shrink-0 space-y-3">
          {isCollapsed ? (
            <div className="flex flex-col items-center gap-2.5 py-0.5">
              {profile?.logoUrl ? (
                <img
                  src={profile.logoUrl}
                  className="h-9 w-9 object-contain rounded-xl border border-slate-200/90 shadow-2xs bg-white"
                  alt="Business Logo"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="h-9 w-9 bg-emerald-600 rounded-xl flex items-center justify-center text-white shadow-[0_2px_6px_rgba(5,150,105,0.28)]">
                  <Store className="h-5 w-5" />
                </div>
              )}
              <button
                onClick={() => setIsCollapsed(false)}
                className="p-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer border border-slate-200/90 shadow-2xs"
                title="Expand sidebar"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 overflow-hidden">
                  {profile?.logoUrl ? (
                    <img
                      src={profile.logoUrl}
                      className="h-9 w-9 object-contain rounded-xl border border-slate-200/90 shrink-0 shadow-2xs bg-white"
                      alt="Business Logo"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="h-9 w-9 bg-emerald-600 rounded-xl flex items-center justify-center text-white shrink-0 shadow-[0_2px_6px_rgba(5,150,105,0.28)]">
                      <Store className="h-5 w-5" />
                    </div>
                  )}
                  <div className="leading-tight overflow-hidden">
                    <h1 className="font-sans font-bold text-sm tracking-tight text-slate-900 flex items-center gap-1.5">
                      <span>Duka OS</span>
                      <span className="text-[11px] font-semibold text-emerald-700">
                        · Enterprise
                      </span>
                    </h1>
                    <span className="text-[11px] font-medium text-slate-500 block truncate mt-0.5">
                      {profile?.name || 'Business Suite'}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => setIsCollapsed(true)}
                  className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/80 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  title="Collapse sidebar"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>

              {/* Global Search Input */}
              <div ref={searchRef} className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder={sw ? 'Tafuta bidhaa, ankara, wateja...' : 'Search products, invoices, clients...'}
                  className="w-full pl-8.5 pr-7 py-2 bg-white border border-slate-200/90 rounded-xl text-xs font-medium placeholder-slate-400 focus:outline-none text-slate-800 transition-all shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                  value={searchQuery}
                  onChange={e => {
                    setSearchQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  onFocus={() => setSearchFocused(true)}
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}

                {searchFocused && searchQuery.trim() && (
                  <div className="absolute top-full left-0 right-0 mt-1.5 max-h-[300px] overflow-y-auto rounded-xl duka-glass-popover p-2 space-y-2 z-50">
                    {!hasSearchResults ? (
                      <p className="text-center py-3 text-slate-500 text-xs">
                        {sw ? 'Hakuna taarifa iliyolingana' : 'No matching records found'}
                      </p>
                    ) : (
                      <div className="space-y-1.5 text-xs">
                        {searchResults.products.map(p => (
                          <div
                            key={p.id}
                            className="p-1.5 rounded-lg hover:bg-slate-50 flex justify-between items-center gap-2"
                          >
                            <span className="font-medium truncate text-slate-800 max-w-[155px]">{p.name}</span>
                            <button
                              onClick={() => handleSelectProductPOS(p)}
                              className="bg-emerald-600 text-white px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 cursor-pointer"
                            >
                              POS
                            </button>
                          </div>
                        ))}
                        {searchResults.customers.map(c => (
                          <div
                            key={c.id}
                            onClick={() => handleSelectCustomer(c)}
                            className="p-1.5 rounded-lg hover:bg-slate-50 cursor-pointer flex justify-between items-center"
                          >
                            <span className="font-medium text-slate-800 truncate">{c.fullName}</span>
                            <span className="text-[11px] text-slate-500">{sw ? 'Mteja' : 'Customer'}</span>
                          </div>
                        ))}
                        {searchResults.invoices.map(inv => (
                          <div
                            key={inv.id}
                            onClick={() => handleSelectInvoice(inv)}
                            className="p-1.5 rounded-lg hover:bg-slate-50 cursor-pointer flex justify-between items-center"
                          >
                            <span className="font-mono text-slate-800 font-medium">{inv.invoiceNumber}</span>
                            <span className="text-[11px] text-slate-500 font-mono">
                              TZS {inv.grandTotal.toLocaleString()}
                            </span>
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

        {/* Clean, Organized Navigation Groups */}
        <div className="flex-1 min-h-0 overflow-y-auto py-3 px-3 space-y-4 custom-scrollbar">
          {groups.map((group, groupIdx) => {
            const isGroupCollapsed = Boolean(collapsedGroups[group.key]);
            return (
              <div key={groupIdx} className="space-y-1">
                {!isCollapsed ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    className="w-full flex items-center justify-between px-2.5 py-1 group/header cursor-pointer select-none"
                  >
                    <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase group-hover/header:text-slate-600 transition-colors">
                      {group.title}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums">{group.items.length}</span>
                      <ChevronRight
                        className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
                          isGroupCollapsed ? '' : 'rotate-90'
                        }`}
                      />
                    </div>
                  </button>
                ) : groupIdx > 0 ? (
                  <div className="border-t border-slate-200/80 my-2.5 mx-1.5" />
                ) : null}

                {(!isCollapsed && !isGroupCollapsed) || isCollapsed ? (
                  <div className="space-y-0.5">
                    {group.items.map(item => {
                      const hasAuth = item.roles.includes(currentUser.role);
                      const allowedByTier = isTabAllowedForTier(item.id, activeLicense.tier);
                      const reqTier = getRequiredTierForTab(item.id);
                      const Icon = item.icon;
                      const active = activeTab === item.id;

                      return (
                        <button
                          key={item.id}
                          disabled={!hasAuth}
                          onClick={() => handleSelectTab(item.id, hasAuth, item.label)}
                          className={`w-full group/item relative rounded-xl flex items-center transition-all duration-150 cursor-pointer ${
                            !isCollapsed ? 'px-2.5 py-2 gap-2.5' : 'justify-center p-2.5'
                          } ${
                            !hasAuth
                              ? 'opacity-40 cursor-not-allowed text-slate-400'
                              : active
                                ? 'bg-white text-slate-950 border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)]'
                                : 'border border-transparent hover:bg-white/75 hover:border-slate-200/60 text-slate-700 hover:text-slate-950'
                          }`}
                          title={
                            isCollapsed
                              ? `${item.label} — ${item.desc}${!allowedByTier ? ` (Requires ${reqTier} Package)` : ''}`
                              : undefined
                          }
                        >
                          <div
                            className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                              active
                                ? 'bg-emerald-600 text-white shadow-[0_1px_2px_rgba(5,150,105,0.28)]'
                                : !allowedByTier
                                  ? 'bg-amber-50 text-amber-600 border border-amber-200/70'
                                  : 'bg-white/80 border border-slate-200/70 text-slate-500 group-hover/item:bg-white group-hover/item:text-emerald-700 group-hover/item:border-slate-200'
                            }`}
                          >
                            <Icon className="h-4 w-4 shrink-0" />
                          </div>

                          {!isCollapsed && (
                            <div className="leading-tight text-left overflow-hidden flex-1 min-w-0">
                              <span className={`text-[13px] block truncate ${active ? 'font-bold text-slate-950' : 'font-semibold text-slate-800'}`}>
                                {item.label}
                              </span>
                              <span
                                className={`text-[11px] block truncate mt-0.5 ${
                                  active ? 'text-slate-500 font-medium' : 'text-slate-500 font-normal'
                                }`}
                              >
                                {item.desc}
                              </span>
                            </div>
                          )}

                          {!hasAuth ? (
                            <Lock
                              className={`h-3.5 w-3.5 text-slate-400 shrink-0 ${
                                isCollapsed ? 'absolute bottom-1 right-1' : 'ml-auto'
                              }`}
                            />
                          ) : !allowedByTier ? (
                            !isCollapsed ? (
                              <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold uppercase shrink-0 ml-auto">
                                {reqTier === 'Professional' ? 'PRO' : 'ENT'}
                              </span>
                            ) : (
                              <Lock className="h-3 w-3 text-amber-600 shrink-0 absolute bottom-1 right-1" />
                            )
                          ) : item.id === 'inventory' && unlistedPendingCount > 0 ? (
                            !isCollapsed ? (
                              <span
                                className="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold shrink-0 ml-auto"
                                title={sw ? `${unlistedPendingCount} bidhaa zilizouzwa POS zinahitaji usajili wa Stoki` : `${unlistedPendingCount} unlisted POS item(s) waiting for Stock registration`}
                              >
                                {unlistedPendingCount}
                              </span>
                            ) : (
                              <span className="h-2.5 w-2.5 rounded-full bg-amber-500 border border-white absolute top-1.5 right-1.5" />
                            )
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Streamlined Single-Row Footer */}
        <div className="p-2.5 border-t border-slate-200/80 bg-white/70 backdrop-blur-sm shrink-0 space-y-1.5">
          {!isCollapsed ? (
            <>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowShiftModal(true)}
                  className="flex-1 min-w-0 p-1.5 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2 text-left transition-colors cursor-pointer"
                  title={`${activeOperator || (sw ? 'Weka Cashier' : 'Assign Cashier')} · ${translateShiftDisplay(activeShift, sw)}`}
                >
                  <div
                    className={`h-7 w-7 rounded-md flex items-center justify-center text-white font-bold text-xs shrink-0 ${
                      activeOperator ? 'bg-emerald-600' : 'bg-slate-500'
                    }`}
                  >
                    {activeOperator ? activeOperator.substring(0, 2).toUpperCase() : 'OP'}
                  </div>
                  <div className="leading-none overflow-hidden min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {activeOperator || (sw ? 'Weka Cashier' : 'Assign Cashier')}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500 truncate mt-0.5">
                      {currentUser.role} · {currentBranchShortLabel}
                    </div>
                  </div>
                </button>

                {isPrivilegedRole(currentUser.role) ? (
                  <button
                    type="button"
                    onClick={() => applyRoleChange('Cashier')}
                    className="h-9 w-9 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    title={sw ? 'Funga mfumo uwe wa Cashier (utahitaji PIN kufungua)' : 'Lock terminal into Cashier Mode (requires Owner PIN)'}
                    aria-label={sw ? 'Funga' : 'Lock'}
                  >
                    <Lock className="h-3.5 w-3.5 text-amber-600" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setPendingRole('Owner');
                      setPendingCashierSwitch(null);
                      setPinModalOpen(true);
                    }}
                    className="h-9 w-9 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    title={sw ? 'Fungua hali ya Mmiliki / Meneja kwa PIN' : 'Unlock Owner / Manager mode with PIN'}
                    aria-label={sw ? 'Fungua' : 'Unlock'}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                  </button>
                )}

                {/* Notifications Popover */}
                <div ref={notifRefDesktop} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickControls(false);
                      setShowNotifications(prev => !prev);
                    }}
                    className="h-9 w-9 border border-slate-200 bg-white rounded-lg relative text-slate-700 flex items-center justify-center cursor-pointer hover:bg-slate-50 transition-colors"
                    title={sw ? 'Taarifa za Mfumo' : 'System Notifications'}
                    aria-label={sw ? 'Taarifa' : 'Notifications'}
                  >
                    <Bell className="h-3.5 w-3.5" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 bg-blue-600 text-white rounded-full text-[9.5px] min-w-[16px] h-4 px-1 flex items-center justify-center font-bold border border-white">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  {showNotifications && (
                    <div className="fixed bottom-3 left-[296px] w-80 max-h-80 overflow-y-auto rounded-2xl duka-glass-popover z-[9990] p-3.5">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2 gap-2">
                        <span className="font-semibold text-xs text-slate-900">
                          {sw ? 'Taarifa & Arifa' : 'Notifications'}
                        </span>
                        <div className="flex items-center gap-2">
                          {unreadCount > 0 && (
                            <button
                              type="button"
                              onClick={handleMarkRead}
                              className="text-blue-600 hover:underline text-xs font-medium cursor-pointer"
                            >
                              {sw ? 'Weka zote zimesomwa' : 'Mark all as read'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowNotifications(false)}
                            className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        {notifications.length === 0 ? (
                          <p className="text-center text-xs text-slate-500 py-4">
                            {sw ? 'Hakuna taarifa mpya.' : 'No new notifications.'}
                          </p>
                        ) : (
                          notifications.map(n => (
                            <div
                              key={n.id}
                              className={`p-2 rounded-lg border text-xs ${
                                n.read
                                  ? 'bg-slate-50 border-slate-100 text-slate-600'
                                  : 'bg-blue-50 border-blue-200 text-slate-900 font-medium'
                              }`}
                            >
                              <div className="font-semibold text-slate-900">{n.title}</div>
                              <p className="text-slate-600 text-[11px] mt-0.5 leading-snug">{n.message}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Quick Controls Popover Trigger */}
                <div ref={quickControlsRefDesktop} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      setShowQuickControls(prev => !prev);
                    }}
                    className={`h-9 w-9 border rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                      showQuickControls
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                    title={sw ? 'Vidhibiti vya Haraka (PIN, Cheo, Tawi, Lugha, Kifurushi, QR)' : 'Quick Controls (PIN, Role, Branch, Language, Plan, QR)'}
                    aria-label={sw ? 'Vidhibiti vya Haraka' : 'Quick Controls'}
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>
                  {showQuickControls && renderQuickControlsMenu(false)}
                </div>
              </div>

              <div className="pt-1 border-t border-slate-200/70 text-center">
                <span className="text-[10px] font-semibold tracking-wider uppercase text-slate-400 block truncate">
                  Powered by <strong className="text-slate-700 font-bold">DEV TEK INNOVATION</strong>
                </span>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setShowShiftModal(true)}
                className={`h-9 w-9 mx-auto rounded-lg flex items-center justify-center text-white font-bold text-xs cursor-pointer transition-colors shrink-0 ${
                  activeOperator ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-500 hover:bg-slate-600'
                }`}
                title={`${activeOperator || (sw ? 'Weka Cashier' : 'Assign Cashier')} | ${currentUser.role} · ${currentBranchShortLabel}`}
              >
                {activeOperator ? activeOperator.substring(0, 2).toUpperCase() : 'OP'}
              </button>

              <div ref={notifRefDesktop} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickControls(false);
                    setShowNotifications(prev => !prev);
                  }}
                  className="w-9 h-9 mx-auto flex items-center justify-center rounded-lg bg-white hover:bg-slate-50 text-slate-700 cursor-pointer transition-colors border border-slate-200 relative"
                  title={sw ? 'Taarifa za Mfumo' : 'System Notifications'}
                  aria-label={sw ? 'Taarifa' : 'Notifications'}
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 bg-blue-600 text-white rounded-full text-[9.5px] min-w-[16px] h-4 px-1 flex items-center justify-center font-bold border border-white">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {showNotifications && (
                  <div className="fixed bottom-3 left-[80px] w-80 max-h-80 overflow-y-auto rounded-2xl duka-glass-popover z-[9990] p-3.5">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2 gap-2">
                      <span className="font-semibold text-xs text-slate-900">
                        {sw ? 'Taarifa & Arifa' : 'Notifications'}
                      </span>
                      <div className="flex items-center gap-2">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkRead}
                            className="text-blue-600 hover:underline text-xs font-medium cursor-pointer"
                          >
                            {sw ? 'Weka zote zimesomwa' : 'Mark all as read'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowNotifications(false)}
                          className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {notifications.length === 0 ? (
                        <p className="text-center text-xs text-slate-500 py-4">
                          {sw ? 'Hakuna taarifa mpya.' : 'No new notifications.'}
                        </p>
                      ) : (
                        notifications.map(n => (
                          <div
                            key={n.id}
                            className={`p-2 rounded-lg border text-xs ${
                              n.read
                                ? 'bg-slate-50 border-slate-100 text-slate-600'
                                : 'bg-blue-50 border-blue-200 text-slate-900 font-medium'
                            }`}
                          >
                            <div className="font-semibold text-slate-900">{n.title}</div>
                            <p className="text-slate-600 text-[11px] mt-0.5 leading-snug">{n.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div ref={quickControlsRefDesktop} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowNotifications(false);
                    setShowQuickControls(prev => !prev);
                  }}
                  className={`w-9 h-9 mx-auto flex items-center justify-center rounded-lg border cursor-pointer transition-colors ${
                    showQuickControls
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                  title={sw ? 'Vidhibiti vya Haraka' : 'Quick Controls'}
                  aria-label={sw ? 'Vidhibiti vya Haraka' : 'Quick Controls'}
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
                {showQuickControls && renderQuickControlsMenu(false)}
              </div>

              <span
                className="text-[10px] font-bold tracking-tight uppercase text-slate-500 text-center leading-none"
                title="Powered by DEV TEK INNOVATION"
              >
                DEV TEK
              </span>
            </div>
          )}
        </div>
      </aside>

      {/* Dedicated Desktop Flex Spacer so the fixed sidebar never overlaps main workspace content */}
      <div
        aria-hidden="true"
        className={`hidden md:block shrink-0 transition-all duration-200 ease-in-out ${
          isCollapsed ? 'w-18' : 'w-72'
        }`}
      />

      {/* =========================================================================
          4. CASHIER & SHIFT MANAGEMENT MODAL (WITH PERSONAL 4-DIGIT PIN)
          ========================================================================= */}
      {showShiftModal && (
        <div className="fixed inset-0 bg-slate-950/60 z-[9999] flex items-center justify-center p-4 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-xl max-w-sm w-full shadow-xl border border-slate-200 p-5 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-slate-900" />
                <h3 className="font-bold text-sm text-slate-900">
                  {sw ? 'Usimamizi wa Cashier & Zamu (PIN)' : 'Cashier & Shift Management'}
                </h3>
              </div>
              <button
                onClick={() => setShowShiftModal(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <label className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                  {sw ? 'Mhudumu wa Sasa wa POS' : 'Current Terminal Operator'}
                </label>
                <div
                  className={`rounded-lg p-3 border flex items-center gap-3 ${
                    activeOperator ? 'bg-slate-100 border-slate-300' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div
                    className={`h-9 w-9 rounded-lg flex items-center justify-center text-white font-bold text-xs shrink-0 select-none ${
                      activeOperator ? 'bg-slate-900' : 'bg-slate-400'
                    }`}
                  >
                    {activeOperator ? activeOperator.substring(0, 2).toUpperCase() : 'OP'}
                  </div>
                  <div className="leading-tight">
                    <div className="font-bold text-slate-900 text-xs">
                      {activeOperator || (sw ? 'Hakuna Cashier Aliyechaguliwa' : 'No Cashier Assigned')}
                    </div>
                    <div
                      className={`text-[11px] font-medium mt-0.5 ${
                        activeOperator ? 'text-slate-900' : 'text-slate-500'
                      }`}
                    >
                      {activeOperator
                        ? translateShiftDisplay(activeShift, sw)
                        : sw
                        ? 'Chagua au sajili mhudumu hapa chini'
                        : 'Select or register an operator below'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Select from pre-saved roster */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-500 block">
                  {sw ? 'Wahudumu Waliosajiliwa' : 'Registered Cashiers'}
                </label>

                {editCashierFeedback && (
                  <div
                    className={`p-2 rounded-lg text-[11px] font-semibold border ${
                      editCashierFeedback.type === 'ok'
                        ? 'bg-slate-100 border-slate-300 text-slate-900'
                        : 'bg-slate-100 border-slate-400 text-slate-950 font-bold'
                    }`}
                  >
                    {editCashierFeedback.text}
                  </div>
                )}

                {cashierRoster.length === 0 ? (
                  <div className="text-center py-4 bg-slate-50 text-slate-500 rounded-lg border border-dashed border-slate-200">
                    <p className="text-xs font-medium">
                      {sw
                        ? 'Bado hakuna cashier aliyesajiliwa. Ongeza jina & PIN hapa chini.'
                        : 'No cashiers registered yet. Add a name & PIN below to start.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-1.5 max-h-52 overflow-y-auto pr-1">
                    {cashierRoster.map((cashierOption, index) => (
                      <div key={(cashierOption.id || cashierOption.name) + '-' + index} className="space-y-1.5">
                        <div
                          className={`flex items-center justify-between p-2 rounded-lg border text-xs font-semibold transition-colors ${
                            activeOperator === cashierOption.name
                              ? 'bg-slate-100 border-slate-400 text-slate-900'
                              : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectCashierOption(cashierOption)}
                            className="flex-1 text-left flex items-center gap-1.5 py-0.5 cursor-pointer min-w-0 flex-wrap"
                          >
                            <span className="font-bold truncate text-slate-900">{cashierOption.name}</span>
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 shrink-0">
                              {cashierOption.role}
                            </span>
                            <span className="text-[10px] text-slate-500 font-medium shrink-0">
                              {translateShiftDisplay(cashierOption.shift, sw)}
                            </span>
                            {cashierOption.pin && (
                              <span title={sw ? 'Inalindwa na PIN' : 'PIN Protected'} className="inline-flex shrink-0">
                                <Lock className="h-3 w-3 text-slate-700" />
                              </span>
                            )}
                          </button>
                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                handleRequestEditCashierPin(index);
                              }}
                              className="p-1 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-200/70 cursor-pointer"
                              title={sw ? 'Badili / Rejesha PIN' : 'Change / Reset PIN'}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                removeUnifiedStaffMember(cashierOption, currentUser.email);
                                setCashierRoster(getAllUnifiedStaff(activeShift));
                                if (editingCashierIdx === index) setEditingCashierIdx(null);
                                if (activeOperator === cashierOption.name) {
                                  localStorage.removeItem('SmartERP_ActiveOperator');
                                  setActiveOperator('');
                                  window.dispatchEvent(new Event('storage'));
                                }
                              }}
                              className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                              title={sw ? 'Ondoa Mhudumu' : 'Remove Staff'}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {editingCashierIdx === index && (
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-2">
                            <div className="flex items-center justify-between text-[11px] font-bold text-slate-800">
                              <span>
                                {sw
                                  ? `Weka PIN Mpya: ${cashierOption.name}`
                                  : `Set New PIN: ${cashierOption.name}`}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCashierIdx(null);
                                  setEditCashierPinInput('');
                                }}
                                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                              >
                                {sw ? 'Ghairi' : 'Cancel'}
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="password"
                                maxLength={4}
                                value={editCashierPinInput}
                                onChange={e => setEditCashierPinInput(e.target.value.replace(/\D/g, ''))}
                                placeholder="PIN (4)"
                                className="w-24 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-xs text-center text-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveCashierPin(index, editCashierPinInput.trim())}
                                className="flex-1 py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] cursor-pointer"
                              >
                                {sw ? 'Hifadhi PIN' : 'Save PIN'}
                              </button>
                              {cashierOption.pin && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveCashierPin(index, undefined)}
                                  className="py-1.5 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 font-semibold text-[11px] cursor-pointer"
                                >
                                  {sw ? 'Ondoa PIN' : 'Clear PIN'}
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Register new operator directly into Unified Staff Directory + Cloud */}
              <div className="border-t border-slate-100 pt-3.5 space-y-2">
                <label className="text-[11px] font-semibold text-slate-500 block">
                  {sw ? 'Sajili Cashier / Mfanyakazi Mpya (na PIN)' : 'Register Cashier / Staff (with Role & PIN)'}
                </label>
                <div className="space-y-2">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      placeholder={sw ? 'Jina kamili...' : 'Full name...'}
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                      value={customOperatorInput}
                      onChange={e => setCustomOperatorInput(e.target.value)}
                    />
                    <input
                      type="password"
                      maxLength={4}
                      placeholder="PIN (4)"
                      className="w-20 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-mono text-center text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                      value={customPinInput}
                      onChange={e => setCustomPinInput(e.target.value.replace(/\D/g, ''))}
                      title={sw ? 'PIN ya siri ya tarakimu 4 kwa huyu mhudumu' : 'Optional 4-digit PIN'}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-800 font-semibold focus:outline-none"
                      value={customRoleSelect}
                      onChange={e => setCustomRoleSelect(e.target.value as Exclude<UserRole, 'Super Admin'>)}
                    >
                      {ASSIGNABLE_STAFF_ROLES.map(r => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder={sw ? 'Simu (hiari)...' : 'Phone (optional)...'}
                      className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
                      value={customPhoneInput}
                      onChange={e => setCustomPhoneInput(e.target.value)}
                    />
                  </div>
                  <div className="flex gap-1.5">
                    <select
                      className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-800 font-medium focus:outline-none"
                      value={customShiftSelect}
                      onChange={e => setCustomShiftSelect(e.target.value)}
                    >
                      <option value="Morning Shift">{sw ? 'Zamu ya Asubuhi' : 'Morning Shift'}</option>
                      <option value="Afternoon Shift">{sw ? 'Zamu ya Mchana' : 'Afternoon Shift'}</option>
                      <option value="Night Shift">{sw ? 'Zamu ya Usiku' : 'Night Shift'}</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (customOperatorInput.trim()) {
                          const registered = registerUnifiedStaffMember({
                            name: customOperatorInput.trim(),
                            role: customRoleSelect,
                            shift: customShiftSelect,
                            phone: customPhoneInput.trim(),
                            pin: customPinInput.trim(),
                            userEmail: currentUser.email
                          });
                          setCashierRoster(getAllUnifiedStaff(activeShift));
                          handleConfirmShift(registered.name, registered.shift);
                          setCustomOperatorInput('');
                          setCustomPhoneInput('');
                          setCustomPinInput('');
                        }
                      }}
                      className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-4 py-1.5 rounded-lg flex items-center shrink-0 cursor-pointer transition-colors"
                    >
                      {sw ? 'Sajili & Tumia' : 'Register & Use'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                <span className="leading-snug">
                  {sw
                    ? 'Wote wanaosajiliwa hapa huonekana pia kwenye Wafanyakazi & Vyeo.'
                    : 'Synced automatically with the Staff & Roles directory.'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowShiftModal(false);
                    setMobileMenuOpen(false);
                    openStaffRolesDirectory(setActiveTab);
                  }}
                  className="text-[11px] font-bold text-slate-900 hover:underline shrink-0 cursor-pointer"
                >
                  {sw ? 'Fungua →' : 'Manage →'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          5. ROLE-BASED REGISTERED STAFF PICKER MODAL (ONLINE & OFFLINE PIN)
          ========================================================================= */}
      {roleStaffPicker && (
        <div className="fixed inset-0 bg-slate-950/70 z-[9998] flex items-center justify-center p-4 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-white/10 flex items-center justify-center">
                  <ShieldCheck className="h-5 w-5 text-slate-200" />
                </div>
                <div>
                  <h3 className="font-bold text-sm leading-tight">
                    {sw
                      ? `Chagua Mfanyakazi: ${roleStaffPicker.targetRole}`
                      : `Select Staff: ${roleStaffPicker.targetRole}`}
                  </h3>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    {sw
                      ? `Orodha ya wafanyakazi wa ${roleStaffPicker.targetRole} (Inahitaji PIN kuingia)`
                      : `Registered ${roleStaffPicker.targetRole} directory (PIN required online & offline)`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRoleStaffPicker(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              {/* Role overview quick switch pills */}
              <div className="flex flex-wrap gap-1.5 pb-2 border-b border-slate-100">
                {(() => {
                  const counts = getRoleCountsMap();
                  return roles.map(r => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => handleRoleChange(r)}
                      className={`px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer transition-colors ${
                        roleStaffPicker.targetRole === r
                          ? 'bg-slate-900 text-white border-slate-900'
                          : counts[r] > 0
                            ? 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
                            : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {r} ({counts[r]})
                    </button>
                  ));
                })()}
              </div>

              {roleStaffPicker.candidates.length > 0 ? (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {roleStaffPicker.candidates.map((cand, idx) => (
                    <button
                      key={`${cand.name}-${idx}`}
                      type="button"
                      onClick={() => {
                        setPendingRole(roleStaffPicker.targetRole);
                        setPendingStaffAccount(cand);
                        setPendingCashierSwitch(null);
                        setPendingCashierPinResetIdx(null);
                        setRoleStaffPicker(null);
                        setPinModalOpen(true);
                      }}
                      className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 transition-colors flex items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-9 w-9 rounded-lg bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                          {cand.name.substring(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{cand.name}</div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {cand.role}
                            {cand.phone ? ` · ${cand.phone}` : ''}
                            {cand.shift ? ` · ${translateShiftDisplay(cand.shift, sw)}` : ''}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-1 rounded-md text-[10px] font-bold flex items-center gap-1 shrink-0 border ${
                          cand.pin
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-100 text-slate-800 border-slate-300'
                        }`}
                      >
                        <Lock className="h-3 w-3" />
                        <span>{cand.pin ? (sw ? 'PIN Binafsi' : 'Staff PIN') : (sw ? 'PIN Kuu' : 'Owner PIN')}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
                  <p className="font-semibold text-slate-700">
                    {sw
                      ? `Hakuna mfanyakazi aliyesajiliwa na cheo cha "${roleStaffPicker.targetRole}" kwenye Orodha ya Wafanyakazi.`
                      : `No registered staff found under role "${roleStaffPicker.targetRole}" in the Employee Directory.`}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {sw
                      ? 'Bonyeza "+ Sajili Wafanyakazi" hapa chini ili kuongeza mfanyakazi au chagua cheo kingine chenye namba (1+) hapo juu.'
                      : 'Click "+ Register Staff" below to add staff or pick a role with registered members above.'}
                  </p>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const targetRole = roleStaffPicker.targetRole;
                    setPendingRole(targetRole);
                    setPendingStaffAccount(null);
                    setPendingCashierSwitch(null);
                    setPendingCashierPinResetIdx(null);
                    setRoleStaffPicker(null);
                    setPinModalOpen(true);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>
                    {sw
                      ? `Ingia kama ${roleStaffPicker.targetRole} (PIN ya Mmiliki)`
                      : `Enter as ${roleStaffPicker.targetRole} (Owner PIN)`}
                  </span>
                </button>
                {isPrivilegedRole(currentUser.role) && (
                  <button
                    type="button"
                    onClick={() => {
                      setRoleStaffPicker(null);
                      setMobileMenuOpen(false);
                      openStaffRolesDirectory(setActiveTab);
                    }}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs cursor-pointer"
                  >
                    {sw ? '+ Sajili Wafanyakazi' : '+ Register Staff'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <OwnerPinModal
        isOpen={pinModalOpen}
        onClose={() => {
          setPinModalOpen(false);
          setPendingRole(null);
          setPendingStaffAccount(null);
          setPendingCashierSwitch(null);
          setPendingCashierPinResetIdx(null);
        }}
        onSuccess={() => {
          if (pendingCashierPinResetIdx !== null) {
            setEditingCashierIdx(pendingCashierPinResetIdx);
            setEditCashierPinInput('');
            setEditCashierFeedback(null);
          } else if (pendingCashierSwitch) {
            handleConfirmShift(pendingCashierSwitch.name, pendingCashierSwitch.shift);
          } else if (pendingRole) {
            applyRoleChange(pendingRole, pendingStaffAccount);
          }
          setPinModalOpen(false);
          setPendingRole(null);
          setPendingStaffAccount(null);
          setPendingCashierSwitch(null);
          setPendingCashierPinResetIdx(null);
        }}
        language={language}
        expectedPin={pendingCashierSwitch?.pin || pendingStaffAccount?.pin}
        staffName={pendingCashierSwitch?.name || pendingStaffAccount?.name}
        staffRole={pendingStaffAccount?.role || (pendingCashierSwitch ? 'Cashier' : pendingRole || undefined)}
        actionTitle={
          pendingCashierPinResetIdx !== null
            ? sw
              ? 'Idhinisha Kubadili PIN ya Cashier'
              : 'Authorize Cashier PIN Reset'
            : pendingCashierSwitch
            ? sw
              ? `Fungua Zamu ya ${pendingCashierSwitch.name}`
              : `Unlock Shift: ${pendingCashierSwitch.name}`
            : pendingStaffAccount
            ? sw
              ? `Ingia: ${pendingStaffAccount.name} (${pendingStaffAccount.role})`
              : `Staff Login: ${pendingStaffAccount.name} (${pendingStaffAccount.role})`
            : pendingRole
            ? sw
              ? `Badili Cheo kwenda ${pendingRole}`
              : `Switch Role to ${pendingRole}`
            : sw
            ? 'Thibitisha au Badili PIN ya Mmiliki'
            : 'Verify or Change 4-Digit Owner Security PIN'
        }
        userEmail={pendingStaffAccount?.email || currentUser.email}
      />
    </>
  );
}
