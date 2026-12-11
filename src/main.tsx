import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './utils/pwaInstall.ts';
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

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!refreshing) {
      refreshing = true;
      window.location.reload();
    }
  });
  registerSW({
    immediate: true,
    onRegisterError() {
      // Ignore registration failure in restricted preview sandboxes
    }
  });
}
