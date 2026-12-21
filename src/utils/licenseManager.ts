/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Duka OS Enterprise Suite — Subscription, Cryptographic Random Token & Offline License Engine
 * Powered by DEV TEK INNOVATION
 */
import { vaultPut } from './indexedDbVault';

export type LicenseTier = 'Starter' | 'Professional' | 'Enterprise';
export type LicenseStatus = 'Active' | 'Expired' | 'Revoked';

export interface LicenseInfo {
  key: string;
  tier: LicenseTier;
  clientName: string;
  issuedAt: string; // ISO date YYYY-MM-DD
  expiresAt: string; // ISO date YYYY-MM-DD or 'LIFETIME'
  issuedAtMs?: number; // Exact creation epoch ms for realistic live countdown
  expiresAtMs?: number; // Exact expiry epoch ms for realistic live countdown
  maxBranches: number; // 1 for Starter, 3 for Professional, 999 for Enterprise
  durationLabel?: string;
  isTrial?: boolean;
  revoked?: boolean;
  revokedAt?: string;
  keyHash?: string;
  assignedEmail?: string;
  source?: 'key' | 'email';
}

export interface TierConfig {
  id: LicenseTier;
  name: string;
  tagline: string;
  priceLabel: string;
  maxBranches: number;
  maxProducts: number;
  allowBranchTransfers: boolean;
  allowQRStudio: boolean;
  allowedTabs: string[];
  features: string[];
  badgeColor: string;
}

export interface FeaturedPackageOffer {
  tier: LicenseTier;
  basePeriod: '1' | '3' | '6';
  priceTzs: number;
  baseMonths: number;
  bonusMonths: number;
  totalMonths: number;
  baseDurationSw: string;
  baseDurationEn: string;
  priceLabelSw: string;
  priceLabelEn: string;
  offerBadgeSw: string;
  offerBadgeEn: string;
  offerSummarySw: string;
  offerSummaryEn: string;
  totalDurationSw: string;
  totalDurationEn: string;
  recommendedDays: number;
}

export const FEATURED_PACKAGE_OFFERS: Record<LicenseTier, FeaturedPackageOffer> = {
  Starter: {
    tier: 'Starter',
    basePeriod: '1',
    priceTzs: 45000,
    baseMonths: 1,
    bonusMonths: 2,
    totalMonths: 3,
    baseDurationSw: 'Mwezi 1',
    baseDurationEn: '1 Month',
    priceLabelSw: 'TZS 45,000 / mwezi 1',
    priceLabelEn: 'TZS 45,000 / 1 month',
    offerBadgeSw: 'OFA: +2 Miezi Bure',
    offerBadgeEn: 'OFFER: +2 Months Free',
    offerSummarySw: 'Lipia mwezi 1, pata miezi 2 bure (Jumla miezi 3)',
    offerSummaryEn: 'Pay 1 month, get 2 months free (3 months total)',
    totalDurationSw: 'Miezi 3',
    totalDurationEn: '3 Months',
    recommendedDays: 90
  },
  Professional: {
    tier: 'Professional',
    basePeriod: '3',
    priceTzs: 285000,
    baseMonths: 3,
    bonusMonths: 2,
    totalMonths: 5,
    baseDurationSw: 'Miezi 3',
    baseDurationEn: '3 Months',
    priceLabelSw: 'TZS 285,000 / miezi 3',
    priceLabelEn: 'TZS 285,000 / 3 months',
    offerBadgeSw: 'OFA: +2 Miezi Bure',
    offerBadgeEn: 'OFFER: +2 Months Free',
    offerSummarySw: 'Lipia miezi 3, pata miezi 2 bure (Jumla miezi 5)',
    offerSummaryEn: 'Pay 3 months, get 2 months free (5 months total)',
    totalDurationSw: 'Miezi 5',
    totalDurationEn: '5 Months',
    recommendedDays: 150
  },
  Enterprise: {
    tier: 'Enterprise',
    basePeriod: '6',
    priceTzs: 1080000,
    baseMonths: 6,
    bonusMonths: 6,
    totalMonths: 12,
    baseDurationSw: 'Miezi 6',
    baseDurationEn: '6 Months',
    priceLabelSw: 'TZS 1,080,000 / miezi 6',
    priceLabelEn: 'TZS 1,080,000 / 6 months',
    offerBadgeSw: 'OFA: +6 Miezi Bure',
    offerBadgeEn: 'OFFER: +6 Months Free',
    offerSummarySw: 'Lipia miezi 6, pata miezi 6 bure (Jumla mwaka 1)',
    offerSummaryEn: 'Pay 6 months, get 6 months free (12 months total)',
    totalDurationSw: 'Miezi 12 (Mwaka 1)',
    totalDurationEn: '12 Months (1 Year)',
    recommendedDays: 365
  }
};

export const TIER_CONFIGS: Record<LicenseTier, TierConfig> = {
  Starter: {
    id: 'Starter',
    name: 'Starter Package',
    tagline: 'Essential POS & stock control for a single retail shop',
    priceLabel: 'TZS 45,000 / 1 month',
    maxBranches: 1,
    maxProducts: 250,
    allowBranchTransfers: false,
    allowQRStudio: false,
    allowedTabs: ['dashboard', 'pos', 'prices', 'inventory', 'settings', 'backup'],
    features: [
      '1 Retail Branch / Location (Up to 250 Product SKUs)',
      'Point of Sale (POS) & Thermal Receipts',
      'Product & Price Catalog + QR Verification',
      'Inventory Stock & Low-Stock Alerts',
      'Local Data Backup & Offline PWA Mode'
    ],
    badgeColor: 'bg-slate-100 text-slate-800 border-slate-300'
  },
  Professional: {
    id: 'Professional',
    name: 'Professional Package',
    tagline: 'Full billing, CRM, accounting & multi-branch control for growing businesses',
    priceLabel: 'TZS 95,000 / 1 month',
    maxBranches: 3,
    maxProducts: 2500,
    allowBranchTransfers: true,
    allowQRStudio: true,
    allowedTabs: [
      'dashboard',
      'pos',
      'prices',
      'invoices',
      'documents',
      'inventory',
      'crm',
      'suppliers',
      'accounting',
      'settings',
      'backup'
    ],
    features: [
      'Up to 3 Branches & Inter-Branch Stock Transfers',
      'Up to 2,500 Product SKUs & QR Label Studio',
      'Commercial Invoices & Proforma Quotations',
      'Document Center (PDF, WhatsApp & Email Dispatch)',
      'Customers CRM, Suppliers, POs & Staff HR',
      'Double-Entry Accounting & Financial Ledgers'
    ],
    badgeColor: 'bg-teal-50 text-teal-800 border-teal-200'
  },
  Enterprise: {
    id: 'Enterprise',
    name: 'Enterprise Unlimited',
    tagline: 'Complete multi-branch ERP with Online Storefront & Business Intelligence',
    priceLabel: 'TZS 180,000 / 1 month',
    maxBranches: 999,
    maxProducts: 999999,
    allowBranchTransfers: true,
    allowQRStudio: true,
    allowedTabs: [
      'dashboard',
      'pos',
      'prices',
      'invoices',
      'documents',
      'ecommerce',
      'inventory',
      'crm',
      'suppliers',
      'accounting',
      'aiAssistant',
      'settings',
      'backup'
    ],
    features: [
      'Unlimited Branches, Warehouses & Product SKUs',
      'All Professional ERP, QR Studio & Accounting Modules',
      'B2B / B2C Digital Online Storefront',
      'Business Intelligence & Executive Analytics',
      'Priority DEV TEK INNOVATION Support & Custom Seals'
    ],
    badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200'
  }
};

export function getPackageTotalTzs(
  tier: LicenseTier,
  period: '1' | '3' | '6' | '12' | 'LIFETIME'
): { price: number; discountLabel?: string; bonusMonths?: number; totalMonths?: number } {
  if (tier === 'Starter') {
    if (period === '1') {
      return { price: 45000, discountLabel: 'Ofa: +2 Miezi Bure', bonusMonths: 2, totalMonths: 3 };
    }
    if (period === '3') return { price: 135000, discountLabel: 'Okoa 5%' };
    if (period === '6') return { price: 270000, discountLabel: 'Okoa 10%' };
    if (period === '12') return { price: 540000, discountLabel: 'Okoa 15%' };
    return { price: 900000 };
  }
  if (tier === 'Professional') {
    if (period === '1') return { price: 95000 };
    if (period === '3') {
      return { price: 285000, discountLabel: 'Ofa: +2 Miezi Bure', bonusMonths: 2, totalMonths: 5 };
    }
    if (period === '6') return { price: 570000, discountLabel: 'Okoa 10%' };
    if (period === '12') return { price: 1140000, discountLabel: 'Okoa 15%' };
    return { price: 1800000 };
  }
  // Enterprise Unlimited
  if (period === '1') return { price: 180000 };
  if (period === '3') return { price: 540000, discountLabel: 'Okoa 5%' };
  if (period === '6') {
    return { price: 1080000, discountLabel: 'Ofa: +6 Miezi Bure', bonusMonths: 6, totalMonths: 12 };
  }
  if (period === '12') return { price: 2160000, discountLabel: 'Okoa 15%' };
  return { price: 3500000 };
}

const STORAGE_KEY = 'SmartERP_ActiveLicense_v1';
const STORAGE_SEAL_KEY = 'SmartERP_ActiveLicenseSeal_v1';
const GENERATED_HISTORY_KEY = 'SmartERP_DevTekGeneratedLicenses_v1';
const REVOKED_KEYS_STORAGE = 'SmartERP_RevokedLicenseHashes_v1';
const ADMIN_AUDIT_STORAGE = 'SmartERP_AdminLicenseAudit_v1';
const DEVICE_ID_STORAGE = 'SmartERP_DeviceInstallId_v1';
const TRUSTED_CLOCK_STORAGE = 'SmartERP_TrustedClockMs_v1';
const TRUSTED_CLOCK_SEAL_STORAGE = 'SmartERP_TrustedClockSeal_v1';
const LOCAL_CLOCK_MAX_STORAGE = 'SmartERP_LocalClockMaxMs_v2';
const LOCAL_CLOCK_MAX_SEAL_STORAGE = 'SmartERP_LocalClockMaxSeal_v2';
const SERVER_OFFSET_STORAGE = 'SmartERP_ServerClockOffsetMs_v2';
const SERVER_OFFSET_SEAL_STORAGE = 'SmartERP_ServerClockOffsetSeal_v2';
const CLOCK_TAMPER_STORAGE = 'SmartERP_ClockTamperFlag_v1';
const CLOCK_POLICY_VERSION_KEY = 'SmartERP_ClockPolicy_v2';

export const TRIAL_MAX_PRODUCTS = 25;
export const TRIAL_MAX_BRANCHES = 1;
const CLOCK_ROLLBACK_TOLERANCE_MS = 6 * 60 * 60 * 1000; // 6h tolerance for legitimate timezone/DST changes

// In-memory server clock offset (never relies solely on device local clock when online)
let serverClockOffsetMs: number | null = null;
let lastVerifiedServerMs: number | null = null;
let lastMonotonicCheckMs = 0;

function toLocalDateString(ms: number): string {
  const d = new Date(ms);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Precomputed SHA-256 digest of the administrator entry key (never stored in plain text)
const ADMIN_ENTRY_KEY_SHA256 = '25a92b69e2cfeec4ed5e4d870be0c4f2ea56627af1b52306fe4377552f15da87';
const TOKEN_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 unambiguous chars
const TOKEN_SIGN_DOMAIN = 'DUKAOS-CUSTOMER-TOKEN-SIG-V2';

/**
 * Pure TypeScript SHA-256 implementation for synchronous, offline-capable digest verification
 * without storing sensitive keys in plain text.
 */
export function sha256Hex(asciiInput: string): string {
  function rightRotate(value: number, amount: number): number {
    return (value >>> amount) | (value << (32 - amount));
  }

  let ascii = unescape(encodeURIComponent(asciiInput));
  const maxWord = Math.pow(2, 32);
  let i = 0;
  let j = 0;
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  let hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;
  const isComposite: Record<number, number> = {};

  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (i = 0; i < 313; i += candidate) {
        isComposite[i] = candidate;
      }
      hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  ascii += '\x80';
  while ((ascii.length % 64) - 56) ascii += '\x00';
  for (i = 0; i < ascii.length; i++) {
    j = ascii.charCodeAt(i);
    if (j >> 8) return '';
    words[i >> 2] |= j << ((3 - (i % 4)) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash;
    hash = hash.slice(0, 8);

    for (i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash = [(temp1 + temp2) | 0].concat(hash);
      hash[4] = (hash[4] + temp1) | 0;
    }

    for (i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (i = 0; i < 8; i++) {
    for (j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

/**
 * Verifies the Administrator Access Key for unlocking the Pro Master Key Generator.
 * Never reveals or stores the expected key in plain text.
 */
export function verifyAdminMasterAccessKey(input: string): boolean {
  const normalized = (input || '').trim();
  if (!normalized) return false;
  return sha256Hex(normalized) === ADMIN_ENTRY_KEY_SHA256;
}

/**
 * Masks a customer activation key so only the prefix and final 4 characters are shown in logs or tables.
 */
export function maskActivationKey(key: string): string {
  if (!key) return 'DUKAOS-••••-••••-••••';
  const clean = key.trim();
  if (/^DUKAOS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(clean)) {
    const lastGroup = clean.slice(-4).toUpperCase();
    return `DUKAOS-••••-••••-${lastGroup}`;
  }
  if (clean.length > 10) {
    return `${clean.slice(0, 6)}-••••-••••-${clean.slice(-4)}`;
  }
  return 'DUKAOS-••••-••••-••••';
}

/**
 * Securely generates cryptographically random integers using Web Crypto API
 */
function getCryptoRandomBytes(length: number): Uint8Array {
  const array = new Uint8Array(length);
  if (typeof window !== 'undefined' && window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(array);
  } else {
    for (let i = 0; i < length; i++) {
      array[i] = Math.floor(Math.random() * 256);
    }
  }
  return array;
}

/**
 * Computes a 3-character checksum from the 32-char alphabet for a 9-character token body
 */
function computeTokenChecksum(nineChars: string): string {
  const digest = sha256Hex(`${TOKEN_SIGN_DOMAIN}::${nineChars.toUpperCase()}`);
  const b0 = parseInt(digest.substring(0, 2), 16) % 32;
  const b1 = parseInt(digest.substring(2, 4), 16) % 32;
  const b2 = parseInt(digest.substring(4, 6), 16) % 32;
  return TOKEN_ALPHABET[b0] + TOKEN_ALPHABET[b1] + TOKEN_ALPHABET[b2];
}

const DURATION_BUCKETS: (number | 'LIFETIME')[] = [7, 30, 90, 180, 365, 'LIFETIME'];

function encodeDurationBucket(durationDays: number | 'LIFETIME'): number {
  if (durationDays === 'LIFETIME') return 5;
  if (durationDays <= 7) return 0;
  if (durationDays <= 30) return 1;
  if (durationDays <= 90) return 2;
  if (durationDays <= 180) return 3;
  return 4;
}

export function getDurationLabelFromDays(durationDays: number | 'LIFETIME'): string {
  if (durationDays === 'LIFETIME') return 'Lifetime Unlimited';
  if (durationDays === 7) return '7 Days Free Trial';
  if (durationDays === 30) return '30 Days (1 Month)';
  if (durationDays === 90) return '90 Days (3 Months)';
  if (durationDays === 180) return '180 Days (6 Months)';
  if (durationDays === 365) return '365 Days (1 Year)';
  return `${durationDays} Days`;
}

/**
 * Generates a unique, cryptographically random customer activation key in the format:
 * DUKAOS-XXXX-XXXX-XXXX
 */
export function generateActivationCode(
  tier: LicenseTier,
  durationDays: number | 'LIFETIME',
  clientName: string
): LicenseInfo {
  const cleanClient = (clientName || 'Valued Client').trim().substring(0, 48);
  const issuedAtMs = getEffectiveNowMs();
  const issuedAt = toLocalDateString(issuedAtMs);

  let expiresAt = 'LIFETIME';
  let expiresAtMs: number | undefined;
  if (durationDays !== 'LIFETIME') {
    expiresAtMs = issuedAtMs + durationDays * 24 * 60 * 60 * 1000;
    expiresAt = toLocalDateString(expiresAtMs);
  }

  const rand = getCryptoRandomBytes(9);

  // Char 0 encodes tier (0=Starter, 1=Professional, 2=Enterprise) with a random multiple of 3 (< 30)
  const tierIdx = tier === 'Starter' ? 0 : tier === 'Professional' ? 1 : 2;
  const tierMultiplier = rand[0] % 10; // 0..9 -> 0..27 + tierIdx (0..29)
  const c0 = TOKEN_ALPHABET[tierMultiplier * 3 + tierIdx];

  // Char 1 encodes duration bucket (0..5) with a random multiple of 6 (< 30)
  const durBucket = encodeDurationBucket(durationDays);
  const durMultiplier = rand[1] % 5; // 0..4 -> 0..24 + durBucket (0..29)
  const c1 = TOKEN_ALPHABET[durMultiplier * 6 + durBucket];

  // Chars 2..8 are 7 pure cryptographically random characters
  const c2 = TOKEN_ALPHABET[rand[2] % 32];
  const c3 = TOKEN_ALPHABET[rand[3] % 32];
  const c4 = TOKEN_ALPHABET[rand[4] % 32];
  const c5 = TOKEN_ALPHABET[rand[5] % 32];
  const c6 = TOKEN_ALPHABET[rand[6] % 32];
  const c7 = TOKEN_ALPHABET[rand[7] % 32];
  const c8 = TOKEN_ALPHABET[rand[8] % 32];

  const nineChars = `${c0}${c1}${c2}${c3}${c4}${c5}${c6}${c7}${c8}`;
  const checksum = computeTokenChecksum(nineChars); // 3 chars: s0, s1, s2

  const group1 = `${c0}${c1}${c2}${c3}`;
  const group2 = `${c4}${c5}${c6}${c7}`;
  const group3 = `${c8}${checksum}`;
  const key = `DUKAOS-${group1}-${group2}-${group3}`;

  return {
    key,
    tier,
    clientName: cleanClient,
    issuedAt,
    expiresAt,
    issuedAtMs,
    expiresAtMs,
    maxBranches: TIER_CONFIGS[tier].maxBranches,
    durationLabel: getDurationLabelFromDays(durationDays),
    isTrial: durationDays === 7,
    revoked: false
  };
}

// Legacy signature helper for backward compatibility with older DEVTEK- keys
function computeLegacySignature(payload: string): string {
  const input = `${payload}::DEVTEK-INNOVATION-DUKA-OS-2026-MASTER`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  return unsigned.toString(36).toUpperCase().padStart(6, '0').substring(0, 6);
}

function decodeLegacyPayload(token: string): { tierCode: string; expCode: string; clientName: string } | null {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const base64 = padded + '='.repeat(padLen);
    const decoded = decodeURIComponent(atob(base64));
    const parts = decoded.split('|');
    if (parts.length < 3) return null;
    return {
      tierCode: parts[0],
      expCode: parts[1],
      clientName: parts.slice(2).join('|')
    };
  } catch {
    return null;
  }
}

/**
 * Checks if a license key hash is on the administrator revocation list
 */
export function isLicenseKeyRevoked(rawKey: string, overrideKeyHash?: string): boolean {
  const cleanKey = (rawKey || '').trim().toUpperCase();
  const cleanHash = overrideKeyHash && /^[a-fA-F0-9]{64}$/.test(overrideKeyHash)
    ? overrideKeyHash.toLowerCase()
    : sha256Hex(cleanKey);
  try {
    const stored = localStorage.getItem(REVOKED_KEYS_STORAGE);
    const hashes: string[] = stored ? JSON.parse(stored) : [];
    if (hashes.includes(cleanHash) || hashes.includes(sha256Hex(cleanKey))) return true;
  } catch {
    // ignore storage parse error
  }

  const history = getGeneratedLicensesHistory();
  const match = history.find(
    item =>
      item.key.toUpperCase() === cleanKey ||
      (overrideKeyHash && sha256Hex(item.key.trim().toUpperCase()) === overrideKeyHash.toLowerCase())
  );
  return Boolean(match?.revoked);
}

/**
 * Constructs a valid local LicenseInfo from a verified email's cloud issuedLicenses record
 * without exposing the raw activation key string in Firestore.
 */
export function buildLicenseFromEmailAssignment(record: {
  id: string;
  clientName: string;
  clientEmail: string;
  tier: LicenseTier;
  keyHash: string;
  durationLabel?: string;
  issuedAt: string;
  expiresAt: string;
  maxBranches?: number;
  revoked?: boolean;
  revokedAt?: string;
}): LicenseInfo {
  const issuedMs = Date.parse(`${record.issuedAt}T00:00:00`) || getEffectiveNowMs();
  let expiresAtMs: number | undefined;
  if (record.expiresAt && record.expiresAt !== 'LIFETIME') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(record.expiresAt.trim());
    if (match) {
      expiresAtMs = new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        23,
        59,
        59,
        999
      ).getTime();
    }
  }
  return {
    key: `EMAIL-${record.id}`,
    keyHash: (record.keyHash || '').toLowerCase(),
    assignedEmail: (record.clientEmail || '').trim().toLowerCase(),
    source: 'email',
    tier: record.tier,
    clientName: (record.clientName || 'Licensed Business Account').trim(),
    issuedAt: record.issuedAt || toLocalDateString(issuedMs),
    expiresAt: record.expiresAt || 'LIFETIME',
    issuedAtMs: issuedMs,
    expiresAtMs,
    maxBranches: record.maxBranches || TIER_CONFIGS[record.tier].maxBranches,
    durationLabel: record.durationLabel || '',
    isTrial: false,
    revoked: Boolean(record.revoked),
    revokedAt: record.revokedAt || undefined
  };
}

/**
 * Synchronizes a live cloud revocation decision onto the local terminal storage.
 */
export function applyCloudLicenseStatus(params: {
  rawKey: string;
  keyHash?: string;
  revoked: boolean;
  revokedAt?: string;
  tier?: LicenseTier;
  expiresAt?: string;
  maxBranches?: number;
}): boolean {
  const cleanKey = (params.rawKey || '').trim().toUpperCase();
  const keyHash =
    params.keyHash && /^[a-fA-F0-9]{64}$/.test(params.keyHash)
      ? params.keyHash.toLowerCase()
      : cleanKey
      ? sha256Hex(cleanKey)
      : '';
  if (!keyHash) return false;

  // Sync local revocation hash cache
  try {
    const rawHashes = localStorage.getItem(REVOKED_KEYS_STORAGE);
    const hashes: string[] = rawHashes ? JSON.parse(rawHashes) : [];
    const exists = hashes.includes(keyHash);
    if (params.revoked && !exists) {
      hashes.push(keyHash);
      localStorage.setItem(REVOKED_KEYS_STORAGE, JSON.stringify(hashes));
    } else if (!params.revoked && exists) {
      localStorage.setItem(
        REVOKED_KEYS_STORAGE,
        JSON.stringify(hashes.filter(h => h !== keyHash))
      );
    }
  } catch {
    // ignore storage errors
  }

  // Update active license if matching by key OR by bound keyHash (email-assigned license)
  let changed = false;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const current: LicenseInfo = JSON.parse(stored);
      const matchesKey = Boolean(cleanKey && current.key.trim().toUpperCase() === cleanKey);
      const matchesHash = Boolean(current.keyHash && current.keyHash.toLowerCase() === keyHash);
      if (matchesKey || matchesHash) {
        const nextRevoked = Boolean(params.revoked);
        const nextTier = params.tier || current.tier;
        const nextExpires = params.expiresAt || current.expiresAt;
        const nextMaxBranches = params.maxBranches ?? TIER_CONFIGS[nextTier].maxBranches;
        if (
          Boolean(current.revoked) !== nextRevoked ||
          current.tier !== nextTier ||
          current.expiresAt !== nextExpires
        ) {
          saveActiveLicense({
            ...current,
            tier: nextTier,
            expiresAt: nextExpires,
            maxBranches: nextMaxBranches,
            revoked: nextRevoked,
            revokedAt: nextRevoked ? params.revokedAt || new Date().toISOString().split('T')[0] : undefined
          });
          changed = true;
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  return changed;
}

/**
 * Verifies a customer activation code string (100% offline capable) and returns LicenseInfo if valid.
 * Explicitly blocks the administrator access key from being used as a customer activation key.
 */
export function verifyActivationCode(rawKey: string): {
  valid: boolean;
  error?: string;
  license?: LicenseInfo;
} {
  const cleaned = (rawKey || '').trim().toUpperCase();
  if (!cleaned) {
    return { valid: false, error: 'Please enter a customer activation key.' };
  }

  // Strictly block the administrator entry key from being used as a customer activation key
  if (sha256Hex(cleaned) === ADMIN_ENTRY_KEY_SHA256) {
    return {
      valid: false,
      error: 'Invalid customer activation key. Administrator access credentials cannot be used for customer license activation.'
    };
  }

  // Check revocation status first
  if (isLicenseKeyRevoked(cleaned)) {
    return {
      valid: false,
      error: 'This activation key has been revoked by the administrator and is no longer valid.'
    };
  }

  // 1. Format: DUKAOS-XXXX-XXXX-XXXX (Cryptographically random customer activation token)
  const dukaosMatch = /^DUKAOS-([A-Z0-9]{4})-([A-Z0-9]{4})-([A-Z0-9]{4})$/.exec(cleaned);
  if (dukaosMatch) {
    const [, g1, g2, g3] = dukaosMatch;
    const allChars = `${g1}${g2}${g3}`;

    // Verify all characters belong to TOKEN_ALPHABET
    for (let i = 0; i < allChars.length; i++) {
      if (TOKEN_ALPHABET.indexOf(allChars[i]) === -1) {
        return {
          valid: false,
          error: 'Invalid characters detected in activation key. Please check for typos.'
        };
      }
    }

    const nineChars = `${g1}${g2}${g3[0]}`;
    const providedChecksum = g3.substring(1, 4);
    const expectedChecksum = computeTokenChecksum(nineChars);

    if (providedChecksum !== expectedChecksum) {
      return {
        valid: false,
        error: 'Activation key verification failed. Please verify the key provided by your administrator.'
      };
    }

    // Check if full metadata exists in local issued registry
    const history = getGeneratedLicensesHistory();
    const matchedRecord = history.find(h => h.key.toUpperCase() === cleaned);
    if (matchedRecord) {
      if (matchedRecord.revoked) {
        return {
          valid: false,
          error: 'This activation key has been revoked by the administrator and is no longer valid.'
        };
      }
      return {
        valid: true,
        license: {
          key: matchedRecord.key,
          keyHash: sha256Hex(matchedRecord.key.trim().toUpperCase()),
          assignedEmail: (matchedRecord.clientEmail || '').trim().toLowerCase() || undefined,
          source: 'key',
          tier: matchedRecord.tier,
          clientName: matchedRecord.clientName,
          issuedAt: matchedRecord.issuedAt,
          expiresAt: matchedRecord.expiresAt,
          issuedAtMs: matchedRecord.issuedAtMs,
          expiresAtMs: matchedRecord.expiresAtMs,
          maxBranches: TIER_CONFIGS[matchedRecord.tier].maxBranches,
          durationLabel: matchedRecord.durationLabel,
          isTrial: matchedRecord.isTrial,
          revoked: false
        }
      };
    }

    // Offline self-contained decode when activated on a separate customer terminal
    const c0Idx = TOKEN_ALPHABET.indexOf(g1[0]);
    const c1Idx = TOKEN_ALPHABET.indexOf(g1[1]);

    if (c0Idx >= 30 || c1Idx >= 30) {
      return {
        valid: false,
        error: 'Invalid activation token parameters.'
      };
    }

    const tierIdx = c0Idx % 3;
    const tier: LicenseTier = tierIdx === 0 ? 'Starter' : tierIdx === 1 ? 'Professional' : 'Enterprise';

    const durBucket = c1Idx % 6;
    const durationDays = DURATION_BUCKETS[durBucket];

    const issuedAtMs = getEffectiveNowMs();
    const issuedAt = toLocalDateString(issuedAtMs);
    let expiresAt = 'LIFETIME';
    let expiresAtMs: number | undefined;
    if (durationDays !== 'LIFETIME') {
      expiresAtMs = issuedAtMs + durationDays * 24 * 60 * 60 * 1000;
      expiresAt = toLocalDateString(expiresAtMs);
    }

    return {
      valid: true,
      license: {
        key: cleaned,
        keyHash: sha256Hex(cleaned),
        source: 'key',
        tier,
        clientName: 'Licensed Business Account',
        issuedAt,
        expiresAt,
        issuedAtMs,
        expiresAtMs,
        maxBranches: TIER_CONFIGS[tier].maxBranches,
        durationLabel: getDurationLabelFromDays(durationDays),
        isTrial: durationDays === 7,
        revoked: false
      }
    };
  }

  // 2. Legacy compatibility for existing DEVTEK- keys
  if (cleaned.startsWith('DEVTEK-')) {
    const parts = rawKey.trim().split('-');
    if (parts.length < 5) {
      return { valid: false, error: 'Incomplete activation code format.' };
    }
    const prefix = parts[0].toUpperCase();
    const tierCode = parts[1].toUpperCase();
    const expCompact = parts[2].toUpperCase();
    const sig = parts[parts.length - 1].toUpperCase();
    const token = parts.slice(3, parts.length - 1).join('-');

    const core = `${prefix}-${tierCode}-${expCompact}-${token}`;
    const expectedSig = computeLegacySignature(core);
    if (sig !== expectedSig) {
      return {
        valid: false,
        error: 'Activation code signature verification failed.'
      };
    }
    const decoded = decodeLegacyPayload(token);
    if (!decoded) {
      return { valid: false, error: 'Unable to decode license package data.' };
    }
    const tier: LicenseTier =
      tierCode === 'STR' ? 'Starter' : tierCode === 'PRO' ? 'Professional' : 'Enterprise';
    let expiresAt = 'LIFETIME';
    if (expCompact !== 'LIFE') {
      if (expCompact.length !== 8) {
        return { valid: false, error: 'Invalid license expiration date stamp.' };
      }
      expiresAt = `${expCompact.substring(0, 4)}-${expCompact.substring(4, 6)}-${expCompact.substring(6, 8)}`;
    }
    return {
      valid: true,
      license: {
        key: rawKey.trim(),
        tier,
        clientName: decoded.clientName || 'Licensed Business',
        issuedAt: new Date().toISOString().split('T')[0],
        expiresAt,
        maxBranches: TIER_CONFIGS[tier].maxBranches,
        revoked: false
      }
    };
  }

  return {
    valid: false,
    error: 'Invalid activation key format. Expected format: DUKAOS-XXXX-XXXX-XXXX.'
  };
}

function ensureClockPolicyV2(): void {
  try {
    if (localStorage.getItem(CLOCK_POLICY_VERSION_KEY) !== '1') {
      localStorage.removeItem(CLOCK_TAMPER_STORAGE);
      localStorage.removeItem(TRUSTED_CLOCK_STORAGE);
      localStorage.removeItem(TRUSTED_CLOCK_SEAL_STORAGE);
      localStorage.setItem(CLOCK_POLICY_VERSION_KEY, '1');
    }
  } catch {
    // ignore storage errors
  }
}

function computeClockSeal(ms: number): string {
  return sha256Hex(`DUKAOS-TRUSTED-CLOCK-V2::${Math.floor(ms)}`);
}

function computeOffsetSeal(offsetMs: number): string {
  return sha256Hex(`DUKAOS-SERVER-OFFSET-V2::${Math.round(offsetMs)}`);
}

function readMonotonicLocalClockMs(): { maxMs: number; sealInvalid: boolean } {
  ensureClockPolicyV2();
  try {
    const raw = localStorage.getItem(LOCAL_CLOCK_MAX_STORAGE);
    const seal = localStorage.getItem(LOCAL_CLOCK_MAX_SEAL_STORAGE);
    if (!raw) return { maxMs: 0, sealInvalid: false };
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return { maxMs: 0, sealInvalid: true };
    }
    if (seal !== computeClockSeal(parsed)) {
      return { maxMs: parsed, sealInvalid: true };
    }
    return { maxMs: parsed, sealInvalid: false };
  } catch {
    return { maxMs: 0, sealInvalid: false };
  }
}

function persistMonotonicLocalClockMs(ms: number): void {
  try {
    const floored = Math.floor(ms);
    localStorage.setItem(LOCAL_CLOCK_MAX_STORAGE, String(floored));
    localStorage.setItem(LOCAL_CLOCK_MAX_SEAL_STORAGE, computeClockSeal(floored));
  } catch {
    // ignore storage errors
  }
}

function readPersistedServerOffsetMs(): { offsetMs: number | null; sealInvalid: boolean } {
  ensureClockPolicyV2();
  try {
    const raw = localStorage.getItem(SERVER_OFFSET_STORAGE);
    const seal = localStorage.getItem(SERVER_OFFSET_SEAL_STORAGE);
    if (!raw) return { offsetMs: null, sealInvalid: false };
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      return { offsetMs: null, sealInvalid: true };
    }
    if (seal !== computeOffsetSeal(parsed)) {
      return { offsetMs: null, sealInvalid: true };
    }
    return { offsetMs: parsed, sealInvalid: false };
  } catch {
    return { offsetMs: null, sealInvalid: false };
  }
}

function persistServerOffsetMs(offsetMs: number): void {
  try {
    const rounded = Math.round(offsetMs);
    localStorage.setItem(SERVER_OFFSET_STORAGE, String(rounded));
    localStorage.setItem(SERVER_OFFSET_SEAL_STORAGE, computeOffsetSeal(rounded));
  } catch {
    // ignore storage errors
  }
}

/**
 * Records a trusted timestamp (from server or monotonic device check).
 * Authoritative server sync calibrates serverClockOffsetMs without falsely locking
 * devices whose local wall clock differs from the server/sandbox clock.
 */
export function recordTrustedTimestamp(candidateMs: number, fromServer = false): void {
  if (!Number.isFinite(candidateMs) || candidateMs <= 0) return;
  const localNow = Date.now();

  if (fromServer) {
    lastVerifiedServerMs = candidateMs;
    const offset = candidateMs - localNow;
    serverClockOffsetMs = offset;
    persistServerOffsetMs(offset);
    persistMonotonicLocalClockMs(localNow);

    const hadTamper = localStorage.getItem(CLOCK_TAMPER_STORAGE) === '1';
    if (hadTamper) {
      localStorage.removeItem(CLOCK_TAMPER_STORAGE);
      window.dispatchEvent(new Event('license-updated'));
    }
    return;
  }

  const { maxMs, sealInvalid } = readMonotonicLocalClockMs();
  const { sealInvalid: offsetSealInvalid } = readPersistedServerOffsetMs();

  if (sealInvalid || offsetSealInvalid) {
    localStorage.setItem(CLOCK_TAMPER_STORAGE, '1');
    return;
  }

  // Flag offline rollback only when the device's own clock jumps backward significantly
  if (maxMs > 0 && localNow < maxMs - CLOCK_ROLLBACK_TOLERANCE_MS) {
    localStorage.setItem(CLOCK_TAMPER_STORAGE, '1');
    return;
  }

  if (localNow > maxMs && (maxMs === 0 || localNow - maxMs >= 60_000)) {
    persistMonotonicLocalClockMs(localNow);
  }
  if (localStorage.getItem(CLOCK_TAMPER_STORAGE) === '1' && localNow >= maxMs - CLOCK_ROLLBACK_TOLERANCE_MS) {
    localStorage.removeItem(CLOCK_TAMPER_STORAGE);
  }
}

/**
 * Syncs authoritative UTC time from backend /api/health to defeat local system clock rollbacks.
 */
export async function syncTrustedServerTime(): Promise<number | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    recordTrustedTimestamp(Date.now(), false);
    return null;
  }
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { time?: string };
    if (data?.time) {
      const serverMs = Date.parse(data.time);
      if (Number.isFinite(serverMs) && serverMs > 0) {
        recordTrustedTimestamp(serverMs, true);
        return serverMs;
      }
    }
  } catch {
    // Offline-safe
  }
  recordTrustedTimestamp(Date.now(), false);
  return null;
}

export function isClockTampered(): boolean {
  const localNow = Date.now();
  const { maxMs, sealInvalid } = readMonotonicLocalClockMs();
  const { sealInvalid: offsetSealInvalid } = readPersistedServerOffsetMs();
  if (sealInvalid || offsetSealInvalid) return true;
  if (maxMs > 0 && localNow < maxMs - CLOCK_ROLLBACK_TOLERANCE_MS) {
    return true;
  }
  return localStorage.getItem(CLOCK_TAMPER_STORAGE) === '1';
}

export function getEffectiveNowMs(): number {
  const localNow = Date.now();
  if (localNow - lastMonotonicCheckMs >= 15_000 || lastMonotonicCheckMs === 0) {
    lastMonotonicCheckMs = localNow;
    recordTrustedTimestamp(localNow, false);
  }
  if (serverClockOffsetMs !== null) {
    return localNow + serverClockOffsetMs;
  }
  const persisted = readPersistedServerOffsetMs();
  if (persisted.offsetMs !== null && !persisted.sealInvalid) {
    serverClockOffsetMs = persisted.offsetMs;
    return localNow + persisted.offsetMs;
  }
  return localNow;
}

/**
 * Returns a persistent installation identifier for binding an activation key to a shop terminal.
 */
export function getOrCreateDeviceInstallationId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE);
    if (existing && /^[a-zA-Z0-9_\-]{8,128}$/.test(existing)) {
      return existing;
    }
  } catch {
    // ignore storage read error
  }
  const randBytes = getCryptoRandomBytes(8);
  const hex = Array.from(randBytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  const created = `dev-${Date.now().toString(36)}-${hex}`;
  try {
    localStorage.setItem(DEVICE_ID_STORAGE, created);
  } catch {
    // ignore storage write error
  }
  return created;
}

export function getEffectiveMaxProducts(license: LicenseInfo): number {
  if (license.isTrial) return TRIAL_MAX_PRODUCTS;
  return TIER_CONFIGS[license.tier].maxProducts;
}

export function getEffectiveMaxBranches(license: LicenseInfo): number {
  if (license.isTrial) return TRIAL_MAX_BRANCHES;
  return license.maxBranches || TIER_CONFIGS[license.tier].maxBranches;
}

export function getLicenseExpiryTimestampMs(license: LicenseInfo): number | null {
  if (!license || license.expiresAt === 'LIFETIME') return null;
  if (typeof license.expiresAtMs === 'number' && Number.isFinite(license.expiresAtMs) && license.expiresAtMs > 0) {
    return license.expiresAtMs;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((license.expiresAt || '').trim());
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    return new Date(year, month - 1, day, 23, 59, 59, 999).getTime();
  }
  const parsed = Date.parse(license.expiresAt);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Enforces 1 Free Trial per Google Cloud account using the immutable server-side account createdAt timestamp.
 */
export function enforceCloudTrialAge(accountCreatedAtMs: number, cloudNowMs?: number): boolean {
  if (!Number.isFinite(accountCreatedAtMs) || accountCreatedAtMs <= 0) return false;
  const active = getActiveLicense();
  if (!active.isTrial) return false;

  const TRIAL_MS = 7 * 24 * 60 * 60 * 1000;
  const effectiveNow = getEffectiveNowMs();

  let trialEndMs = accountCreatedAtMs + TRIAL_MS;
  // Guard against container/sandbox host clock shifts when comparing Firestore serverTimestamp vs local/health server
  if (Math.abs(effectiveNow - accountCreatedAtMs) > 30 * 24 * 60 * 60 * 1000) {
    const referenceCloudNow =
      cloudNowMs && Number.isFinite(cloudNowMs) && cloudNowMs >= accountCreatedAtMs
        ? cloudNowMs
        : accountCreatedAtMs;
    const elapsedCloudMs = Math.max(0, referenceCloudNow - accountCreatedAtMs);
    const remainingCloudMs = Math.max(0, TRIAL_MS - elapsedCloudMs);
    trialEndMs = effectiveNow + remainingCloudMs;
  }

  const cloudTrialExpDate = toLocalDateString(trialEndMs);
  const currentExpMs = getLicenseExpiryTimestampMs(active);
  if (
    currentExpMs === null ||
    trialEndMs < currentExpMs - 60_000 ||
    active.expiresAtMs === undefined
  ) {
    const nextExpMs = currentExpMs !== null ? Math.min(currentExpMs, trialEndMs) : trialEndMs;
    const nextExpDate = toLocalDateString(nextExpMs);
    saveActiveLicense({
      ...active,
      issuedAtMs: active.issuedAtMs || effectiveNow,
      expiresAt: nextExpDate,
      expiresAtMs: nextExpMs
    });
    return true;
  }
  if (active.expiresAt !== cloudTrialExpDate && cloudTrialExpDate < active.expiresAt) {
    saveActiveLicense({
      ...active,
      expiresAt: cloudTrialExpDate,
      expiresAtMs: trialEndMs
    });
    return true;
  }
  return false;
}

export interface LicenseTimeRemaining {
  expired: boolean;
  revoked: boolean;
  clockTampered: boolean;
  isLifetime: boolean;
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function getLicenseTimeRemaining(license: LicenseInfo): LicenseTimeRemaining {
  if (license.revoked || isLicenseKeyRevoked(license.key, license.keyHash)) {
    return {
      expired: true,
      revoked: true,
      clockTampered: false,
      isLifetime: false,
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0
    };
  }
  if (isClockTampered()) {
    return {
      expired: true,
      revoked: false,
      clockTampered: true,
      isLifetime: false,
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0
    };
  }
  if (license.expiresAt === 'LIFETIME') {
    return {
      expired: false,
      revoked: false,
      clockTampered: false,
      isLifetime: true,
      totalMs: Number.MAX_SAFE_INTEGER,
      days: 99999,
      hours: 0,
      minutes: 0,
      seconds: 0
    };
  }

  const expiryMs = getLicenseExpiryTimestampMs(license) || 0;
  const diffMs = expiryMs - getEffectiveNowMs();
  if (diffMs <= 0) {
    return {
      expired: true,
      revoked: false,
      clockTampered: false,
      isLifetime: false,
      totalMs: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0
    };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    expired: false,
    revoked: false,
    clockTampered: false,
    isLifetime: false,
    totalMs: diffMs,
    days,
    hours,
    minutes,
    seconds
  };
}

/**
 * Calculates remaining full days for a license using monotonic/server-verified time.
 * Returns -1 if revoked, clock-tampered, or expired, 99999 for LIFETIME, or >= 0 full days while active.
 */
export function getLicenseDaysRemaining(license: LicenseInfo): number {
  const rem = getLicenseTimeRemaining(license);
  if (rem.revoked || rem.clockTampered || rem.expired) return -1;
  if (rem.isLifetime) return 99999;
  return rem.days;
}

export function isLicenseExpired(license: LicenseInfo): boolean {
  return getLicenseTimeRemaining(license).expired;
}

export function getLicenseEffectiveStatus(license: LicenseInfo): LicenseStatus {
  const rem = getLicenseTimeRemaining(license);
  if (rem.revoked) return 'Revoked';
  if (rem.expired) return 'Expired';
  return 'Active';
}

function computeActiveLicenseSeal(license: LicenseInfo): string {
  const payload = [
    'DUKAOS-LIC-SEAL-V2',
    (license.key || '').trim().toUpperCase(),
    (license.keyHash || '').trim().toLowerCase(),
    license.tier || 'Starter',
    (license.expiresAt || '').trim(),
    String(license.maxBranches || 1),
    (license.assignedEmail || '').trim().toLowerCase(),
    (license.clientName || '').trim(),
    license.isTrial ? '1' : '0',
    license.source || 'key',
    license.revoked ? '1' : '0'
  ].join('::');
  return sha256Hex(payload);
}

/**
 * Verifies whether the stored active license record was modified outside Duka OS controls.
 */
export function clearActiveLicenseSeal(): void {
  try {
    localStorage.removeItem(STORAGE_SEAL_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isLicenseIntegrityTampered(license?: LicenseInfo): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const savedSeal = localStorage.getItem(STORAGE_SEAL_KEY);
    if (!savedSeal) return false;
    const target: LicenseInfo = license || JSON.parse(raw);
    if ((target.key || '').trim().toUpperCase() === 'DUKA-DEMO-7DAYS-TRIAL') {
      return false;
    }
    return savedSeal !== computeActiveLicenseSeal(target);
  } catch {
    return false;
  }
}

/**
 * Loads the current active license from localStorage, or initializes a 7-day Free Trial license.
 * Automatically migrates the legacy auto-provisioned 365-day placeholder (if not admin-issued) to the 7-day trial once.
 * Enforces SHA-256 tamper-detection seal against localStorage tier/expiry/email manipulation.
 */
export function getActiveLicense(): LicenseInfo {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed: LicenseInfo = JSON.parse(stored);
      const upperKey = (parsed.key || '').trim().toUpperCase();
      if (upperKey === 'DUKA-DEMO-7DAYS-TRIAL') {
        return parsed;
      }

      const isLegacyKeyPrefix = upperKey.startsWith('DEVTEK-');
      const isLegacyAutoPlaceholder =
        isLegacyKeyPrefix &&
        !parsed.isTrial &&
        parsed.clientName === 'Duka OS Enterprise' &&
        (parsed.durationLabel === '365 Days (1 Year)' || !parsed.durationLabel) &&
        parsed.expiresAt !== 'LIFETIME' &&
        !getGeneratedLicensesHistory().some(
          item => item.key.trim().toUpperCase() === upperKey
        );

      if (!isLegacyAutoPlaceholder) {
        const savedSeal = localStorage.getItem(STORAGE_SEAL_KEY);
        if (!savedSeal) {
          // One-time upgrade seal for pre-existing valid local licenses or vault recoveries
          try {
            localStorage.setItem(STORAGE_SEAL_KEY, computeActiveLicenseSeal(parsed));
          } catch {
            // ignore quota errors
          }
        } else if (savedSeal !== computeActiveLicenseSeal(parsed)) {
          // Local license record was modified externally — fail closed as revoked
          parsed.revoked = true;
          parsed.revokedAt = parsed.revokedAt || new Date().toISOString().split('T')[0];
          return parsed;
        }
        if (isLicenseKeyRevoked(parsed.key, parsed.keyHash)) {
          parsed.revoked = true;
        }
        return parsed;
      }
    }
  } catch {
    // ignore parse errors
  }

  const defaultTrialLicense = generateActivationCode('Enterprise', 7, 'Free Trial (7 Days)');
  saveActiveLicense(defaultTrialLicense);
  return defaultTrialLicense;
}

export function saveActiveLicense(license: LicenseInfo): void {
  const normalized: LicenseInfo = {
    ...license,
    assignedEmail: license.assignedEmail ? license.assignedEmail.trim().toLowerCase() : undefined,
    keyHash:
      license.keyHash && /^[a-fA-F0-9]{64}$/.test(license.keyHash)
        ? license.keyHash.toLowerCase()
        : /^DUKAOS-|^DEVTEK-/i.test((license.key || '').trim())
          ? sha256Hex(license.key.trim().toUpperCase())
          : license.keyHash
  };
  const json = JSON.stringify(normalized);
  const seal = computeActiveLicenseSeal(normalized);
  try {
    localStorage.setItem(STORAGE_KEY, json);
    localStorage.setItem(STORAGE_SEAL_KEY, seal);
  } catch {
    // Fallback preserved in IndexedDB vault
  }
  void vaultPut(STORAGE_KEY, json);
  void vaultPut(STORAGE_SEAL_KEY, seal);
  window.dispatchEvent(new Event('license-updated'));
}

/**
 * Safely renames the shop name bound to the active license token, preserving token/hash/email pairing,
 * re-signing the integrity seal, updating matching local registry history, and recording an audit trail.
 */
export function renameActiveLicenseShop(newShopName: string): LicenseInfo {
  const cleanName = (newShopName || '').trim().replace(/\s+/g, ' ').slice(0, 120);
  if (cleanName.length < 2) {
    throw new Error('Shop name must be at least 2 characters.');
  }
  const current = getActiveLicense();
  if (isLicenseIntegrityTampered(current)) {
    throw new Error('License integrity check failed. Re-verify or re-activate your license first.');
  }
  const previousName = current.clientName;
  const updated: LicenseInfo = {
    ...current,
    clientName: cleanName
  };
  saveActiveLicense(updated);

  // Keep local issued registry record in sync when matching key exists on this device
  try {
    const history = getGeneratedLicensesHistory();
    let historyChanged = false;
    const nextHistory = history.map(item => {
      const sameKey =
        Boolean(current.key) && item.key.trim().toUpperCase() === current.key.trim().toUpperCase();
      const sameHash =
        Boolean(current.keyHash) &&
        sha256Hex(item.key.trim().toUpperCase()) === current.keyHash.toLowerCase();
      if (sameKey || sameHash) {
        historyChanged = true;
        return { ...item, clientName: cleanName };
      }
      return item;
    });
    if (historyChanged) {
      localStorage.setItem(GENERATED_HISTORY_KEY, JSON.stringify(nextHistory));
    }
  } catch {
    // Non-fatal
  }

  recordAdminLicenseAudit(
    'KEY_UPDATED',
    updated,
    `Renamed shop bound to token from "${previousName}" to "${cleanName}"${updated.assignedEmail ? ` (Email: ${updated.assignedEmail})` : ''}.`
  );

  return updated;
}

export function isTabAllowedForTier(tabId: string, tier: LicenseTier): boolean {
  return TIER_CONFIGS[tier].allowedTabs.includes(tabId);
}

export function getRequiredTierForTab(tabId: string): LicenseTier {
  if (TIER_CONFIGS.Starter.allowedTabs.includes(tabId)) return 'Starter';
  if (TIER_CONFIGS.Professional.allowedTabs.includes(tabId)) return 'Professional';
  return 'Enterprise';
}

export function openSubscriptionUpgrade(featureName: string, requiredTier: LicenseTier): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('open-subscription-upgrade', {
        detail: { featureName, requiredTier }
      })
    );
  }
}

export const DEV_TEK_WHATSAPP_NUMBER = '+255620617098';
export const DEV_TEK_EMAIL = 'davidmdikula@gmail.com';
export const DEV_TEK_LIPA_NUMBER = '45809856';
export const DEV_TEK_LIPA_NAME = 'DEV TEK INNOVATION';
export const DEV_TEK_LIPA_PROVIDER = 'Mixx by Yas / TIPS';
export const DEV_TEK_LIPA_QR_IMAGE = '/assets/aistudio/lipa_namba_dev_tek_324bee77.jpeg';

export function buildDevTekRenewalWhatsAppUrl(
  license: LicenseInfo,
  businessName?: string,
  targetTier?: LicenseTier
): string {
  const shop = (businessName || license.clientName || 'My Shop').trim();
  const requestedTier = targetTier || license.tier;
  const offer = FEATURED_PACKAGE_OFFERS[requestedTier];
  const daysLeft = getLicenseDaysRemaining(license);
  const statusLine =
    license.expiresAt === 'LIFETIME'
      ? 'Lifetime Plan'
      : daysLeft <= 0
      ? `Expired on ${license.expiresAt}`
      : `${daysLeft} day(s) remaining (Expires ${license.expiresAt})`;

  const msg =
    `Hello DEV TEK INNOVATION,\n\n` +
    `I would like to request a DUKA OS Customer Activation Key / Package Renewal:\n` +
    `• Business / Shop Name: ${shop}\n` +
    `• Current Plan: ${license.tier}${license.isTrial ? ' (Trial)' : ''} (${statusLine})\n` +
    `• Requested Package: ${TIER_CONFIGS[requestedTier].name}\n` +
    `• Price & Duration: TZS ${offer.priceTzs.toLocaleString()} (${offer.baseDurationSw})\n` +
    `• First-User Offer: +${offer.bonusMonths} Miezi Bure (${offer.totalDurationSw} jumla — kwa mtumiaji wa kwanza & kifurushi alicholipia)\n` +
    `• Payment Method: Lipa Namba ${DEV_TEK_LIPA_NUMBER} (${DEV_TEK_LIPA_NAME} — ${DEV_TEK_LIPA_PROVIDER})\n\n` +
    `Please send my activation key.`;

  return `https://api.whatsapp.com/send?phone=255620617098&text=${encodeURIComponent(msg)}`;
}

export function buildDevTekRenewalMailtoUrl(
  license: LicenseInfo,
  businessName?: string,
  targetTier?: LicenseTier
): string {
  const shop = (businessName || license.clientName || 'My Shop').trim();
  const requestedTier = targetTier || license.tier;
  const offer = FEATURED_PACKAGE_OFFERS[requestedTier];
  const subject = `DUKA OS Activation Key Request — ${shop} (${requestedTier} Plan)`;
  const body =
    `Hello DEV TEK INNOVATION,\n\n` +
    `Please issue a DUKA OS Customer Activation Key for our business:\n\n` +
    `Business / Shop Name: ${shop}\n` +
    `Current Package: ${license.tier} (Expires: ${license.expiresAt})\n` +
    `Requested Package: ${TIER_CONFIGS[requestedTier].name}\n` +
    `Price & Duration: TZS ${offer.priceTzs.toLocaleString()} (${offer.baseDurationSw})\n` +
    `First-User Offer: +${offer.bonusMonths} Miezi Bure (${offer.totalDurationSw} jumla — kwa mtumiaji wa kwanza & kifurushi alicholipia)\n` +
    `Payment Method: Lipa Namba ${DEV_TEK_LIPA_NUMBER} (${DEV_TEK_LIPA_NAME} — ${DEV_TEK_LIPA_PROVIDER})\n\n` +
    `Thank you.`;

  return `mailto:${DEV_TEK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export interface GeneratedLicenseRecord extends LicenseInfo {
  id: string;
  durationLabel: string;
  customerPhone?: string;
  clientEmail?: string;
}

export interface LicenseAuditEntry {
  id: string;
  timestamp: string;
  action: 'KEY_GENERATED' | 'KEY_ACTIVATED' | 'KEY_REVOKED' | 'KEY_UPDATED';
  maskedKey: string;
  clientName: string;
  tier: LicenseTier;
  details: string;
}

export function getAdminLicenseAuditHistory(): LicenseAuditEntry[] {
  try {
    const raw = localStorage.getItem(ADMIN_AUDIT_STORAGE);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function recordAdminLicenseAudit(
  action: 'KEY_GENERATED' | 'KEY_ACTIVATED' | 'KEY_REVOKED' | 'KEY_UPDATED',
  license: Pick<LicenseInfo, 'key' | 'clientName' | 'tier'>,
  details: string
): void {
  const existing = getAdminLicenseAuditHistory();
  const entry: LicenseAuditEntry = {
    id: `laudit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
    action,
    maskedKey: maskActivationKey(license.key),
    clientName: license.clientName,
    tier: license.tier,
    details
  };
  const updated = [entry, ...existing].slice(0, 100);
  localStorage.setItem(ADMIN_AUDIT_STORAGE, JSON.stringify(updated));
}

export function getGeneratedLicensesHistory(): GeneratedLicenseRecord[] {
  try {
    const raw = localStorage.getItem(GENERATED_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveGeneratedLicenseRecord(record: GeneratedLicenseRecord): void {
  const existing = getGeneratedLicensesHistory();
  const updated = [record, ...existing].slice(0, 100);
  localStorage.setItem(GENERATED_HISTORY_KEY, JSON.stringify(updated));
  recordAdminLicenseAudit(
    'KEY_GENERATED',
    record,
    `Generated ${record.tier} package key (${record.durationLabel}) expiring ${record.expiresAt}.`
  );
}

/**
 * Revokes an issued customer license key by ID or key string, records it in the revocation list
 * and administrator-only audit log, and updates active license state if currently active.
 */
export function revokeGeneratedLicense(licenseId: string): GeneratedLicenseRecord | null {
  const existing = getGeneratedLicensesHistory();
  let revokedTarget: GeneratedLicenseRecord | null = null;
  const nowDate = new Date().toISOString().split('T')[0];

  const updated = existing.map(item => {
    if (item.id === licenseId) {
      revokedTarget = {
        ...item,
        revoked: true,
        revokedAt: nowDate
      };
      return revokedTarget;
    }
    return item;
  });

  if (!revokedTarget) return null;

  localStorage.setItem(GENERATED_HISTORY_KEY, JSON.stringify(updated));

  // Add key hash to revocation list
  try {
    const targetKey = (revokedTarget as GeneratedLicenseRecord).key;
    const keyHash = sha256Hex(targetKey.trim().toUpperCase());
    const rawHashes = localStorage.getItem(REVOKED_KEYS_STORAGE);
    const hashes: string[] = rawHashes ? JSON.parse(rawHashes) : [];
    if (!hashes.includes(keyHash)) {
      hashes.push(keyHash);
      localStorage.setItem(REVOKED_KEYS_STORAGE, JSON.stringify(hashes));
    }
  } catch {
    // ignore storage errors
  }

  recordAdminLicenseAudit(
    'KEY_REVOKED',
    revokedTarget,
    `Revoked ${revokedTarget.tier} license for "${revokedTarget.clientName}".`
  );

  // If the revoked license is the currently active terminal license, mark it revoked immediately
  const current = getActiveLicense();
  if (current.key.trim().toUpperCase() === (revokedTarget as GeneratedLicenseRecord).key.trim().toUpperCase()) {
    saveActiveLicense({
      ...current,
      revoked: true,
      revokedAt: nowDate
    });
  }

  return revokedTarget;
}

/**
 * Re-activates a previously revoked customer license key and removes its hash from the revocation cache.
 */
export function unrevokeGeneratedLicense(licenseId: string): GeneratedLicenseRecord | null {
  const existing = getGeneratedLicensesHistory();
  let restoredTarget: GeneratedLicenseRecord | null = null;

  const updated = existing.map(item => {
    if (item.id === licenseId) {
      restoredTarget = {
        ...item,
        revoked: false,
        revokedAt: undefined
      };
      return restoredTarget;
    }
    return item;
  });

  if (!restoredTarget) return null;

  localStorage.setItem(GENERATED_HISTORY_KEY, JSON.stringify(updated));

  try {
    const targetKey = (restoredTarget as GeneratedLicenseRecord).key;
    const keyHash = sha256Hex(targetKey.trim().toUpperCase());
    const rawHashes = localStorage.getItem(REVOKED_KEYS_STORAGE);
    const hashes: string[] = rawHashes ? JSON.parse(rawHashes) : [];
    localStorage.setItem(
      REVOKED_KEYS_STORAGE,
      JSON.stringify(hashes.filter(h => h !== keyHash))
    );
  } catch {
    // ignore storage errors
  }

  recordAdminLicenseAudit(
    'KEY_ACTIVATED',
    restoredTarget,
    `Re-activated ${restoredTarget.tier} license for "${restoredTarget.clientName}".`
  );

  const current = getActiveLicense();
  if (current.key.trim().toUpperCase() === (restoredTarget as GeneratedLicenseRecord).key.trim().toUpperCase()) {
    saveActiveLicense({
      ...current,
      revoked: false,
      revokedAt: undefined
    });
  }

  return restoredTarget;
}

/**
 * Updates an issued customer license record (tier, expiry, branches, contact info) locally,
 * records an admin audit entry, and updates the active terminal license if it matches.
 */
export function updateGeneratedLicenseRecord(
  licenseId: string,
  updates: {
    clientName: string;
    clientEmail: string;
    customerPhone: string;
    tier: LicenseTier;
    expiresAt: string;
    maxBranches: number;
    durationLabel?: string;
  }
): GeneratedLicenseRecord | null {
  const existing = getGeneratedLicensesHistory();
  let updatedTarget: GeneratedLicenseRecord | null = null;

  const updated = existing.map(item => {
    if (item.id === licenseId) {
      updatedTarget = {
        ...item,
        clientName: updates.clientName.trim() || item.clientName,
        clientEmail: updates.clientEmail.trim().toLowerCase(),
        customerPhone: updates.customerPhone.trim(),
        tier: updates.tier,
        expiresAt: updates.expiresAt.trim() || item.expiresAt,
        maxBranches: Math.max(1, Number(updates.maxBranches || 1)),
        durationLabel: updates.durationLabel?.trim() || item.durationLabel
      };
      return updatedTarget;
    }
    return item;
  });

  if (!updatedTarget) return null;

  localStorage.setItem(GENERATED_HISTORY_KEY, JSON.stringify(updated));

  recordAdminLicenseAudit(
    'KEY_UPDATED',
    updatedTarget,
    `Edited ${updatedTarget.clientName}: ${updatedTarget.tier}, expires ${updatedTarget.expiresAt}, max branches ${updatedTarget.maxBranches}.`
  );

  const current = getActiveLicense();
  if (current.key.trim().toUpperCase() === (updatedTarget as GeneratedLicenseRecord).key.trim().toUpperCase()) {
    saveActiveLicense({
      ...current,
      clientName: (updatedTarget as GeneratedLicenseRecord).clientName,
      tier: (updatedTarget as GeneratedLicenseRecord).tier,
      expiresAt: (updatedTarget as GeneratedLicenseRecord).expiresAt,
      maxBranches: (updatedTarget as GeneratedLicenseRecord).maxBranches
    });
  }

  return updatedTarget;
}

