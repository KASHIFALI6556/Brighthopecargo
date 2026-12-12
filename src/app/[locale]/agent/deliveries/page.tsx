import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function Deliveries({ params }: { params: { locale: Locale } }) {
  const L = params.locale; await requireAgent(L, 'agent.deliver'); const t = await getT(L); const sb = createClient();
  const [{ data: todo }, { data: done }] = await Promise.all([
    sb.from('v_booking_list').select('id,sno,receiver,receiver_phone,city_text,city,country,status,balance').in('status', ['arrived', 'out_for_delivery']).order('created_at'),
    sb.from('delivery_proofs').select('id,proof_number,receiver_name,delivered_at,booking_id,bookings(booking_number)').order('delivered_at', { ascending: false }).limit(30),
  ]);
  const link = 'font-medium text-royal-700 hover:underline';
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('a.agp.nav.deliveries')}</h1>
      <section className="space-y-2"><h2 className="text-lg font-semibold">{t('a.agp.toDeliver')}</h2>
        {(todo?.length ?? 0) === 0 ? <Alert variant="info">{t('a.agp.none')}</Alert> : (
          <TableWrap><Table><THead><tr>{['sno', 'receiver', 'mobile', 'destination', 'status', 'balance', 'actions'].map((k) => <TH key={k}>{t(`a.agp.col.${k}`)}</TH>)}</tr></THead>
            <tbody>{todo?.map((b) => <TR key={b.id}><TD dir="ltr" className="font-semibold">{b.sno}</TD><TD>{b.receiver}</TD><TD dir="ltr">{b.receiver_phone}</TD><TD>{b.country} {b.city ?? b.city_text ?? ''}</TD><TD>{t(`a.state.${b.status}`)}</TD><TD dir="ltr" className={Number(b.balance) > 0 ? 'font-semibold text-red-700' : ''}>{Number(b.balance).toFixed(3)}</TD>
              <TD><div className="flex gap-3 text-xs"><Link className={link} href={`/${L}/agent/deliveries/${b.id}`}>{t('a.agp.recordDelivery')}</Link><Link className={link} href={`/${L}/agent/shipments/${b.id}`}>{t('a.view')}</Link></div></TD></TR>)}</tbody></Table></TableWrap>)}
      </section>
      <section className="space-y-2"><h2 className="text-lg font-semibold">{t('a.agp.pods')}</h2>
        {(done?.length ?? 0) === 0 ? <Alert variant="info">{t('a.agp.none')}</Alert> : (
          <TableWrap><Table><THead><tr>{['pod', 'sno', 'receivedBy', 'date'].map((k) => <TH key={k}>{t(`a.agp.col.${k}`)}</TH>)}</tr></THead>
            <tbody>{done?.map((p) => { const bk = Array.isArray(p.bookings) ? p.bookings[0] : p.bookings; return <TR key={p.id}><TD dir="ltr" className="font-semibold">{p.proof_number}</TD><TD dir="ltr"><Link className={link} href={`/${L}/agent/shipments/${p.booking_id}`}>{(bk as { booking_number?: string } | null)?.booking_number}</Link></TD><TD>{p.receiver_name}</TD><TD className="whitespace-nowrap">{formatDateTime(p.delivered_at, L)}</TD></TR>; })}</tbody></Table></TableWrap>)}
      </section>
    </div>
  );
}
