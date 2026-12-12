'use client';
import { useFormState, useFormStatus } from 'react-dom';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Alert } from '@/components/ui/alert';
import { Card, CardBody } from '@/components/ui/card';
import { Logo } from '@/components/layout/logo';
import { useI18n } from '@/lib/i18n/provider';
import { forgotPasswordAction, type FormState } from '../login/actions';

function Submit() { const { pending } = useFormStatus(); const { t } = useI18n(); return <Button type="submit" loading={pending} className="w-full">{t('auth.sendLink')}</Button>; }

export default function ForgotPasswordPage() {
  const { t, locale } = useI18n();
  const [state, action] = useFormState<FormState, FormData>(forgotPasswordAction, {});
  return (
    <main className="flex min-h-screen items-center justify-center bg-sky-50 p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center"><Logo href={`/${locale}`} /></div>
        <Card><CardBody className="space-y-4">
          <h1 className="text-lg font-semibold">{t('auth.forgotTitle')}</h1>
          <p className="text-sm text-navy-700/80">{t('auth.forgotHelp')}</p>
          {state.success && <Alert variant="success">{t(state.success)}</Alert>}
          <form action={action} className="space-y-4">
            <input type="hidden" name="locale" value={locale} />
            <Input name="email" type="email" label={t('auth.email')} autoComplete="email" required dir="ltr" />
            <Submit />
          </form>
          <p className="text-center text-sm"><Link href={`/${locale}/login`} className="text-royal-600 hover:underline">{t('common.back')}</Link></p>
        </CardBody></Card>
      </div>
    </main>
  );
}
