import React, { useEffect, useState } from 'react';
import { Calendar, Clock, KeyRound } from 'lucide-react';
import { LanguageCode } from '../types';
import {
  LicenseInfo,
  LicenseTimeRemaining,
  TIER_CONFIGS,
  getEffectiveNowMs,
  getLicenseTimeRemaining
} from '../utils/licenseManager';

interface LiveLicenseCountdownProps {
  license: LicenseInfo;
  language: LanguageCode;
  variant: 'badge' | 'banner' | 'status' | 'dashboard';
  onManageLicense?: () => void;
}

const pad2 = (n: number): string => String(Math.max(0, n)).padStart(2, '0');

const SW_DAYS = ['Jumapili', 'Jumatatu', 'Jumanne', 'Jumatano', 'Alhamisi', 'Ijumaa', 'Jumamosi'];
const SW_MONTHS = [
  'Januari',
  'Februari',
  'Machi',
  'Aprili',
  'Mei',
  'Juni',
  'Julai',
  'Agosti',
  'Septemba',
  'Oktoba',
  'Novemba',
  'Desemba'
];

const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatLiveDateTime(ms: number, sw: boolean): { dateLabel: string; timeLabel: string } {
  const d = new Date(ms);
  const dayName = sw ? SW_DAYS[d.getDay()] : EN_DAYS[d.getDay()];
  const monthName = sw ? SW_MONTHS[d.getMonth()] : EN_MONTHS[d.getMonth()];
  const dateNum = pad2(d.getDate());
  const year = d.getFullYear();
  const timeLabel = `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  return {
    dateLabel: `${dayName}, ${dateNum} ${monthName} ${year}`,
    timeLabel
  };
}

const LiveLicenseCountdown: React.FC<LiveLicenseCountdownProps> = ({
  license,
  language,
  variant,
  onManageLicense
}) => {
  const sw = language === 'SW';
  const [remaining, setRemaining] = useState<LicenseTimeRemaining>(() =>
    getLicenseTimeRemaining(license)
  );
  const [nowMs, setNowMs] = useState<number>(() => getEffectiveNowMs());

  useEffect(() => {
    const refresh = () => {
      setNowMs(getEffectiveNowMs());
      setRemaining(getLicenseTimeRemaining(license));
    };
    refresh();
    const timer = window.setInterval(refresh, 1000);
    window.addEventListener('license-updated', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('license-updated', refresh);
    };
  }, [license]);

  if (variant === 'badge') {
    if (remaining.isLifetime) return null;
    if (remaining.revoked) {
      return <span className="text-[10px] opacity-90 font-mono">({sw ? 'Imefutwa' : 'Revoked'})</span>;
    }
    if (remaining.clockTampered) {
      return <span className="text-[10px] opacity-90 font-mono">({sw ? 'Saa ya Kifaa' : 'Clock'})</span>;
    }
    if (remaining.expired) {
      return <span className="text-[10px] opacity-90 font-mono">({sw ? 'Imeisha' : 'Expired'})</span>;
    }
    return (
      <span className="text-[10px] opacity-85 font-mono tabular-nums">
        ({remaining.days > 0 ? `${remaining.days}${sw ? 's' : 'd'} ` : ''}
        {pad2(remaining.hours)}:{pad2(remaining.minutes)}:{pad2(remaining.seconds)})
      </span>
    );
  }

  if (variant === 'banner') {
    if (remaining.isLifetime || remaining.expired || remaining.revoked || remaining.clockTampered) {
      return null;
    }
    return (
      <span className="font-mono tabular-nums font-bold">
        {sw
          ? `Siku ${remaining.days}, Saa ${pad2(remaining.hours)}:${pad2(remaining.minutes)}:${pad2(remaining.seconds)} zimebaki`
          : `${remaining.days}d ${pad2(remaining.hours)}h ${pad2(remaining.minutes)}m ${pad2(remaining.seconds)}s left`}
      </span>
    );
  }

  if (variant === 'dashboard') {
    const { dateLabel, timeLabel } = formatLiveDateTime(nowMs, sw);
    const spacedTimeLabel = timeLabel.split(':').join(' : ');
    const isWarning = !remaining.isLifetime && (remaining.expired || remaining.days <= 3);

    return (
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-2xs">
        {/* Left: Real-Time Current Date & Clock */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Clock className="h-4.5 w-4.5 text-white" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {sw ? 'MUDA NA TAREHE HALISI' : 'REAL-TIME CLOCK & DATE'}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {sw ? 'Mubashara' : 'Live'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 tracking-tight">
                {spacedTimeLabel}
              </span>
              <span className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>{dateLabel}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right: License Package & Status */}
        <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 border-t md:border-t-0 md:border-l border-slate-100 pt-2.5 md:pt-0 md:pl-5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-800">
              <KeyRound className={`h-3.5 w-3.5 shrink-0 ${isWarning ? 'text-red-500' : 'text-slate-400'}`} />
              <span>
                {license.isTrial
                  ? sw
                    ? 'KIFURUSHI CHA MAJARIBIO BURE'
                    : 'FREE TRIAL PACKAGE'
                  : sw
                  ? `KIFURUSHI CHA ${TIER_CONFIGS[license.tier].name.toUpperCase()}`
                  : `${TIER_CONFIGS[license.tier].name.toUpperCase()}`}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {remaining.isLifetime
                ? sw
                  ? 'Leseni ya Maisha — Haina Kikomo cha Muda'
                  : 'Lifetime License — Unlimited Duration'
                : sw
                ? `Mwisho: ${license.expiresAt}`
                : `Expires: ${license.expiresAt}`}
            </div>
          </div>

          {remaining.revoked ? (
            <span className="px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              {sw ? 'Leseni Imefutwa' : 'License Revoked'}
            </span>
          ) : remaining.clockTampered ? (
            <span className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
              {sw ? 'Saa ya Kifaa Imepishana' : 'Clock Mismatch'}
            </span>
          ) : remaining.expired ? (
            <button
              type="button"
              onClick={onManageLicense}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
            >
              {sw ? 'Imeisha Muda — Weka Kifunguo' : 'Expired — Enter Key'}
            </button>
          ) : remaining.isLifetime ? (
            <button
              type="button"
              onClick={onManageLicense}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-xs font-bold cursor-pointer whitespace-nowrap transition-colors"
            >
              {sw ? 'Hai Milele' : 'Active Lifetime'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onManageLicense}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-mono font-bold tabular-nums cursor-pointer transition-colors whitespace-nowrap ${
                isWarning
                  ? 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                  : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
              }`}
              title={sw ? 'Bonyeza kuona au kuongeza muda wa leseni' : 'Click to manage or renew license'}
            >
              <span>
                {pad2(remaining.days)}
                {sw ? 's' : 'd'} : {pad2(remaining.hours)}
                {sw ? 'h' : 'h'} : {pad2(remaining.minutes)}m : {pad2(remaining.seconds)}s
              </span>
              <span className="text-[11px] font-sans font-semibold ml-1">
                {sw ? 'Dhibiti' : 'Manage'}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // variant === 'status' (inside SubscriptionModal summary bar)
  if (remaining.revoked) {
    return <strong className="text-red-700">{sw ? 'Leseni Imefutwa' : 'License Revoked'}</strong>;
  }
  if (remaining.clockTampered) {
    return (
      <strong className="text-amber-700">
        {sw ? 'Tarehe/Saa ya Kifaa Imepishana' : 'Device Clock Rollback'}
      </strong>
    );
  }
  if (remaining.expired) {
    return (
      <strong className="text-red-700">
        {sw ? `Imeisha Muda (${license.expiresAt})` : `Expired (${license.expiresAt})`}
      </strong>
    );
  }
  if (remaining.isLifetime) {
    return <strong className="text-emerald-700">{sw ? 'Leseni ya Maisha' : 'Lifetime License'}</strong>;
  }

  return (
    <span>
      {sw ? 'Mwisho' : 'Expires'} <strong className="text-slate-900">{license.expiresAt}</strong>{' '}
      <span className="font-mono tabular-nums text-blue-700 font-semibold">
        (
        {sw
          ? `Siku ${remaining.days}, Saa ${pad2(remaining.hours)}, Dakika ${pad2(remaining.minutes)}, Sekunde ${pad2(remaining.seconds)} zimebaki`
          : `${remaining.days}d ${pad2(remaining.hours)}h ${pad2(remaining.minutes)}m ${pad2(remaining.seconds)}s left`}
        )
      </span>
    </span>
  );
};

export default LiveLicenseCountdown;
