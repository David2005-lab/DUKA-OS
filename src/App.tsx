/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Sidebar from './components/Sidebar';
import POS from './components/POS';
import Inventory from './components/Inventory';
import Invoicing from './components/Invoicing';
import CRM from './components/CRM';
import SupplierStaff from './components/SupplierStaff';
import Accounting from './components/Accounting';
import EcommerceStore from './components/EcommerceStore';
import AIAssistant from './components/AIAssistant';
import SettingsAudit from './components/SettingsAudit';
import PriceCatalog from './components/PriceCatalog';
import DocumentCenter from './components/DocumentCenter';
import BackupHub from './components/BackupHub';
import PrintPreviewModal from './components/PrintPreviewModal';
import GuidedTour from './components/GuidedTour';
import ReorderToast from './components/ReorderToast';
import QuickUploadHub from './components/QuickUploadHub';
import CommandPalette from './components/CommandPalette';
import { PWAInstallPrompt } from './components/PWAInstallPrompt';
import QRCodeGeneratorModal from './components/QRCodeGeneratorModal';
import SubscriptionModal from './components/SubscriptionModal';
import UniversalQRVerifierModal from './components/UniversalQRVerifierModal';
import { openQRGenerator } from './utils/qrUtils';
import { ExportButton } from './components/ExportButton';
import { exportLedgerToCSV, exportLedgerToPDF, exportKpiSummaryToPDF } from './utils/exportHelpers';
import {
  LicenseInfo,
  LicenseTier,
  TIER_CONFIGS,
  getActiveLicense,
  getLicenseDaysRemaining,
  isTabAllowedForTier,
  getRequiredTierForTab,
  openSubscriptionUpgrade,
  buildDevTekRenewalWhatsAppUrl,
  buildDevTekRenewalMailtoUrl
} from './utils/licenseManager';

import {
  LanguageCode,
  ThemeMode,
  UserRole,
  Branch,
  Product,
  Invoice,
  Transaction
} from './types';
import { db } from './db';
import {
  TrendingUp,
  Users,
  AlertTriangle,
  FileSpreadsheet,
  BookOpen,
  Building2,
  CheckCircle2,
  GripVertical,
  Settings,
  EyeOff,
  Home,
  ChevronRight,
  ChevronLeft,
  Move,
  ArrowDownUp,
  RefreshCw,
  Info,
  QrCode,
  HelpCircle,
  ArrowUpRight,
  ShieldCheck,
  Search,
  Download,
  KeyRound,
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  RotateCcw,
  Mail,
  X,
  UserPlus,
  Trash2,
  Copy,
  Send
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  subscribeToCloudAuth,
  signInWithGoogleEmail,
  signOutCloudEmail,
  syncWorkspaceToCloud,
  restoreWorkspaceFromCloud,
  inspectCloudBackup,
  hasLocalWorkspaceData,
  hasPendingCloudSync,
  markPendingCloudSync,
  getLastCloudSyncMeta,
  getLastRestoredUid,
  verifyLicenseWithCloud,
  subscribeToLiveLicenseStatus,
  isCurrentlyApplyingRemoteShopSync,
  getJoinedShopMeta,
  leaveJoinedShop,
  createOrEnableOwnerShopWorkspace,
  inviteStaffToShop,
  fetchShopDirectory,
  removeShopMemberOrInvite,
  findPendingInvitesForEmail,
  joinShopWorkspace,
  pushShopWorkspaceModules,
  subscribeToShopLiveSync,
  SharedShopMeta,
  ShopInviteRecord,
  ShopMemberRecord,
  ShopRole,
  CloudUserAccountSummary
} from './utils/firebaseSync';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [language, setLanguage] = useState<LanguageCode>('EN');
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [currentBranch, setCurrentBranch] = useState('branch-main');
  const [currentUser, setCurrentUser] = useState<{ email: string; role: UserRole }>({
    email: 'admin@enterprise-erp.com',
    role: 'Super Admin'
  });

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isRestoringCloud, setIsRestoringCloud] = useState(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [syncErrorToast, setSyncErrorToast] = useState<string | null>(null);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudAuthReady, setCloudAuthReady] = useState(false);
  const [showCloudModal, setShowCloudModal] = useState(false);
  const [cloudSyncMeta, setCloudSyncMeta] = useState(() => getLastCloudSyncMeta());
  const [pendingCloudRecovery, setPendingCloudRecovery] = useState<CloudUserAccountSummary | null>(null);
  const [joinedShop, setJoinedShop] = useState<SharedShopMeta | null>(() => getJoinedShopMeta());
  const [shopMembers, setShopMembers] = useState<ShopMemberRecord[]>([]);
  const [shopInvites, setShopInvites] = useState<ShopInviteRecord[]>([]);
  const [pendingShopInvites, setPendingShopInvites] = useState<ShopInviteRecord[]>([]);
  const [shopSyncBusy, setShopSyncBusy] = useState(false);
  const [staffInviteEmail, setStaffInviteEmail] = useState('');
  const [staffInviteRole, setStaffInviteRole] = useState<Exclude<ShopRole, 'Owner'>>('Cashier');
  const [joinShopIdInput, setJoinShopIdInput] = useState('');
  const [joinInviteIdInput, setJoinInviteIdInput] = useState('');
  const [copiedInviteId, setCopiedInviteId] = useState<string | null>(null);

  const showTimedSyncToast = (msg: string) => {
    setSyncErrorToast(null);
    setSyncToast(msg);
    setTimeout(() => setSyncToast(null), 5000);
  };

  const runCloudSync = async (targetUser: User | null, silent = false) => {
    if (!targetUser) {
      if (!silent) {
        setShowCloudModal(true);
      }
      return;
    }
    if (!navigator.onLine) {
      markPendingCloudSync();
      setCloudSyncMeta(getLastCloudSyncMeta());
      if (!silent) {
        setSyncErrorToast('Device is offline. Changes are safely saved locally and will auto-backup as soon as you reconnect.');
        setTimeout(() => setSyncErrorToast(null), 5000);
      }
      return;
    }
    setIsSyncing(true);
    try {
      const res = await syncWorkspaceToCloud(targetUser);
      if (joinedShop?.shopId) {
        await pushShopWorkspaceModules(targetUser, joinedShop.shopId);
      }
      setCloudSyncMeta(getLastCloudSyncMeta());
      if (!silent) {
        showTimedSyncToast(`Cloud backup synced to ${res.email} (${res.recordsCount} records backed up).`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud backup failed. Data remains safely stored offline.';
      if (!silent) {
        setSyncErrorToast(msg.startsWith('{') ? 'Cloud permission or connection error while syncing.' : msg);
        setTimeout(() => setSyncErrorToast(null), 6000);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  // Keep joinedShop synced with custom events from BackupHub
  useEffect(() => {
    const syncShopMeta = () => setJoinedShop(getJoinedShopMeta());
    window.addEventListener('shop-sync-meta', syncShopMeta);
    return () => window.removeEventListener('shop-sync-meta', syncShopMeta);
  }, []);

  // Subscribe to Firebase Auth & check for cross-device cloud recovery & staff shop invites upon email sign-in
  useEffect(() => {
    const unsub = subscribeToCloudAuth(async user => {
      setCloudUser(user);
      setCloudAuthReady(true);
      setCloudSyncMeta(getLastCloudSyncMeta());

      if (user && navigator.onLine) {
        try {
          if (!getJoinedShopMeta()) {
            const foundInvites = await findPendingInvitesForEmail(user);
            setPendingShopInvites(foundInvites);
            if (foundInvites.length > 0) {
              showTimedSyncToast(
                `Team invite available: Join "${foundInvites[0].shopName}" in Cloud Backup.`
              );
            }
          }

          const cloudSummary = await inspectCloudBackup(user);
          if (cloudSummary) {
            const alreadyRestoredThisDevice = getLastRestoredUid() === user.uid;
            if (!hasLocalWorkspaceData()) {
              // Brand-new or wiped device: recover automatically!
              setIsRestoringCloud(true);
              const restored = await restoreWorkspaceFromCloud(user);
              setIsRestoringCloud(false);
              setCloudSyncMeta(getLastCloudSyncMeta());
              if (restored.restored) {
                showTimedSyncToast(
                  `Recovered "${restored.shopName}" (${restored.counts.products} products, ${restored.counts.invoices} invoices) from ${user.email}.`
                );
              }
            } else if (!alreadyRestoredThisDevice) {
              // Existing local data + existing cloud backup on another device: let user choose cleanly
              setPendingCloudRecovery(cloudSummary);
              setShowCloudModal(true);
            } else if (hasPendingCloudSync()) {
              await runCloudSync(user, true);
            }
          } else {
            // First time this email connects: immediately create initial cloud backup
            await runCloudSync(user, true);
          }
        } catch {
          // Non-fatal offline or transient error; local storage stays intact
        }
      } else if (!user) {
        setPendingShopInvites([]);
        setShopMembers([]);
        setShopInvites([]);
      }
    });
    return () => unsub();
  }, []);

  // Real-time multi-device shop synchronization listener when connected to a shared shop
  useEffect(() => {
    if (!cloudUser || !joinedShop?.shopId || !isOnline) return;

    let cancelled = false;
    void fetchShopDirectory(joinedShop.shopId)
      .then(dir => {
        if (!cancelled) {
          setShopMembers(dir.members);
          setShopInvites(dir.invites.filter(inv => inv.active));
        }
      })
      .catch(() => {
        // ignore directory error
      });

    const unsub = subscribeToShopLiveSync(cloudUser, joinedShop.shopId, {
      onRemoteSyncApplied: (actorName, count) => {
        showTimedSyncToast(`Live shop sync: updated ${count} module(s) from ${actorName}.`);
      },
      onMembersChanged: members => {
        setShopMembers(members);
      },
      onAccessRevoked: () => {
        setJoinedShop(null);
        setShopMembers([]);
        setShopInvites([]);
        setSyncErrorToast('Access to the shared multi-device shop was removed by the shop owner.');
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [cloudUser, joinedShop?.shopId, isOnline]);

  // Network online/offline tracking + automatic cloud reconciliation on reconnect
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (cloudUser && (hasPendingCloudSync() || !getLastCloudSyncMeta().lastSyncedAt || joinedShop?.shopId)) {
        void runCloudSync(cloudUser, false);
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setCloudSyncMeta(getLastCloudSyncMeta());
    };
    const handleSyncMetaEvent = () => setCloudSyncMeta(getLastCloudSyncMeta());

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('cloud-sync-status', handleSyncMetaEvent);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('cloud-sync-status', handleSyncMetaEvent);
    };
  }, [cloudUser, joinedShop?.shopId]);

  // Debounced auto-backup & multi-device push whenever local data or license changes
  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleAutoBackup = () => {
      if (isCurrentlyApplyingRemoteShopSync()) {
        return;
      }
      markPendingCloudSync();
      setCloudSyncMeta(getLastCloudSyncMeta());
      if (debounceTimer) clearTimeout(debounceTimer);
      if (cloudUser && navigator.onLine) {
        debounceTimer = setTimeout(() => {
          void runCloudSync(cloudUser, true);
          if (joinedShop?.shopId) {
            void pushShopWorkspaceModules(cloudUser, joinedShop.shopId).catch(() => {
              // Offline-safe
            });
          }
        }, 2500);
      }
    };

    window.addEventListener('db-update', scheduleAutoBackup);
    window.addEventListener('license-updated', scheduleAutoBackup);
    return () => {
      window.removeEventListener('db-update', scheduleAutoBackup);
      window.removeEventListener('license-updated', scheduleAutoBackup);
      if (debounceTimer) clearTimeout(debounceTimer);
    };
  }, [cloudUser, joinedShop?.shopId]);

  const handleManualSync = async () => {
    if (!cloudUser) {
      setShowCloudModal(true);
      return;
    }
    await runCloudSync(cloudUser, false);
  };

  const handleCloudGoogleSignIn = async () => {
    setSyncErrorToast(null);
    try {
      const signedUser = await signInWithGoogleEmail();
      setCloudUser(signedUser);
      showTimedSyncToast(`Signed in with ${signedUser.email} for automatic cloud backup.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google email.';
      setSyncErrorToast(msg);
      setTimeout(() => setSyncErrorToast(null), 5000);
    }
  };

  const handleCloudRestoreNow = async () => {
    if (!cloudUser) return;
    setIsRestoringCloud(true);
    try {
      const res = await restoreWorkspaceFromCloud(cloudUser);
      setPendingCloudRecovery(null);
      setShowCloudModal(false);
      setCloudSyncMeta(getLastCloudSyncMeta());
      if (res.restored) {
        showTimedSyncToast(
          `Restored "${res.shopName}" (${res.counts.products} products, ${res.counts.invoices} invoices) from ${cloudUser.email}.`
        );
      } else {
        setSyncErrorToast('No prior cloud backup was found for this email yet. Click Backup Now to save current data.');
        setTimeout(() => setSyncErrorToast(null), 5000);
      }
    } catch (err) {
      setSyncErrorToast(err instanceof Error ? err.message : 'Failed to restore backup from cloud.');
      setTimeout(() => setSyncErrorToast(null), 5000);
    } finally {
      setIsRestoringCloud(false);
    }
  };

  // Subscription Package & License Key state
  const [activeLicense, setActiveLicense] = useState<LicenseInfo>(() => getActiveLicense());
  const [subscriptionModalOpen, setSubscriptionModalOpen] = useState(false);
  const [universalVerifierOpen, setUniversalVerifierOpen] = useState(false);
  const [expiryBannerDismissed, setExpiryBannerDismissed] = useState(false);
  const [lockedFeaturePrompt, setLockedFeaturePrompt] = useState<{
    name: string;
    tier: LicenseTier;
  } | null>(null);

  const handleSelectTab = (targetTab: string) => {
    if (!isTabAllowedForTier(targetTab, activeLicense.tier)) {
      const reqTier = getRequiredTierForTab(targetTab);
      const tabTitleMap: Record<string, string> = {
        invoices: 'Commercial Invoices & Billing',
        documents: 'Document Center (PDF / WhatsApp / Email)',
        crm: 'Customers & CRM',
        suppliers: 'Suppliers, Purchase Orders & Staff HR',
        accounting: 'Double-Entry Reports & Accounting',
        ecommerce: 'Online Storefront (B2B / B2C)',
        aiAssistant: 'Business Intelligence & Analytics'
      };
      setLockedFeaturePrompt({
        name: tabTitleMap[targetTab] || targetTab,
        tier: reqTier
      });
      setSubscriptionModalOpen(true);
      return;
    }
    setActiveTab(targetTab);
  };

  useEffect(() => {
    const syncLicense = () => {
      const latest = getActiveLicense();
      setActiveLicense(latest);
    };
    const handleOpenUpgrade = (ev: Event) => {
      const detail = (ev as CustomEvent<{ featureName: string; requiredTier: LicenseTier }>).detail;
      if (detail) {
        setLockedFeaturePrompt({ name: detail.featureName, tier: detail.requiredTier });
      } else {
        setLockedFeaturePrompt(null);
      }
      setSubscriptionModalOpen(true);
    };
    window.addEventListener('license-updated', syncLicense);
    window.addEventListener('open-subscription-upgrade', handleOpenUpgrade);
    return () => {
      window.removeEventListener('license-updated', syncLicense);
      window.removeEventListener('open-subscription-upgrade', handleOpenUpgrade);
    };
  }, []);

  // Live Cloud License Lock & real-time revocation enforcement when online
  useEffect(() => {
    if (!isOnline || !activeLicense?.key) return;
    let active = true;
    void verifyLicenseWithCloud(activeLicense.key)
      .then(res => {
        if (!active) return;
        if (res.changed || res.revoked) {
          setActiveLicense(getActiveLicense());
          if (res.revoked) {
            setSubscriptionModalOpen(true);
            setSyncErrorToast('Your terminal license key was revoked online. Please enter an active key.');
          }
        }
      })
      .catch(() => {
        // Offline-safe
      });

    const unsub = subscribeToLiveLicenseStatus(activeLicense.key, revoked => {
      if (!active) return;
      setActiveLicense(getActiveLicense());
      if (revoked) {
        setSubscriptionModalOpen(true);
        setSyncErrorToast('Administrator revoked this subscription license online.');
      } else {
        showTimedSyncToast('Your subscription license status was updated from the cloud.');
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [activeLicense.key, isOnline]);

  // Automatically fallback to dashboard if current activeTab is not allowed on newly switched package tier
  useEffect(() => {
    if (!isTabAllowedForTier(activeTab, activeLicense.tier)) {
      setActiveTab('dashboard');
    }
    if (activeLicense.maxBranches === 1 && currentBranch !== 'branch-main') {
      db.setCurrentBranch('branch-main');
      setCurrentBranch('branch-main');
    }
  }, [activeLicense, activeTab, currentBranch]);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [isDataLoading, setIsDataLoading] = useState<boolean>(true);
  const [showTour, setShowTour] = useState(false);
  const [showReorderToast, setShowReorderToast] = useState(false);
  const [hasDismissedReorder, setHasDismissedReorder] = useState(() => {
    return typeof window !== 'undefined' && sessionStorage.getItem('SmartERP_DismissedReorder') === 'true';
  });

  // Custom KPI Widgets list ordering state
  const [kpiOrder, setKpiOrder] = useState<string[]>(() => {
    const saved = localStorage.getItem('SmartERP_KPI_Order');
    return saved ? JSON.parse(saved) : ['grossIncome', 'registeredCustomers', 'pendingBills', 'stockAlerts'];
  });

  // KPI individual card visibility toggles
  const [kpiVisibility, setKpiVisibility] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem('SmartERP_KPI_Visibility');
    return saved
      ? JSON.parse(saved)
      : {
          grossIncome: true,
          registeredCustomers: true,
          pendingBills: true,
          stockAlerts: true
        };
  });

  const [showUserSettingsMenu, setShowUserSettingsMenu] = useState(false);
  const [draggedKpiId, setDraggedKpiId] = useState<string | null>(null);
  const [dragOverKpiId, setDragOverKpiId] = useState<string | null>(null);

  const getKpiTitle = (id: string) => {
    switch (id) {
      case 'grossIncome':
        return 'Total Revenue';
      case 'registeredCustomers':
        return 'Registered Customers';
      case 'pendingBills':
        return 'Pending Invoices';
      case 'stockAlerts':
        return 'Inventory Alerts';
      default:
        return id;
    }
  };

  const reorderKpiCards = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const sourceIndex = kpiOrder.indexOf(sourceId);
    const targetIndex = kpiOrder.indexOf(targetId);

    if (sourceIndex !== -1 && targetIndex !== -1) {
      const newOrder = [...kpiOrder];
      newOrder.splice(sourceIndex, 1);
      newOrder.splice(targetIndex, 0, sourceId);
      setKpiOrder(newOrder);
      localStorage.setItem('SmartERP_KPI_Order', JSON.stringify(newOrder));
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(35);
        } catch {
          /* ignore */
        }
      }
    }
  };

  const moveKpiCard = (cardId: string, direction: 'left' | 'right') => {
    const visibleCards = kpiOrder.filter(id => kpiVisibility[id] !== false);
    const currIdx = visibleCards.indexOf(cardId);
    if (currIdx === -1) return;
    const targetIdx = direction === 'left' ? currIdx - 1 : currIdx + 1;
    if (targetIdx < 0 || targetIdx >= visibleCards.length) return;
    const targetId = visibleCards[targetIdx];
    reorderKpiCards(cardId, targetId);
  };

  // Desktop Drag & Drop Handlers
  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedKpiId(id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    if (draggedKpiId && draggedKpiId !== id) {
      setDragOverKpiId(id);
    }
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (draggedKpiId && draggedKpiId !== targetId) {
      reorderKpiCards(draggedKpiId, targetId);
    }
    setDraggedKpiId(null);
    setDragOverKpiId(null);
  };

  const handleDragEnd = () => {
    setDraggedKpiId(null);
    setDragOverKpiId(null);
  };

  // Mobile Touch Drag & Drop Handlers (via grip handle)
  const handleTouchStartGrip = (_e: React.TouchEvent, id: string) => {
    setDraggedKpiId(id);
    setDragOverKpiId(null);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(30);
      } catch {
        /* ignore */
      }
    }
  };

  const handleTouchMoveGrip = (e: React.TouchEvent) => {
    if (!draggedKpiId) return;
    if (e.cancelable) {
      e.preventDefault();
    }
    const touch = e.touches[0];
    if (!touch) return;
    const element = document.elementFromPoint(touch.clientX, touch.clientY);
    const cardElement = element?.closest('[data-kpi-card-id]') as HTMLElement | null;
    const hoveredId = cardElement?.getAttribute('data-kpi-card-id');
    if (hoveredId && hoveredId !== draggedKpiId) {
      setDragOverKpiId(hoveredId);
    } else {
      setDragOverKpiId(null);
    }
  };

  const handleTouchEndGrip = () => {
    if (draggedKpiId && dragOverKpiId && draggedKpiId !== dragOverKpiId) {
      reorderKpiCards(draggedKpiId, dragOverKpiId);
    }
    setDraggedKpiId(null);
    setDragOverKpiId(null);
  };

  // Verification QR data states
  const [verifyType, setVerifyType] = useState<string | null>(null);
  const [verifyId, setVerifyId] = useState<string>('');
  const [verifyRef, setVerifyRef] = useState<string>('');
  const [verifyAmount, setVerifyAmount] = useState<string>('');
  const [verifyDate, setVerifyDate] = useState<string>('');
  const [verifyClient, setVerifyClient] = useState<string>('');
  const [verifySales, setVerifySales] = useState<string>('');
  const [verifyItems, setVerifyItems] = useState<string>('');
  const [verifyExtra, setVerifyExtra] = useState<{
    company?: string;
    tin?: string;
    invoice?: string;
    barcode?: string;
    phone?: string;
    paid?: string;
    balance?: string;
    wholesale?: string;
    status?: string;
    method?: string;
    tier?: string;
    dueDate?: string;
    cashier?: string;
    itemsList?: string;
    stock?: string;
    brand?: string;
  }>({});
  const [verifyPlainTextMode, setVerifyPlainTextMode] = useState<boolean>(false);

  const loadData = () => {
    setBranches(db.getBranches());
    setProducts(db.getProducts());
    setInvoices(db.getInvoices());
    setTransactions(db.getTransactions());

    setLanguage('EN');
    setTheme(db.getThemeMode());
    setCurrentBranch(db.getCurrentBranch());

    const u = db.getCurrentUser();
    if (u) {
      setCurrentUser(u);
    }
  };

  useEffect(() => {
    loadData();
    const timer = setTimeout(() => {
      setIsDataLoading(false);
    }, 300);

    const params = new URLSearchParams(window.location.search);
    const type = params.get('type') || (params.get('product') ? 'product' : params.get('verify') ? 'invoice' : null);
    if (type) {
      setVerifyType(type);
      setVerifyId(params.get('id') || '');
      setVerifyRef(params.get('ref') || params.get('invoice') || params.get('product') || params.get('verify') || '');
      setVerifyAmount(params.get('amount') || params.get('total') || '');
      setVerifyDate(params.get('date') || '');
      setVerifyClient(params.get('client') || params.get('customer') || '');
      setVerifySales(params.get('sales') || '');
      setVerifyItems(params.get('items') || '');
      setVerifyExtra({
        company: params.get('company') || undefined,
        tin: params.get('tin') || undefined,
        invoice: params.get('invoice') || undefined,
        barcode: params.get('barcode') || undefined,
        phone: params.get('phone') || undefined,
        paid: params.get('paid') || undefined,
        balance: params.get('balance') || undefined,
        wholesale: params.get('wholesale') || undefined,
        status: params.get('status') || undefined,
        method: params.get('method') || undefined,
        tier: params.get('tier') || undefined,
        dueDate: params.get('dueDate') || undefined,
        cashier: params.get('cashier') || undefined,
        itemsList: params.get('itemsList') || undefined,
        stock: params.get('stock') || undefined,
        brand: params.get('brand') || undefined
      });
    }

    const handleDbUpdate = () => {
      setProducts(db.getProducts());
      setInvoices(db.getInvoices());
      setTransactions(db.getTransactions());
      setBranches(db.getBranches());
    };
    window.addEventListener('db-update', handleDbUpdate);

    const interval = setInterval(() => {
      setProducts(db.getProducts());
      setInvoices(db.getInvoices());
      setTransactions(db.getTransactions());
    }, 15000);

    return () => {
      window.removeEventListener('db-update', handleDbUpdate);
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'luxury-gold', 'neon-cyan', 'high-density', 'glass-future', 'emerald-eco', 'sunset-rose');
  }, [theme]);

  // Listen for user-triggered Guided Tour (no automatic arrival popup on first load)
  useEffect(() => {
    const handleStartTour = () => {
      setShowTour(true);
    };

    window.addEventListener('start-guided-tour', handleStartTour);
    return () => {
      window.removeEventListener('start-guided-tour', handleStartTour);
    };
  }, []);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleGlobalKeys = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(open => !open);
        return;
      }

      const target = e.target as HTMLElement;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable) {
        return;
      }

      if (e.altKey) {
        let handled = true;
        switch (e.key) {
          case '1':
            handleSelectTab('dashboard');
            break;
          case '2':
            handleSelectTab('pos');
            break;
          case '3':
            handleSelectTab('invoices');
            break;
          case '4':
            handleSelectTab('inventory');
            break;
          case '5':
            handleSelectTab('crm');
            break;
          case '6':
            handleSelectTab('suppliers');
            break;
          case '7':
            handleSelectTab('accounting');
            break;
          case '8':
            handleSelectTab('aiAssistant');
            break;
          case '9':
            handleSelectTab('settings');
            break;
          case '0':
            handleSelectTab('backup');
            break;
          case 's':
          case 'S':
            setSidebarCollapsed(collapsed => !collapsed);
            break;
          default:
            handled = false;
        }
        if (handled) {
          e.preventDefault();
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeys);
    return () => window.removeEventListener('keydown', handleGlobalKeys);
  }, [activeLicense]);

  // Low stock toast notification when viewing dashboard with existing low-stock products
  useEffect(() => {
    if (hasDismissedReorder) {
      setShowReorderToast(false);
      return;
    }
    if (activeTab === 'dashboard') {
      const depletedItems = products.filter(p => {
        const bQty = p.branchStock[currentBranch] ?? 0;
        return bQty <= p.reorderLevel;
      });
      if (depletedItems.length > 0) {
        const timer = setTimeout(() => {
          setShowReorderToast(true);
        }, 400);
        return () => clearTimeout(timer);
      } else {
        setShowReorderToast(false);
      }
    } else {
      setShowReorderToast(false);
    }
  }, [activeTab, products, currentBranch, hasDismissedReorder]);

  // Summary metrics calculations
  const paidInvoices = invoices.filter(i => i.status === 'Paid');
  const salesTxList = transactions.filter(t => t.type === 'Sale');
  const ledgerSalesTotal = salesTxList.reduce((sum, t) => sum + t.amount, 0);
  const totalRevenueSum = Math.max(
    paidInvoices.reduce((sum, i) => sum + i.grandTotal, 0),
    ledgerSalesTotal
  );

  const lowStockProducts = products.filter(p => {
    const bQty = p.branchStock[currentBranch] ?? p.quantity ?? 0;
    return bQty <= p.reorderLevel;
  });
  const lowStockCount = lowStockProducts.length;

  const totalRegisteredClients = db.getCustomers().length;
  const pendingInvoicesList = invoices.filter(
    i => i.status === 'Pending' || i.status === 'Draft' || i.status === 'Sent' || i.status === 'Partially Paid' || i.status === 'Overdue'
  );
  const totalPendingBills = pendingInvoicesList.length;
  const pendingInvoicesTotal = pendingInvoicesList.reduce(
    (sum, inv) => sum + Math.max(0, (inv.grandTotal || 0) - (inv.amountPaid || 0)),
    0
  );

  const getLastFiveDaysMetrics = () => {
    const days = [];
    const today = new Date();
    for (let i = 4; i >= 0; i--) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];

      const dayTxns = transactions.filter(tx => tx.date === dateStr);
      const sales = dayTxns.filter(tx => tx.type === 'Sale').reduce((sum, tx) => sum + tx.amount, 0);
      const expenses = dayTxns.filter(tx => tx.type === 'Expense').reduce((sum, tx) => sum + tx.amount, 0);

      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      days.push({ label, sales, expenses });
    }
    return days;
  };

  const activeBranchObj = branches.find(b => b.id === currentBranch);
  const activeBranchName =
    currentBranch === 'branch-main' ? 'HQ / Main Branch' : activeBranchObj?.name || currentBranch;
  const profile = db.getProfile();

  const renderTabContent = () => {
    switch (activeTab) {
      case 'pos':
        return <POS language="EN" currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'prices':
        return <PriceCatalog language="EN" currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'inventory':
        return <Inventory language="EN" currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'invoices':
        return <Invoicing language="EN" currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'documents':
        return <DocumentCenter language="EN" currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'crm':
        return <CRM language="EN" currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'suppliers':
        return <SupplierStaff language="EN" currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'accounting':
        return <Accounting language="EN" currentBranch={currentBranch} />;
      case 'ecommerce':
        return <EcommerceStore language="EN" currentBranch={currentBranch} />;
      case 'aiAssistant':
        return <AIAssistant language="EN" />;
      case 'settings':
        return <SettingsAudit language="EN" userEmail={currentUser.email} />;
      case 'backup':
        return <BackupHub language="EN" userEmail={currentUser.email} />;
      default:
        return (
          <div className="space-y-6 animate-fade-in text-xs">
            {/* Workspace Page Title & Quick Actions Bar */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white border border-slate-200 p-5 rounded-xl gap-4">
              <div>
                <h1 className="text-lg font-bold text-slate-900 tracking-tight">Business Overview</h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real-time summary of sales revenue, customer accounts, pending invoices, and inventory levels for{' '}
                  <span className="font-semibold text-slate-700">{activeBranchName}</span>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('pos')}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  Open Point of Sale
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const totalSalesCount = salesTxList.length;
                    const avgTicketValue = totalSalesCount > 0 ? Math.round(totalRevenueSum / totalSalesCount) : 0;
                    const activeCustomersCount = new Set(salesTxList.map(t => t.description || 'General')).size;
                    const avgRevenuePerCustomer =
                      totalRegisteredClients > 0 ? Math.round(totalRevenueSum / totalRegisteredClients) : 0;
                    const zeroStockCount = products.filter(
                      p => (p.branchStock[currentBranch] ?? p.quantity ?? 0) <= 0
                    ).length;

                    exportKpiSummaryToPDF(
                      {
                        branchName: activeBranchName,
                        userEmail: currentUser.email,
                        totalRevenueSum,
                        totalSalesCount,
                        avgTicketValue,
                        totalInvoicesCount: invoices.length,
                        totalRegisteredClients,
                        activeCustomersCount,
                        avgRevenuePerCustomer,
                        totalPendingBills,
                        pendingInvoicesTotal,
                        lowStockCount,
                        zeroStockCount,
                        totalCatalogProducts: products.length,
                        fiveDayTrend: getLastFiveDaysMetrics()
                      },
                      profile
                    );
                    db.logAudit(
                      'UPDATE',
                      'DatabaseExport',
                      `Exported Dashboard KPI Summary Report PDF for branch ${activeBranchName}`,
                      currentUser.email
                    );
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  title="Download current KPI Summary metrics as a PDF report"
                >
                  <Download className="h-3.5 w-3.5 text-blue-600" />
                  <span>Export</span>
                </button>
                {(() => {
                  const todayStr = new Date().toISOString().split('T')[0];
                  const todaySalesTx = transactions.filter((tx) => tx.type === 'Sale' && tx.date === todayStr);
                  const todaySalesTotal = todaySalesTx.reduce((sum, tx) => sum + tx.amount, 0);
                  const todayExpensesTotal = transactions
                    .filter((tx) => tx.type === 'Expense' && tx.date === todayStr)
                    .reduce((sum, tx) => sum + tx.amount, 0);
                  const netToday = todaySalesTotal - todayExpensesTotal;
                  const dailyText = [
                    `*${profile?.name || 'Duka OS'} - DAILY BUSINESS REPORT*`,
                    `Branch: ${activeBranchName}`,
                    `Date: ${todayStr}`,
                    '',
                    `• Today Sales (${todaySalesTx.length} receipts): TZS ${todaySalesTotal.toLocaleString()}`,
                    `• Today Expenses: TZS ${todayExpensesTotal.toLocaleString()}`,
                    `• Net Daily Cashflow: TZS ${netToday.toLocaleString()}`,
                    `• Pending Invoices (${totalPendingBills}): TZS ${pendingInvoicesTotal.toLocaleString()}`,
                    `• Low-Stock SKUs: ${lowStockCount} / ${products.length}`,
                  ].join('\n');

                  const rawPhone = (profile?.whatsapp || profile?.phone || '').replace(/\D/g, '');
                  const cleanPhone = rawPhone.startsWith('0') && rawPhone.length >= 9 ? `255${rawPhone.slice(1)}` : rawPhone;
                  const phoneParam = cleanPhone ? `phone=${cleanPhone}&` : '';
                  const dailyWhatsAppUrl = `https://api.whatsapp.com/send?${phoneParam}text=${encodeURIComponent(dailyText)}`;

                  return (
                    <a
                      href={dailyWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                      title="Share today's revenue, expenses, receivables, and stock summary on WhatsApp"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Daily WhatsApp</span>
                    </a>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => setShowUserSettingsMenu(!showUserSettingsMenu)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    showUserSettingsMenu
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>Customize Cards</span>
                </button>
              </div>
            </div>

            {/* Collapsible Card Visibility & Layout Panel */}
            {showUserSettingsMenu && (
              <div className="bg-white p-4 border border-slate-200 rounded-xl animate-fade-in space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Summary Card Visibility & Order</span>
                    <span className="text-[11px] text-slate-500">
                      Drag cards to reorder them, or toggle checkboxes below to show or hide metrics.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const defaultOrder = ['grossIncome', 'registeredCustomers', 'pendingBills', 'stockAlerts'];
                      setKpiOrder(defaultOrder);
                      localStorage.setItem('SmartERP_KPI_Order', JSON.stringify(defaultOrder));

                      const defaultVisibility = {
                        grossIncome: true,
                        registeredCustomers: true,
                        pendingBills: true,
                        stockAlerts: true
                      };
                      setKpiVisibility(defaultVisibility);
                      localStorage.setItem('SmartERP_KPI_Visibility', JSON.stringify(defaultVisibility));
                    }}
                    className="text-blue-600 hover:text-blue-700 font-semibold text-xs hover:underline cursor-pointer self-start sm:self-auto"
                  >
                    Reset Default Layout
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="flex items-center justify-between bg-slate-50 p-3 border border-slate-200 rounded-lg cursor-pointer hover:border-slate-300 transition-colors select-none">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 bg-emerald-50 text-emerald-700 rounded-md border border-emerald-200/60">
                        <TrendingUp className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-slate-800 block leading-tight">Total Revenue</span>
                        <span className="text-[10px] text-slate-500">Paid sales & invoices</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={kpiVisibility.grossIncome}
                      onChange={e => {
                        const updated = { ...kpiVisibility, grossIncome: e.target.checked };
                        setKpiVisibility(updated);
                        localStorage.setItem('SmartERP_KPI_Visibility', JSON.stringify(updated));
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between bg-slate-50 p-3 border border-slate-200 rounded-lg cursor-pointer hover:border-slate-300 transition-colors select-none">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 bg-blue-50 text-blue-700 rounded-md border border-blue-200/60">
                        <Users className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-slate-800 block leading-tight">
                          Registered Customers
                        </span>
                        <span className="text-[10px] text-slate-500">Active CRM accounts</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={kpiVisibility.registeredCustomers}
                      onChange={e => {
                        const updated = { ...kpiVisibility, registeredCustomers: e.target.checked };
                        setKpiVisibility(updated);
                        localStorage.setItem('SmartERP_KPI_Visibility', JSON.stringify(updated));
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between bg-slate-50 p-3 border border-slate-200 rounded-lg cursor-pointer hover:border-slate-300 transition-colors select-none">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 bg-amber-50 text-amber-700 rounded-md border border-amber-200/60">
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-slate-800 block leading-tight">
                          Pending Invoices
                        </span>
                        <span className="text-[10px] text-slate-500">Awaiting settlement</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={kpiVisibility.pendingBills}
                      onChange={e => {
                        const updated = { ...kpiVisibility, pendingBills: e.target.checked };
                        setKpiVisibility(updated);
                        localStorage.setItem('SmartERP_KPI_Visibility', JSON.stringify(updated));
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between bg-slate-50 p-3 border border-slate-200 rounded-lg cursor-pointer hover:border-slate-300 transition-colors select-none">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 bg-rose-50 text-rose-700 rounded-md border border-rose-200/60">
                        <AlertTriangle className="h-3.5 w-3.5" />
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-slate-800 block leading-tight">
                          Inventory Alerts
                        </span>
                        <span className="text-[10px] text-slate-500">Items at or below reorder limit</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={kpiVisibility.stockAlerts}
                      onChange={e => {
                        const updated = { ...kpiVisibility, stockAlerts: e.target.checked };
                        setKpiVisibility(updated);
                        localStorage.setItem('SmartERP_KPI_Visibility', JSON.stringify(updated));
                      }}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-4 w-4 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* KPI Summary Cards Grid */}
            {(() => {
              const totalSalesCount = salesTxList.length;
              const avgTicketValue = totalSalesCount > 0 ? Math.round(totalRevenueSum / totalSalesCount) : 0;

              const activeCustomersCount = new Set(salesTxList.map(t => t.description || 'General')).size;
              const avgRevenuePerCustomer =
                totalRegisteredClients > 0 ? Math.round(totalRevenueSum / totalRegisteredClients) : 0;

              const zeroStockCount = products.filter(p => (p.branchStock[currentBranch] ?? p.quantity ?? 0) <= 0).length;
              const visibleKpiIds = kpiOrder.filter(cardId => kpiVisibility[cardId] !== false);

              const renderActiveFeedback = (isDragging: boolean, isOver: boolean) => (
                <>
                  {isDragging && (
                    <div className="absolute -top-3 left-4 px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold uppercase tracking-wider shadow-sm flex items-center gap-1.5 z-30 pointer-events-none">
                      <Move className="h-3 w-3" />
                      <span>Moving...</span>
                    </div>
                  )}
                  {isOver && (
                    <div className="absolute -top-3 left-4 px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold uppercase tracking-wider shadow-md flex items-center gap-1.5 z-40 pointer-events-none">
                      <ArrowDownUp className="h-3 w-3" />
                      <span>Drop Here to Swap</span>
                    </div>
                  )}
                </>
              );

              const renderCardGrip = (cardId: string, isDragging: boolean) => (
                <div className="flex items-center gap-1">
                  <div className="flex items-center gap-0.5 bg-slate-100 rounded-md p-0.5 opacity-60 hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        moveKpiCard(cardId, 'left');
                      }}
                      disabled={visibleKpiIds.indexOf(cardId) === 0}
                      className="p-1 text-slate-500 hover:text-blue-600 disabled:opacity-25 disabled:hover:text-slate-500 transition-colors cursor-pointer disabled:cursor-not-allowed"
                      title="Move card left"
                      aria-label="Move KPI card left"
                    >
                      <ChevronLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        moveKpiCard(cardId, 'right');
                      }}
                      disabled={visibleKpiIds.indexOf(cardId) === visibleKpiIds.length - 1}
                      className="p-1 text-slate-500 hover:text-blue-600 disabled:opacity-25 disabled:hover:text-slate-500 transition-colors cursor-pointer disabled:cursor-not-allowed"
                      title="Move card right"
                      aria-label="Move KPI card right"
                    >
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>

                  <div
                    role="button"
                    tabIndex={0}
                    className={`kpi-grip-handle p-1.5 rounded-lg border transition-all cursor-grab active:cursor-grabbing ${
                      isDragging
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 hover:bg-blue-50 text-slate-400 hover:text-blue-600 border-slate-200/80'
                    }`}
                    title="Drag or tap to reorder on desktop or mobile"
                    aria-label="Reorder KPI handle"
                    onClick={e => {
                      e.stopPropagation();
                      if (draggedKpiId === cardId) {
                        setDraggedKpiId(null);
                        setDragOverKpiId(null);
                      } else {
                        setDraggedKpiId(cardId);
                      }
                    }}
                    onTouchStart={e => handleTouchStartGrip(e, cardId)}
                    onTouchMove={handleTouchMoveGrip}
                    onTouchEnd={handleTouchEndGrip}
                    onTouchCancel={() => {
                      setDraggedKpiId(null);
                      setDragOverKpiId(null);
                    }}
                  >
                    <GripVertical className="h-3.5 w-3.5" />
                  </div>
                </div>
              );

              const handleExportKpiReport = () => {
                exportKpiSummaryToPDF(
                  {
                    branchName: activeBranchName,
                    userEmail: currentUser.email,
                    totalRevenueSum,
                    totalSalesCount,
                    avgTicketValue,
                    totalInvoicesCount: invoices.length,
                    totalRegisteredClients,
                    activeCustomersCount,
                    avgRevenuePerCustomer,
                    totalPendingBills,
                    pendingInvoicesTotal,
                    lowStockCount,
                    zeroStockCount,
                    totalCatalogProducts: products.length,
                    fiveDayTrend: getLastFiveDaysMetrics()
                  },
                  profile
                );
                db.logAudit(
                  'UPDATE',
                  'DatabaseExport',
                  `Exported Dashboard KPI Summary Report PDF for branch ${activeBranchName}`,
                  currentUser.email
                );
              };

              return (
                <div className="space-y-3">
                  {/* KPI Summary Cards Area Header & Export Action */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Key Performance Indicators
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
                        • Drag cards to reorder or hover for detailed breakdowns
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportKpiReport}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 shadow-2xs text-xs font-semibold transition-colors cursor-pointer"
                      title="Download current KPI Summary metrics as a PDF report"
                    >
                      <Download className="h-3.5 w-3.5 text-blue-600" />
                      <span>Export</span>
                    </button>
                  </div>

                  {draggedKpiId && (
                    <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-blue-900 animate-fade-in">
                      <div className="flex items-center gap-2.5">
                        <span className="h-2 w-2 rounded-full bg-blue-600" />
                        <span className="font-semibold">
                          Reordering: Drag over or tap another card to swap positions with &ldquo;
                          {getKpiTitle(draggedKpiId)}&rdquo;
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDraggedKpiId(null);
                          setDragOverKpiId(null);
                        }}
                        className="px-2.5 py-1 rounded-md bg-white border border-blue-200 text-blue-700 font-semibold hover:bg-blue-100 text-xs cursor-pointer shrink-0 transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 select-none">
                    {isDataLoading
                      ? Array.from({ length: 4 }).map((_, i) => (
                          <div
                            key={i}
                            className="relative bg-white p-5 border border-slate-200 rounded-xl flex items-center justify-between animate-pulse"
                          >
                            <div className="space-y-3 w-full pr-3">
                              <div className="h-3 w-24 bg-slate-200 rounded-md" />
                              <div className="h-7 w-32 bg-slate-200 rounded-lg" />
                              <div className="h-4 w-24 bg-slate-100 rounded-md" />
                            </div>
                            <div className="flex flex-col items-end justify-between h-full gap-4 shrink-0">
                              <div className="h-4 w-4 bg-slate-100 rounded" />
                              <div className="h-10 w-10 bg-slate-100 rounded-xl" />
                            </div>
                          </div>
                        ))
                      : visibleKpiIds.map(cardId => {
                          const isDragging = draggedKpiId === cardId;
                          const isOver = dragOverKpiId === cardId;

                          const dragProps = {
                            draggable: true,
                            onDragStart: (e: React.DragEvent) => handleDragStart(e, cardId),
                            onDragOver: (e: React.DragEvent) => handleDragOver(e, cardId),
                            onDrop: (e: React.DragEvent) => handleDrop(e, cardId),
                            onDragEnd: handleDragEnd
                          };

                          const cardStyle = `kpi-card p-5 flex items-start justify-between cursor-grab active:cursor-grabbing select-none relative group ${
                            isDragging ? 'kpi-dragging' : ''
                          } ${isOver ? 'kpi-drag-over' : ''}`;

                          const cardProps = {
                            ...dragProps,
                            'data-kpi-card-id': cardId,
                            className: cardStyle,
                            onClick: () => {
                              if (draggedKpiId && draggedKpiId !== cardId) {
                                reorderKpiCards(draggedKpiId, cardId);
                                setDraggedKpiId(null);
                                setDragOverKpiId(null);
                              }
                            }
                          };

                          switch (cardId) {
                            case 'grossIncome':
                              return (
                                <div key="grossIncome" {...cardProps}>
                                  {renderActiveFeedback(isDragging, isOver)}

                                  {/* Hover Breakdown Tooltip */}
                                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-3.5 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-30 pointer-events-none">
                                    <div className="flex items-center justify-between border-b border-slate-700 pb-1.5 mb-2">
                                      <span className="font-bold text-slate-100 flex items-center gap-1.5">
                                        <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                                        Revenue Breakdown
                                      </span>
                                      <span className="text-[10px] text-emerald-400 font-mono font-semibold">
                                        All-Time
                                      </span>
                                    </div>
                                    <div className="space-y-1 text-[11px]">
                                      <div className="flex justify-between text-slate-300">
                                        <span>Completed Sales:</span>
                                        <strong className="font-mono text-white">{totalSalesCount} transactions</strong>
                                      </div>
                                      <div className="flex justify-between text-slate-300">
                                        <span>Average Sale:</span>
                                        <strong className="font-mono text-emerald-300">
                                          TZS {avgTicketValue.toLocaleString()}
                                        </strong>
                                      </div>
                                      <div className="flex justify-between text-slate-300">
                                        <span>Total Invoices:</span>
                                        <strong className="font-mono text-white">{invoices.length} records</strong>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="space-y-2">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-xs text-slate-500 block">Total Revenue</span>
                                      <Info className="h-3.5 w-3.5 text-slate-400 opacity-60 group-hover:opacity-100 transition-opacity" />
                                    </div>
                                    <strong className="metric-number text-xl sm:text-2xl block">
                                      TZS {totalRevenueSum.toLocaleString()}
                                    </strong>
                                    <div className="flex items-center gap-2 pt-0.5">
                                      <span className="text-[11px] font-medium text-emerald-700">
                                        {totalSalesCount} recorded sales
                                      </span>
                                      <span className="text-slate-300">•</span>
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          setActiveTab('accounting');
                                        }}
                                        className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <span>Ledger</span>
                                        <ArrowUpRight className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                  <div className="flex flex-col items-end justify-between h-full gap-4 shrink-0">
                                    {renderCardGrip(cardId, isDragging)}
                                    <div className="h-10 w-10 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center border border-emerald-200/70">
                                      <TrendingUp className="h-5 w-5" />
                                    </div>
                                  </div>
                                </div>
                              );
                            case 'registeredCustomers':
                              return (
                                <div key="registeredCustomers" {...cardProps}>
                                  {renderActiveFeedback(isDragging, isOver)}

                                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-3.5 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-30 pointer-events-none">
                                    <div className="flex items-center justify-between border-b border-slate-700 pb-1.5 mb-2">
                                      <span className="font-bold text-slate-100 flex items-center gap-1.5">
                                        <Users className="h-3.5 w-3.5 text-blue-400" />
                                        Customer Summary
                                      </span>
                                      <span className="text-[10px] text-blue-300 font-mono font-semibold">CRM</span>
                                    </div>
                                    <div className="space-y-1 text-[11px]">
                                      <div className="flex justify-between text-slate-300">
                                        <span>Total Registered:</span>
                                        <strong className="font-mono text-white">
                                          {totalRegisteredClients} accounts
                                        </strong>
                                      </div>
                                      <div className="flex justify-between text-slate-300">
                                        <span>Active Buyers:</span>
                                        <strong className="font-mono text-blue-300">
                                          {activeCustomersCount} customers
                                        </strong>
                                      </div>
                                      <div className="flex justify-between text-slate-300">
                                        <span>Avg Revenue / Client:</span>
                                        <strong className="font-mono text-white">
                                          TZS {avgRevenuePerCustomer.toLocaleString()}
                                        </strong>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="space-y-2">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-xs text-slate-500 block">
                                        Registered Customers
                                      </span>
                                      <Info className="h-3.5 w-3.5 text-slate-400 opacity-60 group-hover:opacity-100 transition-opacity" />
                                    </div>
                                    <strong className="metric-number text-xl sm:text-2xl block">
                                      {totalRegisteredClients.toLocaleString()}
                                    </strong>
                                    <div className="flex items-center gap-2 pt-0.5">
                                      <span className="text-[11px] font-medium text-slate-500">Customer accounts</span>
                                      <span className="text-slate-300">•</span>
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          setActiveTab('crm');
                                        }}
                                        className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <span>View CRM</span>
                                        <ArrowUpRight className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                  <div className="flex flex-col items-end justify-between h-full gap-4 shrink-0">
                                    {renderCardGrip(cardId, isDragging)}
                                    <div className="h-10 w-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center border border-blue-200/70">
                                      <Users className="h-5 w-5" />
                                    </div>
                                  </div>
                                </div>
                              );
                            case 'pendingBills':
                              return (
                                <div key="pendingBills" {...cardProps}>
                                  {renderActiveFeedback(isDragging, isOver)}

                                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-3.5 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-30 pointer-events-none">
                                    <div className="flex items-center justify-between border-b border-slate-700 pb-1.5 mb-2">
                                      <span className="font-bold text-slate-100 flex items-center gap-1.5">
                                        <FileSpreadsheet className="h-3.5 w-3.5 text-amber-400" />
                                        Accounts Receivable
                                      </span>
                                      <span className="text-[10px] text-amber-300 font-mono font-semibold">Open</span>
                                    </div>
                                    <div className="space-y-1 text-[11px]">
                                      <div className="flex justify-between text-slate-300">
                                        <span>Open Invoices:</span>
                                        <strong className="font-mono text-amber-300">{totalPendingBills} bills</strong>
                                      </div>
                                      <div className="flex justify-between text-slate-300">
                                        <span>Balance Due:</span>
                                        <strong className="font-mono text-white">
                                          TZS {pendingInvoicesTotal.toLocaleString()}
                                        </strong>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="space-y-2">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-xs text-slate-500 block">
                                        Pending Invoices
                                      </span>
                                      <Info className="h-3.5 w-3.5 text-slate-400 opacity-60 group-hover:opacity-100 transition-opacity" />
                                    </div>
                                    <strong className="metric-number text-xl sm:text-2xl block">
                                      {totalPendingBills} {totalPendingBills === 1 ? 'Invoice' : 'Invoices'}
                                    </strong>
                                    <div className="flex items-center gap-2 pt-0.5">
                                      <span className="text-[11px] font-medium text-amber-700 font-mono">
                                        TZS {pendingInvoicesTotal.toLocaleString()} due
                                      </span>
                                      <span className="text-slate-300">•</span>
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          setActiveTab('invoices');
                                        }}
                                        className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <span>Invoices</span>
                                        <ArrowUpRight className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                  <div className="flex flex-col items-end justify-between h-full gap-4 shrink-0">
                                    {renderCardGrip(cardId, isDragging)}
                                    <div className="h-10 w-10 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center border border-amber-200/70">
                                      <FileSpreadsheet className="h-5 w-5" />
                                    </div>
                                  </div>
                                </div>
                              );
                            case 'stockAlerts':
                              return (
                                <div key="stockAlerts" {...cardProps}>
                                  {renderActiveFeedback(isDragging, isOver)}

                                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-3.5 bg-slate-900 text-white rounded-xl shadow-xl border border-slate-700 text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-30 pointer-events-none">
                                    <div className="flex items-center justify-between border-b border-slate-700 pb-1.5 mb-2">
                                      <span className="font-bold text-slate-100 flex items-center gap-1.5">
                                        <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                                        Inventory Health
                                      </span>
                                      <span
                                        className={`text-[10px] font-mono font-semibold ${
                                          lowStockCount > 0 ? 'text-rose-400' : 'text-emerald-400'
                                        }`}
                                      >
                                        {lowStockCount > 0 ? 'Action Needed' : 'Healthy'}
                                      </span>
                                    </div>
                                    <div className="space-y-1 text-[11px]">
                                      <div className="flex justify-between text-slate-300">
                                        <span>At / Below Reorder Limit:</span>
                                        <strong className="font-mono text-rose-400">{lowStockCount} SKUs</strong>
                                      </div>
                                      <div className="flex justify-between text-slate-300">
                                        <span>Out of Stock (0 units):</span>
                                        <strong className="font-mono text-rose-300">{zeroStockCount} items</strong>
                                      </div>
                                      <div className="flex justify-between text-slate-300">
                                        <span>Total Catalog Products:</span>
                                        <strong className="font-mono text-white">{products.length} products</strong>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="space-y-2">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-xs text-slate-500 block">
                                        Inventory Alerts
                                      </span>
                                      <Info className="h-3.5 w-3.5 text-slate-400 opacity-60 group-hover:opacity-100 transition-opacity" />
                                    </div>
                                    <strong
                                      className={`metric-number text-xl sm:text-2xl block ${
                                        lowStockCount > 0 ? 'text-rose-600' : 'text-slate-900'
                                      }`}
                                    >
                                      {lowStockCount} {lowStockCount === 1 ? 'Item' : 'Items'}
                                    </strong>
                                    <div className="flex items-center gap-2 pt-0.5">
                                      <span
                                        className={`text-[11px] font-medium ${
                                          lowStockCount > 0 ? 'text-rose-600' : 'text-slate-500'
                                        }`}
                                      >
                                        {lowStockCount > 0 ? 'Requires restock' : 'Stock levels healthy'}
                                      </span>
                                      <span className="text-slate-300">•</span>
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          setActiveTab('inventory');
                                        }}
                                        className="text-[11px] font-semibold text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <span>Inventory</span>
                                        <ArrowUpRight className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                  <div className="flex flex-col items-end justify-between h-full gap-4 shrink-0">
                                    {renderCardGrip(cardId, isDragging)}
                                    <div
                                      className={`h-10 w-10 rounded-xl flex items-center justify-center border ${
                                        lowStockCount > 0
                                          ? 'bg-rose-50 text-rose-600 border-rose-200'
                                          : 'bg-slate-50 text-slate-500 border-slate-200'
                                      }`}
                                    >
                                      <AlertTriangle className="h-5 w-5" />
                                    </div>
                                  </div>
                                </div>
                              );
                            default:
                              return null;
                          }
                        })}
                    {!isDataLoading && visibleKpiIds.length === 0 && (
                      <div className="col-span-1 sm:col-span-2 lg:col-span-4 p-8 bg-white border border-slate-200 rounded-xl text-center text-slate-500 flex flex-col items-center justify-center py-10 w-full">
                        <EyeOff className="h-7 w-7 text-slate-400 mb-2" />
                        <strong className="text-xs font-bold text-slate-800 mb-1">
                          All Summary Cards Are Hidden
                        </strong>
                        <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                          Open &ldquo;Customize Cards&rdquo; above to re-enable your dashboard summary metrics.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Middle Row: 5-Day Financial Trend Chart & Data/Asset Import Hub */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7">
                {(() => {
                  const chartData = getLastFiveDaysMetrics();
                  const maxVal = Math.max(...chartData.map(d => Math.max(d.sales, d.expenses)), 100000);
                  return (
                    <div className="widget-card p-6 space-y-5 h-full flex flex-col justify-between">
                      <div className="flex flex-wrap justify-between items-center border-b border-slate-100 pb-3 gap-2">
                        <div>
                          <h2 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                            <TrendingUp className="h-4 w-4 text-emerald-600" />
                            <span>5-Day Financial Trend (Sales vs. Expenses)</span>
                          </h2>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Daily revenue and expenditure comparison in TZS
                          </p>
                        </div>
                        <div className="flex items-center gap-4 text-xs font-semibold">
                          <span className="flex items-center gap-1.5 text-slate-700">
                            <span className="w-2.5 h-2.5 bg-emerald-500 rounded-xs" />
                            <span>Sales Revenue</span>
                          </span>
                          <span className="flex items-center gap-1.5 text-slate-700">
                            <span className="w-2.5 h-2.5 bg-rose-500 rounded-xs" />
                            <span>Operating Expenses</span>
                          </span>
                        </div>
                      </div>

                      {transactions.length === 0 ? (
                        <div className="py-14 text-center text-slate-500 my-auto space-y-2">
                          <p className="text-xs font-medium text-slate-700">No transaction data recorded yet</p>
                          <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                            Complete a sale in Point of Sale or record a purchase order to view your 5-day financial trend.
                          </p>
                        </div>
                      ) : (
                        <div className="pt-4 pb-2">
                          <div className="relative h-48 flex items-end justify-between gap-4 border-b border-l border-slate-200 px-4 pb-1">
                            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-50 pr-4">
                              <div className="border-b border-slate-100 h-0" />
                              <div className="border-b border-slate-100 h-0" />
                              <div className="border-b border-slate-100 h-0" />
                              <div className="h-0" />
                            </div>

                            {chartData.map((day, dIdx) => {
                              const salesPercent = (day.sales / maxVal) * 100;
                              const expensesPercent = (day.expenses / maxVal) * 100;

                              return (
                                <div
                                  key={dIdx}
                                  className="flex-1 flex flex-col items-center justify-end h-full relative group"
                                >
                                  {/* Bar Hover Tooltip */}
                                  <div className="absolute -top-24 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 group-hover:-translate-y-1 transition-all duration-200 bg-slate-900 text-white p-3 rounded-xl shadow-xl text-[11px] z-30 pointer-events-none flex flex-col gap-1 border border-slate-700 w-48">
                                    <div className="flex items-center justify-between border-b border-slate-700 pb-1 mb-0.5">
                                      <span className="font-bold text-slate-100">{day.label}</span>
                                      <span className="text-[10px] text-slate-400 font-mono">
                                        {day.sales >= day.expenses ? 'Net Surplus' : 'Net Deficit'}
                                      </span>
                                    </div>
                                    <div className="flex justify-between items-center text-emerald-400 font-mono font-semibold">
                                      <span>Sales:</span>
                                      <span>TZS {day.sales.toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-rose-400 font-mono font-semibold">
                                      <span>Expenses:</span>
                                      <span>TZS {day.expenses.toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center pt-1 border-t border-slate-700 font-mono font-bold text-white">
                                      <span>Net:</span>
                                      <span className={day.sales >= day.expenses ? 'text-emerald-300' : 'text-rose-300'}>
                                        {day.sales >= day.expenses ? '+' : ''}TZS{' '}
                                        {(day.sales - day.expenses).toLocaleString()}
                                      </span>
                                    </div>
                                  </div>

                                  <div className="flex gap-1.5 items-end w-full justify-center flex-1 max-w-[72px] z-10 h-full">
                                    <div className="w-1/2 flex flex-col justify-end h-full">
                                      <div
                                        style={{ height: day.sales > 0 ? `${Math.max(4, salesPercent)}%` : '0%' }}
                                        className="w-full bg-emerald-500 hover:bg-emerald-600 rounded-t transition-all duration-300 cursor-pointer"
                                      />
                                    </div>

                                    <div className="w-1/2 flex flex-col justify-end h-full">
                                      <div
                                        style={{ height: day.expenses > 0 ? `${Math.max(4, expensesPercent)}%` : '0%' }}
                                        className="w-full bg-rose-500 hover:bg-rose-600 rounded-t transition-all duration-300 cursor-pointer"
                                      />
                                    </div>
                                  </div>

                                  <span className="text-[11px] text-slate-500 font-medium mt-2 truncate max-w-full">
                                    {day.label}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="lg:col-span-5">
                <QuickUploadHub
                  language="EN"
                  userEmail={currentUser.email}
                  currentBranch={currentBranch}
                  onRefreshData={loadData}
                />
              </div>
            </div>

            {/* Bottom Row: Recent General Ledger Transactions & Inventory Stock Alerts */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Recent Ledger Transactions - Col 8 */}
              <div className="lg:col-span-8 widget-card p-6 space-y-4">
                <div className="border-b border-slate-100 pb-3 flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h2 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-blue-600" />
                      <span>Recent General Ledger Transactions</span>
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Latest recorded sales receipts, invoice payments, and expenses
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <ExportButton
                      onExportPDF={() => exportLedgerToPDF(transactions, 'EN')}
                      onExportCSV={() => exportLedgerToCSV(transactions, 'EN')}
                      language="EN"
                      label="Export Ledger"
                    />
                    <button
                      onClick={() => {
                        setIsDataLoading(true);
                        loadData();
                        setTimeout(() => setIsDataLoading(false), 350);
                      }}
                      className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-200 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50"
                      title="Refresh Ledger Data"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isDataLoading ? 'animate-spin text-blue-600' : ''}`} />
                      <span>{isDataLoading ? 'Refreshing...' : 'Refresh'}</span>
                    </button>
                  </div>
                </div>

                {isDataLoading ? (
                  <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div
                        key={i}
                        className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between animate-pulse"
                      >
                        <div className="space-y-2">
                          <div className="h-4 w-44 bg-slate-200 rounded-md" />
                          <div className="h-3 w-28 bg-slate-100 rounded-md" />
                        </div>
                        <div className="h-5 w-24 bg-slate-200 rounded-md" />
                      </div>
                    ))}
                  </div>
                ) : transactions.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <p className="text-xs font-semibold text-slate-700">No ledger transactions recorded yet</p>
                    <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                      Transactions appear automatically when you process sales in Point of Sale, collect invoice payments, or receive purchase orders.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1 custom-scrollbar">
                    {transactions.slice(0, 10).map(tx => (
                      <div
                        key={tx.id}
                        className="p-3.5 bg-slate-50/80 hover:bg-slate-100/80 rounded-lg border border-slate-200/70 flex items-center justify-between transition-colors text-xs gap-3"
                      >
                        <div className="min-w-0">
                          <strong className="text-slate-900 font-semibold block truncate">
                            {tx.description || tx.categoryId}
                          </strong>
                          <span className="text-[11px] text-slate-500 font-mono">
                            {tx.date} • {tx.paymentMethod || 'Cash'} • Branch:{' '}
                            {tx.branchId === 'branch-main' ? 'HQ / Main' : tx.branchId}
                          </span>
                        </div>

                        <strong
                          className={`font-mono font-bold whitespace-nowrap ${
                            tx.type === 'Sale' ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {tx.type === 'Sale' ? '+' : '-'} TZS {tx.amount.toLocaleString()}
                        </strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Right Column: Inventory Stock Status - Col 4 */}
              <div className="lg:col-span-4 space-y-4">
                <div className="widget-card p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="font-bold text-sm text-slate-900">Branch Stock Levels</h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">Current availability & reorder thresholds</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('inventory')}
                      className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>

                  {products.length === 0 ? (
                    <div className="text-center py-10 space-y-2">
                      <p className="text-xs font-semibold text-slate-700">No products in catalog</p>
                      <p className="text-[11px] text-slate-500">
                        Add products in Inventory & Transfers or import a CSV spreadsheet.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1 custom-scrollbar">
                      {products.map(p => {
                        const bQty = p.branchStock[currentBranch] ?? p.quantity ?? 0;
                        const isWarning = bQty <= p.reorderLevel;
                        return (
                          <div
                            key={p.id}
                            className="p-3 bg-slate-50/80 rounded-lg border border-slate-200/80 flex justify-between items-center gap-2"
                          >
                            <div className="flex-1 min-w-0">
                              <span className="font-semibold text-slate-900 block truncate">{p.name}</span>
                              <span className="text-[11px] font-mono text-slate-500 block mt-0.5">
                                SKU: {p.sku} • Reorder at {p.reorderLevel} {p.unit || 'pcs'}
                              </span>
                            </div>

                            <span
                              className={`font-mono font-bold text-xs px-2.5 py-1 rounded-md whitespace-nowrap border ${
                                bQty <= 0
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : isWarning
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {bQty} {p.unit || 'pcs'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
    }
  };

  const getBreadcrumbInfo = (tab: string) => {
    const map: Record<string, { category: string; label: string }> = {
      dashboard: { category: 'Sales & Commerce', label: 'Dashboard' },
      pos: { category: 'Sales & Commerce', label: 'Point of Sale' },
      prices: { category: 'Sales & Commerce', label: 'Price Catalog' },
      invoices: { category: 'Sales & Commerce', label: 'Invoices & Billing' },
      documents: { category: 'Sales & Commerce', label: 'Document Center' },
      ecommerce: { category: 'Sales & Commerce', label: 'Online Storefront' },
      inventory: { category: 'Inventory & Relationships', label: 'Inventory & Transfers' },
      crm: { category: 'Inventory & Relationships', label: 'Customers & CRM' },
      suppliers: { category: 'Inventory & Relationships', label: 'Suppliers & Staff' },
      accounting: { category: 'Finance & Administration', label: 'Reports & Accounting' },
      aiAssistant: { category: 'Finance & Administration', label: 'Business Intelligence' },
      settings: { category: 'Finance & Administration', label: 'Settings & Audit Log' },
      backup: { category: 'Finance & Administration', label: 'Backup & Data' }
    };

    return map[tab] || { category: 'Workspace', label: 'Dashboard' };
  };

  const currentBreadcrumb = getBreadcrumbInfo(activeTab);

  return verifyType ? (
    <div className="min-h-screen bg-slate-900 border-t-4 border-blue-600 flex flex-col items-center justify-center p-4 font-sans text-xs">
      <div className="max-w-md w-full bg-slate-950 rounded-2xl border border-slate-800 p-6 space-y-5 shadow-2xl relative text-slate-200">
        <div className="mx-auto h-12 w-12 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
          <CheckCircle2 className="h-7 w-7" />
        </div>

        <div className="text-center space-y-1">
          <h1 className="text-sm font-bold text-white uppercase tracking-wider">
            Document Verification Record
          </h1>
          <p className="text-[11px] text-emerald-400 font-semibold uppercase tracking-wider flex items-center gap-1.5 justify-center">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>Verified & Authentic</span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 border-b border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setVerifyPlainTextMode(false)}
            className={`py-1.5 rounded-lg font-semibold text-xs transition-all cursor-pointer ${
              !verifyPlainTextMode
                ? 'bg-blue-600 text-white shadow'
                : 'bg-slate-900 text-slate-400 hover:text-slate-300'
            }`}
          >
            Structured View
          </button>
          <button
            type="button"
            onClick={() => setVerifyPlainTextMode(true)}
            className={`py-1.5 rounded-lg font-semibold text-xs transition-all cursor-pointer ${
              verifyPlainTextMode
                ? 'bg-emerald-600 text-white shadow'
                : 'bg-slate-900 text-slate-400 hover:text-slate-300'
            }`}
          >
            Plain Text Summary
          </button>
        </div>

        {!verifyPlainTextMode ? (
          <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800 space-y-2.5 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-1">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                  {verifyExtra.company || profile?.name || 'Duka OS Enterprise'}
                </span>
                <span className="font-bold text-white text-xs uppercase font-sans">
                  {verifyType === 'receipt'
                    ? 'POS Sales Receipt'
                    : verifyType === 'invoice'
                      ? 'Commercial Invoice'
                      : verifyType === 'quotation'
                        ? 'Proforma Quotation'
                        : verifyType === 'product'
                          ? 'Verified Product Record'
                          : verifyType === 'backupReport'
                            ? 'System Audit Backup'
                            : verifyType}
                </span>
                {verifyExtra.tin && (
                  <span className="text-[10px] text-slate-400 block">TIN: {verifyExtra.tin}</span>
                )}
              </div>
              <div className="bg-white p-1.5 rounded-lg shrink-0">
                <QRCodeSVG
                  value={window.location.href}
                  size={84}
                  level="L"
                  fgColor="#000000"
                  bgColor="#ffffff"
                  includeMargin={true}
                />
              </div>
            </div>

            {verifyRef && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">
                  {verifyType === 'product'
                    ? 'SKU'
                    : verifyType === 'quotation'
                      ? 'Quotation No'
                      : verifyType === 'receipt'
                        ? 'Receipt No'
                        : 'Invoice / Reference'}
                </span>
                <span className="font-bold text-white text-right select-all">{verifyRef}</span>
              </div>
            )}

            {verifyExtra.barcode && verifyExtra.barcode !== verifyRef && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">Barcode</span>
                <span className="font-bold text-white text-right select-all">{verifyExtra.barcode}</span>
              </div>
            )}

            {verifyId && verifyId !== verifyRef && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">Document ID</span>
                <span className="font-bold text-white text-right font-mono text-[11px] truncate max-w-[180px]">
                  {verifyId}
                </span>
              </div>
            )}

            {verifyClient && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">
                  {verifyType === 'product' ? 'Product Name' : 'Customer / Client'}
                </span>
                <span className="font-bold text-amber-400 text-right">
                  {decodeURIComponent(verifyClient)}
                  {verifyExtra.phone && verifyExtra.phone !== 'N/A' ? ` (${verifyExtra.phone})` : ''}
                </span>
              </div>
            )}

            {verifyAmount && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">
                  {verifyType === 'product' ? 'Retail Price' : 'Total Amount'}
                </span>
                <span className="font-bold text-emerald-400 text-right">
                  TZS {Number(verifyAmount).toLocaleString()}
                </span>
              </div>
            )}

            {verifyExtra.wholesale && verifyType === 'product' && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">Wholesale Price</span>
                <span className="font-bold text-blue-300 text-right">
                  TZS {Number(verifyExtra.wholesale).toLocaleString()}
                </span>
              </div>
            )}

            {verifyExtra.stock && verifyType === 'product' && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">Available Stock</span>
                <span className="font-bold text-white text-right">{verifyExtra.stock}</span>
              </div>
            )}

            {verifyExtra.paid !== undefined && verifyType === 'invoice' && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">Paid / Balance Due</span>
                <span className="font-bold text-white text-right">
                  TZS {Number(verifyExtra.paid).toLocaleString()} / TZS {Number(verifyExtra.balance || 0).toLocaleString()}
                </span>
              </div>
            )}

            {(verifyExtra.status || verifyExtra.method || verifyExtra.tier) && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">
                  {verifyType === 'quotation' ? 'Pricing Tier' : 'Payment Status'}
                </span>
                <span className="font-bold text-emerald-400 text-right uppercase">
                  {verifyExtra.tier || `${verifyExtra.status || 'VERIFIED'}${verifyExtra.method ? ` (${verifyExtra.method})` : ''}`}
                </span>
              </div>
            )}

            {verifyExtra.cashier && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">Served / Prepared By</span>
                <span className="font-bold text-white text-right">{verifyExtra.cashier}</span>
              </div>
            )}

            {verifySales && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">Weekly Revenue</span>
                <span className="font-bold text-emerald-400 text-right">
                  TZS {Number(verifySales).toLocaleString()}
                </span>
              </div>
            )}

            {(verifyItems || verifyExtra.itemsList) && (
              <div className="border-b border-slate-800/40 pb-1.5 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400 font-medium">Items Count</span>
                  <span className="font-bold text-white text-right">{verifyItems || '1'} Item(s)</span>
                </div>
                {verifyExtra.itemsList && (
                  <div className="text-[10.5px] text-slate-300 bg-slate-950/70 p-2 rounded border border-slate-800/80">
                    {verifyExtra.itemsList}
                  </div>
                )}
              </div>
            )}

            {verifyDate && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">
                  {verifyType === 'product' ? 'Category' : 'Issue Date'}
                </span>
                <span className="font-bold text-blue-300 text-right">
                  {decodeURIComponent(verifyDate)}
                  {verifyExtra.dueDate ? ` (Due: ${verifyExtra.dueDate})` : ''}
                </span>
              </div>
            )}

            <div className="flex justify-between pt-1">
              <span className="text-slate-400 font-medium">Verification Status</span>
              <span className="font-bold text-emerald-400 text-right uppercase">VERIFIED & AUTHENTIC</span>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <pre className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl font-mono text-xs leading-relaxed text-emerald-400 select-all overflow-x-auto whitespace-pre">
              {`==================================\n` +
                `     DUKA OS VERIFIED RECORD      \n` +
                `==================================\n` +
                `Business: ${verifyExtra.company || profile?.name || 'Duka OS Enterprise'}${verifyExtra.tin ? ` (TIN: ${verifyExtra.tin})` : ''}\n` +
                `Document: ${
                  verifyType === 'receipt'
                    ? 'POS SALES RECEIPT'
                    : verifyType === 'product'
                      ? 'PRODUCT RECORD'
                      : verifyType === 'quotation'
                        ? 'PROFORMA QUOTATION'
                        : 'COMMERCIAL INVOICE'
                }\n` +
                (verifyRef ? `Reference: ${verifyRef}\n` : '') +
                (verifyExtra.barcode ? `Barcode: ${verifyExtra.barcode}\n` : '') +
                (verifyClient
                  ? `${verifyType === 'product' ? 'Product' : 'Customer'}: ${decodeURIComponent(verifyClient)}${verifyExtra.phone ? ` (${verifyExtra.phone})` : ''}\n`
                  : '') +
                (verifyAmount
                  ? `${verifyType === 'product' ? 'Retail Price' : 'Total Amount'}: TZS ${Number(verifyAmount).toLocaleString()}\n`
                  : '') +
                (verifyExtra.wholesale ? `Wholesale Price: TZS ${Number(verifyExtra.wholesale).toLocaleString()}\n` : '') +
                (verifyExtra.stock ? `Stock: ${verifyExtra.stock}\n` : '') +
                (verifyExtra.status ? `Payment Status: ${verifyExtra.status}${verifyExtra.method ? ` (${verifyExtra.method})` : ''}\n` : '') +
                (verifyExtra.tier ? `Pricing Tier: ${verifyExtra.tier}\n` : '') +
                (verifyExtra.cashier ? `Served By: ${verifyExtra.cashier}\n` : '') +
                (verifyExtra.itemsList ? `Items: ${verifyExtra.itemsList}\n` : '') +
                (verifyDate
                  ? `${verifyType === 'product' ? 'Category' : 'Date'}: ${decodeURIComponent(verifyDate)}\n`
                  : '') +
                `Status: VERIFIED & AUTHENTIC\n` +
                `==================================\n` +
                `     DUKA OS ENTERPRISE SUITE     `}
            </pre>
            <p className="text-[11px] text-slate-400 text-center">
              Select the text block above to copy the plain-text verification summary.
            </p>
          </div>
        )}

        <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-slate-400 text-[11px] leading-relaxed">
          <strong className="text-slate-200 block mb-0.5">Digital Verification Record</strong>
          This record confirms the document or product label was generated by Duka OS Enterprise Suite — Powered by DEV TEK INNOVATION.
        </div>

        <div className="flex flex-col items-center gap-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => setUniversalVerifierOpen(true)}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-xs cursor-pointer transition-colors flex items-center gap-1.5"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Verify Another QR / Receipt</span>
            </button>
            <button
              onClick={() => {
                window.location.href = window.location.origin;
              }}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs cursor-pointer transition-colors"
            >
              Return to Duka OS Workspace
            </button>
          </div>
          <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Powered by DEV TEK INNOVATION
          </span>
        </div>
      </div>

      <UniversalQRVerifierModal
        isOpen={universalVerifierOpen}
        onClose={() => setUniversalVerifierOpen(false)}
        allProducts={products}
        allInvoices={db.getInvoices()}
      />
    </div>
  ) : (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex flex-col md:flex-row">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleSelectTab}
        language="EN"
        setLanguage={setLanguage}
        theme={theme}
        setTheme={setTheme}
        currentBranch={currentBranch}
        setCurrentBranch={setCurrentBranch}
        currentUser={currentUser}
        setCurrentUser={setCurrentUser}
        branches={branches}
        isCollapsed={sidebarCollapsed}
        setIsCollapsed={setSidebarCollapsed}
        activeLicense={activeLicense}
        onOpenSubscription={() => {
          setLockedFeaturePrompt(null);
          setSubscriptionModalOpen(true);
        }}
        onLockedFeatureClick={(featureName, reqTier) => {
          setLockedFeaturePrompt({ name: featureName, tier: reqTier });
          setSubscriptionModalOpen(true);
        }}
      />

      {/* Main Workspace Container */}
      <main className="flex-1 min-w-0 transition-all duration-200 pt-16 md:pt-6 px-4 md:px-6 lg:px-8 pb-10 animate-fade-in">
        <div className="w-full max-w-7xl mx-auto space-y-5">
          {/* Top Workspace Header & Breadcrumb Navigation */}
          <header className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-2.5">
            <div className="flex items-center gap-2 overflow-hidden text-xs">
              <button
                onClick={() => setActiveTab('dashboard')}
                className="flex items-center gap-1.5 hover:text-blue-600 transition-colors cursor-pointer text-slate-700 font-bold shrink-0"
                title="Return to Dashboard"
              >
                <Home className="h-3.5 w-3.5 text-slate-600" />
                <span>{profile?.name || 'Duka OS'}</span>
              </button>
              <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
              <span className="text-slate-500 truncate hidden sm:inline">{currentBreadcrumb.category}</span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0 hidden sm:inline" />
              <span className="font-semibold text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200/80 text-xs shrink-0">
                {currentBreadcrumb.label}
              </span>
            </div>

            {/* Right Workspace Context & Quick Tools */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setLockedFeaturePrompt(null);
                  setSubscriptionModalOpen(true);
                }}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  TIER_CONFIGS[activeLicense.tier].badgeColor
                }`}
                title="Manage Subscription Package, Enter Activation Code, or Generate Client Keys"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{activeLicense.isTrial ? 'Free Trial' : `${activeLicense.tier} Plan`}</span>
                {activeLicense.expiresAt !== 'LIFETIME' && (
                  <span className="hidden xl:inline text-[10px] opacity-80 font-mono">
                    ({Math.max(0, getLicenseDaysRemaining(activeLicense))}d)
                  </span>
                )}
              </button>

              <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-[11px] text-slate-600 font-medium">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                <span>{activeBranchName}</span>
              </div>

              <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-[11px] text-slate-600 font-medium">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                <span>{currentUser.role}</span>
              </div>

              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold bg-white">
                <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                <span className={isOnline ? 'text-emerald-700' : 'text-amber-700'}>
                  {isOnline ? 'Online' : 'Offline'}
                </span>
                {cloudSyncMeta.hasPending && (
                  <span
                    className="hidden xl:inline text-[10px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200"
                    title="Saved locally on device — pending cloud sync"
                  >
                    Pending
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => void handleManualSync()}
                  disabled={!isOnline || isSyncing}
                  className={`ml-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                    !isOnline ? 'opacity-40 cursor-not-allowed' : ''
                  }`}
                  title={
                    cloudUser
                      ? `Sync local changes to ${cloudUser.email}`
                      : 'Sign in with Email to sync cloud backup'
                  }
                >
                  <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin text-blue-600' : ''}`} />
                  <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowCloudModal(true)}
                className={`px-2.5 py-1 rounded-md border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  cloudUser
                    ? 'bg-blue-50/80 hover:bg-blue-100/80 border-blue-200 text-blue-800'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-900 text-white'
                }`}
                title={
                  cloudUser
                    ? `Cloud Backup active: ${cloudUser.email}`
                    : 'Sign in with Email for automatic backup, team sync & lost-device recovery'
                }
              >
                {cloudUser ? <Cloud className="h-3.5 w-3.5 text-blue-600" /> : <Mail className="h-3.5 w-3.5" />}
                <span className="hidden md:inline max-w-[130px] truncate">
                  {cloudUser ? cloudUser.email : 'Email Backup'}
                </span>
                {joinedShop && (
                  <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                    {Math.max(1, shopMembers.length)} live
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                className="px-2.5 py-1 rounded-md bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 hover:text-slate-900 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Open Command Search (Ctrl+K)"
              >
                <Search className="h-3.5 w-3.5 text-slate-500" />
                <span className="hidden sm:inline">Search</span>
                <kbd className="hidden md:inline text-[10px] font-mono bg-white px-1.5 py-0.2 rounded border border-slate-200 text-slate-500">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => setUniversalVerifierOpen(true)}
                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 border border-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                title="Verify any POS Receipt, Invoice, Quotation, or Product QR Code"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-white" />
                <span>Verify QR</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!TIER_CONFIGS[activeLicense.tier].allowQRStudio) {
                    openSubscriptionUpgrade('QR Code & Shelf Label Studio', 'Professional');
                    return;
                  }
                  openQRGenerator();
                }}
                className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title="QR Code Studio: Generate and print labels for products & invoices"
              >
                <QrCode className="h-3.5 w-3.5 text-slate-700" />
                <span className="hidden sm:inline">QR Studio</span>
                {!TIER_CONFIGS[activeLicense.tier].allowQRStudio && (
                  <span className="px-1 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">PRO</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowTour(true)}
                className="px-2.5 py-1 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 hover:text-slate-900 text-xs font-medium flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                title="Open Interactive Workspace Tour"
              >
                <HelpCircle className="h-3.5 w-3.5 text-slate-500" />
                <span className="hidden sm:inline">Tour</span>
              </button>
            </div>
          </header>

          {syncToast && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between animate-fade-in shadow-2xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{syncToast}</span>
              </div>
              <button
                type="button"
                onClick={() => setSyncToast(null)}
                className="text-emerald-700 hover:text-emerald-950 font-bold"
              >
                ✕
              </button>
            </div>
          )}

          {syncErrorToast && (
            <div className="bg-amber-50 border border-amber-200 text-amber-950 px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between animate-fade-in shadow-2xs">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                <span>{syncErrorToast}</span>
              </div>
              <button
                type="button"
                onClick={() => setSyncErrorToast(null)}
                className="text-amber-700 hover:text-amber-950 font-bold"
              >
                ✕
              </button>
            </div>
          )}
          {(() => {
            const daysLeft = getLicenseDaysRemaining(activeLicense);
            const shouldWarn =
              !expiryBannerDismissed &&
              activeLicense.expiresAt !== 'LIFETIME' &&
              (daysLeft <= 7 || Boolean(activeLicense.isTrial));
            if (!shouldWarn) return null;
            const isUrgent = daysLeft <= 5;
            return (
              <div
                className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs animate-fade-in ${
                  isUrgent
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-blue-50/80 border-blue-200 text-slate-800'
                }`}
              >
                <div className="flex items-start sm:items-center gap-2.5">
                  <AlertTriangle
                    className={`h-4 w-4 shrink-0 mt-0.5 sm:mt-0 ${
                      isUrgent ? 'text-amber-600' : 'text-blue-600'
                    }`}
                  />
                  <div>
                    <span className="font-bold">
                      {daysLeft <= 0
                        ? `Subscription Expired (${activeLicense.expiresAt}): `
                        : activeLicense.isTrial
                        ? `Trial Package Notice (${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining): `
                        : `Subscription Renewal Reminder (${daysLeft} day${daysLeft === 1 ? '' : 's'} left): `}
                    </span>
                    <span>
                      Your <strong>{activeLicense.tier} Plan</strong> expires on{' '}
                      <strong>{activeLicense.expiresAt}</strong>. Request your renewal or upgrade activation key from{' '}
                      <strong>DEV TEK INNOVATION</strong> to ensure uninterrupted operations.
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={buildDevTekRenewalWhatsAppUrl(activeLicense, profile?.name, activeLicense.tier)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1.5 transition-colors shadow-2xs whitespace-nowrap"
                  >
                    <span>Renew on WhatsApp (+255620617098)</span>
                  </a>
                  <a
                    href={buildDevTekRenewalMailtoUrl(activeLicense, profile?.name, activeLicense.tier)}
                    className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-[11px] transition-colors whitespace-nowrap"
                  >
                    Email Request
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setLockedFeaturePrompt(null);
                      setSubscriptionModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Enter Key
                  </button>
                  {daysLeft > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpiryBannerDismissed(true)}
                      className="px-2 py-1 text-slate-400 hover:text-slate-700 font-bold text-xs cursor-pointer"
                      title="Dismiss reminder for this session"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {renderTabContent()}

          {/* Persistent Enterprise Workspace Footer */}
          <footer className="pt-6 pb-2 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700">{profile?.name || 'Duka OS Enterprise Suite'}</span>
              <span className="text-slate-300">•</span>
              <span>All business operations & audit trails active</span>
            </div>
            <div className="text-[11px] font-semibold tracking-wider uppercase text-slate-500">
              Powered by <span className="text-slate-900 font-bold">DEV TEK INNOVATION</span>
            </div>
          </footer>
        </div>
      </main>

      {/* Global Print Preview Modal */}
      <PrintPreviewModal language="EN" theme={theme} />

      {/* Guided Tour Modal (Opened on user request) */}
      <GuidedTour
        show={showTour}
        onClose={() => setShowTour(false)}
        setActiveTab={handleSelectTab}
        language="EN"
      />

      {/* Low Stock Reorder Alert Toast */}
      <ReorderToast
        show={showReorderToast}
        onClose={() => {
          setShowReorderToast(false);
          setHasDismissedReorder(true);
          sessionStorage.setItem('SmartERP_DismissedReorder', 'true');
        }}
        lowStockProducts={lowStockProducts}
        currentBranch={currentBranch}
        language="EN"
        onNavigateToInventory={() => handleSelectTab('inventory')}
      />

      {/* Keyboard Command Palette (Cmd/Ctrl + K) */}
      <CommandPalette
        isOpen={commandPaletteOpen}
        setIsOpen={setCommandPaletteOpen}
        activeTab={activeTab}
        setActiveTab={handleSelectTab}
        language="EN"
        setLanguage={setLanguage}
        theme={theme}
        setTheme={setTheme}
        sidebarCollapsed={sidebarCollapsed}
        setSidebarCollapsed={setSidebarCollapsed}
        currentUser={currentUser}
      />

      {/* Non-intrusive PWA Install Helper */}
      <PWAInstallPrompt language="EN" />

      {/* Global QR Code & Label Studio Modal */}
      <QRCodeGeneratorModal
        language="EN"
        allProducts={products}
        allInvoices={db.getInvoices()}
        currentBranch={currentBranch}
      />

      {/* Universal Public & Workspace QR Receipt, Invoice & Product Verifier */}
      <UniversalQRVerifierModal
        isOpen={universalVerifierOpen}
        onClose={() => setUniversalVerifierOpen(false)}
        allProducts={products}
        allInvoices={db.getInvoices()}
      />

      {/* Subscription Packages, Offline Activation Code Gate & DEV TEK Master Generator */}
      <SubscriptionModal
        isOpen={subscriptionModalOpen}
        onClose={() => {
          setSubscriptionModalOpen(false);
          setLockedFeaturePrompt(null);
        }}
        activeLicense={activeLicense}
        onLicenseChange={newLic => {
          setActiveLicense(newLic);
          setLockedFeaturePrompt(null);
        }}
        lockedFeatureName={lockedFeaturePrompt?.name || null}
        requiredTier={lockedFeaturePrompt?.tier || null}
      />

      {/* Cloud Email Backup, Auto-Sync & Multi-Device Team Sync Modal */}
      {showCloudModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-[9999] flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-blue-600/20 border border-blue-400/30 flex items-center justify-center">
                  {cloudUser ? <Cloud className="h-5 w-5 text-blue-400" /> : <CloudOff className="h-5 w-5 text-amber-400" />}
                </div>
                <div>
                  <h3 className="font-bold text-sm">Cloud Email Backup &amp; Multi-Device Team Sync</h3>
                  <p className="text-[11px] text-slate-300">
                    Offline-first storage + real-time multi-staff shop sync
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCloudModal(false);
                  setPendingCloudRecovery(null);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600">Device Storage Status</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                    Offline Safe (Power-Off Persistent)
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  All sales, inventory, and invoices stay saved permanently on this device even when offline or powered off.
                </p>
              </div>

              {!cloudAuthReady ? (
                <div className="py-6 text-center text-slate-500">Checking cloud session...</div>
              ) : cloudUser ? (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                          Signed In Backup Email
                        </span>
                        <strong className="text-sm text-slate-900 break-all">{cloudUser.email}</strong>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          cloudSyncMeta.hasPending
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {cloudSyncMeta.hasPending ? 'Pending Sync' : 'Cloud Synced'}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 flex items-center justify-between border-t border-blue-200/60 pt-2">
                      <span>Last Cloud Backup:</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {cloudSyncMeta.lastSyncedAt
                          ? new Date(cloudSyncMeta.lastSyncedAt).toLocaleString()
                          : 'Not synced yet'}
                      </span>
                    </div>
                  </div>

                  {pendingCloudRecovery && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                      <div className="font-bold text-amber-950 flex items-center gap-1.5">
                        <RotateCcw className="h-4 w-4 text-amber-700" />
                        <span>Cloud Backup Found for {cloudUser.email}</span>
                      </div>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        Shop: <strong>{pendingCloudRecovery.shopName}</strong> ({pendingCloudRecovery.productsCount}{' '}
                        products, {pendingCloudRecovery.invoicesCount} invoices). Recover your previous device data or keep
                        current device records?
                      </p>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleCloudRestoreNow()}
                          disabled={isRestoringCloud || !isOnline}
                          className="flex-1 py-2 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          {isRestoringCloud ? 'Restoring...' : 'Restore My Cloud Data'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingCloudRecovery(null)}
                          className="py-2 px-3 rounded-lg bg-white hover:bg-slate-100 border border-amber-300 text-amber-900 font-semibold text-xs cursor-pointer"
                        >
                          Keep Current
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void runCloudSync(cloudUser, false)}
                      disabled={isSyncing || !isOnline}
                      className="py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>{isSyncing ? 'Backing Up...' : 'Backup to Cloud Now'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCloudRestoreNow()}
                      disabled={isRestoringCloud || !isOnline}
                      className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className={`h-3.5 w-3.5 ${isRestoringCloud ? 'animate-spin' : ''}`} />
                      <span>{isRestoringCloud ? 'Restoring...' : 'Recover Data via Email'}</span>
                    </button>
                  </div>

                  {/* MULTI-DEVICE LIVE SHOP SYNC (WAFANYAKAZI WENGI) */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-indigo-600 shrink-0" />
                        <div>
                          <span className="font-bold text-xs text-slate-900 block">
                            Multi-Device Team Sync (Live Shop)
                          </span>
                          <span className="text-[10px] text-slate-500">
                            Connect multiple cashiers &amp; phones to the same shop inventory &amp; sales in real time
                          </span>
                        </div>
                      </div>
                      {joinedShop && (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px] whitespace-nowrap">
                          {joinedShop.role} • {Math.max(1, shopMembers.length)} Live
                        </span>
                      )}
                    </div>

                    {!joinedShop ? (
                      <div className="space-y-3">
                        {pendingShopInvites.length > 0 && (
                          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 space-y-2">
                            <span className="font-bold text-[11px] text-emerald-900 block">
                              Pending Team Invite(s) for {cloudUser.email}:
                            </span>
                            {pendingShopInvites.map(inv => (
                              <div
                                key={inv.id}
                                className="flex items-center justify-between gap-2 bg-white p-2 rounded-lg border border-emerald-200"
                              >
                                <div>
                                  <strong className="text-slate-900 block">{inv.shopName}</strong>
                                  <span className="text-[10px] text-slate-500">Role: {inv.role}</span>
                                </div>
                                <button
                                  type="button"
                                  disabled={shopSyncBusy || !isOnline}
                                  onClick={async () => {
                                    setShopSyncBusy(true);
                                    try {
                                      const meta = await joinShopWorkspace(cloudUser, inv.shopId, inv.id);
                                      setJoinedShop(meta);
                                      setPendingShopInvites([]);
                                      showTimedSyncToast(`Joined shared shop "${meta.shopName}" as ${meta.role}.`);
                                    } catch (err) {
                                      setSyncErrorToast(err instanceof Error ? err.message : 'Unable to join shop.');
                                    } finally {
                                      setShopSyncBusy(false);
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                                >
                                  Accept &amp; Join
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={shopSyncBusy || !isOnline}
                          onClick={async () => {
                            setShopSyncBusy(true);
                            try {
                              const meta = await createOrEnableOwnerShopWorkspace(cloudUser);
                              setJoinedShop(meta);
                              const dir = await fetchShopDirectory(meta.shopId);
                              setShopMembers(dir.members);
                              setShopInvites(dir.invites.filter(i => i.active));
                              showTimedSyncToast(`Live Multi-Device Sync enabled for "${meta.shopName}".`);
                            } catch (err) {
                              setSyncErrorToast(err instanceof Error ? err.message : 'Failed to enable team sync.');
                            } finally {
                              setShopSyncBusy(false);
                            }
                          }}
                          className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          {shopSyncBusy ? 'Enabling Shop Sync...' : 'Enable Multi-Device Sync as Shop Owner'}
                        </button>

                        <div className="pt-2 border-t border-slate-200 space-y-2">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">
                            Or Join Existing Shop Using Owner Invite Code
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={joinShopIdInput}
                              onChange={e => setJoinShopIdInput(e.target.value)}
                              placeholder="Shop ID (shop-...)"
                              className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-[11px]"
                            />
                            <input
                              type="text"
                              value={joinInviteIdInput}
                              onChange={e => setJoinInviteIdInput(e.target.value)}
                              placeholder="Invite Code (inv-...)"
                              className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-[11px]"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={shopSyncBusy || !isOnline || !joinShopIdInput.trim() || !joinInviteIdInput.trim()}
                            onClick={async () => {
                              setShopSyncBusy(true);
                              try {
                                const meta = await joinShopWorkspace(cloudUser, joinShopIdInput, joinInviteIdInput);
                                setJoinedShop(meta);
                                setJoinShopIdInput('');
                                setJoinInviteIdInput('');
                                showTimedSyncToast(`Connected to "${meta.shopName}" (${meta.role}).`);
                              } catch (err) {
                                setSyncErrorToast(err instanceof Error ? err.message : 'Failed to join shop.');
                              } finally {
                                setShopSyncBusy(false);
                              }
                            }}
                            className="w-full py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                          >
                            Join Shop Workspace
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="bg-white p-2.5 rounded-lg border border-slate-200 flex items-center justify-between gap-2">
                          <div>
                            <strong className="text-slate-900 block">{joinedShop.shopName}</strong>
                            <span className="font-mono text-[10px] text-slate-500">Shop ID: {joinedShop.shopId}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(joinedShop.shopId);
                              setCopiedInviteId('shopId');
                              setTimeout(() => setCopiedInviteId(null), 1500);
                            }}
                            className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[10px] flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                            <span>{copiedInviteId === 'shopId' ? 'Copied' : 'Copy ID'}</span>
                          </button>
                        </div>

                        {joinedShop.role === 'Owner' && (
                          <div className="space-y-2 bg-white p-2.5 rounded-lg border border-slate-200">
                            <span className="font-bold text-[11px] text-slate-800 flex items-center gap-1.5">
                              <UserPlus className="h-3.5 w-3.5 text-indigo-600" />
                              <span>Invite Staff Device (Google Email)</span>
                            </span>
                            <div className="flex flex-col sm:flex-row gap-1.5">
                              <input
                                type="email"
                                value={staffInviteEmail}
                                onChange={e => setStaffInviteEmail(e.target.value)}
                                placeholder="cashier@gmail.com"
                                className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px]"
                              />
                              <select
                                value={staffInviteRole}
                                onChange={e => setStaffInviteRole(e.target.value as Exclude<ShopRole, 'Owner'>)}
                                className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-semibold"
                              >
                                <option value="Cashier">Cashier</option>
                                <option value="Manager">Manager</option>
                                <option value="Inventory Clerk">Inventory Clerk</option>
                              </select>
                              <button
                                type="button"
                                disabled={shopSyncBusy || !isOnline || !staffInviteEmail.trim()}
                                onClick={async () => {
                                  setShopSyncBusy(true);
                                  try {
                                    const inv = await inviteStaffToShop(
                                      cloudUser,
                                      joinedShop.shopId,
                                      joinedShop.shopName,
                                      staffInviteEmail,
                                      staffInviteRole
                                    );
                                    setShopInvites(prev => [inv, ...prev]);
                                    setStaffInviteEmail('');
                                    showTimedSyncToast(`Staff invite created for ${inv.invitedEmail} (${inv.role}).`);
                                  } catch (err) {
                                    setSyncErrorToast(err instanceof Error ? err.message : 'Unable to send invite.');
                                  } finally {
                                    setShopSyncBusy(false);
                                  }
                                }}
                                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                              >
                                Invite
                              </button>
                            </div>

                            {shopInvites.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                  Active Staff Invites ({shopInvites.length})
                                </span>
                                {shopInvites.map(inv => (
                                  <div
                                    key={inv.id}
                                    className="flex items-center justify-between gap-2 text-[10px] bg-slate-50 px-2 py-1.5 rounded border border-slate-200"
                                  >
                                    <div className="min-w-0">
                                      <strong className="text-slate-800 block truncate">
                                        {inv.invitedEmail} ({inv.role})
                                      </strong>
                                      <span className="font-mono text-slate-500">Code: {inv.id}</span>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          navigator.clipboard.writeText(
                                            `Shop ID: ${inv.shopId}\nInvite Code: ${inv.id}`
                                          );
                                          setCopiedInviteId(inv.id);
                                          setTimeout(() => setCopiedInviteId(null), 1500);
                                        }}
                                        className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-semibold cursor-pointer"
                                      >
                                        {copiedInviteId === inv.id ? 'Copied' : 'Copy'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await removeShopMemberOrInvite(joinedShop.shopId, { inviteId: inv.id });
                                          setShopInvites(prev => prev.filter(x => x.id !== inv.id));
                                        }}
                                        className="p-1 text-rose-600 hover:text-rose-800 cursor-pointer"
                                        title="Deactivate Invite"
                                      >
                                        <Trash2 className="h-3 w-3" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {shopMembers.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-[10px] font-bold uppercase text-slate-500 block">
                              Connected Shop Devices ({shopMembers.length})
                            </span>
                            <div className="max-h-28 overflow-y-auto space-y-1">
                              {shopMembers.map(mem => (
                                <div
                                  key={mem.uid}
                                  className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 text-[10px]"
                                >
                                  <div className="min-w-0">
                                    <span className="font-bold text-slate-800 truncate block">
                                      {mem.displayName} ({mem.role})
                                    </span>
                                    <span className="text-slate-500 truncate block">
                                      {mem.email} • {mem.deviceLabel}
                                    </span>
                                  </div>
                                  {joinedShop.role === 'Owner' && mem.uid !== cloudUser.uid && (
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await removeShopMemberOrInvite(joinedShop.shopId, { memberUid: mem.uid });
                                        setShopMembers(prev => prev.filter(m => m.uid !== mem.uid));
                                      }}
                                      className="p-1 text-rose-600 hover:text-rose-800 cursor-pointer"
                                      title="Remove Staff Device"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            leaveJoinedShop();
                            setJoinedShop(null);
                            setShopMembers([]);
                            setShopInvites([]);
                          }}
                          className="w-full py-1.5 px-3 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 text-rose-700 font-semibold text-[11px] cursor-pointer"
                        >
                          Disconnect This Device From Live Shop Sync
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      void signOutCloudEmail();
                      setPendingCloudRecovery(null);
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out Cloud Email</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 text-[11px] text-slate-700 leading-relaxed">
                    Sign in with your Google Email to automatically back up your business whenever online—and instantly
                    recover all lost products, invoices, and customer records if your phone or computer is lost.
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCloudGoogleSignIn()}
                    className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                  >
                    <LogIn className="h-4 w-4 text-emerald-400" />
                    <span>Sign In with Google Email</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
