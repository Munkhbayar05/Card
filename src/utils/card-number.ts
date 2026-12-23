import type { CardBrand } from '@/types/card';

/** Keep only the digits of user input or API data. */
export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/**
 * Luhn (mod 10) checksum, used by every major card scheme to catch typos in a
 * card number before it is ever sent to the server.
 */
export function isValidLuhn(cardNumber: string): boolean {
  const digits = digitsOnly(cardNumber);
  if (digits.length < 12 || digits.length > 19) return false;

  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Detect the card scheme from its IIN/BIN prefix. */
export function detectBrand(cardNumber: string): CardBrand {
  const n = digitsOnly(cardNumber);
  if (/^4/.test(n)) return 'visa';
  // Mastercard: 51-55 and 2221-2720
  if (/^5[1-5]/.test(n)) return 'mastercard';
  const four = Number(n.slice(0, 4));
  if (four >= 2221 && four <= 2720) return 'mastercard';
  if (/^62/.test(n)) return 'unionpay';
  return 'unknown';
}

/** "4111111111111111" -> "4111 1111 1111 1111" */
export function formatCardNumber(cardNumber: string): string {
  return digitsOnly(cardNumber).replace(/(.{4})/g, '$1 ').trim();
}

/** "1234" -> "•••• •••• •••• 1234" */
export function maskCardNumber(last4: string): string {
  return `•••• •••• •••• ${last4}`;
}

export const BRAND_LABEL: Record<CardBrand, string> = {
  visa: 'VISA',
  mastercard: 'Mastercard',
  unionpay: 'UnionPay',
  unknown: '',
};

/** Luhn check digit for a partial number (all digits except the last). */
export function luhnCheckDigit(partial: string): number {
  for (let d = 0; d <= 9; d++) {
    if (isValidLuhn(partial + d)) return d;
  }
  throw new Error('unreachable');
}

const BRAND_PREFIX: Record<CardBrand, string> = {
  visa: '4',
  mastercard: '5',
  unionpay: '62',
  unknown: '9',
};

/**
 * Build a 16-digit, Luhn-valid number for the mock issuer. A real bank gets
 * the PAN from its card processor (HSM-backed), never from client code.
 */
export function generatePan(brand: CardBrand, random = Math.random): string {
  let n = BRAND_PREFIX[brand];
  if (brand === 'mastercard') n += String(1 + Math.floor(random() * 5)); // 51-55
  while (n.length < 15) n += Math.floor(random() * 10);
  return n + luhnCheckDigit(n);
}

/** Embossed name: Latin capitals, space, dot, hyphen; 2-26 characters. */
export function isValidNameOnCard(name: string): boolean {
  return /^[A-Z][A-Z .\-]{1,25}$/.test(name.trim());
}
