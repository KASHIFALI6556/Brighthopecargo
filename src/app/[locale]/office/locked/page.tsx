import { redirect } from 'next/navigation';
import { Lock } from 'lucide-react';
import { Card, CardBody } from '@/components/ui/card';
import { Logo } from '@/components/layout/logo';
import { UnlockForm } from '../office-form';
import { getT } from '@/lib/i18n/get-dictionary';
import { getSessionProfile } from '@/lib/auth/session';
import { ADMIN_ROLES } from '@/lib/auth/permissions';
import type { Locale } from '@/lib/i18n/config';

export const metadata = { title: 'System locked', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function LockedPage({ params }: { params: { locale: Locale } }) {
  const t = await getT(params.locale);
  const p = await getSessionProfile();
  if (!p || !ADMIN_ROLES.includes(p.role)) redirect(`/${params.locale}/office`);
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-navy-900 to-royal-700 p-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center"><Logo size="lg" tone="light" /></div>
        <Card><CardBody className="space-y-5">
          <div className="flex flex-col items-center gap-2"><span className="rounded-full bg-sky-100 p-3 text-royal-600"><Lock className="h-6 w-6" /></span><h1 className="text-lg font-semibold">{t('a.lock.title')}</h1></div>
          <UnlockForm who={p.fullName ?? p.username ?? ''} />
        </CardBody></Card>
      </div>
    </main>
  );
}
