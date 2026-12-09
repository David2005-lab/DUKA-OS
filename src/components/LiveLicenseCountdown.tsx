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
    const isWarning = !remaining.isLifetime && (remaining.expired || remaining.days <= 3);

    return (
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs">
        {/* Left: Real-Time Current Date & Clock */}
        <div className="flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Clock className="h-5 w-5 text-blue-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {sw ? 'Muda na Tarehe Halisi' : 'Real-Time Date & Clock'}
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {sw ? 'Mubashara' : 'Live'}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 mt-0.5">
              <span className="text-lg sm:text-xl font-bold font-mono tabular-nums text-slate-900 tracking-tight">
                {timeLabel}
              </span>
              <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <span>{dateLabel}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Right: Real-Time License Countdown */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 lg:gap-4 border-t lg:border-t-0 lg:border-l border-slate-200 pt-3 lg:pt-0 lg:pl-5">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              <KeyRound className="h-3.5 w-3.5 text-slate-500" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {license.isTrial
                  ? sw
                    ? 'Muda wa Majaribio Bure'
                    : 'Free Trial Countdown'
                  : sw
                  ? `Kifurushi cha ${TIER_CONFIGS[license.tier].name}`
                  : `${TIER_CONFIGS[license.tier].name} Countdown`}
              </span>
            </div>
            <div className="text-[11px] text-slate-500">
              {remaining.isLifetime
                ? sw
                  ? 'Leseni ya Maisha — Haina Kikomo cha Muda'
                  : 'Lifetime License — No Expiration'
                : sw
                ? `Mwisho: ${license.expiresAt}`
                : `Expires: ${license.expiresAt}`}
            </div>
          </div>

          {remaining.revoked ? (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {sw ? 'Leseni Imefutwa' : 'License Revoked'}
            </div>
          ) : remaining.clockTampered ? (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
              {sw ? 'Saa ya Kifaa Imepishana' : 'Device Clock Mismatch'}
            </div>
          ) : remaining.expired ? (
            <button
              type="button"
              onClick={onManageLicense}
              className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              {sw ? 'Imeisha Muda — Weka Kifunguo' : 'Expired — Enter Key'}
            </button>
          ) : remaining.isLifetime ? (
            <div className="px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              {sw ? 'Hai Milele' : 'Active Lifetime'}
            </div>
          ) : (
            <button
              type="button"
              onClick={onManageLicense}
              className={`grid grid-cols-4 gap-1.5 sm:gap-2 text-center cursor-pointer rounded-xl p-1.5 border transition-colors ${
                isWarning
                  ? 'bg-amber-50/80 border-amber-200 hover:bg-amber-100/70'
                  : 'bg-slate-50 border-slate-200 hover:bg-slate-100/80'
              }`}
              title={sw ? 'Bonyeza kuona au kuongeza muda wa leseni' : 'Click to manage or renew license'}
            >
              {[
                { val: pad2(remaining.days), label: sw ? 'Siku' : 'Days' },
                { val: pad2(remaining.hours), label: sw ? 'Saa' : 'Hrs' },
                { val: pad2(remaining.minutes), label: sw ? 'Dakika' : 'Min' },
                { val: pad2(remaining.seconds), label: sw ? 'Sekunde' : 'Sec' }
              ].map(unit => (
                <div
                  key={unit.label}
                  className="bg-white border border-slate-200/80 rounded-lg px-2.5 py-1.5 min-w-[54px] shadow-2xs"
                >
                  <div
                    className={`text-sm sm:text-base font-bold font-mono tabular-nums leading-none ${
                      isWarning ? 'text-amber-700' : 'text-slate-900'
                    }`}
                  >
                    {unit.val}
                  </div>
                  <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400 mt-1">
                    {unit.label}
                  </div>
                </div>
              ))}
            </button>
          )}
        </div>
      </div>
    );
  }

  // variant === 'status' (inside SubscriptionModal summary bar)
  if (remaining.revoked) {
    return <strong className="text-rose-600">{sw ? 'Leseni Imefutwa' : 'License Revoked'}</strong>;
  }
  if (remaining.clockTampered) {
    return (
      <strong className="text-rose-600">
        {sw ? 'Tarehe/Saa ya Kifaa Imepishana' : 'Device Clock Rollback'}
      </strong>
    );
  }
  if (remaining.expired) {
    return (
      <strong className="text-rose-600">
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
      <span className="font-mono tabular-nums text-slate-700 font-semibold">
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
