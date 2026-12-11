import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './utils/pwaInstall.ts';
import { initAppUpdaterServiceWorker } from './utils/appUpdater.ts';
import { hydrateLocalFromVaultIfNeeded, requestPersistentStorage } from './utils/indexedDbVault.ts';
import App from './App.tsx';
import './index.css';

async function bootstrapApp() {
  try {
    await Promise.race([
      hydrateLocalFromVaultIfNeeded(),
      new Promise(resolve => setTimeout(resolve, 2500))
    ]);
  } catch {
    // Non-fatal
  }
  void requestPersistentStorage();

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

void bootstrapApp();
initAppUpdaterServiceWorker();
