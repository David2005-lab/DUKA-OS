/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const VAULT_DB_NAME = 'DukaOS_SafetyVault_v1';
const VAULT_STORE_NAME = 'kv';
const VAULT_DB_VERSION = 1;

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

const CORE_RECOVERY_KEYS = [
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
  'SmartERP_ActiveLicense_v1',
  'SmartERP_TrustedClockMs_v1',
  'SmartERP_TrustedClockSeal_v1',
  'SmartERP_DeviceInstallId_v1'
];

function isLocalCoreEmpty(): boolean {
  try {
    const checkArrayLen = (key: string): number => {
      const raw = localStorage.getItem(key);
      if (!raw) return 0;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.length : 0;
    };
    return (
      checkArrayLen('SmartERP_Products') === 0 &&
      checkArrayLen('SmartERP_Invoices') === 0 &&
      checkArrayLen('SmartERP_Customers') === 0 &&
      checkArrayLen('SmartERP_Transactions') === 0 &&
      checkArrayLen('SmartERP_Suppliers') === 0
    );
  } catch {
    return true;
  }
}

/**
 * Restores any missing localStorage keys from the persistent IndexedDB safety vault on boot,
 * and backfills IndexedDB if localStorage already holds shop records.
 */
export async function hydrateLocalFromVaultIfNeeded(): Promise<{ recoveredFromVault: boolean; restoredKeysCount: number }> {
  if (typeof window === 'undefined') {
    return { recoveredFromVault: false, restoredKeysCount: 0 };
  }

  try {
    const entries = await vaultGetAllEntries();
    const vaultKeys = Object.keys(entries);

    if (vaultKeys.length === 0) {
      // Backfill existing localStorage data into IndexedDB vault silently
      for (const k of CORE_RECOVERY_KEYS) {
        const val = localStorage.getItem(k);
        if (val) {
          await vaultPut(k, val);
        }
      }
      return { recoveredFromVault: false, restoredKeysCount: 0 };
    }

    let restoredCount = 0;
    const localWasEmpty = isLocalCoreEmpty();

    for (const k of CORE_RECOVERY_KEYS) {
      const vaultVal = entries[k];
      if (!vaultVal) continue;

      const localVal = localStorage.getItem(k);
      if (!localVal || (localWasEmpty && k !== 'SmartERP_DeviceInstallId_v1')) {
        try {
          localStorage.setItem(k, vaultVal);
          restoredCount++;
        } catch {
          // Ignore quota errors during partial recovery
        }
      }
    }

    if (restoredCount > 0) {
      window.dispatchEvent(new CustomEvent('db-update', { detail: { key: 'VAULT_RECOVERY' } }));
    }

    return { recoveredFromVault: localWasEmpty && restoredCount > 0, restoredKeysCount: restoredCount };
  } catch {
    return { recoveredFromVault: false, restoredKeysCount: 0 };
  }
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
