import { redirect } from 'next/navigation';
import { Card, CardBody } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { Logo } from '@/components/layout/logo';
import { AgentLoginForm } from './agent-form';
import { getT } from '@/lib/i18n/get-dictionary';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { getSessionProfile } from '@/lib/auth/session';
import { company } from '@/config/company';
import type { Locale } from '@/lib/i18n/config';

export const metadata = { title: 'Agent login', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AgentLoginPage({ params }: { params: { locale: Locale } }) {
  const { locale } = params;
  const t = await getT(locale);
  if (hasSupabaseEnv()) {
    const p = await getSessionProfile();
    if (p?.role === 'agent' && !p.mustChangePassword) redirect(`/${locale}/agent`);
  }
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-navy-900 to-royal-700 p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo size="xl" showText={false} priority />
          <h1 className="text-2xl font-extrabold tracking-wide text-white">{company.name}</h1>
          <p className="text-sm text-sky-200">{t('a.agp.login.portal')}</p>
        </div>
        <Card><CardBody className="space-y-5">
          <h2 className="text-center text-lg font-semibold">{t('a.agp.login.title')}</h2>
          {!hasSupabaseEnv() && <Alert variant="error">{t('errors.setupMissing')}</Alert>}
          <AgentLoginForm />
        </CardBody></Card>
        <p className="text-center text-xs text-sky-200/80">{t('a.agp.login.restricted')}</p>
      </div>
    </main>
  );
}
