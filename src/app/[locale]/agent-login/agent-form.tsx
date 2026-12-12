'use client';
import { useFormState, useFormStatus } from 'react-dom';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { useI18n } from '@/lib/i18n/provider';
import { agentLoginAction, type AgentLoginState } from './actions';

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <Button type="submit" loading={pending} className="w-full" size="lg">{label}</Button>;
}
export function AgentLoginForm() {
  const { t, locale } = useI18n();
  const [state, action] = useFormState<AgentLoginState, FormData>(agentLoginAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      {state.error && <Alert variant="error">{t(state.error)}</Alert>}
      <Input name="identifier" label={t('auth.identifier')} autoComplete="username" required dir="ltr" />
      <Input name="password" type="password" label={t('auth.password')} autoComplete="current-password" required dir="ltr" />
      <Submit label={t('a.agp.login.signIn')} />
      <p className="text-center text-sm"><Link href={`/${locale}/forgot-password`} className="text-royal-600 hover:underline">{t('auth.forgotPassword')}</Link></p>
    </form>
  );
}
