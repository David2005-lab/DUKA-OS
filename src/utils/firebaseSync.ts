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
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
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
import { Product } from '../types';
import { vaultPut, captureOfflineRecoverySnapshot } from './indexedDbVault';
import {
  getActiveLicense,
  saveActiveLicense,
  isLicenseExpired,
  getLicenseEffectiveStatus,
  maskActivationKey,
  sha256Hex,
  applyCloudLicenseStatus,
  enforceCloudTrialAge,
  getOrCreateDeviceInstallationId,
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
const DIRTY_MODULES_KEY = 'SmartERP_DirtyCloudModules_v1';
const LAST_SYNC_AT_KEY = 'SmartERP_LastCloudSyncAt';
const LAST_SYNC_EMAIL_KEY = 'SmartERP_LastCloudSyncEmail';
const LAST_RESTORED_UID_KEY = 'SmartERP_LastRestoredUid';

export function hasPendingCloudSync(): boolean {
  return localStorage.getItem(PENDING_SYNC_KEY) === 'true';
}

export function getDirtyCloudModules(): BackupModuleId[] {
  try {
    const raw = localStorage.getItem(DIRTY_MODULES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(parsed.filter((id): id is BackupModuleId => ALL_BACKUP_MODULE_IDS.includes(id as BackupModuleId)))
    );
  } catch {
    return [];
  }
}

export function markDirtyCloudModuleByStorageKey(storageKey?: string): void {
  const existing = getDirtyCloudModules();
  const nextSet = new Set<BackupModuleId>(existing);

  if (!storageKey || storageKey === 'ALL' || storageKey === 'VAULT_RECOVERY') {
    ALL_BACKUP_MODULE_IDS.forEach(id => nextSet.add(id));
  } else {
    const modId = LOCAL_STORAGE_KEY_TO_MODULE_MAP[storageKey];
    if (modId) {
      nextSet.add(modId);
    } else if (existing.length === 0) {
      // Unknown key update should still trigger pending status without forcing empty sync
      ALL_BACKUP_MODULE_IDS.forEach(id => nextSet.add(id));
    }
  }

  try {
    localStorage.setItem(DIRTY_MODULES_KEY, JSON.stringify(Array.from(nextSet)));
  } catch {
    // Ignore quota issues for tiny flag list
  }
  markPendingCloudSync();
}

export function clearDirtyCloudModules(syncedIds?: BackupModuleId[]): void {
  if (!syncedIds || syncedIds.length === 0) {
    localStorage.removeItem(DIRTY_MODULES_KEY);
    clearPendingCloudSync();
    return;
  }
  const syncedSet = new Set(syncedIds);
  const remaining = getDirtyCloudModules().filter(id => !syncedSet.has(id));
  if (remaining.length === 0) {
    localStorage.removeItem(DIRTY_MODULES_KEY);
    clearPendingCloudSync();
  } else {
    try {
      localStorage.setItem(DIRTY_MODULES_KEY, JSON.stringify(remaining));
    } catch {
      // ignore
    }
  }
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

export function formatFirebaseAuthError(err: unknown): string {
  const isSw = db.getLanguage() === 'SW';
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const message = err instanceof Error ? err.message : String(err || '');

  switch (code) {
    case 'auth/operation-not-allowed':
      return isSw
        ? 'Kuingia kwa Email na Neno la Siri hakujawashwa bado kwenye Firebase Console. Fungua Firebase Console -> mradi wa feisty-authority-qr6mz -> Authentication -> Sign-in method -> Add new provider -> chagua Email/Password -> washa (Enable) kisha Save.'
        : 'Email & Password sign-in is not enabled yet in Firebase Console. Open Firebase Console -> feisty-authority-qr6mz -> Authentication -> Sign-in method -> Email/Password -> Enable -> Save.';
    case 'auth/email-already-in-use':
      return isSw
        ? 'Barua pepe hii tayari imesajiliwa. Tumia sehemu ya Ingia (Sign In) au Badili Neno la Siri.'
        : 'This email already has an account. Switch to Sign In or Reset Password.';
    case 'auth/weak-password':
      return isSw
        ? 'Neno la siri ni dhaifu. Weka angalau herufi au tarakimu 6.'
        : 'Password is too weak. Please enter at least 6 characters.';
    case 'auth/invalid-email':
      return isSw
        ? 'Tafadhali weka anwani sahihi ya barua pepe (email).'
        : 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return isSw
        ? 'Email au neno la siri si sahihi. Jaribu tena au tumia Badili Neno la Siri.'
        : 'Incorrect email or password. Try again or use Reset Password.';
    case 'auth/too-many-requests':
      return isSw
        ? 'Majaribio mengi yamefanyika. Tafadhali subiri dakika chache kisha jaribu tena.'
        : 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/network-request-failed':
      return isSw
        ? 'Hakuna intaneti. Unganisha intaneti ili kuingia au kuthibitisha akaunti.'
        : 'No internet connection. Connect online to sign in or verify your account.';
    case 'auth/popup-blocked':
    case 'auth/popup-closed-by-user':
      return isSw
        ? 'Dirisha la Google limefungwa au kuzuiwa. Tumia Email na Neno la Siri hapo juu.'
        : 'Google sign-in popup was closed or blocked. Use Email & Password above instead.';
    default:
      return message || (isSw ? 'Hitilafu ya kuingia. Tafadhali jaribu tena.' : 'Authentication failed. Please try again.');
  }
}

export async function registerWithEmailPassword(
  email: string,
  password: string,
  displayName?: string
): Promise<{ user: User; verificationSent: boolean }> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  try {
    const cred = await createUserWithEmailAndPassword(firebaseAuth, cleanEmail, password);
    const cleanName = (displayName || '').trim().slice(0, 80);
    if (cleanName) {
      try {
        await updateProfile(cred.user, { displayName: cleanName });
      } catch {
        // Non-fatal profile name failure
      }
    }

    let verificationSent = false;
    try {
      const actionUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
      await sendEmailVerification(cred.user, actionUrl ? { url: actionUrl } : undefined);
      verificationSent = true;
    } catch {
      verificationSent = false;
    }

    void recordUserRegistrationInCloud(cred.user, {
      displayName: cleanName
    }).catch(() => {
      // Non-fatal if offline; synced on next online auth event
    });

    return { user: cred.user, verificationSent };
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signInWithEmailPassword(email: string, password: string): Promise<User> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  if (!password) {
    throw new Error('Please enter your password.');
  }

  try {
    const cred = await signInWithEmailAndPassword(firebaseAuth, cleanEmail, password);
    void recordUserRegistrationInCloud(cred.user).catch(() => {
      // Non-fatal
    });
    return cred.user;
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function sendCloudVerificationEmail(targetUser?: User | null): Promise<void> {
  const user = targetUser || firebaseAuth.currentUser;
  if (!user) {
    throw new Error('Please sign in first.');
  }
  try {
    const actionUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
    await sendEmailVerification(user, actionUrl ? { url: actionUrl } : undefined);
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function reloadCloudUserVerification(): Promise<{
  user: User | null;
  emailVerified: boolean;
}> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    return { user: null, emailVerified: false };
  }
  await user.reload();
  await user.getIdToken(true);
  const refreshed = firebaseAuth.currentUser;
  const emailVerified = Boolean(refreshed?.emailVerified);
  if (emailVerified && refreshed) {
    void recordUserRegistrationInCloud(refreshed).catch(() => {
      // Non-fatal
    });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('cloud-auth-verified'));
    }
  }
  return { user: refreshed, emailVerified };
}

export async function sendCloudPasswordReset(email: string): Promise<void> {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  try {
    const actionUrl = typeof window !== 'undefined' ? window.location.origin : undefined;
    await sendPasswordResetEmail(firebaseAuth, cleanEmail, actionUrl ? { url: actionUrl } : undefined);
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
}

export async function signInWithGoogleEmail(): Promise<User> {
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(firebaseAuth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken && cachedGmailAccessToken) {
      cachedGmailAccessToken = credential.accessToken;
    }
    void recordUserRegistrationInCloud(result.user).catch(() => {
      // Non-fatal
    });
    return result.user;
  } catch (err) {
    throw new Error(formatFirebaseAuthError(err));
  }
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

export async function compressImageDataUrl(
  dataUrl: string,
  maxDim = 300,
  maxChars = 28000
): Promise<string> {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (!dataUrl.startsWith('data:image/') || dataUrl.startsWith('data:image/svg')) {
    return dataUrl;
  }
  if (dataUrl.length <= maxChars || typeof document === 'undefined' || typeof Image === 'undefined') {
    return dataUrl;
  }

  return await new Promise<string>(resolve => {
    const img = new Image();
    img.onload = () => {
      try {
        const origW = img.naturalWidth || img.width || maxDim;
        const origH = img.naturalHeight || img.height || maxDim;
        let dim = maxDim;
        let best = '';

        for (let pass = 0; pass < 3; pass++) {
          let w = origW;
          let h = origH;
          if (w > dim || h > dim) {
            if (w >= h) {
              h = Math.max(1, Math.round((h * dim) / w));
              w = dim;
            } else {
              w = Math.max(1, Math.round((w * dim) / h));
              h = dim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, w);
          canvas.height = Math.max(1, h);
          const ctx = canvas.getContext('2d');
          if (!ctx) break;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          for (const q of [0.76, 0.62, 0.48]) {
            const candidate = canvas.toDataURL('image/jpeg', q);
            best = !best || candidate.length < best.length ? candidate : best;
            if (candidate.length <= maxChars) {
              resolve(candidate);
              return;
            }
          }
          dim = Math.max(96, Math.round(dim * 0.7));
        }

        resolve(best && best.length <= 65000 ? best : dataUrl.slice(0, 65000));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

const IMAGE_SYNC_MIGRATION_KEY = 'SmartERP_ImageCloudMigration_v3';

/**
 * Downscales any oversized local product/profile images so they sync intact across all devices,
 * and ensures existing primary-device photos trigger a cloud sync once after update.
 */
export async function optimizeStoredImagesForCloudSync(): Promise<{
  updatedProducts: number;
  updatedProfile: boolean;
}> {
  let updatedProducts = 0;
  let updatedProfile = false;

  try {
    const products = db.getProducts();
    let productsChanged = false;
    let hasAnyProductImage = false;

    const nextProducts = await Promise.all(
      products.map(async prod => {
        const extra = prod as typeof prod & { imageUrl?: string; photoUrl?: string; image?: string };
        const fallbackRaw = [extra.imageUrl, extra.photoUrl, extra.image].find(
          v => typeof v === 'string' && v.trim().length > 0
        );
        const sourceImages =
          Array.isArray(prod.images) && prod.images.some(img => typeof img === 'string' && img.trim().length > 0)
            ? prod.images
            : fallbackRaw
            ? [fallbackRaw.trim()]
            : [];

        if (sourceImages.length === 0) return prod;
        const nextImgs: string[] = [];
        let prodChanged = sourceImages !== prod.images;

        for (const rawImg of sourceImages) {
          if (typeof rawImg !== 'string' || !rawImg.trim()) continue;
          hasAnyProductImage = true;
          if (rawImg.startsWith('data:image/') && !rawImg.startsWith('data:image/svg') && rawImg.length > 30000) {
            const shrunk = await compressImageDataUrl(rawImg, 300, 28000);
            nextImgs.push(shrunk);
            if (shrunk !== rawImg) prodChanged = true;
          } else {
            nextImgs.push(rawImg);
          }
        }

        if (prodChanged) {
          updatedProducts++;
          productsChanged = true;
          return { ...prod, images: nextImgs };
        }
        return prod;
      })
    );

    if (productsChanged) {
      const json = JSON.stringify(nextProducts);
      try {
        localStorage.setItem('SmartERP_Products', json);
      } catch {
        // Keep in IndexedDB vault
      }
      void vaultPut('SmartERP_Products', json);
      markDirtyCloudModuleByStorageKey('SmartERP_Products');
    }

    const profile = db.getProfile();
    if (profile?.logoUrl && profile.logoUrl.startsWith('data:image/') && !profile.logoUrl.startsWith('data:image/svg') && profile.logoUrl.length > 30000) {
      const shrunkLogo = await compressImageDataUrl(profile.logoUrl, 240, 26000);
      if (shrunkLogo !== profile.logoUrl) {
        const nextProfile = { ...profile, logoUrl: shrunkLogo };
        const pJson = JSON.stringify(nextProfile);
        try {
          localStorage.setItem('SmartERP_Profile', pJson);
        } catch {
          // ignore
        }
        void vaultPut('SmartERP_Profile', pJson);
        markDirtyCloudModuleByStorageKey('SmartERP_Profile');
        updatedProfile = true;
      }
    }

    if (localStorage.getItem(IMAGE_SYNC_MIGRATION_KEY) !== 'done') {
      localStorage.setItem(IMAGE_SYNC_MIGRATION_KEY, 'done');
      if (hasAnyProductImage || Boolean(profile?.logoUrl)) {
        markDirtyCloudModuleByStorageKey('SmartERP_Products');
        if (profile?.logoUrl) {
          markDirtyCloudModuleByStorageKey('SmartERP_Profile');
        }
      }
    }
  } catch {
    // Non-fatal local optimization fallback
  }

  return { updatedProducts, updatedProfile };
}

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (value === undefined) return null;
  if (value === null) return null;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    // Keep product/logo image data URLs intact up to 65 KB; never slice base64 mid-string
    if (value.startsWith('data:image/')) {
      return value.length <= 65000 ? value : '';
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

function sanitizeAllArrayItems(arr: unknown[], maxCount = 50000): Record<string, unknown>[] {
  return arr
    .slice(-maxCount)
    .filter(item => item !== null && typeof item === 'object' && !Array.isArray(item))
    .map(item => sanitizeValue(item, 0) as Record<string, unknown>);
}

function sanitizeArrayItems(arr: unknown[], maxCount = 500): Record<string, unknown>[] {
  return arr
    .slice(-maxCount)
    .filter(item => item !== null && typeof item === 'object' && !Array.isArray(item))
    .map(item => sanitizeValue(item, 0) as Record<string, unknown>);
}

function splitIntoSafeFirestoreChunks(
  items: Record<string, unknown>[],
  maxItemsPerChunk = 250,
  maxBytesPerChunk = 420_000
): Record<string, unknown>[][] {
  if (items.length === 0) return [[]];
  const chunks: Record<string, unknown>[][] = [];
  let current: Record<string, unknown>[] = [];
  let currentBytes = 0;

  for (const item of items) {
    const itemBytes = JSON.stringify(item).length + 32;
    if (
      current.length > 0 &&
      (current.length >= maxItemsPerChunk || currentBytes + itemBytes > maxBytesPerChunk)
    ) {
      chunks.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(item);
    currentBytes += itemBytes;
    if (chunks.length >= 499) break;
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.length > 0 ? chunks : [[]];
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

const ALL_BACKUP_MODULE_IDS = Object.keys(MODULE_LOCAL_STORAGE_KEY_MAP) as BackupModuleId[];

const LOCAL_STORAGE_KEY_TO_MODULE_MAP: Record<string, BackupModuleId> = Object.fromEntries(
  Object.entries(MODULE_LOCAL_STORAGE_KEY_MAP).map(([modId, storageKey]) => [storageKey, modId as BackupModuleId])
);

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

export interface CloudRegisteredUserSummary {
  uid: string;
  email: string;
  displayName: string;
  shopName: string;
  phone: string;
  emailVerified: boolean;
  authProvider: 'email' | 'google' | 'other';
  licenseTier: LicenseTier;
  licenseStatus: 'Trial' | 'Active' | 'Expired' | 'Revoked';
  isTrial: boolean;
  licenseExpiresAt: string;
  licenseKeyMasked: string;
  deviceLabel: string;
  registeredAtClient: string;
  lastSeenClient: string;
  createdAt?: { toMillis?: () => number; toDate?: () => Date };
  updatedAt?: { toMillis?: () => number; toDate?: () => Date };
}

function detectAuthProvider(user: User): 'email' | 'google' | 'other' {
  const providers = (user.providerData || []).map(p => p?.providerId || '');
  if (providers.includes('google.com')) return 'google';
  if (providers.includes('password')) return 'email';
  return 'other';
}

function resolveLicenseStatusLabel(license: LicenseInfo): 'Trial' | 'Active' | 'Expired' | 'Revoked' {
  const eff = getLicenseEffectiveStatus(license);
  if (eff === 'Revoked') return 'Revoked';
  if (eff === 'Expired') return 'Expired';
  if (license.isTrial) return 'Trial';
  return 'Active';
}

/**
 * Records or updates a lightweight registration profile in /registeredUsers/{uid}
 * for EVERY user who registers or signs in (paid or unpaid, verified or unverified).
 */
export async function recordUserRegistrationInCloud(
  user: User,
  extra?: { displayName?: string; shopName?: string; phone?: string }
): Promise<boolean> {
  if (!user || !user.uid || !user.email) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

  const profile = db.getProfile();
  const activeLicense = getActiveLicense();
  const nowIso = new Date().toISOString().slice(0, 40);
  const cleanEmail = (user.email || '').trim().slice(0, 254);
  const cleanDisplayName = (
    extra?.displayName ||
    user.displayName ||
    cleanEmail.split('@')[0] ||
    'Duka OS User'
  )
    .trim()
    .slice(0, 120);
  const cleanShopName = (
    extra?.shopName ||
    profile?.name ||
    extra?.displayName ||
    user.displayName ||
    'DUKA OS ENTERPRISE'
  )
    .trim()
    .slice(0, 120) || 'DUKA OS ENTERPRISE';
  const cleanPhone = (extra?.phone || profile?.whatsapp || profile?.phone || '').trim().slice(0, 40);
  const statusLabel = resolveLicenseStatusLabel(activeLicense);

  const ref = doc(firestoreDb, 'registeredUsers', user.uid);
  const path = `registeredUsers/${user.uid}`;

  const mutableFields = {
    displayName: cleanDisplayName,
    shopName: cleanShopName,
    phone: cleanPhone,
    emailVerified: Boolean(user.emailVerified),
    authProvider: detectAuthProvider(user),
    licenseTier: activeLicense.tier,
    licenseStatus: statusLabel,
    isTrial: Boolean(activeLicense.isTrial),
    licenseExpiresAt: (activeLicense.expiresAt || 'LIFETIME').slice(0, 32),
    licenseKeyMasked: maskActivationKey(activeLicense.key).slice(0, 64),
    deviceLabel: getDeviceLabel().slice(0, 120),
    lastSeenClient: nowIso,
    updatedAt: serverTimestamp()
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: cleanEmail,
        registeredAtClient: (user.metadata?.creationTime ? new Date(user.metadata.creationTime).toISOString() : nowIso).slice(0, 40),
        ...mutableFields,
        createdAt: serverTimestamp()
      });
    } else {
      await updateDoc(ref, mutableFields);
    }
    return true;
  } catch (error) {
    console.warn('Could not sync registeredUsers directory entry:', path, error);
    return false;
  }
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
  if (!user || !user.uid || !user.emailVerified) {
    return null;
  }
  const path = `userAccounts/${user.uid}`;
  try {
    const snap = await getDoc(doc(firestoreDb, 'userAccounts', user.uid));
    if (!snap.exists()) return null;
    const rawData = snap.data() as CloudUserAccountSummary & {
      createdAt?: { toMillis?: () => number };
      updatedAt?: { toMillis?: () => number };
    };
    if (rawData.createdAt && typeof rawData.createdAt.toMillis === 'function') {
      const updatedMs =
        rawData.updatedAt && typeof rawData.updatedAt.toMillis === 'function'
          ? rawData.updatedAt.toMillis()
          : undefined;
      enforceCloudTrialAge(rawData.createdAt.toMillis(), updatedMs);
    }
    return rawData;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Syncs all Duka OS local workspace modules and account metadata to Firestore under userAccounts/{uid}.
 */
export async function syncWorkspaceToCloud(
  user: User,
  options?: { onlyModules?: BackupModuleId[]; fullSync?: boolean }
): Promise<CloudSyncResult> {
  if (!user || !user.uid || !user.email) {
    throw new Error('Please sign in before syncing to the cloud.');
  }
  if (!user.emailVerified) {
    throw new Error('Please verify your email link first (check Inbox or Spam), then click "I Verified — Continue".');
  }

  const preDirtyMods = getDirtyCloudModules();
  const hasExistingSyncForUser =
    Boolean(localStorage.getItem(LAST_SYNC_AT_KEY)) &&
    (localStorage.getItem(LAST_SYNC_EMAIL_KEY) || '').trim().toLowerCase() ===
      user.email.trim().toLowerCase();

  if (
    !options?.fullSync &&
    (!options?.onlyModules || options.onlyModules.length === 0) &&
    preDirtyMods.length === 0 &&
    !hasPendingCloudSync() &&
    hasExistingSyncForUser
  ) {
    return {
      syncedAt: localStorage.getItem(LAST_SYNC_AT_KEY) || new Date().toISOString(),
      email: user.email,
      modulesSynced: 0,
      recordsCount: 0
    };
  }

  const shouldOptimizeImages =
    Boolean(options?.fullSync) ||
    Boolean(options?.onlyModules?.some(m => m === 'products' || m === 'profile')) ||
    (!options?.onlyModules && (preDirtyMods.length === 0 || preDirtyMods.includes('products') || preDirtyMods.includes('profile')));

  if (shouldOptimizeImages) {
    await optimizeStoredImagesForCloudSync();
  }

  const profile = db.getProfile();
  const branches = db.getBranches();
  const products = db.getProducts();
  const customers = db.getCustomers();
  const invoices = db.getInvoices();
  const transactions = db.getTransactions();
  const activeLicense = getActiveLicense();

  const syncedAtIso = new Date().toISOString();
  const cleanPhone = (profile.whatsapp || profile.phone || '').trim().slice(0, 40);
  const cleanShopName = (profile.name || 'DUKA OS ENTERPRISE').trim().slice(0, 120) || 'DUKA OS ENTERPRISE';
  const cleanDisplayName = (user.displayName || user.email.split('@')[0] || 'Duka OS User').trim().slice(0, 120);

  const accountDocRef = doc(firestoreDb, 'userAccounts', user.uid);
  const accountPath = `userAccounts/${user.uid}`;
  const modulesPath = `userAccounts/${user.uid}/backupModules`;
  const chunksPath = `userAccounts/${user.uid}/backupChunks`;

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
  let existingModsSnap;
  let existingChunksSnap: Awaited<ReturnType<typeof getDocs>> | null = null;
  const needsPreChunkFetch =
    Boolean(options?.fullSync) ||
    preDirtyMods.length === 0 ||
    preDirtyMods.some(m => m !== 'profile' && m !== 'license') ||
    Boolean(options?.onlyModules?.some(m => m !== 'profile' && m !== 'license'));

  try {
    const [accRes, modRes, chunkRes] = await Promise.all([
      getDoc(accountDocRef),
      getDocs(query(collection(firestoreDb, modulesPath), limit(25))),
      needsPreChunkFetch
        ? getDocs(query(collection(firestoreDb, chunksPath), limit(500)))
        : Promise.resolve(null)
    ]);
    existingAccountSnap = accRes;
    existingModsSnap = modRes;
    existingChunksSnap = chunkRes;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, accountPath);
  }

  const isBrandNewCloudAccount = !existingAccountSnap.exists();

  // Determine exact target modules to sync (cuts Firestore writes ~80-90% during normal POS/stock edits)
  let targetModuleIds: BackupModuleId[];
  if (isBrandNewCloudAccount || options?.fullSync) {
    targetModuleIds = [...ALL_BACKUP_MODULE_IDS];
  } else if (options?.onlyModules && options.onlyModules.length > 0) {
    targetModuleIds = Array.from(new Set(options.onlyModules));
  } else {
    const dirtyMods = getDirtyCloudModules();
    if (dirtyMods.length > 0) {
      targetModuleIds = dirtyMods;
    } else if (hasPendingCloudSync()) {
      targetModuleIds = [...ALL_BACKUP_MODULE_IDS];
    } else {
      return {
        syncedAt: localStorage.getItem(LAST_SYNC_AT_KEY) || syncedAtIso,
        email: user.email,
        modulesSynced: 0,
        recordsCount: 0
      };
    }
  }

  const targetSet = new Set<BackupModuleId>(targetModuleIds);

  if (isBrandNewCloudAccount) {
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
    const existingRaw = existingAccountSnap.data() as {
      createdAt?: { toMillis?: () => number };
      updatedAt?: { toMillis?: () => number };
    };
    if (existingRaw?.createdAt && typeof existingRaw.createdAt.toMillis === 'function') {
      const updatedMs =
        existingRaw.updatedAt && typeof existingRaw.updatedAt.toMillis === 'function'
          ? existingRaw.updatedAt.toMillis()
          : undefined;
      enforceCloudTrialAge(existingRaw.createdAt.toMillis(), updatedMs);
    }
    try {
      await updateDoc(accountDocRef, mutableFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, accountPath);
    }
  }

  // Keep lightweight admin registration directory synchronized with latest shop/phone/license status
  void recordUserRegistrationInCloud(user, {
    displayName: cleanDisplayName,
    shopName: cleanShopName,
    phone: cleanPhone
  }).catch(() => {
    // Non-fatal
  });

  const buildPayloadForModule = (id: BackupModuleId): {
    id: BackupModuleId;
    recordCount: number;
    chunks: Record<string, unknown>[][];
    config: Record<string, unknown>;
    supportsChunks: boolean;
  } => {
    switch (id) {
      case 'profile':
        return { id, recordCount: 1, chunks: [[]], config: sanitizeConfigMap(profile), supportsChunks: false };
      case 'license':
        return { id, recordCount: 1, chunks: [[]], config: sanitizeConfigMap(activeLicense), supportsChunks: false };
      case 'branches':
        return { id, recordCount: branches.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(branches)), config: {}, supportsChunks: true };
      case 'employees': {
        const list = db.getEmployees();
        return { id, recordCount: list.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(list)), config: {}, supportsChunks: true };
      }
      case 'products':
        return { id, recordCount: products.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(products)), config: {}, supportsChunks: true };
      case 'customers':
        return { id, recordCount: customers.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(customers)), config: {}, supportsChunks: true };
      case 'suppliers': {
        const list = db.getSuppliers();
        return { id, recordCount: list.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(list)), config: {}, supportsChunks: true };
      }
      case 'invoices':
        return { id, recordCount: invoices.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(invoices)), config: {}, supportsChunks: true };
      case 'quotations': {
        const list = db.getQuotations();
        return { id, recordCount: list.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(list)), config: {}, supportsChunks: true };
      }
      case 'transactions':
        return { id, recordCount: transactions.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(transactions)), config: {}, supportsChunks: true };
      case 'purchases': {
        const list = db.getPurchases();
        return { id, recordCount: list.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(list)), config: {}, supportsChunks: true };
      }
      case 'transfers': {
        const list = db.getTransfers();
        return { id, recordCount: list.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(list)), config: {}, supportsChunks: true };
      }
      case 'notifications': {
        const list = db.getNotifications();
        return { id, recordCount: list.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(list, 200)), config: {}, supportsChunks: true };
      }
      case 'audit': {
        const list = db.getAuditLog();
        return { id, recordCount: list.length, chunks: splitIntoSafeFirestoreChunks(sanitizeAllArrayItems(list, 1000)), config: {}, supportsChunks: true };
      }
    }
  };

  const modulePayloads = targetModuleIds.map(buildPayloadForModule);

  // Reuse parallel pre-fetched snapshots to eliminate extra round trips
  const existingModuleIds = new Set<string>();
  const existingChunkIds = new Set<string>();
  existingModsSnap.forEach(d => existingModuleIds.add(d.id));
  if (existingChunksSnap) {
    existingChunksSnap.forEach(d => existingChunkIds.add(d.id));
  }

  type BatchOp = (b: ReturnType<typeof writeBatch>) => void;
  const ops: BatchOp[] = [];
  const activeChunkIds = new Set<string>();
  let totalRecords = 0;

  for (const mod of modulePayloads) {
    totalRecords += mod.recordCount;
    const baseItems = mod.chunks[0] || [];
    const totalChunks = mod.chunks.length;
    const modRef = doc(firestoreDb, modulesPath, mod.id);

    if (existingModuleIds.has(mod.id)) {
      ops.push(b =>
        b.update(modRef, {
          recordCount: mod.recordCount,
          items: baseItems,
          config: mod.config,
          updatedAt: serverTimestamp()
        })
      );
    } else {
      ops.push(b =>
        b.set(modRef, {
          ownerId: user.uid,
          moduleName: mod.id,
          recordCount: mod.recordCount,
          items: baseItems,
          config: mod.config,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        })
      );
    }

    if (mod.supportsChunks && totalChunks > 1) {
      for (let idx = 1; idx < totalChunks; idx++) {
        const chunkId = `${mod.id}_c${idx}`;
        activeChunkIds.add(chunkId);
        const chunkRef = doc(firestoreDb, chunksPath, chunkId);
        const chunkItems = mod.chunks[idx];
        if (existingChunkIds.has(chunkId)) {
          ops.push(b =>
            b.update(chunkRef, {
              chunkIndex: idx,
              totalChunks,
              items: chunkItems,
              updatedAt: serverTimestamp()
            })
          );
        } else {
          ops.push(b =>
            b.set(chunkRef, {
              ownerId: user.uid,
              chunkId,
              moduleName: mod.id,
              chunkIndex: idx,
              totalChunks,
              items: chunkItems,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            })
          );
        }
      }
    }
  }

  // Delete obsolete overflow chunks ONLY for modules included in this sync pass
  existingChunkIds.forEach(oldChunkId => {
    const modPrefix = oldChunkId.split('_c')[0] as BackupModuleId;
    if (targetSet.has(modPrefix) && !activeChunkIds.has(oldChunkId)) {
      const oldRef = doc(firestoreDb, chunksPath, oldChunkId);
      ops.push(b => b.delete(oldRef));
    }
  });

  // Commit in safe Firestore batch sizes (<500 ops)
  const BATCH_LIMIT = 400;
  try {
    for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
      const b = writeBatch(firestoreDb);
      ops.slice(i, i + BATCH_LIMIT).forEach(applyOp => applyOp(b));
      await b.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, modulesPath);
  }

  localStorage.setItem(LAST_SYNC_AT_KEY, syncedAtIso);
  localStorage.setItem(LAST_SYNC_EMAIL_KEY, user.email);
  localStorage.setItem(LAST_RESTORED_UID_KEY, user.uid);
  if (isBrandNewCloudAccount || options?.fullSync) {
    clearDirtyCloudModules();
  } else {
    clearDirtyCloudModules(targetModuleIds);
  }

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
export async function restoreWorkspaceFromCloud(
  user: User,
  options?: { mode?: 'merge' | 'replace' }
): Promise<{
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
    throw new Error('Sign in to recover cloud data.');
  }
  if (!user.emailVerified) {
    throw new Error('Please verify your email link first before restoring from the cloud.');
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

  // Always capture an offline safety snapshot on this device BEFORE applying any cloud state
  await captureOfflineRecoverySnapshot('pre-restore', 'Kabla ya Kurejesha Kutoka Cloud', true);

  const mode = options?.mode || 'merge';
  const modulesPath = `userAccounts/${user.uid}/backupModules`;
  const chunksPath = `userAccounts/${user.uid}/backupChunks`;
  let modsSnap;
  let chunksSnap;
  try {
    modsSnap = await getDocs(query(collection(firestoreDb, modulesPath), limit(25)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, modulesPath);
  }
  try {
    chunksSnap = await getDocs(query(collection(firestoreDb, chunksPath), limit(500)));
  } catch {
    chunksSnap = null;
  }

  const overflowByModule = new Map<BackupModuleId, { chunkIndex: number; items: unknown[] }[]>();
  if (chunksSnap) {
    chunksSnap.forEach(chunkDoc => {
      const c = chunkDoc.data() as { moduleName?: BackupModuleId; chunkIndex?: number; items?: unknown[] };
      if (!c.moduleName || typeof c.chunkIndex !== 'number' || !Array.isArray(c.items)) return;
      const list = overflowByModule.get(c.moduleName) || [];
      list.push({ chunkIndex: c.chunkIndex, items: c.items });
      overflowByModule.set(c.moduleName, list);
    });
  }

  const counts = {
    products: 0,
    invoices: 0,
    customers: 0,
    transactions: 0,
    suppliers: 0,
    branches: 0
  };
  let localAheadDetected = false;

  modsSnap.forEach(docSnap => {
    const modId = docSnap.id as BackupModuleId;
    const data = docSnap.data() as {
      items?: unknown[];
      config?: Record<string, unknown>;
    };
    const storageKey = MODULE_LOCAL_STORAGE_KEY_MAP[modId];
    if (!storageKey) return;

    if (modId === 'profile' && data.config && Object.keys(data.config).length > 0) {
      let existingProf: Record<string, unknown> = {};
      try {
        const rawP = localStorage.getItem(storageKey);
        if (rawP) existingProf = JSON.parse(rawP);
      } catch {
        existingProf = {};
      }
      const remoteName = String(data.config.name || '').trim();
      const localName = String(existingProf.name || '').trim();
      const localIsCustom = Boolean(
        localName && localName !== 'DUKA OS ENTERPRISE' && localName !== 'SMART ERP ENTERPRISE'
      );
      const remoteIsPlaceholder =
        !remoteName || remoteName === 'DUKA OS ENTERPRISE' || remoteName === 'SMART ERP ENTERPRISE';

      const mergedProfile =
        mode === 'merge' && localIsCustom
          ? {
              ...data.config,
              ...existingProf,
              logoUrl: existingProf.logoUrl || data.config.logoUrl
            }
          : data.config;

      const json = JSON.stringify(mergedProfile);
      localStorage.setItem(storageKey, json);
      void vaultPut(storageKey, json);
    } else if (modId === 'license' && data.config && (data.config as unknown as LicenseInfo).key) {
      const cloudLic = data.config as unknown as LicenseInfo;
      const localLic = getActiveLicense();
      const localLicenseDirty = getDirtyCloudModules().includes('license');
      const localIsPaidActive =
        Boolean(localLic.key) &&
        !localLic.isTrial &&
        !localLic.revoked &&
        !isLicenseExpired(localLic);
      const cloudIsPaidActive =
        Boolean(cloudLic.key) &&
        !cloudLic.isTrial &&
        !cloudLic.revoked &&
        !isLicenseExpired(cloudLic);

      if (mode === 'merge' && localLicenseDirty && localIsPaidActive) {
        localAheadDetected = true;
        markDirtyCloudModuleByStorageKey(storageKey);
        return;
      }

      // Never let a cloud Trial / expired / older license downgrade a valid active paid local license
      const sameKey =
        (localLic.key || '').trim().toUpperCase() === (cloudLic.key || '').trim().toUpperCase();
      if (!localIsPaidActive || sameKey || (cloudIsPaidActive && mode === 'replace')) {
        saveActiveLicense(cloudLic);
      } else if (cloudIsPaidActive) {
        const localExp = localLic.expiresAt === 'LIFETIME' ? Number.MAX_SAFE_INTEGER : Date.parse(localLic.expiresAt || '') || 0;
        const cloudExp = cloudLic.expiresAt === 'LIFETIME' ? Number.MAX_SAFE_INTEGER : Date.parse(cloudLic.expiresAt || '') || 0;
        if (cloudExp > localExp) {
          saveActiveLicense(cloudLic);
        } else {
          localAheadDetected = true;
          markDirtyCloudModuleByStorageKey(storageKey);
        }
      } else {
        localAheadDetected = true;
        markDirtyCloudModuleByStorageKey(storageKey);
      }
    } else if (Array.isArray(data.items)) {
      const combinedItems = [...data.items];
      const extraChunks = overflowByModule.get(modId);
      if (extraChunks && extraChunks.length > 0) {
        extraChunks
          .sort((a, b) => a.chunkIndex - b.chunkIndex)
          .forEach(ch => combinedItems.push(...ch.items));
      }
      let existingLocal: any[] = [];
      try {
        const rawLocal = localStorage.getItem(storageKey);
        if (rawLocal) existingLocal = JSON.parse(rawLocal);
      } catch {
        existingLocal = [];
      }
      const finalItems =
        mode === 'merge' && Array.isArray(existingLocal) && existingLocal.length > 0
          ? mergeRecordsById(existingLocal, combinedItems)
          : combinedItems;

      if (mode === 'merge' && finalItems.length > combinedItems.length) {
        localAheadDetected = true;
        markDirtyCloudModuleByStorageKey(storageKey);
      }

      const json = JSON.stringify(finalItems);
      try {
        localStorage.setItem(storageKey, json);
      } catch {
        // Keep full set in IndexedDB vault even if localStorage is constrained
      }
      void vaultPut(storageKey, json);
      if (modId === 'products') counts.products = finalItems.length;
      if (modId === 'invoices') counts.invoices = finalItems.length;
      if (modId === 'customers') counts.customers = finalItems.length;
      if (modId === 'transactions') counts.transactions = finalItems.length;
      if (modId === 'suppliers') counts.suppliers = finalItems.length;
      if (modId === 'branches') counts.branches = finalItems.length;
    }
  });

  localStorage.setItem(LAST_SYNC_AT_KEY, accountSummary.syncedAtClient || new Date().toISOString());
  localStorage.setItem(LAST_SYNC_EMAIL_KEY, accountSummary.email || user.email || '');
  localStorage.setItem(LAST_RESTORED_UID_KEY, user.uid);
  if (!localAheadDetected) {
    clearPendingCloudSync();
  }

  // Capture a clean post-restore offline snapshot so the restored dataset is protected locally too
  await captureOfflineRecoverySnapshot('auto', 'Baada ya Kurejesha Cloud', false);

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

export interface CloudLicenseBindingRecord {
  keyHash: string;
  boundOwnerUid: string;
  boundDeviceId: string;
  boundShopId: string;
  boundShopLabel: string;
  activatedAtClient: string;
}

/**
 * Checks whether an activation key is already bound to another shop/device in Firestore,
 * and binds it atomically to the signed-in owner/device on first use.
 */
export async function claimOrVerifyLicenseBindingOnline(
  rawKey: string,
  shopLabel: string,
  overrideKeyHash?: string
): Promise<{
  allowed: boolean;
  reason?: string;
  boundToAccount?: boolean;
}> {
  const cleanKey = (rawKey || '').trim().toUpperCase();
  if ((!cleanKey && !overrideKeyHash) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { allowed: true, boundToAccount: false };
  }

  const keyHash =
    overrideKeyHash && /^[a-fA-F0-9]{64}$/.test(overrideKeyHash)
      ? overrideKeyHash.toLowerCase()
      : sha256Hex(cleanKey);
  if (!/^[a-fA-F0-9]{64}$/.test(keyHash)) {
    return { allowed: true, boundToAccount: false };
  }

  const bindingPath = `licenseBindings/${keyHash}`;
  const bindingRef = doc(firestoreDb, 'licenseBindings', keyHash);
  const currentUser = firebaseAuth.currentUser;
  const currentDeviceId = getOrCreateDeviceInstallationId();
  const joinedShopId = getJoinedShopMeta()?.shopId || '';
  const cleanLabel = (shopLabel || 'Duka OS Shop').trim().slice(0, 120) || 'Duka OS Shop';

  try {
    const snap = await getDoc(bindingRef);
    if (snap.exists()) {
      const existing = snap.data() as CloudLicenseBindingRecord;
      const sameOwner = Boolean(currentUser?.uid && existing.boundOwnerUid === currentUser.uid);
      const sameDevice = existing.boundDeviceId === currentDeviceId;
      const sameShop = Boolean(joinedShopId && existing.boundShopId && joinedShopId === existing.boundShopId);

      if (!sameOwner && !sameDevice && !sameShop) {
        return {
          allowed: false,
          reason: `This activation key is already locked to another registered business ("${existing.boundShopLabel}"). Each license key works on one shop only.`
        };
      }

      if (sameOwner && joinedShopId && existing.boundShopId !== joinedShopId) {
        await updateDoc(bindingRef, {
          boundShopId: joinedShopId,
          boundShopLabel: cleanLabel,
          updatedAt: serverTimestamp()
        });
      }

      return { allowed: true, boundToAccount: true };
    }

    if (currentUser && currentUser.emailVerified) {
      await setDoc(bindingRef, {
        keyHash,
        boundOwnerUid: currentUser.uid,
        boundDeviceId: currentDeviceId,
        boundShopId: joinedShopId,
        boundShopLabel: cleanLabel,
        activatedAtClient: new Date().toISOString().slice(0, 40),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return { allowed: true, boundToAccount: true };
    }

    return { allowed: true, boundToAccount: false };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, bindingPath);
  }
}

export async function resetLicenseBindingInCloud(params: {
  rawKey?: string;
  keyHash?: string;
}): Promise<boolean> {
  const user = firebaseAuth.currentUser;
  if (!user || !isBootstrappedAdminEmail(user.email)) {
    return false;
  }

  const resolvedKeyHash =
    params.keyHash || (params.rawKey ? sha256Hex(params.rawKey.trim().toUpperCase()) : '');
  if (!resolvedKeyHash || !/^[a-fA-F0-9]{64}$/.test(resolvedKeyHash)) {
    return false;
  }

  const bindingPath = `licenseBindings/${resolvedKeyHash}`;
  try {
    await deleteDoc(doc(firestoreDb, 'licenseBindings', resolvedKeyHash));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, bindingPath);
  }
}

export async function fetchBoundKeyHashesForAdmin(): Promise<Record<string, CloudLicenseBindingRecord>> {
  const user = firebaseAuth.currentUser;
  if (!user || !isBootstrappedAdminEmail(user.email)) {
    return {};
  }

  try {
    const snap = await getDocs(query(collection(firestoreDb, 'licenseBindings'), limit(200)));
    const map: Record<string, CloudLicenseBindingRecord> = {};
    snap.docs.forEach(d => {
      const data = d.data() as CloudLicenseBindingRecord;
      if (data?.keyHash) {
        map[data.keyHash] = data;
      }
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'licenseBindings');
  }
}

/**
 * Fetches the live cloud binding metadata (bound shop name, device ID, activation time)
 * for the terminal's current license token so the customer can see verified pairing details.
 */
export async function fetchLicenseBindingForCurrentLicense(
  rawKey: string,
  overrideKeyHash?: string
): Promise<CloudLicenseBindingRecord | null> {
  const cleanKey = (rawKey || '').trim().toUpperCase();
  if ((!cleanKey && !overrideKeyHash) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return null;
  }
  const resolvedHash =
    overrideKeyHash && /^[a-fA-F0-9]{64}$/.test(overrideKeyHash)
      ? overrideKeyHash.toLowerCase()
      : sha256Hex(cleanKey);
  if (!/^[a-fA-F0-9]{64}$/.test(resolvedHash)) {
    return null;
  }
  try {
    const snap = await getDoc(doc(firestoreDb, 'licenseBindings', resolvedHash));
    if (!snap.exists()) return null;
    return snap.data() as CloudLicenseBindingRecord;
  } catch {
    return null;
  }
}

/**
 * Updates the shop name in Firestore wherever the verified owner's email & token are bound:
 * licenseBindings/{keyHash}, userAccounts/{uid}, registeredUsers/{uid}, and (if admin) issuedLicenses/{id}.
 */
export async function renameBoundShopNameInCloud(
  newShopName: string,
  license: LicenseInfo
): Promise<{ updatedBinding: boolean; updatedAccount: boolean; updatedIssued: boolean }> {
  const result = { updatedBinding: false, updatedAccount: false, updatedIssued: false };
  const user = firebaseAuth.currentUser;
  if (!user || !user.emailVerified || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return result;
  }
  const cleanShop = (newShopName || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  if (cleanShop.length < 2) return result;

  const keyHash =
    license.keyHash && /^[a-fA-F0-9]{64}$/.test(license.keyHash)
      ? license.keyHash.toLowerCase()
      : /^DUKAOS-|^DEVTEK-/i.test((license.key || '').trim())
        ? sha256Hex(license.key.trim().toUpperCase())
        : '';

  const joinedShopId = getJoinedShopMeta()?.shopId || '';

  const tasks: Promise<void>[] = [];

  // 1. Update licenseBindings/{keyHash}.boundShopLabel if bound to this verified owner
  if (keyHash && /^[a-fA-F0-9]{64}$/.test(keyHash)) {
    tasks.push(
      (async () => {
        try {
          const ref = doc(firestoreDb, 'licenseBindings', keyHash);
          const snap = await getDoc(ref);
          if (snap.exists()) {
            const existing = snap.data() as CloudLicenseBindingRecord;
            if (existing.boundOwnerUid === user.uid || isBootstrappedAdminEmail(user.email)) {
              await updateDoc(ref, {
                boundShopId: existing.boundShopId || joinedShopId,
                boundShopLabel: cleanShop,
                updatedAt: serverTimestamp()
              });
              result.updatedBinding = true;
            }
          }
        } catch {
          // Non-fatal; local license & profile already updated
        }
      })()
    );
  }

  // 2. Update userAccounts/{uid}.shopName and registeredUsers/{uid}.shopName
  tasks.push(
    (async () => {
      try {
        const accRef = doc(firestoreDb, 'userAccounts', user.uid);
        const snap = await getDoc(accRef);
        if (snap.exists()) {
          await updateDoc(accRef, {
            shopName: cleanShop,
            updatedAt: serverTimestamp()
          });
          result.updatedAccount = true;
        }
      } catch {
        // Non-fatal
      }
      try {
        await recordUserRegistrationInCloud(user, { shopName: cleanShop });
      } catch {
        // Non-fatal
      }
    })()
  );

  // 3. If bootstrapped admin owns an issuedLicenses entry with matching keyHash/id, sync clientName too
  if (isBootstrappedAdminEmail(user.email) && license.key.startsWith('EMAIL-')) {
    const licId = license.key.replace(/^EMAIL-/, '');
    if (/^[a-zA-Z0-9_\-]{1,128}$/.test(licId)) {
      tasks.push(
        (async () => {
          try {
            const licRef = doc(firestoreDb, 'issuedLicenses', licId);
            const snap = await getDoc(licRef);
            if (snap.exists()) {
              await updateDoc(licRef, {
                clientName: cleanShop,
                updatedAt: serverTimestamp()
              });
              result.updatedIssued = true;
            }
          } catch {
            // Non-fatal
          }
        })()
      );
    }
  }

  await Promise.all(tasks);
  return result;
}

/**
 * Checks Firestore licenseStatuses/{keyHash} and licenseBindings/{keyHash} for the terminal's active license.
 * If revoked by admin or claimed by another unrelated business, locks locally immediately.
 */
export async function verifyLicenseWithCloud(
  rawKey: string,
  overrideKeyHash?: string
): Promise<{
  checked: boolean;
  revoked: boolean;
  changed: boolean;
  bindingConflict?: string;
}> {
  const cleanKey = (rawKey || '').trim().toUpperCase();
  if ((!cleanKey && !overrideKeyHash) || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { checked: false, revoked: false, changed: false };
  }

  const activeLicense = getActiveLicense();
  const resolvedHash =
    overrideKeyHash && /^[a-fA-F0-9]{64}$/.test(overrideKeyHash)
      ? overrideKeyHash.toLowerCase()
      : activeLicense.key.trim().toUpperCase() === cleanKey &&
        activeLicense.keyHash &&
        /^[a-fA-F0-9]{64}$/.test(activeLicense.keyHash)
      ? activeLicense.keyHash.toLowerCase()
      : sha256Hex(cleanKey);

  if (!/^[a-fA-F0-9]{64}$/.test(resolvedHash)) {
    return { checked: false, revoked: false, changed: false };
  }

  if (!activeLicense.isTrial) {
    const bindingCheck = await claimOrVerifyLicenseBindingOnline(
      cleanKey,
      db.getProfile()?.name || activeLicense.clientName || 'Duka OS Shop',
      resolvedHash
    );
    if (!bindingCheck.allowed) {
      applyCloudLicenseStatus({
        rawKey: cleanKey,
        keyHash: resolvedHash,
        revoked: true,
        revokedAt: new Date().toISOString().split('T')[0]
      });
      return {
        checked: true,
        revoked: true,
        changed: true,
        bindingConflict: bindingCheck.reason
      };
    }
  }

  const path = `licenseStatuses/${resolvedHash}`;
  try {
    const snap = await getDoc(doc(firestoreDb, 'licenseStatuses', resolvedHash));
    if (!snap.exists()) {
      return { checked: true, revoked: false, changed: false };
    }
    const statusData = snap.data() as CloudLicenseStatusRecord;
    const changed = applyCloudLicenseStatus({
      rawKey: cleanKey,
      keyHash: resolvedHash,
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
  onRevocationDetected: (revoked: boolean) => void,
  overrideKeyHash?: string
): () => void {
  const cleanKey = (rawKey || '').trim().toUpperCase();
  if (!cleanKey && !overrideKeyHash) return () => {};
  const activeLicense = getActiveLicense();
  const keyHash =
    overrideKeyHash && /^[a-fA-F0-9]{64}$/.test(overrideKeyHash)
      ? overrideKeyHash.toLowerCase()
      : activeLicense.key.trim().toUpperCase() === cleanKey &&
        activeLicense.keyHash &&
        /^[a-fA-F0-9]{64}$/.test(activeLicense.keyHash)
      ? activeLicense.keyHash.toLowerCase()
      : sha256Hex(cleanKey);
  if (!/^[a-fA-F0-9]{64}$/.test(keyHash)) return () => {};

  const path = `licenseStatuses/${keyHash}`;
  return onSnapshot(
    doc(firestoreDb, 'licenseStatuses', keyHash),
    snap => {
      if (!snap.exists()) return;
      const statusData = snap.data() as CloudLicenseStatusRecord;
      const changed = applyCloudLicenseStatus({
        rawKey: cleanKey,
        keyHash,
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

/**
 * Fetches active non-revoked licenses assigned directly to the currently signed-in verified email.
 * Allows seamless one-tap or automatic activation on the customer's Gmail/Email account without
 * exposing raw activation tokens in Firestore.
 */
export async function fetchAssignedLicensesForCurrentUser(): Promise<CloudIssuedLicenseRecord[]> {
  const user = firebaseAuth.currentUser;
  if (!user || !user.email || !user.emailVerified) {
    return [];
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return [];
  }

  const normalizedEmail = user.email.trim().toLowerCase();
  try {
    const q = query(
      collection(firestoreDb, 'issuedLicenses'),
      where('clientEmail', '==', normalizedEmail),
      limit(20)
    );
    const snap = await getDocs(q);
    const records = snap.docs
      .map(d => d.data() as CloudIssuedLicenseRecord)
      .filter(r => r && !r.revoked);

    // Filter out expired records using local end-of-day comparison
    const now = Date.now();
    const active = records.filter(r => {
      if (r.expiresAt === 'LIFETIME') return true;
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((r.expiresAt || '').trim());
      if (!match) return false;
      const endMs = new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        23,
        59,
        59,
        999
      ).getTime();
      return endMs >= now;
    });

    const tierRank: Record<string, number> = { Enterprise: 3, Professional: 2, Starter: 1 };
    active.sort((a, b) => {
      if (a.expiresAt === 'LIFETIME' && b.expiresAt !== 'LIFETIME') return -1;
      if (b.expiresAt === 'LIFETIME' && a.expiresAt !== 'LIFETIME') return 1;
      const expCmp = (b.expiresAt || '').localeCompare(a.expiresAt || '');
      if (expCmp !== 0) return expCmp;
      return (tierRank[b.tier] || 0) - (tierRank[a.tier] || 0);
    });

    return active;
  } catch (error) {
    console.warn('Could not fetch assigned licenses for email:', error);
    return [];
  }
}

export async function fetchAdminCloudDirectory(): Promise<{
  accounts: CloudUserAccountSummary[];
  registeredUsers: CloudRegisteredUserSummary[];
  issuedLicenses: CloudIssuedLicenseRecord[];
}> {
  const user = firebaseAuth.currentUser;
  if (!user || !isBootstrappedAdminEmail(user.email)) {
    return { accounts: [], registeredUsers: [], issuedLicenses: [] };
  }

  let accounts: CloudUserAccountSummary[] = [];
  let registeredUsers: CloudRegisteredUserSummary[] = [];
  let issuedLicenses: CloudIssuedLicenseRecord[] = [];

  try {
    const regSnap = await getDocs(query(collection(firestoreDb, 'registeredUsers'), limit(300)));
    registeredUsers = regSnap.docs.map(d => d.data() as CloudRegisteredUserSummary);
  } catch (error) {
    console.warn('Could not list registeredUsers:', error);
  }

  try {
    const accountsSnap = await getDocs(query(collection(firestoreDb, 'userAccounts'), limit(300)));
    accounts = accountsSnap.docs.map(d => d.data() as CloudUserAccountSummary);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'userAccounts');
  }

  try {
    const licensesSnap = await getDocs(query(collection(firestoreDb, 'issuedLicenses'), limit(300)));
    issuedLicenses = licensesSnap.docs.map(d => d.data() as CloudIssuedLicenseRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'issuedLicenses');
  }

  return { accounts, registeredUsers, issuedLicenses };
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
    throw new Error('Sign in before enabling Multi-Device Shop Sync.');
  }
  if (!user.emailVerified) {
    throw new Error('Please verify your email link first before enabling Multi-Device Shop Sync.');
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
  if (!user || !user.email || !user.emailVerified) return [];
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
    throw new Error('Sign in before joining a shared shop.');
  }
  if (!user.emailVerified) {
    throw new Error('Please verify your email link first before joining a shared shop.');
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
  const noIdItems: any[] = [];
  localArr.forEach(item => {
    if (item && typeof item === 'object' && item.id) {
      byId.set(String(item.id), item);
    } else if (item !== undefined && item !== null) {
      noIdItems.push(item);
    }
  });
  remoteArr.forEach(item => {
    if (item && typeof item === 'object' && item.id) {
      const key = String(item.id);
      const prev = byId.get(key);
      if (!prev) {
        byId.set(key, item);
        return;
      }
      const prevTs = Date.parse(String(prev.updatedAt || prev.createdAt || '')) || 0;
      const itemTs = Date.parse(String(item.updatedAt || item.createdAt || '')) || 0;
      const prevHasImages =
        Array.isArray(prev.images) &&
        prev.images.some((img: unknown) => typeof img === 'string' && img.trim().length > 0);
      const remoteHasImages =
        Array.isArray(item.images) &&
        item.images.some((img: unknown) => typeof img === 'string' && img.trim().length > 0);

      // Keep whichever version is newer by timestamp, preserving images if missing on the winner
      const baseWinner = prevTs > itemTs ? prev : item;
      const fallbackImages = prevHasImages ? prev.images : remoteHasImages ? item.images : undefined;
      if (
        fallbackImages &&
        (!Array.isArray(baseWinner.images) ||
          !baseWinner.images.some((img: unknown) => typeof img === 'string' && img.trim().length > 0))
      ) {
        byId.set(key, { ...baseWinner, images: fallbackImages });
      } else {
        byId.set(key, baseWinner);
      }
    } else if (item !== undefined && item !== null) {
      const serialized = JSON.stringify(item);
      if (!noIdItems.some(n => JSON.stringify(n) === serialized)) {
        noIdItems.push(item);
      }
    }
  });
  return [...Array.from(byId.values()), ...noIdItems];
}

function applyRemoteShopModule(modId: ShopSyncModuleId, data: { items?: unknown[]; config?: Record<string, unknown> }): boolean {
  const storageKey = MODULE_LOCAL_STORAGE_KEY_MAP[modId];
  if (!storageKey) return false;

  if (modId === 'profile') {
    if (data.config && Object.keys(data.config).length > 0) {
      const json = JSON.stringify(data.config);
      localStorage.setItem(storageKey, json);
      void vaultPut(storageKey, json);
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
    const json = JSON.stringify(merged);
    try {
      localStorage.setItem(storageKey, json);
    } catch {
      // Preserved in IndexedDB vault
    }
    void vaultPut(storageKey, json);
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
  if (targetMods.includes('products') || targetMods.includes('profile')) {
    await optimizeStoredImagesForCloudSync();
  }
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
      let sanitizedProducts = sanitizeArrayItems(list, 500);
      if (JSON.stringify(sanitizedProducts).length > 760_000) {
        const compacted = await Promise.all(
          list.slice(-500).map(async prod => {
            if (!Array.isArray(prod.images) || prod.images.length === 0) return prod;
            const tinyThumb = await compressImageDataUrl(prod.images[0] || '', 150, 9500);
            return { ...prod, images: tinyThumb ? [tinyThumb] : [] };
          })
        );
        sanitizedProducts = sanitizeArrayItems(compacted, 500);
      }
      modulePayloads.push({ id: 'products', recordCount: list.length, items: sanitizedProducts, config: {} });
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

// =========================================================================
// PUBLIC QR CUSTOMER STOREFRONT CATALOG (/publicStores/{storeId})
// =========================================================================

export interface PublicStoreItem {
  id: string;
  name: string;
  sku: string;
  category: string;
  unit: string;
  sellingPrice: number;
  wholesalePrice: number;
  minWholesaleQty: number;
  stockQty: number;
  description: string;
  imageUrl?: string;
}

export interface PublicStoreCatalog {
  storeId: string;
  ownerUid: string;
  shopName: string;
  shopCategory: string;
  shopDescription: string;
  shopAddress: string;
  shopRegion: string;
  shopEmail: string;
  shopWebsite: string;
  shopLogoUrl: string;
  contactPhone: string;
  whatsappNumber: string;
  tinNumber: string;
  lipaNamba?: string;
  lipaNetwork?: string;
  lipaAccountName?: string;
  branchId: string;
  branchName: string;
  branchPhone: string;
  branchManager: string;
  published: boolean;
  items: PublicStoreItem[];
  updatedAtClient: string;
}

export interface PublicStoreOrderItem {
  id: string;
  name: string;
  sku: string;
  unit: string;
  quantity: number;
  sellingPrice: number;
  imageUrl?: string;
}

export type PublicOrderStatus =
  | 'Pending'
  | 'Received'
  | 'Confirmed'
  | 'Completed'
  | 'Rejected'
  | 'Cancelled';

export interface PublicStoreOrder {
  id: string;
  orderNumber: string;
  storeId: string;
  ownerUid: string;
  shopName: string;
  branchId: string;
  branchName: string;
  customerName: string;
  customerPhone: string;
  fulfillmentMode: 'pickup' | 'delivery';
  deliveryAddress: string;
  paymentNetwork?: string;
  paymentReference?: string;
  note: string;
  items: PublicStoreOrderItem[];
  totalAmount: number;
  status: PublicOrderStatus;
  sellerComment: string;
  createdAtClient: string;
}

export interface PublicOrderTracker {
  id: string;
  orderNumber: string;
  storeId: string;
  ownerUid: string;
  shopName: string;
  branchName: string;
  status: PublicOrderStatus;
  sellerComment: string;
  paymentNetwork?: string;
  paymentReference?: string;
  itemsCount: number;
  totalAmount: number;
  items?: PublicStoreOrderItem[];
  createdAtClient?: string;
  updatedAtClient: string;
}

const PUBLIC_STORE_ID_KEY = 'SmartERP_PublicStoreId';
const PUBLIC_STORE_BRANCH_MAP_KEY = 'SmartERP_PublicStoreIdsByBranch';

export function computePublicStoreId(ownerUid: string, branchId: string = 'branch-main'): string {
  const cleanUid = (ownerUid || '').trim();
  if (!cleanUid) return '';
  const cleanBranch = (branchId || 'branch-main').trim();
  if (!cleanBranch || cleanBranch === 'branch-main') {
    return cleanUid;
  }
  const safeBranch = cleanBranch.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${cleanUid}__${safeBranch}`.slice(0, 128);
}

export function getSavedPublicStoreId(branchId: string = 'branch-main'): string {
  const uid = firebaseAuth.currentUser?.uid;
  if (uid) {
    return computePublicStoreId(uid, branchId);
  }
  try {
    const rawMap = localStorage.getItem(PUBLIC_STORE_BRANCH_MAP_KEY);
    if (rawMap) {
      const parsed = JSON.parse(rawMap) as Record<string, string>;
      if (parsed && parsed[branchId]) {
        return parsed[branchId];
      }
    }
  } catch {
    // ignore storage errors
  }
  if (!branchId || branchId === 'branch-main') {
    return localStorage.getItem(PUBLIC_STORE_ID_KEY) || '';
  }
  return '';
}

function savePublicStoreIdMapping(branchId: string, storeId: string) {
  try {
    if (!branchId || branchId === 'branch-main') {
      localStorage.setItem(PUBLIC_STORE_ID_KEY, storeId);
    }
    const rawMap = localStorage.getItem(PUBLIC_STORE_BRANCH_MAP_KEY);
    const parsed: Record<string, string> = rawMap ? JSON.parse(rawMap) : {};
    parsed[branchId || 'branch-main'] = storeId;
    localStorage.setItem(PUBLIC_STORE_BRANCH_MAP_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

function getRawProductPrimaryImage(prod: Product): string {
  if (Array.isArray(prod.images)) {
    const valid = prod.images.find(img => typeof img === 'string' && img.trim().length > 0);
    if (valid) return valid.trim();
  }
  const extra = prod as Product & { imageUrl?: string; photoUrl?: string; image?: string };
  for (const candidate of [extra.imageUrl, extra.photoUrl, extra.image]) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return '';
}

export async function publishPublicStoreCatalog(
  currentBranch: string,
  published = true
): Promise<PublicStoreCatalog> {
  const user = firebaseAuth.currentUser;
  if (!user || !user.uid) {
    throw new Error('SIGN_IN_REQUIRED');
  }
  if (!user.emailVerified) {
    throw new Error('EMAIL_VERIFICATION_REQUIRED');
  }

  const branchKey = currentBranch || 'branch-main';
  const ownerUid = user.uid;
  const storeId = computePublicStoreId(ownerUid, branchKey);
  const path = `publicStores/${storeId}`;
  const docRef = doc(firestoreDb, 'publicStores', storeId);
  const profile = db.getProfile();
  const branches = db.getBranches();
  const branchObj = branches.find(b => b.id === branchKey) || branches[0];

  const rawProducts = db.getProducts();
  const getBranchStockQty = (p: Product): number => {
    if (p.branchStock && typeof p.branchStock[branchKey] === 'number') {
      return Math.max(0, Math.round(Number(p.branchStock[branchKey]) || 0));
    }
    return Math.max(0, Math.round(Number(p.quantity) || 0));
  };

  // Prioritize items actually in stock in this branch first, then remaining priced items
  // so scanning any shop's QR code never renders blank when items/prices exist.
  const branchInStock = rawProducts.filter(
    p => p && typeof p.name === 'string' && p.name.trim().length > 0 && getBranchStockQty(p) > 0
  );
  const branchOutOrPriced = rawProducts.filter(
    p =>
      p &&
      typeof p.name === 'string' &&
      p.name.trim().length > 0 &&
      getBranchStockQty(p) <= 0 &&
      Number(p.sellingPrice || 0) > 0
  );
  const allProducts = [...branchInStock, ...branchOutOrPriced].slice(0, 500);

  const dataImageCount = allProducts.filter(p => {
    const raw = getRawProductPrimaryImage(p);
    return raw.startsWith('data:image/') && !raw.startsWith('data:image/svg');
  }).length;

  // Keep total published catalog payload comfortably below Firestore's 1 MiB document limit
  const perImageBudget = Math.max(
    4200,
    Math.min(24000, Math.floor(580000 / Math.max(1, dataImageCount)))
  );
  const targetMaxDim = perImageBudget >= 14000 ? 280 : 180;

  const seenItemIds = new Set<string>();
  let items: PublicStoreItem[] = await Promise.all(
    allProducts.map(async (p, idx) => {
      const rawImg = getRawProductPrimaryImage(p);
      let finalImg = '';
      if (rawImg) {
        if (rawImg.startsWith('data:image/') && !rawImg.startsWith('data:image/svg')) {
          finalImg =
            rawImg.length > perImageBudget
              ? await compressImageDataUrl(rawImg, targetMaxDim, perImageBudget)
              : rawImg;
        } else if (rawImg.length <= 2000) {
          finalImg = rawImg;
        }
      }

      const rawId = String(p.id || p.sku || `item-${idx}`).trim() || `item-${idx}`;
      let safeId = rawId.slice(0, 56);
      if (seenItemIds.has(safeId)) {
        safeId = `${safeId.slice(0, 48)}-${idx}`;
      }
      seenItemIds.add(safeId);

      return {
        id: safeId,
        name: String(p.name || 'Product').trim().slice(0, 120),
        sku: String(p.sku || '').trim().slice(0, 48),
        category: String(p.category || 'General').trim().slice(0, 60),
        unit: String(p.unit || 'pcs').trim().slice(0, 24),
        sellingPrice: Math.max(0, Math.round(Number(p.sellingPrice) || 0)),
        wholesalePrice: Math.max(0, Math.round(Number(p.wholesalePrice || p.sellingPrice) || 0)),
        minWholesaleQty: Math.max(1, Math.round(Number(p.minWholesaleQty) || 5)),
        stockQty: getBranchStockQty(p),
        description: String(p.description || '').trim().slice(0, 160),
        ...(finalImg ? { imageUrl: finalImg } : {})
      };
    })
  );

  // Compress shop logo cleanly within rule max (<= 55,000 chars)
  let shopLogoUrl = '';
  if (typeof profile.logoUrl === 'string' && profile.logoUrl.trim()) {
    const rawLogo = profile.logoUrl.trim();
    if (rawLogo.startsWith('data:image/') && !rawLogo.startsWith('data:image/svg')) {
      shopLogoUrl =
        rawLogo.length > 36000 ? await compressImageDataUrl(rawLogo, 220, 36000) : rawLogo;
    } else if (rawLogo.length <= 2000) {
      shopLogoUrl = rawLogo;
    }
    if (shopLogoUrl.length > 58000) {
      shopLogoUrl = '';
    }
  }

  // Final safety byte-size check before writing to Firestore
  const approxJsonBytes = (arr: PublicStoreItem[]) => {
    try {
      return JSON.stringify(arr).length;
    } catch {
      return 0;
    }
  };
  if (approxJsonBytes(items) > 800000) {
    items = await Promise.all(
      items.map(async it => {
        if (!it.imageUrl || !it.imageUrl.startsWith('data:image/')) return it;
        const extraCompact = await compressImageDataUrl(it.imageUrl, 140, 3500);
        return { ...it, imageUrl: extraCompact };
      })
    );
  }

  const branchSpecificAddress =
    branchObj?.location?.trim() || profile.address?.trim() || '';
  const branchSpecificPhone =
    branchObj?.phone?.trim() || profile.phone?.trim() || '';

  const mutableFields = {
    shopName: (profile.name || 'Duka OS Shop').trim().slice(0, 120) || 'Duka OS Shop',
    shopCategory: (profile.category || 'Retail').trim().slice(0, 80),
    shopDescription: (profile.description || '').trim().slice(0, 300),
    shopAddress: branchSpecificAddress.slice(0, 200),
    shopRegion: (profile.region || '').trim().slice(0, 80),
    shopEmail: (profile.email || '').trim().slice(0, 254),
    shopWebsite: (profile.website || '').trim().slice(0, 200),
    shopLogoUrl,
    contactPhone: branchSpecificPhone.slice(0, 40),
    whatsappNumber: (profile.whatsapp || branchSpecificPhone || '').trim().slice(0, 40),
    tinNumber: (profile.tinNumber || '').trim().slice(0, 40),
    lipaNamba: (profile.lipaNamba || '').trim().slice(0, 60),
    lipaNetwork: (profile.lipaNetwork || '').trim().slice(0, 60),
    lipaAccountName: (profile.lipaAccountName || '').trim().slice(0, 120),
    branchId: branchKey.slice(0, 128),
    branchName: (branchObj?.name || 'Main Branch').trim().slice(0, 120),
    branchPhone: (branchObj?.phone || branchSpecificPhone).trim().slice(0, 40),
    branchManager: (branchObj?.manager || '').trim().slice(0, 120),
    published: Boolean(published),
    items,
    updatedAtClient: new Date().toISOString().slice(0, 40)
  };

  let existingSnap;
  try {
    existingSnap = await getDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (existingSnap && existingSnap.exists()) {
    try {
      await updateDoc(docRef, {
        ...mutableFields,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(docRef, {
        storeId,
        ownerUid,
        ...mutableFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  savePublicStoreIdMapping(branchKey, storeId);
  return {
    storeId,
    ownerUid,
    ...mutableFields
  };
}

export async function fetchPublicStoreCatalog(storeId: string): Promise<PublicStoreCatalog | null> {
  const cleanId = (storeId || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
    return null;
  }
  const path = `publicStores/${cleanId}`;
  try {
    const snap = await getDoc(doc(firestoreDb, 'publicStores', cleanId));
    if (!snap.exists()) return null;
    const data = snap.data() as PublicStoreCatalog;
    if (!data.published) return null;
    return data;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function generatePublicOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `ORD-${y}${m}${d}-${rand}`;
}

export function normalizeOrderTrackerLookupId(raw: string): string {
  let clean = (raw || '').trim().replace(/^#+/, '').replace(/\s+/g, '');
  if (!clean) return '';
  if (/^\d{8}-\d{4}$/.test(clean)) {
    clean = `ORD-${clean}`;
  } else if (/^ORD-\d{8}-\d{4}$/i.test(clean)) {
    clean = clean.toUpperCase();
  }
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(clean)) {
    return '';
  }
  return clean;
}

export async function submitPublicStoreOrder(
  catalog: PublicStoreCatalog,
  input: {
    customerName: string;
    customerPhone: string;
    fulfillmentMode: 'pickup' | 'delivery';
    deliveryAddress: string;
    paymentNetwork?: string;
    paymentReference?: string;
    note?: string;
    items: PublicStoreOrderItem[];
    totalAmount: number;
  }
): Promise<PublicStoreOrder> {
  const orderId = `ord-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const orderNumber = generatePublicOrderNumber();
  const createdAtClient = new Date().toISOString().slice(0, 40);

  const sanitizedItems: PublicStoreOrderItem[] = input.items.slice(0, 100).map((it, idx) => ({
    id: String(it.id || `item-${idx}`).slice(0, 64),
    name: String(it.name || 'Item').slice(0, 120),
    sku: String(it.sku || '').slice(0, 48),
    unit: String(it.unit || 'pcs').slice(0, 24),
    quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
    sellingPrice: Math.max(0, Math.round(Number(it.sellingPrice) || 0)),
    ...(it.imageUrl && it.imageUrl.length <= 28000 ? { imageUrl: it.imageUrl } : {})
  }));

  // Compact zero-PII items summary stored on public tracker for cross-scan order recovery
  const trackerItems: PublicStoreOrderItem[] = sanitizedItems.map(it => ({
    id: it.id,
    name: it.name,
    sku: it.sku,
    unit: it.unit,
    quantity: it.quantity,
    sellingPrice: it.sellingPrice
  }));

  const shopNameClean = (catalog.shopName || 'Duka OS Shop').trim().slice(0, 120) || 'Duka OS Shop';
  const branchNameClean = (catalog.branchName || 'Main Branch').trim().slice(0, 120);
  const totalClean = Math.max(0, Math.round(Number(input.totalAmount) || 0));

  const cleanPhoneRaw = (input.customerPhone || '').trim().slice(0, 40);
  const safeCustomerPhone = cleanPhoneRaw.length >= 3 ? cleanPhoneRaw : `${cleanPhoneRaw}000`.slice(0, 3);
  const cleanPayNetwork = (input.paymentNetwork || '').trim().slice(0, 60);
  const cleanPayRef = (input.paymentReference || '').trim().slice(0, 80);

  const payload: PublicStoreOrder = {
    id: orderId,
    orderNumber,
    storeId: catalog.storeId,
    ownerUid: catalog.ownerUid,
    shopName: shopNameClean,
    branchId: (catalog.branchId || 'branch-main').slice(0, 128),
    branchName: branchNameClean,
    customerName: (input.customerName || 'Customer').trim().slice(0, 120) || 'Customer',
    customerPhone: safeCustomerPhone,
    fulfillmentMode: input.fulfillmentMode,
    deliveryAddress: (input.deliveryAddress || '').trim().slice(0, 240),
    ...(cleanPayNetwork ? { paymentNetwork: cleanPayNetwork } : {}),
    ...(cleanPayRef ? { paymentReference: cleanPayRef } : {}),
    note: (input.note || '').trim().slice(0, 300),
    items: sanitizedItems,
    totalAmount: totalClean,
    status: 'Pending',
    sellerComment: '',
    createdAtClient
  };

  const baseTrackerPayload = {
    orderNumber,
    storeId: catalog.storeId,
    ownerUid: catalog.ownerUid,
    shopName: shopNameClean,
    branchName: branchNameClean,
    status: 'Pending' as PublicOrderStatus,
    sellerComment: '',
    ...(cleanPayNetwork ? { paymentNetwork: cleanPayNetwork } : {}),
    ...(cleanPayRef ? { paymentReference: cleanPayRef } : {}),
    itemsCount: sanitizedItems.length,
    totalAmount: totalClean,
    items: trackerItems,
    createdAtClient,
    updatedAtClient: createdAtClient
  };

  const path = `publicStores/${catalog.storeId}/orders/${orderId}`;
  try {
    const batch = writeBatch(firestoreDb);
    batch.set(doc(firestoreDb, 'publicStores', catalog.storeId, 'orders', orderId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    // Index tracker by both internal orderId AND customer-facing orderNumber (#ORD-...)
    batch.set(doc(firestoreDb, 'publicStores', catalog.storeId, 'orderTrackers', orderId), {
      id: orderId,
      ...baseTrackerPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    batch.set(doc(firestoreDb, 'publicStores', catalog.storeId, 'orderTrackers', orderNumber), {
      id: orderNumber,
      ...baseTrackerPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return payload;
}

export async function fetchPublicStoreOrders(storeId: string): Promise<PublicStoreOrder[]> {
  const cleanId = (storeId || '').trim();
  const user = firebaseAuth.currentUser;
  if (!cleanId || !user || !user.emailVerified) {
    return [];
  }
  const path = `publicStores/${cleanId}/orders`;
  try {
    const snap = await getDocs(
      query(collection(firestoreDb, 'publicStores', cleanId, 'orders'), limit(100))
    );
    const list: PublicStoreOrder[] = [];
    snap.forEach(d => {
      const raw = d.data() as PublicStoreOrder;
      list.push({
        ...raw,
        sellerComment: typeof raw.sellerComment === 'string' ? raw.sellerComment : ''
      });
    });
    list.sort((a, b) => (b.createdAtClient || '').localeCompare(a.createdAtClient || ''));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToPublicStoreOrders(
  storeId: string,
  onOrders: (orders: PublicStoreOrder[]) => void,
  onError?: (errMessage: string) => void
): () => void {
  const cleanId = (storeId || '').trim();
  const user = firebaseAuth.currentUser;
  if (!cleanId || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId) || !user || !user.emailVerified) {
    return () => {};
  }
  const ordersQuery = query(collection(firestoreDb, 'publicStores', cleanId, 'orders'), limit(100));
  return onSnapshot(
    ordersQuery,
    snap => {
      const list: PublicStoreOrder[] = [];
      snap.forEach(d => {
        const raw = d.data() as PublicStoreOrder;
        list.push({
          ...raw,
          sellerComment: typeof raw.sellerComment === 'string' ? raw.sellerComment : ''
        });
      });
      list.sort((a, b) => (b.createdAtClient || '').localeCompare(a.createdAtClient || ''));
      onOrders(list);
    },
    err => {
      if (onError) {
        onError(err?.message || 'Unable to listen for customer orders.');
      } else {
        console.warn('Public store orders subscription warning:', err?.message || err);
      }
    }
  );
}

export async function updatePublicStoreOrderStatus(
  storeId: string,
  orderId: string,
  status: PublicOrderStatus,
  sellerComment: string = '',
  knownOrderNumber: string = ''
): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('EMAIL_VERIFICATION_REQUIRED');
  }
  const cleanComment = (sellerComment || '').trim().slice(0, 300);
  const updatedAtClient = new Date().toISOString().slice(0, 40);
  const path = `publicStores/${storeId}/orders/${orderId}`;
  const orderRef = doc(firestoreDb, 'publicStores', storeId, 'orders', orderId);
  const trackerRef = doc(firestoreDb, 'publicStores', storeId, 'orderTrackers', orderId);

  try {
    const trackerSnap = await getDoc(trackerRef);
    const resolvedOrderNo =
      normalizeOrderTrackerLookupId(knownOrderNumber) ||
      (trackerSnap.exists()
        ? normalizeOrderTrackerLookupId(String((trackerSnap.data() as PublicOrderTracker).orderNumber || ''))
        : '');

    const orderNumTrackerRef =
      resolvedOrderNo && resolvedOrderNo !== orderId
        ? doc(firestoreDb, 'publicStores', storeId, 'orderTrackers', resolvedOrderNo)
        : null;
    const orderNumTrackerSnap = orderNumTrackerRef ? await getDoc(orderNumTrackerRef) : null;

    const batch = writeBatch(firestoreDb);
    batch.update(orderRef, {
      status,
      sellerComment: cleanComment,
      updatedAt: serverTimestamp()
    });
    if (trackerSnap.exists()) {
      batch.update(trackerRef, {
        status,
        sellerComment: cleanComment,
        updatedAtClient,
        updatedAt: serverTimestamp()
      });
    }
    if (orderNumTrackerRef && orderNumTrackerSnap?.exists()) {
      batch.update(orderNumTrackerRef, {
        status,
        sellerComment: cleanComment,
        updatedAtClient,
        updatedAt: serverTimestamp()
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPublicOrderTracker(
  storeId: string,
  idOrOrderNumber: string
): Promise<PublicOrderTracker | null> {
  const cleanStore = (storeId || '').trim();
  const cleanOrder = normalizeOrderTrackerLookupId(idOrOrderNumber);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanStore) || !cleanOrder) {
    return null;
  }
  try {
    const snap = await getDoc(doc(firestoreDb, 'publicStores', cleanStore, 'orderTrackers', cleanOrder));
    if (!snap.exists()) return null;
    return snap.data() as PublicOrderTracker;
  } catch {
    return null;
  }
}

export function subscribeToPublicOrderTracker(
  storeId: string,
  idOrOrderNumber: string,
  onChange: (tracker: PublicOrderTracker) => void
): () => void {
  const cleanStore = (storeId || '').trim();
  const cleanOrder = normalizeOrderTrackerLookupId(idOrOrderNumber);
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanStore) || !cleanOrder) {
    return () => {};
  }
  const trackerRef = doc(firestoreDb, 'publicStores', cleanStore, 'orderTrackers', cleanOrder);
  return onSnapshot(
    trackerRef,
    snap => {
      if (snap.exists()) {
        onChange(snap.data() as PublicOrderTracker);
      }
    },
    err => {
      console.warn('Order tracker snapshot warning:', err?.message || err);
    }
  );
}




