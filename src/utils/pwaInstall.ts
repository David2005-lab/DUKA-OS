/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Capture beforeinstallprompt globally before React mounts so it is never missed during async boot
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<() => void>();

function notifyPromptListeners() {
  promptListeners.forEach(fn => fn());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    globalDeferredPrompt = null;
    notifyPromptListeners();
  });
}

export interface InstallEnvironmentInfo {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isInAppBrowser: boolean;
  isIOSNonSafari: boolean;
  install: () => Promise<boolean>;
}

export function usePWAInstall(): InstallEnvironmentInfo {
  const [hasPrompt, setHasPrompt] = useState<boolean>(() => Boolean(globalDeferredPrompt));
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  });

  const ua = typeof window !== 'undefined' ? (window.navigator.userAgent || '').toLowerCase() : '';
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);
  // Detect WhatsApp, Facebook, Instagram, Messenger, TikTok, Snapchat, or Android WebView in-app browsers
  const isInAppBrowser = /whatsapp|fban|fbav|instagram|fb_iab|messenger|musical_ly|bytedance|snapchat|line\/|micromessenger|; wv\)/.test(ua);
  const isIOSNonSafari = isIOS && /crios|fxios|edgios|opios/.test(ua);

  useEffect(() => {
    const syncPrompt = () => setHasPrompt(Boolean(globalDeferredPrompt));
    promptListeners.add(syncPrompt);

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const checkStandalone = () => {
      const standalone =
        mediaQuery.matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      setIsInstalled(standalone);
    };
    checkStandalone();

    const onInstalled = () => {
      globalDeferredPrompt = null;
      setHasPrompt(false);
      setIsInstalled(true);
    };

    mediaQuery.addEventListener?.('change', checkStandalone);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      promptListeners.delete(syncPrompt);
      mediaQuery.removeEventListener?.('change', checkStandalone);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!globalDeferredPrompt) return false;
    try {
      await globalDeferredPrompt.prompt();
      const { outcome } = await globalDeferredPrompt.userChoice;
      globalDeferredPrompt = null;
      setHasPrompt(false);
      if (outcome === 'accepted') {
        setIsInstalled(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  return {
    isInstallable: hasPrompt,
    isInstalled,
    isIOS,
    isAndroid,
    isInAppBrowser,
    isIOSNonSafari,
    install
  };
}
