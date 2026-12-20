import React from 'react';
import { BusinessConfig } from '../../types';
import { formatWhatsAppDisplay, isValidWhatsAppNumber } from '../../utils/phone';

/**
 * Shared Realistic Stationery & Print Primitives for Duka OS Business Documents.
 * Designed for authentic A4 commercial printouts, PDF exports, and preview cards.
 */

export type DocumentTemplateTone = 'Modern' | 'Classic' | 'Luxury';

interface OfficialRubberStampProps {
  label: string;
  subLabel?: string;
  tone?: 'paid' | 'pending' | 'partial' | 'quote' | 'overdue' | 'verified';
  className?: string;
}

const STAMP_COLORS: Record<NonNullable<OfficialRubberStampProps['tone']>, { stroke: string; text: string; bg: string }> = {
  paid: { stroke: '#047857', text: '#047857', bg: 'rgba(16, 185, 129, 0.06)' },
  verified: { stroke: '#0f172a', text: '#0f172a', bg: 'rgba(15, 23, 42, 0.04)' },
  pending: { stroke: '#b45309', text: '#b45309', bg: 'rgba(245, 158, 11, 0.06)' },
  partial: { stroke: '#1d4ed8', text: '#1d4ed8', bg: 'rgba(37, 99, 235, 0.06)' },
  quote: { stroke: '#334155', text: '#334155', bg: 'rgba(51, 65, 85, 0.05)' },
  overdue: { stroke: '#b91c1c', text: '#b91c1c', bg: 'rgba(220, 38, 38, 0.06)' }
};

export function OfficialRubberStamp({
  label,
  subLabel,
  tone = 'verified',
  className = ''
}: OfficialRubberStampProps) {
  const colors = STAMP_COLORS[tone];
  return (
    <div
      className={`inline-flex flex-col items-center justify-center px-3.5 py-1.5 rounded-sm select-none pointer-events-none ${className}`}
      style={{
        border: `2.5px solid ${colors.stroke}`,
        outline: `1px solid ${colors.stroke}`,
        outlineOffset: '2px',
        backgroundColor: colors.bg,
        color: colors.text,
        transform: 'rotate(-7deg)',
        opacity: 0.9
      }}
    >
      <span className="text-[13px] font-black tracking-[0.18em] uppercase leading-none">
        {label}
      </span>
      {subLabel && (
        <span className="text-[7.5px] font-mono font-bold tracking-[0.14em] uppercase mt-1 leading-none">
          {subLabel}
        </span>
      )}
    </div>
  );
}

interface CompanySealSvgProps {
  profile?: Partial<BusinessConfig> | null;
  size?: number;
}

/**
 * Renders a realistic circular rubber ink company seal SVG using the business's name and TIN.
 */
export function CompanySealSvg({ profile, size = 92 }: CompanySealSvgProps) {
  const businessName = (profile?.name || 'DUKA OS').toUpperCase().slice(0, 26);
  const stampCaption = (profile?.companyStamp || 'OFFICIAL SEAL').toUpperCase().slice(0, 24);
  const tinLine =
    profile?.tinNumber && profile.tinNumber !== '000-000-000'
      ? `TIN: ${profile.tinNumber}`
      : (profile?.region || 'DAR ES SALAAM').toUpperCase();
  const pathId = `seal-arc-${businessName.replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'DUKA'}`;
  const bottomPathId = `seal-arc-bot-${businessName.replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'DUKA'}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      className="select-none pointer-events-none mx-auto"
      aria-label="Official Company Seal"
      style={{ transform: 'rotate(-8deg)', opacity: 0.88 }}
    >
      <defs>
        <path id={pathId} d="M 18,60 A 42,42 0 1,1 102,60" />
        <path id={bottomPathId} d="M 102,60 A 42,42 0 1,1 18,60" />
      </defs>
      {/* Double concentric ink rings */}
      <circle cx="60" cy="60" r="56" fill="rgba(30, 58, 138, 0.03)" stroke="#1e3a8a" strokeWidth="2.4" />
      <circle cx="60" cy="60" r="51.5" fill="none" stroke="#1e3a8a" strokeWidth="0.9" />
      <circle cx="60" cy="60" r="33" fill="none" stroke="#1e3a8a" strokeWidth="1" strokeDasharray="2 1.5" />

      {/* Top curved business name */}
      <text fill="#1e3a8a" fontSize="8" fontWeight="800" letterSpacing="1.2" fontFamily="ui-sans-serif, system-ui, sans-serif">
        <textPath href={`#${pathId}`} startOffset="50%" textAnchor="middle">
          {businessName}
        </textPath>
      </text>

      {/* Bottom curved region/TIN */}
      <text fill="#1e3a8a" fontSize="7" fontWeight="700" letterSpacing="1" fontFamily="ui-monospace, monospace">
        <textPath href={`#${bottomPathId}`} startOffset="50%" textAnchor="middle">
          {tinLine}
        </textPath>
      </text>

      {/* Center stamp label */}
      <text
        x="60"
        y="55"
        textAnchor="middle"
        fill="#1e3a8a"
        fontSize="6.5"
        fontWeight="900"
        letterSpacing="0.8"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        OFFICIAL
      </text>
      <text
        x="60"
        y="65"
        textAnchor="middle"
        fill="#1e3a8a"
        fontSize="7"
        fontWeight="900"
        letterSpacing="0.7"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        {stampCaption.length > 14 ? 'VERIFIED SEAL' : stampCaption}
      </text>
      <line x1="36" y1="70.5" x2="84" y2="70.5" stroke="#1e3a8a" strokeWidth="0.8" />
      <text
        x="60"
        y="78"
        textAnchor="middle"
        fill="#1e3a8a"
        fontSize="5.5"
        fontWeight="700"
        letterSpacing="0.6"
        fontFamily="ui-monospace, monospace"
      >
        AUTHORIZED
      </text>
    </svg>
  );
}

interface DocumentLetterheadProps {
  profile?: Partial<BusinessConfig> | null;
  documentTitle: string;
  documentSubtitle?: string;
  documentNumber: string;
  metaRows: { label: string; value: string; mono?: boolean }[];
  tone?: DocumentTemplateTone;
}

/**
 * Authentic A4 corporate letterhead header block with logo/monogram, tax IDs,
 * WhatsApp line, and structured document number/metadata grid.
 */
export function DocumentLetterhead({
  profile,
  documentTitle,
  documentSubtitle,
  documentNumber,
  metaRows,
  tone = 'Modern'
}: DocumentLetterheadProps) {
  const businessName = profile?.name?.trim() || 'DUKA OS ENTERPRISE';
  const initials = businessName
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0] || '')
    .join('')
    .toUpperCase() || 'DO';

  const displayWhatsapp = isValidWhatsAppNumber(profile?.whatsapp)
    ? formatWhatsAppDisplay(profile?.whatsapp)
    : '';
  const displayPhone = profile?.phone?.trim() && profile.phone !== '+255 754 000 111'
    ? profile.phone.trim()
    : '';

  const headerAccent =
    tone === 'Luxury'
      ? 'bg-slate-950'
      : tone === 'Classic'
      ? 'bg-slate-900'
      : 'bg-slate-900';

  const titleClass =
    tone === 'Luxury' || tone === 'Classic'
      ? 'font-serif tracking-wide text-slate-950'
      : 'font-sans tracking-tight text-slate-900';

  return (
    <div className="invoice-header print-avoid-break">
      {/* Top stationery rule */}
      <div className={`h-1.5 w-full rounded-t-sm ${headerAccent} mb-5`} />

      <div className="flex flex-col sm:flex-row justify-between items-start gap-5 pb-5 border-b border-slate-300">
        {/* Left: Brand Identity & Registered Contacts */}
        <div className="flex items-start gap-3.5 min-w-0">
          {profile?.logoUrl ? (
            <img
              src={profile.logoUrl}
              alt={`${businessName} Logo`}
              referrerPolicy="no-referrer"
              className="h-14 w-14 object-contain rounded-md border border-slate-200 bg-white p-1 shrink-0"
            />
          ) : (
            <div className="h-12 w-12 rounded-md bg-slate-900 text-white flex items-center justify-center font-extrabold text-sm tracking-wider shrink-0">
              {initials}
            </div>
          )}

          <div className="min-w-0 space-y-0.5">
            <h1 className={`text-lg font-extrabold leading-tight uppercase text-slate-900 ${tone !== 'Modern' ? 'font-serif' : ''}`}>
              {businessName}
            </h1>
            {profile?.category && (
              <div className="text-[10px] font-medium text-slate-500">
                {profile.category}
              </div>
            )}
            <div className="text-[10px] text-slate-600 leading-relaxed pt-1 space-y-0.5">
              {(profile?.address || profile?.region) && (
                <div>
                  {[profile?.address, profile?.district, profile?.region, profile?.country || 'Tanzania']
                    .filter(Boolean)
                    .join(', ')}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[9.5px] text-slate-700">
                {profile?.tinNumber && profile.tinNumber !== '000-000-000' && (
                  <span>TIN: <strong>{profile.tinNumber}</strong></span>
                )}
                {profile?.vatNumber && profile.vatNumber !== '00-000000' && (
                  <span>VRN: <strong>{profile.vatNumber}</strong></span>
                )}
                {profile?.regNumber && (
                  <span>REG: <strong>{profile.regNumber}</strong></span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[9.5px] text-slate-600">
                {displayPhone && <span>Tel: <strong className="font-mono text-slate-800">{displayPhone}</strong></span>}
                {displayWhatsapp && <span>WhatsApp: <strong className="font-mono text-emerald-700">{displayWhatsapp}</strong></span>}
                {profile?.email && <span>{profile.email}</span>}
                {profile?.website && <span>{profile.website.replace(/^https?:\/\//, '')}</span>}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Document Title & Metadata Table */}
        <div className="text-left sm:text-right shrink-0 w-full sm:w-auto">
          <div className={`text-xl font-black uppercase leading-none ${titleClass}`}>
            {documentTitle}
          </div>
          {documentSubtitle && (
            <div className="text-[9.5px] text-slate-500 mt-1 font-medium">
              {documentSubtitle}
            </div>
          )}
          <div className="mt-2.5 inline-block text-left sm:text-right border border-slate-200 bg-slate-50/80 rounded-md px-3 py-2 min-w-[195px]">
            <div className="flex justify-between gap-4 text-[10px] pb-1 mb-1 border-b border-slate-200">
              <span className="text-slate-500 font-semibold">No.</span>
              <span className="font-mono font-extrabold text-slate-900 tabular-nums">{documentNumber}</span>
            </div>
            <div className="space-y-0.5">
              {metaRows.map((row) => (
                <div key={row.label} className="flex justify-between gap-4 text-[9.5px]">
                  <span className="text-slate-500">{row.label}:</span>
                  <span className={`font-semibold text-slate-800 ${row.mono !== false ? 'font-mono tabular-nums' : ''}`}>
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface PaymentDetailsStripProps {
  profile?: Partial<BusinessConfig> | null;
  language?: 'EN' | 'SW';
}

export function PaymentDetailsStrip({ profile, language = 'EN' }: PaymentDetailsStripProps) {
  const sw = language === 'SW';
  const hasLipa = Boolean(profile?.lipaNamba?.trim());
  const displayWhatsapp = isValidWhatsAppNumber(profile?.whatsapp)
    ? formatWhatsAppDisplay(profile?.whatsapp)
    : '';

  if (!hasLipa && !displayWhatsapp) return null;

  return (
    <div className="print-avoid-break rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-[10px]">
      {hasLipa && (
        <div className="space-y-0.5">
          <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
            {sw ? 'Maelekezo ya Malipo' : 'Payment Instructions'}
          </div>
          <div className="text-slate-800 font-semibold flex flex-wrap items-center gap-x-2">
            <span>{profile?.lipaNetwork || 'Lipa Namba'}:</span>
            <span className="font-mono font-extrabold text-slate-950 tracking-wider tabular-nums">
              {profile?.lipaNamba}
            </span>
            {profile?.lipaAccountName && (
              <span className="text-slate-600">({profile.lipaAccountName})</span>
            )}
          </div>
        </div>
      )}
      {displayWhatsapp && (
        <div className="text-left sm:text-right space-y-0.5">
          <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
            {sw ? 'Uthibitisho wa Malipo (WhatsApp)' : 'Payment Confirmation (WhatsApp)'}
          </div>
          <div className="font-mono font-bold text-emerald-700 tabular-nums">
            {displayWhatsapp}
          </div>
        </div>
      )}
    </div>
  );
}

interface DocumentSignatureRowProps {
  profile?: Partial<BusinessConfig> | null;
  preparedBy?: string;
  customerLabel?: string;
  customerSignature?: string;
  sellerSignature?: string;
  dateLabel?: string;
  language?: 'EN' | 'SW';
}

export function DocumentSignatureRow({
  profile,
  preparedBy,
  customerLabel,
  customerSignature,
  sellerSignature,
  dateLabel,
  language = 'EN'
}: DocumentSignatureRowProps) {
  const sw = language === 'SW';
  return (
    <div className="signature-block print-avoid-break grid grid-cols-3 gap-5 pt-5 border-t border-slate-300 items-end text-[10px]">
      {/* Prepared / Authorized Seller */}
      <div className="text-center space-y-1.5">
        <div className="min-h-[42px] flex items-end justify-center pb-1 border-b border-slate-400">
          <span className="font-serif italic text-[13px] font-semibold text-slate-800 leading-none">
            {sellerSignature || preparedBy || 'Authorized Officer'}
          </span>
        </div>
        <div className="font-bold text-slate-800 text-[9.5px] uppercase tracking-wider">
          {sw ? 'Imeandaliwa na' : 'Authorized Signatory'}
        </div>
        <div className="text-[8.5px] text-slate-500 font-mono">
          {dateLabel || new Date().toISOString().split('T')[0]}
        </div>
      </div>

      {/* Authentic Circular Company Seal */}
      <div className="text-center flex flex-col items-center justify-end">
        <CompanySealSvg profile={profile} size={86} />
        <div className="text-[8.5px] font-bold uppercase tracking-wider text-slate-500 mt-1">
          {sw ? 'Muhuri Rasmi' : 'Official Stamp'}
        </div>
      </div>

      {/* Customer / Receiver */}
      <div className="text-center space-y-1.5">
        <div className="min-h-[42px] flex items-end justify-center pb-1 border-b border-slate-400">
          <span className="font-serif italic text-[13px] font-semibold text-slate-600 leading-none">
            {customerSignature && customerSignature !== 'UNSIGNED' ? customerSignature : ''}
          </span>
        </div>
        <div className="font-bold text-slate-800 text-[9.5px] uppercase tracking-wider">
          {customerLabel || (sw ? 'Sahihi ya Mteja' : 'Received By / Customer')}
        </div>
        <div className="text-[8.5px] text-slate-500 font-mono">
          {sw ? 'Tarehe: _______________' : 'Date: _______________'}
        </div>
      </div>
    </div>
  );
}
