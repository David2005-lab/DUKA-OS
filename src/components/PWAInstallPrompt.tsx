/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Download, Smartphone, Share, X, CheckCircle2, WifiOff } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAInstallPromptProps {
  language?: 'EN' | 'SW';
}

export const PWAInstallPrompt: React.FC<PWAInstallPromptProps> = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [installedSuccess, setInstalledSuccess] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const isStandaloneMode =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsStandalone(isStandaloneMode);

    if (isStandaloneMode) {
      return () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
      };
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstalledSuccess(true);
      setShowHelpModal(false);
      setDeferredPrompt(null);
      setTimeout(() => setInstalledSuccess(false), 5000);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstalledSuccess(true);
        setTimeout(() => setInstalledSuccess(false), 5000);
      }
      setDeferredPrompt(null);
    } else {
      setShowHelpModal(true);
    }
  };

  return (
    <>
      {isOffline && (
        <div className="fixed bottom-4 left-4 z-40 px-3 py-1.5 rounded-xl bg-amber-600 text-white text-[11px] font-bold shadow-md flex items-center gap-1.5">
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>Offline Mode — Local Storage &amp; App Shell Cached</span>
        </div>
      )}

      {installedSuccess && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold text-xs">Duka OS Installed Successfully</p>
            <p className="text-[11px] text-emerald-100">Available on your device home screen</p>
          </div>
        </div>
      )}

      {!isStandalone && !showHelpModal && (
        <div className="fixed bottom-4 right-4 z-40">
          <button
            type="button"
            onClick={handleInstallClick}
            className="flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-200 text-slate-800 hover:bg-slate-50 font-semibold text-xs rounded-xl shadow-md transition-colors cursor-pointer"
            title="Install Duka OS App for Full Offline Use"
          >
            <Download className="h-3.5 w-3.5 text-blue-600" />
            <span>{deferredPrompt ? 'Install Offline App' : 'Install App'}</span>
          </button>
        </div>
      )}

      {/* Installation Guide Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white text-slate-900 max-w-md w-full rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-5 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowHelpModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold text-xs shrink-0">
                DK
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900 leading-tight">Install Duka OS on Your Device</h3>
                <p className="text-xs text-slate-500 mt-0.5">Step-by-step installation instructions</p>
              </div>
            </div>

            {deferredPrompt && (
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-2">
                <span className="text-xs font-semibold text-blue-900 block">Ready for one-click installation:</span>
                <button
                  onClick={handleInstallClick}
                  className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Download className="h-4 w-4" />
                  <span>Install Now</span>
                </button>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Smartphone className="h-4 w-4 text-emerald-600" />
                <span>On Android (Google Chrome)</span>
              </h4>
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2 text-xs text-slate-700">
                <p>1. Open the browser menu (⋮) in the top-right corner.</p>
                <p>2. Select &ldquo;Install app&rdquo; or &ldquo;Add to Home screen&rdquo;.</p>
                <p>3. Launch Duka OS directly from your home screen with offline support.</p>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Share className="h-4 w-4 text-blue-600" />
                <span>On iPhone / iPad (Safari)</span>
              </h4>
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2 text-xs text-slate-700">
                <p>1. Tap the Share button at the bottom of Safari.</p>
                <p>2. Scroll down and select &ldquo;Add to Home Screen&rdquo;.</p>
                <p>3. Tap &ldquo;Add&rdquo; in the top-right corner to finish.</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              className="w-full py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
};
export default PWAInstallPrompt;
