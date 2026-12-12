import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { ProfileForm } from '@/components/agent/panels';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import type { Locale } from '@/lib/i18n/config';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function AgentProfile({ params }: { params: { locale: Locale } }) {
  const L = params.locale; const agent = await requireAgent(L); const t = await getT(L);
  const { data: p } = await createClient().from('profiles').select('full_name,phone,address,email,username,last_login_at').eq('id', agent.id).single();
  const row = (k: string, v: React.ReactNode) => <div><dt className="text-xs uppercase tracking-wide text-navy-700/70">{k}</dt><dd className="mt-0.5 font-medium">{v || '—'}</dd></div>;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold">{t('a.agp.nav.profile')}</h1>
      <Card><CardHeader><CardTitle>{t('a.agp.account')}</CardTitle></CardHeader><CardBody><dl className="grid gap-3 sm:grid-cols-2">
        {row(t('auth.identifier'), <span dir="ltr">{p?.username}</span>)}{row(t('book.f.email'), <span dir="ltr">{p?.email}</span>)}{row(t('a.agp.agentCode'), <span dir="ltr">{agent.agentCode}</span>)}
        {row(t('a.agp.hubs'), agent.isAllHubs ? t('a.agp.allHubs') : agent.hubs.map((h) => h.name).join(', '))}{row(t('a.agp.lastLogin'), p?.last_login_at ? formatDateTime(p.last_login_at, L) : '')}{row(t('a.agp.perms'), agent.perms.map((x) => t(`a.agp.perm.${x.replace('agent.', '')}`)).join(', '))}</dl>
        <p className="mt-3 text-xs text-navy-700/70">{t('a.agp.accountHint')}</p></CardBody></Card>
      <Card><CardHeader><CardTitle>{t('a.agp.myDetails')}</CardTitle></CardHeader><CardBody><ProfileForm name={p?.full_name ?? ''} phone={p?.phone ?? ''} address={p?.address ?? ''} /></CardBody></Card>
      <Link href={`/${L}/change-password`} className="inline-block rounded-lg bg-sky-100 px-4 py-2 text-sm font-medium text-navy-800">{t('a.agp.nav.password')}</Link>
    </div>
  );
}
