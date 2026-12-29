import { randomInt } from 'crypto';

/**
 * Generates a real, scannable EAN-13 barcode: "20" (the prefix range most
 * countries reserve for in-store/internal use - never collides with a real
 * manufacturer barcode) + 10 random digits + 1 standard EAN-13 check digit.
 * Printable on a label, scannable by any handheld scanner.
 */
export function generateEan13(): string {
  let twelveDigits = '20';
  for (let i = 0; i < 10; i++) {
    twelveDigits += randomInt(0, 10).toString();
  }
  return twelveDigits + checkDigit(twelveDigits);
}

/** Odd positions (1-indexed from the left) weight 1, even positions weight 3. */
function checkDigit(twelveDigits: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const weight = i % 2 === 0 ? 1 : 3;
    sum += Number(twelveDigits[i]) * weight;
  }
  return ((10 - (sum % 10)) % 10).toString();
}
