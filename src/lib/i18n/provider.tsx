'use client';
import { createContext, useCallback, useContext, useMemo } from 'react';
import type { Locale } from './config';
import { translate, type Dictionary } from './translate';

interface I18nValue { locale: Locale; t: (key: string, vars?: Record<string, string | number>) => string }
const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({ locale, dictionary, children }: { locale: Locale; dictionary: Dictionary; children: React.ReactNode }) {
  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(dictionary, key, vars), [dictionary]);
  const value = useMemo(() => ({ locale, t }), [locale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside <I18nProvider>');
  return ctx;
}
