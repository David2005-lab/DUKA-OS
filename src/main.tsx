import { StrictMode, Suspense, lazy, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import PublicStorefront from './components/PublicStorefront.tsx';
import { LanguageCode } from './types';

const LazyApp = lazy(() => import('./App.tsx'));

function getInitialStoreId(): string {
  try {
    return new URLSearchParams(window.location.search).get('store')?.trim() || '';
  } catch {
    return '';
  }
}

function getPreferredLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem('SmartERP_Language');
    if (saved === 'EN' || saved === 'SW') return saved;
  } catch {
    // ignore
  }
  return 'SW';
}

function RootRouter() {
  const [storeId, setStoreId] = useState<string>(() => getInitialStoreId());
  const [lang, setLang] = useState<LanguageCode>(() => getPreferredLanguage());

  if (storeId) {
    return (
      <PublicStorefront
        storeId={storeId}
        language={lang}
        onLanguageChange={nextLang => {
          setLang(nextLang);
          try {
            localStorage.setItem('SmartERP_Language', nextLang);
          } catch {
            // ignore
          }
        }}
        onExitPublicStore={() => {
          try {
            window.history.replaceState({}, '', window.location.pathname || '/');
          } catch {
            // ignore
          }
          setStoreId('');
          void Promise.all([
            import('./utils/pwaInstall.ts'),
            import('./utils/appUpdater.ts').then(m => m.initAppUpdaterServiceWorker()),
            import('./utils/indexedDbVault.ts').then(async m => {
              await Promise.race([
                m.hydrateLocalFromVaultIfNeeded(),
                new Promise(resolve => setTimeout(resolve, 2500))
              ]);
              void m.requestPersistentStorage();
            })
          ]).catch(() => {});
        }}
      />
    );
  }

  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center p-6 text-xs font-semibold">
          Loading Duka OS...
        </div>
      }
    >
      <LazyApp />
    </Suspense>
  );
}

async function bootstrapApp() {
  if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then(regs => Promise.all(regs.map(r => r.unregister())))
      .catch(() => {});
  }

  const isPublicStoreQr = Boolean(getInitialStoreId());

  if (!isPublicStoreQr) {
    await import('./utils/pwaInstall.ts');
    try {
      const vault = await import('./utils/indexedDbVault.ts');
      await Promise.race([
        vault.hydrateLocalFromVaultIfNeeded(),
        new Promise(resolve => setTimeout(resolve, 2500))
      ]);
      void vault.requestPersistentStorage();
    } catch {
      // Non-fatal
    }
    import('./utils/appUpdater.ts')
      .then(m => m.initAppUpdaterServiceWorker())
      .catch(() => {});
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RootRouter />
    </StrictMode>
  );
}

void bootstrapApp();

