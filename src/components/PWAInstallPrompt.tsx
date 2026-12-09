/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Download,
  Smartphone,
  Share,
  X,
  CheckCircle2,
  WifiOff,
  Copy,
  Check,
  ExternalLink,
  AlertTriangle
} from 'lucide-react';
import { usePWAInstall } from '../utils/pwaInstall';
import { db } from '../db';
import { LanguageCode } from '../types';

interface PWAInstallPromptProps {
  language?: LanguageCode;
}

function openInstallHelpModalEvent() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('open-pwa-install-guide'));
  }
}

export const PWAInstallHeaderButton: React.FC<PWAInstallPromptProps> = ({ language }) => {
  const { isInstallable, isInstalled, isIOS, isInAppBrowser, isIOSNonSafari, install } = usePWAInstall();
  const isSw = (language ?? db.getLanguage()) === 'SW';

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        openInstallHelpModalEvent();
      }
      return;
    }
    openInstallHelpModalEvent();
  };

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      className={`px-2.5 py-1 rounded-md border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
        isInstallable
          ? 'bg-blue-600 hover:bg-blue-700 border-blue-700 text-white shadow-2xs'
          : isInAppBrowser || isIOSNonSafari
          ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
          : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
      }`}
      title={
        isSw
          ? isInstallable
            ? 'Weka App ya Duka OS kwenye simu au kompyuta yako itumike offline'
            : isIOS
            ? 'Jinsi ya kuweka Duka OS kwenye skrini ya iPhone/iPad'
            : 'Weka App ya Duka OS kwa matumizi ya haraka na bila mtandao'
          : isInstallable
          ? 'Install Duka OS App on your phone or PC for offline access'
          : isIOS
          ? 'How to Add Duka OS to iPhone/iPad Home Screen'
          : 'Install Duka OS App for offline POS & icon shortcut'
      }
    >
      <Download className={`h-3.5 w-3.5 ${isInstallable ? 'text-white' : 'text-blue-600'}`} />
      <span className="hidden sm:inline">
        {isSw ? (isInstallable ? 'Weka App' : 'Pata App') : isInstallable ? 'Install App' : 'Get App'}
      </span>
    </button>
  );
};

export const PWAInstallBanner: React.FC<PWAInstallPromptProps> = ({ language }) => {
  const { isInstallable, isInstalled, isIOS, isInAppBrowser, isIOSNonSafari, install } = usePWAInstall();
  const isSw = (language ?? db.getLanguage()) === 'SW';
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('DukaOS_InstallBannerDismissed') === '1';
    } catch {
      return false;
    }
  });
  const [copied, setCopied] = useState(false);

  if (isInstalled || dismissed) return null;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      openInstallHelpModalEvent();
    }
  };

  const handleInstallAction = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) openInstallHelpModalEvent();
      return;
    }
    openInstallHelpModalEvent();
  };

  return (
    <div
      className={`rounded-xl border px-4 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-fade-in ${
        isInAppBrowser || isIOSNonSafari
          ? 'bg-amber-50 border-amber-300 text-amber-950'
          : 'bg-blue-50/80 border-blue-200 text-slate-800'
      }`}
    >
      <div className="flex items-start sm:items-center gap-2.5">
        {isInAppBrowser || isIOSNonSafari ? (
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
        ) : (
          <Smartphone className="h-4 w-4 text-blue-600 shrink-0 mt-0.5 sm:mt-0" />
        )}
        <div>
          {isInAppBrowser ? (
            isSw ? (
              <span>
                <strong>Umefungulia Ndani ya WhatsApp / App Nyingine:</strong> Bonyeza menu (<strong>⋮</strong>) juu
                kulia kisha chagua <strong>Open in Chrome</strong> (Android) au <strong>Open in Safari</strong> (iPhone)
                ili uweke App na kulinda data zako za offline.
              </span>
            ) : (
              <span>
                <strong>Opened Inside In-App Browser:</strong> Tap menu (<strong>⋮</strong>) and choose{' '}
                <strong>Open in Chrome</strong> (Android) or <strong>Open in Safari</strong> (iPhone) to install Duka OS properly and protect offline data.
              </span>
            )
          ) : isIOSNonSafari ? (
            isSw ? (
              <span>
                <strong>Weka kwenye iPhone/iPad:</strong> Fungua link hii kwenye <strong>Safari</strong>, bonyeza{' '}
                <strong>Share</strong>, kisha chagua <strong>Add to Home Screen</strong>.
              </span>
            ) : (
              <span>
                <strong>Install on iPhone/iPad:</strong> Open this link in <strong>Safari</strong>, tap{' '}
                <strong>Share</strong>, then select <strong>Add to Home Screen</strong>.
              </span>
            )
          ) : isSw ? (
            <span>
              <strong>Weka App ya Duka OS Kwenye Simu/PC:</strong> Fungua mfumo kama App kamili kwa kasi kubwa, usalama wa
              data, na mauzo ya haraka hata bila mtandao.
            </span>
          ) : (
            <span>
              <strong>Install Duka OS App on Home Screen:</strong> Open Duka OS as a dedicated app for faster startup, safer browser storage, and instant offline POS access.
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {(isInAppBrowser || isIOSNonSafari) && (
          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-amber-300 text-amber-950 font-bold text-[11px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>
              {isSw ? (copied ? 'Imenakiliwa!' : 'Nakili Link') : copied ? 'Link Copied!' : 'Copy Link'}
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleInstallAction()}
          className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          <span>
            {isSw
              ? isInstallable
                ? 'Weka App Sasa'
                : isIOS
                ? 'Jinsi ya Kuweka (iPhone)'
                : 'Mwongozo wa Kuweka App'
              : isInstallable
              ? 'Install App Now'
              : isIOS
              ? 'How to Install (iOS)'
              : 'Install Guide'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            setDismissed(true);
            try {
              sessionStorage.setItem('DukaOS_InstallBannerDismissed', '1');
            } catch {
              // ignore
            }
          }}
          className="px-2 py-1 text-slate-500 hover:text-slate-900 font-bold cursor-pointer"
          title={isSw ? 'Ficha kwa sasa' : 'Hide for this session'}
        >
          ✕
        </button>
      </div>
    </div>
  );
};

export const PWAInstallPrompt: React.FC<PWAInstallPromptProps> = ({ language }) => {
  const { isInstallable, isInstalled, isIOS, isInAppBrowser, isIOSNonSafari, install } = usePWAInstall();
  const isSw = (language ?? db.getLanguage()) === 'SW';
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [installedSuccess, setInstalledSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onOpenGuide = () => setShowHelpModal(true);
    const onInstalled = () => {
      setInstalledSuccess(true);
      setShowHelpModal(false);
      setTimeout(() => setInstalledSuccess(false), 5000);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('open-pwa-install-guide', onOpenGuide);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('open-pwa-install-guide', onOpenGuide);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) {
        setInstalledSuccess(true);
        setShowHelpModal(false);
        setTimeout(() => setInstalledSuccess(false), 5000);
        return;
      }
    }
    setShowHelpModal(true);
  };

  const handleCopyAppUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <>
      {isOffline && (
        <div className="fixed bottom-4 left-4 z-40 px-3 py-1.5 rounded-xl bg-amber-600 text-white text-[11px] font-bold shadow-md flex items-center gap-1.5">
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            {isSw
              ? 'Hali ya Offline — Data Zinahifadhiwa Salama Ndani ya Kifaa'
              : 'Offline Mode — Local Storage & App Shell Cached'}
          </span>
        </div>
      )}

      {installedSuccess && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-xl flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold text-xs">
              {isSw ? 'App ya Duka OS Imewekwa Kikamilifu' : 'Duka OS Installed Successfully'}
            </p>
            <p className="text-[11px] text-emerald-100">
              {isSw ? 'Inapatikana moja kwa moja kwenye skrini ya simu yako' : 'Available on your device home screen'}
            </p>
          </div>
        </div>
      )}

      {!isInstalled && !showHelpModal && (
        <div className="fixed bottom-4 right-4 z-40">
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className={`flex items-center gap-2 px-3.5 py-2 font-semibold text-xs rounded-xl shadow-md transition-colors cursor-pointer border ${
              isInstallable
                ? 'bg-blue-600 hover:bg-blue-700 border-blue-700 text-white'
                : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
            }`}
            title={isSw ? 'Weka App ya Duka OS kwa matumizi ya Offline' : 'Install Duka OS App for Full Offline Use'}
          >
            <Download className={`h-3.5 w-3.5 ${isInstallable ? 'text-white' : 'text-blue-600'}`} />
            <span>
              {isSw ? (isInstallable ? 'Weka App ya Offline' : 'Weka App') : isInstallable ? 'Install Offline App' : 'Install App'}
            </span>
          </button>
        </div>
      )}

      {/* Installation Guide Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white text-slate-900 max-w-md w-full rounded-2xl p-6 shadow-2xl border border-slate-200 space-y-4 relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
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
                <h3 className="font-bold text-sm text-slate-900 leading-tight">
                  {isSw ? 'Weka Duka OS Kwenye Kifaa Chako' : 'Install Duka OS on Your Device'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isSw
                    ? 'Inafanya kazi bila mtandao (Offline) na kufunguka moja kwa moja kwenye skrini'
                    : 'Works offline and launches directly from your home screen'}
                </p>
              </div>
            </div>

            {isInstallable && (
              <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl space-y-2">
                <span className="text-xs font-semibold text-blue-900 block">
                  {isSw ? 'Tayari kuwekwa kwa kubofya mara moja:' : 'Ready for instant 1-click installation:'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleInstallClick()}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Download className="h-4 w-4" />
                  <span>{isSw ? 'Weka App Sasa' : 'Install App Now'}</span>
                </button>
              </div>
            )}

            {(isInAppBrowser || isIOSNonSafari) && (
              <div className="p-3.5 bg-amber-50 border border-amber-300 rounded-xl space-y-2 text-xs text-amber-950">
                <div className="font-bold flex items-center gap-1.5 text-amber-900">
                  <ExternalLink className="h-4 w-4 text-amber-700" />
                  <span>
                    {isSw
                      ? isInAppBrowser
                        ? 'Umefungulia Ndani ya WhatsApp / App Nyingine'
                        : 'Tumia Safari Kwenye iPhone / iPad'
                      : isInAppBrowser
                      ? 'WhatsApp / In-App Browser Detected'
                      : 'Safari Required on iPhone / iPad'}
                  </span>
                </div>
                <p className="leading-relaxed">
                  {isSw
                    ? isInAppBrowser
                      ? 'Link zinazofunguliwa ndani ya WhatsApp/Facebook hazionyeshi kitufe cha Kuweka App. Bonyeza menu (⋮) juu kulia na uchague "Open in Chrome" au "Open in Safari", au nakili link hapa chini:'
                      : 'Kwenye iPhone/iPad, Chrome haiwezi kuweka App kwenye skrini. Nakili link hapa chini kisha ifungue ndani ya Apple Safari:'
                    : isInAppBrowser
                    ? 'Links opened inside WhatsApp/Facebook cannot show the Install button. Tap the 3-dot menu (⋮) at the top right and select "Open in Chrome" or "Open in Safari", or copy the link below:'
                    : 'On iPhone/iPad, Chrome and Edge cannot install Home Screen apps. Copy the link below and open it inside Apple Safari:'}
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={typeof window !== 'undefined' ? window.location.origin : ''}
                    className="flex-1 bg-white border border-amber-200 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-700"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyAppUrl()}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{isSw ? (copiedLink ? 'Imenakiliwa' : 'Nakili') : copiedLink ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            )}

            <div className={`space-y-2 ${isIOS ? 'opacity-80' : ''}`}>
              <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Smartphone className="h-4 w-4 text-emerald-600" />
                <span>{isSw ? 'Kwenye Simu ya Android (Google Chrome)' : 'On Android (Google Chrome)'}</span>
              </h4>
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-1.5 text-xs text-slate-700">
                {isSw ? (
                  <>
                    <p>1. Hakikisha uko ndani ya <strong>Google Chrome</strong> (si browser ya WhatsApp).</p>
                    <p>2. Bonyeza menu ya alama tatu (<strong>⋮</strong>) juu kulia.</p>
                    <p>3. Bonyeza <strong>&ldquo;Install app&rdquo;</strong> au <strong>&ldquo;Add to Home screen&rdquo;</strong>.</p>
                    <p className="text-[11px] text-slate-500 pt-1">
                      Ukiona &ldquo;Create shortcut&rdquo; au ulishawahi kuiweka awali, angalia orodha ya Apps za simu yako kwa jina <strong>DUKA OS</strong>.
                    </p>
                  </>
                ) : (
                  <>
                    <p>1. Make sure you are in <strong>Google Chrome</strong> (not WhatsApp browser).</p>
                    <p>2. Tap the menu (<strong>⋮</strong>) in the top-right corner.</p>
                    <p>3. Tap <strong>&ldquo;Install app&rdquo;</strong> or <strong>&ldquo;Add to Home screen&rdquo;</strong>.</p>
                    <p className="text-[11px] text-slate-500 pt-1">
                      If you only see &ldquo;Create shortcut&rdquo; or already installed it earlier, check your phone&apos;s App Drawer for <strong>DUKA OS</strong>.
                    </p>
                  </>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Share className="h-4 w-4 text-blue-600" />
                <span>{isSw ? 'Kwenye iPhone / iPad (Apple Safari)' : 'On iPhone / iPad (Apple Safari)'}</span>
              </h4>
              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-1.5 text-xs text-slate-700">
                {isSw ? (
                  <>
                    <p>1. Fungua link kwenye <strong>Safari</strong> (bonyeza kitufe cha Share chini).</p>
                    <p>2. Shuka chini na ubonyeze <strong>&ldquo;Add to Home Screen&rdquo;</strong>.</p>
                    <p>3. Bonyeza <strong>&ldquo;Add&rdquo;</strong> juu kulia kukamilisha.</p>
                  </>
                ) : (
                  <>
                    <p>1. Open the link in <strong>Safari</strong> (tap Share icon at bottom).</p>
                    <p>2. Scroll down and tap <strong>&ldquo;Add to Home Screen&rdquo;</strong>.</p>
                    <p>3. Tap <strong>&ldquo;Add&rdquo;</strong> in the top-right corner to finish.</p>
                  </>
                )}
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 text-[11px] text-slate-600">
              {isSw ? (
                <>
                  <strong>Kwenye Kompyuta (Windows / Mac — Chrome au Edge):</strong> Bonyeza alama ya{' '}
                  <strong>Install</strong> kulia kwenye sehemu ya anwani ya tovuti, au menu (⋮) →{' '}
                  <strong>Cast, save, and share → Install page as app</strong>.
                </>
              ) : (
                <>
                  <strong>On Windows / Mac (Chrome or Edge):</strong> Click the <strong>Install icon</strong> on the right side of the address bar, or open browser menu (⋮) → <strong>Cast, save, and share → Install page as app</strong>.
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              className="w-full py-2 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors cursor-pointer"
            >
              {isSw ? 'Funga' : 'Close'}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
export default PWAInstallPrompt;
