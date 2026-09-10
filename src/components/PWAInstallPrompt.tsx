/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Download, 
  Smartphone, 
  Share, 
  PlusSquare, 
  X, 
  CheckCircle2, 
  Sparkles, 
  Monitor, 
  Layers, 
  WifiOff, 
  Check,
  ChevronRight
} from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAInstallPromptProps {
  language?: 'EN' | 'SW';
}

export const PWAInstallPrompt: React.FC<PWAInstallPromptProps> = ({ language = 'EN' }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [installedSuccess, setInstalledSuccess] = useState(false);

  const isSW = language === 'SW';

  useEffect(() => {
    // Check if already running in standalone app mode
    const isStandaloneMode = 
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    
    setIsStandalone(isStandaloneMode);

    if (isStandaloneMode) {
      return;
    }

    // Detect Device Types
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent) || 
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    const isAndroidDevice = /android/.test(userAgent);

    setIsIOS(isIosDevice);
    setIsAndroid(isAndroidDevice);

    // Default: show prompt automatically on mobile or after a small delay
    const lastDismissed = localStorage.getItem('SmartERP_PWA_Dismissed');
    const dismissedTime = lastDismissed ? parseInt(lastDismissed, 10) : 0;
    const isRecent = Date.now() - dismissedTime < 24 * 60 * 60 * 1000;

    if (!isRecent) {
      const timer = setTimeout(() => {
        setShowPrompt(true);
      }, 1800);
      return () => clearTimeout(timer);
    }

    // Listen for beforeinstallprompt on Chrome/Android/Edge
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowPrompt(true);
    };

    const handleAppInstalled = () => {
      setInstalledSuccess(true);
      setShowPrompt(false);
      setShowHelpModal(false);
      setDeferredPrompt(null);
      setTimeout(() => setInstalledSuccess(false), 5000);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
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
        setShowPrompt(false);
        setTimeout(() => setInstalledSuccess(false), 5000);
      }
      setDeferredPrompt(null);
    } else {
      setShowHelpModal(true);
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    localStorage.setItem('SmartERP_PWA_Dismissed', Date.now().toString());
  };

  if (isStandalone) {
    return null;
  }

  return (
    <>
      {/* Toast notification when app install completes */}
      {installedSuccess && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce">
          <CheckCircle2 className="h-6 w-6 shrink-0" />
          <div>
            <p className="font-bold text-xs">
              {isSW ? 'Hongera! DUKA OS Imesakinishwa' : 'DUKA OS Installed Successfully!'}
            </p>
            <p className="text-[10px] text-emerald-100">
              {isSW ? 'Inapatikana sasa kwenye skrini yako ya nyumbani' : 'Available on your device home screen now'}
            </p>
          </div>
        </div>
      )}

      {/* Persistent Floating Install Pill Button (When main banner is dismissed or on desktop) */}
      {!showPrompt && !showHelpModal && (
        <div className="fixed bottom-4 right-4 z-40">
          <button
            onClick={() => setShowHelpModal(true)}
            className="flex items-center gap-2 px-3.5 py-2.5 bg-white border border-blue-200 text-blue-700 hover:bg-blue-50 font-bold text-xs rounded-full shadow-lg hover:shadow-xl transition-all hover:scale-105 active:scale-95 cursor-pointer group"
            title={isSW ? 'Sakinisha DUKA OS kwenye Android / Simu' : 'Install DUKA OS on Android / Phone'}
          >
            <div className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Download className="h-3.5 w-3.5" />
            </div>
            <span className="leading-none tracking-tight">
              {isSW ? 'Sakinisha DUKA OS' : 'Install DUKA OS'}
            </span>
            <span className="text-[9px] font-black uppercase bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded-full">
              PWA
            </span>
          </button>
        </div>
      )}

      {/* Floating PWA Install Banner / Notification - Executive Pure White */}
      {showPrompt && !showHelpModal && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-50 animate-slide-up">
          <div className="bg-white text-slate-900 p-4 sm:p-5 rounded-2xl shadow-2xl border border-slate-200/90 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="relative shrink-0">
                  <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-sm shadow-md ring-2 ring-blue-100">
                    DK
                  </div>
                  <span className="absolute -top-1 -right-1 flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-600"></span>
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="font-extrabold text-sm text-slate-900 tracking-tight">DUKA OS App</h4>
                    <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                      ANDROID / IOS
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 font-medium leading-snug mt-0.5">
                    {isSW 
                      ? 'Sakinisha kwenye simu au kompyuta kwa matumizi ya haraka na ufanye kazi bila mtandao (Offline)'
                      : 'Install on Android, iOS, or PC for fast offline access & home screen launch'}
                  </p>
                </div>
              </div>
              <button 
                onClick={handleDismiss}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
                aria-label="Close prompt"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quick Benefits Bullet Points */}
            <div className="grid grid-cols-3 gap-2 py-1.5 px-2 rounded-xl bg-slate-50 border border-slate-100 text-[10px] text-slate-700 font-semibold">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                <span>{isSW ? 'Bure & Haraka' : 'Fast & Free'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                <span>{isSW ? 'Kwenye Simu' : 'Home Screen'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <WifiOff className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>{isSW ? 'Bila Intaneti' : 'Offline Ready'}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-1 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowHelpModal(true)}
                className="text-xs font-bold text-blue-600 hover:underline cursor-pointer flex items-center gap-1"
              >
                <span>{isSW ? 'Jinsi ya Kuitumia' : 'Android / iOS Guide'}</span>
                <ChevronRight className="h-3 w-3" />
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                >
                  {isSW ? 'Baadaye' : 'Later'}
                </button>
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="px-4 py-2 text-xs font-black bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-md hover:shadow-lg flex items-center gap-2 transition-all cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isSW ? 'Sakinisha DUKA OS' : 'Install DUKA OS'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Comprehensive Android & iOS Installation Guide Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white text-slate-900 max-w-md w-full rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-5 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowHelpModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black text-sm shadow-md shrink-0">
                DK
              </div>
              <div>
                <h3 className="font-extrabold text-base text-slate-900 leading-tight">
                  {isSW ? 'Kutumia DUKA OS Kwenye Android & iOS' : 'Using DUKA OS on Mobile'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isSW ? 'Mwongozo wa kusakinisha kama App ya kawaida' : 'Step-by-step PWA install instructions'}
                </p>
              </div>
            </div>

            {/* Direct prompt trigger button if available */}
            {deferredPrompt && (
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-2">
                <span className="text-xs font-bold text-blue-900 block">
                  {isSW ? 'Kivinjari kiko tayari kwa usakinishaji wa haraka:' : 'Ready for 1-click install:'}
                </span>
                <button
                  onClick={handleInstallClick}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-lg shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
                >
                  <Download className="h-4 w-4" />
                  <span>{isSW ? 'Bofya Hapa Kusakinisha Sasa' : 'Click to Install Now'}</span>
                </button>
              </div>
            )}

            {/* Android Guide */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-black uppercase tracking-wider text-emerald-700 flex items-center gap-1.5">
                <Smartphone className="h-4 w-4 text-emerald-600" />
                <span>{isSW ? 'Kwenye Simu za Android (Google Chrome)' : 'On Android Devices (Google Chrome)'}</span>
              </h4>
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2.5 text-xs text-slate-700">
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">1</span>
                  <span>
                    {isSW 
                      ? 'Fungua kivinjari cha Google Chrome kisha gusa alama ya nukta tatu (⋮) iliyo kona ya juu kulia.' 
                      : 'Open Google Chrome and tap the three dots (⋮) menu in the top-right corner.'}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">2</span>
                  <span>
                    {isSW 
                      ? 'Chagua "Sakinisha Programu" au "Ongeza kwenye Skrini ya Nyumbani" (Install app / Add to Home screen).' 
                      : 'Select "Install app" or "Add to Home screen".'}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">3</span>
                  <span>
                    {isSW 
                      ? 'Icon ya DUKA OS itaonekana kwenye skrini ya simu yako kama application ya kawaida ya Android bila intaneti!' 
                      : 'DUKA OS icon will appear on your phone home screen, launching full-screen with offline support!'}
                  </span>
                </div>
              </div>
            </div>

            {/* iPhone / iOS Guide */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-black uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
                <Share className="h-4 w-4 text-blue-600" />
                <span>{isSW ? 'Kwenye iPhone / iPad (Safari)' : 'On iPhone / iPad (Safari)'}</span>
              </h4>
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2.5 text-xs text-slate-700">
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-800 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">1</span>
                  <span>
                    {isSW 
                      ? 'Gusa kitufe cha Kushiriki (Share icon na mshale wa kwenda juu) chini ya kioo cha Safari.' 
                      : 'Tap the Share icon (square with upward arrow) at the bottom of Safari.'}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-800 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">2</span>
                  <span>
                    {isSW 
                      ? 'Shuka chini kidogo na uchague "Add to Home Screen" (+ Ongeza kwenye Skrini ya Nyumbani).' 
                      : 'Scroll down and tap "Add to Home Screen".'}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-800 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">3</span>
                  <span>
                    {isSW 
                      ? 'Gusa "Add" kona ya juu kulia kukamilisha.' 
                      : 'Tap "Add" in the top-right corner to complete.'}
                  </span>
                </div>
              </div>
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              className="w-full py-2.5 text-xs font-black bg-slate-900 hover:bg-slate-800 text-white rounded-xl transition-colors cursor-pointer"
            >
              {isSW ? 'Nimeelewa, Funga' : 'Got It, Close'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
export default PWAInstallPrompt;
