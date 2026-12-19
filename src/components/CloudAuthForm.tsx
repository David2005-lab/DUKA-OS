/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cloud Backup & Multi-Device Authentication Form (Email & Password + Verification + Google)
 * Duka OS Enterprise Suite — Powered by DEV TEK INNOVATION
 */

import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  KeyRound,
  CheckCircle2,
  RefreshCw,
  Send,
  LogOut,
  AlertTriangle,
  Store
} from 'lucide-react';
import {
  registerWithEmailPassword,
  signInWithEmailPassword,
  signInWithGoogleEmail,
  sendCloudVerificationEmail,
  reloadCloudUserVerification,
  sendCloudPasswordReset,
  signOutCloudEmail
} from '../utils/firebaseSync';

import { LanguageCode } from '../types';
import { db } from '../db';

interface CloudAuthFormProps {
  user: User | null;
  emailVerified: boolean;
  compact?: boolean;
  language?: LanguageCode;
  onAuthenticated?: (user: User) => void;
  onVerified?: (user: User) => void;
}

type AuthMode = 'signin' | 'signup' | 'reset';

export const CloudAuthForm: React.FC<CloudAuthFormProps> = ({
  user,
  emailVerified,
  compact = false,
  language,
  onAuthenticated,
  onVerified
}) => {
  const isSw = (language ?? db.getLanguage()) === 'SW';
  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Unverified email gate: Firebase Firestore rules require verified email_verified == true
  if (user && !emailVerified) {
    return (
      <div className={`rounded-xl border border-amber-200 bg-amber-50/70 ${compact ? 'p-3.5' : 'p-4'} space-y-3`}>
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-lg bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
            <Mail className="h-4 w-4" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs font-extrabold text-slate-900">
              {isSw
                ? 'Hatua 1 ya Mwisho: Thibitisha Email Yako'
                : 'One Quick Step: Verify Your Email'}
            </div>
            <p className="text-[11px] text-slate-700 leading-relaxed">
              {isSw ? (
                <>
                  Tumetuma kiungo cha uthibitisho kwenda <strong className="break-all text-slate-900">{user.email}</strong>.
                  Usipokiona kwenye Inbox, tafadhali angalia folda ya <strong>Spam / Junk / Promotions</strong>.
                </>
              ) : (
                <>
                  We sent a verification link to <strong className="break-all text-slate-900">{user.email}</strong>.
                  If you do not see it in your Inbox, please check your <strong>Spam / Junk / Promotions</strong> folder.
                </>
              )}
            </p>
            <ol className="text-[11px] text-slate-700 space-y-1 pt-0.5 list-decimal list-inside">
              <li>
                {isSw ? 'Fungua Inbox au folda ya Spam / Junk kwenye email yako.' : 'Open your Inbox or Spam / Junk folder.'}
              </li>
              <li>
                {isSw ? 'Bonyeza link ya uthibitisho kutoka Duka OS / Firebase.' : 'Tap the verification link from Duka OS / Firebase.'}
              </li>
              <li>
                {isSw ? 'Rudi hapa na ubonyeze "Nimeshathibitisha — Endelea".' : 'Come back and tap "I Verified — Continue".'}
              </li>
            </ol>
          </div>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-[11px] flex items-start gap-2">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {infoMsg && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] flex items-start gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setErrorMsg(null);
              setInfoMsg(null);
              try {
                const res = await reloadCloudUserVerification();
                if (res.emailVerified && res.user) {
                  setInfoMsg(
                    isSw
                      ? 'Email imethibitishwa! Hifadhi ya Wingu na Urejeshaji vimewashwa.'
                      : 'Email verified! Cloud Backup & Recovery are now active.'
                  );
                  onVerified?.(res.user);
                } else {
                  setErrorMsg(
                    isSw
                      ? 'Link ya email bado haijabonyezwa. Fungua Inbox au folda ya Spam / Junk, bonyeza link ya uthibitisho, kisha bonyeza kitufe hiki tena.'
                      : 'Email link not clicked yet. Open your Inbox or Spam / Junk folder, click the link, then press this button again.'
                  );
                }
              } catch (err) {
                setErrorMsg(
                  err instanceof Error
                    ? err.message
                    : isSw
                    ? 'Imeshindwa kukagua hali ya uthibitisho.'
                    : 'Unable to check verification status.'
                );
              } finally {
                setBusy(false);
              }
            }}
            className="flex-1 py-2.5 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>
              {busy
                ? isSw
                  ? 'Inakagua...'
                  : 'Checking...'
                : isSw
                ? 'Nimeshathibitisha — Endelea'
                : 'I Verified — Continue'}
            </span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setErrorMsg(null);
              setInfoMsg(null);
              try {
                await sendCloudVerificationEmail(user);
                setInfoMsg(
                  isSw
                    ? `Link ya uthibitisho imetumwa tena kwenda ${user.email}. Kagua Inbox, Spam au Junk.`
                    : `Verification link resent to ${user.email}. Check Inbox, Spam or Junk.`
                );
              } catch (err) {
                setErrorMsg(
                  err instanceof Error
                    ? err.message
                    : isSw
                    ? 'Haikuweza kutuma link ya uthibitisho kwa sasa.'
                    : 'Could not resend verification email right now.'
                );
              } finally {
                setBusy(false);
              }
            }}
            className="py-2.5 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-900 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{isSw ? 'Tuma Link Tena' : 'Resend Link'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setErrorMsg(null);
              setInfoMsg(null);
              void signOutCloudEmail();
            }}
            className="py-2.5 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{isSw ? 'Toka' : 'Sign Out'}</span>
          </button>
        </div>

        {/* Fast Google Sign-In Fallback */}
        <div className="pt-2 border-t border-amber-200/80 space-y-1.5">
          <p className="text-[11px] text-slate-600 text-center">
            {isSw
              ? 'Unakwama kusubiri email? Ingia moja kwa moja na Google bila kuthibitisha link:'
              : 'Stuck waiting for the email? Sign in directly with Google instead:'}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setErrorMsg(null);
              setInfoMsg(null);
              try {
                const signedUser = await signInWithGoogleEmail();
                if (signedUser.emailVerified) {
                  onVerified?.(signedUser);
                }
                onAuthenticated?.(signedUser);
              } catch (err) {
                setErrorMsg(
                  err instanceof Error
                    ? err.message
                    : isSw
                    ? 'Kuingia kwa Google kumesitishwa au kumezuiwa.'
                    : 'Google sign-in was cancelled or blocked.'
                );
              } finally {
                setBusy(false);
              }
            }}
            className="w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <LogIn className="h-3.5 w-3.5 text-white" />
            <span>
              {isSw ? 'Ingia kwa Google (Haraka zaidi)' : 'Continue with Google (Instant)'}
            </span>
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (mode === 'reset') {
      setBusy(true);
      try {
        await sendCloudPasswordReset(email);
        setInfoMsg(
          isSw
            ? `Link ya kubadili neno la siri imetumwa kwenda ${email.trim().toLowerCase()}. Kagua Inbox au Spam.`
            : `Password reset link sent to ${email.trim().toLowerCase()}. Check Inbox or Spam.`
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isSw
            ? 'Imeshindwa kutuma link ya kubadili neno la siri.'
            : 'Unable to send reset link.'
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'signup' && password !== confirmPassword) {
      setErrorMsg(
        isSw
          ? 'Maneno ya siri hayafanani. Tafadhali andika neno la siri lilelile katika sehemu zote mbili.'
          : 'Passwords do not match. Please type the same password in both fields.'
      );
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const res = await registerWithEmailPassword(email, password, displayName);
        if (res.verificationSent) {
          setInfoMsg(
            isSw
              ? `Akaunti imeundwa! Link ya uthibitisho imetumwa kwenda ${res.user.email}.`
              : `Account created! Verification link sent to ${res.user.email}.`
          );
        } else {
          setInfoMsg(
            isSw
              ? 'Akaunti imeundwa! Bonyeza "Tuma Link Tena" hapa chini kama hujaona email ya uthibitisho.'
              : 'Account created! Click "Resend Link" below if you do not see the verification email.'
          );
        }
        onAuthenticated?.(res.user);
      } else {
        const signedIn = await signInWithEmailPassword(email, password);
        if (signedIn.emailVerified) {
          onVerified?.(signedIn);
        }
        onAuthenticated?.(signedIn);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isSw
          ? 'Imeshindwa kuingia.'
          : 'Authentication failed.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {!compact && (
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 leading-relaxed">
          {isSw ? (
            <>
              Ingia au fungua akaunti ya bure kwa <strong>Email &amp; Neno la Siri</strong> ili biashara yako iweke
              nakala mtandaoni moja kwa moja na irejeshwe papo hapo kwenye simu au kompyuta yoyote mpya.
            </>
          ) : (
            <>
              Sign in or create a free account with <strong>Email &amp; Password</strong> so your business automatically
              backs up online and recovers instantly on any new phone or computer.
            </>
          )}
        </div>
      )}

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
        <button
          type="button"
          onClick={() => {
            setMode('signin');
            setErrorMsg(null);
            setInfoMsg(null);
          }}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
            mode === 'signin'
              ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {isSw ? 'Ingia' : 'Sign In'}
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signup');
            setErrorMsg(null);
            setInfoMsg(null);
          }}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
            mode === 'signup'
              ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {isSw ? 'Fungua Akaunti' : 'Create Account'}
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('reset');
            setErrorMsg(null);
            setInfoMsg(null);
          }}
          className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
            mode === 'reset'
              ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {isSw ? 'Badili Password' : 'Reset Password'}
        </button>
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-400 text-slate-900 text-[11px] flex items-start gap-2">
          <AlertTriangle className="h-3.5 w-3.5 text-slate-900 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {infoMsg && (
        <div className="p-2.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-900 text-[11px] flex items-start gap-2">
          <CheckCircle2 className="h-3.5 w-3.5 text-slate-900 shrink-0 mt-0.5" />
          <span>{infoMsg}</span>
        </div>
      )}

      <form onSubmit={e => void handleSubmit(e)} className="space-y-2.5">
        {mode === 'signup' && (
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
              {isSw ? 'Jina la Duka au Mmiliki' : 'Shop or Owner Name'}
            </label>
            <div className="relative">
              <Store className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                placeholder={isSw ? 'mf. Mama Asha General Supplies' : 'e.g. Mama Asha General Supplies'}
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
            {isSw ? 'Anwani ya Email' : 'Email Address'}
          </label>
          <div className="relative">
            <Mail className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="jina@mfano.com"
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
            />
          </div>
        </div>

        {mode !== 'reset' && (
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
              {isSw
                ? `Neno la Siri ${mode === 'signup' ? '(Angalau herufi 6)' : ''}`
                : `Password ${mode === 'signup' ? '(Min 6 characters)' : ''}`}
            </label>
            <div className="relative">
              <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder={isSw ? 'Weka neno la siri' : 'Enter password'}
                className="w-full pl-8 pr-9 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
              />
              <button
                type="button"
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                tabIndex={-1}
                aria-label={
                  showPassword
                    ? isSw
                      ? 'Ficha neno la siri'
                      : 'Hide password'
                    : isSw
                    ? 'Onyesha neno la siri'
                    : 'Show password'
                }
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        )}

        {mode === 'signup' && (
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
              {isSw ? 'Thibitisha Neno la Siri' : 'Confirm Password'}
            </label>
            <div className="relative">
              <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder={isSw ? 'Rudia neno la siri' : 'Repeat password'}
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs disabled:opacity-50"
        >
          {mode === 'signup' ? (
            <>
              <UserPlus className="h-4 w-4" />
              <span>
                {busy
                  ? isSw
                    ? 'Inaunda Akaunti...'
                    : 'Creating Account...'
                  : isSw
                  ? 'Fungua Akaunti & Tuma Uthibitisho'
                  : 'Create Account & Send Verification'}
              </span>
            </>
          ) : mode === 'reset' ? (
            <>
              <KeyRound className="h-4 w-4" />
              <span>
                {busy
                  ? isSw
                    ? 'Inatuma Link...'
                    : 'Sending Reset Link...'
                  : isSw
                  ? 'Tuma Link ya Kubadili Password'
                  : 'Send Password Reset Email'}
              </span>
            </>
          ) : (
            <>
              <LogIn className="h-4 w-4" />
              <span>
                {busy
                  ? isSw
                    ? 'Inaingia...'
                    : 'Signing In...'
                  : isSw
                  ? 'Ingia kwa Email & Neno la Siri'
                  : 'Sign In with Email & Password'}
              </span>
            </>
          )}
        </button>
      </form>

      <div className="relative flex items-center py-0.5">
        <div className="flex-grow border-t border-slate-200" />
        <span className="shrink-0 px-2.5 text-[10px] font-bold uppercase text-slate-400">
          {isSw ? 'Au' : 'Or'}
        </span>
        <div className="flex-grow border-t border-slate-200" />
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErrorMsg(null);
          setInfoMsg(null);
          try {
            const signedUser = await signInWithGoogleEmail();
            if (signedUser.emailVerified) {
              onVerified?.(signedUser);
            }
            onAuthenticated?.(signedUser);
          } catch (err) {
            setErrorMsg(
              err instanceof Error
                ? err.message
                : isSw
                ? 'Kuingia kwa Google kumesitishwa au kumezuiwa.'
                : 'Google sign-in was cancelled or blocked.'
            );
          } finally {
            setBusy(false);
          }
        }}
        className="w-full py-2 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        <LogIn className="h-3.5 w-3.5 text-white" />
        <span>
          {isSw ? 'Endelea kwa Google (Haraka zaidi)' : 'Continue with Google (Fastest)'}
        </span>
      </button>
    </div>
  );
};
