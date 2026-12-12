import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle, StatCard } from '@/components/ui/card';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { AgentForm } from '@/components/admin/agent-form';
import { updateAgentAction, agentPasswordAction, agentActiveAction, adminMessageAgentAction } from '../actions';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { one, uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const cls = 'mt-1 block w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm';
export default async function AgentDetail({ params, searchParams }: { params: { locale: Locale; id: string }; searchParams: { ok?: string; err?: string } }) {
  const me = await requireOffice(params.locale, 'agents.manage'); if (!uuidOk(params.id)) notFound();
  const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  const { data: a } = await sb.from('agents').select('*, profile:profiles(id,full_name,username,email,phone,address,is_active)').eq('profile_id', params.id).maybeSingle(); if (!a) notFound();
  const p = one<{ id: string; full_name: string | null; username: string; email: string; phone: string | null; address: string | null; is_active: boolean }>(a.profile)!;
  const [{ data: hubs }, { data: dests }, { data: sel }, { data: bks }, { data: hist }] = await Promise.all([
    sb.from('hubs').select('id,code,name').eq('is_active', true).order('code'), sb.from('destinations').select('id,name_en').order('sort_order'), sb.from('agent_hubs').select('hub_id').eq('agent_id', a.profile_id),
    sb.from('v_booking_list').select('id,sno,receiver,country,status,shipment_status,total,balance').eq('agent_id', a.profile_id).order('created_at', { ascending: false }).limit(200),
    sb.from('login_history').select('id,success,reason,ip,created_at').eq('user_id', a.profile_id).order('created_at', { ascending: false }).limit(10)]);
  // Effective agent.* permissions (role default minus explicit denials), performance and the message thread. Read after the office gate above.
  const adm = createAdminClient(); const PERMS = ['agent.status', 'agent.book', 'agent.manifest', 'agent.deliver', 'agent.payments', 'agent.notes'];
  const [{ data: denied }, { data: cols }, { data: reqs }, { data: pods }, { data: msgs }] = await Promise.all([
    adm.from('user_permissions').select('granted,permissions!inner(code)').eq('user_id', p.id).in('permissions.code', PERMS),
    sb.from('agent_collections').select('amount,status').eq('agent_id', p.id),
    sb.from('booking_requests').select('status').eq('agent_id', p.id),
    sb.from('delivery_proofs').select('id', { count: 'exact', head: false }).eq('agent_id', p.id),
    sb.from('agent_messages').select('id,from_office,subject,body,created_at').eq('agent_id', p.id).order('created_at', { ascending: false }).limit(20)]);
  const off = new Set((denied ?? []).filter((d) => d.granted === false).map((d) => one<{ code: string }>(d.permissions)?.code));
  const effective = PERMS.filter((x) => !off.has(x));
  const colSum = (st: string) => (cols ?? []).filter((c) => c.status === st).reduce((x, c) => x + Number(c.amount), 0);
  const live = (bks ?? []).filter((b) => b.status !== 'cancelled'); const delivered = live.filter((b) => b.status === 'delivered').length; const active = live.length - delivered;
  return (
    <div className="space-y-5">
      <Link href={`/${L}/admin/agents`} className="text-sm font-medium text-royal-700 hover:underline">← {t('a.nav.agents')}</Link>
      <h1 className="text-2xl font-bold">{p.full_name ?? p.username} <span className="text-sm font-normal text-navy-700/70" dir="ltr">{a.agent_code} · @{p.username} · {p.email}</span></h1>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6"><StatCard label={t('a.ag.assigned')} value={live.length} /><StatCard label={t('a.ag.active')} value={active} /><StatCard label={t('a.ag.delivered')} value={delivered} /><StatCard label={t('a.agp.perf.pods')} value={pods?.length ?? 0} /><StatCard label={t('a.agp.perf.requests')} value={`${(reqs ?? []).filter((r) => r.status === 'converted').length}/${reqs?.length ?? 0}`} /><StatCard label={t('a.agp.perf.collected')} value={`${money(colSum('verified'))} (+${money(colSum('pending'))})`} /></div>
      <Card><CardHeader><CardTitle>{t('a.cu.details')}</CardTitle></CardHeader><CardBody><AgentForm action={updateAgentAction} locale={L} t={t} hubs={hubs ?? []} destinations={dests ?? []} selectedHubs={(sel ?? []).map((x) => x.hub_id)} perms={effective} canEditPerms={me.role === 'super_admin'} a={{ id: p.id, full_name: p.full_name, phone: p.phone, address: p.address, company_name: a.company_name, destination_id: a.destination_id, commission_rate: a.commission_rate, is_all_hubs: a.is_all_hubs }} /></CardBody></Card>
      <div className="grid gap-5 md:grid-cols-2">
        <Card><CardHeader><CardTitle>{t('a.st.resetPassword')}</CardTitle></CardHeader><CardBody><form action={agentPasswordAction} className="space-y-3"><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={p.id} /><label className="block text-sm font-medium">{t('a.st.tempPassword')}<input name="password" required minLength={8} autoComplete="new-password" className={cls} dir="ltr" /></label><p className="text-xs text-navy-700/70">{t('a.st.tempHint')}</p><Button type="submit" variant="secondary">{t('a.st.resetPassword')}</Button></form></CardBody></Card>
        <Card><CardHeader><CardTitle>{t('a.f.is_active')}: {p.is_active ? '✓' : '—'}</CardTitle></CardHeader><CardBody><form action={agentActiveAction}><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={p.id} /><input type="hidden" name="active" value={p.is_active ? '0' : '1'} /><Button type="submit" variant={p.is_active ? 'danger' : 'primary'}>{p.is_active ? t('a.st.deactivate') : t('a.st.activate')}</Button></form></CardBody></Card></div>
      <Card id="messages"><CardHeader><CardTitle>{t('a.agp.nav.messages')}</CardTitle></CardHeader><CardBody className="space-y-4">
        <form action={adminMessageAgentAction} className="space-y-2"><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={p.id} /><input name="subject" placeholder={t('a.agp.subject')} maxLength={120} className={cls} /><textarea name="body" required maxLength={2000} rows={3} placeholder={t('a.agp.message')} className={cls} /><Button type="submit" variant="secondary">{t('a.agp.send')}</Button></form>
        <ul className="space-y-2 text-sm">{(msgs ?? []).map((m) => <li key={m.id} className={m.from_office ? 'rounded-lg bg-sky-50 p-3' : 'rounded-lg border border-navy-100 p-3'}><p className="text-xs font-semibold text-royal-700">{m.from_office ? t('a.agp.fromOffice') : p.full_name ?? p.username} · {formatDateTime(m.created_at, L)}</p>{m.subject && <p className="font-semibold">{m.subject}</p>}<p className="whitespace-pre-wrap">{m.body}</p></li>)}</ul></CardBody></Card>
      <Card><CardHeader><CardTitle>{t('a.ag.shipments')}</CardTitle></CardHeader><CardBody className="p-0"><TableWrap className="border-0"><Table><THead><tr><TH>{t('a.conv.sno')}</TH><TH>{t('a.req.receiver')}</TH><TH>{t('a.bk.col.destination')}</TH><TH>{t('a.bk.col.shipment')}</TH><TH>{t('a.conv.total')}</TH><TH>{t('a.conv.balance')}</TH></tr></THead>
        <tbody>{(bks ?? []).length === 0 && <TR><TD colSpan={6}>—</TD></TR>}{bks?.map((b) => <TR key={b.id}><TD dir="ltr"><Link className="font-semibold text-royal-700 hover:underline" href={`/${L}/admin/bookings/${b.id}`}>{b.sno}</Link></TD><TD>{b.receiver}</TD><TD>{b.country}</TD><TD>{t(`a.state.${b.status}`)}</TD><TD dir="ltr">{money(b.total)}</TD><TD dir="ltr">{money(b.balance)}</TD></TR>)}</tbody></Table></TableWrap></CardBody></Card>
      <Card><CardHeader><CardTitle>{t('a.st.loginHistory')}</CardTitle></CardHeader><CardBody><ul className="divide-y divide-navy-100 text-sm">{(hist ?? []).length === 0 && <li>—</li>}{hist?.map((h) => <li key={h.id} className="flex justify-between py-1.5"><span>{h.success ? '✓' : '✗'} <span dir="ltr">{h.ip ?? ''}</span> {h.reason ?? ''}</span><span className="text-navy-700/70">{formatDateTime(h.created_at, L)}</span></li>)}</ul></CardBody></Card>
    </div>
  );
}
