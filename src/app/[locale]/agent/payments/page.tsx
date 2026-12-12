import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const badge: Record<string, string> = { pending: 'bg-amber-100 text-amber-800', verified: 'bg-emerald-100 text-emerald-800', rejected: 'bg-red-100 text-red-800' };

export default async function AgentPayments({ params }: { params: { locale: Locale } }) {
  const L = params.locale; const agent = await requireAgent(L, 'agent.payments'); const t = await getT(L);
  const { data } = await createClient().from('agent_collections').select('id,collection_number,amount,method,reference,note,status,review_note,collected_at,booking_id,bookings(booking_number,receiver_name,customers(full_name))').eq('agent_id', agent.id).order('collected_at', { ascending: false }).limit(100);
  const sum = (s: string) => (data ?? []).filter((c) => c.status === s).reduce((a, c) => a + Number(c.amount), 0);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('a.agp.nav.payments')}</h1>
      <p className="text-sm text-navy-700/80">{t('a.agp.pendingVerifyHint')} <Link className="font-medium text-royal-700 hover:underline" href={`/${L}/agent/shipments`}>{t('a.agp.nav.shipments')} →</Link></p>
      <div className="grid gap-3 sm:grid-cols-3">{(['pending', 'verified', 'rejected'] as const).map((s) => <div key={s} className="rounded-xl border border-navy-100 bg-white p-4"><p className="text-xs text-navy-700/70">{t(`a.agp.cstatus.${s}`)}</p><p className="mt-1 text-xl font-bold" dir="ltr">{money(sum(s))}</p></div>)}</div>
      {(data?.length ?? 0) === 0 ? <Alert variant="info">{t('a.agp.none')}</Alert> : (
        <TableWrap><Table><THead><tr>{['no', 'sno', 'customer', 'amount', 'method', 'reference', 'date', 'status', 'notes'].map((k) => <TH key={k}>{t(`a.agp.col.${k === 'no' ? 'collection' : k}`)}</TH>)}</tr></THead>
          <tbody>{data?.map((c) => { const bk = one<{ booking_number: string; customers: unknown }>(c.bookings); const cu = one<{ full_name: string }>(bk?.customers);
            return <TR key={c.id}><TD dir="ltr" className="font-semibold">{c.collection_number}</TD><TD dir="ltr"><Link className="text-royal-700 hover:underline" href={`/${L}/agent/shipments/${c.booking_id}`}>{bk?.booking_number}</Link></TD><TD>{cu?.full_name}</TD><TD dir="ltr">{money(c.amount)}</TD><TD>{t(`a.method.${c.method}`)}</TD><TD dir="ltr">{c.reference ?? '—'}</TD><TD className="whitespace-nowrap">{formatDateTime(c.collected_at, L)}</TD>
              <TD><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge[c.status]}`}>{t(`a.agp.cstatus.${c.status}`)}</span></TD><TD className="text-xs">{c.review_note ?? c.note ?? ''}</TD></TR>; })}</tbody></Table></TableWrap>)}
    </div>
  );
}
