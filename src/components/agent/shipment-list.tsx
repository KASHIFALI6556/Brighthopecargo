import Link from 'next/link';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { Alert } from '@/components/ui/alert';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDate, formatDateTime } from '@/lib/i18n/localized';
import { likeSafe } from '@/lib/admin/util';
import { cn } from '@/lib/utils';
import type { Locale } from '@/lib/i18n/config';

const PAGE = 25;
export const PAY = ['unpaid', 'partially_paid', 'paid'];
export const BOOK = ['confirmed', 'collected', 'received_at_hub', 'in_transit', 'arrived', 'out_for_delivery', 'delivered', 'on_hold'];
export const payBadge: Record<string, string> = { unpaid: 'bg-red-100 text-red-800', partially_paid: 'bg-amber-100 text-amber-800', paid: 'bg-emerald-100 text-emerald-800', refunded: 'bg-navy-100 text-navy-700' };

/** Hub-scoped by RLS (v_booking_list is security_invoker): an agent can never list another hub's shipments, whatever the filters say. */
export async function ShipmentList({ locale, sp, path, mineOnly, userId }: { locale: Locale; sp: Record<string, string | undefined>; path: string; mineOnly?: boolean; userId: string }) {
  const t = await getT(locale); const sb = createClient();
  const page = Math.max(1, Number(sp.page) || 1);
  let q = sb.from('v_booking_list').select('*', { count: 'exact' }).neq('status', 'cancelled').order('created_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (mineOnly) q = q.eq('agent_id', userId);
  const s = likeSafe(sp.q ?? '');
  if (s) q = q.or(['sno', 'tracking_number', 'sender', 'sender_phone', 'receiver', 'receiver_phone'].map((c) => `${c}.ilike.%${s}%`).join(','));
  if (sp.from) q = q.gte('booking_date', sp.from);
  if (sp.to) q = q.lte('booking_date', sp.to);
  if (sp.city) q = q.or(`city_text.ilike.%${likeSafe(sp.city)}%,city.ilike.%${likeSafe(sp.city)}%`);
  if (sp.status) q = q.eq('status', sp.status);
  if (sp.pay) q = q.eq('payment_status', sp.pay);
  const { data, count, error } = await q;
  const ids = (data ?? []).map((b) => b.id as string);
  const { data: upd } = ids.length ? await sb.from('bookings').select('id,updated_at').in('id', ids) : { data: [] as { id: string; updated_at: string }[] };
  const updated = new Map((upd ?? []).map((u) => [u.id, u.updated_at]));
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const qs = (extra: Record<string, string>) => { const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]); Object.entries(extra).forEach(([k, v]) => u.set(k, v)); return `?${u}`; };
  const sel = 'h-9 rounded-lg border border-navy-100 bg-white px-2 text-sm'; const link = 'font-medium text-royal-700 hover:underline';
  return (
    <div className="space-y-4">
      <form className="grid gap-3 rounded-xl border border-navy-100 bg-white p-4 md:grid-cols-4 xl:grid-cols-6" method="get">
        <input name="q" defaultValue={sp.q} placeholder={t('a.agp.searchPh')} className="h-9 rounded-lg border border-navy-100 px-3 text-sm md:col-span-2" aria-label={t('a.bk.search')} />
        <input type="date" name="from" defaultValue={sp.from} className={sel} aria-label={t('a.bk.from')} /><input type="date" name="to" defaultValue={sp.to} className={sel} aria-label={t('a.bk.to')} />
        <input name="city" defaultValue={sp.city} placeholder={t('a.bk.city')} className={sel} />
        <select name="status" defaultValue={sp.status ?? ''} className={sel}><option value="">{t('a.bk.anyBooking')}</option>{BOOK.map((x) => <option key={x} value={x}>{t(`a.state.${x}`)}</option>)}</select>
        <select name="pay" defaultValue={sp.pay ?? ''} className={sel}><option value="">{t('a.bk.anyPayment')}</option>{PAY.map((x) => <option key={x} value={x}>{t(`a.pay.${x}`)}</option>)}</select>
        <div className="flex gap-2"><button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button><Link href="?" className="inline-flex h-9 items-center rounded-lg px-3 text-sm text-navy-700 hover:bg-navy-50">{t('a.bk.clear')}</Link></div>
      </form>
      <p className="text-sm text-navy-700/70">{count ?? 0} {t('a.bk.records')}</p>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {!error && (data?.length ?? 0) === 0 ? <Alert variant="info">{t('a.agp.none')}</Alert> : (
        <TableWrap><Table>
          <THead><tr>{['sno', 'tracking', 'date', 'sender', 'receiver', 'destination', 'boxes', 'weight', 'shipment', 'payment', 'updated'].map((k) => <TH key={k} className="whitespace-nowrap">{t(`a.agp.col.${k}`)}</TH>)}</tr></THead>
          <tbody>{data?.map((b) => (
            <TR key={b.id}>
              <TD dir="ltr"><Link href={`/${locale}/agent/shipments/${b.id}`} className="font-semibold text-royal-700 hover:underline">{b.sno}</Link></TD>
              <TD dir="ltr" className="text-xs">{b.tracking_number ?? '—'}</TD><TD className="whitespace-nowrap">{formatDate(b.created_at, locale)}</TD>
              <TD>{b.sender}<span className="block text-xs text-navy-700/60" dir="ltr">{b.sender_phone}</span></TD><TD>{b.receiver}<span className="block text-xs text-navy-700/60" dir="ltr">{b.receiver_phone}</span></TD>
              <TD>{b.country}{b.city || b.city_text ? ` — ${b.city ?? b.city_text}` : ''}</TD><TD dir="ltr">{b.boxes}</TD><TD dir="ltr">{b.weight_kg}</TD>
              <TD className="text-xs">{b.shipment_status ? t(`a.box.${b.shipment_status}`) : t(`a.state.${b.status}`)}{b.status === 'on_hold' ? ` · ${t('a.state.on_hold')}` : ''}</TD>
              <TD><span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', payBadge[b.payment_status])}>{t(`a.pay.${b.payment_status}`)}</span></TD>
              <TD className="whitespace-nowrap text-xs">{updated.get(b.id) ? formatDateTime(updated.get(b.id)!, locale) : '—'}</TD>
            </TR>))}</tbody>
        </Table></TableWrap>)}
      {pages > 1 && <div className="flex items-center justify-center gap-3 text-sm">
        {page > 1 && <Link className={link} href={`${path}${qs({ page: String(page - 1) })}`}>← {t('a.bk.prev')}</Link>}<span>{page} / {pages}</span>
        {page < pages && <Link className={link} href={`${path}${qs({ page: String(page + 1) })}`}>{t('a.bk.next')} →</Link>}</div>}
    </div>
  );
}
