'use client';
import { useEffect, useRef } from 'react';
import { lockSystemAction } from '@/app/[locale]/office/actions';
import { useI18n } from '@/lib/i18n/provider';

/** Locks the office screen after a period without mouse/keyboard/touch activity. */
export function IdleLock({ minutes = 15 }: { minutes?: number }) {
  const { locale } = useI18n();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    const reset = () => { clearTimeout(timer.current); timer.current = setTimeout(() => { void lockSystemAction(locale); }, minutes * 60_000); };
    const ev = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'] as const;
    ev.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { clearTimeout(timer.current); ev.forEach((e) => window.removeEventListener(e, reset)); };
  }, [locale, minutes]);
  return null;
}
