import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { reviewCollectionAction } from './actions';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const badge: Record<string, string> = { pending: 'bg-amber-100 text-amber-800', verified: 'bg-emerald-100 text-emerald-800', rejected: 'bg-red-100 text-red-800' };

export default async function AgentCollections({ params, searchParams }: { params: { locale: Locale }; searchParams: { all?: string; ok?: string; err?: string } }) {
  const L = params.locale; const me = await requireOffice(L, 'payments.verify', 'payments.view'); const t = await getT(L); const sb = createClient();
  const canReview = me.permissions.includes('payments.verify') && me.permissions.includes('payments.record');
  let q = sb.from('agent_collections').select('id,collection_number,amount,method,reference,note,status,review_note,collected_at,booking_id,bookings(booking_number,total,amount_paid),agent:profiles!agent_collections_agent_id_fkey(full_name,username),hub:hubs(name)').order('collected_at', { ascending: false }).limit(150);
  if (!searchParams.all) q = q.eq('status', 'pending');
  const { data, error } = await q;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t('a.agp.collections')}</h1><Link href={searchParams.all ? `/${L}/admin/agent-collections` : '?all=1'} className="rounded-lg border border-navy-100 px-3 py-2 text-sm font-medium">{searchParams.all ? t('a.agp.pendingOnly') : t('a.nt.showAll')}</Link></div>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}{error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {(data?.length ?? 0) === 0 && !error ? <Alert variant="info">{t('a.agp.none')}</Alert> : (
        <TableWrap><Table><THead><tr>{['collection', 'sno', 'agent', 'hub', 'amount', 'method', 'reference', 'date', 'status', 'actions'].map((k) => <TH key={k}>{t(`a.agp.col.${k}`)}</TH>)}</tr></THead>
          <tbody>{data?.map((c) => { const bk = one<{ booking_number: string; total: number; amount_paid: number }>(c.bookings); const a = one<{ full_name: string | null; username: string }>(c.agent); const h = one<{ name: string }>(c.hub);
            return <TR key={c.id}><TD dir="ltr" className="font-semibold">{c.collection_number}</TD><TD dir="ltr"><Link className="text-royal-700 hover:underline" href={`/${L}/admin/bookings/${c.booking_id}`}>{bk?.booking_number}</Link><span className="block text-xs text-navy-700/60">{t('a.conv.balance')}: {money(Number(bk?.total ?? 0) - Number(bk?.amount_paid ?? 0))}</span></TD>
              <TD>{a?.full_name ?? a?.username}</TD><TD>{h?.name}</TD><TD dir="ltr">{money(c.amount)}</TD><TD>{t(`a.method.${c.method}`)}</TD><TD dir="ltr">{c.reference ?? '—'}</TD><TD className="whitespace-nowrap">{formatDateTime(c.collected_at, L)}</TD>
              <TD><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge[c.status]}`}>{t(`a.agp.cstatus.${c.status}`)}</span></TD>
              <TD>{c.status === 'pending' && canReview ? <form action={reviewCollectionAction} className="flex flex-wrap items-center gap-2"><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={c.id} /><input name="note" placeholder={t('a.bk.note')} maxLength={300} className="h-8 w-32 rounded border border-navy-100 px-2 text-xs" />
                <Button type="submit" name="decision" value="verify" size="sm">{t('a.agp.verify')}</Button><Button type="submit" name="decision" value="reject" size="sm" variant="danger">{t('a.agp.reject')}</Button></form> : <span className="text-xs">{c.review_note ?? ''}</span>}</TD></TR>; })}</tbody></Table></TableWrap>)}
    </div>
  );
}
