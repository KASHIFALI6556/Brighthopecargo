import { redirect } from 'next/navigation';
import { Card, CardBody } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { Logo } from '@/components/layout/logo';
import { OfficeLoginForm } from './office-form';
import { getT } from '@/lib/i18n/get-dictionary';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { getSessionProfile } from '@/lib/auth/session';
import { ADMIN_ROLES } from '@/lib/auth/permissions';
import { company } from '@/config/company';
import type { Locale } from '@/lib/i18n/config';

export const metadata = { title: 'Office login', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function OfficePage({ params }: { params: { locale: Locale } }) {
  const { locale } = params;
  const t = await getT(locale);
  if (hasSupabaseEnv()) {
    const p = await getSessionProfile();
    if (p && ADMIN_ROLES.includes(p.role) && !p.mustChangePassword) redirect(`/${locale}/admin`);
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-navy-900 to-royal-700 p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo size="xl" showText={false} priority />
          <h1 className="text-2xl font-extrabold tracking-wide text-white">{company.name}</h1>
          <p className="text-sm text-sky-200">{company.tagline}</p>
        </div>
        <Card><CardBody className="space-y-5">
          <h2 className="text-center text-lg font-semibold">{t('a.login.title')}</h2>
          {!hasSupabaseEnv() && <Alert variant="error">{t('errors.setupMissing')}</Alert>}
          <OfficeLoginForm />
        </CardBody></Card>
        <p className="text-center text-xs text-sky-200/80">{t('a.login.restricted')}</p>
      </div>
    </main>
  );
}
