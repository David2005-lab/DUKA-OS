/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Staff PIN Lock, Cashier PIN Verification & Owner 4-Digit Security PIN Manager
 * Powered by DEV TEK INNOVATION
 */

import React, { useState, useEffect } from 'react';
import { Lock, KeyRound, X, CheckCircle2, AlertTriangle, Delete } from 'lucide-react';
import { db } from '../db';
import { LanguageCode } from '../types';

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

interface OwnerPinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  language?: LanguageCode;
  expectedPin?: string;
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
  actionTitle,
  actionDescription,
  allowChangePin = true,
  userEmail = 'admin@enterprise-erp.com'
}: OwnerPinModalProps) {
  const sw = language === 'SW';
  const [pinInput, setPinInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [mode, setMode] = useState<'verify' | 'change'>('verify');

  // Change PIN states
  const [currentPinForChange, setCurrentPinForChange] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [changeSuccess, setChangeSuccess] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPinInput('');
      setErrorMsg('');
      setMode('verify');
      setCurrentPinForChange('');
      setNewPin('');
      setConfirmNewPin('');
      setChangeSuccess('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const resolvedTitle =
    actionTitle ||
    (expectedPin
      ? sw
        ? 'Weka PIN ya Mfanyakazi (Cashier)'
        : 'Cashier Security PIN Required'
      : sw
      ? 'Weka PIN ya Mmiliki / Meneja'
      : 'Owner / Manager PIN Required');

  const resolvedDesc =
    actionDescription ||
    (expectedPin
      ? sw
        ? 'Ingiza namba yako ya siri ya tarakimu 4 (au PIN Kuu ya Mmiliki) ili kufungua zamu yako ya POS.'
        : 'Enter your 4-digit Cashier PIN (or Master Owner PIN) to activate your POS shift.'
      : sw
      ? 'Ingiza namba ya siri ya tarakimu 4 ya Mmiliki au Meneja ili kuruhusu hatua hii.'
      : 'Enter the 4-digit Owner/Manager Security PIN to authorize this protected action.');

  const verifyEnteredPin = (candidate: string) => {
    const ownerPin = getStoredOwnerPin();
    const isMatch = expectedPin
      ? candidate === expectedPin || candidate === ownerPin
      : candidate === ownerPin;

    if (isMatch) {
      db.logAudit('LOGIN', 'SecurityPIN', `Authorized protected action: ${resolvedTitle}`, userEmail);
      onSuccess();
      onClose();
    } else {
      setErrorMsg(
        expectedPin
          ? sw
            ? 'PIN si sahihi. Ingiza PIN ya tarakimu 4 ya cashier au PIN kuu ya mmiliki.'
            : 'Incorrect Cashier PIN. Enter your 4-digit Cashier PIN or Owner PIN.'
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

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in select-none">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden text-slate-900">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
              <Lock className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="font-bold text-xs uppercase tracking-wider text-white">{resolvedTitle}</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {sw ? 'Ulinzi wa Akaunti • DUKA OS Security' : 'Staff Access Control • DUKA OS Security'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Mode Switcher */}
        {allowChangePin && !expectedPin && (
          <div className="grid grid-cols-2 bg-slate-100 p-1 m-4 mb-0 rounded-xl border border-slate-200 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode('verify');
                setErrorMsg('');
              }}
              className={`py-1.5 rounded-lg cursor-pointer transition-all ${
                mode === 'verify' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {sw ? 'Ingiza PIN' : 'Enter PIN'}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('change');
                setErrorMsg('');
              }}
              className={`py-1.5 rounded-lg cursor-pointer transition-all ${
                mode === 'change' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {sw ? 'Badili PIN ya Mmiliki' : 'Change Owner PIN'}
            </button>
          </div>
        )}

        {mode === 'verify' ? (
          <div className="p-5 space-y-4 text-center">
            <p className="text-xs text-slate-600 leading-relaxed">{resolvedDesc}</p>

            {/* 4-Dot PIN Indicator */}
            <div className="flex items-center justify-center gap-3 py-2">
              {[0, 1, 2, 3].map(idx => {
                const filled = pinInput.length > idx;
                return (
                  <div
                    key={idx}
                    className={`h-11 w-11 rounded-xl border-2 flex items-center justify-center font-mono text-lg font-black transition-all ${
                      filled
                        ? 'border-slate-900 bg-slate-900 text-white scale-105'
                        : 'border-slate-300 bg-slate-50 text-slate-300'
                    }`}
                  >
                    {filled ? '●' : ''}
                  </div>
                );
              })}
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold flex items-center justify-center gap-1.5">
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
                  className="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-900 active:text-white border border-slate-200 font-mono text-base font-bold text-slate-900 transition-colors cursor-pointer"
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
                className="h-12 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-900 active:text-white border border-slate-200 font-mono text-base font-bold text-slate-900 transition-colors cursor-pointer"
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

            {!expectedPin && (
              <div className="text-[10px] text-slate-400 font-mono pt-1">
                {sw ? 'PIN ya mwanzo ya Mmiliki:' : 'Default Owner PIN:'} <strong>1234</strong>{' '}
                {sw ? '(Inaweza kubadilishwa juu)' : '(Changeable in tab above)'}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleChangePinSubmit} className="p-5 space-y-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {sw ? 'PIN ya Sasa (Tarakimu 4)' : 'Current 4-Digit PIN'}
              </label>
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
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold flex items-center gap-1.5">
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
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer transition-colors flex items-center justify-center gap-1.5"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{sw ? 'Hifadhi PIN Mpya ya Mmiliki' : 'Save New Owner PIN'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
