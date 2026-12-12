import { redirect } from 'next/navigation';
import { Card, CardBody } from '@/components/ui/card';
import { Logo } from '@/components/layout/logo';
import { LoginForm } from './login-form';
import { getT } from '@/lib/i18n/get-dictionary';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { getSessionProfile } from '@/lib/auth/session';
import { portalHome } from '@/lib/auth/permissions';
import type { Locale } from '@/lib/i18n/config';
import { Alert } from '@/components/ui/alert';

export const metadata = { title: 'Sign in' };

export default async function LoginPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { next?: string } }) {
  const { locale } = params;
  const t = await getT(locale);
  if (hasSupabaseEnv()) {
    const profile = await getSessionProfile();
    if (profile && !profile.mustChangePassword) redirect(`/${locale}${portalHome(profile.role)}`);
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-sky-50 p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center"><Logo href={`/${locale}`} showTagline /></div>
        <Card><CardBody className="space-y-5">
          <h1 className="text-lg font-semibold">{t('auth.signInTitle')}</h1>
          {!hasSupabaseEnv() && <Alert variant="error">{t('errors.setupMissing')}</Alert>}
          <LoginForm next={searchParams.next} />
        </CardBody></Card>
      </div>
    </main>
  );
}
