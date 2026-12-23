/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Staff PIN Lock, Cashier PIN Verification & Owner 4-Digit Security PIN Manager
 * Powered by DEV TEK INNOVATION
 */

import React, { useState, useEffect } from 'react';
import { Lock, KeyRound, X, CheckCircle2, AlertTriangle, Delete, ShieldCheck, ArrowLeft } from 'lucide-react';
import { db } from '../db';
import { LanguageCode } from '../types';
import { getActiveLicense, maskActivationKey } from '../utils/licenseManager';
import { firebaseAuth, getJoinedShopMeta } from '../utils/firebaseSync';

const OWNER_PIN_STORAGE_KEY = 'SmartERP_OwnerSecurityPin_v1';

export function getStoredOwnerPin(): string {
  return localStorage.getItem(OWNER_PIN_STORAGE_KEY) || '1234';
}

export function setStoredOwnerPin(newPin: string): void {
  localStorage.setItem(OWNER_PIN_STORAGE_KEY, newPin.trim());
}

export function isPrivilegedRole(role: string): boolean {
  return role === 'Super Admin' || role === 'Owner' || role === 'Manager' || role === 'Accountant';
}

const DEFAULT_SHOP_EMAILS = new Set(['info@devtek.co.tz', 'info@smarterp.co.tz']);
const DEFAULT_SHOP_PHONES = new Set(['255754000111', '255784222333']);

function cleanPhoneLast9(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length < 9) return '';
  return digits.slice(-9);
}

function maskEmailHint(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

interface OwnerPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  language?: LanguageCode;
  expectedPin?: string;
  staffName?: string;
  staffRole?: string;
  actionTitle?: string;
  actionDescription?: string;
  allowChangePin?: boolean;
  userEmail?: string;
}

export default function OwnerPinModal({
  isOpen,
  onClose,
  onSuccess,
  language = 'EN',
  expectedPin,
  staffName,
  staffRole,
  actionTitle,
  actionDescription,
  allowChangePin = true,
  userEmail = 'admin@enterprise-erp.com'
}: OwnerPinModalProps) {
  const sw = language === 'SW';
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [mode, setMode] = useState<'verify' | 'change' | 'recover'>('verify');

  // Change PIN states
  const [currentPinForChange, setCurrentPinForChange] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [changeSuccess, setChangeSuccess] = useState('');

  // Recover Owner PIN states
  const [recoveryProof, setRecoveryProof] = useState('');
  const [recoverNewPin, setRecoverNewPin] = useState('');
  const [recoverConfirmPin, setRecoverConfirmPin] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPinInput('');
      setErrorMsg('');
      setMode('verify');
      setCurrentPinForChange('');
      setNewPin('');
      setConfirmNewPin('');
      setChangeSuccess('');
      setRecoveryProof('');
      setRecoverNewPin('');
      setRecoverConfirmPin('');
    }
  }, [isOpen, expectedPin, staffName, staffRole]);

  // Support both hardware keyboard typing (0-9, Backspace, Delete, Escape, Enter) AND on-screen mouse/touch keypad
  useEffect(() => {
    if (!isOpen || mode !== 'verify') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        setErrorMsg('');
        setPinInput(prev => {
          if (prev.length >= 4) return prev;
          const next = prev + e.key;
          if (next.length === 4) {
            window.setTimeout(() => verifyEnteredPin(next), 90);
          }
          return next;
        });
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setErrorMsg('');
        setPinInput(prev => prev.slice(0, -1));
      } else if (e.key === 'Delete') {
        e.preventDefault();
        setErrorMsg('');
        setPinInput('');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Enter' && pinInput.length === 4) {
        e.preventDefault();
        verifyEnteredPin(pinInput);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, mode, pinInput, expectedPin, staffName, staffRole, language]);

  if (!isOpen) return null;

  const resolvedTitle =
    actionTitle ||
    (staffName
      ? sw
        ? `Ingiza PIN ya ${staffName}`
        : `Enter PIN for ${staffName}`
      : expectedPin
      ? sw
        ? 'Weka PIN ya Mfanyakazi'
        : 'Staff Security PIN Required'
      : sw
      ? 'Weka PIN ya Mmiliki / Meneja'
      : 'Owner / Manager PIN Required');

  const resolvedDesc =
    actionDescription ||
    (expectedPin
      ? sw
        ? `Ingiza PIN ya tarakimu 4${staffName ? ` ya ${staffName}` : ''}${staffRole ? ` (${staffRole})` : ''} au PIN Kuu ya Mmiliki kwa kubonyeza kibodi au skrini.`
        : `Enter the 4-digit PIN${staffName ? ` for ${staffName}` : ''}${staffRole ? ` (${staffRole})` : ''} or Owner Master PIN using keyboard or on-screen keypad.`
      : sw
      ? 'Ingiza namba ya siri ya tarakimu 4 ya Mmiliki au Meneja (tumia kibodi au namba za skrini).'
      : 'Enter the 4-digit Owner/Manager Security PIN using keyboard or on-screen keypad.');

  const getRecoveryFactors = () => {
    const profile = db.getProfile();
    const activeLicense = getActiveLicense();
    const joinedShop = getJoinedShopMeta();
    const cloudEmail =
      !joinedShop || joinedShop.role === 'Owner'
        ? (firebaseAuth.currentUser?.email || '').trim().toLowerCase()
        : '';
    const rawProfileEmail = (profile.email || '').trim().toLowerCase();
    const customProfileEmail =
      rawProfileEmail && !DEFAULT_SHOP_EMAILS.has(rawProfileEmail) ? rawProfileEmail : '';

    const acceptedEmails = Array.from(
      new Set([cloudEmail, customProfileEmail].filter(Boolean))
    );

    const rawPhones = [profile.phone, profile.whatsapp];
    const acceptedPhonesLast9 = Array.from(
      new Set(
        rawPhones
          .filter(Boolean)
          .filter(p => {
            const fullDigits = (p || '').replace(/\D/g, '');
            return fullDigits && !DEFAULT_SHOP_PHONES.has(fullDigits);
          })
          .map(p => cleanPhoneLast9(p))
          .filter(Boolean)
      )
    );

    const licenseKey = (activeLicense.key || '').trim().toUpperCase();
    const hasCustomProofs =
      acceptedEmails.length > 0 || acceptedPhonesLast9.length > 0 || Boolean(licenseKey);

    const hints: string[] = [];
    if (cloudEmail) hints.push(`Cloud: ${maskEmailHint(cloudEmail)}`);
    else if (customProfileEmail) hints.push(`Email: ${maskEmailHint(customProfileEmail)}`);
    if (acceptedPhonesLast9.length > 0) {
      const p = acceptedPhonesLast9[0];
      hints.push(`${sw ? 'Simu' : 'Phone'}: ***${p.slice(-4)}`);
    }
    if (licenseKey && !activeLicense.isTrial) {
      hints.push(`Key: ${maskActivationKey(licenseKey)}`);
    }

    return {
      acceptedEmails,
      acceptedPhonesLast9,
      licenseKey,
      hasCustomProofs,
      hints
    };
  };

  const verifyEnteredPin = (candidate: string) => {
    const ownerPin = getStoredOwnerPin();
    const isMatch = expectedPin
      ? candidate === expectedPin || candidate === ownerPin
      : candidate === ownerPin;

    const actorLabel = staffName ? `${staffName}${staffRole ? ` [${staffRole}]` : ''}` : userEmail;
    if (isMatch) {
      db.logAudit(
        'LOGIN',
        'SecurityPIN',
        `PIN Verified (${typeof navigator !== 'undefined' && navigator.onLine ? 'Online' : 'Offline'}): ${resolvedTitle} — ${actorLabel}`,
        staffName || userEmail
      );
      onSuccess();
      onClose();
    } else {
      db.logAudit(
        'LOGIN',
        'SecurityPIN',
        `FAILED PIN attempt (${typeof navigator !== 'undefined' && navigator.onLine ? 'Online' : 'Offline'}) for ${resolvedTitle}`,
        staffName || userEmail
      );
      setErrorMsg(
        expectedPin
          ? sw
            ? `PIN si sahihi. Ingiza PIN ya tarakimu 4 ya ${staffName || 'mfanyakazi'} au PIN kuu ya mmiliki.`
            : `Incorrect PIN. Enter ${staffName || 'staff'} 4-digit PIN or Master Owner PIN.`
          : sw
          ? 'PIN ya Mmiliki si sahihi. PIN ya mwanzo ni 1234 kama bado hujabadilisha.'
          : 'Incorrect Owner PIN. Default PIN is 1234 unless changed by the Owner.'
      );
      setPinInput('');
    }
  };

  const handleDigitPress = (digit: string) => {
    setErrorMsg('');
    if (pinInput.length < 4) {
      const next = pinInput + digit;
      setPinInput(next);
      if (next.length === 4) {
        setTimeout(() => verifyEnteredPin(next), 120);
      }
    }
  };

  const handleBackspace = () => {
    setErrorMsg('');
    setPinInput(prev => prev.slice(0, -1));
  };

  const handleChangePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setChangeSuccess('');

    const expected = getStoredOwnerPin();
    if (currentPinForChange.trim() !== expected) {
      setErrorMsg(sw ? 'PIN ya sasa ya Mmiliki si sahihi.' : 'Current Owner PIN is incorrect.');
      return;
    }
    if (!/^\d{4}$/.test(newPin.trim())) {
      setErrorMsg(
        sw
          ? 'PIN mpya lazima iwe tarakimu 4 za namba pekee (mfano 2580).'
          : 'New PIN must be exactly 4 numeric digits (e.g. 2580).'
      );
      return;
    }
    if (newPin.trim() !== confirmNewPin.trim()) {
      setErrorMsg(sw ? 'PIN mpya hazifanani.' : 'New PIN and confirmation do not match.');
      return;
    }

    setStoredOwnerPin(newPin.trim());
    db.logAudit('UPDATE', 'SecurityPIN', 'Owner/Manager updated the 4-digit security PIN', userEmail);
    setChangeSuccess(
      sw
        ? 'PIN ya siri ya tarakimu 4 imesasishwa kikamilifu!'
        : 'Owner 4-Digit Security PIN updated successfully!'
    );
    setCurrentPinForChange('');
    setNewPin('');
    setConfirmNewPin('');
  };

  const handleRecoverPinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setChangeSuccess('');

    const candidate = recoveryProof.trim();
    if (!candidate) {
      setErrorMsg(
        sw
          ? 'Weka Email ya Cloud/Duka, Namba ya Simu ya Duka, au Kifunguo cha Leseni ili kuthibitisha.'
          : 'Enter your Cloud/Shop Email, Shop Phone, or Activation Key to verify ownership.'
      );
      return;
    }

    const factors = getRecoveryFactors();
    const lowerCand = candidate.toLowerCase();
    const upperCand = candidate.toUpperCase();
    const phoneCand = cleanPhoneLast9(candidate);

    const matchedEmail = factors.acceptedEmails.includes(lowerCand);
    const matchedPhone = Boolean(phoneCand) && factors.acceptedPhonesLast9.includes(phoneCand);
    const matchedKey = Boolean(factors.licenseKey) && upperCand === factors.licenseKey;

    if (!matchedEmail && !matchedPhone && !matchedKey) {
      setErrorMsg(
        sw
          ? 'Uthibitisho haujalingana na Email ya Mmiliki, Simu ya Duka, au Kifunguo cha Leseni.'
          : 'Verification failed. Input did not match your Owner Email, Shop Phone, or Activation Key.'
      );
      return;
    }

    if (!/^\d{4}$/.test(recoverNewPin.trim())) {
      setErrorMsg(
        sw
          ? 'PIN mpya lazima iwe tarakimu 4 za namba pekee (mfano 2580).'
          : 'New PIN must be exactly 4 numeric digits (e.g. 2580).'
      );
      return;
    }
    if (recoverNewPin.trim() !== recoverConfirmPin.trim()) {
      setErrorMsg(sw ? 'PIN mpya hazifanani.' : 'New PIN and confirmation do not match.');
      return;
    }

    setStoredOwnerPin(recoverNewPin.trim());
    db.logAudit(
      'UPDATE',
      'SecurityPIN',
      `Owner reset forgotten 4-digit PIN via ${matchedKey ? 'License Key' : matchedEmail ? 'Email' : 'Shop Phone'} verification`,
      userEmail
    );
    setChangeSuccess(
      sw
        ? 'PIN mpya ya Mmiliki imehifadhiwa kikamilifu! Sasa unaweza kuitumia.'
        : 'Owner 4-Digit PIN has been reset! Switching back to unlock.'
    );
    setRecoveryProof('');
    setRecoverNewPin('');
    setRecoverConfirmPin('');

    setTimeout(() => {
      onSuccess();
      onClose();
    }, 900);
  };

  const recoveryFactors = mode === 'recover' ? getRecoveryFactors() : null;

  return (
    <div className="fixed inset-0 z-[10010] flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-sm select-none">
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden text-slate-900">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-50/90 border-b border-slate-200/80 text-slate-900 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-700 shrink-0">
              <Lock className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-900">{resolvedTitle}</h3>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {sw ? 'Ulinzi wa Akaunti • DUKA OS Security' : 'Staff Access Control • DUKA OS Security'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Mode Switcher */}
        {allowChangePin && !expectedPin && mode !== 'recover' && (
          <div className="grid grid-cols-2 bg-slate-100/90 p-1 m-4 mb-0 rounded-xl border border-slate-200/80 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode('verify');
                setErrorMsg('');
                setChangeSuccess('');
              }}
              className={`py-1.5 rounded-lg cursor-pointer transition-all ${
                mode === 'verify' ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {sw ? 'Ingiza PIN' : 'Enter PIN'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('change');
                setErrorMsg('');
                setChangeSuccess('');
              }}
              className={`py-1.5 rounded-lg cursor-pointer transition-all ${
                mode === 'change' ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/80' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {sw ? 'Badili PIN ya Mmiliki' : 'Change Owner PIN'}
            </button>
          </div>
        )}

        {mode === 'verify' ? (
          <div className="p-5 space-y-4 text-center">
            <p className="text-xs text-slate-600 leading-relaxed">{resolvedDesc}</p>

            {/* Dual Input Hint + Hidden/Accessible Direct Keyboard Input */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-600">
              <KeyRound className="h-3 w-3 text-slate-500" />
              <span>
                {sw ? 'Andika namba kwenye kibodi au bofya vitufe hapa chini' : 'Type digits on keyboard or click keypad below'}
              </span>
            </div>

            {/* 4-Dot PIN Indicator + clickable direct input support for mobile/desktop keyboards */}
            <div className="flex flex-col items-center justify-center gap-2 py-1">
              <div className="flex items-center justify-center gap-3">
                {[0, 1, 2, 3].map(idx => {
                  const filled = pinInput.length > idx;
                  return (
                    <div
                      key={idx}
                      className={`h-11 w-11 rounded-xl border-2 flex items-center justify-center font-mono text-lg font-black transition-all ${
                        filled
                          ? 'border-emerald-600 bg-emerald-600 text-white scale-105 shadow-xs'
                          : 'border-slate-300 bg-slate-50 text-slate-300'
                      }`}
                    >
                      {filled ? '●' : ''}
                    </div>
                  );
                })}
              </div>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                aria-label={sw ? 'Andika PIN ya tarakimu 4' : 'Enter 4-digit PIN'}
                value={pinInput}
                onChange={e => {
                  const clean = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setErrorMsg('');
                  setPinInput(clean);
                  if (clean.length === 4) {
                    window.setTimeout(() => verifyEnteredPin(clean), 90);
                  }
                }}
                placeholder={sw ? 'Au andika hapa (0-9)...' : 'Or type 4-digit PIN here...'}
                className="w-48 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 font-mono text-xs text-center text-slate-900 tracking-widest focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold flex items-center justify-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Numeric Keypad */}
            <div className="grid grid-cols-3 gap-2 max-w-[240px] mx-auto pt-1">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleDigitPress(digit)}
                  className="h-12 rounded-xl bg-slate-50 hover:bg-emerald-50 active:bg-emerald-600 active:text-white border border-slate-200/90 hover:border-emerald-200 font-mono text-base font-bold text-slate-900 transition-colors cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setPinInput('');
                  setErrorMsg('');
                }}
                className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[10px] font-bold uppercase text-slate-500 cursor-pointer"
              >
                {sw ? 'Futa' : 'Clear'}
              </button>
              <button
                type="button"
                onClick={() => handleDigitPress('0')}
                className="h-12 rounded-xl bg-slate-50 hover:bg-emerald-50 active:bg-emerald-600 active:text-white border border-slate-200/90 hover:border-emerald-200 font-mono text-base font-bold text-slate-900 transition-colors cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                className="h-12 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
                title={sw ? 'Futa tarakimu' : 'Backspace'}
              >
                <Delete className="h-4 w-4" />
              </button>
            </div>

            {expectedPin ? (
              <div className="pt-1 text-[11px] text-slate-500 leading-relaxed border-t border-slate-100">
                {sw
                  ? 'Cashier akisahau PIN: Mmiliki aweke PIN Kuu ya Mmiliki hapa kufungua zamu, au abadili PIN kwenye Usimamizi wa Cashier.'
                  : 'Forgot Cashier PIN? Enter the Master Owner PIN here to unlock the shift, or reset it in Cashier Management.'}
              </div>
            ) : (
              <div className="space-y-2 pt-1">
                <div className="text-[10px] text-slate-400 font-mono">
                  {sw ? 'PIN ya mwanzo ya Mmiliki:' : 'Default Owner PIN:'} <strong>1234</strong>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setChangeSuccess('');
                    setMode('recover');
                  }}
                  className="text-[11px] font-semibold text-slate-700 hover:text-slate-900 underline underline-offset-2 cursor-pointer"
                >
                  {sw ? 'Umesahau PIN ya Mmiliki? Rejesha Hapa' : 'Forgot Owner PIN? Reset Here'}
                </button>
              </div>
            )}
          </div>
        ) : mode === 'change' ? (
          <form onSubmit={handleChangePinSubmit} className="p-5 space-y-3 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-slate-700">
                  {sw ? 'PIN ya Sasa (Tarakimu 4)' : 'Current 4-Digit PIN'}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setChangeSuccess('');
                    setMode('recover');
                  }}
                  className="text-[11px] font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
                >
                  {sw ? 'Nimesahau PIN' : 'Forgot PIN?'}
                </button>
              </div>
              <input
                type="password"
                maxLength={4}
                value={currentPinForChange}
                onChange={e => setCurrentPinForChange(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono text-sm tracking-widest text-center"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {sw ? 'PIN Mpya' : 'New 4-Digit PIN'}
                </label>
                <input
                  type="password"
                  maxLength={4}
                  value={newPin}
                  onChange={e => setNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono text-sm tracking-widest text-center"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {sw ? 'Rudia PIN Mpya' : 'Confirm New PIN'}
                </label>
                <input
                  type="password"
                  maxLength={4}
                  value={confirmNewPin}
                  onChange={e => setConfirmNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono text-sm tracking-widest text-center"
                  required
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {changeSuccess && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>{changeSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer transition-colors flex items-center justify-center gap-1.5 shadow-xs"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{sw ? 'Hifadhi PIN Mpya ya Mmiliki' : 'Save New Owner PIN'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleRecoverPinSubmit} className="p-5 space-y-3.5 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-slate-900" />
                <span>{sw ? 'Rejesha PIN ya Mmiliki' : 'Recover Owner PIN'}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode('verify');
                  setErrorMsg('');
                  setChangeSuccess('');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>{sw ? 'Rudi' : 'Back'}</span>
              </button>
            </div>

            <p className="text-[11px] text-slate-600 leading-relaxed">
              {sw
                ? 'Thibitisha umiliki kwa kuingiza Email ya Cloud Backup, Email/Simu ya duka, au Kifunguo cha Leseni (Activation Key).'
                : 'Verify ownership by entering your Cloud Backup Email, registered Shop Email/Phone, or License Activation Key.'}
            </p>

            {recoveryFactors && recoveryFactors.hints.length > 0 && (
              <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 font-mono">
                {recoveryFactors.hints.join(' · ')}
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {sw ? 'Email, Simu ya Duka, au Activation Key *' : 'Owner Email, Shop Phone, or Activation Key *'}
              </label>
              <input
                type="text"
                value={recoveryProof}
                onChange={e => setRecoveryProof(e.target.value)}
                placeholder={sw ? 'mf. mmiliki@gmail.com au DUKAOS-...' : 'e.g. owner@gmail.com or DUKAOS-...'}
                className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {sw ? 'PIN Mpya (4)' : 'New 4-Digit PIN'}
                </label>
                <input
                  type="password"
                  maxLength={4}
                  value={recoverNewPin}
                  onChange={e => setRecoverNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono text-sm tracking-widest text-center"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {sw ? 'Rudia PIN Mpya' : 'Confirm PIN'}
                </label>
                <input
                  type="password"
                  maxLength={4}
                  value={recoverConfirmPin}
                  onChange={e => setRecoverConfirmPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 font-mono text-sm tracking-widest text-center"
                  required
                />
              </div>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            {changeSuccess && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <span>{changeSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer transition-colors flex items-center justify-center gap-1.5 shadow-xs"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{sw ? 'Thibitisha & Weka PIN Mpya' : 'Verify & Reset Owner PIN'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
