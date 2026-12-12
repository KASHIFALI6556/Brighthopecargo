import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Card, CardBody } from '@/components/ui/card';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { AgentForm } from '@/components/admin/agent-form';
import { createAgentAction } from './actions';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
export default async function AgentsPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { ok?: string; err?: string } }) {
  await requireOffice(params.locale, 'agents.manage'); const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  const [{ data: agents, error }, { data: hubs }, { data: dests }, { data: ah }] = await Promise.all([
    sb.from('agents').select('profile_id,agent_code,company_name,is_all_hubs,commission_rate,destination:destinations(name_en),profile:profiles(full_name,username,phone,is_active)').order('agent_code'),
    sb.from('hubs').select('id,code,name').eq('is_active', true).order('code'), sb.from('destinations').select('id,name_en').order('sort_order'), sb.from('agent_hubs').select('agent_id,hub_id')]);
  const codes = new Map((hubs ?? []).map((h) => [h.id, h.code]));
  return (
    <div className="space-y-5"><div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t('a.nav.agents')}</h1><Link href={`/${L}/admin/manage/hubs`} className="rounded-lg border border-navy-100 px-3 py-2 text-sm font-medium">{t('a.nav.hubs')}</Link></div>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}{error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      <Card><CardBody><details><summary className="cursor-pointer font-semibold text-royal-700">+ {t('a.ag.add')}</summary><div className="mt-4"><AgentForm action={createAgentAction} locale={L} t={t} hubs={hubs ?? []} destinations={dests ?? []} selectedHubs={[]} /></div></details></CardBody></Card>
      <TableWrap><Table><THead><tr><TH>{t('a.ag.code')}</TH><TH>{t('a.st.fullName')}</TH><TH>{t('a.ag.country')}</TH><TH>{t('a.ag.hubs')}</TH><TH>{t('a.ag.commission')}</TH><TH>{t('a.f.is_active')}</TH></tr></THead>
        <tbody>{(agents ?? []).map((a) => { const p = one<{ full_name: string; username: string; is_active: boolean }>(a.profile); return <TR key={a.profile_id}><TD dir="ltr" className="font-semibold">{a.agent_code}</TD><TD><Link className="font-medium text-royal-700 hover:underline" href={`/${L}/admin/agents/${a.profile_id}`}>{p?.full_name ?? p?.username}</Link></TD>
          <TD>{one<{ name_en: string }>(a.destination)?.name_en ?? '—'}</TD><TD dir="ltr">{a.is_all_hubs ? t('a.ag.all') : (ah ?? []).filter((x) => x.agent_id === a.profile_id).map((x) => codes.get(x.hub_id)).join(', ') || '—'}</TD><TD dir="ltr">{a.commission_rate}%</TD><TD>{p?.is_active ? '✓' : '—'}</TD></TR>; })}</tbody></Table></TableWrap></div>
  );
}
