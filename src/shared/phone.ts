// Normalisation et formatage des numéros de téléphone (orienté France, compatible international).
import type { DialFormat } from './types';

/** Supprime espaces, points, tirets, parenthèses. Conserve +, *, #. */
export function cleanNumber(input: string): string {
  return input.replace(/[^\d+*#]/g, '').replace(/(?!^)\+/g, '');
}

export function isDialable(input: string): boolean {
  const c = cleanNumber(input);
  return /^\+?[\d*#]{2,20}$/.test(c);
}

/**
 * Convertit le numéro saisi au format attendu par le fournisseur.
 * - raw    : tel que saisi (nettoyé)            06 12 34 56 78 -> 0612345678
 * - e164   : +33612345678
 * - intl00 : 0033612345678
 * Les numéros courts (≤ 4 chiffres, ex. 3179, 112) et les codes de service (* #) ne sont pas modifiés.
 */
export function formatForDialing(input: string, format: DialFormat, countryCode = '33'): string {
  const c = cleanNumber(input);
  if (format === 'raw' || /[*#]/.test(c) || c.replace('+', '').length <= 4) return c;
  let international: string | null = null; // chiffres sans préfixe
  if (c.startsWith('+')) international = c.slice(1);
  else if (c.startsWith('00')) international = c.slice(2);
  else if (c.startsWith('0') && c.length >= 9) international = countryCode + c.slice(1);
  if (!international) return c;
  return format === 'e164' ? '+' + international : '00' + international;
}

/** Clé de comparaison : chiffres significatifs (9 derniers) pour rapprocher +33 6.. et 06.. */
export function numberKey(input: string): string {
  const d = input.replace(/\D/g, '');
  return d.length > 9 ? d.slice(-9) : d;
}

/** Affichage lisible : 06 12 34 56 78 / +33 6 12 34 56 78 */
export function prettyNumber(input: string): string {
  const c = cleanNumber(input);
  if (/^0\d{9}$/.test(c)) return c.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
  if (/^\+33\d{9}$/.test(c)) return '+33 ' + c.slice(3, 4) + ' ' + c.slice(4).replace(/(\d{2})(?=\d)/g, '$1 ').trim();
  if (/^0033\d{9}$/.test(c)) return '+33 ' + c.slice(4, 5) + ' ' + c.slice(5).replace(/(\d{2})(?=\d)/g, '$1 ').trim();
  return c || input;
}

/** Ramène un numéro international français au format national pour l'affichage. */
export function toNational(input: string, countryCode = '33'): string {
  const c = cleanNumber(input);
  if (c.startsWith('+' + countryCode) && c.length === countryCode.length + 10) return '0' + c.slice(countryCode.length + 1);
  if (c.startsWith('00' + countryCode) && c.length === countryCode.length + 11) return '0' + c.slice(countryCode.length + 2);
  if (c.startsWith(countryCode) && c.length === countryCode.length + 9) return '0' + c.slice(countryCode.length);
  return c;
}
