import React, { useState } from 'react';
import { MessageCircle, ShieldCheck, ArrowRight, AlertCircle, CheckCircle2 } from 'lucide-react';
import { formatWhatsAppDisplay, isValidWhatsAppNumber, normalizeWhatsAppDigits } from '../utils/phone';

interface RequiredWhatsAppModalProps {
  isOpen: boolean;
  language: 'EN' | 'SW';
  businessName?: string;
  initialValue?: string;
  onSave: (formattedPhone: string) => void;
}

/**
 * Un-dismissible gate modal requiring every business user to enter a valid WhatsApp number
 * before continuing into Duka OS. Ensures realistic documents, customer inquiries, and receipts
 * always carry an authentic business WhatsApp line.
 */
export default function RequiredWhatsAppModal({
  isOpen,
  language,
  businessName,
  initialValue = '',
  onSave
}: RequiredWhatsAppModalProps) {
  const sw = language === 'SW';
  const [rawInput, setRawInput] = useState(() =>
    isValidWhatsAppNumber(initialValue) ? formatWhatsAppDisplay(initialValue) : ''
  );
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const digits = normalizeWhatsAppDigits(rawInput);
  const valid = isValidWhatsAppNumber(rawInput);
  const formattedPreview = valid ? formatWhatsAppDisplay(rawInput) : '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) {
      setError(
        sw
          ? 'Tafadhali weka namba sahihi ya WhatsApp (mfano: 0712 345 678 au +255 712 345 678).'
          : 'Please enter a valid WhatsApp number (e.g. 0712 345 678 or +255 712 345 678).'
      );
      return;
    }
    setError('');
    onSave(formatWhatsAppDisplay(rawInput));
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="required-whatsapp-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Top Accent Strip */}
        <div className="h-1.5 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500" />

        <div className="p-6 space-y-5">
          {/* Header */}
          <div className="flex items-start gap-3.5">
            <div className="h-12 w-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <MessageCircle className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h2
                id="required-whatsapp-title"
                className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight leading-snug"
              >
                {sw ? 'Weka Namba Yako ya WhatsApp' : 'Enter Your WhatsApp Number'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                {sw
                  ? `Ili kuendelea kutumia ${businessName || 'Duka OS'}, unahitaji kuweka namba halisi ya WhatsApp ya biashara yako. Itaonekana kwenye ankara, risiti, nukuu za bei, na backup zako.`
                  : `To continue using ${businessName || 'Duka OS'}, please provide your real business WhatsApp number. It appears on invoices, receipts, quotations, and backup alerts.`}
              </p>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="mandatory-whatsapp-input"
                className="block text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                {sw ? 'Namba ya WhatsApp (Inahitajika) *' : 'WhatsApp Number (Required) *'}
              </label>
              <div className="relative">
                <input
                  id="mandatory-whatsapp-input"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  autoFocus
                  required
                  value={rawInput}
                  onChange={(e) => {
                    setRawInput(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={sw ? 'Mfano: 0712 345 678 au +255 712 345 678' : 'e.g. 0712 345 678 or +255 712 345 678'}
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono text-base font-semibold tracking-wide focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
                />
              </div>

              {/* Live preview / validation feedback */}
              {valid ? (
                <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-medium pt-0.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {sw ? 'Itahifadhiwa kama:' : 'Will be saved as:'}{' '}
                    <strong className="font-mono tabular-nums">{formattedPreview}</strong>
                  </span>
                </div>
              ) : digits.length > 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                  {sw
                    ? 'Weka namba kamili yenye tarakimu 9–15 (mf. 0712 345 678).'
                    : 'Enter a complete 9–15 digit phone number (e.g. 0712 345 678).'}
                </div>
              ) : null}

              {error && (
                <div className="flex items-start gap-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="flex items-start gap-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 p-3 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                {sw
                  ? 'Namba hii inahifadhiwa salama kwenye akaunti ya biashara yako na unaweza kuibadili baadaye kwenye Mipangilio.'
                  : 'This number is saved securely to your business profile and can be updated anytime in Settings.'}
              </span>
            </div>

            <button
              type="submit"
              disabled={!valid}
              className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 disabled:cursor-not-allowed text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
            >
              <span>{sw ? 'Hifadhi & Endelea' : 'Save & Continue'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
