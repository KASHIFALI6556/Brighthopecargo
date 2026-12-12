import Link from 'next/link';
import { Card, CardBody } from '@/components/ui/card';
import { requireOffice } from '@/lib/auth/session';
import { getT } from '@/lib/i18n/get-dictionary';
import { REPORTS } from '@/lib/admin/reports';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
export default async function ReportsIndex({ params }: { params: { locale: Locale } }) {
  const profile = await requireOffice(params.locale, 'reports.view', 'expenses.view');
  const t = await getT(params.locale); const has = (p: string) => profile.permissions.includes(p) || profile.role === 'super_admin';
  return (
    <div className="space-y-5"><h1 className="text-2xl font-bold">{t('a.nav.reports')}</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{REPORTS.filter((r) => has(r.perm)).map((r) => (
        <Link key={r.slug} href={`/${params.locale}/admin/reports/${r.slug}`}><Card className="h-full transition hover:border-royal-600"><CardBody><h2 className="font-semibold text-navy-900">{t(`a.rep.${r.slug}`)}</h2><p className="mt-1 text-sm text-navy-700/70">{t(`a.rep.d.${r.slug}`)}</p></CardBody></Card></Link>))}</div></div>
  );
}
