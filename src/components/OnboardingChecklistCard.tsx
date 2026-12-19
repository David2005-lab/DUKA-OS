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
      title: sw ? 'Weka Taarifa za Duka Lako' : 'Set Business Details',
      desc: sw
        ? 'Weka jina la duka, namba ya simu/WhatsApp na TIN ili zionekane kwenye risiti.'
        : 'Add your shop name, phone/WhatsApp and TIN so they appear on receipts.',
      cta: sw ? 'Jaza Haraka' : 'Quick Setup',
      onClick: () => setShowQuickForm(prev => !prev)
    },
    {
      id: 'products',
      done: productsCount > 0,
      icon: Package,
      title: sw ? 'Ongeza Bidhaa za Kwanza' : 'Add First Products',
      desc: sw
        ? productsCount > 0
          ? `Tayari una bidhaa ${productsCount} kwenye stoki.`
          : 'Ingiza bidhaa zako na bei zake za rejareja/jumla.'
        : productsCount > 0
        ? `You already have ${productsCount} product(s) in stock.`
        : 'Add items with retail and wholesale prices.',
      cta: sw ? 'Fungua Stoki' : 'Open Inventory',
      onClick: onGoToInventory
    },
    {
      id: 'cloud',
      done: hasCloudBackup,
      icon: Cloud,
      title: sw ? 'Unganisha Cloud Backup (Ulinzi wa Data)' : 'Connect Cloud Backup',
      desc: sw
        ? 'Hifadhi data zako kwenye Email & Password ili zisipotee hata simu ikipotea au kufutwa.'
        : 'Protect records on Email & Password so nothing is lost even if a device is replaced.',
      cta: sw ? 'Unganisha Email' : 'Connect Email',
      onClick: onOpenCloudBackup
    },
    {
      id: 'pwa',
      done: isAppInstalled,
      icon: Smartphone,
      title: sw ? 'Weka App Kwenye Skrini ya Simu/PC' : 'Install App on Home Screen',
      desc: sw
        ? 'Tumia Duka OS kama App kamili hata bila mtandao (Offline) na ulinde kumbukumbu za kifaa.'
        : 'Run Duka OS as a standalone app even offline and protect local records.',
      cta: sw ? 'Weka App' : 'Install App',
      onClick: onOpenInstallApp
    }
  ];

  const completedCount = steps.filter(s => s.done).length;
  const progressPct = Math.round((completedCount / steps.length) * 100);
  const firstIncompleteStep = steps.find(s => !s.done);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 shadow-2xs">
      {/* Header matching screenshot */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-sm font-bold text-slate-900">
              {sw ? 'Mwongozo wa Kuanza Haraka (Hatua 4)' : 'Quick Start Guide (4 Steps)'}
            </h2>
            <span
              className={`text-xs font-bold tabular-nums ${
                completedCount === steps.length ? 'text-emerald-600' : 'text-blue-600'
              }`}
            >
              {completedCount}/{steps.length}{' '}
              {sw ? 'Zimekamilika' : 'Completed'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {sw
              ? 'Kamilisha hatua hizi chache ili duka lako liwe salama na tayari kuuza ndani ya dakika chache.'
              : 'Complete these quick steps so your shop stays protected and ready to sell in minutes.'}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="hidden sm:flex items-center gap-2">
            <div className="w-24 h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            title={sw ? 'Ficha mwongozo huu' : 'Dismiss checklist'}
          >
            <X className="h-3.5 w-3.5 text-slate-500" />
            <span>{sw ? 'Ficha' : 'Dismiss'}</span>
          </button>
        </div>
      </div>

      {savedToast && (
        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>
              {sw
                ? 'Taarifa za duka zimehifadhiwa! Hatua inayofuata: unganisha Email yako ya Backup.'
                : 'Shop profile saved! Next step: connect your Cloud Backup email.'}
            </span>
          </div>
          {!hasCloudBackup && (
            <button
              type="button"
              onClick={onOpenCloudBackup}
              className="px-3 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs cursor-pointer whitespace-nowrap"
            >
              {sw ? 'Unganisha Email' : 'Connect Email'}
            </button>
          )}
        </div>
      )}

      {showQuickForm && (
        <form
          onSubmit={handleQuickSubmit}
          className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 animate-fade-in"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900">
              {sw ? 'Sajili Taarifa za Duka Haraka (Sekunde 15)' : 'Quick Shop Setup (15 Seconds)'}
            </span>
            <button
              type="button"
              onClick={onGoToSettings}
              className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              {sw ? 'Mipangilio Kamili →' : 'Full Settings →'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {sw ? 'Jina la Duka / Biashara *' : 'Business / Shop Name *'}
              </label>
              <input
                type="text"
                required
                value={shopNameInput}
                onChange={e => setShopNameInput(e.target.value)}
                placeholder={sw ? 'Mf. Juma Electronics' : 'e.g. Juma Electronics'}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {sw ? 'Simu / WhatsApp ya Duka' : 'Shop Phone / WhatsApp'}
              </label>
              <input
                type="text"
                value={phoneInput}
                onChange={e => setPhoneInput(e.target.value)}
                placeholder="+255 7XX XXX XXX"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {sw ? 'TIN Number (Hiari)' : 'TIN Number (Optional)'}
              </label>
              <input
                type="text"
                value={tinInput}
                onChange={e => setTinInput(e.target.value)}
                placeholder="123-456-789"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-900"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowQuickForm(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              {sw ? 'Funga' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
            >
              {sw ? 'Hifadhi Taarifa za Duka' : 'Save Shop Details'}
            </button>
          </div>
        </form>
      )}

      {/* 4-Step Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {steps.map(step => {
          const Icon = step.icon;
          const isNextPriority = !step.done && firstIncompleteStep?.id === step.id;
          return (
            <div
              key={step.id}
              className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 transition-colors ${
                step.done
                  ? 'bg-emerald-50/40 border-emerald-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${step.done ? 'text-emerald-600' : 'text-slate-700'}`} />
                    <span className="text-xs font-bold text-slate-900 leading-snug">{step.title}</span>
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
                  className={`w-full py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    isNextPriority
                      ? 'bg-slate-900 hover:bg-slate-800 text-white'
                      : 'bg-white hover:bg-slate-100 border border-slate-200 text-slate-800'
                  }`}
                >
                  <span>{step.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <div className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{sw ? 'Tayari Imekamilika' : 'Already Completed'}</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
