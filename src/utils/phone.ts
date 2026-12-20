/**
 * WhatsApp Phone Normalization & Validation Utilities
 * Ensures authentic, dialable international phone numbers (with Tanzania +255 smart normalization)
 * while rejecting legacy placeholder demo values.
 */

const PLACEHOLDER_DIGITS = new Set([
  '255784222333',
  '255754000111',
  '255712000000',
  '255754005111',
  '0000000000',
  '000000000',
  '000'
]);

/**
 * Normalizes a phone string into international digits only (no "+" prefix).
 * Automatically converts local Tanzania 07xx/06xx numbers to 2557xx/2556xx.
 */
export function normalizeWhatsAppDigits(raw?: string | null): string {
  if (!raw) return '';
  let digits = String(raw).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.length === 10 && (digits.startsWith('06') || digits.startsWith('07') || digits.startsWith('02'))) {
    digits = `255${digits.slice(1)}`;
  } else if (digits.length === 9 && (digits.startsWith('6') || digits.startsWith('7'))) {
    digits = `255${digits}`;
  }
  return digits;
}

/**
 * Returns true only when the input is a realistic, non-placeholder WhatsApp number (9-15 digits).
 */
export function isValidWhatsAppNumber(raw?: string | null): boolean {
  const digits = normalizeWhatsAppDigits(raw);
  if (digits.length < 9 || digits.length > 15) return false;
  if (PLACEHOLDER_DIGITS.has(digits)) return false;
  if (/^(\d)\1+$/.test(digits)) return false; // reject repeated dummy digits like 111111111
  return true;
}

/**
 * Formats a WhatsApp number for clean display on documents and forms.
 * Example: "0712345678" -> "+255 712 345 678"
 */
export function formatWhatsAppDisplay(raw?: string | null): string {
  const digits = normalizeWhatsAppDigits(raw);
  if (!digits) return '';
  if (digits.startsWith('255') && digits.length === 12) {
    return `+255 ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9, 12)}`;
  }
  return `+${digits}`;
}
