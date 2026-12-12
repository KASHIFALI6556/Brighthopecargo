import type { Locale } from './config';

export interface Localized { name_en: string; name_ar?: string | null; name_ur?: string | null }

/** Pick name_<locale> / description_<locale>, falling back to English. */
export function pick(row: Record<string, unknown>, base: 'name' | 'description', locale: Locale): string {
  const v = row[`${base}_${locale}`];
  if (typeof v === 'string' && v.trim()) return v;
  const en = row[`${base}_en`];
  return typeof en === 'string' ? en : '';
}

/** Always Latin digits so prices/dates look the same in every language. */
export const nf = (locale: Locale) => `${locale}-u-nu-latn`;
export const formatMoney = (value: number, currency: string, locale: Locale) =>
  new Intl.NumberFormat(nf(locale), { style: 'currency', currency, minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(value);
export const formatDateTime = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(nf(locale), { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bahrain' }).format(new Date(iso));
export const formatDate = (iso: string, locale: Locale) =>
  new Intl.DateTimeFormat(nf(locale), { dateStyle: 'medium', timeZone: 'Asia/Bahrain' }).format(new Date(iso));
