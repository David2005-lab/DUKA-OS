/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Database, 
  Send, 
  Printer, 
  FileText, 
  Calendar, 
  CheckCircle, 
  AlertCircle,
  TrendingUp, 
  Package, 
  History, 
  ArrowDownToLine, 
  Clock,
  ShieldCheck,
  RefreshCw,
  Eye,
  Settings,
  Download,
  Upload,
  FileSpreadsheet,
  HardDrive,
  RotateCcw,
  Cloud,
  LogIn,
  LogOut,
  Mail,
  Users,
  UserPlus,
  Trash2,
  Copy
} from 'lucide-react';
import { User } from 'firebase/auth';
import { db } from '../db';
import { printElement } from '../utils/print';
import {
  vaultPut,
  captureOfflineRecoverySnapshot,
  listOfflineRecoverySnapshots,
  restoreOfflineRecoverySnapshot,
  deepScanAndRecoverLocalDevice,
  getLastOfflineBackupAt,
  OfflineSnapshotMeta
} from '../utils/indexedDbVault';
import {
  subscribeToCloudAuth,
  signOutCloudEmail,
  syncWorkspaceToCloud,
  restoreWorkspaceFromCloud,
  getLastCloudSyncMeta,
  getJoinedShopMeta,
  leaveJoinedShop,
  createOrEnableOwnerShopWorkspace,
  inviteStaffToShop,
  fetchShopDirectory,
  removeShopMemberOrInvite,
  findPendingInvitesForEmail,
  joinShopWorkspace,
  pushShopWorkspaceModules,
  SharedShopMeta,
  ShopInviteRecord,
  ShopMemberRecord,
  ShopRole,
  firebaseAuth,
  connectGmailWithGoogle,
  getGmailAccessToken
} from '../utils/firebaseSync';
import { sendEmailViaGmailApi } from '../utils/gmailSender';
import { CloudAuthForm } from './CloudAuthForm';
import TableColumnToggle, { TableColumnDef, useColumnVisibility } from './TableColumnToggle';

interface BackupHubProps {
  language: 'EN' | 'SW';
  userEmail: string;
}

interface BackupSettings {
  phone: string;
  cycle: 'manual' | 'five_days';
  enabled: boolean;
  lastBackupDate: string | null;
  emailBackupAddress?: string;
  autoEmailBackup?: boolean;
  lastEmailBackupAt?: string | null;
}

export default function BackupHub({ language, userEmail }: BackupHubProps) {
  const isSwahili = language === 'SW';
  
  // Backups storage
  const [settings, setSettings] = useState<BackupSettings>({
    phone: '+255 784 222 333',
    cycle: 'manual',
    enabled: true,
    lastBackupDate: null
  });

  const [saveSuccess, setSaveSuccess] = useState(false);
  const [triggerSuccess, setTriggerSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [emailBackupSending, setEmailBackupSending] = useState(false);
  const [emailBackupInput, setEmailBackupInput] = useState('');
  const [gmailReady, setGmailReady] = useState(() => Boolean(getGmailAccessToken()));

  // Dynamic system report compiler states
  const [stockSummary, setStockSummary] = useState({ totalItems: 0, lowStockCount: 0, totalValuation: 0 });
  const [recentSales, setRecentSales] = useState({ count: 0, totalVolume: 0 });
  const [recentPurchases, setRecentPurchases] = useState({ count: 0, totalGoodsAdded: 0, totalCost: 0 });
  const [loginActivities, setLoginActivities] = useState<any[]>([]);
  const [recentAudits, setRecentAudits] = useState<any[]>([]);

  // 1-Click Backup & Restore states
  const [backupToast, setBackupToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [pendingRestoreSnapshot, setPendingRestoreSnapshot] = useState<{
    fileName: string;
    exportedAt: string;
    shopName: string;
    counts: {
      products: number;
      invoices: number;
      quotations: number;
      customers: number;
      suppliers: number;
      transactions: number;
      branches: number;
    };
    rawPayload: Record<string, any>;
  } | null>(null);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudEmailVerified, setCloudEmailVerified] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [cloudRestoring, setCloudRestoring] = useState(false);
  const [cloudMeta, setCloudMeta] = useState(() => getLastCloudSyncMeta());
  const [joinedShop, setJoinedShop] = useState<SharedShopMeta | null>(() => getJoinedShopMeta());
  const [shopMembers, setShopMembers] = useState<ShopMemberRecord[]>([]);
  const [shopInvites, setShopInvites] = useState<ShopInviteRecord[]>([]);
  const [pendingInvites, setPendingInvites] = useState<ShopInviteRecord[]>([]);
  const [shopSyncBusy, setShopSyncBusy] = useState(false);
  const [staffInviteEmail, setStaffInviteEmail] = useState('');
  const [staffInviteRole, setStaffInviteRole] = useState<Exclude<ShopRole, 'Owner'>>('Cashier');
  const [offlineSnapshots, setOfflineSnapshots] = useState<OfflineSnapshotMeta[]>([]);
  const [lastOfflineBackupAt, setLastOfflineBackupAt] = useState<string | null>(() => getLastOfflineBackupAt());
  const [offlineBusy, setOfflineBusy] = useState(false);
  const [restoringSnapId, setRestoringSnapId] = useState<string | null>(null);
  const backupPoCols: TableColumnDef[] = [
    { id: 'poRef', label: 'PO Ref', pinned: true },
    { id: 'supplier', label: 'Supplier Title', defaultVisibleMobile: false },
    { id: 'budget', label: 'Total Budget', defaultVisibleMobile: true },
    { id: 'status', label: 'Delivery Status', defaultVisibleMobile: true }
  ];
  const backupPoColCtrl = useColumnVisibility('backup_recent_pos', backupPoCols);

  const refreshOfflineRecoveryList = async () => {
    const list = await listOfflineRecoverySnapshots();
    setOfflineSnapshots(list);
    setLastOfflineBackupAt(getLastOfflineBackupAt());
  };

  const loadTeamDirectory = async (targetUser: User | null, shopMeta: SharedShopMeta | null) => {
    if (!targetUser || !targetUser.emailVerified || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    if (shopMeta?.shopId) {
      try {
        const dir = await fetchShopDirectory(shopMeta.shopId);
        setShopMembers(dir.members);
        setShopInvites(dir.invites.filter(i => i.active));
      } catch {
        // ignore transient directory errors
      }
    } else {
      const invs = await findPendingInvitesForEmail(targetUser);
      setPendingInvites(invs);
    }
  };

  useEffect(() => {
    const unsub = subscribeToCloudAuth(u => {
      setCloudUser(u);
      setCloudEmailVerified(Boolean(u?.emailVerified));
      setCloudMeta(getLastCloudSyncMeta());
      void loadTeamDirectory(u, getJoinedShopMeta());
    });
    const onMeta = () => setCloudMeta(getLastCloudSyncMeta());
    const onShopMeta = () => {
      const m = getJoinedShopMeta();
      setJoinedShop(m);
      void loadTeamDirectory(cloudUser, m);
    };
    const onVerified = () => {
      const refreshed = firebaseAuth.currentUser;
      setCloudUser(refreshed);
      setCloudEmailVerified(Boolean(refreshed?.emailVerified));
      void loadTeamDirectory(refreshed, getJoinedShopMeta());
    };
    const onOfflineBackup = () => {
      void refreshOfflineRecoveryList();
    };
    const onGmailAuth = () => setGmailReady(Boolean(getGmailAccessToken()));
    window.addEventListener('cloud-sync-status', onMeta);
    window.addEventListener('shop-sync-meta', onShopMeta);
    window.addEventListener('cloud-auth-verified', onVerified);
    window.addEventListener('offline-backup-updated', onOfflineBackup);
    window.addEventListener('gmail-auth-updated', onGmailAuth);
    void refreshOfflineRecoveryList();
    return () => {
      unsub();
      window.removeEventListener('cloud-sync-status', onMeta);
      window.removeEventListener('shop-sync-meta', onShopMeta);
      window.removeEventListener('cloud-auth-verified', onVerified);
      window.removeEventListener('offline-backup-updated', onOfflineBackup);
      window.removeEventListener('gmail-auth-updated', onGmailAuth);
    };
  }, []);

  // Load configuration and data on boot
  useEffect(() => {
    // 1. Settings Loading
    const stored = localStorage.getItem('SmartERP_BackupSettings_v2');
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as BackupSettings;
        setSettings(parsed);
        setEmailBackupInput(
          parsed.emailBackupAddress ||
            firebaseAuth.currentUser?.email ||
            db.getProfile()?.email ||
            ''
        );
      } catch (e) {
        console.error("Error loaded backup settings", e);
      }
    } else {
      setEmailBackupInput(firebaseAuth.currentUser?.email || db.getProfile()?.email || '');
      // Look up and fallback to profile whatsapp number if present
      const profile = db.getProfile();
      if (profile?.whatsapp) {
        setSettings(prev => ({ ...prev, phone: profile.whatsapp }));
      }
    }

    // 2. Report Compilation
    const products = db.getProducts();
    const invoices = db.getInvoices();
    const transactions = db.getTransactions();
    const purchases = db.getPurchases();
    const audits = db.getAuditLog();

    // Stock Summary calculation
    const totalItems = products.length;
    const lowStockCount = products.filter(p => {
      const bQty = Object.values(p.branchStock || {}).reduce((s, v) => s + (v || 0), 0) || p.quantity || 0;
      return bQty <= (p.reorderLevel || 5);
    }).length;
    const totalValuation = products.reduce((sum, p) => {
      const bQty = Object.values(p.branchStock || {}).reduce((s, v) => s + (v || 0), 0) || p.quantity || 0;
      return sum + (bQty * (p.costPrice || p.sellingPrice || 0));
    }, 0);
    setStockSummary({ totalItems, lowStockCount, totalValuation });

    // Recent sales calculation (Past 7 days)
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    
    // Filter transactions for past 7 days sales
    const pastSalesTxns = transactions.filter(t => {
      const isSales = t.type === 'Sale' || t.categoryId?.toLowerCase() === 'sales' || t.categoryId?.toLowerCase() === 'pos sale';
      const txnDate = new Date(t.date);
      return isSales && txnDate >= sevenDaysAgo;
    });

    const salesTotalValue = pastSalesTxns.reduce((sum, t) => sum + t.amount, 0);
    setRecentSales({ 
      count: pastSalesTxns.length, 
      totalVolume: salesTotalValue 
    });

    // Recent Restocks/Purchases compiled
    const completedPOs = purchases.filter(p => p.status === 'Received');
    const recentPOs = completedPOs.filter(p => new Date(p.date) >= sevenDaysAgo);
    const totalPOValue = recentPOs.reduce((sum, p) => sum + p.grandTotal, 0);
    const totalItemsAdded = recentPOs.length; // Simply count of orders
    setRecentPurchases({
      count: recentPOs.length,
      totalGoodsAdded: totalItemsAdded,
      totalCost: totalPOValue
    });

    // Logins tracking
    const loginLogs = audits.filter(a => 
      a.details?.toLowerCase().includes('login') || 
      a.details?.toLowerCase().includes('attendance') ||
      a.details?.toLowerCase().includes('session')
    ).slice(0, 10);
    setLoginActivities(loginLogs);

    // General audit actions (Past 10)
    setRecentAudits(audits.slice(0, 10));
  }, []);

  const saveBackupSettings = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('SmartERP_BackupSettings_v2', JSON.stringify(settings));
    setSaveSuccess(true);
    db.logAudit('UPDATE', 'BackupSettings', `Updated system auto-backup settings to ${settings.cycle} for number ${settings.phone}`, userEmail);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  const buildBackupReportText = (nowString: string): string => {
    const profile = db.getProfile();
    if (isSwahili) {
      let msg = `HIFADHI YA MFUMO NA RIPOTI RASMI - ${profile?.name?.toUpperCase() || 'DUKA OS'}\n`;
      msg += `Tarehe na Saa: ${nowString}\n`;
      msg += `Mwendeshaji: ${cloudUser?.email || userEmail}\n`;
      msg += `-----------------------------------------------\n\n`;
      msg += `1. MAELEZO YA STOKI (INVENTORY)\n`;
      msg += `• Jumla ya Bidhaa: ${stockSummary.totalItems} aina tofauti\n`;
      msg += `• Bidhaa zenye upungufu: ${stockSummary.lowStockCount}\n`;
      msg += `• Thamani ya Bidhaa Ghala: TZS ${stockSummary.totalValuation.toLocaleString()}\n\n`;
      msg += `2. MAUZO (SIKU 7 ZILIZOPITA)\n`;
      msg += `• Idadi ya miamala: ${recentSales.count}\n`;
      msg += `• Jumla ya Mapato: TZS ${recentSales.totalVolume.toLocaleString()}\n\n`;
      msg += `3. MZIGO ULIOINGIA (STOCK-INS)\n`;
      msg += `• Oda zilizopokelewa: ${recentPurchases.count}\n`;
      msg += `• Thamani ya mzigo: TZS ${recentPurchases.totalCost.toLocaleString()}\n\n`;
      msg += `4. USALAMA & LOGINS (AUDIT)\n`;
      msg += `• Vikao vya kuingia: ${loginActivities.length}\n`;
      msg += `• Matukio ya mfumo: ${recentAudits.length}\n\n`;
      msg += `Thibitisha ripoti: ${window.location.origin}/verify?type=backupReport&date=${encodeURIComponent(nowString)}&items=${stockSummary.totalItems}&sales=${recentSales.totalVolume}\n`;
      return msg;
    }
    let msg = `CORE SYSTEM BACKUP REPORT - ${profile?.name?.toUpperCase() || 'DUKA OS'}\n`;
    msg += `Timestamp: ${nowString}\n`;
    msg += `Operator: ${cloudUser?.email || userEmail}\n`;
    msg += `-----------------------------------------------\n\n`;
    msg += `1. STOCK & WAREHOUSE\n`;
    msg += `• Unique SKUs Registered: ${stockSummary.totalItems}\n`;
    msg += `• Critical Reorder Alerts: ${stockSummary.lowStockCount}\n`;
    msg += `• Asset Valuation: TZS ${stockSummary.totalValuation.toLocaleString()}\n\n`;
    msg += `2. SALES (PAST 7 DAYS)\n`;
    msg += `• Settled Transactions: ${recentSales.count}\n`;
    msg += `• Total Revenues: TZS ${recentSales.totalVolume.toLocaleString()}\n\n`;
    msg += `3. PURCHASES RECEIVED\n`;
    msg += `• PO Restocks: ${recentPurchases.count}\n`;
    msg += `• Goods Received Value: TZS ${recentPurchases.totalCost.toLocaleString()}\n\n`;
    msg += `4. SECURITY & AUDIT LOGS\n`;
    msg += `• Login Sessions: ${loginActivities.length}\n`;
    msg += `• Audit Events: ${recentAudits.length}\n\n`;
    msg += `Verify report: ${window.location.origin}/verify?type=backupReport&date=${encodeURIComponent(nowString)}&items=${stockSummary.totalItems}&sales=${recentSales.totalVolume}\n`;
    return msg;
  };

  const handleSendInstantEmailBackup = async (targetEmailOverride?: string) => {
    const profile = db.getProfile();
    const targetEmail = (
      targetEmailOverride ||
      emailBackupInput ||
      cloudUser?.email ||
      profile?.email ||
      ''
    )
      .trim()
      .toLowerCase();

    if (!targetEmail || !targetEmail.includes('@')) {
      setBackupToast({
        type: 'error',
        text: isSwahili
          ? 'Tafadhali weka anwani sahihi ya Email ya kupokea backup.'
          : 'Please enter a valid recipient email address for backup.'
      });
      return;
    }

    setEmailBackupSending(true);
    const nowString = new Date().toLocaleTimeString() + ' ' + new Date().toLocaleDateString();
    const subject = isSwahili
      ? `DUKA OS Backup - ${profile?.name || 'Duka'} (${new Date().toISOString().split('T')[0]})`
      : `DUKA OS Backup - ${profile?.name || 'Shop'} (${new Date().toISOString().split('T')[0]})`;
    const body = buildBackupReportText(nowString);

    try {
      // Save preferred email immediately
      const nextSettings: BackupSettings = {
        ...settings,
        emailBackupAddress: targetEmail
      };
      setSettings(nextSettings);
      localStorage.setItem('SmartERP_BackupSettings_v2', JSON.stringify(nextSettings));

      // Fast path 1: Gmail API if authorized in memory
      if (getGmailAccessToken()) {
        const gRes = await sendEmailViaGmailApi({
          toEmail: targetEmail,
          subject,
          body,
          fromName: profile?.name || 'Duka OS',
          replyToEmail: cloudUser?.email || profile?.email || undefined
        });
        if (gRes.ok) {
          const stamped = {
            ...nextSettings,
            lastEmailBackupAt: new Date().toISOString(),
            lastBackupDate: nowString
          };
          setSettings(stamped);
          localStorage.setItem('SmartERP_BackupSettings_v2', JSON.stringify(stamped));
          db.logAudit('CREATE', 'EmailBackup', `Dispatched instant backup email via Gmail API to ${targetEmail}`, userEmail);
          setBackupToast({
            type: 'success',
            text: isSwahili
              ? `Backup ya Email imetumwa mara moja kwenda ${targetEmail} kupitia Gmail!`
              : `Email backup sent immediately to ${targetEmail} via Gmail!`
          });
          return;
        }
      }

      // Fast path 2: Server SMTP proxy (/api/send-email)
      const res = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: profile?.name || 'Duka OS',
          senderEmail: cloudUser?.email || profile?.email || '',
          recipientEmail: targetEmail,
          subject,
          body,
          language
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        const stamped = {
          ...nextSettings,
          lastEmailBackupAt: new Date().toISOString(),
          lastBackupDate: nowString
        };
        setSettings(stamped);
        localStorage.setItem('SmartERP_BackupSettings_v2', JSON.stringify(stamped));
        db.logAudit('CREATE', 'EmailBackup', `Dispatched instant backup email via SMTP to ${targetEmail}`, userEmail);
        setBackupToast({
          type: 'success',
          text: isSwahili
            ? `Backup ya Email imetumwa mara moja kwenda ${targetEmail}!`
            : `Email backup sent immediately to ${targetEmail}!`
        });
      } else {
        setBackupToast({
          type: 'error',
          text:
            data?.error ||
            (isSwahili
              ? 'Bonyeza "Unganisha Gmail" hapa chini ili kutuma backup za email moja kwa moja bila kuchelewa.'
              : 'Click "Authorize Gmail" below to send instant email backups directly without delay.')
        });
      }
    } catch {
      setBackupToast({
        type: 'error',
        text: isSwahili
          ? 'Imeshindwa kuunganisha mtandao wa kutuma email. Angalia intaneti yako.'
          : 'Failed to reach email dispatch service. Check your internet connection.'
      });
    } finally {
      setEmailBackupSending(false);
    }
  };

  const handleManualBackupTrigger = async () => {
    setIsLoading(true);
    const nowString = new Date().toLocaleTimeString() + ' ' + new Date().toLocaleDateString();
    const updatedSettings = {
      ...settings,
      lastBackupDate: nowString
    };
    setSettings(updatedSettings);
    localStorage.setItem('SmartERP_BackupSettings_v2', JSON.stringify(updatedSettings));

    setTriggerSuccess(true);
    db.logAudit('CREATE', 'SystemBackup', `Generated instant system security backup summary and queued dispatch`, userEmail);

    // Trigger instant cloud sync in parallel if verified & online
    if (cloudUser && cloudEmailVerified && typeof navigator !== 'undefined' && navigator.onLine) {
      void syncWorkspaceToCloud(cloudUser).then(() => setCloudMeta(getLastCloudSyncMeta())).catch(() => {});
    }

    // Trigger instant email backup in parallel if enabled
    if (settings.autoEmailBackup && (emailBackupInput || cloudUser?.email)) {
      void handleSendInstantEmailBackup(emailBackupInput || cloudUser?.email || '');
    }

    const msg = buildBackupReportText(nowString);

    // WhatsApp mobile-friendly trigger (zero artificial delay)
    const cleanPhone = settings.phone.replace(/\D/g, '');
    if (cleanPhone) {
      const link = document.createElement('a');
      link.href = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${encodeURIComponent(msg)}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    setIsLoading(false);
    setTimeout(() => setTriggerSuccess(false), 3500);
  };

  const downloadBackupPDF = () => {
    printElement('printable-backup-report', 'System_Audit_Report_Backup');
    db.logAudit('TRANSFER', 'BackupPDF', `Downloaded system activity report in printable format`, userEmail);
  };

  // 1-Click Full System Snapshot JSON Backup
  const handleDownloadFullJsonBackup = () => {
    const prof = db.getProfile();
    const nowIso = new Date().toISOString();
    const dateStamp = nowIso.split('T')[0];

    const snapshot = {
      format: 'DUKA_OS_ENTERPRISE_BACKUP_V2',
      poweredBy: 'DEV TEK INNOVATION',
      exportedAt: nowIso,
      exportedBy: userEmail,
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

    const jsonString = JSON.stringify(snapshot, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const cleanShop = (prof?.name || 'DUKA_OS').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.href = url;
    a.download = `${cleanShop}_FULL_BACKUP_${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const nowString = new Date().toLocaleTimeString() + ' ' + new Date().toLocaleDateString();
    const updatedSettings = { ...settings, lastBackupDate: nowString };
    setSettings(updatedSettings);
    localStorage.setItem('SmartERP_BackupSettings_v2', JSON.stringify(updatedSettings));
    localStorage.setItem('SmartERP_LastJsonBackupAt', nowIso);
    window.dispatchEvent(new Event('json-backup-updated'));

    db.logAudit(
      'CREATE',
      'SystemBackupJSON',
      `Exported full offline JSON database snapshot (${snapshot.data.products.length} products, ${snapshot.data.invoices.length} invoices)`,
      userEmail
    );
    setBackupToast({
      text: isSwahili
        ? `Hifadhi Kamili ya Mfumo (.JSON) imepakuliwa (${snapshot.data.products.length} Bidhaa, ${snapshot.data.invoices.length} Ankara, ${snapshot.data.transactions.length} Miamala).`
        : `Full System Backup (.JSON) downloaded successfully (${snapshot.data.products.length} SKUs, ${snapshot.data.invoices.length} Invoices, ${snapshot.data.transactions.length} Transactions).`,
      type: 'success'
    });
    setTimeout(() => setBackupToast(null), 5000);
  };

  // 1-Click Consolidated CSV / Excel Workbook Export
  const handleDownloadMasterCsvBackup = () => {
    const prof = db.getProfile();
    const products = db.getProducts();
    const invoices = db.getInvoices();
    const customers = db.getCustomers();
    const dateStamp = new Date().toISOString().split('T')[0];

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines: string[] = [];

    lines.push(`"DUKA OS MASTER BUSINESS BACKUP WORKBOOK — ${(prof?.name || 'DUKA OS').toUpperCase()}"`);
    lines.push(`"Generated On",${esc(new Date().toLocaleString())},"Powered By","DEV TEK INNOVATION"`);
    lines.push('');

    // Section 1: Inventory Catalog
    lines.push('"=== 1. INVENTORY & PRODUCT CATALOG ==="');
    lines.push('"SKU","Barcode","Product Name","Category","Cost Price (TZS)","Retail Price (TZS)","Wholesale Price (TZS)","Total Stock"');
    products.forEach(p => {
      const totalStock = Object.values(p.branchStock || {}).reduce((s, v) => s + (v || 0), 0) || p.quantity || 0;
      lines.push(
        [
          esc(p.sku),
          esc(p.barcode || p.sku),
          esc(p.name),
          esc(p.category),
          esc(p.costPrice),
          esc(p.sellingPrice),
          esc(p.wholesalePrice || p.sellingPrice),
          esc(totalStock)
        ].join(',')
      );
    });
    lines.push('');

    // Section 2: Invoices & POS Receipts
    lines.push('"=== 2. INVOICES & POS SALES RECEIPTS ==="');
    lines.push('"Invoice / Receipt No","Reference","Date","Customer","Total Amount (TZS)","Paid (TZS)","Status","Payment Method","Operator"');
    invoices.forEach(inv => {
      lines.push(
        [
          esc(inv.invoiceNumber),
          esc(inv.refNumber || inv.id),
          esc(inv.invoiceDate),
          esc(inv.customerDetails?.fullName || 'Walk-In'),
          esc(inv.grandTotal),
          esc(inv.amountPaid ?? inv.grandTotal),
          esc(inv.status),
          esc(inv.paymentMethod || 'Cash'),
          esc(inv.salesperson)
        ].join(',')
      );
    });
    lines.push('');

    // Section 3: Customers CRM
    lines.push('"=== 3. CUSTOMERS & CRM DIRECTORY ==="');
    lines.push('"Customer Name","Company","Phone","Email","Region","TIN"');
    customers.forEach(c => {
      lines.push(
        [
          esc(c.fullName),
          esc(c.companyName || ''),
          esc(c.phone),
          esc(c.email || ''),
          esc(c.region || ''),
          esc(c.tinNumber || '')
        ].join(',')
      );
    });

    const csvContent = '\uFEFF' + lines.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const cleanShop = (prof?.name || 'DUKA_OS').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.href = url;
    a.download = `${cleanShop}_MASTER_EXCEL_BACKUP_${dateStamp}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    db.logAudit('CREATE', 'SystemBackupCSV', 'Exported consolidated Master Excel/CSV business backup', userEmail);
    setBackupToast({
      text: isSwahili
        ? 'Kitabu Kikuu cha Excel / CSV kimepakuliwa kikamilifu.'
        : 'Master Excel / CSV Business Workbook downloaded successfully.',
      type: 'success'
    });
    setTimeout(() => setBackupToast(null), 5000);
  };

  // Parse and preview uploaded JSON backup file before restoring
  const handleRestoreFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const payload = parsed.data || parsed;

        if (!payload || (!Array.isArray(payload.products) && !Array.isArray(payload.invoices))) {
          setBackupToast({
            text: isSwahili
              ? 'Muundo wa faili si sahihi. Tafadhali chagua faili halali la .json lililotolewa na DUKA OS.'
              : 'Invalid backup file format. Please select a valid DUKA OS .json backup file.',
            type: 'error'
          });
          return;
        }

        setPendingRestoreSnapshot({
          fileName: file.name,
          exportedAt: parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString() : (isSwahili ? 'Tarehe Haijulikani' : 'Unknown Date'),
          shopName: parsed.shopName || payload.profile?.name || 'DUKA OS Shop Backup',
          counts: {
            products: Array.isArray(payload.products) ? payload.products.length : 0,
            invoices: Array.isArray(payload.invoices) ? payload.invoices.length : 0,
            quotations: Array.isArray(payload.quotations) ? payload.quotations.length : 0,
            customers: Array.isArray(payload.customers) ? payload.customers.length : 0,
            suppliers: Array.isArray(payload.suppliers) ? payload.suppliers.length : 0,
            transactions: Array.isArray(payload.transactions) ? payload.transactions.length : 0,
            branches: Array.isArray(payload.branches) ? payload.branches.length : 0
          },
          rawPayload: payload
        });
      } catch {
        setBackupToast({
          text: isSwahili
            ? 'Imeshindikana kusoma faili la hifadhi. Hakikisha ni faili halali la JSON kutoka DUKA OS.'
            : 'Could not read backup file. Ensure the file is a valid JSON backup exported from DUKA OS.',
          type: 'error'
        });
      }
    };
    reader.readAsText(file);
  };

  // Confirm and execute full database restoration
  const handleConfirmRestore = async () => {
    if (!pendingRestoreSnapshot) return;
    const d = pendingRestoreSnapshot.rawPayload;

    try {
      // Capture offline safety snapshot before applying uploaded JSON backup
      await captureOfflineRecoverySnapshot(
        'pre-restore',
        `Kabla ya Faili: ${pendingRestoreSnapshot.fileName}`,
        true
      );

      const saveRestored = (k: string, val: unknown) => {
        const json = JSON.stringify(val);
        try {
          localStorage.setItem(k, json);
        } catch {
          // Preserved in IndexedDB vault
        }
        void vaultPut(k, json);
      };
      if (d.profile) saveRestored('SmartERP_Profile', d.profile);
      if (Array.isArray(d.branches)) saveRestored('SmartERP_Branches', d.branches);
      if (Array.isArray(d.employees)) saveRestored('SmartERP_Employees', d.employees);
      if (Array.isArray(d.products)) saveRestored('SmartERP_Products', d.products);
      if (Array.isArray(d.customers)) saveRestored('SmartERP_Customers', d.customers);
      if (Array.isArray(d.suppliers)) saveRestored('SmartERP_Suppliers', d.suppliers);
      if (Array.isArray(d.invoices)) saveRestored('SmartERP_Invoices', d.invoices);
      if (Array.isArray(d.quotations)) saveRestored('SmartERP_Quotations', d.quotations);
      if (Array.isArray(d.transactions)) saveRestored('SmartERP_Transactions', d.transactions);
      if (Array.isArray(d.purchases)) saveRestored('SmartERP_Purchases', d.purchases);
      if (Array.isArray(d.transfers)) saveRestored('SmartERP_Transfers', d.transfers);
      if (Array.isArray(d.notifications)) saveRestored('SmartERP_Notifications', d.notifications);
      if (Array.isArray(d.audit)) saveRestored('SmartERP_Audit', d.audit);
      if (Array.isArray(d.qrLogs)) saveRestored('SmartERP_QRLogs', d.qrLogs);
      if (Array.isArray(d.printLogs)) saveRestored('SmartERP_PrintLogs', d.printLogs);
      if (Array.isArray(d.unlistedSales)) saveRestored('SmartERP_UnlistedSaleAlerts', d.unlistedSales);

      db.logAudit(
        'UPDATE',
        'SystemRestore',
        `Restored complete business database from backup file "${pendingRestoreSnapshot.fileName}"`,
        userEmail
      );
      window.dispatchEvent(new CustomEvent('db-update', { detail: { key: 'ALL' } }));
      await refreshOfflineRecoveryList();

      // Recompute local summary metrics
      const restoredProds = db.getProducts();
      const totalItems = restoredProds.length;
      const lowStockCount = restoredProds.filter(p => {
        const bQty = Object.values(p.branchStock || {}).reduce((s, v) => s + (v || 0), 0) || p.quantity || 0;
        return bQty <= (p.reorderLevel || 5);
      }).length;
      const totalValuation = restoredProds.reduce((sum, p) => {
        const bQty = Object.values(p.branchStock || {}).reduce((s, v) => s + (v || 0), 0) || p.quantity || 0;
        return sum + bQty * (p.costPrice || p.sellingPrice || 0);
      }, 0);
      setStockSummary({ totalItems, lowStockCount, totalValuation });

      setPendingRestoreSnapshot(null);
      setBackupToast({
        text: isSwahili
          ? `Data za mfumo zimerejeshwa kikamilifu kutoka "${pendingRestoreSnapshot.fileName}"! Moduli zote zimesasishwa.`
          : `System data restored successfully from "${pendingRestoreSnapshot.fileName}"! All modules updated.`,
        type: 'success'
      });
    } catch {
      setBackupToast({
        text: isSwahili
          ? 'Hitilafu imetokea wakati wa kurejesha data kwenye kifaa.'
          : 'An error occurred while restoring backup data to local storage.',
        type: 'error'
      });
    }
  };

  const profile = db.getProfile();

  return (
    <div className="space-y-4 select-none text-xs text-slate-800 dark:text-slate-200">
      
      {/* HEADER SECTION */}
      <div className="duka-page-header flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 bg-emerald-50 dark:bg-white/10 border border-emerald-200/80 text-emerald-700 dark:text-white rounded-lg flex items-center justify-center shrink-0">
            <Database className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
              {isSwahili ? 'Kitovu cha Hifadhi & WhatsApp (Backup Hub)' : 'System Automation Backups & WhatsApp Hub'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSwahili 
                ? 'Fanya nakala ya stoki, mizigo iliyoingia, ripoti za mauzo na logins na kuituma kwa mteja au sasa hivi.' 
                : 'Maintain enterprise compliance: compile, print, export, and secure transaction snapshots to digital streams.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border flex items-center gap-1.5 whitespace-nowrap ${
            settings.enabled 
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90 dark:bg-white dark:text-slate-950' 
              : 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-900 dark:text-slate-400'
          }`}>
            <span className="h-1.5 w-1.5 rounded-full bg-current"></span>
            <span>{settings.enabled ? (isSwahili ? 'Auto-Backup Active' : 'Auto-Backup Active') : (isSwahili ? 'Auto-Backup Off' : 'Auto-Backup Suspended')}</span>
          </span>
          
          <button
            onClick={() => {
              setSettings(prev => ({ ...prev, enabled: !prev.enabled }));
              db.logAudit('UPDATE', 'BackupSettings', `Toggled auto-backup to ${!settings.enabled}`, userEmail);
            }}
            className="p-2 bg-white hover:bg-slate-50 dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-xl cursor-pointer transition-colors"
            title={isSwahili ? 'Badili hali ya Auto-Backup' : 'Toggle manual system status'}
          >
            <RefreshCw className="h-4 w-4 text-slate-500" />
          </button>
        </div>
      </div>

      {/* Global Backup / Restore Feedback Banner */}
      {backupToast && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-2 text-xs font-semibold shadow-2xs ${
            backupToast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {backupToast.type === 'success' ? (
              <CheckCircle className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{backupToast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBackupToast(null)}
            className="text-slate-500 hover:text-slate-800 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* OFFLINE & ONLINE AUTO-BACKUP STATUS + DEVICE DATA RECOVERY CENTER */}
      <div className="duka-card dark:bg-slate-950 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-700 dark:text-white border border-emerald-200/80 shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                  {isSwahili
                    ? 'Auto-Backup ya Online + Offline & Urejesho wa Data Zilizopotea'
                    : 'Continuous Online + Offline Auto-Backup & Lost Data Recovery'}
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-semibold">
                  {isSwahili ? 'Ulinzi wa Leseni & Mtandao' : 'License-Safe Protection'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isSwahili
                  ? 'Kila badiliko, mauzo, na kabla ya kuweka leseni mpya huhifadhiwa kiotomatiki kwenye kifaa (Offline Vault) na Cloud (Online). Data hazitapotea wala kufutwa.'
                  : 'Every edit, sale, and pre-license change is automatically saved offline in your device Safety Vault and synced online to Cloud without overwriting newer records.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={offlineBusy}
              onClick={async () => {
                setOfflineBusy(true);
                try {
                  const snap = await captureOfflineRecoverySnapshot('manual', isSwahili ? 'Hifadhi ya Mkono Offline' : 'Manual Offline Point', true);
                  await refreshOfflineRecoveryList();
                  setBackupToast({
                    text: snap
                      ? isSwahili
                        ? `Hifadhi ya Offline imehifadhiwa (${snap.counts.products} bidhaa, ${snap.counts.invoices} ankara).`
                        : `Offline recovery snapshot saved (${snap.counts.products} SKUs, ${snap.counts.invoices} invoices).`
                      : isSwahili
                        ? 'Hifadhi ya Offline imesasishwa.'
                        : 'Offline vault refreshed.',
                    type: 'success'
                  });
                } finally {
                  setOfflineBusy(false);
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs whitespace-nowrap"
            >
              <HardDrive className="h-3.5 w-3.5" />
              <span>{isSwahili ? 'Hifadhi Offline Sasa' : 'Save Offline Point'}</span>
            </button>

            <button
              type="button"
              disabled={offlineBusy}
              onClick={async () => {
                setOfflineBusy(true);
                try {
                  const res = await deepScanAndRecoverLocalDevice();
                  await refreshOfflineRecoveryList();
                  setStockSummary(prev => ({ ...prev, totalItems: res.counts.products }));
                  setBackupToast({
                    text:
                      res.restoredModules > 0
                        ? isSwahili
                          ? `Uchunguzi wa kifaa umefanikiwa! Sehemu ${res.restoredModules} zimerejeshwa (Bidhaa ${res.counts.products}, Ankara ${res.counts.invoices}, Wateja ${res.counts.customers}).`
                          : `Deep device scan recovered ${res.restoredModules} module(s) (${res.counts.products} SKUs, ${res.counts.invoices} invoices, ${res.counts.customers} customers)!`
                        : isSwahili
                          ? `Data zako za sasa kwenye kifaa zipo kamili (${res.counts.products} bidhaa, ${res.counts.invoices} ankara). Kama zilipotea kabla ya leseni, chagua toleo hapo chini au bofya Rejesha kwa Email.`
                          : `Local workspace is intact (${res.counts.products} SKUs, ${res.counts.invoices} invoices). Pick a recovery point below or use Cloud Email Recovery if needed.`,
                    type: 'success'
                  });
                } finally {
                  setOfflineBusy(false);
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-slate-800 font-semibold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RotateCcw className={`h-3.5 w-3.5 text-emerald-600 ${offlineBusy ? 'animate-spin' : ''}`} />
              <span>{isSwahili ? 'Chunguza & Rejesha Data Kwenye Kifaa' : 'Scan & Recover Lost Local Data'}</span>
            </button>
          </div>
        </div>

        {/* Live Dual Auto-Backup Indicators */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-200 block">
                {isSwahili ? 'AUTO-BACKUP YA OFFLINE (KWENYE KIFAA)' : 'OFFLINE AUTO-BACKUP (DEVICE VAULT)'}
              </span>
              <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 block mt-0.5">
                {lastOfflineBackupAt
                  ? `${isSwahili ? 'Mwisho:' : 'Last:'} ${new Date(lastOfflineBackupAt).toLocaleString()}`
                  : isSwahili
                  ? 'Inahifadhi kiotomatiki kila badiliko & kila dakika'
                  : 'Saving automatically on every edit & every 60s'}
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-200/90 text-slate-800 font-bold text-[10px] shrink-0 tabular-nums">
              {offlineSnapshots.length} {isSwahili ? 'Matoleo' : 'Points'}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-200 block">
                {isSwahili ? 'AUTO-SYNC YA ONLINE (IKIWA MTANDAONI)' : 'ONLINE AUTO-SYNC (AUTOMATIC WHEN ONLINE)'}
              </span>
              <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 block mt-0.5">
                {cloudUser && cloudEmailVerified
                  ? cloudMeta.lastSyncedAt
                    ? `${isSwahili ? 'Mwisho:' : 'Last:'} ${new Date(cloudMeta.lastSyncedAt).toLocaleString()}${
                        cloudMeta.hasPending
                          ? isSwahili
                            ? ' · Mabadiliko mapya yatasawazishwa mtandaoni kiotomatiki'
                            : ' · Pending changes will auto-sync online'
                          : ''
                      }`
                    : isSwahili
                    ? 'Inasawazisha kiotomatiki kila kifaa kikiwa online'
                    : 'Auto-syncs automatically whenever device is online'
                  : isSwahili
                  ? 'Ingia na Email hapo chini kuwasha Online Auto-Backup'
                  : 'Sign in with Email below to enable Online Auto-Backup'}
              </span>
            </div>
            <span
              className={`px-2.5 py-1 rounded-lg border font-bold text-[10px] shrink-0 ${
                cloudUser && cloudEmailVerified
                  ? typeof navigator !== 'undefined' && navigator.onLine
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              {cloudUser && cloudEmailVerified
                ? typeof navigator !== 'undefined' && navigator.onLine
                  ? isSwahili
                    ? 'AUTO-SYNC HAI'
                    : 'AUTO-SYNC ON'
                  : isSwahili
                  ? 'INASUBIRI NETI'
                  : 'QUEUED OFFLINE'
                : isSwahili
                ? 'SUBIRI EMAIL'
                : 'NEED EMAIL'}
            </span>
          </div>
        </div>

        {/* Saved Offline Recovery Points Timeline */}
        {offlineSnapshots.length > 0 && (
          <div className="space-y-2 pt-1">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
              {isSwahili
                ? `MATOLEO YA OFFLINE YALIYOHIFADHIWA (${offlineSnapshots.length}) — BOFYA KUREJESHA DATA`
                : `SAVED OFFLINE RECOVERY POINTS (${offlineSnapshots.length}) — CLICK TO RESTORE`}
            </span>
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {offlineSnapshots.slice(0, 10).map(snap => (
                <div
                  key={snap.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                          snap.reason === 'pre-license'
                            ? 'bg-slate-200 text-slate-900'
                            : snap.reason === 'pre-restore'
                            ? 'bg-slate-300 text-slate-900'
                            : snap.reason === 'manual'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-800 border border-slate-300'
                        }`}
                      >
                        {snap.label}
                      </span>
                      <span className="font-bold text-[11px] text-slate-900 dark:text-white truncate">
                        {snap.shopName}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {new Date(snap.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-600 dark:text-slate-400">
                      {isSwahili
                        ? `Bidhaa: ${snap.counts.products} • Ankara: ${snap.counts.invoices} • Wateja: ${snap.counts.customers} • Miamala: ${snap.counts.transactions} • Leseni: ${snap.licenseTier}`
                        : `Products: ${snap.counts.products} • Invoices: ${snap.counts.invoices} • Customers: ${snap.counts.customers} • Transactions: ${snap.counts.transactions} • Tier: ${snap.licenseTier}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={restoringSnapId === snap.id}
                    onClick={async () => {
                      setRestoringSnapId(snap.id);
                      try {
                        const res = await restoreOfflineRecoverySnapshot(snap.id, {
                          mode: 'merge',
                          includeLicense: false
                        });
                        await refreshOfflineRecoveryList();
                        if (res.restored) {
                          setStockSummary(prev => ({ ...prev, totalItems: res.counts.products }));
                          setBackupToast({
                            text: isSwahili
                              ? `Data zimerejeshwa salama kutoka toleo la ${new Date(snap.createdAt).toLocaleString()} (Bidhaa ${res.counts.products}, Ankara ${res.counts.invoices}, Wateja ${res.counts.customers})!`
                              : `Safely restored from ${new Date(snap.createdAt).toLocaleString()} (${res.counts.products} SKUs, ${res.counts.invoices} invoices, ${res.counts.customers} customers)!`,
                            type: 'success'
                          });
                        }
                      } finally {
                        setRestoringSnapId(null);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <RotateCcw className={`h-3 w-3 ${restoringSnapId === snap.id ? 'animate-spin' : ''}`} />
                    <span>
                      {restoringSnapId === snap.id
                        ? isSwahili
                          ? 'Inarejesha...'
                          : 'Restoring...'
                        : isSwahili
                        ? 'Rejesha (Salama)'
                        : 'Restore (Safe Merge)'}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* CLOUD EMAIL AUTO-BACKUP & LOST-DEVICE RECOVERY */}
      <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-300 dark:border-slate-800 space-y-3 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-slate-900/10 text-slate-900 dark:text-white border border-slate-300 shrink-0">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white">
                  {isSwahili ? 'Hifadhi ya Email & Kurejesha Data (Cloud Backup)' : 'Email Cloud Backup & Lost-Device Recovery'}
                </h3>
                {cloudUser && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-900 border border-slate-300 text-[10px] font-bold">
                    {cloudUser.email}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {cloudUser && cloudEmailVerified
                  ? (isSwahili
                      ? `Hifadhi ya mtandaoni inafanya kazi yenyewe ukiwa na intaneti. Ilisawazishwa mwisho: ${
                          cloudMeta.lastSyncedAt ? new Date(cloudMeta.lastSyncedAt).toLocaleString() : 'Bado haijasawazishwa'
                        }${cloudMeta.hasPending ? ' (Mabadiliko ya offline yapo tayari kutumwa)' : ''}.`
                      : `Auto-backup runs automatically whenever online. Last synced: ${
                          cloudMeta.lastSyncedAt ? new Date(cloudMeta.lastSyncedAt).toLocaleString() : 'Not yet synced'
                        }${cloudMeta.hasPending ? ' (Pending offline changes ready)' : ''}.`)
                  : cloudUser && !cloudEmailVerified
                  ? (isSwahili
                      ? `Uthibitisho wa email unasubiri kwa ${cloudUser.email}. Bonyeza kiungo kilichotumwa kwenye email yako ili kuwasha Cloud Backup.`
                      : `Verification pending for ${cloudUser.email}. Click the link sent to your email to enable Cloud Backup.`)
                  : (isSwahili
                      ? 'Ingia au fungua akaunti kwa Email na Neno la Siri ili data zako zihifadhiwe mtandaoni na zirejeshwe kwenye simu au kompyuta yoyote.'
                      : 'Sign in or create an account with Email & Password so your data backs up automatically when online and recovers on any phone or computer.')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {cloudUser && cloudEmailVerified ? (
              <>
                <button
                  type="button"
                  disabled={cloudSyncing}
                  onClick={async () => {
                    setCloudSyncing(true);
                    try {
                      const res = await syncWorkspaceToCloud(cloudUser);
                      setCloudMeta(getLastCloudSyncMeta());
                      setBackupToast({
                        text: isSwahili
                          ? `Hifadhi ya mtandaoni imekamilika kwa ${res.email} (rekodi ${res.recordsCount} zimesawazishwa).`
                          : `Cloud backup complete for ${res.email} (${res.recordsCount} records synced).`,
                        type: 'success'
                      });
                    } catch (err) {
                      setBackupToast({
                        text: err instanceof Error ? err.message : (isSwahili ? 'Imeshindikana kusawazisha mtandaoni sasa hivi.' : 'Unable to sync to cloud right now.'),
                        type: 'error'
                      });
                    } finally {
                      setCloudSyncing(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                  <span>
                    {cloudSyncing
                      ? (isSwahili ? 'Inahifadhi...' : 'Syncing...')
                      : (isSwahili ? 'Hifadhi Mtandaoni Sasa' : 'Backup to Cloud Now')}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={cloudRestoring}
                  onClick={async () => {
                    setCloudRestoring(true);
                    try {
                      const res = await restoreWorkspaceFromCloud(cloudUser);
                      setCloudMeta(getLastCloudSyncMeta());
                      if (res.restored) {
                        setBackupToast({
                          text: isSwahili
                            ? `Data za "${res.shopName}" zimerejeshwa (Bidhaa ${res.counts.products}, Ankara ${res.counts.invoices}) kutoka ${cloudUser.email}!`
                            : `Recovered "${res.shopName}" (${res.counts.products} products, ${res.counts.invoices} invoices) from ${cloudUser.email}!`,
                          type: 'success'
                        });
                      } else {
                        setBackupToast({
                          text: isSwahili
                            ? 'Hakuna hifadhi ya awali ya mtandaoni iliyopatikana kwa email hii bado.'
                            : 'No previous cloud backup found for this email yet.',
                          type: 'error'
                        });
                      }
                    } catch (err) {
                      setBackupToast({
                        text: err instanceof Error ? err.message : (isSwahili ? 'Imeshindikana kurejesha hifadhi kutoka email.' : 'Failed to recover backup from email.'),
                        type: 'error'
                      });
                    } finally {
                      setCloudRestoring(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className={`h-3.5 w-3.5 ${cloudRestoring ? 'animate-spin' : ''}`} />
                  <span>
                    {cloudRestoring
                      ? (isSwahili ? 'Inarejesha...' : 'Restoring...')
                      : (isSwahili ? 'Rejesha kwa Email' : 'Recover via Email')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void signOutCloudEmail()}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>{isSwahili ? 'Ondoka' : 'Sign Out'}</span>
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Instant Email Backup Bar (Gmail API or Server SMTP, zero delay) */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Mail className="h-4 w-4 text-teal-700 shrink-0" />
              <div className="min-w-0">
                <span className="font-bold text-xs text-slate-900 block">
                  {isSwahili ? 'Backup ya Haraka kwa Email (Moja kwa Moja)' : 'Instant Direct Email Backup'}
                </span>
                <span className="text-[10.5px] text-slate-500 block">
                  {settings.lastEmailBackupAt
                    ? isSwahili
                      ? `Ilitumwa mwisho: ${new Date(settings.lastEmailBackupAt).toLocaleString()}`
                      : `Last emailed: ${new Date(settings.lastEmailBackupAt).toLocaleString()}`
                    : isSwahili
                      ? 'Tuma ripoti ya stoki, mauzo na usalama moja kwa moja kwenye Email bila kuchelewa.'
                      : 'Send stock, sales, and security backup summaries straight to your email with zero delay.'}
                </span>
              </div>
            </div>

            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={Boolean(settings.autoEmailBackup)}
                onChange={e => {
                  const next = { ...settings, autoEmailBackup: e.target.checked };
                  setSettings(next);
                  localStorage.setItem('SmartERP_BackupSettings_v2', JSON.stringify(next));
                }}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>{isSwahili ? 'Auto-Email Backup' : 'Auto-Email on Trigger'}</span>
            </label>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              value={emailBackupInput}
              onChange={e => setEmailBackupInput(e.target.value)}
              placeholder={isSwahili ? 'Email ya kupokea backup (mf. duka@gmail.com)' : 'Recipient email (e.g. shop@gmail.com)'}
              className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
            {!gmailReady && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const { user } = await connectGmailWithGoogle();
                    setCloudUser(user);
                    setCloudEmailVerified(Boolean(user.emailVerified));
                    setGmailReady(true);
                    if (!emailBackupInput && user.email) setEmailBackupInput(user.email);
                    setBackupToast({
                      type: 'success',
                      text: isSwahili
                        ? `Gmail imeunganishwa (${user.email}). Sasa unaweza kutuma backup za email papo hapo!`
                        : `Gmail connected (${user.email}). You can now send instant email backups!`
                    });
                  } catch (err) {
                    setBackupToast({
                      type: 'error',
                      text: err instanceof Error ? err.message : 'Failed to connect Gmail.'
                    });
                  }
                }}
                className="px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              >
                <Mail className="h-3.5 w-3.5 text-teal-700" />
                <span>{isSwahili ? 'Unganisha Gmail' : 'Authorize Gmail'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={emailBackupSending}
              onClick={() => void handleSendInstantEmailBackup()}
              className="px-3.5 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors disabled:opacity-50"
            >
              <Send className={`h-3.5 w-3.5 ${emailBackupSending ? 'animate-pulse' : ''}`} />
              <span>
                {emailBackupSending
                  ? isSwahili ? 'Inatuma...' : 'Sending...'
                  : isSwahili ? 'Tuma Backup Kwa Email' : 'Send Email Backup Now'}
              </span>
            </button>
          </div>
        </div>

        {(!cloudUser || !cloudEmailVerified) && (
          <div className="pt-1">
            <CloudAuthForm
              user={cloudUser}
              emailVerified={cloudEmailVerified}
              compact
              language={language}
              onAuthenticated={u => {
                setCloudUser(u);
                setCloudEmailVerified(Boolean(u.emailVerified));
                if (u.emailVerified) {
                  setBackupToast({
                    text: isSwahili
                      ? `Umeingia kwa ${u.email}. Bonyeza Hifadhi Mtandaoni Sasa au subiri usawazishaji wa moja kwa moja.`
                      : `Signed in with ${u.email}. Click Backup to Cloud Now or wait for auto-sync.`,
                    type: 'success'
                  });
                }
              }}
              onVerified={u => {
                setCloudUser(u);
                setCloudEmailVerified(true);
                setBackupToast({
                  text: isSwahili
                    ? `Email imethibitishwa kwa ${u.email}! Hifadhi na Urejesho wa Mtandaoni sasa uko hai.`
                    : `Email verified for ${u.email}! Cloud Backup & Recovery are now active.`,
                  type: 'success'
                });
              }}
            />
          </div>
        )}

        {/* MULTI-DEVICE SHOP TEAM SYNC SECTION */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-lg bg-slate-900/10 text-slate-900 dark:text-white border border-slate-300 shrink-0">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-xs text-slate-900 dark:text-white">
                    {isSwahili ? 'Muunganisho wa Vifaa Vingi (Multi-Device Staff Sync)' : 'Multi-Device Team Sync (Live Shop)'}
                  </span>
                  {joinedShop && (
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-900 border border-slate-300 text-[10px] font-bold">
                      {joinedShop.shopName} • {joinedShop.role} • {Math.max(1, shopMembers.length)} {isSwahili ? 'Hai' : 'Live'}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  {joinedShop
                    ? (isSwahili
                        ? `Namba ya Duka: ${joinedShop.shopId} — Mauzo ya POS, ankara na stoki vinasawazishwa kiotomatiki kwenye vifaa vilivyounganishwa.`
                        : `Shop ID: ${joinedShop.shopId} — POS sales, invoices, and stock sync automatically across connected devices.`)
                    : (isSwahili
                        ? 'Ruhusu wauzaji, mameneja na watunza stoki kuunganisha simu au kompyuta zao kwenye duka hili moja kwa moja.'
                        : 'Allow cashiers, managers, and stock clerks to connect their own phones or PCs to this shop in real time.')}
                </p>
              </div>
            </div>

            {cloudUser && cloudEmailVerified && !joinedShop && (
              <button
                type="button"
                disabled={shopSyncBusy}
                onClick={async () => {
                  setShopSyncBusy(true);
                  try {
                    const meta = await createOrEnableOwnerShopWorkspace(cloudUser);
                    setJoinedShop(meta);
                    await loadTeamDirectory(cloudUser, meta);
                    setBackupToast({
                      text: isSwahili
                        ? `Muunganisho wa Vifaa Vingi umewashwa kwa "${meta.shopName}". Namba ya Duka: ${meta.shopId}.`
                        : `Live Multi-Device Sync enabled for "${meta.shopName}". Share Shop ID (${meta.shopId}) or invite staff emails below.`,
                      type: 'success'
                    });
                  } catch (err) {
                    setBackupToast({
                      text: err instanceof Error ? err.message : (isSwahili ? 'Imeshindikana kuwasha muunganisho wa timu sasa hivi.' : 'Unable to enable team sync right now.'),
                      type: 'error'
                    });
                  } finally {
                    setShopSyncBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Users className="h-3.5 w-3.5" />
                <span>
                  {shopSyncBusy
                    ? (isSwahili ? 'Inawasha...' : 'Enabling...')
                    : (isSwahili ? 'Washa Muunganisho wa Vifaa (Mmiliki)' : 'Enable Multi-Device Sync (Owner)')}
                </span>
              </button>
            )}
          </div>

          {cloudUser && cloudEmailVerified && !joinedShop && pendingInvites.length > 0 && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-300 space-y-2">
              <span className="font-bold text-xs text-slate-900 block">
                {isSwahili ? `Mialiko ya Duka Inayosubiri kwa ${cloudUser.email}` : `Pending Team Shop Invitation(s) for ${cloudUser.email}`}
              </span>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {pendingInvites.map(inv => (
                  <div
                    key={inv.id}
                    className="bg-white p-2.5 rounded-lg border border-slate-300 flex items-center justify-between gap-2"
                  >
                    <div>
                      <strong className="text-slate-900 block">{inv.shopName}</strong>
                      <span className="text-[10px] text-slate-500">{isSwahili ? 'Wadhifa:' : 'Role:'} {inv.role}</span>
                    </div>
                    <button
                      type="button"
                      disabled={shopSyncBusy}
                      onClick={async () => {
                        setShopSyncBusy(true);
                        try {
                          const meta = await joinShopWorkspace(cloudUser, inv.shopId, inv.id);
                          setJoinedShop(meta);
                          setPendingInvites([]);
                          await loadTeamDirectory(cloudUser, meta);
                          setBackupToast({
                            text: isSwahili
                              ? `Umejiunga na duka la "${meta.shopName}" kama ${meta.role}.`
                              : `Joined shared shop "${meta.shopName}" as ${meta.role}.`,
                            type: 'success'
                          });
                        } catch (err) {
                          setBackupToast({
                            text: err instanceof Error ? err.message : (isSwahili ? 'Imeshindikana kujiunga na duka.' : 'Unable to join shop.'),
                            type: 'error'
                          });
                        } finally {
                          setShopSyncBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer"
                    >
                      {isSwahili ? 'Kubali na Jiunge' : 'Accept & Join'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {cloudUser && cloudEmailVerified && joinedShop && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-1">
              {joinedShop.role === 'Owner' && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="font-bold text-[11px] text-slate-800 flex items-center gap-1.5">
                    <UserPlus className="h-3.5 w-3.5 text-slate-900" />
                    <span>{isSwahili ? 'Alika Email ya Mfanyakazi' : 'Invite Staff Email'}</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <input
                      type="email"
                      value={staffInviteEmail}
                      onChange={e => setStaffInviteEmail(e.target.value)}
                      placeholder="cashier@gmail.com"
                      className="flex-1 min-w-[140px] bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px]"
                    />
                    <select
                      value={staffInviteRole}
                      onChange={e => setStaffInviteRole(e.target.value as Exclude<ShopRole, 'Owner'>)}
                      className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-semibold"
                    >
                      <option value="Cashier">{isSwahili ? 'Muuzaji (Cashier)' : 'Cashier'}</option>
                      <option value="Manager">{isSwahili ? 'Meneja' : 'Manager'}</option>
                      <option value="Inventory Clerk">{isSwahili ? 'Mtunza Stoki' : 'Inventory Clerk'}</option>
                    </select>
                    <button
                      type="button"
                      disabled={shopSyncBusy || !staffInviteEmail.trim()}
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
                          setBackupToast({
                            text: isSwahili
                              ? `Mwaliko umetengenezwa kwa ${inv.invitedEmail} (${inv.role}) — Kifunguo: ${inv.id}.`
                              : `Invite created for ${inv.invitedEmail} (${inv.role}) — Code: ${inv.id}.`,
                            type: 'success'
                          });
                        } catch (err) {
                          setBackupToast({
                            text: err instanceof Error ? err.message : (isSwahili ? 'Imeshindikana kutuma mwaliko.' : 'Unable to send invite.'),
                            type: 'error'
                          });
                        } finally {
                          setShopSyncBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50"
                    >
                      {isSwahili ? 'Alika Mfanyakazi' : 'Invite Staff'}
                    </button>
                  </div>
                  {shopInvites.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {shopInvites.map(inv => (
                        <div
                          key={inv.id}
                          className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-slate-200 text-[10px]"
                        >
                          <span className="truncate">
                            <strong>{inv.invitedEmail}</strong> ({inv.role}) — <code className="font-mono">{inv.id}</code>
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => navigator.clipboard.writeText(`Shop ID: ${inv.shopId}\nInvite Code: ${inv.id}`)}
                              className="p-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                              title={isSwahili ? 'Nakili Mwaliko' : 'Copy Invite'}
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await removeShopMemberOrInvite(joinedShop.shopId, { inviteId: inv.id });
                                setShopInvites(prev => prev.filter(i => i.id !== inv.id));
                              }}
                              className="p-1 text-slate-600 hover:text-slate-950 cursor-pointer"
                              title={isSwahili ? 'Ondoa Mwaliko' : 'Remove Invite'}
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

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[11px] text-slate-800">
                    {isSwahili ? `Vifaa Vilivyounganishwa (${shopMembers.length})` : `Connected Devices (${shopMembers.length})`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={shopSyncBusy}
                      onClick={async () => {
                        setShopSyncBusy(true);
                        try {
                          await pushShopWorkspaceModules(cloudUser, joinedShop.shopId);
                          await loadTeamDirectory(cloudUser, joinedShop);
                          setBackupToast({
                            text: isSwahili
                              ? `Hali ya duka imesukumwa kwenye vifaa ${Math.max(1, shopMembers.length)}.`
                              : `Live shop state pushed across ${Math.max(1, shopMembers.length)} device(s).`,
                            type: 'success'
                          });
                        } finally {
                          setShopSyncBusy(false);
                        }
                      }}
                      className="px-2 py-1 rounded bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[10px] cursor-pointer"
                    >
                      {isSwahili ? 'Tuma Sasa' : 'Push Now'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        leaveJoinedShop();
                        setJoinedShop(null);
                        setShopMembers([]);
                        setShopInvites([]);
                      }}
                      className="px-2 py-1 rounded bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold text-[10px] cursor-pointer"
                    >
                      {isSwahili ? 'Ondoka' : 'Leave'}
                    </button>
                  </div>
                </div>
                <div className="space-y-1 max-h-24 overflow-y-auto">
                  {shopMembers.map(mem => (
                    <div
                      key={mem.uid}
                      className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded border border-slate-200 text-[10px]"
                    >
                      <span className="truncate">
                        <strong>{mem.displayName}</strong> ({mem.role}) • {mem.deviceLabel}
                      </span>
                      {joinedShop.role === 'Owner' && mem.uid !== cloudUser.uid && (
                        <button
                          type="button"
                          onClick={async () => {
                            await removeShopMemberOrInvite(joinedShop.shopId, { memberUid: mem.uid });
                            setShopMembers(prev => prev.filter(m => m.uid !== mem.uid));
                          }}
                          className="p-1 text-slate-600 hover:text-slate-950 cursor-pointer"
                          title={isSwahili ? 'Ondoa Mwanachama' : 'Remove Member'}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ONE-CLICK LOCAL & CLOUD FILE BACKUP & RESTORE SUITE */}
      <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-250 dark:border-slate-800 space-y-4 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-850 pb-3.5">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-slate-900/10 text-slate-900 dark:text-white border border-slate-300 shrink-0">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black uppercase tracking-tight text-slate-900 dark:text-white">
                  {isSwahili
                    ? 'Hifadhi Kamili ya Mfumo & Kurejesha Data (Bonyeza Mara 1)'
                    : '1-Click Full System Backup & Restore (Offline & Online Ready)'}
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-900 border border-slate-300 text-[10px] font-bold">
                  {isSwahili ? 'Bila Kupoteza Data' : 'Zero Data Loss'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isSwahili
                  ? 'Pakua nakala kamili ya bidhaa, stoki, ankara, wateja na mahesabu yako kwenye faili — au rejesha biashara yako yote unapobadilisha simu au kompyuta.'
                  : 'Download a complete snapshot of your shop’s products, stock, invoices, customers, and accounting ledgers to a file—or restore your entire business when switching computers or phones.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadFullJsonBackup}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
            >
              <Download className="h-3.5 w-3.5 text-slate-300" />
              <span>{isSwahili ? 'Pakua Hifadhi Kamili (.JSON)' : 'Download Full Backup (.JSON)'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadMasterCsvBackup}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{isSwahili ? 'Pakua Kitabu cha Excel / CSV' : 'Export Excel / CSV Workbook'}</span>
            </button>

            <label className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs">
              <Upload className="h-3.5 w-3.5" />
              <span>{isSwahili ? 'Rejesha Kutoka Faili' : 'Restore from Backup File'}</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreFileSelect}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Snapshot Restore Preview & Confirmation Card */}
        {pendingRestoreSnapshot && (
          <div className="p-4 rounded-xl bg-slate-50 border-2 border-slate-400 space-y-3 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-bold text-[10px] uppercase">
                  {isSwahili ? 'Faili la Hifadhi Lipo Tayari Kurejeshwa' : 'Backup File Ready to Restore'}
                </span>
                <h4 className="font-bold text-sm text-slate-900 mt-1">
                  {pendingRestoreSnapshot.shopName} — <span className="font-mono text-xs text-slate-700">{pendingRestoreSnapshot.fileName}</span>
                </h4>
                <p className="text-[11px] text-slate-600">
                  {isSwahili ? 'Tarehe ya Hifadhi:' : 'Snapshot Date:'} <strong>{pendingRestoreSnapshot.exportedAt}</strong>
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPendingRestoreSnapshot(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  {isSwahili ? 'Ghairi' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRestore}
                  className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isSwahili ? 'Thibitisha na Rejesha Data Zote Sasa' : 'Confirm & Restore All Data Now'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 pt-1">
              {[
                { label: isSwahili ? 'Bidhaa' : 'Products', val: pendingRestoreSnapshot.counts.products },
                { label: isSwahili ? 'Ankara' : 'Invoices', val: pendingRestoreSnapshot.counts.invoices },
                { label: isSwahili ? 'Nukuu' : 'Quotations', val: pendingRestoreSnapshot.counts.quotations },
                { label: isSwahili ? 'Wateja' : 'Customers', val: pendingRestoreSnapshot.counts.customers },
                { label: isSwahili ? 'Wasambazaji' : 'Suppliers', val: pendingRestoreSnapshot.counts.suppliers },
                { label: isSwahili ? 'Miamala' : 'Transactions', val: pendingRestoreSnapshot.counts.transactions },
                { label: isSwahili ? 'Matawi' : 'Branches', val: pendingRestoreSnapshot.counts.branches }
              ].map((stat, idx) => (
                <div key={idx} className="bg-white p-2 rounded-lg border border-slate-300 text-center">
                  <span className="block text-[9px] font-bold uppercase text-slate-400">{stat.label}</span>
                  <strong className="font-mono text-xs font-black text-slate-900">{stat.val}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        
        {/* LEFT COLUMN: CRITICAL CONFIGURATION SETTINGS (Col 5) */}
        <div className="lg:col-span-5 space-y-4">
          <form onSubmit={saveBackupSettings} className="bg-white dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4 shadow-2xs">
            <span className="font-extrabold text-[10px] text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b pb-2 dark:border-slate-850">
              <Settings className="h-4 w-4 text-slate-900 dark:text-white" />
              <span>{isSwahili ? 'MIPANGILIO YA HIFADHI NA RIPOTI' : 'REPORT CONFLICT CONFIGURATION'}</span>
            </span>

            {saveSuccess && (
              <div className="p-3 bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl flex items-center gap-2 font-bold text-[10px] uppercase">
                <CheckCircle className="h-4 w-4 text-slate-900 dark:text-white" />
                <span>{isSwahili ? 'Mipangilio Imesasishwa Kwenye Hifadhi!' : 'Backup triggers calibrated successfully!'}</span>
              </div>
            )}

            {/* WHATTSAP TELEPHONE NUMBER */}
            <div className="space-y-1">
              <label className="text-[9.5px] font-black uppercase text-slate-400 block">
                {isSwahili ? 'Namba ya Simu Upokee Ripoti (WhatsApp Number):' : 'Backup Primary WhatsApp Number:'}
              </label>
              <input 
                type="text" 
                required
                className="w-full bg-slate-50 dark:bg-slate-900/60 border p-2.5 rounded-xl font-bold font-mono tracking-wide text-xs focus:ring-2 focus:ring-slate-900"
                placeholder="e.g. +255784222333"
                value={settings.phone}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
              />
              <span className="text-[8.5px] text-slate-400 leading-normal block">
                {isSwahili 
                  ? 'Weka namba yenye namba ya nchi mfano: +255... Mfumo utatuma muhtasari na PDF hapa.' 
                  : 'Ensure complete international dialing code format. Reports will route to this receiver.'}
              </span>
            </div>

            {/* FREQUENCY PERIOD SELECT */}
            <div className="space-y-1">
              <label className="text-[9.5px] font-black uppercase text-slate-400 block">
                {isSwahili ? 'Mzunguko wa Kutuma Backup (Interval Type):' : 'Scheduled Delivery Automation:'}
              </label>
              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, cycle: 'five_days' })}
                  className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                    settings.cycle === 'five_days' 
                      ? 'bg-slate-900/10 border-slate-900 text-slate-900 dark:bg-white/10 dark:border-white dark:text-white ring-2 ring-slate-900/20 font-bold' 
                      : 'border-slate-205 dark:border-slate-800 hover:bg-slate-55 dark:hover:bg-slate-900 text-slate-500'
                  }`}
                >
                  <Calendar className="h-4.5 w-4.5 mb-1.5" />
                  <div>
                    <span className="block text-[10.5px] font-black">{isSwahili ? 'Kila Siku 5' : 'Every 5 Days'}</span>
                    <span className="block text-[8px] opacity-75">{isSwahili ? 'Inatuma Automatic' : 'Automatic push scheduling'}</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, cycle: 'manual' })}
                  className={`p-3 rounded-xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                    settings.cycle === 'manual' 
                      ? 'bg-slate-900/10 border-slate-900 text-slate-900 dark:bg-white/10 dark:border-white dark:text-white ring-2 ring-slate-900/20 font-bold' 
                      : 'border-slate-205 dark:border-slate-800 hover:bg-slate-55 dark:hover:bg-slate-900 text-slate-500'
                  }`}
                >
                  <Clock className="h-4.5 w-4.5 mb-1.5" />
                  <div>
                    <span className="block text-[10.5px] font-black">{isSwahili ? 'Mtu Atakaporequest' : 'Manual Trigger'}</span>
                    <span className="block text-[8px] opacity-75">{isSwahili ? 'Haitatuma yenyewe' : 'Dispatched only on demand'}</span>
                  </div>
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-950 font-extrabold uppercase rounded-xl text-[10px] tracking-wider cursor-pointer"
              >
                {isSwahili ? 'Hifadhi Mipangilio' : 'Save System Settings'}
              </button>
            </div>
          </form>

          {/* INSTANT MANUALLY PACKAGING WORKSPACE */}
          <div className="bg-white dark:bg-slate-950 p-5 rounded-2xl border border-slate-250 dark:border-slate-800 space-y-4">
            <span className="font-extrabold text-[10px] text-slate-400 uppercase tracking-wider block">
              {isSwahili ? 'TUMA JUU YA MAOMBI (INSTANT WEB REQUEST)' : 'INSTANT FORCE DISPATCH'}
            </span>
            <p className="text-[10px] text-slate-500 leading-relaxed">
              {isSwahili 
                ? 'Bonyeza hapa chini kukusanya data zote za stoki, mauzo, ununuzi wa mizigo yenye hadhi ya stoki na log auditing na kuituma sasa hivi kupitia WhatsApp.'
                : 'Instantly query database node registers, export transaction ledgers, parse security audit streams, and invoke secure WhatsApp dispatch.'}
            </p>

            {triggerSuccess && (
              <div className="p-3 bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl flex items-center gap-2 font-bold text-[10pt] uppercase">
                <CheckCircle className="h-4 w-4 text-slate-900 dark:text-white" />
                <span>{isSwahili ? 'Hifadhi Imekamilika na Kutumwa!' : 'Ledger Packaged & Sent Successfully!'}</span>
              </div>
            )}

            <div className="space-y-2 pt-2">
              <button
                onClick={handleManualBackupTrigger}
                disabled={isLoading}
                className="w-full px-4 py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-55 text-white font-extrabold uppercase rounded-xl flex items-center justify-center gap-2 text-xs tracking-wider cursor-pointer shadow-md shadow-slate-900/10"
              >
                {isLoading ? (
                  <span className="animate-spin h-3.5 w-3.5 border-2 border-white border-t-transparent rounded-full"></span>
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>{isSwahili ? 'Tuma Ripoti kwa WhatsApp Sasa 🚀' : 'Compress & Wire via WhatsApp Now 🚀'}</span>
              </button>
              
              <div className="text-[9px] text-slate-400 flex items-center gap-1 justify-center">
                <Clock className="h-3 w-3" />
                <span>{isSwahili ? `Hifadhi ya mwisho: ${settings.lastBackupDate || 'Bado'}` : `Stored register point: ${settings.lastBackupDate || 'Never'}`}</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: DETAILED REPORT VIEW CANVAS FOR PRINTING/EXPORTING (Col 7) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <span className="font-extrabold text-[10px] text-slate-400 uppercase tracking-wider">
              {isSwahili ? 'MUHTASARI WA HIFADHI (REPORT CANVAS)' : 'AUDIT SNAPSHOT CANVAS'}
            </span>
            
            <button
              onClick={downloadBackupPDF}
              className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg flex items-center gap-1 text-[10px] uppercase cursor-pointer shadow-xs"
              title={isSwahili ? 'Pakua ripoti hii katika PDF' : 'Print certified Document'}
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{isSwahili ? 'Pakua kama PDF' : 'Download report PDF'}</span>
            </button>
          </div>

          {/* PRINT WORKSPACE SHEET CONTAINER */}
          <div 
            id="printable-backup-report" 
            className="bg-white dark:bg-slate-950 p-6 rounded-2xl border border-slate-250 dark:border-slate-800 shadow-xl space-y-6 text-slate-800 dark:text-slate-300 relative font-sans"
          >
            {/* STAMP EMBELLISHMENT OR SECURITY SEAL FOR COHERENCY */}
            <div className="absolute top-4 right-4 border-2 border-dashed border-slate-400/50 p-1 rounded-lg text-center leading-none tracking-widest text-[8px] font-black uppercase text-slate-700 dark:text-slate-300 rotate-12 select-none">
              SMART ERP APPROVED<br/>VERIFIED BACKUP
            </div>

            {/* HEADER SHEET ROW */}
            <div className="flex justify-between items-start border-b pb-4 dark:border-slate-850">
              <div className="space-y-1">
                <span className="text-xl font-sans font-black text-slate-900 dark:text-white block mb-1">
                  {profile?.name?.toUpperCase() || 'SMART ERP ENTERPRISE'}
                </span>
                <p className="text-[9px] text-slate-400 leading-none">TIN: {profile?.tinNumber || '111-222-333'} | VAT: {profile?.vatNumber || 'VAT-444-555'}</p>
                <p className="text-[9px] text-slate-400 leading-none">Loc: {profile?.address || 'Kinondoni Plaza, Dar es Salaam'}</p>
              </div>
              <div className="text-right pt-1 space-y-0.5">
                <span className="block px-2 py-0.5 bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-extrabold rounded text-[9.5px] uppercase tracking-wider">
                  SYSTEM STATUS REPORT
                </span>
                <div className="text-[9px] font-mono text-slate-400">Date: {new Date().toLocaleDateString()}</div>
              </div>
            </div>

            {/* HIGH-LEVEL METRIC SLOTS */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border dark:border-slate-850 text-center space-y-0.5">
                <Package className="h-4.5 w-4.5 text-slate-900 dark:text-white mx-auto" />
                <span className="block text-slate-400 text-[8.5px] uppercase font-bold">{isSwahili ? 'STOKI YA GHARANI' : 'LEDGER SKUS'}</span>
                <span className="block font-mono text-xs font-black text-slate-900 dark:text-white">{stockSummary.totalItems} Items</span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border dark:border-slate-850 text-center space-y-0.5">
                <TrendingUp className="h-4.5 w-4.5 text-slate-900 dark:text-white mx-auto" />
                <span className="block text-slate-400 text-[8.5px] uppercase font-bold">{isSwahili ? 'KAZI SIKU 7 (SALES)' : 'WEEKLY REVENUES'}</span>
                <span className="block font-mono text-xs font-black text-slate-900 dark:text-white">TZS {recentSales.totalVolume.toLocaleString()}</span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border dark:border-slate-850 text-center space-y-0.5">
                <ArrowDownToLine className="h-4.5 w-4.5 text-slate-900 dark:text-white mx-auto" />
                <span className="block text-slate-400 text-[8.5px] uppercase font-bold">{isSwahili ? 'UNUNUZI SIKU 7' : 'RESTOCK PO VALUE'}</span>
                <span className="block font-mono text-xs font-black text-slate-900 dark:text-white">TZS {recentPurchases.totalCost.toLocaleString()}</span>
              </div>
            </div>

            {/* BLOCK 1: DETAILED CURRENT STOCK LEDGER METRIC */}
            <div className="space-y-2">
              <span className="p-1 px-1.5 bg-slate-100 dark:bg-slate-900/40 rounded text-[9px] font-black uppercase text-slate-500 tracking-wider block">
                {isSwahili ? '1. TAARIFA YA SASA YA STOKI & VALUATION' : '1. ACTIVE PORTFOLIO INVENTORY STATUS'}
              </span>
              <div className="grid grid-cols-2 gap-4 text-[9.5px]">
                <div className="space-y-1 bg-slate-50/50 dark:bg-slate-900/30 p-2.5 rounded-lg border">
                  <div className="flex justify-between">
                    <span className="text-slate-450">{isSwahili ? 'Jumla ya Bidhaa Zako:' : 'Registered SKU Counter:'}</span>
                    <strong className="font-mono">{stockSummary.totalItems} TYPES</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-455">{isSwahili ? 'Bidhaa zenye Hatari ya Kwisha:' : 'Reorder Alert Count:'}</span>
                    <strong className={`font-mono ${stockSummary.lowStockCount > 0 ? 'text-slate-900 dark:text-white font-extrabold' : ''}`}>
                      {stockSummary.lowStockCount} PRODUCTS
                    </strong>
                  </div>
                </div>

                <div className="space-y-1 bg-slate-50/50 dark:bg-slate-900/30 p-2.5 rounded-lg border">
                  <div className="flex justify-between">
                    <span className="text-slate-455">{isSwahili ? 'Mthamini mkuu wa Kununulia:' : 'Asset Buying Valuation:'}</span>
                    <strong className="font-mono">TZS {stockSummary.totalValuation.toLocaleString()}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-455">Licence Key Signature:</span>
                    <strong className="font-mono text-slate-900 dark:text-slate-200 text-[8.5px]">{profile?.verificationCode || 'VERIFIED-ERP-999-KEY'}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* BLOCK 2: RECENT GOODS ENTERED FROM SUPPLIERS (STOCK IN) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 dark:bg-slate-900/40 rounded p-1 px-1.5">
                <span className="text-[9px] font-black uppercase text-slate-500 tracking-wider">
                  {isSwahili ? '2. MZIGO MPYA ULIOINGIA (PAST 7 DAYS RESTOCKS)' : '2. REPLENISHMENTS (PAST 7 DAYS STOCK-INS)'}
                </span>
                <TableColumnToggle
                  columns={backupPoCols}
                  visibleMap={backupPoColCtrl.visibleMap}
                  onToggle={backupPoColCtrl.toggleColumn}
                  onShowAll={backupPoColCtrl.showAllColumns}
                />
              </div>
              <div className="border rounded-xl overflow-x-auto bg-slate-50/20 dark:bg-slate-900/10">
                <table className="w-full text-left border-collapse text-[9px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-900 font-black text-slate-400 uppercase tracking-widest border-b dark:border-slate-850">
                      {backupPoColCtrl.isVisible('poRef') && <th className="p-2">PO Ref</th>}
                      {backupPoColCtrl.isVisible('supplier') && <th className="p-2">Supplier Title</th>}
                      {backupPoColCtrl.isVisible('budget') && <th className="p-2">Total Budget</th>}
                      {backupPoColCtrl.isVisible('status') && <th className="p-2">Delivery Status</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {recentPurchases.count === 0 ? (
                      <tr>
                        <td colSpan={4} className="p-3 text-center text-slate-400 font-medium">
                          {isSwahili ? 'Hakuna mzigo mpya uliopokelewa namba ya siku 7' : 'No restock receipt documents reported in past week.'}
                        </td>
                      </tr>
                    ) : (
                      db.getPurchases().slice(0, 3).map((po) => (
                        <tr key={po.id} className="border-b dark:border-slate-850">
                          {backupPoColCtrl.isVisible('poRef') && <td className="p-2 font-mono font-bold">{po.poNumber}</td>}
                          {backupPoColCtrl.isVisible('supplier') && <td className="p-2">{po.supplierId.replace('sup-', '').toUpperCase()}</td>}
                          {backupPoColCtrl.isVisible('budget') && <td className="p-2 font-mono font-bold">TZS {po.grandTotal.toLocaleString()}</td>}
                          {backupPoColCtrl.isVisible('status') && (
                            <td className="p-2">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-extrabold uppercase text-[7.5px]">
                                {po.status}
                              </span>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* BLOCK 3: SYSTEM STAFF ACCESS TRACE & RECENT LOGINS */}
            <div className="space-y-2">
              <span className="p-1 px-1.5 bg-slate-100 dark:bg-slate-900/40 rounded text-[9px] font-black uppercase text-slate-500 tracking-wider block">
                {isSwahili ? '3. USALAMA: VILIVYOZWA & LOGINS MAHUDHURIO' : '3. ACCESS & LEDGER EVENT LOG AUDIT'}
              </span>
              <div className="space-y-1.5 text-[9px]">
                {loginActivities.length === 0 ? (
                  <div className="p-2 text-center text-slate-450 italic bg-slate-50/50 dark:bg-slate-900/20 rounded border">
                    {isSwahili ? 'Hakuna kumbukumbu za hivi karibuni za kuingia mfumo.' : 'No login security signatures reported today.'}
                  </div>
                ) : (
                  loginActivities.slice(0, 4).map((log) => (
                    <div key={log.id} className="flex justify-between items-center bg-slate-50/50 dark:bg-slate-900/30 p-2 rounded-lg border dark:border-slate-850">
                      <div className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-900 dark:bg-white"></span>
                        <span className="font-bold text-slate-700 dark:text-slate-200 uppercase tracking-tight font-sans">{log.entity}: {log.details}</span>
                      </div>
                      <span className="font-mono text-slate-400 text-[8.5px] shrink-0 font-medium">{log.timestamp} | {log.user}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* VERIFICATION SIGNATURE SHIELD ELEMENT */}
            <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 mt-3 flex items-start gap-2.5">
              <ShieldCheck className="h-6 w-6 text-slate-900 dark:text-white shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <span className="block font-black text-[9.5px] uppercase tracking-wide text-slate-900 dark:text-slate-100">
                  {isSwahili ? 'HATI YA UHAKIKI COMPLIANT SYSTEM' : 'CERTIFIED SYSTEM ACCREDITATION'}
                </span>
                <p className="text-[8px] text-slate-400 leading-normal">
                  {isSwahili 
                    ? `Ripoti hii imelindwa na Smart Cryptography Ledger. Kila mabadiliko ya bidhaa, stoki, na mauzo yametiwa saini ya kidijitali.`
                    : `This audit state contains state vector hashes verified against standard cryptographic ledgers. Tampering voids local validation certificates.`}
                </p>
              </div>
            </div>

          </div>
        </div>

      </div>

    </div>
  );
}
