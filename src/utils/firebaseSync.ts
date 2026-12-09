/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Firebase Cloud Backup, Google Email Auth, Cross-Device Recovery & Admin Email Tracking
 * Duka OS Enterprise Suite — Powered by DEV TEK INNOVATION
 */

import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  collectionGroup,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  writeBatch
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { db } from '../db';
import {
  getActiveLicense,
  saveActiveLicense,
  maskActivationKey,
  sha256Hex,
  applyCloudLicenseStatus,
  LicenseInfo,
  LicenseTier,
  GeneratedLicenseRecord
} from './licenseManager';

const app = initializeApp(firebaseConfig);
const configuredDatabaseId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;
export const firestoreDb = configuredDatabaseId
  ? getFirestore(app, configuredDatabaseId)
  : getFirestore(app);
export const firebaseAuth = getAuth(app);

export const ADMIN_BOOTSTRAP_EMAIL = 'fredrickdavid149@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map(provider => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

// Local sync persistence keys (survive device power-off)
const PENDING_SYNC_KEY = 'SmartERP_HasPendingCloudSync';
const LAST_SYNC_AT_KEY = 'SmartERP_LastCloudSyncAt';
const LAST_SYNC_EMAIL_KEY = 'SmartERP_LastCloudSyncEmail';
const LAST_RESTORED_UID_KEY = 'SmartERP_LastRestoredUid';

export function hasPendingCloudSync(): boolean {
  return localStorage.getItem(PENDING_SYNC_KEY) === 'true';
}

export function markPendingCloudSync(): void {
  localStorage.setItem(PENDING_SYNC_KEY, 'true');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('cloud-sync-status'));
  }
}

export function clearPendingCloudSync(): void {
  localStorage.setItem(PENDING_SYNC_KEY, 'false');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('cloud-sync-status'));
  }
}

export function getLastCloudSyncMeta(): {
  lastSyncedAt: string | null;
  lastSyncedEmail: string | null;
  hasPending: boolean;
} {
  return {
    lastSyncedAt: localStorage.getItem(LAST_SYNC_AT_KEY),
    lastSyncedEmail: localStorage.getItem(LAST_SYNC_EMAIL_KEY),
    hasPending: hasPendingCloudSync()
  };
}

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
}

export const GMAIL_SCOPES = ['https://www.googleapis.com/auth/gmail.send'] as const;

// In-memory only OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedGmailAccessToken: string | null = null;

onAuthStateChanged(firebaseAuth, user => {
  if (!user) {
    cachedGmailAccessToken = null;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('gmail-auth-updated'));
    }
  }
});

export function getGmailAccessToken(): string | null {
  return cachedGmailAccessToken;
}

export function clearGmailAccessToken(): void {
  cachedGmailAccessToken = null;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('gmail-auth-updated'));
  }
}

export function subscribeToCloudAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(firebaseAuth, callback);
}

export async function signInWithGoogleEmail(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(firebaseAuth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken && cachedGmailAccessToken) {
    cachedGmailAccessToken = credential.accessToken;
  }
  return result.user;
}

export async function connectGmailWithGoogle(): Promise<{ user: User; accessToken: string }> {
  const provider = new GoogleAuthProvider();
  GMAIL_SCOPES.forEach(scope => provider.addScope(scope));
  provider.setCustomParameters({ prompt: 'consent select_account' });
  const result = await signInWithPopup(firebaseAuth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Failed to obtain Gmail access token from Google sign-in.');
  }
  cachedGmailAccessToken = credential.accessToken;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('gmail-auth-updated'));
  }
  return { user: result.user, accessToken: credential.accessToken };
}

export async function signOutCloudEmail(): Promise<void> {
  cachedGmailAccessToken = null;
  await signOut(firebaseAuth);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('gmail-auth-updated'));
  }
}

// =========================================================================
// SANITIZATION & BOUNDARY HELPERS (Synced with firebase-blueprint.json)
// =========================================================================

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (value === undefined) return null;
  if (value === null) return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    // Prevent huge base64 data URLs from blowing past 1 MiB Firestore document cap
    if (value.startsWith('data:image/') && value.length > 24000) {
      return '';
    }
    return value.length > 8000 ? value.slice(0, 8000) : value;
  }
  if (depth >= 5) {
    return typeof value === 'object' ? '' : String(value);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 100).map(item => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      out[k] = sanitizeValue(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

function sanitizeArrayItems(arr: unknown[], maxCount = 500): Record<string, unknown>[] {
  return arr
    .slice(0, maxCount)
    .filter(item => item !== null && typeof item === 'object' && !Array.isArray(item))
    .map(item => sanitizeValue(item, 0) as Record<string, unknown>);
}

function sanitizeConfigMap(obj: unknown): Record<string, unknown> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const entries = Object.entries(obj as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .slice(0, 40);
  const out: Record<string, unknown> = {};
  for (const [k, v] of entries) {
    out[k] = sanitizeValue(v, 0);
  }
  return out;
}

function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Duka OS Terminal';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android Mobile Terminal';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS Mobile Terminal';
  if (/Windows/i.test(ua)) return 'Windows Desktop POS';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac Desktop POS';
  return 'Web Browser Terminal';
}

export type BackupModuleId =
  | 'profile'
  | 'branches'
  | 'employees'
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'invoices'
  | 'quotations'
  | 'transactions'
  | 'purchases'
  | 'transfers'
  | 'notifications'
  | 'audit'
  | 'license';

const MODULE_LOCAL_STORAGE_KEY_MAP: Record<BackupModuleId, string> = {
  profile: 'SmartERP_Profile',
  branches: 'SmartERP_Branches',
  employees: 'SmartERP_Employees',
  products: 'SmartERP_Products',
  customers: 'SmartERP_Customers',
  suppliers: 'SmartERP_Suppliers',
  invoices: 'SmartERP_Invoices',
  quotations: 'SmartERP_Quotations',
  transactions: 'SmartERP_Transactions',
  purchases: 'SmartERP_Purchases',
  transfers: 'SmartERP_Transfers',
  notifications: 'SmartERP_Notifications',
  audit: 'SmartERP_Audit',
  license: 'SmartERP_ActiveLicense_v1'
};

export interface CloudUserAccountSummary {
  uid: string;
  email: string;
  displayName: string;
  shopName: string;
  phone: string;
  licenseTier: LicenseTier;
  licenseKeyMasked: string;
  workspacesCount: number;
  productsCount: number;
  invoicesCount: number;
  customersCount: number;
  transactionsCount: number;
  deviceLabel: string;
  syncedAtClient: string;
}

export interface CloudIssuedLicenseRecord {
  id: string;
  adminUid: string;
  clientName: string;
  clientEmail: string;
  customerPhone: string;
  tier: LicenseTier;
  keyHash: string;
  maskedKey: string;
  durationLabel: string;
  issuedAt: string;
  expiresAt: string;
  maxBranches: number;
  revoked: boolean;
  revokedAt: string;
}

export interface CloudSyncResult {
  syncedAt: string;
  email: string;
  modulesSynced: number;
  recordsCount: number;
}

export function hasLocalWorkspaceData(): boolean {
  return (
    db.getProducts().length > 0 ||
    db.getInvoices().length > 0 ||
    db.getCustomers().length > 0 ||
    db.getTransactions().length > 0 ||
    db.getSuppliers().length > 0
  );
}

/**
 * Inspects whether a cloud backup already exists for the signed-in email without overwriting local state.
 */
export async function inspectCloudBackup(user: User): Promise<CloudUserAccountSummary | null> {
  const path = `userAccounts/${user.uid}`;
  try {
    const snap = await getDoc(doc(firestoreDb, 'userAccounts', user.uid));
    if (!snap.exists()) return null;
    const data = snap.data() as CloudUserAccountSummary;
    return data;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Syncs all Duka OS local workspace modules and account metadata to Firestore under userAccounts/{uid}.
 */
export async function syncWorkspaceToCloud(user: User): Promise<CloudSyncResult> {
  if (!user || !user.uid || !user.email) {
    throw new Error('Please sign in with your Google email before syncing to the cloud.');
  }

  const profile = db.getProfile();
  const branches = db.getBranches();
  const employees = db.getEmployees();
  const products = db.getProducts();
  const customers = db.getCustomers();
  const suppliers = db.getSuppliers();
  const invoices = db.getInvoices();
  const quotations = db.getQuotations();
  const transactions = db.getTransactions();
  const purchases = db.getPurchases();
  const transfers = db.getTransfers();
  const notifications = db.getNotifications();
  const audit = db.getAuditLog();
  const activeLicense = getActiveLicense();

  const syncedAtIso = new Date().toISOString();
  const cleanPhone = (profile.whatsapp || profile.phone || '').trim().slice(0, 40);
  const cleanShopName = (profile.name || 'DUKA OS ENTERPRISE').trim().slice(0, 120) || 'DUKA OS ENTERPRISE';
  const cleanDisplayName = (user.displayName || user.email.split('@')[0] || 'Duka OS User').trim().slice(0, 120);

  const accountDocRef = doc(firestoreDb, 'userAccounts', user.uid);
  const accountPath = `userAccounts/${user.uid}`;

  const mutableFields = {
    displayName: cleanDisplayName,
    shopName: cleanShopName,
    phone: cleanPhone,
    licenseTier: activeLicense.tier,
    licenseKeyMasked: maskActivationKey(activeLicense.key).slice(0, 64),
    workspacesCount: Math.max(1, branches.length),
    productsCount: products.length,
    invoicesCount: invoices.length,
    customersCount: customers.length,
    transactionsCount: transactions.length,
    deviceLabel: getDeviceLabel().slice(0, 120),
    syncedAtClient: syncedAtIso.slice(0, 40),
    updatedAt: serverTimestamp()
  };

  let existingAccountSnap;
  try {
    existingAccountSnap = await getDoc(accountDocRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, accountPath);
  }

  if (!existingAccountSnap.exists()) {
    try {
      await setDoc(accountDocRef, {
        uid: user.uid,
        email: user.email.slice(0, 254),
        ...mutableFields,
        createdAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, accountPath);
    }
  } else {
    try {
      await updateDoc(accountDocRef, mutableFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, accountPath);
    }
  }

  // Prepare the 14 module snapshots (bounded & sanitized)
  const modulePayloads: {
    id: BackupModuleId;
    recordCount: number;
    items: Record<string, unknown>[];
    config: Record<string, unknown>;
  }[] = [
    { id: 'profile', recordCount: 1, items: [], config: sanitizeConfigMap(profile) },
    { id: 'license', recordCount: 1, items: [], config: sanitizeConfigMap(activeLicense) },
    { id: 'branches', recordCount: branches.length, items: sanitizeArrayItems(branches, 500), config: {} },
    { id: 'employees', recordCount: employees.length, items: sanitizeArrayItems(employees, 500), config: {} },
    { id: 'products', recordCount: products.length, items: sanitizeArrayItems(products, 500), config: {} },
    { id: 'customers', recordCount: customers.length, items: sanitizeArrayItems(customers, 500), config: {} },
    { id: 'suppliers', recordCount: suppliers.length, items: sanitizeArrayItems(suppliers, 500), config: {} },
    { id: 'invoices', recordCount: invoices.length, items: sanitizeArrayItems(invoices, 500), config: {} },
    { id: 'quotations', recordCount: quotations.length, items: sanitizeArrayItems(quotations, 500), config: {} },
    { id: 'transactions', recordCount: transactions.length, items: sanitizeArrayItems(transactions, 500), config: {} },
    { id: 'purchases', recordCount: purchases.length, items: sanitizeArrayItems(purchases, 500), config: {} },
    { id: 'transfers', recordCount: transfers.length, items: sanitizeArrayItems(transfers, 500), config: {} },
    { id: 'notifications', recordCount: notifications.length, items: sanitizeArrayItems(notifications, 100), config: {} },
    { id: 'audit', recordCount: audit.length, items: sanitizeArrayItems(audit, 200), config: {} }
  ];

  // Query existing modules in 1 bounded read to choose create vs update cleanly
  const modulesPath = `userAccounts/${user.uid}/backupModules`;
  const existingModuleIds = new Set<string>();
  try {
    const existingModsSnap = await getDocs(query(collection(firestoreDb, modulesPath), limit(25)));
    existingModsSnap.forEach(d => existingModuleIds.add(d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, modulesPath);
  }

  const batch = writeBatch(firestoreDb);
  let totalRecords = 0;

  for (const mod of modulePayloads) {
    totalRecords += mod.recordCount;
    const modRef = doc(firestoreDb, modulesPath, mod.id);
    if (existingModuleIds.has(mod.id)) {
      batch.update(modRef, {
        recordCount: mod.recordCount,
        items: mod.items,
        config: mod.config,
        updatedAt: serverTimestamp()
      });
    } else {
      batch.set(modRef, {
        ownerId: user.uid,
        moduleName: mod.id,
        recordCount: mod.recordCount,
        items: mod.items,
        config: mod.config,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, modulesPath);
  }

  localStorage.setItem(LAST_SYNC_AT_KEY, syncedAtIso);
  localStorage.setItem(LAST_SYNC_EMAIL_KEY, user.email);
  localStorage.setItem(LAST_RESTORED_UID_KEY, user.uid);
  clearPendingCloudSync();

  return {
    syncedAt: syncedAtIso,
    email: user.email,
    modulesSynced: modulePayloads.length,
    recordsCount: totalRecords
  };
}

/**
 * Restores all Duka OS business modules from Firestore for the signed-in email
 * (for cross-device recovery if a phone or computer is lost/replaced).
 */
export async function restoreWorkspaceFromCloud(user: User): Promise<{
  restored: boolean;
  shopName: string;
  syncedAtClient: string;
  counts: {
    products: number;
    invoices: number;
    customers: number;
    transactions: number;
    suppliers: number;
    branches: number;
  };
}> {
  if (!user || !user.uid) {
    throw new Error('Sign in with your Google email to recover cloud data.');
  }

  const accountSummary = await inspectCloudBackup(user);
  if (!accountSummary) {
    return {
      restored: false,
      shopName: '',
      syncedAtClient: '',
      counts: {
        products: 0,
        invoices: 0,
        customers: 0,
        transactions: 0,
        suppliers: 0,
        branches: 0
      }
    };
  }

  const modulesPath = `userAccounts/${user.uid}/backupModules`;
  let modsSnap;
  try {
    modsSnap = await getDocs(query(collection(firestoreDb, modulesPath), limit(25)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, modulesPath);
  }

  const counts = {
    products: 0,
    invoices: 0,
    customers: 0,
    transactions: 0,
    suppliers: 0,
    branches: 0
  };

  modsSnap.forEach(docSnap => {
    const modId = docSnap.id as BackupModuleId;
    const data = docSnap.data() as {
      items?: unknown[];
      config?: Record<string, unknown>;
    };
    const storageKey = MODULE_LOCAL_STORAGE_KEY_MAP[modId];
    if (!storageKey) return;

    if (modId === 'profile' && data.config && Object.keys(data.config).length > 0) {
      localStorage.setItem(storageKey, JSON.stringify(data.config));
    } else if (modId === 'license' && data.config && (data.config as unknown as LicenseInfo).key) {
      saveActiveLicense(data.config as unknown as LicenseInfo);
    } else if (Array.isArray(data.items)) {
      localStorage.setItem(storageKey, JSON.stringify(data.items));
      if (modId === 'products') counts.products = data.items.length;
      if (modId === 'invoices') counts.invoices = data.items.length;
      if (modId === 'customers') counts.customers = data.items.length;
      if (modId === 'transactions') counts.transactions = data.items.length;
      if (modId === 'suppliers') counts.suppliers = data.items.length;
      if (modId === 'branches') counts.branches = data.items.length;
    }
  });

  localStorage.setItem(LAST_SYNC_AT_KEY, accountSummary.syncedAtClient || new Date().toISOString());
  localStorage.setItem(LAST_SYNC_EMAIL_KEY, accountSummary.email || user.email || '');
  localStorage.setItem(LAST_RESTORED_UID_KEY, user.uid);
  clearPendingCloudSync();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('db-update'));
    window.dispatchEvent(new Event('license-updated'));
    window.dispatchEvent(new Event('storage'));
  }

  db.logAudit(
    'UPDATE',
    'CloudRecovery',
    `Recovered cloud backup workspace "${accountSummary.shopName}" via email ${user.email}`,
    user.email || 'Cloud Recovery'
  );

  return {
    restored: true,
    shopName: accountSummary.shopName,
    syncedAtClient: accountSummary.syncedAtClient,
    counts
  };
}

export function getLastRestoredUid(): string | null {
  return localStorage.getItem(LAST_RESTORED_UID_KEY);
}

// =========================================================================
// ADMIN CLOUD TRACKING & LIVE LICENSE LOCK (licenseStatuses)
// =========================================================================

export interface CloudLicenseStatusRecord {
  keyHash: string;
  adminUid: string;
  tier: LicenseTier;
  expiresAt: string;
  maxBranches: number;
  revoked: boolean;
  revokedAt: string;
}

export async function saveIssuedLicenseToCloud(
  record: GeneratedLicenseRecord,
  clientEmail: string
): Promise<boolean> {
  const user = firebaseAuth.currentUser;
  if (!user || !isBootstrappedAdminEmail(user.email)) {
    return false;
  }

  const keyHash = sha256Hex(record.key.trim().toUpperCase());
  const licensePath = `issuedLicenses/${record.id}`;
  const statusPath = `licenseStatuses/${keyHash}`;

  const licensePayload = {
    id: record.id.slice(0, 128),
    adminUid: user.uid,
    clientName: (record.clientName || 'Valued Client').trim().slice(0, 120),
    clientEmail: (clientEmail || '').trim().toLowerCase().slice(0, 254),
    customerPhone: (record.customerPhone || '').trim().slice(0, 40),
    tier: record.tier,
    keyHash,
    maskedKey: maskActivationKey(record.key).slice(0, 64),
    durationLabel: (record.durationLabel || '').slice(0, 64),
    issuedAt: (record.issuedAt || '').slice(0, 32),
    expiresAt: (record.expiresAt || '').slice(0, 32),
    maxBranches: Number(record.maxBranches || 1),
    revoked: false,
    revokedAt: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  const statusPayload = {
    keyHash,
    adminUid: user.uid,
    tier: record.tier,
    expiresAt: (record.expiresAt || '').slice(0, 32),
    maxBranches: Number(record.maxBranches || 1),
    revoked: false,
    revokedAt: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  try {
    await setDoc(doc(firestoreDb, 'issuedLicenses', record.id), licensePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, licensePath);
  }

  try {
    await setDoc(doc(firestoreDb, 'licenseStatuses', keyHash), statusPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, statusPath);
  }

  return true;
}

export async function revokeIssuedLicenseInCloud(
  licenseId: string,
  revokedAt: string,
  rawKeyOrHash?: { rawKey?: string; keyHash?: string; tier?: LicenseTier; expiresAt?: string; maxBranches?: number }
): Promise<boolean> {
  const user = firebaseAuth.currentUser;
  if (!user || !isBootstrappedAdminEmail(user.email)) {
    return false;
  }

  const cleanRevokedAt = (revokedAt || new Date().toISOString().split('T')[0]).slice(0, 32);
  let resolvedKeyHash =
    rawKeyOrHash?.keyHash ||
    (rawKeyOrHash?.rawKey ? sha256Hex(rawKeyOrHash.rawKey.trim().toUpperCase()) : '');
  let resolvedTier: LicenseTier = rawKeyOrHash?.tier || 'Starter';
  let resolvedExpiresAt = rawKeyOrHash?.expiresAt || 'LIFETIME';
  let resolvedMaxBranches = Number(rawKeyOrHash?.maxBranches || 1);

  const path = `issuedLicenses/${licenseId}`;
  try {
    const ref = doc(firestoreDb, 'issuedLicenses', licenseId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as CloudIssuedLicenseRecord;
      resolvedKeyHash = resolvedKeyHash || data.keyHash;
      resolvedTier = data.tier || resolvedTier;
      resolvedExpiresAt = data.expiresAt || resolvedExpiresAt;
      resolvedMaxBranches = Number(data.maxBranches || resolvedMaxBranches);
      await updateDoc(ref, {
        revoked: true,
        revokedAt: cleanRevokedAt,
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  if (resolvedKeyHash && /^[a-fA-F0-9]{64}$/.test(resolvedKeyHash)) {
    const statusPath = `licenseStatuses/${resolvedKeyHash}`;
    try {
      const statusRef = doc(firestoreDb, 'licenseStatuses', resolvedKeyHash);
      const statusSnap = await getDoc(statusRef);
      if (statusSnap.exists()) {
        await updateDoc(statusRef, {
          revoked: true,
          revokedAt: cleanRevokedAt,
          updatedAt: serverTimestamp()
        });
      } else {
        await setDoc(statusRef, {
          keyHash: resolvedKeyHash,
          adminUid: user.uid,
          tier: resolvedTier,
          expiresAt: resolvedExpiresAt.slice(0, 32),
          maxBranches: resolvedMaxBranches,
          revoked: true,
          revokedAt: cleanRevokedAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, statusPath);
    }
  }

  return true;
}

export async function reactivateIssuedLicenseInCloud(record: GeneratedLicenseRecord): Promise<boolean> {
  const user = firebaseAuth.currentUser;
  if (!user || !isBootstrappedAdminEmail(user.email)) {
    return false;
  }

  const keyHash = sha256Hex(record.key.trim().toUpperCase());
  const licPath = `issuedLicenses/${record.id}`;
  try {
    const licRef = doc(firestoreDb, 'issuedLicenses', record.id);
    const snap = await getDoc(licRef);
    if (snap.exists()) {
      await updateDoc(licRef, {
        revoked: false,
        revokedAt: '',
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, licPath);
  }

  const statusPath = `licenseStatuses/${keyHash}`;
  try {
    const statusRef = doc(firestoreDb, 'licenseStatuses', keyHash);
    const snap = await getDoc(statusRef);
    if (snap.exists()) {
      await updateDoc(statusRef, {
        revoked: false,
        revokedAt: '',
        tier: record.tier,
        expiresAt: record.expiresAt.slice(0, 32),
        maxBranches: Number(record.maxBranches || 1),
        updatedAt: serverTimestamp()
      });
    } else {
      await setDoc(statusRef, {
        keyHash,
        adminUid: user.uid,
        tier: record.tier,
        expiresAt: record.expiresAt.slice(0, 32),
        maxBranches: Number(record.maxBranches || 1),
        revoked: false,
        revokedAt: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, statusPath);
  }

  return true;
}

export async function updateIssuedLicenseInCloud(params: {
  id: string;
  keyHash?: string;
  rawKey?: string;
  clientName: string;
  clientEmail: string;
  customerPhone: string;
  tier: LicenseTier;
  expiresAt: string;
  maxBranches: number;
  durationLabel?: string;
}): Promise<boolean> {
  const user = firebaseAuth.currentUser;
  if (!user || !isBootstrappedAdminEmail(user.email)) {
    return false;
  }

  const resolvedKeyHash =
    params.keyHash ||
    (params.rawKey ? sha256Hex(params.rawKey.trim().toUpperCase()) : '');

  const cleanExpiresAt = (params.expiresAt || 'LIFETIME').trim().slice(0, 32);
  const cleanBranches = Math.max(1, Math.min(999, Number(params.maxBranches || 1)));

  const licPath = `issuedLicenses/${params.id}`;
  try {
    const licRef = doc(firestoreDb, 'issuedLicenses', params.id);
    const snap = await getDoc(licRef);
    if (snap.exists()) {
      await updateDoc(licRef, {
        clientName: (params.clientName || 'Valued Client').trim().slice(0, 120),
        clientEmail: (params.clientEmail || '').trim().toLowerCase().slice(0, 254),
        customerPhone: (params.customerPhone || '').trim().slice(0, 40),
        tier: params.tier,
        expiresAt: cleanExpiresAt,
        maxBranches: cleanBranches,
        ...(params.durationLabel ? { durationLabel: params.durationLabel.slice(0, 64) } : {}),
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, licPath);
  }

  if (resolvedKeyHash && /^[a-fA-F0-9]{64}$/.test(resolvedKeyHash)) {
    const statusPath = `licenseStatuses/${resolvedKeyHash}`;
    try {
      const statusRef = doc(firestoreDb, 'licenseStatuses', resolvedKeyHash);
      const snap = await getDoc(statusRef);
      if (snap.exists()) {
        await updateDoc(statusRef, {
          tier: params.tier,
          expiresAt: cleanExpiresAt,
          maxBranches: cleanBranches,
          updatedAt: serverTimestamp()
        });
      } else {
        await setDoc(statusRef, {
          keyHash: resolvedKeyHash,
          adminUid: user.uid,
          tier: params.tier,
          expiresAt: cleanExpiresAt,
          maxBranches: cleanBranches,
          revoked: false,
          revokedAt: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, statusPath);
    }
  }

  return true;
}

/**
 * Checks Firestore licenseStatuses/{keyHash} for the terminal's active license.
 * If the administrator revoked or updated this license in the cloud, locks/updates locally immediately.
 */
export async function verifyLicenseWithCloud(rawKey: string): Promise<{
  checked: boolean;
  revoked: boolean;
  changed: boolean;
}> {
  const cleanKey = (rawKey || '').trim().toUpperCase();
  if (!cleanKey || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { checked: false, revoked: false, changed: false };
  }

  const keyHash = sha256Hex(cleanKey);
  if (!/^[a-fA-F0-9]{64}$/.test(keyHash)) {
    return { checked: false, revoked: false, changed: false };
  }

  const path = `licenseStatuses/${keyHash}`;
  try {
    const snap = await getDoc(doc(firestoreDb, 'licenseStatuses', keyHash));
    if (!snap.exists()) {
      return { checked: true, revoked: false, changed: false };
    }
    const statusData = snap.data() as CloudLicenseStatusRecord;
    const changed = applyCloudLicenseStatus({
      rawKey: cleanKey,
      revoked: Boolean(statusData.revoked),
      revokedAt: statusData.revokedAt || '',
      tier: statusData.tier,
      expiresAt: statusData.expiresAt,
      maxBranches: statusData.maxBranches
    });
    return {
      checked: true,
      revoked: Boolean(statusData.revoked),
      changed
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Subscribes in real time to licenseStatuses/{keyHash} so admin revocation locks a connected terminal within ~1s.
 */
export function subscribeToLiveLicenseStatus(
  rawKey: string,
  onRevocationDetected: (revoked: boolean) => void
): () => void {
  const cleanKey = (rawKey || '').trim().toUpperCase();
  if (!cleanKey) return () => {};
  const keyHash = sha256Hex(cleanKey);
  if (!/^[a-fA-F0-9]{64}$/.test(keyHash)) return () => {};

  const path = `licenseStatuses/${keyHash}`;
  return onSnapshot(
    doc(firestoreDb, 'licenseStatuses', keyHash),
    snap => {
      if (!snap.exists()) return;
      const statusData = snap.data() as CloudLicenseStatusRecord;
      const changed = applyCloudLicenseStatus({
        rawKey: cleanKey,
        revoked: Boolean(statusData.revoked),
        revokedAt: statusData.revokedAt || '',
        tier: statusData.tier,
        expiresAt: statusData.expiresAt,
        maxBranches: statusData.maxBranches
      });
      if (changed || statusData.revoked) {
        onRevocationDetected(Boolean(statusData.revoked));
      }
    },
    error => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function fetchAdminCloudDirectory(): Promise<{
  accounts: CloudUserAccountSummary[];
  issuedLicenses: CloudIssuedLicenseRecord[];
}> {
  const user = firebaseAuth.currentUser;
  if (!user || !isBootstrappedAdminEmail(user.email)) {
    return { accounts: [], issuedLicenses: [] };
  }

  let accounts: CloudUserAccountSummary[] = [];
  let issuedLicenses: CloudIssuedLicenseRecord[] = [];

  try {
    const accountsSnap = await getDocs(query(collection(firestoreDb, 'userAccounts'), limit(200)));
    accounts = accountsSnap.docs.map(d => d.data() as CloudUserAccountSummary);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'userAccounts');
  }

  try {
    const licensesSnap = await getDocs(query(collection(firestoreDb, 'issuedLicenses'), limit(200)));
    issuedLicenses = licensesSnap.docs.map(d => d.data() as CloudIssuedLicenseRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'issuedLicenses');
  }

  return { accounts, issuedLicenses };
}

// =========================================================================
// REAL-TIME MULTI-DEVICE SHOP SYNC (/shops/{shopId})
// =========================================================================

export type ShopRole = 'Owner' | 'Manager' | 'Cashier' | 'Inventory Clerk';
export type ShopSyncModuleId =
  | 'profile'
  | 'branches'
  | 'employees'
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'invoices'
  | 'quotations'
  | 'transactions'
  | 'purchases'
  | 'transfers';

export const SHOP_SYNC_MODULE_IDS: ShopSyncModuleId[] = [
  'profile',
  'branches',
  'employees',
  'products',
  'customers',
  'suppliers',
  'invoices',
  'quotations',
  'transactions',
  'purchases',
  'transfers'
];

export interface SharedShopMeta {
  shopId: string;
  shopName: string;
  role: ShopRole;
}

export interface ShopInviteRecord {
  id: string;
  shopId: string;
  invitedByUid: string;
  invitedEmail: string;
  role: Exclude<ShopRole, 'Owner'>;
  shopName: string;
  active: boolean;
}

export interface ShopMemberRecord {
  uid: string;
  shopId: string;
  email: string;
  displayName: string;
  role: ShopRole;
  inviteId: string;
  deviceLabel: string;
  lastSeenClient: string;
}

const SHARED_SHOP_ID_KEY = 'SmartERP_SharedShopId';
const SHARED_SHOP_NAME_KEY = 'SmartERP_SharedShopName';
const SHARED_SHOP_ROLE_KEY = 'SmartERP_SharedShopRole';
const DEVICE_INSTANCE_KEY = 'SmartERP_DeviceInstanceId';

let applyingRemoteShopSync = false;

export function isCurrentlyApplyingRemoteShopSync(): boolean {
  return applyingRemoteShopSync;
}

export function getDeviceInstanceId(): string {
  let id = localStorage.getItem(DEVICE_INSTANCE_KEY);
  if (!id) {
    id = `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(DEVICE_INSTANCE_KEY, id);
  }
  return id;
}

export function getJoinedShopMeta(): SharedShopMeta | null {
  const shopId = localStorage.getItem(SHARED_SHOP_ID_KEY);
  if (!shopId) return null;
  return {
    shopId,
    shopName: localStorage.getItem(SHARED_SHOP_NAME_KEY) || 'Shared Shop',
    role: (localStorage.getItem(SHARED_SHOP_ROLE_KEY) as ShopRole) || 'Cashier'
  };
}

function setJoinedShopMeta(meta: SharedShopMeta | null): void {
  if (!meta) {
    localStorage.removeItem(SHARED_SHOP_ID_KEY);
    localStorage.removeItem(SHARED_SHOP_NAME_KEY);
    localStorage.removeItem(SHARED_SHOP_ROLE_KEY);
  } else {
    localStorage.setItem(SHARED_SHOP_ID_KEY, meta.shopId);
    localStorage.setItem(SHARED_SHOP_NAME_KEY, meta.shopName);
    localStorage.setItem(SHARED_SHOP_ROLE_KEY, meta.role);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('shop-sync-meta'));
  }
}

export function leaveJoinedShop(): void {
  setJoinedShopMeta(null);
}

/**
 * Enables Multi-Device Live Shop Sync for the owner's business and pushes initial shared state.
 */
export async function createOrEnableOwnerShopWorkspace(user: User): Promise<SharedShopMeta> {
  if (!user || !user.uid || !user.email) {
    throw new Error('Sign in with your Google Email before enabling Multi-Device Shop Sync.');
  }

  const profile = db.getProfile();
  const shopId = `shop-${user.uid.slice(0, 14).replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const shopName = (profile?.name || 'DUKA OS ENTERPRISE').trim().slice(0, 120) || 'DUKA OS ENTERPRISE';
  const nowIso = new Date().toISOString().slice(0, 40);
  const displayName = (user.displayName || user.email.split('@')[0] || 'Shop Owner').trim().slice(0, 120);

  const shopPath = `shops/${shopId}`;
  const shopRef = doc(firestoreDb, 'shops', shopId);
  let shopSnap;
  try {
    shopSnap = await getDoc(shopRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, shopPath);
  }

  if (!shopSnap.exists()) {
    try {
      await setDoc(shopRef, {
        shopId,
        ownerUid: user.uid,
        shopName,
        updatedAtClient: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, shopPath);
    }
  } else {
    try {
      await updateDoc(shopRef, {
        shopName,
        updatedAtClient: nowIso,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, shopPath);
    }
  }

  const memberPath = `shops/${shopId}/members/${user.uid}`;
  const memberRef = doc(firestoreDb, 'shops', shopId, 'members', user.uid);
  let memSnap;
  try {
    memSnap = await getDoc(memberRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, memberPath);
  }

  if (!memSnap.exists()) {
    try {
      await setDoc(memberRef, {
        uid: user.uid,
        shopId,
        email: user.email.slice(0, 254),
        displayName,
        role: 'Owner',
        inviteId: 'owner',
        deviceLabel: getDeviceLabel().slice(0, 120),
        lastSeenClient: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, memberPath);
    }
  } else {
    try {
      await updateDoc(memberRef, {
        displayName,
        deviceLabel: getDeviceLabel().slice(0, 120),
        lastSeenClient: nowIso,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, memberPath);
    }
  }

  const meta: SharedShopMeta = { shopId, shopName, role: 'Owner' };
  setJoinedShopMeta(meta);
  await pushShopWorkspaceModules(user, shopId);
  return meta;
}

/**
 * Invites a staff member's Google Email to sync live with the shop.
 */
export async function inviteStaffToShop(
  user: User,
  shopId: string,
  shopName: string,
  invitedEmail: string,
  role: Exclude<ShopRole, 'Owner'>
): Promise<ShopInviteRecord> {
  if (!user || !user.uid) {
    throw new Error('Sign in first to invite staff members.');
  }
  const cleanEmail = (invitedEmail || '').trim().toLowerCase().slice(0, 254);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid staff Google email address.');
  }

  const inviteId = `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const path = `shops/${shopId}/invites/${inviteId}`;
  const payload = {
    id: inviteId,
    shopId,
    invitedByUid: user.uid,
    invitedEmail: cleanEmail,
    role,
    shopName: (shopName || 'Duka OS Shop').trim().slice(0, 120),
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  try {
    await setDoc(doc(firestoreDb, 'shops', shopId, 'invites', inviteId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    id: inviteId,
    shopId,
    invitedByUid: user.uid,
    invitedEmail: cleanEmail,
    role,
    shopName: payload.shopName,
    active: true
  };
}

export async function fetchShopDirectory(shopId: string): Promise<{
  members: ShopMemberRecord[];
  invites: ShopInviteRecord[];
}> {
  let members: ShopMemberRecord[] = [];
  let invites: ShopInviteRecord[] = [];

  const membersPath = `shops/${shopId}/members`;
  try {
    const snap = await getDocs(query(collection(firestoreDb, membersPath), limit(50)));
    members = snap.docs.map(d => d.data() as ShopMemberRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, membersPath);
  }

  const invitesPath = `shops/${shopId}/invites`;
  try {
    const snap = await getDocs(query(collection(firestoreDb, invitesPath), limit(50)));
    invites = snap.docs.map(d => d.data() as ShopInviteRecord);
  } catch {
    // Non-owner staff members may not have list access to all invites
    invites = [];
  }

  return { members, invites };
}

export async function removeShopMemberOrInvite(
  shopId: string,
  opts: { memberUid?: string; inviteId?: string }
): Promise<void> {
  if (opts.memberUid) {
    const mPath = `shops/${shopId}/members/${opts.memberUid}`;
    try {
      await deleteDoc(doc(firestoreDb, 'shops', shopId, 'members', opts.memberUid));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, mPath);
    }
  }
  if (opts.inviteId) {
    const iPath = `shops/${shopId}/invites/${opts.inviteId}`;
    try {
      await updateDoc(doc(firestoreDb, 'shops', shopId, 'invites', opts.inviteId), {
        active: false,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, iPath);
    }
  }
}

export async function findPendingInvitesForEmail(user: User): Promise<ShopInviteRecord[]> {
  if (!user || !user.email) return [];
  const emailLower = user.email.trim().toLowerCase();
  try {
    const q = query(
      collectionGroup(firestoreDb, 'invites'),
      where('invitedEmail', '==', emailLower),
      where('active', '==', true),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data() as ShopInviteRecord);
  } catch {
    // Fail softly if index or offline
    return [];
  }
}

export async function joinShopWorkspace(
  user: User,
  shopId: string,
  inviteId: string
): Promise<SharedShopMeta> {
  if (!user || !user.uid || !user.email) {
    throw new Error('Sign in with your Google email before joining a shared shop.');
  }

  const cleanShopId = shopId.trim();
  const cleanInviteId = inviteId.trim();
  const invitePath = `shops/${cleanShopId}/invites/${cleanInviteId}`;

  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(firestoreDb, 'shops', cleanShopId, 'invites', cleanInviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, invitePath);
  }

  if (!inviteSnap.exists()) {
    throw new Error('Shop invite not found. Verify the Shop ID and Invite Code with your shop owner.');
  }
  const inviteData = inviteSnap.data() as ShopInviteRecord;
  if (!inviteData.active) {
    throw new Error('This shop invite has been deactivated.');
  }

  const nowIso = new Date().toISOString().slice(0, 40);
  const displayName = (user.displayName || user.email.split('@')[0] || 'Staff Member').trim().slice(0, 120);
  const memberPath = `shops/${cleanShopId}/members/${user.uid}`;
  const memberRef = doc(firestoreDb, 'shops', cleanShopId, 'members', user.uid);

  let existingMember;
  try {
    existingMember = await getDoc(memberRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, memberPath);
  }

  if (!existingMember.exists()) {
    try {
      await setDoc(memberRef, {
        uid: user.uid,
        shopId: cleanShopId,
        email: user.email.slice(0, 254),
        displayName,
        role: inviteData.role,
        inviteId: cleanInviteId,
        deviceLabel: getDeviceLabel().slice(0, 120),
        lastSeenClient: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, memberPath);
    }
  } else {
    try {
      await updateDoc(memberRef, {
        displayName,
        deviceLabel: getDeviceLabel().slice(0, 120),
        lastSeenClient: nowIso,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, memberPath);
    }
  }

  const meta: SharedShopMeta = {
    shopId: cleanShopId,
    shopName: inviteData.shopName,
    role: inviteData.role
  };
  setJoinedShopMeta(meta);

  // Pull current shared modules into local storage immediately
  await pullInitialShopModules(cleanShopId);
  return meta;
}

function mergeRecordsById(localArr: any[], remoteArr: any[]): any[] {
  const byId = new Map<string, any>();
  localArr.forEach(item => {
    if (item && typeof item === 'object' && item.id) {
      byId.set(String(item.id), item);
    }
  });
  remoteArr.forEach(item => {
    if (item && typeof item === 'object' && item.id) {
      byId.set(String(item.id), item);
    }
  });
  const merged = Array.from(byId.values());
  return merged.slice(0, 500);
}

function applyRemoteShopModule(modId: ShopSyncModuleId, data: { items?: unknown[]; config?: Record<string, unknown> }): boolean {
  const storageKey = MODULE_LOCAL_STORAGE_KEY_MAP[modId];
  if (!storageKey) return false;

  if (modId === 'profile') {
    if (data.config && Object.keys(data.config).length > 0) {
      localStorage.setItem(storageKey, JSON.stringify(data.config));
      return true;
    }
    return false;
  }

  if (Array.isArray(data.items)) {
    let localItems: any[] = [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) localItems = JSON.parse(raw);
    } catch {
      localItems = [];
    }
    const merged = mergeRecordsById(Array.isArray(localItems) ? localItems : [], data.items);
    localStorage.setItem(storageKey, JSON.stringify(merged));
    return true;
  }

  return false;
}

export async function pullInitialShopModules(shopId: string): Promise<number> {
  const path = `shops/${shopId}/modules`;
  let snap;
  try {
    snap = await getDocs(query(collection(firestoreDb, path), limit(20)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }

  applyingRemoteShopSync = true;
  let updatedCount = 0;
  try {
    snap.forEach(docSnap => {
      const modId = docSnap.id as ShopSyncModuleId;
      if (!SHOP_SYNC_MODULE_IDS.includes(modId)) return;
      const applied = applyRemoteShopModule(modId, docSnap.data() as any);
      if (applied) updatedCount++;
    });
    if (updatedCount > 0 && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('db-update'));
      window.dispatchEvent(new Event('storage'));
    }
  } finally {
    setTimeout(() => {
      applyingRemoteShopSync = false;
    }, 300);
  }
  return updatedCount;
}

export async function pushShopWorkspaceModules(
  user: User,
  shopId: string,
  onlyModules?: ShopSyncModuleId[]
): Promise<void> {
  if (!user || !user.uid || !shopId || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

  const targetMods = onlyModules && onlyModules.length > 0 ? onlyModules : SHOP_SYNC_MODULE_IDS;
  const deviceId = getDeviceInstanceId().slice(0, 120);
  const actorName = (user.displayName || user.email || 'Staff').slice(0, 120);

  const modulePayloads: {
    id: ShopSyncModuleId;
    recordCount: number;
    items: Record<string, unknown>[];
    config: Record<string, unknown>;
  }[] = [];

  for (const modId of targetMods) {
    if (modId === 'profile') {
      const profile = db.getProfile();
      modulePayloads.push({ id: 'profile', recordCount: 1, items: [], config: sanitizeConfigMap(profile) });
    } else if (modId === 'branches') {
      const list = db.getBranches();
      modulePayloads.push({ id: 'branches', recordCount: list.length, items: sanitizeArrayItems(list, 500), config: {} });
    } else if (modId === 'employees') {
      const list = db.getEmployees();
      modulePayloads.push({ id: 'employees', recordCount: list.length, items: sanitizeArrayItems(list, 500), config: {} });
    } else if (modId === 'products') {
      const list = db.getProducts();
      modulePayloads.push({ id: 'products', recordCount: list.length, items: sanitizeArrayItems(list, 500), config: {} });
    } else if (modId === 'customers') {
      const list = db.getCustomers();
      modulePayloads.push({ id: 'customers', recordCount: list.length, items: sanitizeArrayItems(list, 500), config: {} });
    } else if (modId === 'suppliers') {
      const list = db.getSuppliers();
      modulePayloads.push({ id: 'suppliers', recordCount: list.length, items: sanitizeArrayItems(list, 500), config: {} });
    } else if (modId === 'invoices') {
      const list = db.getInvoices();
      modulePayloads.push({ id: 'invoices', recordCount: list.length, items: sanitizeArrayItems(list, 500), config: {} });
    } else if (modId === 'quotations') {
      const list = db.getQuotations();
      modulePayloads.push({ id: 'quotations', recordCount: list.length, items: sanitizeArrayItems(list, 500), config: {} });
    } else if (modId === 'transactions') {
      const list = db.getTransactions();
      modulePayloads.push({ id: 'transactions', recordCount: list.length, items: sanitizeArrayItems(list, 500), config: {} });
    } else if (modId === 'purchases') {
      const list = db.getPurchases();
      modulePayloads.push({ id: 'purchases', recordCount: list.length, items: sanitizeArrayItems(list, 500), config: {} });
    } else if (modId === 'transfers') {
      const list = db.getTransfers();
      modulePayloads.push({ id: 'transfers', recordCount: list.length, items: sanitizeArrayItems(list, 500), config: {} });
    }
  }

  const modulesPath = `shops/${shopId}/modules`;
  const existingIds = new Set<string>();
  try {
    const snap = await getDocs(query(collection(firestoreDb, modulesPath), limit(25)));
    snap.forEach(d => existingIds.add(d.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, modulesPath);
  }

  const batch = writeBatch(firestoreDb);
  for (const mod of modulePayloads) {
    const modRef = doc(firestoreDb, modulesPath, mod.id);
    if (existingIds.has(mod.id)) {
      batch.update(modRef, {
        recordCount: mod.recordCount,
        items: mod.items,
        config: mod.config,
        lastUpdatedByUid: user.uid,
        lastUpdatedByDevice: deviceId,
        lastUpdatedByName: actorName,
        updatedAt: serverTimestamp()
      });
    } else {
      batch.set(modRef, {
        shopId,
        moduleName: mod.id,
        recordCount: mod.recordCount,
        items: mod.items,
        config: mod.config,
        lastUpdatedByUid: user.uid,
        lastUpdatedByDevice: deviceId,
        lastUpdatedByName: actorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, modulesPath);
  }
}

export function subscribeToShopLiveSync(
  user: User,
  shopId: string,
  callbacks: {
    onRemoteSyncApplied: (actorName: string, moduleCount: number) => void;
    onMembersChanged: (members: ShopMemberRecord[]) => void;
    onAccessRevoked: () => void;
  }
): () => void {
  if (!user || !user.uid || !shopId) return () => {};
  const localDeviceId = getDeviceInstanceId();
  const modulesPath = `shops/${shopId}/modules`;
  const membersPath = `shops/${shopId}/members`;

  const unsubModules = onSnapshot(
    query(collection(firestoreDb, modulesPath), limit(20)),
    snapshot => {
      if (snapshot.metadata.hasPendingWrites) return;
      let appliedCount = 0;
      let lastActor = 'Staff Device';

      applyingRemoteShopSync = true;
      try {
        snapshot.docChanges().forEach(change => {
          if (change.type === 'added' || change.type === 'modified') {
            const data = change.doc.data() as {
              moduleName: ShopSyncModuleId;
              items?: unknown[];
              config?: Record<string, unknown>;
              lastUpdatedByDevice?: string;
              lastUpdatedByName?: string;
            };
            if (data.lastUpdatedByDevice === localDeviceId) return;
            if (!SHOP_SYNC_MODULE_IDS.includes(data.moduleName)) return;
            const changed = applyRemoteShopModule(data.moduleName, data);
            if (changed) {
              appliedCount++;
              lastActor = data.lastUpdatedByName || 'Teammate';
            }
          }
        });
        if (appliedCount > 0 && typeof window !== 'undefined') {
          window.dispatchEvent(new Event('db-update'));
          window.dispatchEvent(new Event('storage'));
          callbacks.onRemoteSyncApplied(lastActor, appliedCount);
        }
      } finally {
        setTimeout(() => {
          applyingRemoteShopSync = false;
        }, 350);
      }
    },
    error => {
      if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
        leaveJoinedShop();
        callbacks.onAccessRevoked();
        return;
      }
      handleFirestoreError(error, OperationType.LIST, modulesPath);
    }
  );

  const unsubMembers = onSnapshot(
    query(collection(firestoreDb, membersPath), limit(50)),
    snapshot => {
      const membersList = snapshot.docs.map(d => d.data() as ShopMemberRecord);
      callbacks.onMembersChanged(membersList);
    },
    error => {
      if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
        leaveJoinedShop();
        callbacks.onAccessRevoked();
        return;
      }
      handleFirestoreError(error, OperationType.LIST, membersPath);
    }
  );

  return () => {
    unsubModules();
    unsubMembers();
  };
}

