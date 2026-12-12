import { Alert } from '@/components/ui/alert';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { FieldBookingForm } from '@/components/agent/panels';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const badge: Record<string, string> = { new: 'bg-amber-100 text-amber-800', contacted: 'bg-amber-100 text-amber-800', converted: 'bg-emerald-100 text-emerald-800', rejected: 'bg-red-100 text-red-800' };

export default async function FieldBooking({ params }: { params: { locale: Locale } }) {
  const L = params.locale; const agent = await requireAgent(L, 'agent.book'); const t = await getT(L); const sb = createClient();
  const [{ data: countries }, { data: modes }, { data: mine }] = await Promise.all([
    sb.from('destinations').select('code,name_en').eq('is_active', true).order('sort_order'),
    sb.from('shipping_modes').select('code,name_en').eq('is_active', true).order('name_en'),
    sb.from('booking_requests').select('id,request_number,sender_name,receiver_name,box_count,total_weight_kg,status,rejected_reason,created_at').eq('agent_id', agent.id).order('created_at', { ascending: false }).limit(30),
  ]);
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold">{t('a.agp.nav.field')}</h1><p className="text-sm text-navy-700/70">{t('a.agp.fieldHint')}</p></div>
      {agent.hubs.length === 0 ? <Alert variant="error">{t('a.agp.noHubs')}</Alert> :
        <FieldBookingForm hubs={agent.hubs} countries={(countries ?? []).map((c) => ({ code: c.code, name: c.name_en }))} modes={(modes ?? []).map((m) => ({ code: m.code, name: m.name_en }))} />}
      <section className="space-y-2"><h2 className="text-lg font-semibold">{t('a.agp.mySubmissions')}</h2>
        {(mine?.length ?? 0) === 0 ? <Alert variant="info">{t('a.agp.none')}</Alert> : (
          <TableWrap><Table><THead><tr>{['ref', 'sender', 'receiver', 'boxes', 'weight', 'status', 'date'].map((k) => <TH key={k}>{t(`a.agp.col.${k}`)}</TH>)}</tr></THead>
            <tbody>{mine?.map((r) => <TR key={r.id}><TD dir="ltr" className="font-semibold">{r.request_number}</TD><TD>{r.sender_name}</TD><TD>{r.receiver_name}</TD><TD dir="ltr">{r.box_count}</TD><TD dir="ltr">{r.total_weight_kg}</TD>
              <TD><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge[r.status] ?? ''}`}>{t(`a.agp.rstatus.${r.status}`)}</span>{r.rejected_reason ? <span className="block text-xs text-red-700">{r.rejected_reason}</span> : null}</TD><TD className="whitespace-nowrap">{formatDateTime(r.created_at, L)}</TD></TR>)}</tbody></Table></TableWrap>)}
      </section>
    </div>
  );
}
