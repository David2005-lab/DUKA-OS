/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Subscription Package Manager, Offline Activation Gate & Pro Master Key Generator
 * Powered by DEV TEK INNOVATION
 */

import React, { useState, useEffect, useCallback } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  ShieldCheck,
  KeyRound,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Sparkles,
  Copy,
  Check,
  Send,
  X,
  Building2,
  Calendar,
  Wifi,
  HardDrive,
  Crown,
  Layers,
  RefreshCw,
  Eye,
  EyeOff,
  Ban,
  FileSearch,
  History,
  Phone,
  Mail,
  BarChart3,
  TrendingUp,
  Activity,
  Users,
  Cloud,
  LogIn,
  Pencil,
  Download,
  Smartphone,
  Gift,
  Search,
  Clock
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import {
  LicenseInfo,
  LicenseTier,
  LicenseStatus,
  TIER_CONFIGS,
  FEATURED_PACKAGE_OFFERS,
  verifyActivationCode,
  generateActivationCode,
  buildLicenseFromEmailAssignment,
  saveActiveLicense,
  isLicenseExpired,
  getLicenseEffectiveStatus,
  getGeneratedLicensesHistory,
  saveGeneratedLicenseRecord,
  revokeGeneratedLicense,
  unrevokeGeneratedLicense,
  updateGeneratedLicenseRecord,
  verifyAdminMasterAccessKey,
  maskActivationKey,
  getAdminLicenseAuditHistory,
  recordAdminLicenseAudit,
  buildDevTekRenewalWhatsAppUrl,
  buildDevTekRenewalMailtoUrl,
  DEV_TEK_LIPA_NUMBER,
  DEV_TEK_LIPA_NAME,
  DEV_TEK_LIPA_PROVIDER,
  DEV_TEK_LIPA_QR_IMAGE,
  isClockTampered,
  syncTrustedServerTime,
  sha256Hex,
  renameActiveLicenseShop,
  isLicenseIntegrityTampered,
  getOrCreateDeviceInstallationId,
  GeneratedLicenseRecord,
  LicenseAuditEntry,
  getPackageTotalTzs as _getPackageTotalTzs
} from '../utils/licenseManager';
import LiveLicenseCountdown from './LiveLicenseCountdown';
import { db } from '../db';
import {
  firebaseAuth,
  isBootstrappedAdminEmail,
  signInWithGoogleEmail,
  saveIssuedLicenseToCloud,
  revokeIssuedLicenseInCloud,
  reactivateIssuedLicenseInCloud,
  updateIssuedLicenseInCloud,
  verifyLicenseWithCloud,
  claimOrVerifyLicenseBindingOnline,
  resetLicenseBindingInCloud,
  fetchBoundKeyHashesForAdmin,
  fetchLicenseBindingForCurrentLicense,
  renameBoundShopNameInCloud,
  fetchAdminCloudDirectory,
  fetchAssignedLicensesForCurrentUser,
  recordUserRegistrationInCloud,
  syncWorkspaceToCloud,
  markDirtyCloudModuleByStorageKey,
  CloudUserAccountSummary,
  CloudRegisteredUserSummary,
  CloudIssuedLicenseRecord,
  CloudLicenseBindingRecord
} from '../utils/firebaseSync';
import { CloudAuthForm } from './CloudAuthForm';
import { captureOfflineRecoverySnapshot, syncLocalToVaultNow } from '../utils/indexedDbVault';
import TableColumnToggle, { TableColumnDef, useColumnVisibility } from './TableColumnToggle';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeLicense: LicenseInfo;
  onLicenseChange: (newLicense: LicenseInfo) => void;
  lockedFeatureName?: string | null;
  requiredTier?: LicenseTier | null;
  language?: 'EN' | 'SW';
}

export default function SubscriptionModal({
  isOpen,
  onClose,
  activeLicense,
  onLicenseChange,
  lockedFeatureName,
  requiredTier,
  language
}: SubscriptionModalProps) {
  const isSw = (language || db.getLanguage()) === 'SW';
  const [activeView, setActiveView] = useState<'packages' | 'activate' | 'generator'>('packages');
  const [activationInput, setActivationInput] = useState('');
  const [activationError, setActivationError] = useState('');
  const [activationSuccess, setActivationSuccess] = useState('');
  const [isVerifyingCloud, setIsVerifyingCloud] = useState(false);

  // Customer Cloud Email Login & Direct Email-Assigned License states
  const [cloudUser, setCloudUser] = useState<User | null>(() => firebaseAuth.currentUser);
  const [cloudEmailVerified, setCloudEmailVerified] = useState<boolean>(() =>
    Boolean(firebaseAuth.currentUser?.emailVerified)
  );
  const [assignedLicenses, setAssignedLicenses] = useState<CloudIssuedLicenseRecord[]>([]);
  const [assignedLoading, setAssignedLoading] = useState(false);
  const [assignedActivatedMsg, setAssignedActivatedMsg] = useState('');

  // Pro Master Key Generator Administrator Access states (held strictly in memory)
  const [isDistributorUnlocked, setIsDistributorUnlocked] = useState(false);
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminAccessInput, setAdminAccessInput] = useState('');
  const [showAdminAccessInput, setShowAdminAccessInput] = useState(false);
  const [adminAccessError, setAdminAccessError] = useState('');

  // Customer Activation Key Generation Form states
  const [genClientName, setGenClientName] = useState('');
  const [genClientEmail, setGenClientEmail] = useState('');
  const [genClientPhone, setGenClientPhone] = useState('+255 ');
  const [genTier, setGenTier] = useState<LicenseTier>('Professional');
  const [genDuration, setGenDuration] = useState<string>('30');
  const [genValidationError, setGenValidationError] = useState('');
  const [genSuccessMessage, setGenSuccessMessage] = useState('');

  // Generated Key Display & Reveal/Hide states
  const [latestGenerated, setLatestGenerated] = useState<GeneratedLicenseRecord | null>(null);
  const [isLatestKeyRevealed, setIsLatestKeyRevealed] = useState(false);
  const [revealedTableKeys, setRevealedTableKeys] = useState<Record<string, boolean>>({});
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);

  // License Management & Admin Audit History states
  const [generatedHistory, setGeneratedHistory] = useState<GeneratedLicenseRecord[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<LicenseAuditEntry[]>([]);
  const [selectedLicenseForReview, setSelectedLicenseForReview] = useState<GeneratedLicenseRecord | null>(null);
  const [isReviewKeyRevealed, setIsReviewKeyRevealed] = useState(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [adminSubSection, setAdminSubSection] = useState<'licenses' | 'emails' | 'audit'>('licenses');
  const [editingLicense, setEditingLicense] = useState<{
    id: string;
    keyHash?: string;
    rawKey?: string;
    clientName: string;
    clientEmail: string;
    customerPhone: string;
    tier: LicenseTier;
    expiresAt: string;
    maxBranches: number;
    durationLabel: string;
  } | null>(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Cloud Email Usage & Registered Users Directory state
  const [cloudAccounts, setCloudAccounts] = useState<CloudUserAccountSummary[]>([]);
  const [cloudRegisteredUsers, setCloudRegisteredUsers] = useState<CloudRegisteredUserSummary[]>([]);
  const [cloudIssuedLicenses, setCloudIssuedLicenses] = useState<CloudIssuedLicenseRecord[]>([]);
  const [boundKeyMap, setBoundKeyMap] = useState<Record<string, CloudLicenseBindingRecord>>({});
  const [cloudDirLoading, setCloudDirLoading] = useState(false);
  const [cloudDirError, setCloudDirError] = useState('');
  const [emailSearchQuery, setEmailSearchQuery] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'new24h' | 'paid' | 'trial' | 'verified' | 'unverified'>('all');
  const [copiedPhonesMsg, setCopiedPhonesMsg] = useState('');
  const [copiedLipa, setCopiedLipa] = useState(false);
  const [showLipaQrModal, setShowLipaQrModal] = useState(false);

  // Column Toggling definitions for Admin tables
  const licenseCols: TableColumnDef[] = [
    { id: 'client', label: 'Customer Business', pinned: true },
    { id: 'email', label: 'Email & Phone', defaultVisibleMobile: false },
    { id: 'package', label: 'Package & Duration', defaultVisibleMobile: true },
    { id: 'dates', label: 'Created / Expires', defaultVisibleMobile: false },
    { id: 'status', label: 'Status', defaultVisibleMobile: true },
    { id: 'key', label: 'Activation Key', defaultVisibleMobile: false },
    { id: 'actions', label: 'Actions', pinned: true }
  ];
  const emailCols: TableColumnDef[] = [
    { id: 'email', label: 'Email & Verification', pinned: true },
    { id: 'shops', label: 'Shop & Owner', defaultVisibleMobile: true },
    { id: 'phones', label: 'Phone / WhatsApp', defaultVisibleMobile: true },
    { id: 'tiers', label: 'Package & Status', defaultVisibleMobile: true },
    { id: 'registeredAt', label: 'Registered / Last Seen', defaultVisibleMobile: false },
    { id: 'actions', label: 'Quick Action', pinned: true }
  ];
  const auditCols: TableColumnDef[] = [
    { id: 'timestamp', label: 'Timestamp', defaultVisibleMobile: false },
    { id: 'event', label: 'Event', pinned: true },
    { id: 'customer', label: 'Customer', defaultVisibleMobile: true },
    { id: 'maskedKey', label: 'Masked Key', defaultVisibleMobile: false },
    { id: 'details', label: 'Details', defaultVisibleMobile: true }
  ];

  const licenseColCtrl = useColumnVisibility('admin_licenses', licenseCols);
  const emailColCtrl = useColumnVisibility('admin_email_usage', emailCols);
  const auditColCtrl = useColumnVisibility('admin_license_audit', auditCols);

  const expired = isLicenseExpired(activeLicense);
  const currentEffectiveStatus = getLicenseEffectiveStatus(activeLicense);
  const integrityTampered = isLicenseIntegrityTampered(activeLicense);

  // Active Token Viewer & Bound Shop Rename states
  const [showMyToken, setShowMyToken] = useState(false);
  const [copiedMyToken, setCopiedMyToken] = useState(false);
  const [copiedMyDevice, setCopiedMyDevice] = useState(false);
  const [isEditingBoundShop, setIsEditingBoundShop] = useState(false);
  const [boundShopInput, setBoundShopInput] = useState('');
  const [boundShopSaving, setBoundShopSaving] = useState(false);
  const [boundShopNotice, setBoundShopNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [liveBindingInfo, setLiveBindingInfo] = useState<CloudLicenseBindingRecord | null>(null);
  const deviceInstallId = getOrCreateDeviceInstallationId();

  // Self-Service Payment & Renewal Request states
  const [billingPeriod, setBillingPeriod] = useState<'1' | '3' | '6' | '12'>('1');
  const [reqTier, setReqTier] = useState<LicenseTier>(requiredTier || activeLicense.tier || 'Professional');
  const [reqMonths, setReqMonths] = useState<'1' | '3' | '6' | '12' | 'LIFETIME'>('1');
  const [reqTxnCode, setReqTxnCode] = useState('');
  const [reqPayerPhone, setReqPayerPhone] = useState(() => db.getProfile()?.whatsapp || db.getProfile()?.phone || '');
  const [reqSubmittedMsg, setReqSubmittedMsg] = useState('');

  const getPackageTotalTzs = (tier: LicenseTier, period: '1' | '3' | '6' | '12' | 'LIFETIME'): number => {
    return _getPackageTotalTzs(tier, period).price;
  };

  const getPackageOfferInfo = (tier: LicenseTier, period: '1' | '3' | '6' | '12' | 'LIFETIME') => {
    return _getPackageTotalTzs(tier, period);
  };

  const getPackageDiscountLabel = (tier: LicenseTier, period: '1' | '3' | '6' | '12' | 'LIFETIME'): string | undefined => {
    return _getPackageTotalTzs(tier, period).discountLabel;
  };

  const handleEmergencyJsonExport = () => {
    try {
      const prof = db.getProfile();
      const nowIso = new Date().toISOString();
      const dateStamp = nowIso.split('T')[0];
      const snapshot = {
        format: 'DUKA_OS_ENTERPRISE_BACKUP_V2',
        poweredBy: 'DEV TEK INNOVATION',
        exportedAt: nowIso,
        exportedBy: prof?.email || activeLicense.clientName || 'Emergency Export',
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
          printLogs: db.getPrintLogs ? db.getPrintLogs() : [],
          unlistedSales: db.getUnlistedSales ? db.getUnlistedSales() : []
        }
      };
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const cleanShop = (prof?.name || 'DUKA_OS').replace(/[^a-zA-Z0-9_-]/g, '_');
      a.href = url;
      a.download = `${cleanShop}_SAFETY_BACKUP_${dateStamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setActivationSuccess(
        isSw
          ? `Hifadhi ya data zako (.JSON) imepakuliwa salama (${snapshot.data.products.length} bidhaa, ${snapshot.data.invoices.length} ankara).`
          : `Safety backup (.JSON) downloaded (${snapshot.data.products.length} SKUs, ${snapshot.data.invoices.length} invoices).`
      );
    } catch {
      setActivationError(isSw ? 'Imeshindikana kupakua nakala ya data.' : 'Could not export backup file.');
    }
  };

  const handleSubmitSelfServicePayment = (channel: 'whatsapp' | 'email') => {
    const prof = db.getProfile();
    const shopName = prof?.name || activeLicense.clientName || 'Duka OS Shop';
    const amountTzs = getPackageTotalTzs(reqTier, reqMonths);
    const offerInfo = getPackageOfferInfo(reqTier, reqMonths);
    const periodLabel =
      reqMonths === 'LIFETIME'
        ? isSw
          ? 'Maisha (Lifetime)'
          : 'Lifetime Access'
        : reqMonths === '12'
        ? isSw
          ? 'Mwaka 1 (Miezi 12)'
          : '1 Year (12 Months)'
        : reqMonths === '1'
        ? isSw
          ? 'Mwezi 1'
          : '1 Month'
        : isSw
        ? `Miezi ${reqMonths}`
        : `${reqMonths} Months`;
    const offerLine = offerInfo.bonusMonths
      ? `\n• *Ofa ya Mtumiaji wa Kwanza:* +${offerInfo.bonusMonths} Miezi Bure (Jumla Miezi ${offerInfo.totalMonths} — kwa mtumiaji wa kwanza & kifurushi alicholipia)`
      : '';
    const txnClean = reqTxnCode.trim().toUpperCase();
    const phoneClean = reqPayerPhone.trim();

    const msg =
      `*OMBI LA LESENI & UTHIBITISHO WA MALIPO — DUKA OS*\n` +
      `----------------------------------------\n` +
      `• *Biashara / Duka:* ${shopName}\n` +
      `• *Kifurushi Kilichochaguliwa:* ${TIER_CONFIGS[reqTier].name}\n` +
      `• *Muda wa Malipo:* ${periodLabel}${offerLine}\n` +
      `• *Kiasi (TZS):* TZS ${amountTzs.toLocaleString()}\n` +
      `• *Lipa Namba:* ${DEV_TEK_LIPA_NUMBER} (${DEV_TEK_LIPA_NAME} — ${DEV_TEK_LIPA_PROVIDER})\n` +
      `• *Namba Iliyolipia:* ${phoneClean || 'Haijawekwa'}\n` +
      `• *Kumbukumbu ya Muamala (M-Pesa/Lipa):* ${txnClean || 'Ninaomba Maelezo ya Malipo'}\n` +
      `----------------------------------------\n` +
      `Naomba nipewe kifunguo changu (DUKAOS-XXXX-XXXX-XXXX).`;

    db.logAudit(
      'CREATE',
      'RenewalPaymentRequest',
      `Requested ${reqTier} (${periodLabel}, TZS ${amountTzs.toLocaleString()}) via ${channel}${txnClean ? ` [Ref: ${txnClean}]` : ''}`,
      shopName
    );

    if (channel === 'whatsapp') {
      const url = `https://api.whatsapp.com/send?phone=255620617098&text=${encodeURIComponent(msg)}`;
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      const subject = `DUKA OS Payment & Key Request — ${shopName} (${reqTier})`;
      const a = document.createElement('a');
      a.href = `mailto:davidmdikula@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(msg.replace(/\*/g, ''))}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }

    setReqSubmittedMsg(
      isSw
        ? `Ombi la kifurushi cha ${TIER_CONFIGS[reqTier].name} (${periodLabel}) limeandaliwa na kutumwa! Ukipokea kifunguo chako, kiweke hapa chini.`
        : `Renewal request for ${TIER_CONFIGS[reqTier].name} (${periodLabel}) prepared! Enter your activation key below once received.`
    );
  };

  const refreshCloudDirectory = async () => {
    const user = firebaseAuth.currentUser;
    if (!user || !isBootstrappedAdminEmail(user.email)) {
      return;
    }
    setCloudDirLoading(true);
    setCloudDirError('');
    try {
      const [{ accounts, registeredUsers, issuedLicenses }, bindings] = await Promise.all([
        fetchAdminCloudDirectory(),
        fetchBoundKeyHashesForAdmin()
      ]);
      setCloudAccounts(accounts);
      setCloudRegisteredUsers(registeredUsers || []);
      setCloudIssuedLicenses(issuedLicenses);
      setBoundKeyMap(bindings);
    } catch (err) {
      setCloudDirError(
        err instanceof Error ? 'Unable to load cloud directory right now.' : 'Cloud sync error.'
      );
    } finally {
      setCloudDirLoading(false);
    }
  };

  const refreshAdminRecords = () => {
    setGeneratedHistory(getGeneratedLicensesHistory());
    setAdminAuditLogs(getAdminLicenseAuditHistory());
    void refreshCloudDirectory();
  };

  const applyAssignedEmailLicense = useCallback(
    (rec: CloudIssuedLicenseRecord, isAuto = false) => {
      const nextLicense = buildLicenseFromEmailAssignment(rec);
      saveActiveLicense(nextLicense);
      onLicenseChange(nextLicense);

      // Keep business profile shop name synchronized when profile is still default placeholder
      const prof = db.getProfile();
      const currName = (prof?.name || '').trim();
      const isPlaceholderName =
        !currName ||
        currName === 'DUKA OS ENTERPRISE' ||
        currName === 'SMART ERP ENTERPRISE' ||
        currName === 'Free Trial (7 Days)';
      if (isPlaceholderName && rec.clientName && rec.clientName.trim()) {
        db.saveProfile({ ...prof, name: rec.clientName.trim() }, rec.clientEmail || 'System License Gate');
      }

      if (typeof navigator !== 'undefined' && navigator.onLine) {
        void claimOrVerifyLicenseBindingOnline(
          nextLicense.key,
          db.getProfile()?.name || rec.clientName || 'Duka OS Shop',
          nextLicense.keyHash
        )
          .then(() => fetchLicenseBindingForCurrentLicense(nextLicense.key, nextLicense.keyHash))
          .then(info => {
            if (info) setLiveBindingInfo(info);
          })
          .catch(() => {
            // Offline-safe
          });
      }

      void syncLocalToVaultNow();
      void captureOfflineRecoverySnapshot('pre-license', `Email License (${rec.clientEmail})`);
      recordAdminLicenseAudit(
        'KEY_ACTIVATED',
        nextLicense,
        `${isAuto ? 'Auto-activated' : 'Activated'} ${nextLicense.tier} package directly via verified email ${rec.clientEmail} (Expires: ${nextLicense.expiresAt}).`
      );
      db.logAudit(
        'UPDATE',
        'SubscriptionLicense',
        `${isAuto ? 'Auto-activated' : 'Activated'} ${nextLicense.tier} subscription directly via verified email ${rec.clientEmail}`,
        'System License Gate'
      );
      const msg = isSw
        ? `${isAuto ? 'Kifurushi kimewashwa moja kwa moja' : 'Kifurushi kimewashwa'}: ${TIER_CONFIGS[nextLicense.tier].name} kupitia ${rec.clientEmail}.`
        : `${isAuto ? 'Package auto-activated' : 'Package activated'}: ${TIER_CONFIGS[nextLicense.tier].name} via ${rec.clientEmail}.`;
      setAssignedActivatedMsg(msg);
      setActivationSuccess(msg);
      setActivationError('');
    },
    [isSw, onLicenseChange]
  );

  const checkAssignedEmailLicenses = useCallback(
    async (autoActivateIfNeeded = true) => {
      const user = firebaseAuth.currentUser;
      if (!user || !user.emailVerified) {
        setAssignedLicenses([]);
        return;
      }
      setAssignedLoading(true);
      try {
        const list = await fetchAssignedLicensesForCurrentUser();
        setAssignedLicenses(list);
        if (autoActivateIfNeeded && list.length > 0) {
          const top = list[0];
          const isCurrentInactive = Boolean(
            activeLicense.isTrial || activeLicense.revoked || isLicenseExpired(activeLicense)
          );
          const alreadyThisLicense =
            activeLicense.key === `EMAIL-${top.id}` ||
            Boolean(activeLicense.keyHash && top.keyHash && activeLicense.keyHash.toLowerCase() === top.keyHash.toLowerCase());
          if (isCurrentInactive && !alreadyThisLicense) {
            applyAssignedEmailLicense(top, true);
          }
        }
      } catch {
        // Offline-safe
      } finally {
        setAssignedLoading(false);
      }
    },
    [activeLicense, applyAssignedEmailLicense]
  );

  useEffect(() => {
    if (!isOpen) return;
    const unsub = onAuthStateChanged(firebaseAuth, user => {
      setCloudUser(user);
      setCloudEmailVerified(Boolean(user?.emailVerified));
      if (user && user.emailVerified) {
        void checkAssignedEmailLicenses(true);
      } else {
        setAssignedLicenses([]);
        setAssignedActivatedMsg('');
      }
    });
    const onVerified = () => {
      const refreshed = firebaseAuth.currentUser;
      setCloudUser(refreshed);
      setCloudEmailVerified(Boolean(refreshed?.emailVerified));
      if (refreshed && refreshed.emailVerified) {
        void checkAssignedEmailLicenses(true);
      }
    };
    window.addEventListener('cloud-auth-verified', onVerified);
    return () => {
      unsub();
      window.removeEventListener('cloud-auth-verified', onVerified);
    };
  }, [isOpen, checkAssignedEmailLicenses]);

  useEffect(() => {
    if (isOpen) {
      refreshAdminRecords();
      setActivationError('');
      setActivationSuccess('');
      setAssignedActivatedMsg('');
      setGenValidationError('');
      setGenSuccessMessage('');
      setBoundShopNotice(null);
      setIsEditingBoundShop(false);
      setBoundShopInput(db.getProfile()?.name || activeLicense.clientName || '');
      if (firebaseAuth.currentUser?.emailVerified) {
        void checkAssignedEmailLicenses(true);
      }
      if (typeof navigator !== 'undefined' && navigator.onLine && !activeLicense.isTrial) {
        void fetchLicenseBindingForCurrentLicense(activeLicense.key, activeLicense.keyHash)
          .then(info => setLiveBindingInfo(info))
          .catch(() => setLiveBindingInfo(null));
      } else {
        setLiveBindingInfo(null);
      }
      if (expired) {
        setActiveView('activate');
      } else if (lockedFeatureName) {
        setActiveView('packages');
      }
    }
  }, [isOpen, expired, lockedFeatureName]);

  const handleRenameBoundShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setBoundShopNotice(null);
    const cleaned = boundShopInput.trim().replace(/\s+/g, ' ').slice(0, 120);
    if (cleaned.length < 2) {
      setBoundShopNotice({
        type: 'error',
        text: isSw
          ? 'Tafadhali weka jina sahihi la duka (angalau herufi 2).'
          : 'Please enter a valid shop name (at least 2 characters).'
      });
      return;
    }

    setBoundShopSaving(true);
    try {
      const updatedLicense = renameActiveLicenseShop(cleaned);
      onLicenseChange(updatedLicense);

      const profile = db.getProfile();
      db.saveProfile(
        { ...profile, name: cleaned },
        firebaseAuth.currentUser?.email || updatedLicense.assignedEmail || 'Owner'
      );

      markDirtyCloudModuleByStorageKey('SmartERP_Profile');
      markDirtyCloudModuleByStorageKey('SmartERP_ActiveLicense_v1');
      await syncLocalToVaultNow();

      let cloudSyncedLabel = '';
      if (firebaseAuth.currentUser?.emailVerified && typeof navigator !== 'undefined' && navigator.onLine) {
        const res = await renameBoundShopNameInCloud(cleaned, updatedLicense);
        if (res.updatedBinding || res.updatedAccount) {
          cloudSyncedLabel = isSw ? ' na imesawazishwa Cloud mara moja' : ' and synced to Cloud immediately';
        }
        const refreshedBinding = await fetchLicenseBindingForCurrentLicense(
          updatedLicense.key,
          updatedLicense.keyHash
        );
        if (refreshedBinding) setLiveBindingInfo(refreshedBinding);
      }

      setIsEditingBoundShop(false);
      setBoundShopNotice({
        type: 'success',
        text: isSw
          ? `Jina la duka limebadilishwa kuwa "${cleaned}" kwenye token yako${cloudSyncedLabel}!`
          : `Shop name updated to "${cleaned}" on your token${cloudSyncedLabel}!`
      });
      setAdminAuditLogs(getAdminLicenseAuditHistory());
    } catch (err) {
      setBoundShopNotice({
        type: 'error',
        text: err instanceof Error ? err.message : (isSw ? 'Imeshindwa kubadili jina la duka.' : 'Failed to rename shop.')
      });
    } finally {
      setBoundShopSaving(false);
    }
  };

  if (!isOpen && !expired) return null;

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActivationError('');
    setActivationSuccess('');

    const trimmed = activationInput.trim();
    if (!trimmed) {
      setActivationError(isSw ? 'Tafadhali weka kifunguo halali cha mteja.' : 'Please enter a valid customer activation key.');
      return;
    }

    const result = verifyActivationCode(trimmed);
    if (!result.valid || !result.license) {
      setActivationError(result.error || (isSw ? 'Kifunguo si sahihi.' : 'Invalid activation key.'));
      return;
    }

    if (isLicenseExpired(result.license)) {
      setActivationError(
        isSw
          ? `Kifunguo hiki kiliisha muda wake tarehe ${result.license.expiresAt}. Tafadhali wasiliana na msimamizi kupata kifunguo kipya.`
          : `This activation key expired on ${result.license.expiresAt}. Please contact your administrator for a renewal key.`
      );
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      setIsVerifyingCloud(true);
      try {
        await syncTrustedServerTime();
        const cloudCheck = await verifyLicenseWithCloud(result.license.key);
        if (cloudCheck.revoked) {
          setActivationError(
            cloudCheck.bindingConflict ||
              (isSw
                ? 'Kifunguo hiki kimefutwa na msimamizi mtandaoni na hakiwezi kuwashwa.'
                : 'This activation key has been revoked online by the administrator and cannot be activated.')
          );
          setIsVerifyingCloud(false);
          return;
        }
        const shopLabel = db.getProfile()?.name || result.license.clientName || 'Duka OS Shop';
        const bindingCheck = await claimOrVerifyLicenseBindingOnline(result.license.key, shopLabel);
        if (!bindingCheck.allowed) {
          setActivationError(
            bindingCheck.reason ||
              (isSw
                ? 'Kifunguo hiki tayari kimefungwa kwenye duka jingine lililosajiliwa.'
                : 'This activation key is already locked to another registered shop.')
          );
          setIsVerifyingCloud(false);
          return;
        }
      } catch {
        // Allow offline-first activation if cloud verification times out or is unreachable
      } finally {
        setIsVerifyingCloud(false);
      }
    }

    // Bind verified signed-in email and hash onto the activated license so Email <-> Token <-> Shop stays paired
    const verifiedSignedEmail =
      firebaseAuth.currentUser?.emailVerified && firebaseAuth.currentUser?.email
        ? firebaseAuth.currentUser.email.trim().toLowerCase()
        : undefined;
    const finalizedLicense: LicenseInfo = {
      ...result.license,
      keyHash: result.license.keyHash || sha256Hex(result.license.key.trim().toUpperCase()),
      assignedEmail: result.license.assignedEmail || verifiedSignedEmail,
      source: 'key'
    };

    // Always preserve a pre-license offline recovery snapshot before switching licenses
    await captureOfflineRecoverySnapshot(
      'pre-license',
      `Kabla ya Leseni: ${finalizedLicense.tier} (${finalizedLicense.clientName})`,
      true
    );

    saveActiveLicense(finalizedLicense);
    onLicenseChange(finalizedLicense);
    markDirtyCloudModuleByStorageKey('SmartERP_ActiveLicense_v1');
    await syncLocalToVaultNow();
    await captureOfflineRecoverySnapshot(
      'auto',
      `Baada ya Leseni: ${finalizedLicense.tier} (${finalizedLicense.clientName})`,
      true
    );
    if (
      firebaseAuth.currentUser &&
      typeof navigator !== 'undefined' &&
      navigator.onLine
    ) {
      void recordUserRegistrationInCloud(firebaseAuth.currentUser).catch(() => {
        // Offline vault retains changes until next online sync
      });
      if (firebaseAuth.currentUser.emailVerified) {
        void syncWorkspaceToCloud(firebaseAuth.currentUser, { fullSync: true }).catch(() => {
          // Offline vault retains changes until next online sync
        });
      }
    }

    // Record activation in administrator-only license audit log (with masked key)
    recordAdminLicenseAudit(
      'KEY_ACTIVATED',
      result.license,
      `Activated ${result.license.tier} package on terminal for "${result.license.clientName}" (Expires: ${result.license.expiresAt}).`
    );
    refreshAdminRecords();

    db.logAudit(
      'UPDATE',
      'SubscriptionLicense',
      `Activated ${result.license.tier} subscription package for "${result.license.clientName}" (Expires: ${result.license.expiresAt})`,
      'System License Gate'
    );
    setActivationSuccess(
      isSw
        ? `Kifurushi Kimewashwa: ${TIER_CONFIGS[result.license.tier].name} sasa kipo hai kwa ${result.license.clientName}.`
        : `Package Activated: ${TIER_CONFIGS[result.license.tier].name} is now active for ${result.license.clientName}.`
    );
    setActivationInput('');
  };

  const handleVerifyCurrentLicenseOnline = async () => {
    setActivationError('');
    setActivationSuccess('');
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setActivationError(
        isSw
          ? 'Kifaa hakina intaneti sasa. Unganisha intaneti ili kuhakiki hali ya leseni mtandaoni.'
          : 'Device is currently offline. Connect to the internet to verify license status online.'
      );
      return;
    }
    setIsVerifyingCloud(true);
    try {
      const res = await verifyLicenseWithCloud(activeLicense.key);
      const updated = {
        ...activeLicense,
        revoked: res.revoked ? true : false,
        revokedAt: res.revoked ? activeLicense.revokedAt || new Date().toISOString().split('T')[0] : undefined
      };
      if (res.changed || Boolean(activeLicense.revoked) !== res.revoked) {
        saveActiveLicense(updated);
        onLicenseChange(updated);
      }
      if (res.revoked) {
        setActivationError(
          isSw
            ? 'Uhakiki wa Mtandaoni: Leseni hii imefutwa na msimamizi.'
            : 'Cloud Verification: This license has been revoked by the administrator.'
        );
      } else {
        setActivationSuccess(
          isSw
            ? 'Uhakiki Umefaulu: Leseni yako ya kifurushi ni halali na ipo hai.'
            : 'Cloud Verification Passed: Your active subscription license is valid and active.'
        );
      }
    } catch {
      setActivationError(
        isSw
          ? 'Imeshindikana kufikia seva ya leseni mtandaoni sasa. Uhakiki wa offline unaendelea kufanya kazi.'
          : 'Could not reach cloud licensing server right now. Offline verification remains active.'
      );
    } finally {
      setIsVerifyingCloud(false);
    }
  };

  const handleUnlockGenerator = (e: React.FormEvent) => {
    e.preventDefault();
    setAdminAccessError('');

    const emailCandidate = adminEmailInput.trim().toLowerCase();
    const keyCandidate = adminAccessInput.trim();

    if (!emailCandidate) {
      setAdminAccessError(
        isSw
          ? 'Tafadhali weka Barua Pepe ya Msimamizi ili kuendelea.'
          : 'Please enter the Administrator Email address to continue.'
      );
      return;
    }

    if (!keyCandidate) {
      setAdminAccessError(
        isSw
          ? 'Tafadhali weka Kifunguo cha Msimamizi ili kufungua Jenereta ya Msimamizi.'
          : 'Please enter the Administrator Access Key to unlock the Pro Master Key Generator.'
      );
      return;
    }

    if (!isBootstrappedAdminEmail(emailCandidate) || !verifyAdminMasterAccessKey(keyCandidate)) {
      setAdminAccessError(
        isSw
          ? 'Ufikiaji Umekataliwa: Barua Pepe ya Msimamizi au Kifunguo si sahihi. Wasimamizi walioidhinishwa pekee wanaweza kuingia.'
          : 'Access Denied: Invalid Administrator Email or Access Key. Only authorized administrators may access the Pro Master Key Generator.'
      );
      return;
    }

    setIsDistributorUnlocked(true);
    setAdminEmailInput('');
    setAdminAccessInput('');
    setAdminAccessError('');
    refreshAdminRecords();
  };

  const handleLockGenerator = () => {
    setIsDistributorUnlocked(false);
    setAdminEmailInput('');
    setAdminAccessInput('');
    setAdminAccessError('');
    setSelectedLicenseForReview(null);
    setConfirmRevokeId(null);
  };

  const getDurationLabel = (val: string) => {
    switch (val) {
      case '7':
        return '7 Days Free Trial';
      case '30':
        return '30 Days (1 Month)';
      case '90':
        return '90 Days (3 Months)';
      case '150':
        return '150 Days (5 Months — Prof Offer)';
      case '180':
        return '180 Days (6 Months)';
      case '365':
        return '365 Days (1 Year)';
      case 'LIFETIME':
        return 'Lifetime Unlimited';
      default:
        return `${val} Days`;
    }
  };

  const handleGenerateClientKey = (e: React.FormEvent) => {
    e.preventDefault();
    setGenValidationError('');
    setGenSuccessMessage('');

    const client = genClientName.trim();
    if (!client) {
      setGenValidationError('Customer Business or Shop Name is required to generate an activation key.');
      return;
    }
    if (client.length < 2) {
      setGenValidationError('Please enter a valid business or shop name (at least 2 characters).');
      return;
    }
    if (!['Starter', 'Professional', 'Enterprise'].includes(genTier)) {
      setGenValidationError('Please select a valid subscription package tier.');
      return;
    }
    if (!['7', '30', '90', '150', '180', '365', 'LIFETIME'].includes(genDuration)) {
      setGenValidationError('Please select a valid subscription duration.');
      return;
    }

    const durValue = genDuration === 'LIFETIME' ? 'LIFETIME' : Number(genDuration);
    const info = generateActivationCode(genTier, durValue, client);

    const cleanEmail = genClientEmail.trim().toLowerCase();
    const record: GeneratedLicenseRecord = {
      ...info,
      id: `lic-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      durationLabel: getDurationLabel(genDuration),
      customerPhone: genClientPhone.trim(),
      clientEmail: cleanEmail,
      revoked: false
    };

    saveGeneratedLicenseRecord(record);
    void saveIssuedLicenseToCloud(record, cleanEmail).catch(() => {
      // Offline-safe: stored locally even if cloud is offline
    });
    setLatestGenerated(record);
    setIsLatestKeyRevealed(true);
    setGenClientName('');
    setGenClientEmail('');
    setGenSuccessMessage(
      `Generated unique ${TIER_CONFIGS[record.tier].name} activation key for "${record.clientName}".`
    );
    refreshAdminRecords();
  };

  type UnifiedLicenseRow = GeneratedLicenseRecord & {
    keyHash?: string;
    maskedKeyDisplay?: string;
    cloudOnly?: boolean;
  };

  const mergedIssuedLicenses: UnifiedLicenseRow[] = (() => {
    const map = new Map<string, UnifiedLicenseRow>();
    generatedHistory.forEach(item => {
      map.set(item.id, { ...item });
    });
    cloudIssuedLicenses.forEach(cl => {
      const existing = map.get(cl.id);
      if (existing) {
        map.set(cl.id, {
          ...existing,
          clientName: cl.clientName || existing.clientName,
          clientEmail: cl.clientEmail || existing.clientEmail,
          customerPhone: cl.customerPhone || existing.customerPhone,
          tier: cl.tier || existing.tier,
          expiresAt: cl.expiresAt || existing.expiresAt,
          maxBranches: Number(cl.maxBranches || existing.maxBranches || 1),
          durationLabel: cl.durationLabel || existing.durationLabel,
          revoked: Boolean(cl.revoked),
          revokedAt: cl.revokedAt || existing.revokedAt,
          keyHash: cl.keyHash,
          maskedKeyDisplay: cl.maskedKey
        });
      } else {
        map.set(cl.id, {
          id: cl.id,
          key: '',
          keyHash: cl.keyHash,
          maskedKeyDisplay: cl.maskedKey,
          cloudOnly: true,
          tier: cl.tier,
          clientName: cl.clientName,
          clientEmail: cl.clientEmail,
          customerPhone: cl.customerPhone,
          issuedAt: cl.issuedAt,
          expiresAt: cl.expiresAt,
          maxBranches: Number(cl.maxBranches || 1),
          durationLabel: cl.durationLabel || 'Cloud Issued',
          revoked: Boolean(cl.revoked),
          revokedAt: cl.revokedAt || undefined
        });
      }
    });
    return Array.from(map.values());
  })();

  const handleRevokeLicense = (licenseId: string) => {
    const revokedRecord = revokeGeneratedLicense(licenseId);
    const targetRow = mergedIssuedLicenses.find(r => r.id === licenseId);
    const revDate = revokedRecord?.revokedAt || new Date().toISOString().split('T')[0];

    if (revokedRecord || targetRow) {
      const effectiveRow = revokedRecord || targetRow!;
      void revokeIssuedLicenseInCloud(licenseId, revDate, {
        rawKey: effectiveRow.key || undefined,
        keyHash: targetRow?.keyHash,
        tier: effectiveRow.tier,
        expiresAt: effectiveRow.expiresAt,
        maxBranches: effectiveRow.maxBranches
      }).then(() => {
        void refreshCloudDirectory();
      }).catch(() => {
        // Offline-safe
      });
      refreshAdminRecords();
      if (revokedRecord) {
        if (latestGenerated?.id === licenseId) {
          setLatestGenerated(revokedRecord);
        }
        if (selectedLicenseForReview?.id === licenseId) {
          setSelectedLicenseForReview(revokedRecord);
        }
        if (activeLicense.key.trim().toUpperCase() === revokedRecord.key.trim().toUpperCase()) {
          onLicenseChange({
            ...activeLicense,
            revoked: true,
            revokedAt: revokedRecord.revokedAt
          });
        }
      }
      setGenSuccessMessage(`License for "${effectiveRow.clientName}" has been revoked and locked in the cloud.`);
    }
    setConfirmRevokeId(null);
  };

  const handleReactivateLicense = (licenseId: string) => {
    const restoredRecord = unrevokeGeneratedLicense(licenseId);
    const targetRow = mergedIssuedLicenses.find(r => r.id === licenseId);

    if (restoredRecord || targetRow) {
      const effectiveRow = restoredRecord || targetRow!;
      void (async () => {
        if (effectiveRow.key) {
          await reactivateIssuedLicenseInCloud(effectiveRow);
        } else if (targetRow?.keyHash) {
          await updateIssuedLicenseInCloud({
            id: targetRow.id,
            keyHash: targetRow.keyHash,
            clientName: targetRow.clientName,
            clientEmail: targetRow.clientEmail || '',
            customerPhone: targetRow.customerPhone || '',
            tier: targetRow.tier,
            expiresAt: targetRow.expiresAt,
            maxBranches: targetRow.maxBranches,
            durationLabel: targetRow.durationLabel
          });
        }
        void refreshCloudDirectory();
      })().catch(() => {
        // Offline-safe
      });
      refreshAdminRecords();
      if (restoredRecord) {
        if (latestGenerated?.id === licenseId) {
          setLatestGenerated(restoredRecord);
        }
        if (selectedLicenseForReview?.id === licenseId) {
          setSelectedLicenseForReview(restoredRecord);
        }
        if (activeLicense.key.trim().toUpperCase() === restoredRecord.key.trim().toUpperCase()) {
          onLicenseChange({
            ...activeLicense,
            revoked: false,
            revokedAt: undefined
          });
        }
      }
      setGenSuccessMessage(`License for "${effectiveRow.clientName}" has been re-activated in cloud and locally.`);
    }
  };

  const handleOpenEditLicense = (item: UnifiedLicenseRow) => {
    setEditingLicense({
      id: item.id,
      keyHash: item.keyHash,
      rawKey: item.key || undefined,
      clientName: item.clientName || '',
      clientEmail: item.clientEmail || '',
      customerPhone: item.customerPhone || '',
      tier: item.tier,
      expiresAt: item.expiresAt || 'LIFETIME',
      maxBranches: Number(item.maxBranches || 1),
      durationLabel: item.durationLabel || 'Custom'
    });
  };

  const handleSaveEditedLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLicense) return;
    setIsSavingEdit(true);
    try {
      const updatedLocal = updateGeneratedLicenseRecord(editingLicense.id, {
        clientName: editingLicense.clientName,
        clientEmail: editingLicense.clientEmail,
        customerPhone: editingLicense.customerPhone,
        tier: editingLicense.tier,
        expiresAt: editingLicense.expiresAt,
        maxBranches: editingLicense.maxBranches,
        durationLabel: editingLicense.durationLabel
      });

      await updateIssuedLicenseInCloud({
        id: editingLicense.id,
        keyHash: editingLicense.keyHash,
        rawKey: editingLicense.rawKey,
        clientName: editingLicense.clientName,
        clientEmail: editingLicense.clientEmail,
        customerPhone: editingLicense.customerPhone,
        tier: editingLicense.tier,
        expiresAt: editingLicense.expiresAt,
        maxBranches: editingLicense.maxBranches,
        durationLabel: editingLicense.durationLabel
      }).catch(() => false);

      refreshAdminRecords();
      if (updatedLocal && selectedLicenseForReview?.id === editingLicense.id) {
        setSelectedLicenseForReview(updatedLocal);
      }
      if (
        updatedLocal &&
        activeLicense.key.trim().toUpperCase() === updatedLocal.key.trim().toUpperCase()
      ) {
        onLicenseChange({
          ...activeLicense,
          clientName: updatedLocal.clientName,
          tier: updatedLocal.tier,
          expiresAt: updatedLocal.expiresAt,
          maxBranches: updatedLocal.maxBranches
        });
      }
      setGenSuccessMessage(
        `Updated "${editingLicense.clientName}" (${editingLicense.tier}, expires ${editingLicense.expiresAt}).`
      );
      setEditingLicense(null);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleCopyKey = (keyStr: string, id: string) => {
    navigator.clipboard.writeText(keyStr);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2000);
  };

  const toggleTableKeyReveal = (id: string) => {
    setRevealedTableKeys(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSendWhatsAppKey = (record: GeneratedLicenseRecord) => {
    const cleanPhone = (record.customerPhone || '').replace(/\D/g, '');
    const msg =
      `*DUKA OS ENTERPRISE SUITE — OFFICIAL LICENSE KEY*\n` +
      `----------------------------------------\n` +
      `*Client Business:* ${record.clientName}\n` +
      `*Subscription Package:* ${TIER_CONFIGS[record.tier].name}\n` +
      `*Duration:* ${record.durationLabel}\n` +
      `*Creation Date:* ${record.issuedAt}\n` +
      `*Expiry Date:* ${record.expiresAt === 'LIFETIME' ? 'Lifetime Access' : record.expiresAt}\n` +
      `*Max Branches:* ${record.maxBranches >= 999 ? 'Unlimited' : record.maxBranches}\n\n` +
      `*YOUR CUSTOMER ACTIVATION KEY:*\n` +
      `${record.key}\n\n` +
      `----------------------------------------\n` +
      `*How to Activate (Works Online & Offline):*\n` +
      `1. Open Duka OS Enterprise Suite\n` +
      `2. Click the Subscription Package badge in the top bar\n` +
      `3. Open "Enter Activation Code", paste your key, and click "Verify & Activate Package"\n\n` +
      `_Powered by DEV TEK INNOVATION_`;

    const url = cleanPhone
      ? `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(msg)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleApplyLicenseDirectly = async (tier: LicenseTier, durationDays: number | 'LIFETIME', clientName?: string) => {
    const profile = db.getProfile();
    await captureOfflineRecoverySnapshot('pre-license', `Kabla ya Leseni: ${tier}`, true);
    const info = generateActivationCode(tier, durationDays, clientName || profile?.name || 'Duka OS Client');
    saveActiveLicense(info);
    onLicenseChange(info);
    markDirtyCloudModuleByStorageKey('SmartERP_ActiveLicense_v1');
    await syncLocalToVaultNow();
    await captureOfflineRecoverySnapshot('auto', `Baada ya Leseni: ${tier}`, true);
    if (
      firebaseAuth.currentUser?.emailVerified &&
      typeof navigator !== 'undefined' &&
      navigator.onLine
    ) {
      void syncWorkspaceToCloud(firebaseAuth.currentUser, { fullSync: true }).catch(() => {
        // Non-fatal
      });
    }
    recordAdminLicenseAudit(
      'KEY_ACTIVATED',
      info,
      `Applied ${TIER_CONFIGS[tier].name} preview license on active terminal.`
    );
    refreshAdminRecords();
    setActivationSuccess(`Switched active terminal package to ${TIER_CONFIGS[tier].name}.`);
  };

  const renderStatusBadge = (status: LicenseStatus) => {
    if (status === 'Revoked') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-white text-slate-900 border border-slate-900">
          <Ban className="h-3 w-3" />
          <span>Revoked</span>
        </span>
      );
    }
    if (status === 'Expired') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-800 border border-slate-400 border-dashed">
          <AlertTriangle className="h-3 w-3" />
          <span>Expired</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-900 text-white border border-slate-900">
        <CheckCircle2 className="h-3 w-3" />
        <span>Active</span>
      </span>
    );
  };

  // Compute Active vs. Expired vs. Revoked License Counts
  const licenseSummaryStats = (() => {
    let activeCount = 0;
    let expiredCount = 0;
    let revokedCount = 0;

    generatedHistory.forEach(item => {
      const st = getLicenseEffectiveStatus(item);
      if (st === 'Active') activeCount++;
      else if (st === 'Expired') expiredCount++;
      else if (st === 'Revoked') revokedCount++;
    });

    // If no keys have been generated in the registry yet, reflect the current active terminal license
    if (generatedHistory.length === 0 && activeLicense) {
      if (currentEffectiveStatus === 'Active') activeCount = 1;
      else if (currentEffectiveStatus === 'Expired') expiredCount = 1;
      else if (currentEffectiveStatus === 'Revoked') revokedCount = 1;
    }

    const totalCount = activeCount + expiredCount + revokedCount;
    const activePct = totalCount > 0 ? Math.round((activeCount / totalCount) * 100) : 0;
    const expiredPct = totalCount > 0 ? Math.round((expiredCount / totalCount) * 100) : 0;

    return {
      activeCount,
      expiredCount,
      revokedCount,
      totalCount,
      activePct,
      expiredPct,
      statusChartData: [
        { name: 'Active', count: activeCount, color: '#0f172a' },
        { name: 'Expired', count: expiredCount, color: '#64748b' },
        { name: 'Revoked', count: revokedCount, color: '#cbd5e1' }
      ]
    };
  })();

  // Compute 30-Day License Activations & Issuance Trend Data
  const last30DaysTrendData = (() => {
    const days: {
      dateKey: string;
      label: string;
      activations: number;
      issued: number;
    }[] = [];

    const now = new Date();
    const dateMap: Record<string, { activations: number; issued: number }> = {};

    for (let i = 29; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const dateKey = `${yyyy}-${mm}-${dd}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      dateMap[dateKey] = { activations: 0, issued: 0 };
      days.push({ dateKey, label, activations: 0, issued: 0 });
    }

    // Count activation events from administrator audit history
    let recordedActivationEvents = 0;
    adminAuditLogs.forEach(entry => {
      const dateKey = (entry.timestamp || '').slice(0, 10);
      if (dateMap[dateKey]) {
        if (entry.action === 'KEY_ACTIVATED') {
          dateMap[dateKey].activations += 1;
          recordedActivationEvents += 1;
        }
      }
    });

    // Count issued licenses by creation date (and count active issued licenses toward activations if no audit activation log existed for them)
    generatedHistory.forEach(item => {
      const dateKey = (item.issuedAt || '').slice(0, 10);
      if (dateMap[dateKey]) {
        dateMap[dateKey].issued += 1;
        if (recordedActivationEvents === 0 && getLicenseEffectiveStatus(item) === 'Active') {
          dateMap[dateKey].activations += 1;
        }
      }
    });

    // Also include current terminal active license activation date if within last 30 days and no events yet
    if (recordedActivationEvents === 0 && generatedHistory.length === 0 && activeLicense?.issuedAt) {
      const activeDateKey = activeLicense.issuedAt.slice(0, 10);
      if (dateMap[activeDateKey]) {
        dateMap[activeDateKey].activations += 1;
        dateMap[activeDateKey].issued += 1;
      }
    }

    return days.map(day => ({
      ...day,
      activations: dateMap[day.dateKey]?.activations || 0,
      issued: dateMap[day.dateKey]?.issued || 0
    }));
  })();

  const totalActivationsLast30Days = last30DaysTrendData.reduce((sum, d) => sum + d.activations, 0);
  const totalIssuedLast30Days = last30DaysTrendData.reduce((sum, d) => sum + d.issued, 0);

  const isFullScreenGenerator = activeView === 'generator';

  return (
    <div
      className={`fixed inset-0 bg-slate-950/45 backdrop-blur-sm z-[9999] flex overflow-hidden ${
        isFullScreenGenerator
          ? 'p-0 items-stretch justify-stretch'
          : 'items-stretch sm:items-center justify-center p-0 sm:p-6'
      }`}
    >
      <div
        className={`bg-white flex flex-col overflow-hidden w-full ${
          isFullScreenGenerator
            ? 'h-[100dvh] max-w-none max-h-none rounded-none border-0 m-0 shadow-none'
            : 'h-[100dvh] sm:h-auto sm:max-h-[92vh] sm:max-w-5xl rounded-none sm:rounded-2xl border-0 sm:border sm:border-slate-200/90 shadow-none sm:shadow-2xl sm:my-auto'
        }`}
      >
        {/* Top Modal Header — Compact & pinned close button on mobile */}
        <div className="px-4 py-3 sm:p-5 bg-slate-50/90 border-b border-slate-200/80 text-slate-900 flex items-start sm:items-center justify-between gap-3 shrink-0">
          <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="h-9 w-9 sm:h-11 sm:w-11 rounded-lg sm:rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shadow-2xs shrink-0">
              <KeyRound className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 leading-snug">
                  {isSw ? 'Vifurushi & Kifunguo cha Leseni' : 'Subscription Packages & License'}
                </h2>
                <span className="hidden sm:inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                  Powered by DEV TEK INNOVATION
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate sm:whitespace-normal">
                {isSw
                  ? 'Powered by DEV TEK INNOVATION • Online & Offline PWA'
                  : 'Powered by DEV TEK INNOVATION • Online & Offline PWA'}
              </p>
            </div>
          </div>

          {!expired && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
              title={isSw ? 'Funga Dirisha' : 'Close Window'}
              aria-label={isSw ? 'Funga Dirisha' : 'Close Window'}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Active License Summary Banner — Visible pinned on Desktop/Tablet only; renders inside scroll area on Mobile */}
        <div className="hidden sm:flex bg-slate-50 border-b border-slate-200 px-5 py-3 flex-wrap items-center justify-between gap-3 shrink-0 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-slate-500 font-medium">{isSw ? 'Kifurushi cha Sasa:' : 'Current Active Plan:'}</span>
            <span
              className={`px-2.5 py-1 rounded-md font-bold border text-xs flex items-center gap-1.5 ${
                TIER_CONFIGS[activeLicense.tier].badgeColor
              }`}
            >
              <Crown className="h-3.5 w-3.5" />
              <span>{TIER_CONFIGS[activeLicense.tier].name}</span>
            </span>

            {renderStatusBadge(currentEffectiveStatus)}

            {activeLicense.isTrial && !expired && (
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold uppercase tracking-wider">
                {isSw ? 'Majaribio ya Siku 7' : '7-Day Free Trial'}
              </span>
            )}

            <span className="text-slate-300">•</span>
            <span className="text-slate-600 font-medium flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5 text-slate-400" />
              <span>{isSw ? 'Imetolewa kwa:' : 'Licensed to:'}</span>
              <strong className="text-slate-900">{activeLicense.clientName}</strong>
            </span>

            <span className="text-slate-300">•</span>
            <span className="text-slate-600 font-medium flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <LiveLicenseCountdown license={activeLicense} language={language} variant="status" />
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 px-2.5 py-1 rounded-md">
            <HardDrive className="h-3.5 w-3.5 text-teal-700" />
            <span>{isSw ? 'Mtandaoni & Offline' : 'Online & Offline'}</span>
          </div>
        </div>

        {/* Navigation Tabs — Always single clean horizontal row */}
        <div className="px-2 sm:px-5 pt-2 sm:pt-3 border-b border-slate-200 bg-white flex flex-nowrap overflow-x-auto gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView('packages')}
            className={`px-3 sm:px-4 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeView === 'packages'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">{isSw ? 'Vifurushi' : 'Packages'}</span>
            <span className="hidden sm:inline">{isSw ? 'Vifurushi & Daraja' : 'Customer Packages & Tiers'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('activate')}
            className={`px-3 sm:px-4 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              activeView === 'activate'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">{isSw ? 'Weka Kifunguo' : 'Activate'}</span>
            <span className="hidden sm:inline">{isSw ? 'Weka Kifunguo (Activation Code)' : 'Enter Activation Code'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('generator')}
            className={`px-3 sm:px-4 py-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 sm:ml-auto ${
              activeView === 'generator'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">{isSw ? 'Msimamizi' : 'Admin'}</span>
            <span className="hidden sm:inline">{isSw ? 'Jenereta ya Msimamizi' : 'Pro Master Key Generator'}</span>
          </button>
        </div>

        {/* Scrollable Body — Full remaining viewport height on mobile */}
        <div
          className={`overflow-y-auto overscroll-contain flex-1 min-h-0 space-y-4 sm:space-y-5 text-xs ${
            isFullScreenGenerator ? 'p-3.5 sm:p-6 lg:px-8 bg-slate-50/40' : 'p-3.5 sm:p-5'
          }`}
        >
          {/* Compact Mobile-Only Current License Strip (scrolls cleanly with body) */}
          <div className="sm:hidden bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span
                className={`px-2 py-0.5 rounded-md font-bold border text-[11px] flex items-center gap-1 ${
                  TIER_CONFIGS[activeLicense.tier].badgeColor
                }`}
              >
                <Crown className="h-3 w-3" />
                <span>{TIER_CONFIGS[activeLicense.tier].name}</span>
              </span>
              <div className="flex items-center gap-1.5">
                {renderStatusBadge(currentEffectiveStatus)}
                {activeLicense.isTrial && !expired && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold uppercase">
                    {isSw ? 'Trial' : 'Trial'}
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 flex-wrap">
              <span className="flex items-center gap-1 min-w-0">
                <Building2 className="h-3 w-3 text-slate-400 shrink-0" />
                <strong className="text-slate-900 truncate">{activeLicense.clientName}</strong>
              </span>
              <span className="flex items-start gap-1.5 min-w-0">
                <Calendar className="h-3 w-3 text-slate-400 shrink-0 mt-0.5" />
                <span className="min-w-0 leading-snug">
                  <LiveLicenseCountdown license={activeLicense} language={language} variant="status" />
                </span>
              </span>
            </div>
          </div>

          {/* Locked Module Alert Banner */}
          {lockedFeatureName && requiredTier && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-900">
              <div className="flex items-start gap-2.5">
                <Lock className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  {isSw ? (
                    <>Moduli ya <strong>{lockedFeatureName}</strong> inahitaji kifurushi cha <strong>{TIER_CONFIGS[requiredTier].name}</strong> (au zaidi). Weka kifunguo cha mteja kupandisha daraja.</>
                  ) : (
                    <>The <strong>{lockedFeatureName}</strong> module requires the <strong>{TIER_CONFIGS[requiredTier].name}</strong> (or higher). Enter a customer activation code to upgrade.</>
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('activate')}
                className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shrink-0 cursor-pointer transition-colors self-start sm:self-center"
              >
                {isSw ? 'Weka Kifunguo' : 'Enter Activation Code'}
              </button>
            </div>
          )}

          {/* Expired, Clock Tampering, or Revoked Lock Alert Banner */}
          {expired && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-900">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
                <span>
                  <strong>
                    {isClockTampered()
                      ? (isSw ? 'Tarehe ya Kifaa Imebadilishwa Nyuma:' : 'System Clock Rollback Detected:')
                      : currentEffectiveStatus === 'Revoked'
                      ? (isSw ? 'Leseni Imefutwa:' : 'Subscription License Revoked:')
                      : (isSw ? 'Muda wa Kifurushi Umeisha:' : 'Subscription Expired:')}
                  </strong>{' '}
                  {isClockTampered()
                    ? (isSw
                        ? 'Tarehe au saa ya kifaa imerudishwa nyuma. Rejesha saa/tarehe sahihi au unganisha intaneti ili kuendelea.'
                        : 'The device date or time was moved backward. Restore your accurate date/time or reconnect online to continue.')
                    : currentEffectiveStatus === 'Revoked'
                    ? (isSw
                        ? 'Leseni ya kifaa hiki imefutwa au imefungwa kutokana na matumizi ya maduka mengi.'
                        : 'The active license on this terminal has been revoked or locked due to multi-shop sharing.')
                    : (isSw
                        ? `Kifurushi chako kiliisha tarehe ${activeLicense.expiresAt}.`
                        : `Your package expired on ${activeLicense.expiresAt}.`)}{' '}
                  {isSw
                    ? 'Data zako zote za biashara, stoki na mahesabu zipo salama kwenye kifaa hiki. Weka kifunguo halali kuendelea au pakua hifadhi yako muda wowote.'
                    : 'All your business records, inventory, and accounting data are safely stored on this device. Enter a valid activation code or download a backup anytime.'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
                {firebaseAuth.currentUser?.emailVerified && (
                  <button
                    type="button"
                    onClick={() => void checkAssignedEmailLicenses(false)}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{isSw ? 'Hakiki Upya Cloud' : 'Re-Verify Cloud'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleEmergencyJsonExport}
                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-red-200 text-slate-900 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5 text-slate-700" />
                  <span>{isSw ? 'Pakua Backup (.JSON)' : 'Download Backup (.JSON)'}</span>
                </button>
              </div>
            </div>
          )}
          {activationSuccess && (
            <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-slate-900 shrink-0" />
                <span>{activationSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => setActivationSuccess('')}
                className="text-slate-700 hover:text-slate-900 font-bold px-1.5 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* =====================================================================
              TAB 1: CUSTOMER PACKAGES & TIERS
              ===================================================================== */}
          {activeView === 'packages' && (
            <div className="space-y-4">
              {/* First-User Offer Policy Notice */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start sm:items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-amber-100 text-amber-700 border border-amber-200 shrink-0">
                    <Gift className="h-4 w-4" />
                  </div>
                  <div className="text-xs text-slate-800 leading-relaxed">
                    <strong className="text-slate-900">
                      {isSw ? 'Ofa Maalum ya Mtumiaji wa Kwanza:' : 'Special First-User Launch Offers:'}
                    </strong>{' '}
                    {isSw
                      ? 'Lipia kifurushi unachochagua na upate miezi ya nyongeza BURE. Ofa hizi zinatolewa kwa mtumiaji wa kwanza pekee na kwenye kifurushi alicholipia.'
                      : 'Pay for your selected package and get bonus months FREE. Offers apply strictly to first-time users and only on the package paid for.'}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 self-start sm:self-center shrink-0 px-2.5 py-1 rounded-md bg-white border border-amber-300 text-amber-800 text-[10px] font-bold uppercase tracking-wide">
                  {isSw ? 'Mteja Mpya Pekee' : 'First-Time Users'}
                </span>
              </div>

              {/* Billing Period Segmented Toggle (defaults to 1 Month for approachable pricing) */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-2.5 sm:px-3.5 sm:py-2.5">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-900 block">
                    {isSw ? 'Chagua Muda wa Malipo' : 'Choose Billing Period'}
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    {isSw
                      ? 'Lipa kwa mwezi mmoja au chagua miezi mingi kupata ofa ya miezi bure'
                      : 'Pay monthly or switch to multi-month plans for bonus free months'}
                  </span>
                </div>
                <div
                  role="tablist"
                  aria-label={isSw ? 'Muda wa malipo' : 'Billing period'}
                  className="grid grid-cols-4 sm:flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg shrink-0"
                >
                  {(
                    [
                      { id: '1', swLabel: 'Mwezi 1', enLabel: '1 Mo' },
                      { id: '3', swLabel: 'Miezi 3', enLabel: '3 Mos' },
                      { id: '6', swLabel: 'Miezi 6', enLabel: '6 Mos' },
                      { id: '12', swLabel: 'Mwaka 1', enLabel: '1 Yr' }
                    ] as const
                  ).map(opt => {
                    const active = billingPeriod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setBillingPeriod(opt.id)}
                        className={`min-h-[36px] px-2 sm:px-3 py-1.5 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white shadow-2xs'
                            : 'text-slate-700 hover:text-slate-900 hover:bg-white/70'
                        }`}
                      >
                        {isSw ? opt.swLabel : opt.enLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 items-stretch">
                {(['Starter', 'Professional', 'Enterprise'] as LicenseTier[]).map(tierKey => {
                  const cfg = TIER_CONFIGS[tierKey];
                  const offer = FEATURED_PACKAGE_OFFERS[tierKey];
                  const priceInfo = getPackageOfferInfo(tierKey, billingPeriod);
                  const monthsNum = Number(billingPeriod);
                  const monthlyRate = Math.round(priceInfo.price / monthsNum);
                  const periodLabelSw =
                    billingPeriod === '1'
                      ? 'Mwezi 1'
                      : billingPeriod === '12'
                      ? 'Mwaka 1'
                      : `Miezi ${billingPeriod}`;
                  const periodLabelEn =
                    billingPeriod === '1'
                      ? '1 Month'
                      : billingPeriod === '12'
                      ? '1 Year'
                      : `${billingPeriod} Months`;
                  const isPaidCurrent = activeLicense.tier === tierKey && !expired && !activeLicense.isTrial;
                  const isTrialCurrent = activeLicense.tier === tierKey && !expired && Boolean(activeLicense.isTrial);
                  const isHighlighted = tierKey === 'Professional';
                  const hasOfferOnSelectedPeriod = Boolean(priceInfo.bonusMonths && priceInfo.totalMonths);
                  const offerPeriodLabelSw = offer.baseDurationSw;
                  const offerPeriodLabelEn = offer.baseDurationEn;
                  const effectiveMonthlyWithBonus = hasOfferOnSelectedPeriod && priceInfo.totalMonths
                    ? Math.round(priceInfo.price / priceInfo.totalMonths)
                    : null;

                  return (
                    <div
                      key={tierKey}
                      className={`rounded-xl border p-4 flex flex-col justify-between transition-all ${
                        isPaidCurrent
                          ? 'border-teal-600 bg-teal-50/30 ring-1 ring-teal-600 shadow-sm'
                          : isTrialCurrent
                          ? 'border-amber-400 bg-amber-50/20 ring-1 ring-amber-300'
                          : isHighlighted
                          ? 'border-teal-300 bg-white shadow-sm hover:border-teal-400'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="space-y-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${cfg.badgeColor}`}>
                            {cfg.name}
                          </span>
                          {isPaidCurrent && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-teal-700 px-2 py-0.5 rounded">
                              {isSw ? 'Kifurushi Hai' : 'Active Plan'}
                            </span>
                          )}
                          {isTrialCurrent && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-2 py-0.5 rounded border border-amber-300">
                              {isSw ? 'Majaribio Siku 7' : '7-Day Trial'}
                            </span>
                          )}
                          {!isPaidCurrent && !isTrialCurrent && isHighlighted && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                              {isSw ? 'Chaguo Bora' : 'Popular'}
                            </span>
                          )}
                        </div>

                        <div>
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-xl font-black text-slate-900 tabular-nums whitespace-nowrap">
                              TZS {(billingPeriod === '1' ? priceInfo.price : monthlyRate).toLocaleString()}
                            </span>
                            <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                              / {isSw ? 'mwezi' : 'month'}
                            </span>
                          </div>
                          {billingPeriod !== '1' ? (
                            <div className="text-[11px] text-slate-600 mt-0.5 font-medium tabular-nums">
                              {isSw
                                ? `Jumla: TZS ${priceInfo.price.toLocaleString()} kwa ${periodLabelSw}`
                                : `Total: TZS ${priceInfo.price.toLocaleString()} for ${periodLabelEn}`}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {isSw ? 'Malipo nafuu ya mwezi mmoja' : 'Flexible single-month billing'}
                            </div>
                          )}
                          <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">{cfg.tagline}</p>
                        </div>

                        {/* Contextual Bonus Offer or Savings Callout */}
                        {hasOfferOnSelectedPeriod ? (
                          <div
                            className={`rounded-lg border px-3 py-2.5 space-y-1 ${
                              tierKey === 'Enterprise'
                                ? 'bg-emerald-50 border-emerald-200'
                                : tierKey === 'Professional'
                                ? 'bg-teal-50 border-teal-200'
                                : 'bg-amber-50 border-amber-200'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wide ${
                                  tierKey === 'Enterprise'
                                    ? 'text-emerald-800'
                                    : tierKey === 'Professional'
                                    ? 'text-teal-800'
                                    : 'text-amber-800'
                                }`}
                              >
                                <Gift className="h-3.5 w-3.5 shrink-0" />
                                <span>{isSw ? offer.offerBadgeSw : offer.offerBadgeEn}</span>
                              </span>
                              <span className="text-[10px] font-bold text-slate-700 whitespace-nowrap tabular-nums">
                                {isSw ? `Jumla: ${offer.totalDurationSw}` : `Total: ${offer.totalDurationEn}`}
                              </span>
                            </div>
                            <p className="text-[11px] font-medium text-slate-700 leading-snug">
                              {isSw ? offer.offerSummarySw : offer.offerSummaryEn}
                            </p>
                            {effectiveMonthlyWithBonus && (
                              <p className="text-[10px] font-semibold text-slate-600 tabular-nums">
                                {isSw
                                  ? `Sawa na ~TZS ${effectiveMonthlyWithBonus.toLocaleString()}/mwezi kwa miezi ${priceInfo.totalMonths}`
                                  : `Effective ~TZS ${effectiveMonthlyWithBonus.toLocaleString()}/mo over ${priceInfo.totalMonths} months`}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 space-y-1">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-800">
                                <Gift className="h-3.5 w-3.5 text-teal-700 shrink-0" />
                                <span>
                                  {priceInfo.discountLabel
                                    ? priceInfo.discountLabel
                                    : isSw
                                    ? `Ofa ya +${offer.bonusMonths} Miezi Bure`
                                    : `+${offer.bonusMonths} Months Free Offer`}
                                </span>
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setBillingPeriod(offer.basePeriod as '1' | '3' | '6' | '12')}
                              className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 hover:underline text-left cursor-pointer"
                            >
                              {isSw
                                ? `Ona ofa ya ${offerPeriodLabelSw} (+${offer.bonusMonths} bure) →`
                                : `View ${offerPeriodLabelEn} offer (+${offer.bonusMonths} free) →`}
                            </button>
                          </div>
                        )}

                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            {isSw ? `Uwezo Uliojumuishwa (Moduli ${cfg.allowedTabs.length})` : `Included Capabilities (${cfg.allowedTabs.length} Modules)`}
                          </span>
                          <ul className="space-y-1.5">
                            {cfg.features.map((feat, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-slate-700 text-[11px]">
                                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 shrink-0 mt-0.5" />
                                <span>{feat}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="pt-4 mt-4 border-t border-slate-100 flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setReqTier(cfg.id);
                            setReqMonths(billingPeriod);
                            setActiveView('activate');
                          }}
                          className={`w-full py-2.5 px-3 rounded-lg font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap ${
                            isPaidCurrent
                              ? 'bg-white border border-slate-300 text-slate-800 hover:bg-slate-50'
                              : 'bg-teal-700 hover:bg-teal-800 text-white shadow-2xs'
                          }`}
                        >
                          {isPaidCurrent
                            ? (isSw ? 'Ongeza Muda / Weka Kifunguo Kipya' : 'Extend / Enter New Code')
                            : (isSw ? `Chagua ${cfg.id} (${periodLabelSw})` : `Choose ${cfg.id} (${periodLabelEn})`)}
                        </button>
                        <a
                          href={buildDevTekRenewalWhatsAppUrl(activeLicense, db.getProfile()?.name, cfg.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Send className="h-3 w-3 text-teal-700 shrink-0" />
                          <span>{isSw ? `Omba Kifunguo cha ${cfg.id} WhatsApp` : `Request ${cfg.id} Key on WhatsApp`}</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Official Lipa Namba Strip */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-2xs">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowLipaQrModal(true)}
                    className="h-14 w-14 rounded-lg border border-slate-200 overflow-hidden shrink-0 bg-white cursor-pointer hover:ring-2 hover:ring-teal-600/30 transition-all"
                    title={isSw ? 'Bonyeza kukuza QR ya malipo' : 'Tap to enlarge payment QR'}
                  >
                    <img
                      src={DEV_TEK_LIPA_QR_IMAGE}
                      alt={`${DEV_TEK_LIPA_NAME} Lipa Namba ${DEV_TEK_LIPA_NUMBER} QR`}
                      className="h-full w-full object-cover object-top"
                    />
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                        {DEV_TEK_LIPA_PROVIDER}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600">
                        {isSw ? 'Lipa kutoka mitandao yote na Benki' : 'All mobile networks & banks'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-2 mt-1">
                      <span className="text-xs font-semibold text-slate-600">
                        {isSw ? 'Lipa Namba:' : 'Paybill / Lipa:'}
                      </span>
                      <strong className="font-mono text-base font-black text-slate-900 tracking-wide">
                        {DEV_TEK_LIPA_NUMBER}
                      </strong>
                      <span className="text-xs font-bold text-slate-800">{DEV_TEK_LIPA_NAME}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(DEV_TEK_LIPA_NUMBER);
                      setCopiedLipa(true);
                      setTimeout(() => setCopiedLipa(false), 2000);
                    }}
                    className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedLipa ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedLipa ? (isSw ? 'Imenakiliwa' : 'Copied') : (isSw ? 'Nakili Namba' : 'Copy Number')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLipaQrModal(true)}
                    className="px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>{isSw ? 'Angalia QR' : 'View QR'}</span>
                  </button>
                </div>
              </div>

              {/* Hybrid Offline & Online Architecture Note */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 shrink-0">
                    <Wifi className="h-4 w-4 text-slate-800" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900 text-xs">
                      {isSw ? 'Mfumo Unafanya Kazi 100% Mtandaoni na Offline (PWA)' : '100% Offline & Online Hybrid Operation (PWA Enabled)'}
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      {isSw
                        ? <>Mara baada ya kuweka kifunguo, Duka OS inafanya kazi <strong>Offline</strong> (mauzo ya POS, kusasisha stoki, ankara, leja za fedha na PDF bila intaneti) na <strong>Online</strong> (kutuma WhatsApp, email, na hifadhi ya mtandaoni).</>
                        : <>Once activated, your Duka OS package works both <strong>Offline</strong> (POS sales, stock updates, invoicing, accounting ledgers, and PDF downloads run locally without internet) and <strong>Online</strong> (WhatsApp sharing, email dispatch, and cloud backup sync).</>}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              TAB 2: CUSTOMER ACTIVATION CODE INPUT
              ===================================================================== */}
          {activeView === 'activate' && (
            <div className="max-w-2xl mx-auto space-y-4 py-1">
              {/* My Active License, Token Viewer & Bound Shop Rename Card */}
              <div
                className={`bg-white border rounded-xl p-4 sm:p-5 space-y-3.5 shadow-2xs ${
                  integrityTampered
                    ? 'border-red-400 bg-red-50/40'
                    : expired
                      ? 'border-amber-300'
                      : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 ${
                        integrityTampered
                          ? 'bg-red-100 border-red-300 text-red-700'
                          : expired
                            ? 'bg-amber-50 border-amber-200 text-amber-700'
                            : 'bg-teal-50 border-teal-200 text-teal-800'
                      }`}
                    >
                      <ShieldCheck className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-slate-900 leading-snug">
                        {isSw ? 'Leseni Yangu, Token & Jina la Duka' : 'My Active License, Token & Shop Binding'}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {isSw
                          ? 'Tazama token yako kwa usalama, hakiki email iliyofungwa, na badili jina la duka linaloendana na token.'
                          : 'View your active token securely, inspect its bound email, and update your linked shop name.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {renderStatusBadge(currentEffectiveStatus)}
                    {integrityTampered && (
                      <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold uppercase tracking-wide">
                        {isSw ? 'Imechezewa' : 'Tamper Alert'}
                      </span>
                    )}
                  </div>
                </div>

                {integrityTampered && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-900 text-[11px] font-semibold flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" />
                    <span>
                      {isSw
                        ? 'Tahadhari ya Usalama: Mabadiliko yasiyo rasmi yamegunduliwa kwenye rekodi ya leseni ya kifaa hiki. Tafadhali ingia kwa Email au weka tena kifunguo halali.'
                        : 'Security Alert: Unauthorized local modification was detected on this device license record. Please sign in with your verified email or re-enter a valid activation key.'}
                    </span>
                  </div>
                )}

                {/* Active Token Row with Eye Toggle & Copy */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      {isSw ? 'Token / Kifunguo Chako cha Sasa' : 'Your Active Token / Key'}
                    </span>
                    <span className="text-[10px] font-semibold text-teal-700">
                      {activeLicense.source === 'email'
                        ? isSw
                          ? 'Imeunganishwa na Email'
                          : 'Email Auto-Bound'
                        : activeLicense.isTrial
                          ? isSw
                            ? 'Majaribio ya Siku 7'
                            : '7-Day Free Trial'
                          : isSw
                            ? 'Token ya Mteja'
                            : 'Activation Token'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-3 py-2 font-mono text-xs font-bold text-slate-900 tracking-wide truncate select-all">
                      {showMyToken ? activeLicense.key : maskActivationKey(activeLicense.key)}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowMyToken(prev => !prev)}
                      className="h-9 px-2.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                      title={showMyToken ? (isSw ? 'Ficha Token' : 'Hide Token') : (isSw ? 'Onyesha Token' : 'Show Token')}
                    >
                      {showMyToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span className="hidden sm:inline">{showMyToken ? (isSw ? 'Ficha' : 'Hide') : (isSw ? 'Ona' : 'Show')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(activeLicense.key);
                        setCopiedMyToken(true);
                        setTimeout(() => setCopiedMyToken(false), 1800);
                      }}
                      className="h-9 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                      title={isSw ? 'Nakili Token' : 'Copy Token'}
                    >
                      {copiedMyToken ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span className="hidden sm:inline">{copiedMyToken ? (isSw ? 'Imenakiliwa' : 'Copied') : (isSw ? 'Nakili' : 'Copy')}</span>
                    </button>
                  </div>
                </div>

                {/* Bound Shop Name (Inline Rename) & Bound Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Building2 className="h-3 w-3 text-slate-400" />
                        <span>{isSw ? 'Jina la Duka (Kwenye Token)' : 'Bound Shop Name'}</span>
                      </span>
                      {!isEditingBoundShop && !integrityTampered && (
                        <button
                          type="button"
                          onClick={() => {
                            setBoundShopInput(db.getProfile()?.name || activeLicense.clientName || '');
                            setBoundShopNotice(null);
                            setIsEditingBoundShop(true);
                          }}
                          className="text-[10.5px] font-bold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>{isSw ? 'Badili' : 'Rename'}</span>
                        </button>
                      )}
                    </div>

                    {isEditingBoundShop ? (
                      <form onSubmit={e => void handleRenameBoundShop(e)} className="flex flex-col gap-1.5">
                        <input
                          type="text"
                          value={boundShopInput}
                          onChange={e => setBoundShopInput(e.target.value)}
                          maxLength={120}
                          placeholder={isSw ? 'Andika jina jipya la duka' : 'Enter new shop name'}
                          className="w-full bg-white border border-slate-300 rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                          required
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="submit"
                            disabled={boundShopSaving}
                            className="flex-1 py-1.5 px-2.5 rounded-md bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                          >
                            {boundShopSaving
                              ? isSw ? 'Inahifadhi...' : 'Saving...'
                              : isSw ? 'Hifadhi Jina' : 'Save Name'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setIsEditingBoundShop(false);
                              setBoundShopNotice(null);
                            }}
                            className="py-1.5 px-2.5 rounded-md bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer hover:bg-slate-100"
                          >
                            {isSw ? 'Ghairi' : 'Cancel'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {liveBindingInfo?.boundShopLabel || db.getProfile()?.name || activeLicense.clientName}
                        </div>
                        {activeLicense.clientName &&
                          activeLicense.clientName !== (db.getProfile()?.name || '') && (
                            <div className="text-[10px] text-slate-500 truncate">
                              {isSw ? 'Kwenye Leseni' : 'On License'}: {activeLicense.clientName}
                            </div>
                          )}
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Mail className="h-3 w-3 text-slate-400" />
                        <span>{isSw ? 'Email Iliyofungwa' : 'Bound Email'}</span>
                      </span>
                      {(activeLicense.assignedEmail || (cloudUser && cloudEmailVerified)) && (
                        <span className="text-[10px] font-bold text-emerald-700 inline-flex items-center gap-0.5">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>{isSw ? 'Imethibitishwa' : 'Verified'}</span>
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {activeLicense.assignedEmail ||
                        cloudUser?.email ||
                        (isSw ? 'Haijaunganishwa na Email' : 'Not linked to an email yet')}
                    </div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {liveBindingInfo
                        ? isSw
                          ? 'Ulinzi wa Duka 1 / Email 1 Umewashwa'
                          : '1-Shop / 1-Email Cloud Lock Active'
                        : isSw
                          ? 'Ingia na Gmail hapa chini kufunga moja kwa moja'
                          : 'Sign in with Gmail below to lock automatically'}
                    </div>
                  </div>
                </div>

                {boundShopNotice && (
                  <div
                    className={`p-2.5 rounded-lg border text-[11px] font-semibold flex items-center gap-2 ${
                      boundShopNotice.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-900'
                    }`}
                  >
                    {boundShopNotice.type === 'success' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-red-700 shrink-0" />
                    )}
                    <span>{boundShopNotice.text}</span>
                  </div>
                )}

                {/* License Details Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-[11px]">
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <span className="text-[10px] text-slate-500 block">{isSw ? 'Kifurushi' : 'Plan Tier'}</span>
                    <strong className="text-slate-900">{TIER_CONFIGS[activeLicense.tier].name.replace(' Package', '')}</strong>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <span className="text-[10px] text-slate-500 block">{isSw ? 'Matawi Yanayoruhusiwa' : 'Max Branches'}</span>
                    <strong className="text-slate-900 font-mono">
                      {activeLicense.maxBranches >= 999 ? (isSw ? 'Bila Kikomo' : 'Unlimited') : activeLicense.maxBranches}
                    </strong>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <span className="text-[10px] text-slate-500 block">{isSw ? 'Imetolewa Tarehe' : 'Issued On'}</span>
                    <strong className="text-slate-900 font-mono">{activeLicense.issuedAt}</strong>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <span className="text-[10px] text-slate-500 block">{isSw ? 'Mwisho wa Muda' : 'Expires On'}</span>
                    <strong className="text-slate-900 font-mono">
                      {activeLicense.expiresAt === 'LIFETIME' ? (isSw ? 'Maisha' : 'Lifetime') : activeLicense.expiresAt}
                    </strong>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <span className="text-[10px] text-slate-500 block">{isSw ? 'Muda Uliobaki' : 'Remaining'}</span>
                    <div className="font-semibold text-slate-900 truncate">
                      <LiveLicenseCountdown license={activeLicense} language={language} variant="status" />
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-lg px-2.5 py-2 flex items-center justify-between gap-1">
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-500 block">{isSw ? 'ID ya Kifaa' : 'Device ID'}</span>
                      <strong className="text-slate-900 font-mono text-[10.5px] truncate block">
                        {deviceInstallId.slice(0, 14)}…
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(deviceInstallId);
                        setCopiedMyDevice(true);
                        setTimeout(() => setCopiedMyDevice(false), 1500);
                      }}
                      className="p-1 rounded hover:bg-slate-100 text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
                      title={isSw ? 'Nakili ID ya Kifaa' : 'Copy full Device ID'}
                    >
                      {copiedMyDevice ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Direct Email / Gmail Login & Auto-Accept Assigned License */}
              <div className="bg-white border border-teal-200 rounded-xl p-4 sm:p-5 space-y-3.5 shadow-2xs">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-800 shrink-0">
                      <Mail className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm text-slate-900">
                        {isSw
                          ? 'Ingia kwa Email / Gmail (Washa Kifurushi Moja kwa Moja)'
                          : 'Sign In with Email / Gmail (Direct Auto-Activation)'}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {isSw
                          ? 'Kama msimamizi ametengeneza kifurushi kwa email yako, ingia hapa chini kikubalike moja kwa moja bila kuhitaji kunakili kodi.'
                          : 'If your administrator issued a package for your email, sign in below to accept it directly without typing a code.'}
                      </p>
                    </div>
                  </div>
                </div>

                <CloudAuthForm
                  compact
                  user={cloudUser}
                  emailVerified={cloudEmailVerified}
                  language={language}
                  onAuthenticated={signedUser => {
                    setCloudUser(signedUser);
                    setCloudEmailVerified(Boolean(signedUser.emailVerified));
                    if (signedUser.emailVerified) {
                      void checkAssignedEmailLicenses(true);
                    }
                  }}
                  onVerified={verifiedUser => {
                    setCloudUser(verifiedUser);
                    setCloudEmailVerified(true);
                    void checkAssignedEmailLicenses(true);
                  }}
                />

                {cloudUser && cloudEmailVerified && (
                  <div className="space-y-2.5 pt-1">
                    {assignedActivatedMsg && (
                      <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-semibold flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{assignedActivatedMsg}</span>
                      </div>
                    )}

                    {assignedLoading ? (
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-[11px] flex items-center gap-2">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin text-teal-700 shrink-0" />
                        <span>
                          {isSw
                            ? `Inatafuta kifurushi kilichounganishwa na ${cloudUser.email}...`
                            : `Checking for packages assigned to ${cloudUser.email}...`}
                        </span>
                      </div>
                    ) : assignedLicenses.length > 0 ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-teal-800 uppercase tracking-wide">
                            {isSw
                              ? `Kifurushi Kimepatikana (${assignedLicenses.length})`
                              : `Assigned Package Found (${assignedLicenses.length})`}
                          </span>
                          <button
                            type="button"
                            onClick={() => void checkAssignedEmailLicenses(false)}
                            className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>{isSw ? 'Onyesha Upya' : 'Refresh'}</span>
                          </button>
                        </div>

                        {assignedLicenses.map(rec => {
                          const isCurrent =
                            activeLicense.key === `EMAIL-${rec.id}` ||
                            Boolean(
                              activeLicense.keyHash &&
                                rec.keyHash &&
                                activeLicense.keyHash.toLowerCase() === rec.keyHash.toLowerCase()
                            );
                          return (
                            <div
                              key={rec.id}
                              className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-extrabold text-slate-900">
                                    {TIER_CONFIGS[rec.tier].name}
                                  </span>
                                  {isCurrent && (
                                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold uppercase">
                                      {isSw ? 'INATUMIKA SASA' : 'ACTIVE NOW'}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-700">
                                  {rec.clientName} •{' '}
                                  <strong className="font-mono text-slate-900">
                                    {rec.expiresAt === 'LIFETIME'
                                      ? isSw ? 'Leseni ya Maisha' : 'Lifetime'
                                      : `${isSw ? 'Mwisho' : 'Expires'}: ${rec.expiresAt}`}
                                  </strong>
                                </div>
                                <div className="text-[10px] font-mono text-slate-500 truncate">
                                  {rec.maskedKey} {rec.durationLabel ? `• ${rec.durationLabel}` : ''}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => applyAssignedEmailLicense(rec, false)}
                                className={`shrink-0 px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                  isCurrent
                                    ? 'bg-white border border-teal-300 text-teal-800 hover:bg-teal-100/60'
                                    : 'bg-teal-700 hover:bg-teal-800 text-white shadow-2xs'
                                }`}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>
                                  {isCurrent
                                    ? isSw ? 'Sasisha / Tumia' : 'Re-sync'
                                    : isSw ? 'Washa Moja kwa Moja' : 'Activate Now'}
                                </span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          {isSw
                            ? `Hakuna kifurushi kilichounganishwa na ${cloudUser.email} bado. Unaweza pia kuweka kifunguo (DUKAOS-...) hapa chini.`
                            : `No package assigned to ${cloudUser.email} yet. You can also enter a manual key (DUKAOS-...) below.`}
                        </span>
                        <button
                          type="button"
                          onClick={() => void checkAssignedEmailLicenses(true)}
                          className="text-teal-700 hover:text-teal-900 font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>{isSw ? 'Angalia Tena' : 'Check Again'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-800">
                    <KeyRound className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      {isSw ? 'Au Weka Kifunguo cha Mteja (Activation Code)' : 'Or Enter Customer Activation Code'}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {isSw
                        ? 'Weka kifunguo maalum kilichotolewa kwa biashara yako ili kufungua au kuongeza muda wa kifurushi.'
                        : 'Enter the unique customer activation key issued for your business to unlock or renew your package.'}
                    </p>
                  </div>
                </div>

                <form onSubmit={handleActivateSubmit} className="space-y-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {isSw ? 'Kifunguo cha Kuwasha Kifurushi' : 'Customer Activation Key'}
                    </label>
                    <input
                      type="text"
                      value={activationInput}
                      onChange={e => setActivationInput(e.target.value)}
                      placeholder="DUKAOS-XXXX-XXXX-XXXX"
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3.5 py-2.5 font-mono text-xs text-slate-900 uppercase focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                      required
                    />
                  </div>

                  {activationError && (
                    <div className="p-3 rounded-lg bg-slate-100 border border-slate-400 text-slate-900 text-[11px] font-medium flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-slate-900" />
                      <span>{activationError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isVerifyingCloud}
                      onClick={() => void handleVerifyCurrentLicenseOnline()}
                      className="w-full sm:w-auto px-3.5 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isVerifyingCloud ? 'animate-spin' : ''}`} />
                      <span>
                        {isVerifyingCloud
                          ? (isSw ? 'Inahakiki Mtandaoni...' : 'Checking Cloud...')
                          : (isSw ? 'Hakiki Leseni ya Sasa Mtandaoni' : 'Verify Current License Online')}
                      </span>
                    </button>
                    <button
                      type="submit"
                      disabled={isVerifyingCloud}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer transition-colors shadow-xs disabled:opacity-60"
                    >
                      {isVerifyingCloud
                        ? (isSw ? 'Inahakiki...' : 'Verifying Online...')
                        : (isSw ? 'Hakiki & Washa Kifurushi' : 'Verify & Activate Package')}
                    </button>
                  </div>
                </form>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-slate-900 border border-slate-900 text-white shrink-0">
                      <Smartphone className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs">
                        {isSw
                          ? 'Lipia & Omba Kifunguo Moja kwa Moja (M-Pesa / Lipa Namba)'
                          : 'Self-Service Payment & Renewal Request (Mobile Money / WhatsApp)'}
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        {isSw
                          ? `Chagua kifurushi na muda, lipia kwenda Lipa Namba ${DEV_TEK_LIPA_NUMBER} (${DEV_TEK_LIPA_NAME}), kisha tuma kumbukumbu ya muamala.`
                          : `Select your plan and duration, pay to Lipa Namba ${DEV_TEK_LIPA_NUMBER} (${DEV_TEK_LIPA_NAME}), and send your transaction code for activation.`}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      {isSw ? 'Jumla ya Malipo:' : 'Estimated Total:'}
                    </span>
                    <div className="flex items-center gap-1.5 justify-end flex-wrap">
                      {getPackageDiscountLabel(reqTier, reqMonths) && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold uppercase">
                          {getPackageDiscountLabel(reqTier, reqMonths)}
                        </span>
                      )}
                      <strong className="font-mono text-sm font-black text-slate-900 tabular-nums">
                        TZS {getPackageTotalTzs(reqTier, reqMonths).toLocaleString()}
                      </strong>
                    </div>
                    {getPackageOfferInfo(reqTier, reqMonths).bonusMonths ? (
                      <span className="text-[10px] font-semibold text-teal-700 block mt-0.5">
                        {isSw
                          ? `Jumla ya muda: Miezi ${getPackageOfferInfo(reqTier, reqMonths).totalMonths} (Mtumiaji wa kwanza)`
                          : `Total access: ${getPackageOfferInfo(reqTier, reqMonths).totalMonths} months (First-time user)`}
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Official Mixx by Yas / TIPS Lipa Namba Card */}
                <div className="bg-white border border-teal-200 rounded-xl p-3.5 flex flex-col sm:flex-row items-center gap-4 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setShowLipaQrModal(true)}
                    className="group relative w-28 sm:w-24 aspect-[3/4] rounded-lg border border-slate-200 overflow-hidden bg-slate-900 shrink-0 cursor-pointer"
                    title={isSw ? 'Bonyeza kukuza QR ya malipo' : 'Click to enlarge payment QR'}
                  >
                    <img
                      src={DEV_TEK_LIPA_QR_IMAGE}
                      alt={`${DEV_TEK_LIPA_NAME} Lipa Namba ${DEV_TEK_LIPA_NUMBER} QR`}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-slate-900/85 text-white text-[9px] font-bold py-1 text-center group-hover:bg-teal-700 transition-colors">
                      {isSw ? 'Kuza QR' : 'Zoom QR'}
                    </span>
                  </button>

                  <div className="flex-1 w-full space-y-2 text-center sm:text-left">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-bold uppercase tracking-wide">
                        {DEV_TEK_LIPA_PROVIDER}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                        {isSw ? 'Mitandao yote na Benki' : 'All networks & Banks'}
                      </span>
                    </div>

                    <div className="space-y-0.5">
                      <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                        {isSw ? 'Lipa Namba Rasmi' : 'Official Lipa Namba'}
                      </div>
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                        <strong className="font-mono text-2xl font-black text-slate-900 tracking-wider select-all">
                          {DEV_TEK_LIPA_NUMBER}
                        </strong>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(DEV_TEK_LIPA_NUMBER);
                            setCopiedLipa(true);
                            setTimeout(() => setCopiedLipa(false), 2000);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedLipa ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                          <span>{copiedLipa ? (isSw ? 'Imenakiliwa!' : 'Copied!') : (isSw ? 'Nakili' : 'Copy')}</span>
                        </button>
                      </div>
                      <div className="text-xs font-extrabold text-slate-800">
                        {isSw ? 'Jina la Akaunti:' : 'Account Name:'} <span className="text-teal-800">{DEV_TEK_LIPA_NAME}</span>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500 leading-snug">
                      {isSw
                        ? 'Scan QR code hii au tumia Lipa Namba kutoka M-Pesa, Mixx by Yas, Airtel Money, HaloPesa au Benki yoyote, kisha weka kumbukumbu ya muamala hapa chini.'
                        : 'Scan this QR code or pay using Lipa Namba from M-Pesa, Mixx by Yas, Airtel Money, HaloPesa, or any Bank, then enter your transaction reference below.'}
                    </p>
                  </div>
                </div>

                {reqSubmittedMsg && (
                  <div className="p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-[11px] font-semibold flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0" />
                    <span>{reqSubmittedMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      {isSw ? 'Kifurushi' : 'Package Tier'}
                    </label>
                    <select
                      value={reqTier}
                      onChange={e => {
                        const nextTier = e.target.value as LicenseTier;
                        setReqTier(nextTier);
                        setReqMonths(FEATURED_PACKAGE_OFFERS[nextTier].basePeriod);
                      }}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-900"
                    >
                      {(['Starter', 'Professional', 'Enterprise'] as LicenseTier[]).map(tk => {
                        const offer = FEATURED_PACKAGE_OFFERS[tk];
                        return (
                          <option key={tk} value={tk}>
                            {tk} (TZS {offer.priceTzs.toLocaleString()} / {isSw ? offer.baseDurationSw : offer.baseDurationEn})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      {isSw ? 'Muda wa Leseni' : 'Duration'}
                    </label>
                    <select
                      value={reqMonths}
                      onChange={e => setReqMonths(e.target.value as '1' | '3' | '6' | '12' | 'LIFETIME')}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-900"
                    >
                      {(['1', '3', '6', '12'] as const).map(p => {
                        const info = getPackageOfferInfo(reqTier, p);
                        const baseLabel =
                          p === '1'
                            ? isSw ? 'Mwezi 1' : '1 Month'
                            : p === '12'
                            ? isSw ? 'Mwaka 1' : '1 Year'
                            : isSw ? `Miezi ${p}` : `${p} Months`;
                        const tag = info.discountLabel ? ` (${info.discountLabel})` : '';
                        return (
                          <option key={p} value={p}>
                            {baseLabel}{tag}
                          </option>
                        );
                      })}
                      <option value="LIFETIME">{isSw ? 'Maisha (Lifetime)' : 'Lifetime Access'}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      {isSw ? 'Namba Iliyolipia (Simu)' : 'Payer Phone Number'}
                    </label>
                    <input
                      type="text"
                      value={reqPayerPhone}
                      onChange={e => setReqPayerPhone(e.target.value)}
                      placeholder="+255 7XX XXX XXX"
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      {isSw ? 'Kumbukumbu ya Muamala (Hiari)' : 'Transaction Ref (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={reqTxnCode}
                      onChange={e => setReqTxnCode(e.target.value.toUpperCase())}
                      placeholder={isSw ? 'Mf. BHJ8392KL' : 'e.g. BHJ8392KL'}
                      className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-xs font-mono uppercase text-slate-900"
                    />
                  </div>
                </div>

                <div className="pt-1 flex flex-wrap items-center gap-2.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => handleSubmitSelfServicePayment('whatsapp')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold transition-colors shadow-2xs cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>
                      {isSw
                        ? 'Tuma Uthibitisho WhatsApp (+255620617098)'
                        : 'Send Payment Request via WhatsApp (+255620617098)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubmitSelfServicePayment('email')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-semibold transition-colors cursor-pointer"
                  >
                    <Mail className="h-3.5 w-3.5 text-slate-700" />
                    <span>{isSw ? 'Tuma kwa Email' : 'Send via Email'}</span>
                  </button>
                  <a
                    href="tel:+255620617098"
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-800 hover:border-slate-900 hover:text-slate-900 font-semibold transition-colors"
                  >
                    <Phone className="h-3.5 w-3.5 text-slate-700" />
                    <span>+255620617098</span>
                  </a>
                </div>
              </div>
            </div>
          )}

          {/* =====================================================================
              TAB 3: PRO MASTER KEY GENERATOR (AUTHORIZED ADMINISTRATORS ONLY)
              ===================================================================== */}
          {activeView === 'generator' && (
            <div className="space-y-5">
              {!isDistributorUnlocked ? (
                <div className="min-h-[60vh] flex items-center justify-center py-6">
                  <div className="max-w-lg w-full mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-4 shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-900 shrink-0">
                        <Lock className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-slate-900">
                          {isSw ? 'Jenereta ya Msimamizi (Pro Master Key)' : 'Pro Master Key Generator'}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {isSw
                            ? 'Eneo Maalumu la Msimamizi • Weka Barua Pepe ya Msimamizi na Kifunguo kuendelea.'
                            : 'Restricted Administrator Portal • Enter your Administrator Email and Access Key to continue.'}
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleUnlockGenerator} className="space-y-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isSw ? 'Barua Pepe ya Msimamizi (Admin Email) *' : 'Administrator Email *'}
                        </label>
                        <div className="relative">
                          <input
                            type="email"
                            value={adminEmailInput}
                            onChange={e => setAdminEmailInput(e.target.value)}
                            placeholder={isSw ? 'Weka email ya msimamizi' : 'Enter administrator email'}
                            autoComplete="username"
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-9 pr-3 py-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                            required
                          />
                          <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          {isSw ? 'Kifunguo cha Kuingia Msimamizi *' : 'Administrator Access Key *'}
                        </label>
                        <div className="relative">
                          <input
                            type={showAdminAccessInput ? 'text' : 'password'}
                            value={adminAccessInput}
                            onChange={e => setAdminAccessInput(e.target.value)}
                            placeholder={isSw ? 'Weka Kifunguo cha Msimamizi' : 'Enter Administrator Access Key'}
                            autoComplete="current-password"
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-3 pr-9 py-2.5 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowAdminAccessInput(!showAdminAccessInput)}
                            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                            title={
                              showAdminAccessInput
                                ? (isSw ? 'Ficha Kifunguo' : 'Hide Access Key')
                                : (isSw ? 'Onyesha Kifunguo' : 'Reveal Access Key')
                            }
                          >
                            {showAdminAccessInput ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                        <span className="text-[10px] text-slate-400 block mt-1.5">
                          {isSw
                            ? 'Kwa wasimamizi walioidhinishwa wa DEV TEK INNOVATION pekee. Lazima uweke Barua Pepe ya Msimamizi na Kifunguo chake sahihi.'
                            : 'Authorized DEV TEK INNOVATION administrators only. Both your Administrator Email and Access Key are required.'}
                        </span>
                      </div>

                      {adminAccessError && (
                        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-900 text-[11px] font-semibold flex items-start gap-2">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-red-700 mt-0.5" />
                          <span>{adminAccessError}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs cursor-pointer transition-colors shadow-xs"
                      >
                        {isSw ? 'Thibitisha na Fungua Jenereta' : 'Verify Administrator Access'}
                      </button>
                    </form>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Top Admin Session Status Bar */}
                  <div className="bg-slate-900 text-white rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-white animate-pulse" />
                      <span className="font-bold text-xs">Pro Master Key Generator | Administrator Session Active</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          window.dispatchEvent(new CustomEvent('open-promo-posters'));
                        }}
                        className="px-3 py-1 rounded-lg bg-white hover:bg-slate-200 text-slate-900 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{isSw ? 'Studio ya Poster za Matangazo' : 'Open Promo Poster Kit'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleLockGenerator}
                        className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors border border-slate-700"
                      >
                        <Lock className="h-3 w-3" />
                        <span>Lock Generator</span>
                      </button>
                    </div>
                  </div>

                  {genValidationError && (
                    <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-400 text-slate-900 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold">
                        <AlertTriangle className="h-4 w-4 text-slate-900 shrink-0" />
                        <span>{genValidationError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setGenValidationError('')}
                        className="text-slate-700 hover:text-slate-900 font-bold px-1.5 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  {genSuccessMessage && (
                    <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-900 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold">
                        <CheckCircle2 className="h-4 w-4 text-slate-900 shrink-0" />
                        <span>{genSuccessMessage}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setGenSuccessMessage('')}
                        className="text-slate-700 hover:text-slate-900 font-bold px-1.5 cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  {/* Generator Form + Generated Key Details Card */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <form
                      onSubmit={handleGenerateClientKey}
                      noValidate
                      className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-2xs"
                    >
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div>
                          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                            <Sparkles className="h-4 w-4 text-slate-800" />
                            <span>Customer Activation Key Generator</span>
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Generate a unique, cryptographically random customer activation key (DUKAOS-XXXX-XXXX-XXXX).
                          </p>
                        </div>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-300">
                          Authorized Admin
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-slate-700 mb-1">
                            Customer Business or Shop Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={genClientName}
                            onChange={e => {
                              setGenClientName(e.target.value);
                              if (genValidationError) setGenValidationError('');
                            }}
                            placeholder="e.g. Kariakoo Hardware & Traders Ltd"
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Subscription Package *</label>
                          <select
                            value={genTier}
                            onChange={e => setGenTier(e.target.value as LicenseTier)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900"
                          >
                            <option value="Starter">Starter Package (1 Branch)</option>
                            <option value="Professional">Professional Package (Up to 3 Branches)</option>
                            <option value="Enterprise">Enterprise Unlimited (All Modules)</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">Subscription Duration *</label>
                          <select
                            value={genDuration}
                            onChange={e => setGenDuration(e.target.value)}
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-900"
                          >
                            <option value="7">7 Days (Free Trial)</option>
                            <option value="30">30 Days (1 Month)</option>
                            <option value="90">90 Days (3 Months — Starter Offer)</option>
                            <option value="150">150 Days (5 Months — Professional Offer)</option>
                            <option value="180">180 Days (6 Months)</option>
                            <option value="365">365 Days (1 Year — Enterprise Offer)</option>
                            <option value="LIFETIME">Lifetime Access</option>
                          </select>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            {isSw
                              ? 'Email / Gmail ya Mteja (Uwasilishaji Moja kwa Moja)'
                              : 'Customer Email / Gmail (Direct Auto-Activation)'}
                          </label>
                          <input
                            type="email"
                            value={genClientEmail}
                            onChange={e => setGenClientEmail(e.target.value)}
                            placeholder="mteja@gmail.com"
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-900"
                          />
                          <span className="text-[10px] text-teal-700 block mt-1">
                            {isSw
                              ? 'Ukiweka Gmail/email ya mteja, kifurushi kitakubalika moja kwa moja akiingia kwa akaunti hiyo (pia anaweza kuweka tokeni ya DUKAOS-...).'
                              : 'Entering the customer’s Gmail/email automatically delivers the package directly to their verified account (manual DUKAOS-... token still works too).'}
                          </span>
                        </div>

                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">
                            Customer WhatsApp Number (Optional)
                          </label>
                          <input
                            type="text"
                            value={genClientPhone}
                            onChange={e => setGenClientPhone(e.target.value)}
                            placeholder="+255 754 000 000"
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono text-slate-900"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
                      >
                        <KeyRound className="h-4 w-4" />
                        <span>Generate Unique Customer Activation Key</span>
                      </button>
                    </form>

                    {/* Right Column: Generated Key Result & Quick Terminal Preview */}
                    <div className="lg:col-span-5 space-y-4">
                      {latestGenerated ? (
                        <div className="bg-slate-50 border border-slate-300 rounded-xl p-4 space-y-3.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-800">
                              Generated Customer Activation Key
                            </span>
                            {renderStatusBadge(getLicenseEffectiveStatus(latestGenerated))}
                          </div>

                          {/* Key Box with Reveal/Hide and Copy Controls */}
                          <div className="p-3 bg-white border border-slate-300 rounded-lg flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-xs text-slate-900 tracking-wider select-all break-all">
                              {isLatestKeyRevealed ? latestGenerated.key : maskActivationKey(latestGenerated.key)}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setIsLatestKeyRevealed(!isLatestKeyRevealed)}
                                className="p-1.5 rounded-md hover:bg-slate-100 text-slate-600 cursor-pointer"
                                title={isLatestKeyRevealed ? 'Hide Activation Key' : 'Reveal Activation Key'}
                              >
                                {isLatestKeyRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyKey(latestGenerated.key, latestGenerated.id)}
                                className="p-1.5 rounded-md hover:bg-slate-100 text-slate-900 cursor-pointer"
                                title="Copy Activation Key"
                              >
                                {copiedKeyId === latestGenerated.id ? (
                                  <Check className="h-4 w-4 text-slate-900" />
                                ) : (
                                  <Copy className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          {/* Complete Metadata Summary Alongside the Generated Key */}
                          <div className="bg-white/90 border border-slate-200 rounded-lg p-3 space-y-1.5 text-[11px]">
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">Customer Name:</span>
                              <strong className="text-slate-900 text-right">{latestGenerated.clientName}</strong>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">Selected Package:</span>
                              <strong className="text-slate-900 text-right">
                                {TIER_CONFIGS[latestGenerated.tier].name}
                              </strong>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">Duration:</span>
                              <strong className="text-slate-900 text-right">{latestGenerated.durationLabel}</strong>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">Creation Date:</span>
                              <strong className="font-mono text-slate-800">{latestGenerated.issuedAt}</strong>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">Expiry Date:</span>
                              <strong className="font-mono text-slate-900">
                                {latestGenerated.expiresAt === 'LIFETIME' ? 'Lifetime' : latestGenerated.expiresAt}
                              </strong>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopyKey(latestGenerated.key, latestGenerated.id)}
                              className="flex-1 py-2 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              {copiedKeyId === latestGenerated.id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-slate-900" />
                                  <span>Copied!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy Key</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSendWhatsAppKey(latestGenerated)}
                              className="flex-1 py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>Send WhatsApp</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-slate-500 text-[11px] leading-relaxed">
                          Enter the customer&apos;s business or shop name, choose a package tier, and select a duration to
                          generate a unique <code className="font-mono text-slate-700">DUKAOS-XXXX-XXXX-XXXX</code>{' '}
                          activation key.
                        </div>
                      )}

                      {/* Quick Terminal Tier Simulator for Administrator Testing */}
                      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                        <div>
                          <h4 className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                            <RefreshCw className="h-3.5 w-3.5 text-slate-600" />
                            <span>Quick Preview: Test Package on This Terminal</span>
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Switch this device between packages to preview how sidebar module access and branch limits
                            behave:
                          </p>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => handleApplyLicenseDirectly('Starter', 30)}
                            className={`py-2 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                              activeLicense.tier === 'Starter'
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            Test Starter
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApplyLicenseDirectly('Professional', 180)}
                            className={`py-2 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                              activeLicense.tier === 'Professional'
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            Test Pro
                          </button>
                          <button
                            type="button"
                            onClick={() => handleApplyLicenseDirectly('Enterprise', 365)}
                            className={`py-2 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                              activeLicense.tier === 'Enterprise'
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            Test Enterprise
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Selected License Details Review Inspector */}
                  {selectedLicenseForReview && (
                    <div className="bg-slate-50 border border-slate-300 rounded-xl p-4 space-y-3 animate-fade-in">
                      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
                        <div className="flex items-center gap-2">
                          <FileSearch className="h-4 w-4 text-slate-800" />
                          <h4 className="font-bold text-xs text-slate-900">
                            License Details Inspector — {selectedLicenseForReview.clientName}
                          </h4>
                          {renderStatusBadge(getLicenseEffectiveStatus(selectedLicenseForReview))}
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedLicenseForReview(null)}
                          className="text-slate-400 hover:text-slate-700 font-bold text-xs cursor-pointer px-1.5"
                        >
                          Close ✕
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
                        <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">Customer Business</span>
                          <strong className="text-slate-900">{selectedLicenseForReview.clientName}</strong>
                        </div>
                        <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">Package & Duration</span>
                          <strong className="text-slate-900">
                            {TIER_CONFIGS[selectedLicenseForReview.tier].name} ({selectedLicenseForReview.durationLabel})
                          </strong>
                        </div>
                        <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                          <span className="text-slate-400 block text-[10px] uppercase font-bold">
                            Created / Expiry Date
                          </span>
                          <strong className="font-mono text-slate-900">
                            {selectedLicenseForReview.issuedAt} → {selectedLicenseForReview.expiresAt}
                          </strong>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-lg border border-slate-200">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-500 font-semibold">Activation Key:</span>
                          <code className="font-mono font-bold text-xs text-slate-900 bg-slate-100 px-2.5 py-1 rounded">
                            {isReviewKeyRevealed
                              ? selectedLicenseForReview.key
                              : maskActivationKey(selectedLicenseForReview.key)}
                          </code>
                          <button
                            type="button"
                            onClick={() => setIsReviewKeyRevealed(!isReviewKeyRevealed)}
                            className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                            title={isReviewKeyRevealed ? 'Hide Key' : 'Reveal Key'}
                          >
                            {isReviewKeyRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyKey(selectedLicenseForReview.key, selectedLicenseForReview.id)}
                            className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            <span>{copiedKeyId === selectedLicenseForReview.id ? 'Copied' : 'Copy Key'}</span>
                          </button>

                          {getLicenseEffectiveStatus(selectedLicenseForReview) !== 'Revoked' ? (
                            <button
                              type="button"
                              onClick={() => handleRevokeLicense(selectedLicenseForReview.id)}
                              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-900 text-slate-900 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Revoke License</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleReactivateLicense(selectedLicenseForReview.id)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              <span>Re-activate License</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* =================================================================
                      VISUAL LICENSE MANAGEMENT SUMMARY & 30-DAY ACTIVATION TREND
                      ================================================================= */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-2xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-800">
                          <BarChart3 className="h-4 w-4" />
                        </div>
                        <div>
                          <h3 className="font-bold text-sm text-slate-900">
                            License Analytics &amp; 30-Day Activation Trend
                          </h3>
                          <p className="text-[11px] text-slate-500">
                            Real-time breakdown of active vs. expired licenses and daily activation activity over the last 30 days.
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                        Last 30 Days Window
                      </span>
                    </div>

                    {/* Top KPI Summary Cards: Active vs. Expired & 30-Day Totals */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-300 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-slate-800">
                          <span className="text-[10px] font-bold uppercase tracking-wider">Active Licenses</span>
                          <CheckCircle2 className="h-4 w-4 text-slate-900" />
                        </div>
                        <div className="mt-2 flex items-baseline justify-between">
                          <span className="text-xl font-extrabold text-slate-950">
                            {licenseSummaryStats.activeCount}
                          </span>
                          <span className="text-[10px] font-bold text-slate-800 bg-slate-200 px-1.5 py-0.5 rounded">
                            {licenseSummaryStats.activePct}% of total
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-slate-700">
                          <span className="text-[10px] font-bold uppercase tracking-wider">Expired Licenses</span>
                          <AlertTriangle className="h-4 w-4 text-slate-700" />
                        </div>
                        <div className="mt-2 flex items-baseline justify-between">
                          <span className="text-xl font-extrabold text-slate-950">
                            {licenseSummaryStats.expiredCount}
                          </span>
                          <span className="text-[10px] font-bold text-slate-700 bg-slate-200 px-1.5 py-0.5 rounded">
                            {licenseSummaryStats.expiredPct}% of total
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-300 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-slate-800">
                          <span className="text-[10px] font-bold uppercase tracking-wider">Revoked Licenses</span>
                          <Ban className="h-4 w-4 text-slate-900" />
                        </div>
                        <div className="mt-2 flex items-baseline justify-between">
                          <span className="text-xl font-extrabold text-slate-950">
                            {licenseSummaryStats.revokedCount}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-700">
                            {licenseSummaryStats.totalCount} total tracked
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-900 flex flex-col justify-between">
                        <div className="flex items-center justify-between text-slate-300">
                          <span className="text-[10px] font-bold uppercase tracking-wider">30-Day Activations</span>
                          <TrendingUp className="h-4 w-4 text-white" />
                        </div>
                        <div className="mt-2 flex items-baseline justify-between">
                          <span className="text-xl font-extrabold text-white">
                            {totalActivationsLast30Days}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-300">
                            {totalIssuedLast30Days} keys issued
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Charts Grid: Active vs. Expired Bar Chart + 30-Day Activations Trend Area Chart */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-1">
                      {/* Left: Active vs. Expired Status Breakdown Chart */}
                      <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-xs text-slate-900">Active vs. Expired Breakdown</span>
                            <Activity className="h-3.5 w-3.5 text-slate-500" />
                          </div>
                          <p className="text-[10px] text-slate-500 mb-3">
                            Comparison of current license status across all tracked records.
                          </p>
                        </div>

                        <div className="h-44 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={licenseSummaryStats.statusChartData}
                              margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                              <XAxis
                                dataKey="name"
                                tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }}
                                axisLine={{ stroke: '#cbd5e1' }}
                                tickLine={false}
                              />
                              <YAxis
                                allowDecimals={false}
                                tick={{ fontSize: 10, fill: '#64748b' }}
                                axisLine={false}
                                tickLine={false}
                              />
                              <Tooltip
                                cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                                contentStyle={{
                                  backgroundColor: '#0f172a',
                                  border: '1px solid #334155',
                                  borderRadius: '8px',
                                  fontSize: '11px',
                                  color: '#f8fafc'
                                }}
                              />
                              <Bar dataKey="count" name="Licenses" radius={[6, 6, 0, 0]} barSize={32}>
                                {licenseSummaryStats.statusChartData.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>

                        {/* Proportional Progress Bar */}
                        <div className="mt-2 pt-2 border-t border-slate-200/80 space-y-1.5">
                          <div className="flex items-center justify-between text-[10px] font-semibold">
                            <span className="text-slate-900">
                              Active: {licenseSummaryStats.activeCount} ({licenseSummaryStats.activePct}%)
                            </span>
                            <span className="text-slate-600">
                              Expired: {licenseSummaryStats.expiredCount} ({licenseSummaryStats.expiredPct}%)
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden flex">
                            <div
                              className="h-full bg-slate-900 transition-all duration-300"
                              style={{ width: `${licenseSummaryStats.activePct}%` }}
                            />
                            <div
                              className="h-full bg-slate-500 transition-all duration-300"
                              style={{ width: `${licenseSummaryStats.expiredPct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Right: 30-Day License Activations Trend Chart */}
                      <div className="lg:col-span-8 bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div>
                            <span className="font-bold text-xs text-slate-900 block">
                              License Activations Over the Last 30 Days
                            </span>
                            <span className="text-[10px] text-slate-500">
                              Daily activation events and newly generated customer keys across the 30-day rolling window
                            </span>
                          </div>
                          <div className="flex items-center gap-3 text-[10px] font-semibold">
                            <span className="inline-flex items-center gap-1.5 text-slate-900">
                              <span className="h-2.5 w-2.5 rounded-full bg-slate-900 inline-block" />
                              <span>Activations</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-slate-600">
                              <span className="h-2.5 w-2.5 rounded-full bg-slate-400 inline-block" />
                              <span>Keys Issued</span>
                            </span>
                          </div>
                        </div>

                        <div className="h-48 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart
                              data={last30DaysTrendData}
                              margin={{ top: 10, right: 10, left: -22, bottom: 0 }}
                            >
                              <defs>
                                <linearGradient id="licenseActivationsGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#0f172a" stopOpacity={0.35} />
                                  <stop offset="95%" stopColor="#0f172a" stopOpacity={0.02} />
                                </linearGradient>
                                <linearGradient id="licenseIssuedGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#64748b" stopOpacity={0.25} />
                                  <stop offset="95%" stopColor="#64748b" stopOpacity={0.02} />
                                </linearGradient>
                              </defs>
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                              <XAxis
                                dataKey="label"
                                interval={4}
                                tick={{ fontSize: 10, fill: '#64748b' }}
                                axisLine={{ stroke: '#cbd5e1' }}
                                tickLine={false}
                              />
                              <YAxis
                                allowDecimals={false}
                                tick={{ fontSize: 10, fill: '#64748b' }}
                                axisLine={false}
                                tickLine={false}
                              />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0f172a',
                                  border: '1px solid #334155',
                                  borderRadius: '8px',
                                  fontSize: '11px',
                                  color: '#f8fafc'
                                }}
                              />
                              <Area
                                type="monotone"
                                dataKey="issued"
                                name="Keys Issued"
                                stroke="#64748b"
                                strokeWidth={2}
                                fillOpacity={1}
                                fill="url(#licenseIssuedGrad)"
                              />
                              <Area
                                type="monotone"
                                dataKey="activations"
                                name="License Activations"
                                stroke="#0f172a"
                                strokeWidth={2.5}
                                fillOpacity={1}
                                fill="url(#licenseActivationsGrad)"
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Sub-Navigation: Issued Licenses, ALL Registered Users & Emails, and Admin Audit History */}
                  {(() => {
                    type UserDirectoryRow = {
                      key: string;
                      email: string;
                      displayName: string;
                      accountUids: Set<string>;
                      branchCount: number;
                      shops: Set<string>;
                      phones: Set<string>;
                      tiers: Set<string>;
                      currentTier: LicenseTier | null;
                      licenseStatus: 'Active' | 'Trial' | 'Expired' | 'Revoked' | 'Unknown';
                      isTrial: boolean;
                      isPaid: boolean;
                      licenseExpiresAt: string;
                      licenseKeyMasked: string;
                      emailVerified: boolean | null;
                      authProvider: 'email' | 'google' | 'other' | null;
                      deviceLabel: string;
                      licenseKeysCount: number;
                      registeredAt: string;
                      lastActivity: string;
                      sources: Set<string>;
                    };

                    const formatShortTs = (raw?: string): string => {
                      if (!raw) return '';
                      const s = String(raw).trim();
                      if (!s) return '';
                      return s.length >= 16 ? s.slice(0, 16).replace('T', ' ') : s;
                    };

                    const userMap = new Map<string, UserDirectoryRow>();

                    const upsertUser = (emailRaw: string, uidFallback: string, sourceLabel: string) => {
                      const cleanEmail = (emailRaw || '').trim().toLowerCase();
                      const key = cleanEmail || (uidFallback ? `uid:${uidFallback}` : '');
                      if (!key) return null;
                      let existing = userMap.get(key);
                      if (!existing) {
                        existing = {
                          key,
                          email: cleanEmail,
                          displayName: '',
                          accountUids: new Set<string>(),
                          branchCount: 0,
                          shops: new Set<string>(),
                          phones: new Set<string>(),
                          tiers: new Set<string>(),
                          currentTier: null,
                          licenseStatus: 'Unknown',
                          isTrial: false,
                          isPaid: false,
                          licenseExpiresAt: '',
                          licenseKeyMasked: '',
                          emailVerified: null,
                          authProvider: null,
                          deviceLabel: '',
                          licenseKeysCount: 0,
                          registeredAt: '',
                          lastActivity: '',
                          sources: new Set<string>()
                        };
                        userMap.set(key, existing);
                      }
                      existing.sources.add(sourceLabel);
                      return existing;
                    };

                    // 1. ALL Registered Users (paid OR unpaid, verified OR unverified)
                    cloudRegisteredUsers.forEach(reg => {
                      const entry = upsertUser(reg.email, reg.uid, 'Registered');
                      if (!entry) return;
                      if (reg.uid) entry.accountUids.add(reg.uid);
                      if (reg.displayName && !entry.displayName) entry.displayName = reg.displayName;
                      if (reg.shopName) entry.shops.add(reg.shopName);
                      if (reg.phone && reg.phone !== '+255') entry.phones.add(reg.phone);
                      if (reg.licenseTier) {
                        entry.tiers.add(reg.licenseTier);
                        entry.currentTier = reg.licenseTier;
                      }
                      if (typeof reg.emailVerified === 'boolean') entry.emailVerified = reg.emailVerified;
                      if (reg.authProvider) entry.authProvider = reg.authProvider;
                      if (reg.deviceLabel) entry.deviceLabel = reg.deviceLabel;
                      if (reg.licenseExpiresAt) entry.licenseExpiresAt = reg.licenseExpiresAt;
                      if (reg.licenseKeyMasked) entry.licenseKeyMasked = reg.licenseKeyMasked;
                      if (reg.licenseStatus) {
                        entry.licenseStatus = reg.licenseStatus;
                        entry.isTrial = reg.isTrial || reg.licenseStatus === 'Trial';
                        if (reg.licenseStatus === 'Active' && !reg.isTrial) {
                          entry.isPaid = true;
                        }
                      }
                      const regTs = formatShortTs(reg.registeredAtClient);
                      if (regTs && (!entry.registeredAt || regTs < entry.registeredAt)) {
                        entry.registeredAt = regTs;
                      }
                      const seenTs = formatShortTs(reg.lastSeenClient);
                      if (seenTs && seenTs > entry.lastActivity) {
                        entry.lastActivity = seenTs;
                      }
                    });

                    // 2. Synced Cloud Backups (adds branch count & any older accounts)
                    cloudAccounts.forEach(acc => {
                      const entry = upsertUser(acc.email, acc.uid, 'Cloud Backup');
                      if (!entry) return;
                      if (acc.uid) entry.accountUids.add(acc.uid);
                      entry.branchCount = Math.max(entry.branchCount, Math.max(1, acc.workspacesCount || 1));
                      if (acc.shopName) entry.shops.add(acc.shopName);
                      if (acc.phone && acc.phone !== '+255') entry.phones.add(acc.phone);
                      if (acc.licenseTier) {
                        entry.tiers.add(acc.licenseTier);
                        if (!entry.currentTier) entry.currentTier = acc.licenseTier;
                      }
                      if (entry.emailVerified === null) entry.emailVerified = true;
                      const syncTs = formatShortTs(acc.syncedAtClient);
                      if (syncTs && syncTs > entry.lastActivity) {
                        entry.lastActivity = syncTs;
                      }
                      if (!entry.registeredAt && syncTs) {
                        entry.registeredAt = syncTs;
                      }
                    });

                    // 3. Issued Licenses (Cloud + Local History)
                    const combinedLicenses = [
                      ...cloudIssuedLicenses.map(l => ({
                        id: l.id,
                        clientName: l.clientName,
                        clientEmail: l.clientEmail,
                        customerPhone: l.customerPhone,
                        tier: l.tier,
                        issuedAt: l.issuedAt,
                        expiresAt: l.expiresAt,
                        revoked: Boolean(l.revoked)
                      })),
                      ...generatedHistory.map(l => ({
                        id: l.id,
                        clientName: l.clientName,
                        clientEmail: l.clientEmail || '',
                        customerPhone: l.customerPhone || '',
                        tier: l.tier,
                        issuedAt: l.issuedAt,
                        expiresAt: l.expiresAt,
                        revoked: Boolean(l.revoked)
                      }))
                    ];

                    const seenLicenseIds = new Set<string>();
                    combinedLicenses.forEach(lic => {
                      if (seenLicenseIds.has(lic.id)) return;
                      seenLicenseIds.add(lic.id);
                      const entry = upsertUser(lic.clientEmail, '', 'Issued License');
                      if (!entry) return;
                      entry.licenseKeysCount += 1;
                      if (lic.clientName) entry.shops.add(lic.clientName);
                      if (lic.customerPhone && lic.customerPhone !== '+255') entry.phones.add(lic.customerPhone);
                      if (lic.tier) {
                        entry.tiers.add(lic.tier);
                        if (!entry.currentTier || entry.isTrial) entry.currentTier = lic.tier;
                      }
                      if (!lic.revoked) {
                        entry.isPaid = true;
                        entry.isTrial = false;
                        if (entry.licenseStatus === 'Unknown' || entry.licenseStatus === 'Trial') {
                          entry.licenseStatus = 'Active';
                        }
                      } else if (entry.licenseStatus === 'Unknown') {
                        entry.licenseStatus = 'Revoked';
                      }
                      if (lic.expiresAt && (!entry.licenseExpiresAt || entry.isTrial)) {
                        entry.licenseExpiresAt = lic.expiresAt;
                      }
                      const issTs = formatShortTs(lic.issuedAt);
                      if (issTs && issTs > entry.lastActivity) {
                        entry.lastActivity = issTs;
                      }
                      if (!entry.registeredAt && issTs) {
                        entry.registeredAt = issTs;
                      }
                    });

                    const isRegisteredWithin24h = (row: UserDirectoryRow): boolean => {
                      const raw = row.registeredAt || row.lastActivity || '';
                      if (!raw) return false;
                      const parsed = Date.parse(raw.includes('T') ? raw : raw.replace(' ', 'T'));
                      if (Number.isNaN(parsed)) return false;
                      const diffMs = Date.now() - parsed;
                      return diffMs >= -3600000 && diffMs <= 24 * 60 * 60 * 1000;
                    };

                    const allUserRows = Array.from(userMap.values()).sort((a, b) => {
                      const at = a.lastActivity || a.registeredAt || '';
                      const bt = b.lastActivity || b.registeredAt || '';
                      return bt.localeCompare(at);
                    });

                    const statsTotal = allUserRows.length;
                    const statsNew24h = allUserRows.filter(isRegisteredWithin24h).length;
                    const statsPaid = allUserRows.filter(r => r.isPaid).length;
                    const statsTrialOrUnpaid = allUserRows.filter(r => !r.isPaid).length;
                    const statsUnverified = allUserRows.filter(r => r.emailVerified === false).length;

                    const filteredUserRows = allUserRows.filter(row => {
                      if (userFilter === 'new24h' && !isRegisteredWithin24h(row)) return false;
                      if (userFilter === 'paid' && !row.isPaid) return false;
                      if (userFilter === 'trial' && row.isPaid) return false;
                      if (userFilter === 'verified' && row.emailVerified !== true) return false;
                      if (userFilter === 'unverified' && row.emailVerified !== false) return false;

                      const q = emailSearchQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        row.email.includes(q) ||
                        row.displayName.toLowerCase().includes(q) ||
                        Array.from(row.shops).some(s => s.toLowerCase().includes(q)) ||
                        Array.from(row.phones).some(p => p.toLowerCase().includes(q)) ||
                        (row.currentTier || '').toLowerCase().includes(q)
                      );
                    });

                    const buildSmartFollowUpWhatsAppUrl = (row: UserDirectoryRow, waDigits: string): string => {
                      const shopLabel = Array.from(row.shops)[0] || row.displayName || (isSw ? 'Mfanyabiashara' : 'there');
                      const targetTier: LicenseTier = row.currentTier || 'Starter';
                      const offer = FEATURED_PACKAGE_OFFERS[targetTier];

                      let msg = '';
                      if (row.emailVerified === false) {
                        msg = isSw
                          ? `Habari ${shopLabel}! Asante kwa kujisajili kwenye Duka OS (DEV TEK INNOVATION). Tumeona email yako (${row.email}) bado haijathibitishwa.\n\nTafadhali angalia folda ya *Inbox* au *Spam / Junk* na ubonyeze link ya uthibitisho, au ingia moja kwa moja kwa kitufe cha *Google* ili kuanza kutumia mfumo bila kusubiri. Unahitaji msaada wowote?`
                          : `Hello ${shopLabel}! Thanks for signing up for Duka OS (DEV TEK INNOVATION). We noticed your email (${row.email}) is not verified yet.\n\nPlease check your *Inbox* or *Spam / Junk* folder and tap the verification link, or sign in directly with *Google* for instant access. Need any help?`;
                      } else if (row.licenseStatus === 'Expired' || row.licenseStatus === 'Revoked') {
                        msg = isSw
                          ? `Habari ${shopLabel}! Hii ni timu ya Duka OS (DEV TEK INNOVATION). Tunaona leseni yako ya kifurushi cha *${targetTier}* imemaliza muda wake.\n\nIli kuendelea na mauzo na stoki bila kikwazo, unaweza kulipia kupitia *Lipa Namba ${DEV_TEK_LIPA_NUMBER} (${DEV_TEK_LIPA_NAME} — ${DEV_TEK_LIPA_PROVIDER})* kiasi cha TZS ${offer.priceTzs.toLocaleString()} (${offer.baseDurationSw}) kisha tutumie ujumbe hapa tukupatie kifunguo kipya mara moja.`
                          : `Hello ${shopLabel}! From Duka OS (DEV TEK INNOVATION). We noticed your *${targetTier}* license has expired.\n\nTo continue without interruption, pay via *Lipa Namba ${DEV_TEK_LIPA_NUMBER} (${DEV_TEK_LIPA_NAME} — ${DEV_TEK_LIPA_PROVIDER})* — TZS ${offer.priceTzs.toLocaleString()} (${offer.baseDurationEn}) and share your confirmation here for an instant renewal key.`;
                      } else if (row.isPaid) {
                        msg = isSw
                          ? `Habari ${shopLabel}! Asante kwa kutumia Duka OS (DEV TEK INNOVATION). Je, mfumo unaendelea vizuri dukani kwako? Kama kuna chochote ungependa tukusaidie, tupo hapa kukuhudumia.`
                          : `Hello ${shopLabel}! Thank you for using Duka OS (DEV TEK INNOVATION). How is everything going at your shop? Let us know if you need any support.`;
                      } else {
                        msg = isSw
                          ? `Habari ${shopLabel}! Karibu sana kwenye *Duka OS (DEV TEK INNOVATION)*.\n\nTumeona umejisajili hivi karibuni na bado uko kwenye majaribio. Kama mteja wa kwanza, una *ofa maalum*: ukilipia *${TIER_CONFIGS[targetTier].name}* (TZS ${offer.priceTzs.toLocaleString()} / ${offer.baseDurationSw}) unapata *+${offer.bonusMonths} Miezi Bure* (jumla ${offer.totalDurationSw}).\n\nMalipo ni kupitia *Lipa Namba ${DEV_TEK_LIPA_NUMBER} (${DEV_TEK_LIPA_NAME} — ${DEV_TEK_LIPA_PROVIDER})*. Una swali lolote au nikusaidie kuanza?`
                          : `Hello ${shopLabel}! Welcome to *Duka OS (DEV TEK INNOVATION)*.\n\nWe saw you recently registered and are still on trial. As a first-time user, you qualify for our special offer: pay *${TIER_CONFIGS[targetTier].name}* (TZS ${offer.priceTzs.toLocaleString()} / ${offer.baseDurationEn}) and get *+${offer.bonusMonths} Months Free* (${offer.totalDurationEn} total).\n\nOfficial payment: *Lipa Namba ${DEV_TEK_LIPA_NUMBER} (${DEV_TEK_LIPA_NAME} — ${DEV_TEK_LIPA_PROVIDER})*. Any questions or would you like help getting set up?`;
                      }
                      return `https://api.whatsapp.com/send?phone=${waDigits}&text=${encodeURIComponent(msg)}`;
                    };

                    const handleCopyFilteredPhones = () => {
                      const uniquePhones = Array.from(
                        new Set(
                          filteredUserRows.flatMap(r => Array.from(r.phones)).filter(Boolean)
                        )
                      );
                      if (uniquePhones.length === 0) {
                        setCopiedPhonesMsg(isSw ? 'Hakuna namba za simu kwenye orodha hii.' : 'No phone numbers in this list.');
                      } else {
                        void navigator.clipboard?.writeText(uniquePhones.join(', '));
                        setCopiedPhonesMsg(
                          isSw
                            ? `Namba ${uniquePhones.length} zimenakiliwa!`
                            : `Copied ${uniquePhones.length} phone number(s)!`
                        );
                      }
                      setTimeout(() => setCopiedPhonesMsg(''), 2500);
                    };

                    const handleExportUsersCsv = () => {
                      const csvEscape = (val: string | number | null | undefined) => {
                        const s = String(val ?? '').replace(/\r?\n/g, ' ');
                        return `"${s.replace(/"/g, '""')}"`;
                      };
                      const headers = [
                        'Email',
                        'Verified',
                        'Auth Provider',
                        'Shop Name',
                        'Owner Name',
                        'Phone',
                        'Package Tier',
                        'Payment Status',
                        'License Status',
                        'Expires At',
                        'Branches',
                        'Keys Count',
                        'Registered At',
                        'Last Seen'
                      ];
                      const rows = filteredUserRows.map(r => [
                        r.email,
                        r.emailVerified === true ? 'Yes' : r.emailVerified === false ? 'No' : 'Unknown',
                        r.authProvider || '',
                        Array.from(r.shops).join(' | '),
                        r.displayName || '',
                        Array.from(r.phones).join(' | '),
                        r.currentTier || '',
                        r.isPaid ? 'Paid' : 'Unpaid / Trial',
                        r.licenseStatus,
                        r.licenseExpiresAt || '',
                        r.branchCount,
                        r.licenseKeysCount,
                        r.registeredAt || '',
                        r.lastActivity || ''
                      ]);
                      const csvContent =
                        '\uFEFF' +
                        [headers, ...rows]
                          .map(line => line.map(csvEscape).join(','))
                          .join('\n');
                      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      const dateStamp = new Date().toISOString().slice(0, 10);
                      a.href = url;
                      a.download = `DUKA_OS_Users_${dateStamp}.csv`;
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                      setCopiedPhonesMsg(
                        isSw
                          ? `Faili ya CSV yenye watumiaji ${filteredUserRows.length} imepakuliwa!`
                          : `Downloaded CSV with ${filteredUserRows.length} user(s)!`
                      );
                      setTimeout(() => setCopiedPhonesMsg(''), 3000);
                    };

                    const currentAdminCloudSignedIn =
                      firebaseAuth.currentUser && isBootstrappedAdminEmail(firebaseAuth.currentUser.email);

                    const handlePrefillIssueKey = (row: UserDirectoryRow) => {
                      const targetTier: LicenseTier = row.currentTier || 'Starter';
                      const firstShop = Array.from(row.shops)[0] || row.displayName || '';
                      const firstPhone = Array.from(row.phones)[0] || '+255 ';
                      setGenClientName(firstShop);
                      setGenClientEmail(row.email);
                      setGenClientPhone(firstPhone);
                      setGenTier(targetTier);
                      setGenDuration(String(FEATURED_PACKAGE_OFFERS[targetTier].recommendedDays));
                      setGenValidationError('');
                      setGenSuccessMessage(
                        isSw
                          ? `Taarifa za ${row.email || firstShop} zimejazwa kwenye fomu ya kutengeneza kifunguo.`
                          : `Pre-filled generator form for ${row.email || firstShop}.`
                      );
                    };

                    return (
                      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setAdminSubSection('licenses')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                                adminSubSection === 'licenses'
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              <span>{isSw ? 'Leseni Zilizotolewa' : 'Issued Licenses'} ({mergedIssuedLicenses.length})</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setAdminSubSection('emails');
                                void refreshCloudDirectory();
                              }}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                                adminSubSection === 'emails'
                                  ? 'bg-teal-700 text-white shadow-2xs'
                                  : 'bg-white text-teal-800 border border-teal-200 hover:bg-teal-50'
                              }`}
                            >
                              <Users className="h-3.5 w-3.5" />
                              <span>{isSw ? 'Watumiaji & Email Zote' : 'All Users & Emails'} ({statsTotal})</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setAdminSubSection('audit')}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                                adminSubSection === 'audit'
                                  ? 'bg-slate-900 text-white'
                                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                              }`}
                            >
                              <History className="h-3.5 w-3.5" />
                              <span>{isSw ? 'Kumbukumbu (Audit)' : 'Admin Audit Log'} ({adminAuditLogs.length})</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            {adminSubSection === 'licenses' && (
                              <TableColumnToggle
                                columns={licenseCols}
                                visibleMap={licenseColCtrl.visibleMap}
                                onToggle={licenseColCtrl.toggleColumn}
                                onShowAll={licenseColCtrl.showAllColumns}
                              />
                            )}
                            {adminSubSection === 'emails' && (
                              <TableColumnToggle
                                columns={emailCols}
                                visibleMap={emailColCtrl.visibleMap}
                                onToggle={emailColCtrl.toggleColumn}
                                onShowAll={emailColCtrl.showAllColumns}
                              />
                            )}
                            {adminSubSection === 'audit' && (
                              <TableColumnToggle
                                columns={auditCols}
                                visibleMap={auditColCtrl.visibleMap}
                                onToggle={auditColCtrl.toggleColumn}
                                onShowAll={auditColCtrl.showAllColumns}
                              />
                            )}
                          </div>
                        </div>

                        {adminSubSection === 'licenses' ? (
                          mergedIssuedLicenses.length === 0 ? (
                            <div className="p-8 text-center text-slate-500 text-xs">
                              No customer licenses issued yet. Use the generator above to create a customer activation key.
                            </div>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-200 bg-slate-50/50 text-[10px] font-bold uppercase text-slate-500">
                                    {licenseColCtrl.isVisible('client') && <th className="py-2.5 px-3">Customer Business</th>}
                                    {licenseColCtrl.isVisible('email') && <th className="py-2.5 px-3">Email &amp; Phone</th>}
                                    {licenseColCtrl.isVisible('package') && <th className="py-2.5 px-3">Package &amp; Duration</th>}
                                    {licenseColCtrl.isVisible('dates') && <th className="py-2.5 px-3">Created / Expires</th>}
                                    {licenseColCtrl.isVisible('status') && <th className="py-2.5 px-3">Status</th>}
                                    {licenseColCtrl.isVisible('key') && <th className="py-2.5 px-3">Activation Key</th>}
                                    {licenseColCtrl.isVisible('actions') && <th className="py-2.5 px-3 text-right">Actions</th>}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 text-xs">
                                  {mergedIssuedLicenses.map(item => {
                                    const status = getLicenseEffectiveStatus(item);
                                    const isRevealed = Boolean(revealedTableKeys[item.id]);

                                    return (
                                      <tr key={item.id} className="hover:bg-slate-50/80">
                                        {licenseColCtrl.isVisible('client') && (
                                          <td className="py-2.5 px-3 font-semibold text-slate-900">{item.clientName}</td>
                                        )}
                                        {licenseColCtrl.isVisible('email') && (
                                          <td className="py-2.5 px-3 text-[11px] text-slate-600">
                                            <div>{item.clientEmail || <span className="text-slate-400 italic">No email</span>}</div>
                                            <div className="font-mono text-[10px] text-slate-500">
                                              {item.customerPhone || '—'}
                                            </div>
                                          </td>
                                        )}
                                        {licenseColCtrl.isVisible('package') && (
                                          <td className="py-2.5 px-3">
                                            <span
                                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                                TIER_CONFIGS[item.tier].badgeColor
                                              }`}
                                            >
                                              {item.tier}
                                            </span>
                                            <span className="block text-[10px] text-slate-500 mt-0.5">
                                              {item.durationLabel} • {item.maxBranches >= 999 ? 'Unlimited' : `${item.maxBranches} br`}
                                            </span>
                                          </td>
                                        )}
                                        {licenseColCtrl.isVisible('dates') && (
                                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                                            <div>{item.issuedAt}</div>
                                            <div className="text-[10px] text-slate-400">→ {item.expiresAt}</div>
                                          </td>
                                        )}
                                        {licenseColCtrl.isVisible('status') && (
                                          <td className="py-2.5 px-3">{renderStatusBadge(status)}</td>
                                        )}
                                        {licenseColCtrl.isVisible('key') && (
                                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700">
                                            <div className="flex items-center gap-1.5">
                                              <span>
                                                {item.key
                                                  ? (isRevealed ? item.key : maskActivationKey(item.key))
                                                  : (item.maskedKeyDisplay || 'CLOUD-SYNCED')}
                                              </span>
                                              {item.key && (
                                                <button
                                                  type="button"
                                                  onClick={() => toggleTableKeyReveal(item.id)}
                                                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                                  title={isRevealed ? 'Hide Key' : 'Reveal Key'}
                                                >
                                                  {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                                </button>
                                              )}
                                            </div>
                                          </td>
                                        )}
                                        {licenseColCtrl.isVisible('actions') && (
                                          <td className="py-2.5 px-3 text-right">
                                            <div className="inline-flex items-center gap-1.5">
                                                <button
                                                  type="button"
                                                  onClick={() => handleOpenEditLicense(item)}
                                                  className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                                  title="Edit Tier, Expiry Date or Branches"
                                                >
                                                  <Pencil className="h-3 w-3" />
                                                  <span>Edit</span>
                                                </button>
                                                {(() => {
                                                  const resolvedHash =
                                                    item.keyHash ||
                                                    (item.key ? sha256Hex(item.key.trim().toUpperCase()) : '');
                                                  const activeBinding = resolvedHash ? boundKeyMap[resolvedHash] : undefined;
                                                  if (!activeBinding) return null;
                                                  return (
                                                    <button
                                                      type="button"
                                                      onClick={() => {
                                                        void resetLicenseBindingInCloud({
                                                          rawKey: item.key || undefined,
                                                          keyHash: resolvedHash
                                                        }).then(ok => {
                                                          if (ok) {
                                                            setGenSuccessMessage(
                                                              `Device/shop lock reset for "${item.clientName}". They can now re-activate on a new device.`
                                                            );
                                                            void refreshCloudDirectory();
                                                          }
                                                        });
                                                      }}
                                                      className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                                      title={`Locked to "${activeBinding.boundShopLabel}". Click to release lock for device transfer.`}
                                                    >
                                                      <Lock className="h-3 w-3" />
                                                      <span>Reset Lock</span>
                                                    </button>
                                                  );
                                                })()}
                                              {item.key && (
                                                <>
                                                  <button
                                                    type="button"
                                                    onClick={() => {
                                                      setSelectedLicenseForReview(item);
                                                      setIsReviewKeyRevealed(false);
                                                    }}
                                                    className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] cursor-pointer"
                                                  >
                                                    Details
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleCopyKey(item.key, item.id)}
                                                    className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px] cursor-pointer"
                                                  >
                                                    {copiedKeyId === item.id ? 'Copied' : 'Copy'}
                                                  </button>
                                                </>
                                              )}
                                              {status !== 'Revoked' ? (
                                                <>
                                                  {confirmRevokeId === item.id ? (
                                                    <button
                                                      type="button"
                                                      onClick={() => handleRevokeLicense(item.id)}
                                                      className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] cursor-pointer"
                                                    >
                                                      Confirm Revoke
                                                    </button>
                                                  ) : (
                                                    <button
                                                      type="button"
                                                      onClick={() => setConfirmRevokeId(item.id)}
                                                      className="px-2 py-1 rounded bg-white hover:bg-slate-100 text-slate-900 border border-slate-400 font-semibold text-[11px] cursor-pointer"
                                                    >
                                                      Revoke
                                                    </button>
                                                  )}
                                                </>
                                              ) : (
                                                <button
                                                  type="button"
                                                  onClick={() => handleReactivateLicense(item.id)}
                                                  className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white border border-slate-900 font-semibold text-[11px] cursor-pointer"
                                                >
                                                  Re-activate
                                                </button>
                                              )}
                                            </div>
                                          </td>
                                        )}
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )
                        ) : adminSubSection === 'emails' ? (
                          <div className="p-4 space-y-4">
                            {!currentAdminCloudSignedIn && (
                              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="text-xs text-slate-800">
                                  <strong>{isSw ? 'Unganisha Email ya Msimamizi' : 'Connect Admin Cloud Email'}</strong>{' '}
                                  {isSw
                                    ? 'ili kuona watumiaji wote waliojisajili (waliolipia na hawajalipia), maduka yao, namba za simu na hali ya vifurushi.'
                                    : 'to inspect every registered user (paid & unpaid), their shops, phone numbers, and package statuses.'}
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await signInWithGoogleEmail();
                                      void refreshCloudDirectory();
                                    } catch {
                                      // ignore cancelled popup
                                    }
                                  }}
                                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                                >
                                  <LogIn className="h-3.5 w-3.5 text-white" />
                                  <span>{isSw ? 'Ingia na Google Admin' : 'Sign In Admin Cloud'}</span>
                                </button>
                              </div>
                            )}

                            {/* Summary KPI Row */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                              <div className="p-3.5 rounded-xl bg-white border border-slate-200">
                                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                  {isSw ? 'Watumiaji Wote' : 'All Registered'}
                                </span>
                                <div className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{statsTotal}</div>
                              </div>
                              <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200">
                                <span className="text-[10px] font-bold uppercase tracking-wide text-teal-800">
                                  {isSw ? 'Waliolipia (Hai)' : 'Paid / Active'}
                                </span>
                                <div className="text-2xl font-black text-teal-900 mt-0.5 tabular-nums">{statsPaid}</div>
                              </div>
                              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200">
                                <span className="text-[10px] font-bold uppercase tracking-wide text-amber-800">
                                  {isSw ? 'Majaribio / Hawajalipia' : 'Trial / Unpaid'}
                                </span>
                                <div className="text-2xl font-black text-amber-900 mt-0.5 tabular-nums">{statsTrialOrUnpaid}</div>
                              </div>
                              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                                <span className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                                  {isSw ? 'Haijathibitishwa' : 'Unverified Email'}
                                </span>
                                <div className="text-2xl font-black text-slate-900 mt-0.5 tabular-nums">{statsUnverified}</div>
                              </div>
                            </div>

                            {/* Filter Chips + Search + Copy Phones + Refresh */}
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {([
                                  { id: 'all', labelSw: `Wote (${statsTotal})`, labelEn: `All (${statsTotal})` },
                                  { id: 'new24h', labelSw: `Wapya 24h (${statsNew24h})`, labelEn: `New 24h (${statsNew24h})` },
                                  { id: 'trial', labelSw: `Majaribio/Hajalipia (${statsTrialOrUnpaid})`, labelEn: `Trial/Unpaid (${statsTrialOrUnpaid})` },
                                  { id: 'paid', labelSw: `Waliolipia (${statsPaid})`, labelEn: `Paid (${statsPaid})` },
                                  { id: 'unverified', labelSw: `Unverified (${statsUnverified})`, labelEn: `Unverified (${statsUnverified})` },
                                  { id: 'verified', labelSw: 'Verified', labelEn: 'Verified' }
                                ] as const).map(chip => (
                                  <button
                                    key={chip.id}
                                    type="button"
                                    onClick={() => setUserFilter(chip.id)}
                                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors border ${
                                      userFilter === chip.id
                                        ? chip.id === 'new24h'
                                          ? 'bg-amber-600 text-white border-amber-600'
                                          : 'bg-teal-700 text-white border-teal-700'
                                        : chip.id === 'new24h' && statsNew24h > 0
                                        ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                    }`}
                                  >
                                    {isSw ? chip.labelSw : chip.labelEn}
                                  </button>
                                ))}
                              </div>

                              <div className="flex items-center gap-2 flex-1 lg:max-w-lg">
                                <div className="relative flex-1">
                                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    type="text"
                                    value={emailSearchQuery}
                                    onChange={e => setEmailSearchQuery(e.target.value)}
                                    placeholder={isSw ? 'Tafuta email, duka, jina, simu...' : 'Search email, shop, name, phone...'}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={handleCopyFilteredPhones}
                                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
                                  title={isSw ? 'Nakili namba zote za simu zilizochujwa' : 'Copy all filtered phone numbers'}
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                  <span className="hidden sm:inline">{isSw ? 'Nakili Simu' : 'Copy Phones'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={handleExportUsersCsv}
                                  disabled={filteredUserRows.length === 0}
                                  className="px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                                  title={isSw ? 'Pakua orodha ya watumiaji (CSV / Excel)' : 'Download users list (CSV / Excel)'}
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span className="hidden sm:inline">{isSw ? 'Pakua CSV' : 'Export CSV'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void refreshCloudDirectory()}
                                  disabled={cloudDirLoading}
                                  className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
                                >
                                  <RefreshCw className={`h-3.5 w-3.5 ${cloudDirLoading ? 'animate-spin' : ''}`} />
                                  <span className="hidden sm:inline">{isSw ? 'Sasisha' : 'Refresh'}</span>
                                </button>
                              </div>
                            </div>

                            {copiedPhonesMsg && (
                              <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center gap-1.5">
                                <Check className="h-3.5 w-3.5 shrink-0" />
                                <span>{copiedPhonesMsg}</span>
                              </div>
                            )}

                            {cloudDirError && (
                              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                                {cloudDirError}
                              </div>
                            )}

                            {filteredUserRows.length === 0 ? (
                              <div className="p-8 text-center text-slate-500 text-xs bg-slate-50 rounded-xl border border-dashed border-slate-200">
                                {isSw
                                  ? 'Hakuna mtumiaji aliyepatikana kwa kichujio hiki. Watumiaji wapya wote wanaojisajili kwa email wataonekana hapa moja kwa moja (waliolipia na ambao hawajalipia).'
                                  : 'No users match this filter. All newly registered email users (paid and unpaid) appear here automatically.'}
                              </div>
                            ) : (
                              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                                <table className="w-full text-left border-collapse">
                                  <thead>
                                    <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
                                      {emailColCtrl.isVisible('email') && (
                                        <th className="py-2.5 px-3">{isSw ? 'Email & Uthibitisho' : 'Email & Verification'}</th>
                                      )}
                                      {emailColCtrl.isVisible('shops') && (
                                        <th className="py-2.5 px-3">{isSw ? 'Duka & Mmiliki' : 'Shop & Owner'}</th>
                                      )}
                                      {emailColCtrl.isVisible('phones') && (
                                        <th className="py-2.5 px-3">{isSw ? 'Simu / WhatsApp' : 'Phone / WhatsApp'}</th>
                                      )}
                                      {emailColCtrl.isVisible('tiers') && (
                                        <th className="py-2.5 px-3">{isSw ? 'Kifurushi & Hali' : 'Package & Status'}</th>
                                      )}
                                      {emailColCtrl.isVisible('registeredAt') && (
                                        <th className="py-2.5 px-3">{isSw ? 'Muda wa Usajili' : 'Registered / Last Seen'}</th>
                                      )}
                                      {emailColCtrl.isVisible('actions') && (
                                        <th className="py-2.5 px-3 text-right">{isSw ? 'Kitendo' : 'Action'}</th>
                                      )}
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100 text-xs">
                                    {filteredUserRows.map(row => {
                                      const shopList = Array.from(row.shops).filter(Boolean);
                                      const phoneList = Array.from(row.phones).filter(Boolean);
                                      const primaryPhoneDigits = phoneList[0]?.replace(/[^0-9]/g, '') || '';
                                      const waDigits = primaryPhoneDigits.startsWith('0')
                                        ? `255${primaryPhoneDigits.slice(1)}`
                                        : primaryPhoneDigits;

                                      const tierBadgeClass = row.currentTier
                                        ? TIER_CONFIGS[row.currentTier].badgeColor
                                        : 'bg-slate-100 text-slate-700 border-slate-200';

                                      const statusPill = (() => {
                                        if (row.licenseStatus === 'Revoked') {
                                          return { label: isSw ? 'Imefutwa' : 'Revoked', cls: 'bg-red-50 text-red-700 border-red-200' };
                                        }
                                        if (row.licenseStatus === 'Expired') {
                                          return { label: isSw ? 'Imeisha' : 'Expired', cls: 'bg-red-50 text-red-700 border-red-200' };
                                        }
                                        if (row.isPaid) {
                                          return { label: isSw ? 'Amelipia (Hai)' : 'Paid Active', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
                                        }
                                        if (row.isTrial || row.licenseStatus === 'Trial') {
                                          return { label: isSw ? 'Majaribio / Hajalipia' : 'Trial / Unpaid', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
                                        }
                                        return { label: isSw ? 'Hajalipia' : 'Unpaid', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
                                      })();

                                      return (
                                        <tr key={row.key} className="hover:bg-slate-50/80 transition-colors">
                                          {emailColCtrl.isVisible('email') && (
                                            <td className="py-3 px-3 align-top">
                                              <div className="flex items-start gap-1.5 font-semibold text-slate-900">
                                                <Mail className="h-3.5 w-3.5 text-teal-700 shrink-0 mt-0.5" />
                                                <span className="break-all">{row.email || '—'}</span>
                                              </div>
                                              <div className="flex flex-wrap items-center gap-1 mt-1.5">
                                                {row.emailVerified === true && (
                                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                                                    <CheckCircle2 className="h-2.5 w-2.5" />
                                                    {isSw ? 'Verified' : 'Verified'}
                                                  </span>
                                                )}
                                                {row.emailVerified === false && (
                                                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-semibold">
                                                    <AlertTriangle className="h-2.5 w-2.5" />
                                                    {isSw ? 'Hajathibitisha' : 'Unverified'}
                                                  </span>
                                                )}
                                                {isRegisteredWithin24h(row) && (
                                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-extrabold uppercase">
                                                    {isSw ? 'MPYA' : 'NEW'}
                                                  </span>
                                                )}
                                                {row.authProvider && (
                                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-medium uppercase">
                                                    {row.authProvider === 'google' ? 'Google' : 'Email'}
                                                  </span>
                                                )}
                                              </div>
                                            </td>
                                          )}

                                          {emailColCtrl.isVisible('shops') && (
                                            <td className="py-3 px-3 align-top">
                                              <div className="font-semibold text-slate-900">
                                                {shopList.length > 0 ? shopList.join(', ') : (isSw ? 'Duka halijawekwa' : 'Unnamed shop')}
                                              </div>
                                              {row.displayName && (
                                                <div className="text-[11px] text-slate-500 mt-0.5">{row.displayName}</div>
                                              )}
                                              {(row.branchCount > 0 || row.licenseKeysCount > 0) && (
                                                <div className="text-[10px] text-slate-400 mt-0.5">
                                                  {row.branchCount > 0 ? `${row.branchCount} ${isSw ? 'tawi' : 'branch(es)'}` : ''}
                                                  {row.branchCount > 0 && row.licenseKeysCount > 0 ? ' • ' : ''}
                                                  {row.licenseKeysCount > 0 ? `${row.licenseKeysCount} ${isSw ? 'vifunguo' : 'key(s)'}` : ''}
                                                </div>
                                              )}
                                            </td>
                                          )}

                                          {emailColCtrl.isVisible('phones') && (
                                            <td className="py-3 px-3 align-top font-mono text-[11px] text-slate-800">
                                              {phoneList.length > 0 ? (
                                                <div className="space-y-1">
                                                  <div>{phoneList.join(', ')}</div>
                                                  {waDigits.length >= 9 && (
                                                    <a
                                                      href={buildSmartFollowUpWhatsAppUrl(row, waDigits)}
                                                      target="_blank"
                                                      rel="noopener noreferrer"
                                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-sans text-[10px] font-semibold"
                                                      title={isSw ? 'Tuma ujumbe wa ufuatiliaji wenye ofa na Lipa Namba' : 'Send pre-filled follow-up message with offer & Lipa Namba'}
                                                    >
                                                      <Send className="h-2.5 w-2.5" />
                                                      <span>{isSw ? 'Fuatilia WhatsApp' : 'Follow up'}</span>
                                                    </a>
                                                  )}
                                                </div>
                                              ) : (
                                                <span className="text-slate-400 font-sans text-[11px]">
                                                  {isSw ? 'Hakuna simu' : 'No phone'}
                                                </span>
                                              )}
                                            </td>
                                          )}

                                          {emailColCtrl.isVisible('tiers') && (
                                            <td className="py-3 px-3 align-top">
                                              <div className="flex flex-col items-start gap-1">
                                                <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${tierBadgeClass}`}>
                                                  {row.currentTier || (isSw ? 'Haijawekwa' : 'N/A')}
                                                </span>
                                                <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${statusPill.cls}`}>
                                                  {statusPill.label}
                                                </span>
                                                {row.licenseExpiresAt && (
                                                  <span className="text-[10px] text-slate-500 font-mono">
                                                    {isSw ? 'Mwisho:' : 'Exp:'} {row.licenseExpiresAt}
                                                  </span>
                                                )}
                                              </div>
                                            </td>
                                          )}

                                          {emailColCtrl.isVisible('registeredAt') && (
                                            <td className="py-3 px-3 align-top font-mono text-[10px] text-slate-600 whitespace-nowrap">
                                              <div className="flex items-center gap-1 text-slate-800">
                                                <Clock className="h-3 w-3 text-slate-400 shrink-0" />
                                                <span>{row.registeredAt || '—'}</span>
                                              </div>
                                              {row.lastActivity && row.lastActivity !== row.registeredAt && (
                                                <div className="text-slate-400 mt-0.5 pl-4">
                                                  {isSw ? 'Mwisho:' : 'Seen:'} {row.lastActivity}
                                                </div>
                                              )}
                                            </td>
                                          )}

                                          {emailColCtrl.isVisible('actions') && (
                                            <td className="py-3 px-3 align-top text-right whitespace-nowrap">
                                              <button
                                                type="button"
                                                onClick={() => handlePrefillIssueKey(row)}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-[11px] cursor-pointer transition-colors"
                                              >
                                                <KeyRound className="h-3 w-3" />
                                                <span>{isSw ? 'Tengeneza Kifunguo' : 'Issue Key'}</span>
                                              </button>
                                            </td>
                                          )}
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        ) : adminAuditLogs.length === 0 ? (
                          <div className="p-8 text-center text-slate-500 text-xs">
                            No license audit events recorded yet. Key creations, activations, and revocations will appear
                            here.
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="border-b border-slate-200 bg-slate-50/50 text-[10px] font-bold uppercase text-slate-500">
                                  {auditColCtrl.isVisible('timestamp') && <th className="py-2.5 px-3">Timestamp</th>}
                                  {auditColCtrl.isVisible('event') && <th className="py-2.5 px-3">Event</th>}
                                  {auditColCtrl.isVisible('customer') && <th className="py-2.5 px-3">Customer</th>}
                                  {auditColCtrl.isVisible('maskedKey') && <th className="py-2.5 px-3">Masked Key</th>}
                                  {auditColCtrl.isVisible('details') && <th className="py-2.5 px-3">Details</th>}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-xs">
                                {adminAuditLogs.map(entry => (
                                  <tr key={entry.id} className="hover:bg-slate-50/80">
                                    {auditColCtrl.isVisible('timestamp') && (
                                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                        {entry.timestamp}
                                      </td>
                                    )}
                                    {auditColCtrl.isVisible('event') && (
                                      <td className="py-2.5 px-3">
                                        <span
                                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                            entry.action === 'KEY_GENERATED'
                                              ? 'bg-slate-100 text-slate-900 border-slate-300'
                                              : entry.action === 'KEY_ACTIVATED'
                                                ? 'bg-slate-900 text-white border-slate-900'
                                                : 'bg-white text-slate-900 border-slate-900'
                                          }`}
                                        >
                                          {entry.action.replace('_', ' ')}
                                        </span>
                                      </td>
                                    )}
                                    {auditColCtrl.isVisible('customer') && (
                                      <td className="py-2.5 px-3 font-semibold text-slate-900">{entry.clientName}</td>
                                    )}
                                    {auditColCtrl.isVisible('maskedKey') && (
                                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{entry.maskedKey}</td>
                                    )}
                                    {auditColCtrl.isVisible('details') && (
                                      <td className="py-2.5 px-3 text-slate-600">{entry.details}</td>
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer — Clean single-row on mobile, never clipped */}
        <div className="px-4 sm:px-5 py-2.5 sm:py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[10px] sm:text-[11px] text-slate-500 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 min-w-0">
            <ShieldCheck className="h-4 w-4 text-teal-700 shrink-0" />
            <span className="truncate">Cryptographic Offline &amp; Online License Verification</span>
          </div>
          <div className="flex items-center gap-1.5 sm:hidden text-slate-600 font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-700 shrink-0" />
            <span>{isSw ? 'Offline & Online' : 'Offline & Online'}</span>
          </div>
          <div className="font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap shrink-0">
            Powered by <strong className="text-slate-900">DEV TEK INNOVATION</strong>
          </div>
        </div>
      </div>

      {/* Edit Customer License Modal */}
      {editingLicense && (
        <div className="fixed inset-0 bg-slate-950/75 z-[10000] flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-slate-100 text-slate-900 border border-slate-200">
                  <Pencil className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Edit Customer License</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingLicense(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedLicense} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Customer / Business Name</label>
                <input
                  type="text"
                  required
                  value={editingLicense.clientName}
                  onChange={e => setEditingLicense(prev => prev ? { ...prev, clientName: e.target.value } : prev)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Client Email</label>
                  <input
                    type="email"
                    value={editingLicense.clientEmail}
                    onChange={e => setEditingLicense(prev => prev ? { ...prev, clientEmail: e.target.value } : prev)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={editingLicense.customerPhone}
                    onChange={e => setEditingLicense(prev => prev ? { ...prev, customerPhone: e.target.value } : prev)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Subscription Package</label>
                  <select
                    value={editingLicense.tier}
                    onChange={e => {
                      const nextTier = e.target.value as LicenseTier;
                      setEditingLicense(prev =>
                        prev
                          ? {
                              ...prev,
                              tier: nextTier,
                              maxBranches: TIER_CONFIGS[nextTier].maxBranches
                            }
                          : prev
                      );
                    }}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-semibold"
                  >
                    <option value="Starter">Starter</option>
                    <option value="Professional">Professional</option>
                    <option value="Enterprise">Enterprise</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Max Branches</label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    required
                    value={editingLicense.maxBranches}
                    onChange={e =>
                      setEditingLicense(prev =>
                        prev ? { ...prev, maxBranches: Math.max(1, Math.min(999, Number(e.target.value) || 1)) } : prev
                      )
                    }
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">Expiry Date (or LIFETIME)</label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + 30);
                        setEditingLicense(prev => prev ? { ...prev, expiresAt: d.toISOString().split('T')[0] } : prev);
                      }}
                      className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    >
                      +30 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date();
                        d.setDate(d.getDate() + 365);
                        setEditingLicense(prev => prev ? { ...prev, expiresAt: d.toISOString().split('T')[0] } : prev);
                      }}
                      className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    >
                      +1 Year
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingLicense(prev => prev ? { ...prev, expiresAt: 'LIFETIME' } : prev)
                      }
                      className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
                    >
                      Lifetime
                    </button>
                  </div>
                </div>
                <input
                  type={editingLicense.expiresAt === 'LIFETIME' ? 'text' : 'date'}
                  required
                  value={editingLicense.expiresAt}
                  onChange={e => setEditingLicense(prev => prev ? { ...prev, expiresAt: e.target.value } : prev)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingLicense(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold cursor-pointer"
                >
                  {isSavingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Enlarged Official Lipa Namba QR Modal */}
      {showLipaQrModal && (
        <div
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-xs z-[10010] flex items-center justify-center p-4"
          onClick={() => setShowLipaQrModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-sm w-full overflow-hidden shadow-2xl border border-slate-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{DEV_TEK_LIPA_NAME}</div>
                <div className="text-[10px] text-slate-300">
                  {DEV_TEK_LIPA_PROVIDER} • Lipa Namba: <span className="font-mono font-bold text-white">{DEV_TEK_LIPA_NUMBER}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLipaQrModal(false)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close QR preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 flex flex-col items-center gap-3">
              <img
                src={DEV_TEK_LIPA_QR_IMAGE}
                alt={`${DEV_TEK_LIPA_NAME} Lipa Namba ${DEV_TEK_LIPA_NUMBER} QR`}
                className="w-full max-h-[60vh] object-contain rounded-xl border border-slate-200 bg-white"
              />
              <div className="w-full flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase text-slate-500">
                    {isSw ? 'Lipa Namba' : 'Lipa Number'}
                  </div>
                  <div className="font-mono text-lg font-black text-slate-900">{DEV_TEK_LIPA_NUMBER}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(DEV_TEK_LIPA_NUMBER);
                    setCopiedLipa(true);
                    setTimeout(() => setCopiedLipa(false), 2000);
                  }}
                  className="px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedLipa ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedLipa ? (isSw ? 'Imenakiliwa!' : 'Copied!') : (isSw ? 'Nakili' : 'Copy')}</span>
                </button>
              </div>
              <p className="text-[11px] text-center text-slate-500">
                {isSw
                  ? 'Scan kwa Mixx by Yas, M-Pesa, Airtel Money, HaloPesa au App ya Benki yoyote.'
                  : 'Scan with Mixx by Yas, M-Pesa, Airtel Money, HaloPesa, or any Banking app.'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
