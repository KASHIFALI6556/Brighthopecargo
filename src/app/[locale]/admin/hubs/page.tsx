import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { money } from '@/lib/admin/calc';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

/** Country hubs: contact details, assigned agents, live counts. Editing = Super Admin (hubs.manage) via the generic manage page. */
export default async function HubsPage({ params }: { params: { locale: Locale } }) {
  const me = await requireOffice(params.locale, 'hubs.manage', 'agents.manage'); const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  const [{ data: hubs, error }, { data: ah }, { data: agents }] = await Promise.all([
    sb.rpc('hub_overview'), sb.from('agent_hubs').select('agent_id,hub_id'),
    sb.from('agents').select('profile_id,agent_code,is_all_hubs,profile:profiles(full_name,username)')]);
  const rows = (hubs ?? []) as { hub_id: string; code: string; name: string; country: string; city: string | null; address: string | null; phone: string | null; email: string | null; is_active: boolean; agents: number; active_shipments: number; deliveries: number; pending_manifests: number }[];
  const nameOf = (a: { profile: unknown; agent_code: string }) => { const p = Array.isArray(a.profile) ? a.profile[0] : a.profile as { full_name: string | null; username: string } | null; return (p as { full_name: string | null; username: string } | null)?.full_name ?? (p as { username: string } | null)?.username ?? a.agent_code; };
  const canEdit = me.permissions.includes('hubs.manage');
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t('a.nav.hubs')}</h1>
        <div className="flex gap-2">{me.role === 'super_admin' && <Link href={`/${L}/admin/all-hubs`} className="rounded-lg bg-royal-600 px-3 py-2 text-sm font-medium text-white">{t('a.agp.allHubsPreview')}</Link>}
          {canEdit && <Link href={`/${L}/admin/manage/hubs`} className="rounded-lg border border-navy-100 px-3 py-2 text-sm font-medium">{t('a.agp.editHubs')}</Link>}</div></div>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      <TableWrap><Table><THead><tr>{['hub', 'country', 'city', 'address', 'contact', 'agents', 'active', 'deliveries', 'manifests', 'state'].map((k) => <TH key={k}>{t(`a.agp.hcol.${k}`)}</TH>)}</tr></THead>
        <tbody>{rows.map((h) => { const mine = (agents ?? []).filter((a) => a.is_all_hubs || (ah ?? []).some((x) => x.agent_id === a.profile_id && x.hub_id === h.hub_id));
          return <TR key={h.hub_id}><TD className="font-semibold">{h.name} <span className="text-xs text-navy-700/60" dir="ltr">{h.code}</span></TD><TD>{h.country}</TD><TD>{h.city ?? '—'}</TD><TD className="max-w-[14rem] text-xs">{h.address ?? '—'}</TD><TD dir="ltr" className="text-xs">{h.phone}<br />{h.email}</TD>
            <TD className="text-xs">{mine.length ? mine.map((a) => <Link key={a.profile_id} className="me-2 text-royal-700 hover:underline" href={`/${L}/admin/agents/${a.profile_id}`}>{nameOf(a)}</Link>) : '—'}</TD><TD dir="ltr">{h.active_shipments}</TD><TD dir="ltr">{h.deliveries}</TD><TD dir="ltr">{h.pending_manifests}</TD><TD>{h.is_active ? '✓' : '—'}</TD></TR>; })}</tbody></Table></TableWrap>
      <p className="text-xs text-navy-700/60">{money(0)} · {t('a.agp.hubsHint')}</p>
    </div>
  );
}
