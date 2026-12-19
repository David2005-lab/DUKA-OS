/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Automatic & Manual App Update Engine
 * Detects new server deployments and Service Worker updates for all online clients.
 */

export interface AppUpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  builtAt?: string;
  checkedAt: string;
  offline?: boolean;
  source?: 'service-worker' | 'server-version';
}

export const CURRENT_APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__
    ? __APP_VERSION__
    : 'dev-build';

let swRegistration: ServiceWorkerRegistration | null = null;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swInitialized = false;
let swUpdateWaiting = false;
let devBaselineServerVersion: string | null = null;
let reloadingForUpdate = false;

const listeners = new Set<(info: AppUpdateInfo) => void>();

function notifyListeners(info: AppUpdateInfo) {
  listeners.forEach(fn => {
    try {
      fn(info);
    } catch {
      // ignore listener errors
    }
  });
}

async function fetchRemoteVersionPayload(): Promise<{ version: string; builtAt?: string } | null> {
  const endpoints = [`/api/version?t=${Date.now()}`, `/version.json?t=${Date.now()}`];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache'
        }
      });
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) continue;
      const data = await res.json();
      if (data && typeof data.version === 'string' && data.version.trim()) {
        return {
          version: data.version.trim(),
          builtAt: typeof data.builtAt === 'string' ? data.builtAt : undefined
        };
      }
    } catch {
      // try next endpoint
    }
  }
  return null;
}

export function initAppUpdaterServiceWorker() {
  if (swInitialized || typeof window === 'undefined') return;
  swInitialized = true;

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!reloadingForUpdate) {
        reloadingForUpdate = true;
        window.location.reload();
      }
    });

    void import('virtual:pwa-register')
      .then(({ registerSW }) => {
        updateSWFn = registerSW({
          immediate: true,
          onNeedRefresh() {
            swUpdateWaiting = true;
            notifyListeners({
              hasUpdate: true,
              currentVersion: CURRENT_APP_VERSION,
              latestVersion: 'new-sw-ready',
              checkedAt: new Date().toISOString(),
              source: 'service-worker'
            });
          },
          onRegisteredSW(_swUrl, registration) {
            swRegistration = registration || null;
            if (registration?.waiting) {
              swUpdateWaiting = true;
              notifyListeners({
                hasUpdate: true,
                currentVersion: CURRENT_APP_VERSION,
                latestVersion: 'new-sw-ready',
                checkedAt: new Date().toISOString(),
                source: 'service-worker'
              });
            }
            if (registration) {
              registration.addEventListener('updatefound', () => {
                const installing = registration.installing;
                if (!installing) return;
                installing.addEventListener('statechange', () => {
                  if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                    swUpdateWaiting = true;
                    notifyListeners({
                      hasUpdate: true,
                      currentVersion: CURRENT_APP_VERSION,
                      latestVersion: 'new-sw-ready',
                      checkedAt: new Date().toISOString(),
                      source: 'service-worker'
                    });
                  }
                });
              });
            }
          },
          onRegisterError() {
            // Ignore registration errors in restricted preview sandboxes
          }
        });
      })
      .catch(() => {
        // Non-fatal
      });
  }
}

export async function checkForAppUpdateManually(): Promise<AppUpdateInfo> {
  const checkedAt = new Date().toISOString();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      hasUpdate: swUpdateWaiting,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion: CURRENT_APP_VERSION,
      checkedAt,
      offline: true
    };
  }

  // 1. Trigger browser Service Worker check if registered
  if (swRegistration) {
    try {
      await swRegistration.update();
      if (swRegistration.waiting) {
        swUpdateWaiting = true;
      }
    } catch {
      // ignore SW update check failures offline/sandbox
    }
  }

  // 2. Check live uncached server build version
  const remote = await fetchRemoteVersionPayload();
  if (remote) {
    if (import.meta.env.DEV) {
      if (!devBaselineServerVersion) {
        devBaselineServerVersion = remote.version;
      }
      const devChanged = remote.version !== devBaselineServerVersion || swUpdateWaiting;
      const result: AppUpdateInfo = {
        hasUpdate: devChanged,
        currentVersion: devBaselineServerVersion,
        latestVersion: remote.version,
        builtAt: remote.builtAt,
        checkedAt,
        source: swUpdateWaiting ? 'service-worker' : 'server-version'
      };
      if (devChanged) notifyListeners(result);
      return result;
    }

    const serverChanged = remote.version !== CURRENT_APP_VERSION || swUpdateWaiting;
    const result: AppUpdateInfo = {
      hasUpdate: serverChanged,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion: remote.version,
      builtAt: remote.builtAt,
      checkedAt,
      source: swUpdateWaiting ? 'service-worker' : 'server-version'
    };
    if (serverChanged) notifyListeners(result);
    return result;
  }

  if (swUpdateWaiting) {
    const swOnly: AppUpdateInfo = {
      hasUpdate: true,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion: 'new-sw-ready',
      checkedAt,
      source: 'service-worker'
    };
    notifyListeners(swOnly);
    return swOnly;
  }

  return {
    hasUpdate: false,
    currentVersion: CURRENT_APP_VERSION,
    latestVersion: CURRENT_APP_VERSION,
    checkedAt
  };
}

export function startUpdateMonitor(onUpdateAvailable: (info: AppUpdateInfo) => void): () => void {
  initAppUpdaterServiceWorker();
  listeners.add(onUpdateAvailable);

  const initialTimer = window.setTimeout(() => {
    void checkForAppUpdateManually();
  }, 4500);

  const periodicTimer = window.setInterval(() => {
    void checkForAppUpdateManually();
  }, 180_000);

  const onVisibilityOrFocus = () => {
    if (document.visibilityState === 'visible') {
      void checkForAppUpdateManually();
    }
  };

  const onOnline = () => {
    void checkForAppUpdateManually();
  };

  document.addEventListener('visibilitychange', onVisibilityOrFocus);
  window.addEventListener('focus', onVisibilityOrFocus);
  window.addEventListener('online', onOnline);

  return () => {
    listeners.delete(onUpdateAvailable);
    window.clearTimeout(initialTimer);
    window.clearInterval(periodicTimer);
    document.removeEventListener('visibilitychange', onVisibilityOrFocus);
    window.removeEventListener('focus', onVisibilityOrFocus);
    window.removeEventListener('online', onOnline);
  };
}

export async function applyAppUpdateNow(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    sessionStorage.setItem('DukaOS_JustUpdatedAt', new Date().toISOString());
  } catch {
    // ignore storage errors
  }

  try {
    if ('caches' in window) {
      const cacheNames = await window.caches.keys();
      await Promise.all(
        cacheNames
          .filter(name => !name.includes('google-fonts'))
          .map(name => window.caches.delete(name))
      );
    }
  } catch {
    // ignore cache clear errors
  }

  try {
    if (swRegistration?.waiting) {
      swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    if (updateSWFn) {
      reloadingForUpdate = true;
      await updateSWFn(true);
      return;
    }
  } catch {
    // fallback to forced reload
  }

  reloadingForUpdate = true;
  window.location.reload();
}
