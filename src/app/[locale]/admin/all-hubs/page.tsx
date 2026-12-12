import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { HubCompareChart } from '@/components/agent/charts';
import { reassignShipmentAction } from './actions';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
type H = { hub_id: string; code: string; name: string; country: string; active_shipments: number; deliveries: number; pending_manifests: number; agents: number; boxes: number; weight_kg: number; revenue: number; outstanding: number };

/** Super Admin only. Layout already requires an office user; this page additionally refuses everybody except super_admin. */
export default async function AllHubs({ params, searchParams }: { params: { locale: Locale }; searchParams: { hub?: string; ok?: string; err?: string } }) {
  const L = params.locale; const me = await requireOffice(L);
  if (me.role !== 'super_admin') redirect(`/${L}/admin?denied=1`);
  const t = await getT(L); const sb = createClient();
  const { data: hubs } = await sb.rpc('hub_overview'); const list = (hubs ?? []) as H[];
  const sel = list.find((h) => h.code === searchParams.hub) ?? list[0];
  const [{ data: ships }, { data: mfs }, { data: ag }, { data: pend }, { data: allAgents }] = sel ? await Promise.all([
    sb.from('v_booking_list').select('id,sno,receiver,status,payment_status,agent,created_at,balance').eq('hub_id', sel.hub_id).neq('status', 'cancelled').order('created_at', { ascending: false }).limit(40),
    sb.from('manifests').select('id,manifest_number,status,created_at,agent:profiles!manifests_agent_id_fkey(full_name,username),manifest_boxes(count)').eq('origin_hub_id', sel.hub_id).order('created_at', { ascending: false }).limit(20),
    sb.from('agent_hubs').select('agent_id,profile:agents!agent_hubs_agent_id_fkey(profiles(full_name,username,is_active))').eq('hub_id', sel.hub_id),
    sb.from('v_booking_list').select('id,sno,status').eq('hub_id', sel.hub_id).in('status', ['confirmed', 'collected', 'on_hold']).limit(30),
    sb.from('agents').select('profile_id,agent_code,profile:profiles(full_name,username)').order('agent_code')]) : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }, { data: [] }] as never;
  const chart = list.map((h) => ({ name: h.code, active: h.active_shipments, delivered: h.deliveries, pending: h.pending_manifests }));
  const link = 'font-medium text-royal-700 hover:underline';
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('a.agp.allHubsPreview')}</h1>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}
      <Card><CardHeader><CardTitle>{t('a.agp.compare')}</CardTitle></CardHeader><CardBody><HubCompareChart data={chart} labels={{ active: t('a.agp.hcol.active'), delivered: t('a.agp.hcol.deliveries'), pending: t('a.agp.hcol.manifests') }} /></CardBody></Card>
      <TableWrap><Table><THead><tr>{['hub', 'country', 'agents', 'active', 'deliveries', 'manifests', 'boxes', 'weight', 'revenue', 'outstanding'].map((k) => <TH key={k}>{t(`a.agp.hcol.${k}`)}</TH>)}</tr></THead>
        <tbody>{list.map((h) => <TR key={h.hub_id} className={h.hub_id === sel?.hub_id ? 'bg-sky-50' : ''}><TD className="font-semibold"><Link className={link} href={`?hub=${h.code}`}>{h.name}</Link></TD><TD>{h.country}</TD><TD dir="ltr">{h.agents}</TD><TD dir="ltr">{h.active_shipments}</TD><TD dir="ltr">{h.deliveries}</TD><TD dir="ltr">{h.pending_manifests}</TD><TD dir="ltr">{h.boxes}</TD><TD dir="ltr">{Number(h.weight_kg).toFixed(1)}</TD><TD dir="ltr">{money(h.revenue)}</TD><TD dir="ltr" className={Number(h.outstanding) > 0 ? 'text-red-700' : ''}>{money(h.outstanding)}</TD></TR>)}</tbody></Table></TableWrap>
      {sel && (<>
        <h2 className="text-xl font-semibold">{sel.name}</h2>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card><CardHeader><CardTitle>{t('a.agp.hcol.agents')}</CardTitle></CardHeader><CardBody><ul className="space-y-1 text-sm">{(ag ?? []).length === 0 && <li>—</li>}{(ag ?? []).map((a) => { const p = one<{ full_name: string | null; username: string; is_active: boolean }>(one<{ profiles: unknown }>(a.profile)?.profiles); return <li key={a.agent_id}><Link className={link} href={`/${L}/admin/agents/${a.agent_id}`}>{p?.full_name ?? p?.username}</Link>{!p?.is_active && ' (inactive)'}</li>; })}</ul></CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.agp.pendingTasks')}</CardTitle></CardHeader><CardBody><ul className="space-y-1 text-sm">{(pend ?? []).length === 0 && <li>—</li>}{(pend ?? []).map((b) => <li key={b.id}><Link className={link} href={`/${L}/admin/bookings/${b.id}`} dir="ltr">{b.sno}</Link> · {t(`a.state.${b.status}`)}</li>)}</ul></CardBody></Card>
        </div>
        <Card><CardHeader><CardTitle>{t('a.agp.reassign')}</CardTitle></CardHeader><CardBody>
          <form action={reassignShipmentAction} className="grid gap-3 sm:grid-cols-4"><input type="hidden" name="locale" value={L} /><input type="hidden" name="back" value={sel.code} />
            <label className="text-sm font-medium">{t('a.conv.sno')}<input name="sno" required placeholder="BHC-…" dir="ltr" className="mt-1 block h-10 w-full rounded-lg border border-navy-100 px-3 text-sm" /></label>
            <label className="text-sm font-medium">{t('a.agp.hub')}<select name="hub_id" required defaultValue={sel.hub_id} className="mt-1 block h-10 w-full rounded-lg border border-navy-100 px-3 text-sm">{list.map((h) => <option key={h.hub_id} value={h.hub_id}>{h.name}</option>)}</select></label>
            <label className="text-sm font-medium">{t('a.conv.agent')}<select name="agent_id" className="mt-1 block h-10 w-full rounded-lg border border-navy-100 px-3 text-sm"><option value="">{t('a.conv.noAgent')}</option>{(allAgents ?? []).map((a) => { const p = one<{ full_name: string | null; username: string }>(a.profile); return <option key={a.profile_id} value={a.profile_id}>{p?.full_name ?? p?.username} ({a.agent_code})</option>; })}</select></label>
            <div className="flex items-end"><Button type="submit" variant="secondary">{t('a.agp.reassign')}</Button></div></form></CardBody></Card>
        <Card><CardHeader><CardTitle>{t('a.agp.nav.shipments')}</CardTitle></CardHeader><CardBody className="p-0"><TableWrap className="border-0"><Table><THead><tr>{['sno', 'receiver', 'status', 'payment', 'agent', 'date'].map((k) => <TH key={k}>{t(`a.agp.col.${k}`)}</TH>)}</tr></THead>
          <tbody>{(ships ?? []).length === 0 && <TR><TD colSpan={6}>—</TD></TR>}{(ships ?? []).map((b) => <TR key={b.id}><TD dir="ltr"><Link className={link} href={`/${L}/admin/bookings/${b.id}`}>{b.sno}</Link></TD><TD>{b.receiver}</TD><TD>{t(`a.state.${b.status}`)}</TD><TD>{t(`a.pay.${b.payment_status}`)}</TD><TD>{b.agent ?? '—'}</TD><TD className="whitespace-nowrap">{formatDateTime(b.created_at, L)}</TD></TR>)}</tbody></Table></TableWrap></CardBody></Card>
        <Card><CardHeader><CardTitle>{t('a.agp.nav.manifests')}</CardTitle></CardHeader><CardBody><ul className="space-y-1 text-sm">{(mfs ?? []).length === 0 && <li>—</li>}{(mfs ?? []).map((m) => { const a = one<{ full_name: string | null; username: string }>(m.agent); const n = (m.manifest_boxes as unknown as { count: number }[] | null)?.[0]?.count ?? 0;
          return <li key={m.id}><Link className={link} href={`/${L}/admin/manifests#${m.manifest_number}`} dir="ltr">{m.manifest_number}</Link> · {t(`a.agp.mstatus.${m.status}`)} · {n} {t('a.agp.col.boxes')} · {a?.full_name ?? a?.username ?? ''}</li>; })}</ul></CardBody></Card>
      </>)}
    </div>
  );
}
