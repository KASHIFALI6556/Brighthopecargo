'use client';
import { useFormState, useFormStatus } from 'react-dom';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { useI18n } from '@/lib/i18n/provider';
import { loginAction, type FormState } from './actions';

function Submit() {
  const { pending } = useFormStatus();
  const { t } = useI18n();
  return <Button type="submit" loading={pending} className="w-full">{pending ? t('auth.signingIn') : t('auth.signIn')}</Button>;
}

export function LoginForm({ next }: { next?: string }) {
  const { t, locale } = useI18n();
  const [state, action] = useFormState<FormState, FormData>(loginAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="locale" value={locale} />
      {next && <input type="hidden" name="next" value={next} />}
      {state.error && <Alert variant="error">{t(state.error)}</Alert>}
      <Input name="identifier" label={t('auth.identifier')} autoComplete="username" required dir="ltr" />
      <Input name="password" type="password" label={t('auth.password')} autoComplete="current-password" required dir="ltr" />
      <Submit />
      <p className="text-center text-sm"><Link href={`/${locale}/forgot-password`} className="text-royal-600 hover:underline">{t('auth.forgotPassword')}</Link></p>
    </form>
  );
}
