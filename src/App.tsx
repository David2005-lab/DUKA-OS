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
import PublicStorefront from './components/PublicStorefront';
import AIAssistant from './components/AIAssistant';
import SettingsAudit from './components/SettingsAudit';
import PriceCatalog from './components/PriceCatalog';
import DocumentCenter from './components/DocumentCenter';
import BackupHub from './components/BackupHub';
import PromoPosterStudio from './components/PromoPosterStudio';
import PrintPreviewModal from './components/PrintPreviewModal';
import GuidedTour from './components/GuidedTour';
import ReorderToast from './components/ReorderToast';
import QuickUploadHub from './components/QuickUploadHub';
import CommandPalette from './components/CommandPalette';
import {
  PWAInstallPrompt,
  PWAInstallBanner,
  PWAInstallHeaderButton
} from './components/PWAInstallPrompt';
import { usePWAInstall } from './utils/pwaInstall';
import { OnboardingChecklistCard } from './components/OnboardingChecklistCard';
import ZReportModal from './components/ZReportModal';
import QRCodeGeneratorModal from './components/QRCodeGeneratorModal';
import SubscriptionModal from './components/SubscriptionModal';
import RequiredWhatsAppModal from './components/RequiredWhatsAppModal';
import { isValidWhatsAppNumber } from './utils/phone';
import LiveLicenseCountdown from './components/LiveLicenseCountdown';
import UniversalQRVerifierModal from './components/UniversalQRVerifierModal';
import { openQRGenerator } from './utils/qrUtils';
import { ExportButton } from './components/ExportButton';
import { exportLedgerToCSV, exportLedgerToPDF, exportKpiSummaryToPDF } from './utils/exportHelpers';
import {
  LicenseInfo,
  LicenseTier,
  TIER_CONFIGS,
  getActiveLicense,
  getLicenseTimeRemaining,
  getEffectiveMaxBranches,
  syncTrustedServerTime,
  isClockTampered,
  isTabAllowedForTier,
  getRequiredTierForTab,
  openSubscriptionUpgrade,
  buildDevTekRenewalWhatsAppUrl,
  buildDevTekRenewalMailtoUrl,
  buildLicenseFromEmailAssignment,
  saveActiveLicense,
  isLicenseExpired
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
  Send,
  Receipt,
  Sparkles,
  Power,
  HardDrive
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  subscribeToCloudAuth,
  signOutCloudEmail,
  syncWorkspaceToCloud,
  restoreWorkspaceFromCloud,
  inspectCloudBackup,
  hasLocalWorkspaceData,
  hasPendingCloudSync,
  markPendingCloudSync,
  markDirtyCloudModuleByStorageKey,
  getDirtyCloudModules,
  getLastCloudSyncMeta,
  getLastRestoredUid,
  recordUserRegistrationInCloud,
  verifyLicenseWithCloud,
  subscribeToLiveLicenseStatus,
  fetchAssignedLicensesForCurrentUser,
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
  pullInitialShopModules,
  optimizeStoredImagesForCloudSync,
  subscribeToShopLiveSync,
  SHOP_SYNC_MODULE_IDS,
  ShopSyncModuleId,
  SharedShopMeta,
  ShopInviteRecord,
  ShopMemberRecord,
  ShopRole,
  CloudUserAccountSummary,
  firebaseAuth,
  getSavedPublicStoreId,
  publishPublicStoreCatalog
} from './utils/firebaseSync';
import { CloudAuthForm } from './components/CloudAuthForm';
import {
  detectPrivateBrowsingRisk,
  captureOfflineRecoverySnapshot,
  syncLocalToVaultNow
} from './utils/indexedDbVault';
import {
  startUpdateMonitor,
  checkForAppUpdateManually,
  applyAppUpdateNow,
  AppUpdateInfo
} from './utils/appUpdater';
import {
  isLiveDemoActive,
  startLiveDemoSession,
  exitLiveDemoSession,
  DEMO_STORE_ID
} from './utils/demoMode';

export default function App() {
  const [demoActive, setDemoActive] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('demo') === '1') {
        startLiveDemoSession();
        return true;
      }
    } catch {
      // ignore
    }
    return isLiveDemoActive();
  });

  const [activeTab, setActiveTab] = useState(() => {
    try {
      const reqTab = new URLSearchParams(window.location.search).get('tab');
      if (
        reqTab &&
        [
          'dashboard',
          'pos',
          'prices',
          'invoices',
          'documents',
          'inventory',
          'crm',
          'suppliers',
          'accounting',
          'ecommerce',
          'aiAssistant',
          'settings',
          'backup'
        ].includes(reqTab)
      ) {
        return reqTab;
      }
    } catch {
      // ignore
    }
    return 'dashboard';
  });
  const [language, setLanguage] = useState<LanguageCode>(() => db.getLanguage());
  const sw = language === 'SW';
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [currentBranch, setCurrentBranch] = useState('branch-main');
  const [currentUser, setCurrentUser] = useState<{ email: string; role: UserRole }>({
    email: 'admin@enterprise-erp.com',
    role: 'Super Admin'
  });

  const { isInstalled: isPwaInstalled } = usePWAInstall();
  const [showDashboardZReport, setShowDashboardZReport] = useState(false);

  const [checklistDismissed, setChecklistDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('DukaOS_OnboardingDismissed') === '1';
    } catch {
      return false;
    }
  });

  const handleLanguageChange = (newLang: LanguageCode) => {
    db.setLanguage(newLang);
    setLanguage(newLang);
  };

  useEffect(() => {
    document.documentElement.lang = language === 'SW' ? 'sw' : 'en';
  }, [language]);

  useEffect(() => {
    const onLangEvent = (ev: Event) => {
      const nextLang = (ev as CustomEvent<{ language?: LanguageCode }>).detail?.language;
      if (nextLang === 'SW' || nextLang === 'EN') {
        setLanguage(nextLang);
      } else {
        setLanguage(db.getLanguage());
      }
    };
    window.addEventListener('app-language-changed', onLangEvent);
    return () => window.removeEventListener('app-language-changed', onLangEvent);
  }, []);

  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isRestoringCloud, setIsRestoringCloud] = useState(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [syncErrorToast, setSyncErrorToast] = useState<string | null>(null);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudEmailVerified, setCloudEmailVerified] = useState(false);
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
  const [isPrivateModeRisk, setIsPrivateModeRisk] = useState(false);
  const [privateWarningDismissed, setPrivateWarningDismissed] = useState(false);
  const [storageQuotaWarning, setStorageQuotaWarning] = useState<string | null>(null);
  const [cloudPromptDismissed, setCloudPromptDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('DukaOS_CloudPromptDismissed') === '1';
    } catch {
      return false;
    }
  });
  const [jsonReminderDismissed, setJsonReminderDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('DukaOS_JsonReminderDismissed') === '1';
    } catch {
      return false;
    }
  });
  const [lastJsonBackupAt, setLastJsonBackupAt] = useState<string | null>(() => {
    try {
      return localStorage.getItem('SmartERP_LastJsonBackupAt');
    } catch {
      return null;
    }
  });
  const [availableUpdateInfo, setAvailableUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [showCloseBackupModal, setShowCloseBackupModal] = useState(false);
  const [closeBackupReminderEnabled, setCloseBackupReminderEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('DukaOS_CloseBackupReminder') !== '0';
    } catch {
      return true;
    }
  });
  const allowCleanExitUntilRef = React.useRef<number>(0);

  const showTimedSyncToast = (msg: string) => {
    setSyncErrorToast(null);
    setSyncToast(msg);
    setTimeout(() => setSyncToast(null), 5000);
  };

  const runCloudSync = async (targetUser: User | null, silent = false, opts?: { fullSync?: boolean }) => {
    if (isLiveDemoActive()) {
      return;
    }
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
        setSyncErrorToast(
          db.getLanguage() === 'SW'
            ? 'Kifaa hakina intaneti. Mabadiliko yamehifadhiwa salama kwenye simu/PC na yatasawazishwa mtandao ukirudi.'
            : 'Device is offline. Changes are safely saved locally and will auto-backup as soon as you reconnect.'
        );
        setTimeout(() => setSyncErrorToast(null), 5000);
      }
      return;
    }
    setIsSyncing(true);
    try {
      const dirtyBefore = getDirtyCloudModules();
      const res = await syncWorkspaceToCloud(
        targetUser,
        opts?.fullSync
          ? { fullSync: true }
          : dirtyBefore.length > 0
          ? { onlyModules: dirtyBefore }
          : undefined
      );
      const activeShop = joinedShop || getJoinedShopMeta();
      if (activeShop?.shopId) {
        const dirtyShopMods = opts?.fullSync
          ? undefined
          : dirtyBefore.filter((m): m is ShopSyncModuleId =>
              SHOP_SYNC_MODULE_IDS.includes(m as ShopSyncModuleId)
            );
        if (opts?.fullSync || (dirtyShopMods && dirtyShopMods.length > 0)) {
          await pushShopWorkspaceModules(targetUser, activeShop.shopId, dirtyShopMods);
        }
      }
      setCloudSyncMeta(getLastCloudSyncMeta());
      if (!silent) {
        const isSwNow = db.getLanguage() === 'SW';
        if (res.modulesSynced === 0) {
          showTimedSyncToast(
            isSwNow
              ? `Nakala ya mtandao iko sawa kwa ${res.email}.`
              : `Cloud backup up to date for ${res.email}.`
          );
        } else {
          showTimedSyncToast(
            isSwNow
              ? `Nakala imetumwa kwenda ${res.email} (sehemu ${res.modulesSynced}, rekodi ${res.recordsCount}).`
              : `Cloud backup synced to ${res.email} (${res.modulesSynced} module${res.modulesSynced === 1 ? '' : 's'}, ${res.recordsCount} records).`
          );
        }
      }
    } catch (err) {
      const isSwNow = db.getLanguage() === 'SW';
      const msg =
        err instanceof Error
          ? err.message
          : isSwNow
          ? 'Backup ya mtandao imeshindikana. Data zako ziko salama kwenye kifaa.'
          : 'Cloud backup failed. Data remains safely stored offline.';
      if (!silent) {
        setSyncErrorToast(
          msg.startsWith('{')
            ? isSwNow
              ? 'Hitilafu ya mtandao au ruhusa wakati wa kusawazisha.'
              : 'Cloud permission or connection error while syncing.'
            : msg
        );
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

  const runVerifiedCloudSessionInit = async (user: User) => {
    if (isLiveDemoActive()) return;
    if (!user || !user.emailVerified || !navigator.onLine) return;
    try {
      await optimizeStoredImagesForCloudSync();

      if (!getJoinedShopMeta()) {
        const foundInvites = await findPendingInvitesForEmail(user);
        setPendingShopInvites(foundInvites);
        if (foundInvites.length > 0) {
          showTimedSyncToast(
            db.getLanguage() === 'SW'
              ? `Mwaliko wa timu unapatikana: Jiunge na "${foundInvites[0].shopName}" kwenye Cloud Backup.`
              : `Team invite available: Join "${foundInvites[0].shopName}" in Cloud Backup.`
          );
          if (!hasLocalWorkspaceData()) {
            setShowCloudModal(true);
          }
        }
      }

      const cloudSummary = await inspectCloudBackup(user);
      if (cloudSummary) {
        const alreadyRestoredThisDevice = getLastRestoredUid() === user.uid;
        const localLastSyncedAt = getLastCloudSyncMeta().lastSyncedAt || '';
        const hasRemoteNewerSnapshot =
          Boolean(cloudSummary.syncedAtClient) && cloudSummary.syncedAtClient > localLastSyncedAt;

        if (!hasLocalWorkspaceData()) {
          // Brand-new or wiped device: recover automatically without losing anything
          setIsRestoringCloud(true);
          const restored = await restoreWorkspaceFromCloud(user, { mode: 'merge' });
          localStorage.setItem('SmartERP_ImageRestoreCheck_v2', 'done');
          setIsRestoringCloud(false);
          setCloudSyncMeta(getLastCloudSyncMeta());
          if (restored.restored) {
            showTimedSyncToast(
              db.getLanguage() === 'SW'
                ? `Data za "${restored.shopName}" zimerejeshwa (bidhaa ${restored.counts.products}, ankara ${restored.counts.invoices}) kutoka ${user.email}.`
                : `Recovered "${restored.shopName}" (${restored.counts.products} products, ${restored.counts.invoices} invoices) from ${user.email}.`
            );
          }
        } else if (!alreadyRestoredThisDevice) {
          // Existing local data + existing cloud backup on another device: let user choose cleanly
          setPendingCloudRecovery(cloudSummary);
          setShowCloudModal(true);
        } else if (hasPendingCloudSync() || getDirtyCloudModules().length > 0) {
          await runCloudSync(user, true);
        } else if (hasRemoteNewerSnapshot) {
          localStorage.setItem('SmartERP_ImageRestoreCheck_v2', 'done');
          setIsRestoringCloud(true);
          await restoreWorkspaceFromCloud(user, { mode: 'merge' });
          setIsRestoringCloud(false);
          setCloudSyncMeta(getLastCloudSyncMeta());
        } else {
          localStorage.setItem('SmartERP_ImageRestoreCheck_v2', 'done');
        }
      } else {
        // First time this email connects: immediately create initial cloud backup
        await runCloudSync(user, true);
      }

      if (db.getProducts().length > 0) {
        void publishPublicStoreCatalog(db.getCurrentBranch(), true).catch(() => {
          // background storefront refresh; manual publish also available in Shop QR modal
        });
      }
    } catch {
      setIsRestoringCloud(false);
      // Non-fatal offline or transient error; local storage stays intact
    }
  };

  // Subscribe to Firebase Auth & check for cross-device cloud recovery & staff shop invites upon verified email sign-in
  useEffect(() => {
    const unsub = subscribeToCloudAuth(async user => {
      setCloudUser(user);
      setCloudEmailVerified(Boolean(user?.emailVerified));
      setCloudAuthReady(true);
      setCloudSyncMeta(getLastCloudSyncMeta());

      if (user && navigator.onLine) {
        void recordUserRegistrationInCloud(user).catch(() => {
          // Non-fatal
        });
      }

      if (user && user.emailVerified && navigator.onLine) {
        await runVerifiedCloudSessionInit(user);
      } else if (!user) {
        setPendingShopInvites([]);
        setShopMembers([]);
        setShopInvites([]);
      }
    });

    const onVerifiedEvent = () => {
      const refreshed = firebaseAuth.currentUser;
      setCloudUser(refreshed);
      setCloudEmailVerified(Boolean(refreshed?.emailVerified));
      if (refreshed && refreshed.emailVerified) {
        void runVerifiedCloudSessionInit(refreshed);
      }
    };
    window.addEventListener('cloud-auth-verified', onVerifiedEvent);

    return () => {
      unsub();
      window.removeEventListener('cloud-auth-verified', onVerifiedEvent);
    };
  }, []);

  // Real-time multi-device shop synchronization listener when connected to a shared shop
  useEffect(() => {
    if (!cloudUser || !cloudEmailVerified || !joinedShop?.shopId || !isOnline) return;

    let cancelled = false;
    void pullInitialShopModules(joinedShop.shopId).catch(() => {
      // ignore initial pull error when offline/transient
    });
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
        showTimedSyncToast(
          db.getLanguage() === 'SW'
            ? `Usawazishaji wa moja kwa moja: sehemu ${count} zimesasishwa na ${actorName}.`
            : `Live shop sync: updated ${count} module(s) from ${actorName}.`
        );
      },
      onMembersChanged: members => {
        setShopMembers(members);
      },
      onAccessRevoked: () => {
        setJoinedShop(null);
        setShopMembers([]);
        setShopInvites([]);
        setSyncErrorToast(
          db.getLanguage() === 'SW'
            ? 'Ruhusa yako ya duka la pamoja imesitishwa na mmiliki wa duka.'
            : 'Access to the shared multi-device shop was removed by the shop owner.'
        );
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [cloudUser, cloudEmailVerified, joinedShop?.shopId, isOnline]);

  // Network online/offline tracking + automatic cloud reconciliation on reconnect
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (
        cloudUser &&
        cloudEmailVerified &&
        (hasPendingCloudSync() ||
          getDirtyCloudModules().length > 0 ||
          !getLastCloudSyncMeta().lastSyncedAt ||
          joinedShop?.shopId)
      ) {
        void runCloudSync(cloudUser, true);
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
  }, [cloudUser, cloudEmailVerified, joinedShop?.shopId]);

  // Continuous online & offline auto-backup (debounced on edits + periodic heartbeat + exit flush)
  useEffect(() => {
    let cloudDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    let offlineDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    let storefrontDebounceTimer: ReturnType<typeof setTimeout> | null = null;

    // Initial silent offline snapshot on boot once workspace loads
    const bootSnapTimer = setTimeout(() => {
      void captureOfflineRecoverySnapshot('auto');
    }, 3500);

    const flushOfflineAndCloudImmediately = () => {
      if (offlineDebounceTimer) {
        clearTimeout(offlineDebounceTimer);
        offlineDebounceTimer = null;
      }
      if (cloudDebounceTimer) {
        clearTimeout(cloudDebounceTimer);
        cloudDebounceTimer = null;
      }
      void syncLocalToVaultNow();
      void captureOfflineRecoverySnapshot('auto');
      if (
        cloudUser &&
        cloudEmailVerified &&
        navigator.onLine &&
        (hasPendingCloudSync() || getDirtyCloudModules().length > 0)
      ) {
        void runCloudSync(cloudUser, true);
      }
    };

    const scheduleAutoBackup = (ev: Event) => {
      const changedStorageKey =
        ev.type === 'license-updated'
          ? 'SmartERP_ActiveLicense_v1'
          : (ev as CustomEvent<{ key?: string }>).detail?.key;

      // Always mirror local changes into the IndexedDB offline safety vault + schedule fast offline snapshot
      void syncLocalToVaultNow();
      if (offlineDebounceTimer) clearTimeout(offlineDebounceTimer);
      offlineDebounceTimer = setTimeout(() => {
        void captureOfflineRecoverySnapshot('auto');
      }, 600);

      if (isCurrentlyApplyingRemoteShopSync() || isLiveDemoActive()) {
        return;
      }
      markDirtyCloudModuleByStorageKey(changedStorageKey);
      setCloudSyncMeta(getLastCloudSyncMeta());
      if (cloudDebounceTimer) clearTimeout(cloudDebounceTimer);
      if (cloudUser && cloudEmailVerified && navigator.onLine) {
        const isCriticalImmediateEvent =
          ev.type === 'license-updated' ||
          changedStorageKey === 'SmartERP_ActiveLicense_v1' ||
          changedStorageKey === 'SmartERP_Profile' ||
          changedStorageKey === 'SmartERP_Invoices' ||
          changedStorageKey === 'SmartERP_Transactions';

        if (isCriticalImmediateEvent) {
          void runCloudSync(cloudUser, true);
        } else {
          cloudDebounceTimer = setTimeout(() => {
            void runCloudSync(cloudUser, true);
          }, 250);
        }

        if (
          db.getProducts().length > 0 &&
          (!changedStorageKey ||
            changedStorageKey === 'SmartERP_Products' ||
            changedStorageKey === 'SmartERP_Profile' ||
            changedStorageKey === 'SmartERP_Branches')
        ) {
          if (storefrontDebounceTimer) clearTimeout(storefrontDebounceTimer);
          storefrontDebounceTimer = setTimeout(() => {
            void publishPublicStoreCatalog(currentBranch, true).catch(() => {
              // background refresh errors ignored; manual Publish button remains available
            });
          }, 1200);
        }
      }
    };

    // Fast periodic heartbeat every 10 seconds when online & dirty (zero extra writes when idle)
    const periodicAutoBackupTimer = setInterval(() => {
      if (isLiveDemoActive()) return;
      void captureOfflineRecoverySnapshot('auto');
      if (
        cloudUser &&
        cloudEmailVerified &&
        navigator.onLine &&
        (hasPendingCloudSync() ||
          getDirtyCloudModules().length > 0 ||
          !getLastCloudSyncMeta().lastSyncedAt)
      ) {
        void runCloudSync(cloudUser, true);
      }
    }, 10_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushOfflineAndCloudImmediately();
      }
    };

    const handlePageHide = () => {
      flushOfflineAndCloudImmediately();
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const cleanExitAllowed = Date.now() < allowCleanExitUntilRef.current;
      if (cleanExitAllowed) {
        return;
      }
      const shouldRemindBeforeClose = closeBackupReminderEnabled && hasLocalWorkspaceData();
      const unsavedPending =
        hasPendingCloudSync() ||
        isSyncing ||
        ((!cloudUser || !cloudEmailVerified) && hasLocalWorkspaceData());
      if (unsavedPending || shouldRemindBeforeClose) {
        flushOfflineAndCloudImmediately();
        e.preventDefault();
        e.returnValue = '';
        window.setTimeout(() => {
          setShowCloseBackupModal(true);
        }, 120);
      }
    };

    window.addEventListener('db-update', scheduleAutoBackup);
    window.addEventListener('license-updated', scheduleAutoBackup);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('db-update', scheduleAutoBackup);
      window.removeEventListener('license-updated', scheduleAutoBackup);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      clearTimeout(bootSnapTimer);
      clearInterval(periodicAutoBackupTimer);
      if (cloudDebounceTimer) clearTimeout(cloudDebounceTimer);
      if (offlineDebounceTimer) clearTimeout(offlineDebounceTimer);
      if (storefrontDebounceTimer) clearTimeout(storefrontDebounceTimer);
    };
  }, [cloudUser, cloudEmailVerified, joinedShop?.shopId, isSyncing, closeBackupReminderEnabled, currentBranch]);

  // Detect Incognito/Private browsing risk, local storage quota warnings, and JSON backup events
  useEffect(() => {
    void detectPrivateBrowsingRisk().then(risk => {
      if (risk) setIsPrivateModeRisk(true);
    });

    const onQuotaWarn = (ev: Event) => {
      const detail = (ev as CustomEvent<{ message?: string }>).detail;
      setStorageQuotaWarning(
        detail?.message ||
          (db.getLanguage() === 'SW'
            ? 'Nafasi ya kivinjari kwenye kifaa inakaribia kujaa. Tafadhali unganisha Cloud Backup au pakua faili la akiba (.JSON).'
            : 'Device browser storage is nearly full. Please connect Google Cloud Backup or export a safety backup.')
      );
    };
    const onJsonBackupUpdated = () => {
      setLastJsonBackupAt(localStorage.getItem('SmartERP_LastJsonBackupAt'));
    };

    window.addEventListener('storage-quota-warning', onQuotaWarn);
    window.addEventListener('json-backup-updated', onJsonBackupUpdated);
    return () => {
      window.removeEventListener('storage-quota-warning', onQuotaWarn);
      window.removeEventListener('json-backup-updated', onJsonBackupUpdated);
    };
  }, []);

  // Monitor live server & PWA updates automatically for online clients
  useEffect(() => {
    try {
      const justUpdated = sessionStorage.getItem('DukaOS_JustUpdatedAt');
      if (justUpdated) {
        sessionStorage.removeItem('DukaOS_JustUpdatedAt');
        showTimedSyncToast(
          db.getLanguage() === 'SW'
            ? 'Mfumo umesasishwa kwenda toleo jipya kikamilifu!'
            : 'App updated cleanly to the latest version!'
        );
      }
    } catch {
      // ignore storage errors
    }

    return startUpdateMonitor(info => {
      if (info.hasUpdate) {
        setAvailableUpdateInfo(info);
        setUpdateBannerDismissed(false);
      }
    });
  }, []);

  const handleQuickDownloadSafetyJson = () => {
    const prof = db.getProfile();
    const nowIso = new Date().toISOString();
    const dateStamp = nowIso.split('T')[0];
    const snapshot = {
      format: 'DUKA_OS_ENTERPRISE_BACKUP_V2',
      poweredBy: 'DEV TEK INNOVATION',
      exportedAt: nowIso,
      exportedBy: currentUser.email,
      shopName: prof?.name || 'DUKA OS ENTERPRISE',
      data: {
        profile: prof,
        branches: db.getBranches(),
        employees: db.getEmployees(),
        products: db.getProducts(),
        customers: db.getCustomers(),
        suppliers: db.getSuppliers(),
        invoices: db.getInvoices(),
        quotations: db.getQuotations ? db.getQuotations() : [],
        transactions: db.getTransactions(),
        purchases: db.getPurchases(),
        transfers: db.getTransfers(),
        notifications: db.getNotifications(),
        audit: db.getAuditLog(),
        qrLogs: db.getQRLogs ? db.getQRLogs() : [],
        printLogs: db.getPrintLogs ? db.getPrintLogs() : []
      }
    };
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const cleanShop = (prof?.name || 'DUKA_OS').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.href = url;
    a.download = `${cleanShop}_FULL_BACKUP_${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    localStorage.setItem('SmartERP_LastJsonBackupAt', nowIso);
    setLastJsonBackupAt(nowIso);
    window.dispatchEvent(new Event('json-backup-updated'));
    db.logAudit('CREATE', 'SystemBackupJSON', 'Downloaded quick full safety JSON backup from alert bar', currentUser.email);
    showTimedSyncToast(
      sw
        ? 'Faili la akiba kamili (.JSON) limepakuliwa salama kwenye kifaa chako.'
        : 'Full Safety Backup (.JSON) downloaded safely to your device.'
    );
  };

  const handleManualSync = async () => {
    if (!cloudUser || !cloudEmailVerified) {
      setShowCloudModal(true);
      return;
    }
    await runCloudSync(cloudUser, false, { fullSync: true });
  };

  const handleOpenCloudAuth = () => {
    setSyncErrorToast(null);
    setShowCloudModal(true);
  };

  const handleManualCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const res = await checkForAppUpdateManually();
      if (res.offline) {
        setSyncErrorToast(
          sw
            ? 'Kifaa hakina intaneti. Unganisha mtandao kukagua update mpya.'
            : 'Device is offline. Connect to the internet to check for updates.'
        );
        setTimeout(() => setSyncErrorToast(null), 5000);
      } else if (res.hasUpdate) {
        setAvailableUpdateInfo(res);
        setUpdateBannerDismissed(false);
        showTimedSyncToast(
          sw
            ? 'Update mpya imepatikana! Bonyeza "Pakua Update Sasa" hapo juu.'
            : 'A new system update is ready! Click "Update Now" above.'
        );
      } else {
        showTimedSyncToast(
          sw
            ? 'Mfumo wako uko sawa! Unatumia toleo la hivi karibuni kabisa.'
            : 'You are up to date! Running the latest version.'
        );
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleApplyUpdateNow = async () => {
    setApplyingUpdate(true);
    allowCleanExitUntilRef.current = Date.now() + 60_000;
    try {
      syncLocalToVaultNow();
      await captureOfflineRecoverySnapshot('auto');
      if (cloudUser && cloudEmailVerified && navigator.onLine && (hasPendingCloudSync() || getDirtyCloudModules().length > 0)) {
        await runCloudSync(cloudUser, true);
      }
    } catch {
      // ignore non-fatal pre-update sync error
    }
    await applyAppUpdateNow();
  };

  const handleConfirmSafeClose = async () => {
    allowCleanExitUntilRef.current = Date.now() + 120_000;
    try {
      syncLocalToVaultNow();
      await captureOfflineRecoverySnapshot('manual');
      if (cloudUser && cloudEmailVerified && navigator.onLine) {
        await runCloudSync(cloudUser, true);
      }
    } catch {
      // non-fatal
    }
    setShowCloseBackupModal(false);
    showTimedSyncToast(
      sw
        ? 'Backup imehifadhiwa salama! Sasa unaweza kufunga dirisha/tab ya app bila kupoteza taarifa.'
        : 'Backup saved safely! You can now close the app tab or window safely.'
    );
    try {
      window.close();
    } catch {
      // browsers block script close on normal tabs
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
          sw
            ? `Imerejesha "${res.shopName}" (bidhaa ${res.counts.products}, ankara ${res.counts.invoices}) kutoka ${cloudUser.email}.`
            : `Restored "${res.shopName}" (${res.counts.products} products, ${res.counts.invoices} invoices) from ${cloudUser.email}.`
        );
      } else {
        setSyncErrorToast(
          sw
            ? 'Hakuna nakala ya mtandao iliyopatikana kwa barua pepe hii bado. Bonyeza Hifadhi Mtandaoni Sasa.'
            : 'No prior cloud backup was found for this email yet. Click Backup Now to save current data.'
        );
        setTimeout(() => setSyncErrorToast(null), 5000);
      }
    } catch (err) {
      setSyncErrorToast(
        err instanceof Error
          ? err.message
          : sw
          ? 'Imeshindikana kurejesha data kutoka mtandaoni.'
          : 'Failed to restore backup from cloud.'
      );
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
      const tabTitleMap: Record<string, string> = sw
        ? {
            invoices: 'Ankara & Malipo ya Kibiashara',
            documents: 'Kituo cha Nyaraka (PDF / WhatsApp / Barua Pepe)',
            crm: 'Wateja & Madeni (CRM)',
            suppliers: 'Wasambazaji, Oda & Mishahara ya Wafanyakazi',
            accounting: 'Ripoti & Uhasibu wa Double-Entry',
            ecommerce: 'Duka la Mtandaoni (B2B / B2C)',
            aiAssistant: 'Uchambuzi wa Biashara (BI)'
          }
        : {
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

  // Authoritative server clock synchronization to defeat system clock rollback
  useEffect(() => {
    const checkClock = () => {
      void syncTrustedServerTime().then(() => {
        if (isClockTampered()) {
          setActiveLicense(getActiveLicense());
          setSubscriptionModalOpen(true);
          setSyncErrorToast(
            db.getLanguage() === 'SW'
              ? 'Mabadiliko ya tarehe/saa ya kifaa yamegunduliwa. Rekebisha saa sahihi ya kifaa kuendelea.'
              : 'System date/time rollback detected. Restore accurate date & time to continue.'
          );
        }
      });
    };
    checkClock();
    const timer = setInterval(checkClock, 5 * 60 * 1000);
    window.addEventListener('online', checkClock);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', checkClock);
    };
  }, []);

  // Live Cloud License Lock & real-time revocation / 1-shop key-sharing enforcement when online
  useEffect(() => {
    if (!isOnline || !activeLicense?.key) return;
    let active = true;
    void verifyLicenseWithCloud(activeLicense.key, activeLicense.keyHash)
      .then(res => {
        if (!active) return;
        if (res.changed || res.revoked) {
          setActiveLicense(getActiveLicense());
          if (res.revoked) {
            setSubscriptionModalOpen(true);
            setSyncErrorToast(
              res.bindingConflict ||
                (db.getLanguage() === 'SW'
                  ? 'Kifunguo cha leseni kimesitishwa mtandaoni. Tafadhali ingiza kifunguo hai.'
                  : 'Your terminal license key was revoked online. Please enter an active key.')
            );
          }
        }
      })
      .catch(() => {
        // Offline-safe
      });

    const unsub = subscribeToLiveLicenseStatus(
      activeLicense.key,
      revoked => {
        if (!active) return;
        setActiveLicense(getActiveLicense());
        if (revoked) {
          setSubscriptionModalOpen(true);
          setSyncErrorToast(
            db.getLanguage() === 'SW'
              ? 'Msimamizi amesitisha leseni hii ya kifurushi mtandaoni.'
              : 'Administrator revoked this subscription license online.'
          );
        } else {
          showTimedSyncToast(
            db.getLanguage() === 'SW'
              ? 'Hali ya leseni ya kifurushi chako imesasishwa kutoka mtandaoni.'
              : 'Your subscription license status was updated from the cloud.'
          );
        }
      },
      activeLicense.keyHash
    );

    return () => {
      active = false;
      unsub();
    };
  }, [activeLicense.key, activeLicense.keyHash, isOnline]);

  // Automatically accept & activate a paid license assigned directly to the signed-in verified email
  useEffect(() => {
    if (!cloudUser || !cloudEmailVerified || !isOnline) return;
    let cancelled = false;
    void fetchAssignedLicensesForCurrentUser()
      .then(list => {
        if (cancelled || list.length === 0) return;
        const current = getActiveLicense();
        const isCurrentInactive = Boolean(
          current.isTrial || current.revoked || isLicenseExpired(current)
        );
        if (!isCurrentInactive) return;
        const top = list[0];
        const nextLicense = buildLicenseFromEmailAssignment(top);
        if (
          current.key === nextLicense.key ||
          (current.keyHash && nextLicense.keyHash && current.keyHash === nextLicense.keyHash)
        ) {
          return;
        }
        saveActiveLicense(nextLicense);
        setActiveLicense(nextLicense);
        showTimedSyncToast(
          db.getLanguage() === 'SW'
            ? `Kifurushi cha ${TIER_CONFIGS[nextLicense.tier].name} kimewashwa moja kwa moja kupitia ${cloudUser.email}!`
            : `${TIER_CONFIGS[nextLicense.tier].name} package auto-activated for ${cloudUser.email}!`
        );
      })
      .catch(() => {
        // Offline-safe
      });
    return () => {
      cancelled = true;
    };
  }, [cloudUser, cloudEmailVerified, isOnline]);

  // Automatically fallback to dashboard if current activeTab is not allowed on newly switched package tier
  useEffect(() => {
    if (!isTabAllowedForTier(activeTab, activeLicense.tier)) {
      setActiveTab('dashboard');
    }
    if (getEffectiveMaxBranches(activeLicense) === 1 && currentBranch !== 'branch-main') {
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
        return sw ? 'Jumla ya Mapato' : 'Total Revenue';
      case 'registeredCustomers':
        return sw ? 'Wateja Waliosajiliwa' : 'Registered Customers';
      case 'pendingBills':
        return sw ? 'Ankara Zinazosubiri' : 'Pending Invoices';
      case 'stockAlerts':
        return sw ? 'Tahadhari za Stoki' : 'Inventory Alerts';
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
  const [publicStoreId, setPublicStoreId] = useState<string>(() => {
    try {
      return new URLSearchParams(window.location.search).get('store')?.trim() || '';
    } catch {
      return '';
    }
  });
  const [showPromoPosters, setShowPromoPosters] = useState<boolean>(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      return p.get('posters') === '1' || p.get('promo') === '1';
    } catch {
      return false;
    }
  });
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

    setLanguage(db.getLanguage());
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
      setActiveLicense(getActiveLicense());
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

  useEffect(() => {
    const handleOpenPromo = () => setShowPromoPosters(true);
    const handleOpenStaffTab = () => {
      try {
        localStorage.setItem('DukaOS_OpenSuppliersSubTab', 'employees');
      } catch {
        // ignore
      }
      setActiveTab('suppliers');
    };
    window.addEventListener('open-promo-posters', handleOpenPromo);
    window.addEventListener('dukaos-open-staff-tab', handleOpenStaffTab);
    return () => {
      window.removeEventListener('open-promo-posters', handleOpenPromo);
      window.removeEventListener('dukaos-open-staff-tab', handleOpenStaffTab);
    };
  }, []);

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

      const label = d.toLocaleDateString(sw ? 'sw-KE' : 'en-US', { month: 'short', day: 'numeric' });
      days.push({ label, sales, expenses });
    }
    return days;
  };

  const activeBranchObj = branches.find(b => b.id === currentBranch);
  const activeBranchName =
    currentBranch === 'branch-main'
      ? sw
        ? 'Makao Makuu / Tawi Kuu'
        : 'HQ / Main Branch'
      : activeBranchObj?.name || currentBranch;
  const profile = db.getProfile();
  const hasCustomBusinessProfile = Boolean(
    profile?.name?.trim() &&
      (profile.name !== 'DUKA OS ENTERPRISE' || profile.phone !== '+255 754 000 111' || Boolean(profile.logoUrl))
  );

  const handleExportKpiReport = () => {
    const totalSalesCount = salesTxList.length;
    const avgTicketValue = totalSalesCount > 0 ? Math.round(totalRevenueSum / totalSalesCount) : 0;
    const activeCustomersCount = new Set(salesTxList.map(t => t.description || 'General')).size;
    const avgRevenuePerCustomer =
      totalRegisteredClients > 0 ? Math.round(totalRevenueSum / totalRegisteredClients) : 0;
    const zeroStockCount = products.filter(p => (p.branchStock[currentBranch] ?? p.quantity ?? 0) <= 0).length;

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

  const renderTabContent = () => {
    switch (activeTab) {
      case 'pos':
        return <POS language={language} currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'prices':
        return <PriceCatalog language={language} currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'inventory':
        return <Inventory language={language} currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'invoices':
        return <Invoicing language={language} currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'documents':
        return <DocumentCenter language={language} currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'crm':
        return <CRM language={language} currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'suppliers':
        return <SupplierStaff language={language} currentBranch={currentBranch} userEmail={currentUser.email} />;
      case 'accounting':
        return <Accounting language={language} currentBranch={currentBranch} />;
      case 'ecommerce':
        return (
          <EcommerceStore
            language={language}
            currentBranch={currentBranch}
            onRequestCloudAuth={() => setShowCloudModal(true)}
            onOpenPos={() => setActiveTab('pos')}
          />
        );
      case 'aiAssistant':
        return <AIAssistant language={language} />;
      case 'settings':
        return <SettingsAudit language={language} userEmail={currentUser.email} />;
      case 'backup':
        return <BackupHub language={language} userEmail={currentUser.email} />;
      default:
        return (
          <div className="space-y-5 text-xs">
            {!checklistDismissed && (
              <OnboardingChecklistCard
                language={language}
                hasBusinessProfile={hasCustomBusinessProfile}
                initialShopName={profile?.name || ''}
                initialPhone={profile?.whatsapp || profile?.phone || ''}
                initialTin={profile?.tinNumber || ''}
                productsCount={products.length}
                hasCloudBackup={Boolean(cloudUser && cloudEmailVerified)}
                isAppInstalled={isPwaInstalled}
                onSaveQuickProfile={(shopName, phone, tin) => {
                  const currentProf = db.getProfile();
                  db.saveProfile(
                    {
                      ...currentProf,
                      name: shopName,
                      phone: phone || currentProf.phone,
                      whatsapp: phone || currentProf.whatsapp,
                      tinNumber: tin || currentProf.tinNumber
                    },
                    currentUser.email
                  );
                  markDirtyCloudModuleByStorageKey('SmartERP_Profile');
                }}
                onGoToSettings={() => handleSelectTab('settings')}
                onGoToInventory={() => handleSelectTab('inventory')}
                onOpenCloudBackup={handleOpenCloudAuth}
                onOpenInstallApp={() => window.dispatchEvent(new Event('open-pwa-install-guide'))}
                onDismiss={() => {
                  setChecklistDismissed(true);
                  try {
                    localStorage.setItem('DukaOS_OnboardingDismissed', '1');
                  } catch {
                    // ignore
                  }
                }}
              />
            )}

            {/* Workspace Page Title & Quick Actions Bar */}
            <div className="duka-page-header flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
              <div className="min-w-0">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                  {sw ? 'Muhtasari wa Biashara' : 'Business Overview'}
                </h1>
                <p className="text-[13px] text-slate-500 mt-1 leading-relaxed">
                  {sw ? (
                    <>
                      Mwenendo wa mauzo ya moja kwa moja, akaunti za wateja, ankara zinazosubiri, na viwango vya stoki kwa{' '}
                      <span className="font-semibold text-slate-800">{activeBranchName}</span>.
                    </>
                  ) : (
                    <>
                      Real-time summary of sales revenue, customer accounts, pending invoices, and inventory levels for{' '}
                      <span className="font-semibold text-slate-800">{activeBranchName}</span>.
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2 w-full xl:w-auto overflow-x-auto sm:flex-wrap pb-0.5 sm:pb-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('pos')}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-all cursor-pointer whitespace-nowrap shadow-xs"
                >
                  {sw ? 'Fungua Mauzo (POS)' : 'Open Point of Sale'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDashboardZReport(true)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  title={sw ? 'Funga siku, hesabu fedha mkononi na toa Z-Report' : 'Close shift, reconcile drawer cash & print Z-Report'}
                >
                  <Receipt className="h-3.5 w-3.5 text-slate-600" />
                  <span>{sw ? 'Funga Siku / Z-Report' : 'Close Day / Z-Report'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportKpiReport}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-blue-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  title={sw ? 'Pakua muhtasari wa KPI kama PDF' : 'Download current KPI Summary metrics as a PDF report'}
                >
                  <Download className="h-3.5 w-3.5 text-blue-600" />
                  <span>{sw ? 'Pakua PDF' : 'Export PDF'}</span>
                </button>
                {(() => {
                  const todayStr = new Date().toISOString().split('T')[0];
                  const todaySalesTx = transactions.filter((tx) => tx.type === 'Sale' && tx.date === todayStr);
                  const todaySalesTotal = todaySalesTx.reduce((sum, tx) => sum + tx.amount, 0);
                  const todayExpensesTotal = transactions
                    .filter((tx) => tx.type === 'Expense' && tx.date === todayStr)
                    .reduce((sum, tx) => sum + tx.amount, 0);
                  const netToday = todaySalesTotal - todayExpensesTotal;
                  const dailyText = sw
                    ? [
                        `*${profile?.name || 'Duka OS'} - RIPOTI YA BIASHARA YA LEO*`,
                        `Tawi: ${activeBranchName}`,
                        `Tarehe: ${todayStr}`,
                        '',
                        `• Mauzo ya Leo (risiti ${todaySalesTx.length}): TZS ${todaySalesTotal.toLocaleString()}`,
                        `• Matumizi ya Leo: TZS ${todayExpensesTotal.toLocaleString()}`,
                        `• Fedha Halisi Iliyobaki Leo: TZS ${netToday.toLocaleString()}`,
                        `• Ankara Zinazosubiri (${totalPendingBills}): TZS ${pendingInvoicesTotal.toLocaleString()}`,
                        `• Bidhaa Chache Ghalani: ${lowStockCount} / ${products.length}`,
                      ].join('\n')
                    : [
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
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                      title={sw ? 'Tuma muhtasari wa mauzo na matumizi ya leo kwa WhatsApp' : "Share today's revenue, expenses, receivables, and stock summary on WhatsApp"}
                    >
                      <Send className="h-3.5 w-3.5 text-white" />
                      <span>{sw ? 'Ripoti WhatsApp' : 'Daily WhatsApp'}</span>
                    </a>
                  );
                })()}
                {!demoActive && (
                  <button
                    type="button"
                    onClick={() => {
                      startLiveDemoSession();
                      setDemoActive(true);
                      loadData();
                      setActiveLicense(getActiveLicense());
                      showTimedSyncToast(
                        sw
                          ? 'Hali ya Majaribio (Live Demo) imewashwa kwa data za mfano!'
                          : 'Live Demo Mode activated with sample business data!'
                      );
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    title={
                      sw
                        ? 'Jaribu mfumo mara moja kwa data za mfano (Duka la Dawa, Supermarket & Hardware)'
                        : 'Try DUKA OS immediately with sample multi-sector data without losing your workspace'
                    }
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                    <span>{sw ? 'Jaribu Demo' : 'Live Demo'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowUserSettingsMenu(!showUserSettingsMenu)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    showUserSettingsMenu
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <Settings className="h-3.5 w-3.5" />
                  <span>{sw ? 'Panga Kadi' : 'Customize Cards'}</span>
                </button>
              </div>
            </div>

            {/* Real-Time Current Clock, Date & License Countdown on Dashboard */}
            <LiveLicenseCountdown
              license={activeLicense}
              language={language}
              variant="dashboard"
              onManageLicense={() => {
                setLockedFeaturePrompt(null);
                setSubscriptionModalOpen(true);
              }}
            />

            {/* Collapsible Card Visibility & Layout Panel */}
            {showUserSettingsMenu && (
              <div className="bg-white p-4 border border-slate-200 rounded-xl animate-fade-in space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div>
                    <span className="text-sm font-bold text-slate-900 block">
                      {sw ? 'Mwonekano na Mpangilio wa Kadi za Muhtasari' : 'Summary Card Visibility & Order'}
                    </span>
                    <span className="text-xs text-slate-600">
                      {sw
                        ? 'Buruta kadi kubadilisha mpangilio au chagua tiki kuonyesha au kuficha.'
                        : 'Drag cards to reorder them, or toggle checkboxes below to show or hide metrics.'}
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
                        pendingBills: true,
                        registeredCustomers: true,
                        stockAlerts: true
                      };
                      setKpiVisibility(defaultVisibility);
                      localStorage.setItem('SmartERP_KPI_Visibility', JSON.stringify(defaultVisibility));
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs cursor-pointer self-start sm:self-auto transition-colors"
                  >
                    {sw ? 'Rejesha Mpangilio wa Mwanzo' : 'Reset Default Layout'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <label className="flex items-center justify-between bg-slate-50 p-3 border border-slate-200 rounded-lg cursor-pointer hover:border-emerald-300 transition-colors select-none">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-md border border-emerald-200">
                        <TrendingUp className="h-4 w-4" />
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-slate-900 block leading-tight">
                          {sw ? 'Jumla ya Mapato' : 'Total Revenue'}
                        </span>
                        <span className="text-xs text-slate-500">
                          {sw ? 'Mauzo na ankara zilizolipwa' : 'Paid sales & invoices'}
                        </span>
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
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 h-4 w-4 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between bg-slate-50 p-3 border border-slate-200 rounded-lg cursor-pointer hover:border-amber-300 transition-colors select-none">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 bg-amber-50 text-amber-600 rounded-md border border-amber-200">
                        <FileSpreadsheet className="h-4 w-4" />
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-slate-900 block leading-tight">
                          {sw ? 'Ankara Zinazosubiri' : 'Pending Invoices'}
                        </span>
                        <span className="text-xs text-slate-500">
                          {sw ? 'Zinazosubiri kulipwa' : 'Awaiting settlement'}
                        </span>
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
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 h-4 w-4 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between bg-slate-50 p-3 border border-slate-200 rounded-lg cursor-pointer hover:border-blue-300 transition-colors select-none">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 bg-blue-50 text-blue-600 rounded-md border border-blue-200">
                        <Users className="h-4 w-4" />
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-slate-900 block leading-tight">
                          {sw ? 'Wateja Waliosajiliwa' : 'Registered Customers'}
                        </span>
                        <span className="text-xs text-slate-500">
                          {sw ? 'Akaunti hai za CRM' : 'Active CRM accounts'}
                        </span>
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
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 h-4 w-4 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between bg-slate-50 p-3 border border-slate-200 rounded-lg cursor-pointer hover:border-red-300 transition-colors select-none">
                    <div className="flex items-center gap-2.5">
                      <div className="p-1.5 bg-red-50 text-red-600 rounded-md border border-red-200">
                        <AlertTriangle className="h-4 w-4" />
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-slate-900 block leading-tight">
                          {sw ? 'Tahadhari za Stoki' : 'Inventory Alerts'}
                        </span>
                        <span className="text-xs text-slate-500">
                          {sw ? 'Bidhaa chini ya kiwango cha chini' : 'Items at or below reorder limit'}
                        </span>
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
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 h-4 w-4 cursor-pointer"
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
                    <div className="absolute -top-3 left-4 px-2.5 py-0.5 rounded-md bg-slate-900 text-white text-xs font-bold uppercase tracking-wider shadow-sm flex items-center gap-1.5 z-30 pointer-events-none">
                      <Move className="h-3 w-3" />
                      <span>{sw ? 'Inahamishwa...' : 'Moving...'}</span>
                    </div>
                  )}
                  {isOver && (
                    <div className="absolute -top-3 left-4 px-2.5 py-0.5 rounded-md bg-emerald-600 text-white text-xs font-bold uppercase tracking-wider shadow-md flex items-center gap-1.5 z-40 pointer-events-none">
                      <ArrowDownUp className="h-3 w-3" />
                      <span>{sw ? 'Achia Hapa Kubadili' : 'Drop Here to Swap'}</span>
                    </div>
                  )}
                </>
              );

              const renderCardGrip = (cardId: string, isDragging: boolean) => (
                <div className="flex items-center gap-1">
                  <div className="flex items-center gap-0.5 bg-slate-50 border border-slate-200 rounded-md p-0.5 opacity-80 hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        moveKpiCard(cardId, 'left');
                      }}
                      disabled={visibleKpiIds.indexOf(cardId) === 0}
                      className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-25 transition-colors cursor-pointer disabled:cursor-not-allowed"
                      title={sw ? 'Sogeza kushoto' : 'Move card left'}
                      aria-label={sw ? 'Sogeza kadi kushoto' : 'Move KPI card left'}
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
                      className="p-1 text-slate-600 hover:text-slate-900 disabled:opacity-25 transition-colors cursor-pointer disabled:cursor-not-allowed"
                      title={sw ? 'Sogeza kulia' : 'Move card right'}
                      aria-label={sw ? 'Sogeza kadi kulia' : 'Move KPI card right'}
                    >
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>

                  <div
                    role="button"
                    tabIndex={0}
                    className={`kpi-grip-handle p-1.5 rounded-lg border transition-all cursor-grab active:cursor-grabbing ${
                      isDragging
                        ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                        : 'bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-900 border-slate-200'
                    }`}
                    title={sw ? 'Buruta au gusa kupanga upya' : 'Drag or tap to reorder on desktop or mobile'}
                    aria-label={sw ? 'Panga kadi upya' : 'Reorder KPI handle'}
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

              return (
                <div className="space-y-3">
                  {/* KPI Summary Cards Area Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
                        {sw ? 'Vipimo Muhimu vya Utendaji (KPI)' : 'Key Performance Indicators'}
                      </span>
                      <span className="hidden sm:inline text-xs text-slate-500">
                        {sw ? '· Buruta kadi kubadili mpangilio' : '· Drag cards to reorder'}
                      </span>
                    </div>
                  </div>

                  {draggedKpiId && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 flex items-center justify-between text-xs text-amber-900 animate-fade-in">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-sm bg-amber-600" />
                        <span className="font-semibold">
                          {sw
                            ? `Kupanga Upya: Buruta au gusa kadi nyingine kubadilishana na "${getKpiTitle(draggedKpiId)}"`
                            : `Reordering: Drag over or tap another card to swap positions with "${getKpiTitle(draggedKpiId)}"`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDraggedKpiId(null);
                          setDragOverKpiId(null);
                        }}
                        className="px-2.5 py-1 rounded-md bg-white border border-amber-200 text-amber-900 font-semibold hover:bg-amber-100 text-xs cursor-pointer shrink-0 transition-colors"
                      >
                        {sw ? 'Ghairi' : 'Cancel'}
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 select-none items-stretch">
                    {isDataLoading
                      ? Array.from({ length: 4 }).map((_, i) => (
                          <div
                            key={i}
                            className="relative bg-white p-4 border border-slate-200 rounded-xl flex items-center justify-between animate-pulse"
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
                      : visibleKpiIds.map((cardId, idx) => {
                          const isDragging = draggedKpiId === cardId;
                          const isOver = dragOverKpiId === cardId;
                          const tooltipAlignClass =
                            idx === 0
                              ? 'left-0'
                              : idx === visibleKpiIds.length - 1
                              ? 'right-0'
                              : 'left-0 sm:left-1/2 sm:-translate-x-1/2';

                          const dragProps = {
                            draggable: true,
                            onDragStart: (e: React.DragEvent) => handleDragStart(e, cardId),
                            onDragOver: (e: React.DragEvent) => handleDragOver(e, cardId),
                            onDrop: (e: React.DragEvent) => handleDrop(e, cardId),
                            onDragEnd: handleDragEnd
                          };

                          const cardStyle = `kpi-card p-4 sm:p-4.5 h-full flex flex-col justify-between gap-3 cursor-grab active:cursor-grabbing select-none relative group ${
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
                                  <div
                                    className={`hidden sm:block absolute bottom-full ${tooltipAlignClass} mb-2 w-64 max-w-[calc(100vw-2rem)] p-3.5 bg-slate-900/95 backdrop-blur-md text-white rounded-xl shadow-xl border border-slate-700/80 text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-30 pointer-events-none`}
                                  >
                                    <div className="flex items-center justify-between border-b border-white/15 pb-1.5 mb-2">
                                      <span className="font-bold text-white flex items-center gap-1.5">
                                        <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                                        {sw ? 'Mchanganuo wa Mapato' : 'Revenue Breakdown'}
                                      </span>
                                      <span className="text-xs text-emerald-300 font-mono font-semibold">
                                        {sw ? 'Muda Wote' : 'All-Time'}
                                      </span>
                                    </div>
                                    <div className="space-y-1.5 text-xs">
                                      <div className="flex justify-between text-slate-200">
                                        <span>{sw ? 'Mauzo Yaliyokamilika:' : 'Completed Sales:'}</span>
                                        <strong className="font-mono text-white">
                                          {totalSalesCount} {sw ? 'miamala' : 'tx'}
                                        </strong>
                                      </div>
                                      <div className="flex justify-between text-slate-200">
                                        <span>{sw ? 'Wastani wa Mauzo:' : 'Average Sale:'}</span>
                                        <strong className="font-mono text-white">
                                          TZS {avgTicketValue.toLocaleString()}
                                        </strong>
                                      </div>
                                      <div className="flex justify-between text-slate-200">
                                        <span>{sw ? 'Jumla ya Ankara:' : 'Total Invoices:'}</span>
                                        <strong className="font-mono text-white">
                                          {invoices.length} {sw ? 'rekodi' : 'records'}
                                        </strong>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="font-semibold text-xs text-slate-500 truncate">
                                        {sw ? 'Jumla ya Mapato' : 'Total Revenue'}
                                      </span>
                                      <Info className="h-3.5 w-3.5 text-slate-400 opacity-65 group-hover:opacity-100 transition-opacity shrink-0" />
                                    </div>
                                    {renderCardGrip(cardId, isDragging)}
                                  </div>

                                  <strong className="metric-number text-xl xl:text-[22px] text-slate-950 block leading-tight tracking-tight break-words">
                                    TZS {totalRevenueSum.toLocaleString()}
                                  </strong>

                                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
                                      <span className="font-semibold text-emerald-600">
                                        {sw ? `Mauzo ${totalSalesCount}` : `${totalSalesCount} sales`}
                                      </span>
                                      <span className="text-slate-300">·</span>
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          setActiveTab('accounting');
                                        }}
                                        className="font-semibold text-slate-700 hover:text-emerald-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <span>{sw ? 'Leja' : 'Ledger'}</span>
                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                    <div className="h-8 w-8 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center border border-emerald-200/80 shrink-0">
                                      <TrendingUp className="h-4 w-4" />
                                    </div>
                                  </div>
                                </div>
                              );
                            case 'pendingBills':
                              return (
                                <div key="pendingBills" {...cardProps}>
                                  {renderActiveFeedback(isDragging, isOver)}

                                  <div
                                    className={`hidden sm:block absolute bottom-full ${tooltipAlignClass} mb-2 w-64 max-w-[calc(100vw-2rem)] p-3.5 bg-slate-900/95 backdrop-blur-md text-white rounded-xl shadow-xl border border-slate-700/80 text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-30 pointer-events-none`}
                                  >
                                    <div className="flex items-center justify-between border-b border-white/15 pb-1.5 mb-2">
                                      <span className="font-bold text-white flex items-center gap-1.5">
                                        <FileSpreadsheet className="h-3.5 w-3.5 text-amber-400" />
                                        {sw ? 'Madeni Yanayodaiwa' : 'Accounts Receivable'}
                                      </span>
                                      <span className="text-xs text-amber-300 font-mono font-semibold">
                                        {sw ? 'Wazi' : 'Open'}
                                      </span>
                                    </div>
                                    <div className="space-y-1.5 text-xs">
                                      <div className="flex justify-between text-slate-200">
                                        <span>{sw ? 'Ankara Wazi:' : 'Open Invoices:'}</span>
                                        <strong className="font-mono text-white">
                                          {totalPendingBills} {sw ? 'bili' : 'bills'}
                                        </strong>
                                      </div>
                                      <div className="flex justify-between text-slate-200">
                                        <span>{sw ? 'Salio Linalodaiwa:' : 'Balance Due:'}</span>
                                        <strong className="font-mono text-white">
                                          TZS {pendingInvoicesTotal.toLocaleString()}
                                        </strong>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="font-semibold text-xs text-slate-500 truncate">
                                        {sw ? 'Ankara Zinazosubiri' : 'Pending Invoices'}
                                      </span>
                                      <Info className="h-3.5 w-3.5 text-slate-400 opacity-65 group-hover:opacity-100 transition-opacity shrink-0" />
                                    </div>
                                    {renderCardGrip(cardId, isDragging)}
                                  </div>

                                  <strong className="metric-number text-xl xl:text-[22px] text-slate-950 block leading-tight tracking-tight">
                                    {totalPendingBills} {sw ? 'Ankara' : totalPendingBills === 1 ? 'Invoice' : 'Invoices'}
                                  </strong>

                                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
                                      <span
                                        className={`font-mono font-semibold ${
                                          totalPendingBills > 0 ? 'text-amber-600' : 'text-emerald-600'
                                        }`}
                                      >
                                        TZS {pendingInvoicesTotal.toLocaleString()}
                                      </span>
                                      <span className="text-slate-300">·</span>
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          setActiveTab('invoices');
                                        }}
                                        className="font-semibold text-slate-700 hover:text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <span>{sw ? 'Ankara' : 'Invoices'}</span>
                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                    <div
                                      className={`h-8 w-8 rounded-lg flex items-center justify-center border shrink-0 ${
                                        totalPendingBills > 0
                                          ? 'bg-amber-50 text-amber-600 border-amber-200/80'
                                          : 'bg-emerald-50 text-emerald-600 border-emerald-200/80'
                                      }`}
                                    >
                                      <FileSpreadsheet className="h-4 w-4" />
                                    </div>
                                  </div>
                                </div>
                              );
                            case 'registeredCustomers':
                              return (
                                <div key="registeredCustomers" {...cardProps}>
                                  {renderActiveFeedback(isDragging, isOver)}

                                  <div
                                    className={`hidden sm:block absolute bottom-full ${tooltipAlignClass} mb-2 w-64 max-w-[calc(100vw-2rem)] p-3.5 bg-slate-900/95 backdrop-blur-md text-white rounded-xl shadow-xl border border-slate-700/80 text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-30 pointer-events-none`}
                                  >
                                    <div className="flex items-center justify-between border-b border-white/15 pb-1.5 mb-2">
                                      <span className="font-bold text-white flex items-center gap-1.5">
                                        <Users className="h-3.5 w-3.5 text-blue-400" />
                                        {sw ? 'Muhtasari wa Wateja' : 'Customer Summary'}
                                      </span>
                                      <span className="text-xs text-blue-300 font-mono font-semibold">CRM</span>
                                    </div>
                                    <div className="space-y-1.5 text-xs">
                                      <div className="flex justify-between text-slate-200">
                                        <span>{sw ? 'Wote Waliosajiliwa:' : 'Total Registered:'}</span>
                                        <strong className="font-mono text-white">
                                          {totalRegisteredClients} {sw ? 'akaunti' : 'accounts'}
                                        </strong>
                                      </div>
                                      <div className="flex justify-between text-slate-200">
                                        <span>{sw ? 'Wanunuzi Hai:' : 'Active Buyers:'}</span>
                                        <strong className="font-mono text-white">
                                          {activeCustomersCount} {sw ? 'wateja' : 'customers'}
                                        </strong>
                                      </div>
                                      <div className="flex justify-between text-slate-200">
                                        <span>{sw ? 'Wastani / Mteja:' : 'Avg Revenue / Client:'}</span>
                                        <strong className="font-mono text-white">
                                          TZS {avgRevenuePerCustomer.toLocaleString()}
                                        </strong>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="font-semibold text-[11px] xl:text-xs text-slate-500 leading-snug">
                                        {sw ? 'Wateja Waliosajiliwa' : 'Registered Customers'}
                                      </span>
                                      <Info className="h-3.5 w-3.5 text-slate-400 opacity-65 group-hover:opacity-100 transition-opacity shrink-0" />
                                    </div>
                                    {renderCardGrip(cardId, isDragging)}
                                  </div>

                                  <strong className="metric-number text-xl xl:text-[22px] text-slate-950 block leading-tight tracking-tight">
                                    {totalRegisteredClients.toLocaleString()}
                                  </strong>

                                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
                                      <span className="font-medium text-slate-500">
                                        {sw ? 'Akaunti za wateja' : 'Customer accounts'}
                                      </span>
                                      <span className="text-slate-300">·</span>
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          setActiveTab('crm');
                                        }}
                                        className="font-semibold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <span>{sw ? 'Fungua CRM' : 'View CRM'}</span>
                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                    <div className="h-8 w-8 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center border border-blue-200/80 shrink-0">
                                      <Users className="h-4 w-4" />
                                    </div>
                                  </div>
                                </div>
                              );
                            case 'stockAlerts':
                              return (
                                <div key="stockAlerts" {...cardProps}>
                                  {renderActiveFeedback(isDragging, isOver)}

                                  <div
                                    className={`hidden sm:block absolute bottom-full ${tooltipAlignClass} mb-2 w-64 max-w-[calc(100vw-2rem)] p-3.5 bg-slate-900/95 backdrop-blur-md text-white rounded-xl shadow-xl border border-slate-700/80 text-xs opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-30 pointer-events-none`}
                                  >
                                    <div className="flex items-center justify-between border-b border-white/15 pb-1.5 mb-2">
                                      <span className="font-bold text-white flex items-center gap-1.5">
                                        <AlertTriangle className="h-3.5 w-3.5 text-red-400" />
                                        {sw ? 'Afya ya Stoki' : 'Inventory Health'}
                                      </span>
                                      <span className={`text-xs font-mono font-semibold ${lowStockCount > 0 ? 'text-red-300' : 'text-emerald-300'}`}>
                                        {lowStockCount > 0
                                          ? sw
                                            ? 'Inahitaji Hatua'
                                            : 'Action Needed'
                                          : sw
                                          ? 'Iko Sawa'
                                          : 'Healthy'}
                                      </span>
                                    </div>
                                    <div className="space-y-1.5 text-xs">
                                      <div className="flex justify-between text-slate-200">
                                        <span>{sw ? 'Chini ya Kiwango:' : 'At / Below Reorder:'}</span>
                                        <strong className="font-mono text-white">{lowStockCount} SKUs</strong>
                                      </div>
                                      <div className="flex justify-between text-slate-200">
                                        <span>{sw ? 'Zimeisha Kabisa (0):' : 'Out of Stock (0):'}</span>
                                        <strong className="font-mono text-white">
                                          {zeroStockCount} {sw ? 'bidhaa' : 'items'}
                                        </strong>
                                      </div>
                                      <div className="flex justify-between text-slate-200">
                                        <span>{sw ? 'Bidhaa Zote Katalogi:' : 'Catalog Products:'}</span>
                                        <strong className="font-mono text-white">
                                          {products.length} {sw ? 'bidhaa' : 'items'}
                                        </strong>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <span className="font-semibold text-xs text-slate-500 truncate">
                                        {sw ? 'Tahadhari za Stoki' : 'Inventory Alerts'}
                                      </span>
                                      <Info className="h-3.5 w-3.5 text-slate-400 opacity-65 group-hover:opacity-100 transition-opacity shrink-0" />
                                    </div>
                                    {renderCardGrip(cardId, isDragging)}
                                  </div>

                                  <strong className="metric-number text-xl xl:text-[22px] text-slate-950 block leading-tight tracking-tight">
                                    {lowStockCount} {sw ? 'Bidhaa' : lowStockCount === 1 ? 'Item' : 'Items'}
                                  </strong>

                                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs min-w-0">
                                      <span
                                        className={`font-semibold ${
                                          lowStockCount > 0 ? 'text-red-600' : 'text-emerald-600'
                                        }`}
                                      >
                                        {lowStockCount > 0
                                          ? sw
                                            ? 'Inahitaji kuongeza mzigo'
                                            : 'Requires restock'
                                          : sw
                                          ? 'Stoki iko sawa'
                                          : 'Stock levels healthy'}
                                      </span>
                                      <span className="text-slate-300">·</span>
                                      <button
                                        type="button"
                                        onClick={e => {
                                          e.stopPropagation();
                                          setActiveTab('inventory');
                                        }}
                                        className="font-semibold text-slate-700 hover:text-blue-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                                      >
                                        <span>{sw ? 'Stoki' : 'Inventory'}</span>
                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                    <div
                                      className={`h-8 w-8 rounded-lg flex items-center justify-center border shrink-0 ${
                                        lowStockCount > 0
                                          ? 'bg-red-50 text-red-600 border-red-200/80'
                                          : 'bg-emerald-50 text-emerald-600 border-emerald-200/80'
                                      }`}
                                    >
                                      <AlertTriangle className="h-4 w-4" />
                                    </div>
                                  </div>
                                </div>
                              );
                            default:
                              return null;
                          }
                        })}
                    {!isDataLoading && visibleKpiIds.length === 0 && (
                      <div className="col-span-1 sm:col-span-2 lg:col-span-4 p-8 bg-white border border-slate-200 rounded-xl text-center text-slate-600 flex flex-col items-center justify-center py-10 w-full">
                        <EyeOff className="h-7 w-7 text-slate-400 mb-2" />
                        <strong className="text-sm font-bold text-slate-900 mb-1">
                          {sw ? 'Kadi Zote za Muhtasari Zimefichwa' : 'All Summary Cards Are Hidden'}
                        </strong>
                        <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                          {sw
                            ? 'Fungua "Panga Kadi" hapo juu ili kuwasha tena kadi zako za dashibodi.'
                            : 'Open "Customize Cards" above to re-enable your dashboard summary metrics.'}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Middle Row: 5-Day Financial Trend Chart & Data/Asset Import Hub */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-7 flex flex-col">
                {(() => {
                  const chartData = getLastFiveDaysMetrics();
                  const maxVal = Math.max(...chartData.map(d => Math.max(d.sales, d.expenses)), 100000);
                  return (
                    <div className="widget-card p-4 sm:p-5 space-y-4 h-full flex flex-col justify-between">
                      <div className="flex flex-wrap justify-between items-center border-b border-slate-100 pb-3 gap-2">
                        <div>
                          <h2 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                            <TrendingUp className="h-4 w-4 text-emerald-600" />
                            <span>
                              {sw
                                ? 'Mwenendo wa Fedha wa Siku 5 (Mauzo dhidi ya Matumizi)'
                                : '5-Day Financial Trend (Sales vs. Expenses)'}
                            </span>
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {sw
                              ? 'Ulinganisho wa mapato na matumizi ya kila siku kwa TZS'
                              : 'Daily revenue and expenditure comparison in TZS'}
                          </p>
                        </div>
                        <div className="flex items-center gap-4 text-xs font-semibold">
                          <span className="flex items-center gap-1.5 text-slate-700">
                            <span className="w-2.5 h-2.5 bg-emerald-500 rounded-xs" />
                            <span>{sw ? 'Mapato ya Mauzo' : 'Sales Revenue'}</span>
                          </span>
                          <span className="flex items-center gap-1.5 text-slate-700">
                            <span className="w-2.5 h-2.5 bg-rose-500 rounded-xs" />
                            <span>{sw ? 'Matumizi' : 'Operating Expenses'}</span>
                          </span>
                        </div>
                      </div>

                      {transactions.length === 0 ? (
                        <div className="py-10 text-center text-slate-500 my-auto space-y-3">
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-slate-800">
                              {sw ? 'Hakuna miamala iliyorekodiwa bado' : 'No transaction data recorded yet'}
                            </p>
                            <p className="text-xs text-slate-500 max-w-sm mx-auto">
                              {sw
                                ? 'Kamilisha mauzo kwenye POS au rekodi manunuzi kuona mwenendo wa siku 5.'
                                : 'Complete a sale in Point of Sale or record a purchase order to view your 5-day financial trend.'}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveTab('pos')}
                              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer transition-colors"
                            >
                              {sw ? 'Anza Mauzo (POS)' : 'Start a Sale'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('inventory')}
                              className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs cursor-pointer transition-colors"
                            >
                              {sw ? 'Ongeza Bidhaa' : 'Add Product'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="pt-4 pb-2">
                          <div className="relative h-52 flex items-end justify-between gap-2 sm:gap-4 border-b border-l border-slate-200 px-3 sm:px-4 pb-1">
                            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-60 pr-4">
                              <div className="border-b border-slate-100 h-0" />
                              <div className="border-b border-slate-100 h-0" />
                              <div className="border-b border-slate-100 h-0" />
                              <div className="h-0" />
                            </div>

                            {chartData.map((day, dIdx) => {
                              const salesPercent = (day.sales / maxVal) * 100;
                              const expensesPercent = (day.expenses / maxVal) * 100;
                              const barTooltipAlign =
                                dIdx === 0
                                  ? 'left-0'
                                  : dIdx === chartData.length - 1
                                  ? 'right-0'
                                  : 'left-1/2 -translate-x-1/2';

                              return (
                                <div
                                  key={dIdx}
                                  className="flex-1 flex flex-col items-center justify-end h-full relative group"
                                >
                                  {/* Bar Hover Tooltip */}
                                  <div
                                    className={`hidden sm:flex absolute -top-28 ${barTooltipAlign} opacity-0 group-hover:opacity-100 group-hover:-translate-y-1 transition-all duration-200 bg-slate-900 text-white p-3 rounded-xl shadow-xl text-xs z-30 pointer-events-none flex-col gap-1 border border-slate-700 w-52`}
                                  >
                                    <div className="flex items-center justify-between border-b border-white/15 pb-1 mb-0.5">
                                      <span className="font-bold text-white">{day.label}</span>
                                      <span className={`text-xs font-mono ${day.sales >= day.expenses ? 'text-emerald-300' : 'text-rose-300'}`}>
                                        {day.sales >= day.expenses
                                          ? sw
                                            ? 'Faida'
                                            : 'Net Surplus'
                                          : sw
                                          ? 'Hasara'
                                          : 'Net Deficit'}
                                      </span>
                                    </div>
                                    <div className="flex justify-between items-center text-emerald-300 font-mono font-semibold">
                                      <span>{sw ? 'Mauzo:' : 'Sales:'}</span>
                                      <span>TZS {day.sales.toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-rose-300 font-mono font-semibold">
                                      <span>{sw ? 'Matumizi:' : 'Expenses:'}</span>
                                      <span>TZS {day.expenses.toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center pt-1 border-t border-white/15 font-mono font-bold text-white">
                                      <span>{sw ? 'Halisi:' : 'Net:'}</span>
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

                                  <span className="text-xs text-slate-600 font-medium mt-2 truncate max-w-full">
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

              <div className="lg:col-span-5 flex flex-col">
                <QuickUploadHub
                  language={language}
                  userEmail={currentUser.email}
                  currentBranch={currentBranch}
                  onRefreshData={loadData}
                />
              </div>
            </div>

            {/* Bottom Row: Recent General Ledger Transactions & Inventory Stock Alerts */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Recent Ledger Transactions - Col 8 */}
              <div className="lg:col-span-8 widget-card p-4 sm:p-5 space-y-3.5 flex flex-col">
                <div className="border-b border-slate-100 pb-3 flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h2 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-blue-600" />
                      <span>{sw ? 'Miamala ya Hivi Karibuni (Leja Kuu)' : 'Recent General Ledger Transactions'}</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {sw
                        ? 'Risiti za mauzo, malipo ya ankara, na matumizi ya karibuni'
                        : 'Latest recorded sales receipts, invoice payments, and expenses'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <ExportButton
                      onExportPDF={() => exportLedgerToPDF(transactions, language)}
                      onExportCSV={() => exportLedgerToCSV(transactions, language)}
                      language={language}
                      label={sw ? 'Pakua Leja' : 'Export Ledger'}
                    />
                    <button
                      onClick={() => {
                        setIsDataLoading(true);
                        loadData();
                        setTimeout(() => setIsDataLoading(false), 350);
                      }}
                      className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-200 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50"
                      title={sw ? 'Onyesha upya taarifa za leja' : 'Refresh Ledger Data'}
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isDataLoading ? 'animate-spin text-blue-600' : 'text-slate-600'}`} />
                      <span>{isDataLoading ? (sw ? 'Inapakia...' : 'Refreshing...') : sw ? 'Onyesha Upya' : 'Refresh'}</span>
                    </button>
                  </div>
                </div>

                {isDataLoading ? (
                  <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div
                        key={i}
                        className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between animate-pulse"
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
                  <div className="text-center py-8 my-auto space-y-3">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-800">
                        {sw ? 'Hakuna miamala ya leja bado' : 'No ledger transactions recorded yet'}
                      </p>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        {sw
                          ? 'Miamala itaonekana hapa moja kwa moja unapouza kwenye POS, kulipa ankara au kuingiza manunuzi.'
                          : 'Transactions appear automatically when you process sales in Point of Sale, collect invoice payments, or receive purchase orders.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('pos')}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer transition-colors"
                    >
                      {sw ? 'Fungua Mauzo (POS)' : 'Open Point of Sale'}
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto pr-1 custom-scrollbar">
                    {transactions.slice(0, 10).map(tx => (
                      <div
                        key={tx.id}
                        className="py-3 px-2.5 -mx-1 rounded-lg hover:bg-slate-50/90 flex items-center justify-between transition-colors text-xs gap-3"
                      >
                        <div className="min-w-0">
                          <strong className="text-slate-900 font-semibold block truncate text-[13px]">
                            {tx.description || tx.categoryId}
                          </strong>
                          <span className="text-[11px] text-slate-500 font-mono block mt-0.5">
                            {tx.date} · {tx.paymentMethod || (sw ? 'Taslimu' : 'Cash')} · {sw ? 'Tawi:' : 'Branch:'}{' '}
                            {tx.branchId === 'branch-main' ? (sw ? 'Tawi Kuu' : 'HQ / Main') : tx.branchId}
                          </span>
                        </div>

                        <strong
                          className={`font-mono font-bold whitespace-nowrap text-[13px] shrink-0 ${
                            tx.type === 'Sale' ? 'text-emerald-600' : 'text-rose-600'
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
              <div className="lg:col-span-4 flex flex-col">
                <div className="widget-card p-4 sm:p-5 space-y-3.5 h-full flex flex-col">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="font-bold text-sm text-slate-900">
                        {sw ? 'Viwango vya Stoki ya Tawi' : 'Branch Stock Levels'}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {sw ? 'Idadi iliyopo na viwango vya kuagiza tena' : 'Current availability & reorder thresholds'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('inventory')}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-blue-600 cursor-pointer transition-colors"
                    >
                      {sw ? 'Dhibiti' : 'Manage'}
                    </button>
                  </div>

                  {products.length === 0 ? (
                    <div className="text-center py-8 my-auto space-y-3">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-800">
                          {sw ? 'Hakuna bidhaa kwenye katalogi' : 'No products in catalog'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {sw
                            ? 'Ongeza bidhaa kwenye Stoki & Uhamisho au pakia faili la CSV.'
                            : 'Add products in Inventory & Transfers or import a CSV spreadsheet.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('inventory')}
                        className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer transition-colors"
                      >
                        {sw ? 'Ongeza Bidhaa ya Kwanza' : 'Add First Product'}
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-[360px] overflow-y-auto pr-1 custom-scrollbar">
                      {products.map(p => {
                        const bQty = p.branchStock[currentBranch] ?? p.quantity ?? 0;
                        const isWarning = bQty <= p.reorderLevel;
                        return (
                          <div
                            key={p.id}
                            className="py-2.5 px-2 -mx-1 rounded-lg hover:bg-slate-50/90 flex justify-between items-center gap-2.5 transition-colors"
                          >
                            <div className="flex-1 min-w-0">
                              <span className="font-semibold text-slate-900 block truncate text-[13px]">{p.name}</span>
                              <span className="text-[11px] font-mono text-slate-500 block mt-0.5">
                                SKU: {p.sku} · {sw ? 'Kikomo' : 'Reorder at'} {p.reorderLevel} {p.unit || 'pcs'}
                              </span>
                            </div>

                            <span
                              className={`font-mono font-bold text-xs px-2.5 py-1 rounded-lg whitespace-nowrap border shrink-0 ${
                                bQty <= 0
                                  ? 'bg-red-50 text-red-700 border-red-200/80'
                                  : isWarning
                                    ? 'bg-amber-50 text-amber-700 border-amber-200/80'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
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
    const map: Record<string, { category: string; label: string }> = sw
      ? {
          dashboard: { category: 'Mauzo & Biashara', label: 'Dashibodi' },
          pos: { category: 'Mauzo & Biashara', label: 'Sehemu ya Mauzo (POS)' },
          prices: { category: 'Mauzo & Biashara', label: 'Orodha ya Bei' },
          invoices: { category: 'Mauzo & Biashara', label: 'Ankara & Malipo' },
          documents: { category: 'Mauzo & Biashara', label: 'Kituo cha Nyaraka' },
          ecommerce: { category: 'Mauzo & Biashara', label: 'Duka la Mtandaoni' },
          inventory: { category: 'Stoki & Mahusiano', label: 'Stoki & Uhamisho' },
          crm: { category: 'Stoki & Mahusiano', label: 'Wateja & CRM' },
          suppliers: { category: 'Stoki & Mahusiano', label: 'Wasambazaji & Wafanyakazi' },
          accounting: { category: 'Fedha & Utawala', label: 'Ripoti & Uhasibu' },
          aiAssistant: { category: 'Fedha & Utawala', label: 'Uchambuzi wa Biashara' },
          settings: { category: 'Fedha & Utawala', label: 'Mipangilio & Kumbukumbu' },
          backup: { category: 'Fedha & Utawala', label: 'Nakala & Backup' }
        }
      : {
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

    return map[tab] || { category: sw ? 'Eneo la Kazi' : 'Workspace', label: sw ? 'Dashibodi' : 'Dashboard' };
  };

  const currentBreadcrumb = getBreadcrumbInfo(activeTab);

  if (publicStoreId) {
    return (
      <PublicStorefront
        storeId={publicStoreId}
        language={language}
        onExitPublicStore={() => {
          try {
            window.history.replaceState({}, '', window.location.pathname || '/');
          } catch {
            // ignore history errors
          }
          setPublicStoreId('');
        }}
      />
    );
  }

  if (showPromoPosters) {
    return (
      <PromoPosterStudio
        language={language}
        onExit={() => {
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete('posters');
            url.searchParams.delete('promo');
            window.history.replaceState({}, '', `${url.pathname}${url.search}`);
          } catch {
            // ignore history errors
          }
          setShowPromoPosters(false);
        }}
      />
    );
  }

  return verifyType ? (
    <div className="min-h-screen bg-slate-900 border-t-4 border-slate-700 flex flex-col items-center justify-center p-4 font-sans text-xs">
      <div className="max-w-md w-full bg-slate-950 rounded-2xl border border-slate-800 p-6 space-y-5 shadow-2xl relative text-slate-200">
        <div className="mx-auto h-12 w-12 rounded-xl bg-white/10 text-white flex items-center justify-center">
          <CheckCircle2 className="h-7 w-7" />
        </div>

        <div className="text-center space-y-1">
          <h1 className="text-sm font-bold text-white uppercase tracking-wider">
            {sw ? 'Rekodi ya Uhakiki wa Nyaraka' : 'Document Verification Record'}
          </h1>
          <p className="text-[11px] text-slate-200 font-semibold uppercase tracking-wider flex items-center gap-1.5 justify-center">
            <span className="h-2 w-2 rounded-sm bg-white" />
            <span>{sw ? 'Imethibitishwa & Halisi' : 'Verified & Authentic'}</span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 border-b border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setVerifyPlainTextMode(false)}
            className={`py-1.5 rounded-lg font-semibold text-xs transition-all cursor-pointer ${
              !verifyPlainTextMode
                ? 'bg-white text-slate-900 shadow'
                : 'bg-slate-900 text-slate-400 hover:text-slate-300'
            }`}
          >
            {sw ? 'Mwonekano wa Jedwali' : 'Structured View'}
          </button>
          <button
            type="button"
            onClick={() => setVerifyPlainTextMode(true)}
            className={`py-1.5 rounded-lg font-semibold text-xs transition-all cursor-pointer ${
              verifyPlainTextMode
                ? 'bg-white text-slate-900 shadow'
                : 'bg-slate-900 text-slate-400 hover:text-slate-300'
            }`}
          >
            {sw ? 'Muhtasari wa Maandishi' : 'Plain Text Summary'}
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
                    ? sw
                      ? 'Risiti ya Mauzo (POS)'
                      : 'POS Sales Receipt'
                    : verifyType === 'invoice'
                      ? sw
                        ? 'Ankara ya Kibiashara'
                        : 'Commercial Invoice'
                      : verifyType === 'quotation'
                        ? sw
                          ? 'Nukuu ya Bei (Proforma)'
                          : 'Proforma Quotation'
                        : verifyType === 'product'
                          ? sw
                            ? 'Rekodi Halisi ya Bidhaa'
                            : 'Verified Product Record'
                          : verifyType === 'backupReport'
                            ? sw
                              ? 'Nakala ya Ukaguzi wa Mfumo'
                              : 'System Audit Backup'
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
                      ? sw
                        ? 'Namba ya Nukuu'
                        : 'Quotation No'
                      : verifyType === 'receipt'
                        ? sw
                          ? 'Namba ya Risiti'
                          : 'Receipt No'
                        : sw
                        ? 'Namba ya Ankara / Kumbukumbu'
                        : 'Invoice / Reference'}
                </span>
                <span className="font-bold text-white text-right select-all">{verifyRef}</span>
              </div>
            )}

            {verifyExtra.barcode && verifyExtra.barcode !== verifyRef && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">{sw ? 'Msimbo (Barcode)' : 'Barcode'}</span>
                <span className="font-bold text-white text-right select-all">{verifyExtra.barcode}</span>
              </div>
            )}

            {verifyId && verifyId !== verifyRef && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">{sw ? 'Kitambulisho cha Nyaraka' : 'Document ID'}</span>
                <span className="font-bold text-white text-right font-mono text-[11px] truncate max-w-[180px]">
                  {verifyId}
                </span>
              </div>
            )}

            {verifyClient && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">
                  {verifyType === 'product'
                    ? sw
                      ? 'Jina la Bidhaa'
                      : 'Product Name'
                    : sw
                    ? 'Mteja'
                    : 'Customer / Client'}
                </span>
                <span className="font-bold text-slate-200 text-right">
                  {decodeURIComponent(verifyClient)}
                  {verifyExtra.phone && verifyExtra.phone !== 'N/A' ? ` (${verifyExtra.phone})` : ''}
                </span>
              </div>
            )}

            {verifyAmount && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">
                  {verifyType === 'product'
                    ? sw
                      ? 'Bei ya Reja Reja'
                      : 'Retail Price'
                    : sw
                    ? 'Jumla ya Kiasi'
                    : 'Total Amount'}
                </span>
                <span className="font-bold text-white text-right">
                  TZS {Number(verifyAmount).toLocaleString()}
                </span>
              </div>
            )}

            {verifyExtra.wholesale && verifyType === 'product' && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">{sw ? 'Bei ya Jumla' : 'Wholesale Price'}</span>
                <span className="font-bold text-slate-200 text-right">
                  TZS {Number(verifyExtra.wholesale).toLocaleString()}
                </span>
              </div>
            )}

            {verifyExtra.stock && verifyType === 'product' && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">{sw ? 'Stoki Iliyopo' : 'Available Stock'}</span>
                <span className="font-bold text-white text-right">{verifyExtra.stock}</span>
              </div>
            )}

            {verifyExtra.paid !== undefined && verifyType === 'invoice' && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">
                  {sw ? 'Imelipwa / Salio' : 'Paid / Balance Due'}
                </span>
                <span className="font-bold text-white text-right">
                  TZS {Number(verifyExtra.paid).toLocaleString()} / TZS {Number(verifyExtra.balance || 0).toLocaleString()}
                </span>
              </div>
            )}

            {(verifyExtra.status || verifyExtra.method || verifyExtra.tier) && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">
                  {verifyType === 'quotation'
                    ? sw
                      ? 'Daraja la Bei'
                      : 'Pricing Tier'
                    : sw
                    ? 'Hali ya Malipo'
                    : 'Payment Status'}
                </span>
                <span className="font-bold text-white text-right uppercase">
                  {verifyExtra.tier || `${verifyExtra.status || (sw ? 'IMEHAKIKIWA' : 'VERIFIED')}${verifyExtra.method ? ` (${verifyExtra.method})` : ''}`}
                </span>
              </div>
            )}

            {verifyExtra.cashier && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">{sw ? 'Aliyehudumia' : 'Served / Prepared By'}</span>
                <span className="font-bold text-white text-right">{verifyExtra.cashier}</span>
              </div>
            )}

            {verifySales && (
              <div className="flex justify-between border-b border-slate-800/40 pb-1.5">
                <span className="text-slate-400 font-medium">{sw ? 'Mapato ya Wiki' : 'Weekly Revenue'}</span>
                <span className="font-bold text-white text-right">
                  TZS {Number(verifySales).toLocaleString()}
                </span>
              </div>
            )}

            {(verifyItems || verifyExtra.itemsList) && (
              <div className="border-b border-slate-800/40 pb-1.5 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400 font-medium">{sw ? 'Idadi ya Bidhaa' : 'Items Count'}</span>
                  <span className="font-bold text-white text-right">
                    {verifyItems || '1'} {sw ? 'Bidhaa' : 'Item(s)'}
                  </span>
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
                  {verifyType === 'product'
                    ? sw
                      ? 'Kundi'
                      : 'Category'
                    : sw
                    ? 'Tarehe ya Kutolewa'
                    : 'Issue Date'}
                </span>
                <span className="font-bold text-slate-200 text-right">
                  {decodeURIComponent(verifyDate)}
                  {verifyExtra.dueDate ? ` (${sw ? 'Mwisho' : 'Due'}: ${verifyExtra.dueDate})` : ''}
                </span>
              </div>
            )}

            <div className="flex justify-between pt-1">
              <span className="text-slate-400 font-medium">{sw ? 'Hali ya Uhakiki' : 'Verification Status'}</span>
              <span className="font-bold text-white text-right uppercase">
                {sw ? 'IMETHIBITISHWA & HALISI' : 'VERIFIED & AUTHENTIC'}
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <pre className="p-3.5 bg-slate-900 border border-slate-800 rounded-xl font-mono text-xs leading-relaxed text-slate-100 select-all overflow-x-auto whitespace-pre">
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
              {sw
                ? 'Chagua maandishi hapo juu kunakili muhtasari wa uhakiki.'
                : 'Select the text block above to copy the plain-text verification summary.'}
            </p>
          </div>
        )}

        <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-slate-400 text-[11px] leading-relaxed">
          <strong className="text-slate-200 block mb-0.5">
            {sw ? 'Rekodi ya Uhakiki wa Kidijitali' : 'Digital Verification Record'}
          </strong>
          {sw
            ? 'Rekodi hii inathibitisha kuwa nyaraka au lebo ya bidhaa ilitolewa rasmi na Duka OS Enterprise Suite — Imewezeshwa na DEV TEK INNOVATION.'
            : 'This record confirms the document or product label was generated by Duka OS Enterprise Suite — Powered by DEV TEK INNOVATION.'}
        </div>

        <div className="flex flex-col items-center gap-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => setUniversalVerifierOpen(true)}
              className="px-4 py-2.5 bg-white hover:bg-slate-200 text-slate-900 font-semibold rounded-xl text-xs cursor-pointer transition-colors flex items-center gap-1.5"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{sw ? 'Hakiki QR / Risiti Nyingine' : 'Verify Another QR / Receipt'}</span>
            </button>
            <button
              onClick={() => {
                window.location.href = window.location.origin;
              }}
              className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold rounded-xl text-xs cursor-pointer transition-colors"
            >
              {sw ? 'Rudi Kwenye Mfumo wa Duka OS' : 'Return to Duka OS Workspace'}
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
        language={language}
      />
    </div>
  ) : (
    <div className="min-h-screen bg-[#f4f6f9] text-slate-900 flex flex-col md:flex-row overflow-x-hidden">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleSelectTab}
        language={language}
        setLanguage={handleLanguageChange}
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
      <main className="flex-1 min-w-0 overflow-x-hidden transition-all duration-200 pt-16 md:pt-4 px-3 sm:px-5 lg:px-7 pb-8">
        <div className="w-full max-w-[1440px] mx-auto space-y-4">
          {/* Top Workspace Glass Header */}
          <header className="duka-glass-bar rounded-2xl px-3.5 sm:px-4.5 py-2.5 space-y-2.5">
            {/* Row 1: Breadcrumbs + Primary Workspace Utilities */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0 text-xs">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('dashboard')}
                  className="flex items-center gap-1.5 hover:text-emerald-700 transition-colors cursor-pointer text-slate-800 font-bold shrink-0"
                  title={sw ? 'Rudi Dashibodi' : 'Return to Dashboard'}
                >
                  <Home className="h-3.5 w-3.5 text-slate-500" />
                  <span className="truncate max-w-[140px] sm:max-w-[220px]">{profile?.name || 'Duka OS'}</span>
                </button>
                <ChevronRight className="h-3.5 w-3.5 text-slate-300 hidden sm:inline shrink-0" />
                <span className="text-slate-500 truncate hidden sm:inline max-w-[160px]">
                  {currentBreadcrumb.category}
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                <span className="font-semibold text-slate-900 bg-slate-100/80 px-2.5 py-0.5 rounded-lg border border-slate-200/80 text-xs truncate max-w-[160px] sm:max-w-none">
                  {currentBreadcrumb.label}
                </span>
              </div>

              {activeTab === 'dashboard' && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {/* Quick Command Search */}
                  <button
                    type="button"
                    onClick={() => setCommandPaletteOpen(true)}
                    className="h-8 px-2.5 rounded-xl bg-white/90 hover:bg-white border border-slate-200/90 text-slate-700 font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                    title={sw ? 'Fungua Utafutaji wa Haraka (Ctrl+K)' : 'Open Command Search (Ctrl+K)'}
                  >
                    <Search className="h-3.5 w-3.5 text-slate-400" />
                    <span className="hidden sm:inline">{sw ? 'Tafuta' : 'Search'}</span>
                    <kbd className="text-[10.5px] font-mono bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200/80 text-slate-500">
                      ⌘K
                    </kbd>
                  </button>

                  {/* Hakiki QR Primary Emerald Button */}
                  <button
                    type="button"
                    onClick={() => setUniversalVerifierOpen(true)}
                    className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{sw ? 'Hakiki QR' : 'Verify QR'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Row 2: Context & Utility Strip (Dashboard only) */}
            {activeTab === 'dashboard' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
              {/* Left: Language, Plan, Branch & Role Context */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
                {/* Language Switcher */}
                <div
                  className="flex items-center rounded-lg border border-slate-200/90 bg-slate-100/70 p-0.5 font-bold shrink-0"
                  role="group"
                  aria-label={sw ? 'Chagua Lugha' : 'Select Language'}
                >
                  <button
                    type="button"
                    onClick={() => handleLanguageChange('SW')}
                    className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer text-[11px] ${
                      sw ? 'bg-white text-slate-950 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    SW
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLanguageChange('EN')}
                    className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer text-[11px] ${
                      !sw ? 'bg-white text-slate-950 shadow-2xs' : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    EN
                  </button>
                </div>

                {/* Active License / Package */}
                <button
                  type="button"
                  onClick={() => {
                    setLockedFeaturePrompt(null);
                    setSubscriptionModalOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-blue-50/90 hover:bg-blue-100/90 border border-blue-200/80 text-blue-700 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="h-3.5 w-3.5 text-blue-600" />
                  <span>
                    {activeLicense.isTrial
                      ? sw
                        ? 'Majaribio Bure'
                        : 'Free Trial'
                      : sw
                      ? `Kifurushi cha ${activeLicense.tier}`
                      : `${activeLicense.tier} Plan`}
                  </span>
                  {activeLicense.expiresAt !== 'LIFETIME' && (
                    <LiveLicenseCountdown license={activeLicense} language={language} variant="badge" />
                  )}
                </button>

                <span className="hidden md:inline-block w-px h-4 bg-slate-200" aria-hidden="true" />

                {/* Active Branch */}
                <div className="text-slate-600 font-medium flex items-center gap-1.5 whitespace-nowrap">
                  <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span className="truncate max-w-[160px] text-slate-700">{activeBranchName}</span>
                </div>

                <span className="hidden md:inline-block w-px h-4 bg-slate-200" aria-hidden="true" />

                {/* Active Role */}
                <div className="text-slate-600 font-medium flex items-center gap-1.5 whitespace-nowrap">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span className="text-slate-700">{currentUser.role}</span>
                </div>
              </div>

              {/* Right: Connection, Cloud & Compact Utilities */}
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {/* Combined Online Status + Manual Sync */}
                <div className="flex items-center rounded-lg border border-slate-200/90 bg-white overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowCloudModal(true)}
                    className="h-8 px-2.5 hover:bg-slate-50 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                    title={sw ? 'Hali ya Mtandao & Cloud' : 'Connection & Cloud Status'}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    <span className={isOnline ? 'text-emerald-700' : 'text-amber-700'}>
                      {isOnline ? (sw ? 'Mtandaoni' : 'Online') : 'Offline'}
                    </span>
                    {cloudSyncMeta.hasPending && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold">
                        {sw ? 'Inasubiri' : 'Pending'}
                      </span>
                    )}
                  </button>
                  <span className="w-px h-4 bg-slate-200" />
                  <button
                    type="button"
                    onClick={() => void handleManualSync()}
                    disabled={!isOnline || isSyncing}
                    className="h-8 px-2.5 hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 text-slate-500 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? (sw ? 'Inatuma...' : 'Syncing...') : sw ? 'Sawazisha' : 'Sync'}</span>
                  </button>
                </div>

                {/* Cloud Email Connection */}
                <button
                  type="button"
                  onClick={() => setShowCloudModal(true)}
                  className={`h-8 px-2.5 rounded-lg border font-semibold flex items-center gap-1.5 transition-colors cursor-pointer max-w-[190px] shrink-0 ${
                    cloudUser && cloudEmailVerified
                      ? 'bg-blue-50/90 hover:bg-blue-100 border-blue-200/80 text-blue-700'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200/90 text-slate-700'
                  }`}
                  title={
                    cloudUser && cloudEmailVerified
                      ? `Cloud Backup: ${cloudUser.email}`
                      : sw
                      ? 'Unganisha Cloud Backup'
                      : 'Connect Cloud Backup'
                  }
                >
                  {cloudUser && cloudEmailVerified ? (
                    <>
                      <Cloud className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                      <span className="truncate">{cloudUser.email}</span>
                    </>
                  ) : (
                    <>
                      <CloudOff className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                      <span className="truncate">{sw ? 'Unganisha Cloud' : 'Connect Cloud'}</span>
                    </>
                  )}
                </button>

                {/* QR Studio */}
                <button
                  type="button"
                  onClick={() => {
                    if (!TIER_CONFIGS[activeLicense.tier].allowQRStudio) {
                      openSubscriptionUpgrade(
                        sw ? 'Studio ya QR Code na Lebo za Bidhaa' : 'QR Code & Shelf Label Studio',
                        'Professional'
                      );
                      return;
                    }
                    openQRGenerator();
                  }}
                  className="h-8 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  title={sw ? 'Studio ya QR Code' : 'QR Code & Label Studio'}
                >
                  <QrCode className="h-3.5 w-3.5 text-slate-600" />
                  {!TIER_CONFIGS[activeLicense.tier].allowQRStudio && (
                    <span className="px-1 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold leading-none">
                      PRO
                    </span>
                  )}
                </button>

                {/* App Install Button */}
                <PWAInstallHeaderButton language={language} />

                {/* Tour, Check Updates & Exit App */}
                <button
                  type="button"
                  onClick={() => setShowTour(true)}
                  className="h-8 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-700 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  title={sw ? 'Mwongozo wa Mfumo' : 'Guided Tour'}
                >
                  <HelpCircle className="h-3.5 w-3.5 text-slate-500" />
                  <span className="hidden xl:inline">{sw ? 'Mwongozo' : 'Tour'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleManualCheckUpdate()}
                  disabled={checkingUpdate}
                  className={`h-8 px-2.5 rounded-lg border font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    availableUpdateInfo?.hasUpdate
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-white hover:bg-slate-50 border-slate-200/90 text-slate-700'
                  }`}
                  title={sw ? 'Angalia Toleo Jipya' : 'Check for Updates'}
                >
                  <Sparkles
                    className={`h-3.5 w-3.5 ${availableUpdateInfo?.hasUpdate ? 'text-emerald-600' : 'text-amber-500'} ${
                      checkingUpdate ? 'animate-spin' : ''
                    }`}
                  />
                  {availableUpdateInfo?.hasUpdate && (
                    <span className="hidden xl:inline">{sw ? 'Update Mpya!' : 'Update Ready'}</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowCloseBackupModal(true)}
                  className="h-8 px-2.5 rounded-lg bg-white hover:bg-red-50 border border-slate-200/90 hover:border-red-200 text-slate-600 hover:text-red-700 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                  title={sw ? 'Funga App na Ukague Backup' : 'Close App & Backup Check'}
                >
                  <Power className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">{sw ? 'Funga App' : 'Exit App'}</span>
                </button>
              </div>
            </div>
            )}
          </header>

          {/* Live Sync Feedback Toasts */}
          {syncToast && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 animate-fade-in">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{syncToast}</span>
              </div>
              <button
                type="button"
                onClick={() => setSyncToast(null)}
                className="text-emerald-700 hover:text-emerald-900 font-bold cursor-pointer px-1"
                aria-label="Dismiss notification"
              >
                ✕
              </button>
            </div>
          )}

          {syncErrorToast && (
            <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 animate-fade-in">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{syncErrorToast}</span>
              </div>
              <button
                type="button"
                onClick={() => setSyncErrorToast(null)}
                className="text-red-700 hover:text-red-900 font-bold cursor-pointer px-1"
                aria-label="Dismiss error notification"
              >
                ✕
              </button>
            </div>
          )}

          {/* Direct Standalone Status & Safety Banners */}
          {(() => {
            const hasLocalData = products.length > 0 || invoices.length > 0 || transactions.length > 0;
            const parsedLast = lastJsonBackupAt ? Date.parse(lastJsonBackupAt) : NaN;
            const daysSinceBackup = Number.isFinite(parsedLast)
              ? Math.floor((Date.now() - parsedLast) / 86400000)
              : 999;
            const showWeeklyJsonReminder =
              !demoActive && hasLocalData && daysSinceBackup >= 7 && !jsonReminderDismissed;

            const updateVersionKey = availableUpdateInfo?.latestVersion
              ? `DukaOS_UpdateToastSeen_${availableUpdateInfo.latestVersion}`
              : '';
            const wasUpdateSeenOnce = (() => {
              if (!updateVersionKey) return false;
              try {
                return localStorage.getItem(updateVersionKey) === '1';
              } catch {
                return false;
              }
            })();
            const showUpdateBanner = Boolean(
              availableUpdateInfo?.hasUpdate && !updateBannerDismissed && !wasUpdateSeenOnce
            );
            const showPrivateBanner = Boolean(isPrivateModeRisk && !privateWarningDismissed);
            const showStorageBanner = Boolean(storageQuotaWarning);
            const showCloudPrompt = Boolean(
              activeTab === 'dashboard' &&
                cloudAuthReady &&
                (!cloudUser || !cloudEmailVerified) &&
                !cloudPromptDismissed &&
                !demoActive
            );

            const timeLeft = getLicenseTimeRemaining(activeLicense);
            const daysLeft = timeLeft.isLifetime ? 99999 : timeLeft.expired ? -1 : timeLeft.days;
            const showExpiryBanner = Boolean(
              !demoActive &&
                !expiryBannerDismissed &&
                activeLicense.expiresAt !== 'LIFETIME' &&
                (timeLeft.expired || daysLeft <= 7 || Boolean(activeLicense.isTrial))
            );
            const isUrgentExpiry = timeLeft.expired || daysLeft <= 3;

            return (
              <div className="space-y-2">
                {!demoActive && activeTab === 'dashboard' && <PWAInstallBanner language={language} />}

                {demoActive && (
                  <div className="bg-gradient-to-r from-indigo-600 to-blue-600 text-white px-4 py-2.5 rounded-xl text-xs flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shadow-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-900 text-[11px] font-bold uppercase tracking-wider">
                        {sw ? 'LIVE DEMO' : 'LIVE DEMO'}
                      </span>
                      <span className="font-semibold text-white">
                        {sw
                          ? 'Unajaribu mfumo kwa data za mfano — data zako halisi zipo salama.'
                          : 'Exploring sample multi-sector data — your real workspace stays protected.'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPublicStoreId(DEMO_STORE_ID)}
                        className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer transition-colors"
                      >
                        {sw ? 'Duka la QR' : 'QR Storefront'}
                      </button>
                      <a
                        href={buildDevTekRenewalWhatsAppUrl(activeLicense, 'Mteja Mpya wa Live Demo', 'Enterprise')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold transition-colors"
                      >
                        {sw ? 'Nunua Kifurushi' : 'Buy Package'}
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          exitLiveDemoSession();
                          setDemoActive(false);
                          setActiveTab('dashboard');
                          loadData();
                          setActiveLicense(getActiveLicense());
                          showTimedSyncToast(
                            sw
                              ? 'Umetoka kwenye Demo na kurejesha taarifa zako za awali.'
                              : 'Exited Live Demo and restored your previous workspace.'
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold cursor-pointer"
                      >
                        {sw ? 'Toka Demo' : 'Exit Demo'}
                      </button>
                    </div>
                  </div>
                )}

                {showUpdateBanner && (
                  <div
                    className="fixed bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-5 z-[95] w-[calc(100%-2rem)] max-w-sm"
                    role="status"
                    aria-live="polite"
                  >
                    <div className="bg-slate-900/95 text-white border border-slate-700/80 shadow-2xl backdrop-blur-md rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="h-8 w-8 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
                          <RefreshCw className={`h-4 w-4 text-emerald-400 ${applyingUpdate ? 'animate-spin' : ''}`} />
                        </div>
                        <div className="min-w-0 leading-tight">
                          <div className="text-xs font-bold text-white truncate">
                            {sw ? 'Update mpya ipo tayari' : 'New update ready'}
                          </div>
                          <div className="text-[11px] text-slate-300 truncate">
                            {sw ? 'Data zako zote ziko salama.' : 'Your business data stays safe.'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (availableUpdateInfo?.latestVersion) {
                              try {
                                localStorage.setItem(`DukaOS_UpdateToastSeen_${availableUpdateInfo.latestVersion}`, '1');
                              } catch {
                                // ignore
                              }
                            }
                            setUpdateBannerDismissed(true);
                            void handleApplyUpdateNow();
                          }}
                          disabled={applyingUpdate}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer transition-colors whitespace-nowrap"
                        >
                          {applyingUpdate ? (sw ? 'Inapakua...' : 'Updating...') : (sw ? 'Weka Sasa' : 'Update')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (availableUpdateInfo?.latestVersion) {
                              try {
                                localStorage.setItem(`DukaOS_UpdateToastSeen_${availableUpdateInfo.latestVersion}`, '1');
                              } catch {
                                // ignore
                              }
                            }
                            setUpdateBannerDismissed(true);
                          }}
                          className="h-7 w-7 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center text-xs font-bold cursor-pointer transition-colors"
                          aria-label="Dismiss update notice"
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {showPrivateBanner && (
                  <div className="bg-amber-50 border border-amber-300 text-amber-950 px-4 py-2.5 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                      <span>
                        <strong>{sw ? 'Hali ya Siri (Incognito): ' : 'Private / Incognito Mode: '}</strong>
                        {sw
                          ? 'Data zinaweza kufutika dirisha likifungwa. Unganisha Cloud Backup kuzilinda.'
                          : 'Browser erases local data on close. Connect Cloud Backup to keep records safe.'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {(!cloudUser || !cloudEmailVerified) && (
                        <button
                          type="button"
                          onClick={handleOpenCloudAuth}
                          className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs cursor-pointer"
                        >
                          {cloudUser
                            ? sw
                              ? 'Thibitisha Email'
                              : 'Verify Email'
                            : sw
                            ? 'Unganisha Cloud'
                            : 'Connect Cloud'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPrivateWarningDismissed(true)}
                        className="px-1.5 py-1 text-amber-800 hover:text-amber-950 font-bold cursor-pointer"
                        aria-label="Dismiss incognito warning"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}

                {showStorageBanner && (
                  <div className="bg-amber-50 border border-amber-300 text-amber-950 px-4 py-2.5 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                      <span>{storageQuotaWarning}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleQuickDownloadSafetyJson}
                        className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs cursor-pointer"
                      >
                        {sw ? 'Pakua Backup (.JSON)' : 'Download Backup (.JSON)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setStorageQuotaWarning(null)}
                        className="px-1.5 py-1 text-amber-800 hover:text-amber-950 font-bold cursor-pointer"
                        aria-label="Dismiss storage warning"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}

                {showCloudPrompt && (
                  <div className="bg-blue-50 border border-blue-200 text-blue-900 px-4 py-2.5 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="h-7 w-7 rounded-lg bg-blue-100 border border-blue-200 text-blue-700 flex items-center justify-center shrink-0">
                        <CloudOff className="h-4 w-4" />
                      </div>
                      <div>
                        <strong className="font-bold text-blue-950">
                          {cloudUser && !cloudEmailVerified
                            ? sw
                              ? 'Thibitisha Email: '
                              : 'Email Verification Required: '
                            : sw
                            ? 'Cloud Backup Haijaunganishwa: '
                            : 'Cloud Backup Not Connected: '}
                        </strong>
                        {cloudUser && !cloudEmailVerified ? (
                          <span>
                            {sw
                              ? `Angalia kiungo kilichotumwa kwenda ${cloudUser.email} (kagua Inbox au Spam/Junk), au ingia kwa Google moja kwa moja.`
                              : `Open the verification link sent to ${cloudUser.email} (check Inbox or Spam/Junk), or sign in directly with Google.`}
                          </span>
                        ) : hasLocalWorkspaceData() ? (
                          <span>
                            {sw
                              ? `Bidhaa ${products.length} na ankara ${invoices.length} zipo kwenye kifaa hiki pekee. Unganisha Email kwa usalama.`
                              : `${products.length} products & ${invoices.length} invoices are saved on this device only. Connect Email to protect records.`}
                          </span>
                        ) : (
                          <span>
                            {sw
                              ? 'Unganisha Email yako mara moja kuhifadhi data zako mtandaoni moja kwa moja.'
                              : 'Connect a free Cloud Backup account once to back up sales and stock automatically.'}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleOpenCloudAuth}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>
                          {cloudUser && !cloudEmailVerified
                            ? sw
                              ? 'Thibitisha Email'
                              : 'Verify Email'
                            : sw
                            ? 'Unganisha Cloud'
                            : 'Connect Cloud'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCloudPromptDismissed(true);
                          try {
                            sessionStorage.setItem('DukaOS_CloudPromptDismissed', '1');
                          } catch {
                            // ignore
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-blue-100 border border-blue-200 text-blue-800 font-semibold text-xs cursor-pointer"
                      >
                        {sw ? 'Baadae' : 'Dismiss'}
                      </button>
                    </div>
                  </div>
                )}

                {showWeeklyJsonReminder && (
                  <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Download className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>
                        <strong className="text-emerald-950">
                          {sw ? 'Nakala ya Usalama ya Kila Wiki (Offline): ' : 'Weekly Offline Backup: '}
                        </strong>
                        {Number.isFinite(parsedLast)
                          ? sw
                            ? `Faili la mwisho lilipakuliwa siku ${daysSinceBackup} zilizopita.`
                            : `Last JSON backup was ${daysSinceBackup} day(s) ago.`
                          : sw
                          ? 'Pakua nakala kamili ya duka (.JSON) kwenye simu au kompyuta yako kama kinga ya ziada.'
                          : 'Download a full shop copy (.JSON) onto your phone or computer as an extra safety backup.'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleQuickDownloadSafetyJson}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs cursor-pointer whitespace-nowrap"
                      >
                        {sw ? 'Pakua Backup (.JSON)' : 'Download Backup (.JSON)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setJsonReminderDismissed(true);
                          try {
                            sessionStorage.setItem('DukaOS_JsonReminderDismissed', '1');
                          } catch {
                            // ignore
                          }
                        }}
                        className="px-1.5 py-1 text-emerald-700 hover:text-emerald-950 font-bold cursor-pointer"
                        aria-label="Dismiss JSON backup reminder"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}

                {showExpiryBanner && (
                  <div
                    className={`rounded-xl border px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                      timeLeft.expired || isUrgentExpiry
                        ? 'bg-red-50 border-red-200 text-red-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className={`h-4 w-4 shrink-0 ${
                          timeLeft.expired || isUrgentExpiry ? 'text-red-600' : 'text-amber-600'
                        }`}
                      />
                      <div>
                        <span className="font-bold">
                          {timeLeft.clockTampered
                            ? sw
                              ? 'Saa Imepishana: '
                              : 'Device Clock Mismatch: '
                            : timeLeft.expired
                            ? sw
                              ? `Kifurushi Kimeisha (${activeLicense.expiresAt}): `
                              : `Plan Expired (${activeLicense.expiresAt}): `
                            : activeLicense.isTrial
                            ? sw
                              ? 'Majaribio Bure ('
                              : 'Trial Notice ('
                            : sw
                            ? 'Kikumbusho cha Leseni ('
                            : 'Renewal Reminder ('}
                        </span>
                        {!timeLeft.expired && !timeLeft.clockTampered && (
                          <>
                            <LiveLicenseCountdown license={activeLicense} language={language} variant="banner" />
                            <span className="font-bold">): </span>
                          </>
                        )}
                        <span>
                          {sw
                            ? `Kifurushi cha ${activeLicense.tier} kinaisha ${activeLicense.expiresAt}. Data zako zipo salama.`
                            : `${activeLicense.tier} Plan expires ${activeLicense.expiresAt}. Your business data remains safe.`}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSelectTab('backup')}
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {sw ? 'Backup Data' : 'Backup Data'}
                      </button>
                      <a
                        href={buildDevTekRenewalWhatsAppUrl(activeLicense, profile?.name, activeLicense.tier)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs transition-colors whitespace-nowrap"
                      >
                        WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setLockedFeaturePrompt(null);
                          setSubscriptionModalOpen(true);
                        }}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs cursor-pointer transition-colors whitespace-nowrap"
                      >
                        {sw ? 'Weka Kifunguo' : 'Activate Key'}
                      </button>
                      {!timeLeft.expired && (
                        <button
                          type="button"
                          onClick={() => setExpiryBannerDismissed(true)}
                          className="px-1.5 py-1 text-slate-600 hover:text-slate-900 font-bold text-xs cursor-pointer"
                          title={sw ? 'Ficha ujumbe huu kwa muda' : 'Dismiss reminder for this session'}
                          aria-label="Dismiss license reminder"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {renderTabContent()}

          {/* Persistent Enterprise Workspace Footer */}
          <footer className="pt-6 pb-2 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-800">{profile?.name || 'Duka OS Enterprise Suite'}</span>
              <span className="text-slate-300">•</span>
              <span>
                {sw
                  ? 'Shughuli zote za biashara & ukaguzi wa kumbukumbu ziko hai'
                  : 'All business operations & audit trails active'}
              </span>
            </div>
            <div className="text-xs font-semibold tracking-wider uppercase text-slate-500">
              {sw ? 'Imewezeshwa na ' : 'Powered by '}
              <span className="text-slate-900 font-bold">DEV TEK INNOVATION</span>
            </div>
          </footer>
        </div>
      </main>

      {/* Global Print Preview Modal */}
      <PrintPreviewModal language={language} theme={theme} />

      {/* Guided Tour Modal (Opened on user request) */}
      <GuidedTour
        show={showTour}
        onClose={() => setShowTour(false)}
        setActiveTab={handleSelectTab}
        language={language}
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
        language={language}
        onNavigateToInventory={() => handleSelectTab('inventory')}
      />

      {/* Keyboard Command Palette (Cmd/Ctrl + K) */}
      <CommandPalette
        isOpen={commandPaletteOpen}
        setIsOpen={setCommandPaletteOpen}
        activeTab={activeTab}
        setActiveTab={handleSelectTab}
        language={language}
        setLanguage={handleLanguageChange}
        theme={theme}
        setTheme={setTheme}
        sidebarCollapsed={sidebarCollapsed}
        setSidebarCollapsed={setSidebarCollapsed}
        currentUser={currentUser}
      />

      {/* Non-intrusive PWA Install Helper */}
      <PWAInstallPrompt language={language} />

      {/* Global QR Code & Label Studio Modal */}
      <QRCodeGeneratorModal
        language={language}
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
        language={language}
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
        language={language}
      />

      {/* Dashboard Quick End-of-Day Z-Report & Shift Reconciliation Modal */}
      <ZReportModal
        isOpen={showDashboardZReport}
        onClose={() => setShowDashboardZReport(false)}
        language={language}
        currentBranch={currentBranch}
        activeCashier={currentUser.email}
        activeShift={sw ? 'Zamu Kuu' : 'Main Shift'}
        userEmail={currentUser.email}
      />

      {/* Cloud Email Backup, Auto-Sync & Multi-Device Team Sync Modal */}
      {showCloudModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[9999] flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center">
                  {cloudUser ? <Cloud className="h-5 w-5 text-blue-400" /> : <CloudOff className="h-5 w-5 text-slate-300" />}
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">
                    {sw
                      ? 'Backup ya Email Mtandaoni & Usawazishaji wa Vifaa Vingi'
                      : 'Cloud Email Backup & Multi-Device Team Sync'}
                  </h3>
                  <p className="text-xs text-slate-300">
                    {sw
                      ? 'Uhifadhi wa offline kwanza + usawazishaji wa papo hapo kwa wafanyakazi'
                      : 'Offline-first storage + real-time multi-staff shop sync'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCloudModal(false);
                  setPendingCloudRecovery(null);
                }}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1 text-slate-600">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {sw ? 'Hali ya Hifadhi ya Kifaa' : 'Device Storage Status'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[11px]">
                    {sw ? 'Salama Offline (Hata Ukiwa Bila Chaji)' : 'Offline Safe (Power-Off Persistent)'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {sw
                    ? 'Mauzo yote, bidhaa, na ankara hubaki zimehifadhiwa milele kwenye kifaa hiki hata bila intaneti au simu ikizima.'
                    : 'All sales, inventory, and invoices stay saved permanently on this device even when offline or powered off.'}
                </p>
              </div>

              {!cloudAuthReady ? (
                <div className="py-6 text-center text-slate-500">
                  {sw ? 'Inakagua akaunti ya mtandaoni...' : 'Checking cloud session...'}
                </div>
              ) : cloudUser && cloudEmailVerified ? (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                          {sw ? 'Email Iliyounganishwa na Backup' : 'Signed In Backup Email'}
                        </span>
                        <strong className="text-sm text-slate-900 break-all">{cloudUser.email}</strong>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                          cloudSyncMeta.hasPending
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {cloudSyncMeta.hasPending
                          ? sw
                            ? 'Inasubiri Kutumwa'
                            : 'Pending Sync'
                          : sw
                          ? 'Imelindwa Mtandaoni'
                          : 'Cloud Synced'}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 flex items-center justify-between border-t border-slate-200 pt-2">
                      <span>{sw ? 'Backup ya Mwisho Mtandaoni:' : 'Last Cloud Backup:'}</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {cloudSyncMeta.lastSyncedAt
                          ? new Date(cloudSyncMeta.lastSyncedAt).toLocaleString()
                          : sw
                          ? 'Haijasawazishwa bado'
                          : 'Not synced yet'}
                      </span>
                    </div>
                  </div>

                  {pendingCloudRecovery && (
                    <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-300 space-y-2">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5">
                        <RotateCcw className="h-4 w-4 text-blue-600" />
                        <span>
                          {sw
                            ? `Backup ya Mtandao Imepatikana kwa ${cloudUser.email}`
                            : `Cloud Backup Found for ${cloudUser.email}`}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 leading-relaxed">
                        {sw ? (
                          <>
                            Duka: <strong>{pendingCloudRecovery.shopName}</strong> (bidhaa{' '}
                            {pendingCloudRecovery.productsCount}, ankara {pendingCloudRecovery.invoicesCount}). Rejesha
                            data zako za zamani au ubaki na data zilizopo kwenye kifaa hiki?
                          </>
                        ) : (
                          <>
                            Shop: <strong>{pendingCloudRecovery.shopName}</strong> ({pendingCloudRecovery.productsCount}{' '}
                            products, {pendingCloudRecovery.invoicesCount} invoices). Recover your previous device data or keep
                            current device records?
                          </>
                        )}
                      </p>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleCloudRestoreNow()}
                          disabled={isRestoringCloud || !isOnline}
                          className="flex-1 py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          {isRestoringCloud
                            ? sw
                              ? 'Inarejesha...'
                              : 'Restoring...'
                            : sw
                            ? 'Rejesha Data Zangu za Mtandao'
                            : 'Restore My Cloud Data'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingCloudRecovery(null)}
                          className="py-2 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 font-semibold text-xs cursor-pointer"
                        >
                          {sw ? 'Baki na za Sasa' : 'Keep Current'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => void runCloudSync(cloudUser, false)}
                      disabled={isSyncing || !isOnline}
                      className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      <span>
                        {isSyncing
                          ? sw
                            ? 'Inatuma...'
                            : 'Backing Up...'
                          : sw
                          ? 'Hifadhi Mtandaoni Sasa'
                          : 'Backup to Cloud Now'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCloudRestoreNow()}
                      disabled={isRestoringCloud || !isOnline}
                      className="py-2.5 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className={`h-3.5 w-3.5 text-blue-600 ${isRestoringCloud ? 'animate-spin' : ''}`} />
                      <span>
                        {isRestoringCloud
                          ? sw
                            ? 'Inarejesha...'
                            : 'Restoring...'
                          : sw
                          ? 'Rejesha Data kwa Email'
                          : 'Recover Data via Email'}
                      </span>
                    </button>
                  </div>

                  {/* MULTI-DEVICE LIVE SHOP SYNC (WAFANYAKAZI WENGI) */}
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Users className="h-4 w-4 text-slate-700 shrink-0" />
                        <div>
                          <span className="font-bold text-xs text-slate-900 block">
                            {sw ? 'Usawazishaji wa Vifaa Vingi (Duka la Pamoja)' : 'Multi-Device Team Sync (Live Shop)'}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {sw
                              ? 'Unganisha keshia na simu nyingi kutumia stoki na mauzo ya duka moja kwa wakati mmoja'
                              : 'Connect multiple cashiers & phones to the same shop inventory & sales in real time'}
                          </span>
                        </div>
                      </div>
                      {joinedShop && (
                        <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-900 border border-slate-300 font-bold text-[10px] whitespace-nowrap">
                          {joinedShop.role} • {Math.max(1, shopMembers.length)} {sw ? 'Hai' : 'Live'}
                        </span>
                      )}
                    </div>

                    {!joinedShop ? (
                      <div className="space-y-3">
                        {pendingShopInvites.length > 0 && (
                          <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-300 space-y-2">
                            <span className="font-bold text-[11px] text-slate-900 block">
                              {sw
                                ? `Mialiko ya Timu Inayosubiri kwa ${cloudUser.email}:`
                                : `Pending Team Invite(s) for ${cloudUser.email}:`}
                            </span>
                            {pendingShopInvites.map(inv => (
                              <div
                                key={inv.id}
                                className="flex items-center justify-between gap-2 bg-white p-2 rounded-lg border border-slate-200"
                              >
                                <div>
                                  <strong className="text-slate-900 block">{inv.shopName}</strong>
                                  <span className="text-[10px] text-slate-500">
                                    {sw ? 'Nafasi:' : 'Role:'} {inv.role}
                                  </span>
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
                                      showTimedSyncToast(
                                        sw
                                          ? `Umejiunga na duka "${meta.shopName}" kama ${meta.role}.`
                                          : `Joined shared shop "${meta.shopName}" as ${meta.role}.`
                                      );
                                    } catch (err) {
                                      setSyncErrorToast(
                                        err instanceof Error
                                          ? err.message
                                          : sw
                                          ? 'Imeshindikana kujiunga na duka.'
                                          : 'Unable to join shop.'
                                      );
                                    } finally {
                                      setShopSyncBusy(false);
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                                >
                                  {sw ? 'Kubali & Jiunge' : 'Accept & Join'}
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
                              showTimedSyncToast(
                                sw
                                  ? `Usawazishaji wa Vifaa Vingi umewashwa kwa "${meta.shopName}".`
                                  : `Live Multi-Device Sync enabled for "${meta.shopName}".`
                              );
                            } catch (err) {
                              setSyncErrorToast(
                                err instanceof Error
                                  ? err.message
                                  : sw
                                  ? 'Imeshindikana kuwasha usawazishaji wa timu.'
                                  : 'Failed to enable team sync.'
                              );
                            } finally {
                              setShopSyncBusy(false);
                            }
                          }}
                          className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                        >
                          {shopSyncBusy
                            ? sw
                              ? 'Inawasha Usawazishaji...'
                              : 'Enabling Shop Sync...'
                            : sw
                            ? 'Washa Usawazishaji wa Vifaa Vingi Kama Mmiliki'
                            : 'Enable Multi-Device Sync as Shop Owner'}
                        </button>

                        <div className="pt-2 border-t border-slate-200 space-y-2">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block">
                            {sw
                              ? 'Au Jiunge na Duka Lililopo Kwa Msimbo wa Mmiliki'
                              : 'Or Join Existing Shop Using Owner Invite Code'}
                          </span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={joinShopIdInput}
                              onChange={e => setJoinShopIdInput(e.target.value)}
                              placeholder={sw ? 'ID ya Duka (shop-...)' : 'Shop ID (shop-...)'}
                              className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-[11px]"
                            />
                            <input
                              type="text"
                              value={joinInviteIdInput}
                              onChange={e => setJoinInviteIdInput(e.target.value)}
                              placeholder={sw ? 'Msimbo wa Mwaliko (inv-...)' : 'Invite Code (inv-...)'}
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
                                showTimedSyncToast(
                                  sw
                                    ? `Imeunganishwa na "${meta.shopName}" (${meta.role}).`
                                    : `Connected to "${meta.shopName}" (${meta.role}).`
                                );
                              } catch (err) {
                                setSyncErrorToast(
                                  err instanceof Error
                                    ? err.message
                                    : sw
                                    ? 'Imeshindikana kujiunga na duka.'
                                    : 'Failed to join shop.'
                                );
                              } finally {
                                setShopSyncBusy(false);
                              }
                            }}
                            className="w-full py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-semibold text-[11px] cursor-pointer disabled:opacity-50"
                          >
                            {sw ? 'Jiunge na Duka' : 'Join Shop Workspace'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="bg-white p-2.5 rounded-lg border border-slate-200 flex items-center justify-between gap-2">
                          <div>
                            <strong className="text-slate-900 block">{joinedShop.shopName}</strong>
                            <span className="font-mono text-[10px] text-slate-500">
                              {sw ? 'ID ya Duka:' : 'Shop ID:'} {joinedShop.shopId}
                            </span>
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
                            <span>
                              {copiedInviteId === 'shopId'
                                ? sw
                                  ? 'Imenakiliwa'
                                  : 'Copied'
                                : sw
                                ? 'Nakili ID'
                                : 'Copy ID'}
                            </span>
                          </button>
                        </div>

                        {joinedShop.role === 'Owner' && (
                          <div className="space-y-2 bg-white p-2.5 rounded-lg border border-slate-200">
                            <span className="font-bold text-[11px] text-slate-800 flex items-center gap-1.5">
                              <UserPlus className="h-3.5 w-3.5 text-slate-700" />
                              <span>{sw ? 'Alika Kifaa cha Mfanyakazi (Email)' : 'Invite Staff Device (Email)'}</span>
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
                                <option value="Cashier">{sw ? 'Keshia' : 'Cashier'}</option>
                                <option value="Manager">{sw ? 'Meneja' : 'Manager'}</option>
                                <option value="Inventory Clerk">{sw ? 'Mtunza Stoki' : 'Inventory Clerk'}</option>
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
                                    showTimedSyncToast(
                                      sw
                                        ? `Mwaliko umetengenezwa kwa ${inv.invitedEmail} (${inv.role}).`
                                        : `Staff invite created for ${inv.invitedEmail} (${inv.role}).`
                                    );
                                  } catch (err) {
                                    setSyncErrorToast(
                                      err instanceof Error
                                        ? err.message
                                        : sw
                                        ? 'Imeshindikana kutuma mwaliko.'
                                        : 'Unable to send invite.'
                                    );
                                  } finally {
                                    setShopSyncBusy(false);
                                  }
                                }}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                              >
                                {sw ? 'Alika' : 'Invite'}
                              </button>
                            </div>

                            {shopInvites.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                  {sw
                                    ? `Mialiko Hai ya Wafanyakazi (${shopInvites.length})`
                                    : `Active Staff Invites (${shopInvites.length})`}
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
                                      <span className="font-mono text-slate-500">
                                        {sw ? 'Msimbo:' : 'Code:'} {inv.id}
                                      </span>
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
                                        {copiedInviteId === inv.id
                                          ? sw
                                            ? 'Imenakiliwa'
                                            : 'Copied'
                                          : sw
                                          ? 'Nakili'
                                          : 'Copy'}
                                      </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            await removeShopMemberOrInvite(joinedShop.shopId, { inviteId: inv.id });
                                            setShopInvites(prev => prev.filter(x => x.id !== inv.id));
                                          }}
                                          className="p-1 text-slate-600 hover:text-slate-950 cursor-pointer"
                                          title={sw ? 'Zima Mwaliko' : 'Deactivate Invite'}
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
                                {sw
                                  ? `Vifaa Vilivyounganishwa na Duka (${shopMembers.length})`
                                  : `Connected Shop Devices (${shopMembers.length})`}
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
                                        className="p-1 text-slate-600 hover:text-slate-950 cursor-pointer"
                                        title={sw ? 'Ondoa Kifaa cha Mfanyakazi' : 'Remove Staff Device'}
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
                            className="w-full py-1.5 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-semibold text-[11px] cursor-pointer"
                          >
                          {sw
                            ? 'Tenganisha Kifaa Hiki na Usawazishaji wa Duka'
                            : 'Disconnect This Device From Live Shop Sync'}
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
                    <span>{sw ? 'Toka kwenye Email ya Cloud' : 'Sign Out Cloud Email'}</span>
                  </button>
                </div>
              ) : (
                <CloudAuthForm
                  user={cloudUser}
                  emailVerified={cloudEmailVerified}
                  language={language}
                  onAuthenticated={signedUser => {
                    setCloudUser(signedUser);
                    setCloudEmailVerified(Boolean(signedUser.emailVerified));
                    if (signedUser.emailVerified) {
                      showTimedSyncToast(
                        sw
                          ? `Umeingia na ${signedUser.email} kwa backup ya mtandaoni.`
                          : `Signed in with ${signedUser.email} for automatic cloud backup.`
                      );
                    }
                  }}
                  onVerified={verifiedUser => {
                    setCloudUser(verifiedUser);
                    setCloudEmailVerified(true);
                    showTimedSyncToast(
                      sw
                        ? `Email imethibitishwa kwa ${verifiedUser.email}! Cloud backup imewashwa.`
                        : `Email verified for ${verifiedUser.email}! Cloud backup active.`
                    );
                  }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pre-Close Backup Reminder Modal (SMS / Alert before exiting app) */}
      {showCloseBackupModal && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs z-[10005] flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center">
                  <ShieldCheck className="h-5 w-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">
                    {sw ? 'Kumbusho la Backup Kabla ya Kufunga App' : 'Backup Reminder Before Closing'}
                  </h3>
                  <p className="text-xs text-slate-300">
                    {sw
                      ? 'Ujumbe wa usalama wa taarifa za biashara yako'
                      : 'Protect your sales, stock, and customer records'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCloseBackupModal(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close reminder"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-600">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 leading-relaxed">
                <strong className="block font-bold mb-0.5">
                  {sw ? 'Je, umefanya backup leo?' : 'Have you backed up your latest data today?'}
                </strong>
                <span>
                  {sw
                    ? 'Kabla hujafunga mfumo au kivinjari, hakikisha mauzo ya leo na bidhaa mpya zimehifadhiwa mtandaoni au kwenye faili la kifaa (.JSON).'
                    : 'Before closing the app or browser, verify today’s sales and inventory updates are backed up online or saved as a device file (.JSON).'}
                </span>
              </div>

              {/* Cloud Backup Status Row */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {cloudUser && cloudEmailVerified ? (
                      <Cloud className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <CloudOff className="h-4 w-4 text-amber-500 shrink-0" />
                    )}
                    <div>
                      <div className="font-bold text-slate-900">
                        {sw ? 'Backup ya Mtandaoni (Cloud)' : 'Online Cloud Backup'}
                      </div>
                      <div className="text-xs text-slate-500">
                        {cloudUser && cloudEmailVerified
                          ? cloudSyncMeta.hasPending
                            ? sw
                              ? 'Kuna mabadiliko mapya hayajatumwa mtandaoni'
                              : 'Pending local changes not synced yet'
                            : sw
                            ? `Imesawazishwa (${cloudUser.email})`
                            : `Synced (${cloudUser.email})`
                          : sw
                          ? 'Bado hujaunganisha akaunti ya Cloud Backup'
                          : 'Cloud Backup email not connected yet'}
                      </div>
                    </div>
                  </div>
                </div>

                {cloudUser && cloudEmailVerified ? (
                  <button
                    type="button"
                    onClick={() => void handleManualSync()}
                    disabled={!isOnline || isSyncing}
                    className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-50 text-slate-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 text-emerald-600 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>
                      {isSyncing
                        ? sw
                          ? 'Inatuma Mtandaoni...'
                          : 'Syncing to Cloud...'
                        : sw
                        ? 'Tuma Cloud Backup Sasa'
                        : 'Backup to Cloud Now'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCloseBackupModal(false);
                      handleOpenCloudAuth();
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Cloud className="h-3.5 w-3.5 text-blue-600" />
                    <span>{sw ? 'Unganisha Cloud Backup Sasa' : 'Connect Cloud Backup Now'}</span>
                  </button>
                )}
              </div>

              {/* Offline File Backup Row */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
                <div className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4 text-slate-700 shrink-0" />
                  <div>
                    <div className="font-bold text-slate-900">
                      {sw ? 'Nakala ya Faili Kwenye Simu / PC' : 'Device Safety File Backup'}
                    </div>
                    <div className="text-xs text-slate-500">
                      {lastJsonBackupAt
                        ? sw
                          ? `Faili la mwisho: ${new Date(lastJsonBackupAt).toLocaleString()}`
                          : `Last file backup: ${new Date(lastJsonBackupAt).toLocaleString()}`
                        : sw
                        ? 'Hujapakua faili la akiba (.JSON) bado'
                        : 'No .JSON file downloaded yet'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleQuickDownloadSafetyJson}
                  className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5 text-blue-600" />
                  <span>{sw ? 'Pakua Backup (.JSON) Sasa' : 'Download Backup (.JSON) Now'}</span>
                </button>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={closeBackupReminderEnabled}
                  onChange={e => {
                    const checked = e.target.checked;
                    setCloseBackupReminderEnabled(checked);
                    try {
                      localStorage.setItem('DukaOS_CloseBackupReminder', checked ? '1' : '0');
                    } catch {
                      // ignore storage errors
                    }
                  }}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  {sw
                    ? 'Nikumbushe kufanya backup kila ninapotaka kufunga app'
                    : 'Remind me to backup whenever closing the app'}
                </span>
              </label>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCloseBackupModal(false)}
                  className="py-2.5 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold cursor-pointer"
                >
                  {sw ? 'Endelea na Kazi' : 'Stay in App'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmSafeClose()}
                  className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                >
                  {sw ? 'Hifadhi & Funga Salama' : 'Save & Close Safely'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Mandatory WhatsApp Number Gate (un-dismissible until valid business WhatsApp is saved) */}
      <RequiredWhatsAppModal
        isOpen={
          !isLiveDemoActive() &&
          !subscriptionModalOpen &&
          !isValidWhatsAppNumber(profile?.whatsapp)
        }
        language={language}
        businessName={profile?.name}
        initialValue={profile?.whatsapp || profile?.phone || ''}
        onSave={(formattedPhone) => {
          const currentProf = db.getProfile();
          const hasCustomPhone =
            Boolean(currentProf.phone?.trim()) &&
            currentProf.phone.trim() !== '+255 754 000 111' &&
            currentProf.phone.trim() !== '+255 784 222 333';
          db.saveProfile(
            {
              ...currentProf,
              whatsapp: formattedPhone,
              phone: hasCustomPhone ? currentProf.phone : formattedPhone
            },
            currentUser.email || 'Owner'
          );
          markDirtyCloudModuleByStorageKey('SmartERP_Profile');
          void syncLocalToVaultNow();
          if (cloudUser && cloudEmailVerified && navigator.onLine) {
            void runCloudSync(cloudUser, true);
          }
          window.dispatchEvent(new Event('storage'));
          loadData();
        }}
      />
    </div>
  );
}
