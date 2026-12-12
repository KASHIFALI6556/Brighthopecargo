export const locales = ['en', 'ur', 'ar'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';
export const LOCALE_COOKIE = 'bhc_locale';

export const localeNames: Record<Locale, string> = { en: 'English', ur: 'اردو', ar: 'العربية' };
export const rtlLocales: Locale[] = ['ur', 'ar'];

export const isLocale = (v: string | undefined | null): v is Locale => !!v && (locales as readonly string[]).includes(v);
export const getDir = (l: Locale): 'ltr' | 'rtl' => (rtlLocales.includes(l) ? 'rtl' : 'ltr');
