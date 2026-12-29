export const DEFAULT_SUPPORT_NUMBER = '918879655807';

/**
 * Normalizes a phone number into Meta Cloud API digits-only format (no leading `+`).
 * Optimized for Indian mobile numbers (10-digit, 0-prefixed, or +91/91-prefixed)
 * while still allowing valid international E.164 numbers (10–15 digits).
 */
export function normalizeIndianPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;

  let digits = raw.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  // Strip leading trunk zero on 11-digit Indian numbers (e.g., 09876543210)
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  // Prepend India country code for 10-digit mobile numbers
  if (digits.length === 10) {
    if (!/^[6-9]\d{9}$/.test(digits)) {
      return null;
    }
    return `91${digits}`;
  }

  // Validate 12-digit Indian mobile numbers
  if (digits.length === 12 && digits.startsWith('91')) {
    if (!/^91[6-9]\d{9}$/.test(digits)) {
      return null;
    }
    return digits;
  }

  // Allow other valid international E.164 lengths (10-15 digits)
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }

  return null;
}

/**
 * Builds a wa.me click-to-chat URL with normalized phone and optional prefilled text.
 */
export function buildWaMeUrl(phone?: string | null, message?: string): string {
  const normalized = normalizeIndianPhone(phone) || DEFAULT_SUPPORT_NUMBER;
  if (!message) {
    return `https://wa.me/${normalized}`;
  }
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

/**
 * Formats currency in Indian Rupees for WhatsApp message copy.
 */
export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${Math.round(safe).toLocaleString('en-IN')}`;
}
