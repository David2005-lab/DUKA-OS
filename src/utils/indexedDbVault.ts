/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const VAULT_DB_NAME = 'DukaOS_SafetyVault_v1';
const VAULT_STORE_NAME = 'kv';
const VAULT_DB_VERSION = 1;

const SNAPSHOT_INDEX_KEY = 'DukaOS_OfflineSnapshots_Index_v1';
const SNAPSHOT_ENTRY_PREFIX = 'DukaOS_OfflineSnapshot_';
const LAST_OFFLINE_BACKUP_AT_KEY = 'SmartERP_LastOfflineBackupAt';
const MAX_OFFLINE_SNAPSHOTS = 20;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise(resolve => {
    try {
      const req = window.indexedDB.open(VAULT_DB_NAME, VAULT_DB_VERSION);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains(VAULT_STORE_NAME)) {
          database.createObjectStore(VAULT_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function vaultGet(key: string): Promise<string | null> {
  const database = await openVaultDb();
  if (!database) return null;

  return new Promise(resolve => {
    try {
      const tx = database.transaction(VAULT_STORE_NAME, 'readonly');
      const req = tx.objectStore(VAULT_STORE_NAME).get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function vaultPut(key: string, value: string): Promise<void> {
  const database = await openVaultDb();
  if (!database) return;

  await new Promise<void>(resolve => {
    try {
      const tx = database.transaction(VAULT_STORE_NAME, 'readwrite');
      tx.objectStore(VAULT_STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function vaultDelete(key: string): Promise<void> {
  const database = await openVaultDb();
  if (!database) return;

  await new Promise<void>(resolve => {
    try {
      const tx = database.transaction(VAULT_STORE_NAME, 'readwrite');
      tx.objectStore(VAULT_STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function vaultClear(): Promise<void> {
  const database = await openVaultDb();
  if (!database) return;

  await new Promise<void>(resolve => {
    try {
      const tx = database.transaction(VAULT_STORE_NAME, 'readwrite');
      tx.objectStore(VAULT_STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function vaultGetAllEntries(): Promise<Record<string, string>> {
  const database = await openVaultDb();
  if (!database) return {};

  return new Promise(resolve => {
    try {
      const out: Record<string, string> = {};
      const tx = database.transaction(VAULT_STORE_NAME, 'readonly');
      const store = tx.objectStore(VAULT_STORE_NAME);
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            out[cursor.key] = cursor.value;
          }
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      cursorReq.onerror = () => resolve(out);
    } catch {
      resolve({});
    }
  });
}

export const CORE_RECOVERY_KEYS = [
  'SmartERP_Profile',
  'SmartERP_Branches',
  'SmartERP_Employees',
  'SmartERP_Products',
  'SmartERP_Customers',
  'SmartERP_Suppliers',
  'SmartERP_Invoices',
  'SmartERP_Quotations',
  'SmartERP_Transactions',
  'SmartERP_Purchases',
  'SmartERP_Transfers',
  'SmartERP_Notifications',
  'SmartERP_Audit',
  'SmartERP_QRLogs',
  'SmartERP_PrintLogs',
  'SmartERP_UnlistedSaleAlerts',
  'SmartERP_BackupSettings_v2',
  'SmartERP_LastJsonBackupAt',
  'SmartERP_ActiveOperator',
  'SmartERP_ActiveShift',
  'SmartERP_ActiveLicense_v1',
  'SmartERP_TrustedClockMs_v1',
  'SmartERP_TrustedClockSeal_v1',
  'SmartERP_DeviceInstallId_v1'
] as const;

const ARRAY_DATA_KEYS = new Set<string>([
  'SmartERP_Branches',
  'SmartERP_Employees',
  'SmartERP_Products',
  'SmartERP_Customers',
  'SmartERP_Suppliers',
  'SmartERP_Invoices',
  'SmartERP_Quotations',
  'SmartERP_Transactions',
  'SmartERP_Purchases',
  'SmartERP_Transfers',
  'SmartERP_Notifications',
  'SmartERP_Audit',
  'SmartERP_QRLogs',
  'SmartERP_PrintLogs',
  'SmartERP_UnlistedSaleAlerts'
]);

const SHOP_BUSINESS_KEYS = [
  'SmartERP_Profile',
  'SmartERP_Branches',
  'SmartERP_Employees',
  'SmartERP_Products',
  'SmartERP_Customers',
  'SmartERP_Suppliers',
  'SmartERP_Invoices',
  'SmartERP_Quotations',
  'SmartERP_Transactions',
  'SmartERP_Purchases',
  'SmartERP_Transfers',
  'SmartERP_Notifications',
  'SmartERP_Audit',
  'SmartERP_QRLogs',
  'SmartERP_PrintLogs',
  'SmartERP_UnlistedSaleAlerts',
  'SmartERP_ActiveLicense_v1'
] as const;

export type OfflineSnapshotReason = 'auto' | 'pre-license' | 'pre-restore' | 'manual';

export interface OfflineSnapshotCounts {
  products: number;
  invoices: number;
  customers: number;
  transactions: number;
  suppliers: number;
  branches: number;
}

export interface OfflineSnapshotMeta {
  id: string;
  createdAt: string;
  reason: OfflineSnapshotReason;
  label: string;
  shopName: string;
  licenseTier: string;
  licenseIsTrial: boolean;
  signature: string;
  counts: OfflineSnapshotCounts;
}

interface StoredOfflineSnapshotPayload {
  meta: OfflineSnapshotMeta;
  entries: Record<string, string>;
}

function safeParseArray(raw: string | null | undefined): any[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeParseObj(raw: string | null | undefined): Record<string, any> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function mergeArrayRecordsById(localArr: any[], sourceArr: any[]): any[] {
  const byId = new Map<string, any>();
  const noIdItems: any[] = [];

  localArr.forEach(item => {
    if (item && typeof item === 'object' && item.id) {
      byId.set(String(item.id), item);
    } else if (item !== undefined && item !== null) {
      noIdItems.push(item);
    }
  });

  sourceArr.forEach(item => {
    if (item && typeof item === 'object' && item.id) {
      const id = String(item.id);
      if (!byId.has(id)) {
        byId.set(id, item);
      } else {
        const existing = byId.get(id);
        const existingHasImgs =
          Array.isArray(existing?.images) &&
          existing.images.some((img: unknown) => typeof img === 'string' && img.trim().length > 0);
        const sourceHasImgs =
          Array.isArray(item.images) &&
          item.images.some((img: unknown) => typeof img === 'string' && img.trim().length > 0);
        if (!existingHasImgs && sourceHasImgs) {
          byId.set(id, { ...existing, images: item.images });
        }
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

function computeSnapshotCounts(getter: (k: string) => string | null): OfflineSnapshotCounts {
  return {
    products: safeParseArray(getter('SmartERP_Products')).length,
    invoices: safeParseArray(getter('SmartERP_Invoices')).length,
    customers: safeParseArray(getter('SmartERP_Customers')).length,
    transactions: safeParseArray(getter('SmartERP_Transactions')).length,
    suppliers: safeParseArray(getter('SmartERP_Suppliers')).length,
    branches: safeParseArray(getter('SmartERP_Branches')).length
  };
}

function isSnapshotCountsEmpty(counts: OfflineSnapshotCounts): boolean {
  return (
    counts.products === 0 &&
    counts.invoices === 0 &&
    counts.customers === 0 &&
    counts.transactions === 0 &&
    counts.suppliers === 0
  );
}

function computeWorkspaceSignature(entries: Record<string, string>): string {
  const parts = SHOP_BUSINESS_KEYS.map(k => {
    const val = entries[k] || '';
    return `${k}:${val.length}:${val.slice(0, 64)}:${val.slice(-48)}`;
  });
  return parts.join('|');
}

function isLocalLicenseActivePaid(lic: Record<string, any> | null): boolean {
  if (!lic || !lic.key || lic.isTrial || lic.revoked) return false;
  if (lic.expiresAt === 'LIFETIME') return true;
  if (typeof lic.expiresAtMs === 'number' && Number.isFinite(lic.expiresAtMs)) {
    return lic.expiresAtMs > Date.now();
  }
  const parsed = Date.parse(String(lic.expiresAt || ''));
  return Number.isFinite(parsed) && parsed > Date.now();
}

function isLocalCoreEmpty(): boolean {
  try {
    return (
      safeParseArray(localStorage.getItem('SmartERP_Products')).length === 0 &&
      safeParseArray(localStorage.getItem('SmartERP_Invoices')).length === 0 &&
      safeParseArray(localStorage.getItem('SmartERP_Customers')).length === 0 &&
      safeParseArray(localStorage.getItem('SmartERP_Transactions')).length === 0 &&
      safeParseArray(localStorage.getItem('SmartERP_Suppliers')).length === 0
    );
  } catch {
    return true;
  }
}

export function getLastOfflineBackupAt(): string | null {
  try {
    return localStorage.getItem(LAST_OFFLINE_BACKUP_AT_KEY);
  } catch {
    return null;
  }
}

export async function listOfflineRecoverySnapshots(): Promise<OfflineSnapshotMeta[]> {
  try {
    const raw = await vaultGet(SNAPSHOT_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s): s is OfflineSnapshotMeta => Boolean(s && typeof s.id === 'string' && s.createdAt))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch {
    return [];
  }
}

/**
 * Mirrors all CORE_RECOVERY_KEYS from localStorage into IndexedDB kv store.
 */
export async function syncLocalToVaultNow(): Promise<void> {
  if (typeof window === 'undefined') return;
  for (const k of CORE_RECOVERY_KEYS) {
    try {
      const val = localStorage.getItem(k);
      if (val !== null) {
        await vaultPut(k, val);
      }
    } catch {
      // ignore individual read/write error
    }
  }
}

/**
 * Captures a timestamped rolling recovery point inside IndexedDB.
 * Survives tab closures, license changes, trial expirations, and offline work.
 */
export async function captureOfflineRecoverySnapshot(
  reason: OfflineSnapshotReason,
  label?: string,
  force = false
): Promise<OfflineSnapshotMeta | null> {
  if (typeof window === 'undefined') return null;

  try {
    const entries: Record<string, string> = {};
    for (const k of SHOP_BUSINESS_KEYS) {
      const val = localStorage.getItem(k);
      if (val !== null) {
        entries[k] = val;
      }
    }

    const counts = computeSnapshotCounts(k => entries[k] ?? null);
    if (!force && isSnapshotCountsEmpty(counts)) {
      return null;
    }

    const signature = computeWorkspaceSignature(entries);
    const existingList = await listOfflineRecoverySnapshots();

    // Avoid creating redundant 'auto' snapshots if nothing changed since latest snapshot
    if (reason === 'auto' && !force && existingList.length > 0 && existingList[0].signature === signature) {
      const nowIso = new Date().toISOString();
      try {
        localStorage.setItem(LAST_OFFLINE_BACKUP_AT_KEY, nowIso);
      } catch {
        // ignore
      }
      await syncLocalToVaultNow();
      return existingList[0];
    }

    const prof = safeParseObj(entries['SmartERP_Profile']);
    const lic = safeParseObj(entries['SmartERP_ActiveLicense_v1']);
    const nowIso = new Date().toISOString();
    const id = `snap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const defaultLabels: Record<OfflineSnapshotReason, string> = {
      auto: 'Auto-Backup Offline',
      'pre-license': 'Kabla ya Kubadili Leseni',
      'pre-restore': 'Kabla ya Kurejesha Data',
      manual: 'Hifadhi ya Mkono Offline'
    };

    const meta: OfflineSnapshotMeta = {
      id,
      createdAt: nowIso,
      reason,
      label: label || defaultLabels[reason],
      shopName: (prof?.name && String(prof.name).trim()) || 'DUKA OS ENTERPRISE',
      licenseTier: String(lic?.tier || 'Starter'),
      licenseIsTrial: Boolean(lic?.isTrial),
      signature,
      counts
    };

    const payload: StoredOfflineSnapshotPayload = { meta, entries };
    await vaultPut(`${SNAPSHOT_ENTRY_PREFIX}${id}`, JSON.stringify(payload));
    await syncLocalToVaultNow();

    // Keep rolling window: preserve at least recent pre-license / pre-restore / manual safety points
    const updatedList = [meta, ...existingList];
    const kept: OfflineSnapshotMeta[] = [];
    const autoOverflow: OfflineSnapshotMeta[] = [];

    for (const item of updatedList) {
      if (kept.length < MAX_OFFLINE_SNAPSHOTS) {
        kept.push(item);
      } else {
        autoOverflow.push(item);
      }
    }

    // If any pre-license/pre-restore fell into overflow, try swapping out older 'auto' entries first
    const criticalOverflow = autoOverflow.filter(
      s => s.reason === 'pre-license' || s.reason === 'pre-restore'
    );
    if (criticalOverflow.length > 0) {
      for (const crit of criticalOverflow.slice(0, 4)) {
        const autoIdx = [...kept].reverse().findIndex(k => k.reason === 'auto');
        if (autoIdx !== -1) {
          const realIdx = kept.length - 1 - autoIdx;
          autoOverflow.push(kept[realIdx]);
          kept[realIdx] = crit;
        }
      }
    }

    const keptIds = new Set(kept.map(k => k.id));
    for (const item of updatedList) {
      if (!keptIds.has(item.id)) {
        await vaultDelete(`${SNAPSHOT_ENTRY_PREFIX}${item.id}`);
      }
    }

    await vaultPut(SNAPSHOT_INDEX_KEY, JSON.stringify(kept));
    try {
      localStorage.setItem(LAST_OFFLINE_BACKUP_AT_KEY, nowIso);
    } catch {
      // ignore
    }
    window.dispatchEvent(new CustomEvent('offline-backup-updated', { detail: { meta } }));
    return meta;
  } catch {
    return null;
  }
}

/**
 * Restores a saved offline snapshot into localStorage + IndexedDB vault.
 * Uses non-destructive ID merging by default so newer unsaved local records are never lost.
 */
export async function restoreOfflineRecoverySnapshot(
  snapshotId: string,
  options?: { mode?: 'merge' | 'replace'; includeLicense?: boolean }
): Promise<{ restored: boolean; meta: OfflineSnapshotMeta | null; counts: OfflineSnapshotCounts }> {
  const mode = options?.mode || 'merge';
  const emptyCounts: OfflineSnapshotCounts = {
    products: 0,
    invoices: 0,
    customers: 0,
    transactions: 0,
    suppliers: 0,
    branches: 0
  };

  try {
    const raw = await vaultGet(`${SNAPSHOT_ENTRY_PREFIX}${snapshotId}`);
    if (!raw) {
      return { restored: false, meta: null, counts: emptyCounts };
    }
    const payload = JSON.parse(raw) as StoredOfflineSnapshotPayload;
    if (!payload || !payload.entries) {
      return { restored: false, meta: null, counts: emptyCounts };
    }

    // Capture a pre-restore safety snapshot of the current state first
    await captureOfflineRecoverySnapshot('pre-restore', 'Kabla ya Kurejesha Toleo la Offline', true);

    for (const [k, snapVal] of Object.entries(payload.entries)) {
      if (!snapVal) continue;

      if (k === 'SmartERP_ActiveLicense_v1') {
        if (options?.includeLicense) {
          const currentLic = safeParseObj(localStorage.getItem(k));
          const snapLic = safeParseObj(snapVal);
          // Never downgrade an active non-trial paid license unless snapshot is also valid non-trial
          if (!isLocalLicenseActivePaid(currentLic) || isLocalLicenseActivePaid(snapLic)) {
            try {
              localStorage.removeItem('SmartERP_ActiveLicenseSeal_v1');
              localStorage.setItem(k, snapVal);
            } catch {
              // ignore
            }
            await vaultPut(k, snapVal);
          }
        }
        continue;
      }

      if (k === 'SmartERP_Profile') {
        const currentProf = safeParseObj(localStorage.getItem(k));
        const snapProf = safeParseObj(snapVal);
        if (
          snapProf &&
          (mode === 'replace' ||
            !currentProf ||
            !currentProf.name ||
            currentProf.name === 'DUKA OS ENTERPRISE' ||
            currentProf.name === 'SMART ERP ENTERPRISE')
        ) {
          try {
            localStorage.setItem(k, snapVal);
          } catch {
            // ignore
          }
          await vaultPut(k, snapVal);
        }
        continue;
      }

      if (ARRAY_DATA_KEYS.has(k)) {
        const snapArr = safeParseArray(snapVal);
        const localArr = mode === 'merge' ? safeParseArray(localStorage.getItem(k)) : [];
        const finalArr = localArr.length > 0 ? mergeArrayRecordsById(localArr, snapArr) : snapArr;
        const json = JSON.stringify(finalArr);
        try {
          localStorage.setItem(k, json);
        } catch {
          // ignore
        }
        await vaultPut(k, json);
      }
    }

    const counts = computeSnapshotCounts(key => localStorage.getItem(key));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('db-update', { detail: { key: 'VAULT_RECOVERY' } }));
      window.dispatchEvent(new Event('license-updated'));
      window.dispatchEvent(new Event('storage'));
    }

    return { restored: true, meta: payload.meta, counts };
  } catch {
    return { restored: false, meta: null, counts: emptyCounts };
  }
}

/**
 * Restores any missing or emptied localStorage keys from the persistent IndexedDB safety vault on boot
 * (and falls back to the richest offline snapshot if local business data is completely empty),
 * and backfills IndexedDB if localStorage already holds shop records.
 */
export async function hydrateLocalFromVaultIfNeeded(options?: {
  forceMergeMissing?: boolean;
}): Promise<{ recoveredFromVault: boolean; restoredKeysCount: number }> {
  if (typeof window === 'undefined') {
    return { recoveredFromVault: false, restoredKeysCount: 0 };
  }

  try {
    const entries = await vaultGetAllEntries();
    const vaultKeys = Object.keys(entries);

    if (vaultKeys.length === 0) {
      await syncLocalToVaultNow();
      return { recoveredFromVault: false, restoredKeysCount: 0 };
    }

    let restoredCount = 0;
    const localWasEmpty = isLocalCoreEmpty();

    for (const k of CORE_RECOVERY_KEYS) {
      const vaultVal = entries[k];
      if (!vaultVal) continue;

      const localVal = localStorage.getItem(k);

      if (k === 'SmartERP_ActiveLicense_v1') {
        const localLic = safeParseObj(localVal);
        const vaultLic = safeParseObj(vaultVal);
        // Recover missing license, or replace an expired/trial local placeholder if vault holds an active paid license
        const shouldRecoverLicense =
          !localVal ||
          (!isLocalLicenseActivePaid(localLic) && isLocalLicenseActivePaid(vaultLic));
        if (shouldRecoverLicense) {
          try {
            localStorage.removeItem('SmartERP_ActiveLicenseSeal_v1');
            localStorage.setItem(k, vaultVal);
            restoredCount++;
          } catch {
            // ignore
          }
        }
        continue;
      }

      if (k === 'SmartERP_Profile') {
        const localProf = safeParseObj(localVal);
        const vaultProf = safeParseObj(vaultVal);
        const localIsPlaceholder =
          !localProf ||
          !localProf.name ||
          localProf.name === 'DUKA OS ENTERPRISE' ||
          localProf.name === 'SMART ERP ENTERPRISE';
        const vaultIsReal =
          Boolean(vaultProf?.name) &&
          vaultProf?.name !== 'DUKA OS ENTERPRISE' &&
          vaultProf?.name !== 'SMART ERP ENTERPRISE';
        if (!localVal || (localIsPlaceholder && vaultIsReal)) {
          try {
            localStorage.setItem(k, vaultVal);
            restoredCount++;
          } catch {
            // ignore
          }
        }
        continue;
      }

      if (ARRAY_DATA_KEYS.has(k)) {
        const localArr = safeParseArray(localVal);
        const vaultArr = safeParseArray(vaultVal);
        if (vaultArr.length > 0 && (localArr.length === 0 || (options?.forceMergeMissing && vaultArr.length > localArr.length))) {
          const merged = localArr.length > 0 ? mergeArrayRecordsById(localArr, vaultArr) : vaultArr;
          try {
            localStorage.setItem(k, JSON.stringify(merged));
            restoredCount++;
          } catch {
            // ignore
          }
        }
        continue;
      }

      if (!localVal || (localWasEmpty && k !== 'SmartERP_DeviceInstallId_v1')) {
        try {
          localStorage.setItem(k, vaultVal);
          restoredCount++;
        } catch {
          // Ignore quota errors during partial recovery
        }
      }
    }

    // Fallback: if local business core is STILL empty (or deep scan requested), scan saved offline snapshots for the richest non-empty snapshot
    if (isLocalCoreEmpty() || options?.forceMergeMissing) {
      const snaps = await listOfflineRecoverySnapshots();
      const nonEmptySnaps = snaps
        .filter(s => !isSnapshotCountsEmpty(s.counts))
        .sort((a, b) => {
          const scoreA = a.counts.products + a.counts.invoices * 2 + a.counts.transactions + a.counts.customers;
          const scoreB = b.counts.products + b.counts.invoices * 2 + b.counts.transactions + b.counts.customers;
          return scoreB - scoreA;
        });

      const bestSnap = nonEmptySnaps[0];
      if (bestSnap) {
        const rawSnap = entries[`${SNAPSHOT_ENTRY_PREFIX}${bestSnap.id}`];
        if (rawSnap) {
          try {
            const parsedSnap = JSON.parse(rawSnap) as StoredOfflineSnapshotPayload;
            for (const [k, sVal] of Object.entries(parsedSnap.entries || {})) {
              if (!sVal || k === 'SmartERP_ActiveLicense_v1') continue;
              if (ARRAY_DATA_KEYS.has(k)) {
                const localArr = safeParseArray(localStorage.getItem(k));
                const snapArr = safeParseArray(sVal);
                if (snapArr.length > 0 && (localArr.length === 0 || options?.forceMergeMissing)) {
                  const merged = localArr.length > 0 ? mergeArrayRecordsById(localArr, snapArr) : snapArr;
                  if (merged.length > localArr.length) {
                    localStorage.setItem(k, JSON.stringify(merged));
                    restoredCount++;
                  }
                }
              }
            }
          } catch {
            // ignore corrupted snapshot
          }
        }
      }
    }

    if (restoredCount > 0) {
      window.dispatchEvent(new CustomEvent('db-update', { detail: { key: 'VAULT_RECOVERY' } }));
      window.dispatchEvent(new Event('license-updated'));
    }

    return { recoveredFromVault: localWasEmpty && restoredCount > 0, restoredKeysCount: restoredCount };
  } catch {
    return { recoveredFromVault: false, restoredKeysCount: 0 };
  }
}

/**
 * Performs a deep scan across the IndexedDB kv store AND all rolling snapshots to merge back
 * any lost records without erasing existing records on this device.
 */
export async function deepScanAndRecoverLocalDevice(): Promise<{
  restoredModules: number;
  counts: OfflineSnapshotCounts;
}> {
  const res = await hydrateLocalFromVaultIfNeeded({ forceMergeMissing: true });
  const counts = computeSnapshotCounts(k => localStorage.getItem(k));
  return { restoredModules: res.restoredKeysCount, counts };
}

/**
 * Requests persistent browser storage so OS disk pressure does not evict Duka OS data.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    const already = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/**
 * Heuristic check for Private / Incognito browsing sessions where closing the tab wipes all local data.
 */
export async function detectPrivateBrowsingRisk(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      // Chrome / Edge / Brave Incognito typically caps quota dramatically (~120MB–350MB or <10% of normal)
      if (typeof est.quota === 'number' && est.quota > 0 && est.quota < 400 * 1024 * 1024) {
        return true;
      }
    }
    // Safari / Firefox fallback check: IndexedDB often disabled or fails persistence test
    if (!('indexedDB' in window)) return true;
  } catch {
    return false;
  }
  return false;
}

export async function getLocalStorageUsageSummary(): Promise<{
  usedBytes: number;
  quotaBytes: number | null;
  percentUsed: number | null;
}> {
  let localApprox = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const v = localStorage.getItem(k) || '';
      localApprox += (k.length + v.length) * 2;
    }
  } catch {
    // ignore
  }

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      const used = Math.max(localApprox, est.usage || 0);
      const quota = est.quota || null;
      return {
        usedBytes: used,
        quotaBytes: quota,
        percentUsed: quota ? Math.min(100, Math.round((used / quota) * 100)) : null
      };
    } catch {
      // ignore
    }
  }

  return { usedBytes: localApprox, quotaBytes: null, percentUsed: null };
}
