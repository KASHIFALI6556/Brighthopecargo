'use client';
import { useEffect, useRef } from 'react';
import { agentSignOutAction } from '@/app/[locale]/agent-login/actions';
import { useI18n } from '@/lib/i18n/provider';

/** Session security: signs the agent out after a period without activity (shared phones / hub computers). */
export function IdleSignOut({ minutes = 30 }: { minutes?: number }) {
  const { locale } = useI18n();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    const reset = () => { clearTimeout(timer.current); timer.current = setTimeout(() => { void agentSignOutAction(locale); }, minutes * 60_000); };
    const ev = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'] as const;
    ev.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    reset();
    return () => { clearTimeout(timer.current); ev.forEach((e) => window.removeEventListener(e, reset)); };
  }, [locale, minutes]);
  return null;
}
