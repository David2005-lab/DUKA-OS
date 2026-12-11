/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Day-1 Setup Checklist Card (Business Profile, Inventory, Cloud Backup & Mobile App Install)
 * Duka OS Enterprise Suite — Powered by DEV TEK INNOVATION
 */

import React, { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Store,
  Package,
  Cloud,
  Smartphone,
  ArrowRight,
  X,
  Check
} from 'lucide-react';
import { LanguageCode } from '../types';

interface OnboardingChecklistCardProps {
  language: LanguageCode;
  hasBusinessProfile: boolean;
  initialShopName?: string;
  initialPhone?: string;
  initialTin?: string;
  productsCount: number;
  hasCloudBackup: boolean;
  isAppInstalled: boolean;
  onSaveQuickProfile: (shopName: string, phone: string, tin: string) => void;
  onGoToSettings: () => void;
  onGoToInventory: () => void;
  onOpenCloudBackup: () => void;
  onOpenInstallApp: () => void;
  onDismiss: () => void;
}

export const OnboardingChecklistCard: React.FC<OnboardingChecklistCardProps> = ({
  language,
  hasBusinessProfile,
  initialShopName = '',
  initialPhone = '',
  initialTin = '',
  productsCount,
  hasCloudBackup,
  isAppInstalled,
  onSaveQuickProfile,
  onGoToSettings,
  onGoToInventory,
  onOpenCloudBackup,
  onOpenInstallApp,
  onDismiss
}) => {
  const sw = language === 'SW';
  const [showQuickForm, setShowQuickForm] = useState(false);
  const [shopNameInput, setShopNameInput] = useState(
    initialShopName === 'DUKA OS ENTERPRISE' || initialShopName === 'SMART ERP ENTERPRISE'
      ? ''
      : initialShopName
  );
  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [tinInput, setTinInput] = useState(initialTin);
  const [savedToast, setSavedToast] = useState(false);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopNameInput.trim()) return;
    onSaveQuickProfile(shopNameInput.trim(), phoneInput.trim(), tinInput.trim());
    setShowQuickForm(false);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 4000);
  };

  const steps = [
    {
      id: 'profile',
      done: hasBusinessProfile,
      icon: Store,
      title: sw ? 'Weka Taarifa za Duka Lako' : 'Set Your Shop Profile',
      desc: sw
        ? 'Weka jina la duka, namba ya simu/WhatsApp na TIN ili zionekane kwenye risiti.'
        : 'Add your shop name, phone/WhatsApp, and TIN for printed receipts.',
      cta: sw ? 'Jaza Haraka Hapa' : 'Quick Setup',
      onClick: () => setShowQuickForm(prev => !prev)
    },
    {
      id: 'products',
      done: productsCount > 0,
      icon: Package,
      title: sw ? 'Ongeza Bidhaa za Kwanza' : 'Add Your First Products',
      desc: sw
        ? productsCount > 0
          ? `Tayari una bidhaa ${productsCount} kwenye stoki.`
          : 'Ingiza bidhaa zako na bei zake za reja reja na jumla.'
        : productsCount > 0
        ? `You already have ${productsCount} product(s) cataloged.`
        : 'Add inventory items with retail & wholesale pricing.',
      cta: sw ? 'Fungua Stoki' : 'Open Inventory',
      onClick: onGoToInventory
    },
    {
      id: 'cloud',
      done: hasCloudBackup,
      icon: Cloud,
      title: sw ? 'Unganisha Cloud Backup (Ulinzi wa Data)' : 'Connect Cloud Backup (Protect Data)',
      desc: sw
        ? 'Hifadhi data zako kwenye Email & Password ili zisipotee hata simu ikipotea au kufutwa.'
        : 'Sign in with Email & Password so records never vanish if a phone is lost or reset.',
      cta: sw ? 'Unganisha Email Sasa' : 'Connect Email Now',
      onClick: onOpenCloudBackup
    },
    {
      id: 'pwa',
      done: isAppInstalled,
      icon: Smartphone,
      title: sw ? 'Weka App Kwenye Skrini ya Simu/PC' : 'Install App on Phone or PC',
      desc: sw
        ? 'Tumia Duka OS kama App kamili hata bila mtandao (Offline) na ulinde kumbukumbu za kifaa.'
        : 'Launch Duka OS as a standalone offline app from your home screen.',
      cta: sw ? 'Weka App' : 'Install App',
      onClick: onOpenInstallApp
    }
  ];

  const completedCount = steps.filter(s => s.done).length;
  const progressPct = Math.round((completedCount / steps.length) * 100);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-bold text-slate-900">
              {sw ? 'Mwongozo wa Kuanza Haraka (Hatua 4)' : 'Quick Start Setup Checklist'}
            </h2>
            <span className="text-[11px] font-semibold text-emerald-700 tabular-nums">
              {completedCount}/{steps.length} {sw ? 'Zimekamilika' : 'Completed'}
            </span>
          </div>
          <p className="text-xs text-slate-500">
            {sw
              ? 'Kamilisha hatua hizi chache ili duka lako liwe salama na tayari kuuza ndani ya dakika chache.'
              : 'Finish these quick steps so your shop is protected and ready for daily sales.'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="w-28 h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            title={sw ? 'Ficha mwongozo huu' : 'Hide checklist'}
          >
            <X className="h-3.5 w-3.5" />
            <span>{sw ? 'Ficha' : 'Hide'}</span>
          </button>
        </div>
      </div>

      {savedToast && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              {sw
                ? 'Taarifa za duka zimehifadhiwa! Hatua inayofuata: unganisha Email yako ya Backup kulinda data.'
                : 'Shop profile saved! Next step: connect your Cloud Backup email to protect your records.'}
            </span>
          </div>
          {!hasCloudBackup && (
            <button
              type="button"
              onClick={onOpenCloudBackup}
              className="px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] cursor-pointer whitespace-nowrap"
            >
              {sw ? 'Unganisha Email' : 'Connect Email'}
            </button>
          )}
        </div>
      )}

      {showQuickForm && (
        <form
          onSubmit={handleQuickSubmit}
          className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900">
              {sw ? 'Sajili Taarifa za Duka Haraka (Sekunde 15)' : 'Quick Shop Setup (15 Seconds)'}
            </span>
            <button
              type="button"
              onClick={onGoToSettings}
              className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              {sw ? 'Mipangilio Kamili →' : 'Full Settings →'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                {sw ? 'Jina la Duka / Biashara *' : 'Business / Shop Name *'}
              </label>
              <input
                type="text"
                required
                value={shopNameInput}
                onChange={e => setShopNameInput(e.target.value)}
                placeholder={sw ? 'Mf. Juma Electronics' : 'e.g. Juma Electronics'}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                {sw ? 'Simu / WhatsApp ya Duka' : 'Shop Phone / WhatsApp'}
              </label>
              <input
                type="text"
                value={phoneInput}
                onChange={e => setPhoneInput(e.target.value)}
                placeholder="+255 7XX XXX XXX"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                {sw ? 'TIN Number (Hiari)' : 'TIN Number (Optional)'}
              </label>
              <input
                type="text"
                value={tinInput}
                onChange={e => setTinInput(e.target.value)}
                placeholder="123-456-789"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono text-slate-900"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowQuickForm(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 text-xs font-semibold cursor-pointer"
            >
              {sw ? 'Funga' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              {sw ? 'Hifadhi Taarifa za Duka' : 'Save Shop Details'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {steps.map(step => {
          const Icon = step.icon;
          return (
            <div
              key={step.id}
              className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                step.done
                  ? 'bg-emerald-50/50 border-emerald-200'
                  : 'bg-slate-50/70 border-slate-200'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-4 w-4 ${step.done ? 'text-emerald-600' : 'text-slate-600'}`} />
                    <span className="text-xs font-bold text-slate-900">{step.title}</span>
                  </div>
                  {step.done ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  ) : (
                    <Circle className="h-4 w-4 text-slate-300 shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">{step.desc}</p>
              </div>

              {!step.done ? (
                <button
                  type="button"
                  onClick={step.onClick}
                  className="w-full py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span>{step.cta}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              ) : (
                <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{sw ? 'Tayari Imekamilika' : 'Done'}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
