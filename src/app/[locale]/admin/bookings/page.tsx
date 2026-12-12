import Link from 'next/link';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { Alert } from '@/components/ui/alert';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDate } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { waUrl } from '@/lib/admin/booking-doc';
import { likeSafe } from '@/lib/admin/util';
import { cn } from '@/lib/utils';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const PAGE = 25;
const PAY = ['unpaid', 'partially_paid', 'paid', 'refunded'];
const BOOK = ['confirmed', 'collected', 'received_at_hub', 'in_transit', 'arrived', 'out_for_delivery', 'delivered', 'on_hold', 'cancelled'];
const SHIP = ['pending', 'received_at_hub', 'packed', 'manifested', 'in_transit', 'customs', 'arrived', 'out_for_delivery', 'delivered', 'cancelled'];
const payBadge: Record<string, string> = { unpaid: 'bg-red-100 text-red-800', partially_paid: 'bg-amber-100 text-amber-800', paid: 'bg-emerald-100 text-emerald-800', refunded: 'bg-navy-100 text-navy-700' };

export default async function BookingsPage({ params, searchParams: sp }: { params: { locale: Locale }; searchParams: Record<string, string | undefined> }) {
  const profile = await requireOffice(params.locale, 'bookings.view', 'bookings.manage');
  const t = await getT(params.locale);
  const L = params.locale; const sb = createClient();
  const page = Math.max(1, Number(sp.page) || 1);
  let q = sb.from('v_booking_list').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  const s = likeSafe(sp.q ?? '');
  if (s) q = q.or(['sno', 'tracking_number', 'reference', 'sender', 'sender_phone', 'cpr', 'receiver', 'receiver_phone'].map((c) => `${c}.ilike.%${s}%`).join(','));
  if (sp.from) q = q.gte('booking_date', sp.from);
  if (sp.to) q = q.lte('booking_date', sp.to);
  if (sp.country) q = q.eq('country_code', sp.country);
  if (sp.city) q = q.ilike('city_text', `%${likeSafe(sp.city)}%`);
  if (sp.agent) q = q.eq('agent_id', sp.agent);
  if (sp.status) q = q.eq('status', sp.status);
  if (sp.pay) q = q.eq('payment_status', sp.pay);
  if (sp.ship) q = q.eq('shipment_status', sp.ship);
  const [{ data, count, error }, { data: countries }, { data: agents }] = await Promise.all([
    q,
    sb.from('destinations').select('code,name_en').order('sort_order'),
    sb.from('agents').select('profile_id,agent_code,profiles!inner(full_name,username)').order('agent_code'),
  ]);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  const qs = (extra: Record<string, string>) => { const u = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]); Object.entries(extra).forEach(([k, v]) => u.set(k, v)); return `?${u}`; };
  const sel = 'h-9 rounded-lg border border-navy-100 bg-white px-2 text-sm';
  const link = 'font-medium text-royal-700 hover:underline';
  const canStatus = profile.permissions.includes('shipments.update'); const canPay = profile.permissions.includes('payments.record'); const canManage = profile.permissions.includes('bookings.manage');
  const agentName = (a: { profile_id: string; agent_code: string; profiles: unknown }) => { const p = Array.isArray(a.profiles) ? a.profiles[0] : a.profiles as { full_name: string | null; username: string | null }; return `${p?.full_name ?? p?.username ?? ''} (${a.agent_code})`; };
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-bold">{t('a.nav.bookings')}</h1><span className="text-sm text-navy-700/70">{count ?? 0} {t('a.bk.records')}</span></div>
      <form className="grid gap-3 rounded-xl border border-navy-100 bg-white p-4 md:grid-cols-4 xl:grid-cols-6" method="get">
        <input name="q" defaultValue={sp.q} placeholder={t('a.bk.searchPh')} className="h-9 rounded-lg border border-navy-100 px-3 text-sm md:col-span-2" aria-label={t('a.bk.search')} />
        <input type="date" name="from" defaultValue={sp.from} className={sel} aria-label={t('a.bk.from')} /><input type="date" name="to" defaultValue={sp.to} className={sel} aria-label={t('a.bk.to')} />
        <select name="country" defaultValue={sp.country ?? ''} className={sel}><option value="">{t('a.bk.allCountries')}</option>{countries?.map((c) => <option key={c.code} value={c.code}>{c.name_en}</option>)}</select>
        <input name="city" defaultValue={sp.city} placeholder={t('a.bk.city')} className={sel} />
        <select name="agent" defaultValue={sp.agent ?? ''} className={sel}><option value="">{t('a.bk.allAgents')}</option>{agents?.map((a) => <option key={a.profile_id} value={a.profile_id}>{agentName(a)}</option>)}</select>
        <select name="status" defaultValue={sp.status ?? ''} className={sel}><option value="">{t('a.bk.anyBooking')}</option>{BOOK.map((x) => <option key={x} value={x}>{t(`a.state.${x}`)}</option>)}</select>
        <select name="pay" defaultValue={sp.pay ?? ''} className={sel}><option value="">{t('a.bk.anyPayment')}</option>{PAY.map((x) => <option key={x} value={x}>{t(`a.pay.${x}`)}</option>)}</select>
        <select name="ship" defaultValue={sp.ship ?? ''} className={sel}><option value="">{t('a.bk.anyShipment')}</option>{SHIP.map((x) => <option key={x} value={x}>{t(`a.box.${x}`)}</option>)}</select>
        <div className="flex gap-2"><button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button><Link href="?" className="inline-flex h-9 items-center rounded-lg px-3 text-sm text-navy-700 hover:bg-navy-50">{t('a.bk.clear')}</Link></div>
      </form>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {!error && (data?.length ?? 0) === 0 ? <Alert variant="info">{t('a.bk.none')}</Alert> : (
        <TableWrap><Table>
          <THead><tr>{['sno', 'reference', 'date', 'sender', 'mobile', 'receiver', 'destination', 'boxes', 'weight', 'total', 'paid', 'balance', 'payment', 'shipment', 'agent', 'actions'].map((k) => <TH key={k} className="whitespace-nowrap">{t(`a.bk.col.${k}`)}</TH>)}</tr></THead>
          <tbody>{data?.map((b) => (
            <TR key={b.id} data-sno={b.sno}>
              <TD dir="ltr"><Link href={`/${L}/admin/bookings/${b.id}`} className="font-semibold text-royal-700 hover:underline">{b.sno}</Link></TD>
              <TD dir="ltr" className="text-xs">{b.reference ?? '—'}</TD><TD className="whitespace-nowrap">{formatDate(b.created_at, L)}</TD>
              <TD>{b.sender}</TD><TD dir="ltr">{b.sender_phone}</TD><TD>{b.receiver}</TD><TD>{b.country}{b.city ? ` — ${b.city}` : ''}</TD>
              <TD dir="ltr">{b.boxes}</TD><TD dir="ltr">{b.weight_kg}</TD><TD dir="ltr">{money(b.total)}</TD><TD dir="ltr">{money(b.paid)}</TD><TD dir="ltr" className={Number(b.balance) > 0 ? 'font-semibold text-red-700' : ''}>{money(b.balance)}</TD>
              <TD><span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', payBadge[b.payment_status])}>{t(`a.pay.${b.payment_status}`)}</span></TD>
              <TD className="text-xs">{b.status === 'cancelled' ? t('a.state.cancelled') : b.shipment_status ? t(`a.box.${b.shipment_status}`) : '—'}{b.status === 'on_hold' ? ` · ${t('a.state.on_hold')}` : ''}</TD>
              <TD className="text-xs">{b.agent ?? '—'}</TD>
              <TD><div className="flex flex-wrap gap-x-2 gap-y-1 text-xs">
                <Link className={link} href={`/${L}/admin/bookings/${b.id}`}>{t('a.view')}</Link>
                {canManage && <Link className={link} href={`/${L}/admin/bookings/${b.id}/edit`}>{t('a.edit')}</Link>}
                {canStatus && <Link className={link} href={`/${L}/admin/bookings/${b.id}#status`}>{t('a.bk.updateStatus')}</Link>}
                {canManage && <Link className={link} href={`/${L}/admin/bookings/${b.id}#agent`}>{t('a.bk.assignAgent')}</Link>}
                <Link className={link} href={`/${L}/admin/bookings/${b.id}/receipt`}>{t('a.bk.printReceipt')}</Link>
                <Link className={link} href={`/${L}/admin/bookings/${b.id}/labels`}>{t('a.bk.printLabel')}</Link>
                <a className={link} target="_blank" rel="noopener noreferrer" href={waUrl(b.sender_phone, `BRIGHT HOPE CARGO — S.No ${b.sno}, tracking ${b.tracking_number ?? ''}. Balance: ${money(b.balance)}.`)}>{t('a.bk.whatsapp')}</a>
                {canPay && Number(b.balance) > 0 && <Link className={link} href={`/${L}/admin/bookings/${b.id}#payment`}>{t('a.bk.recordPayment')}</Link>}
                {canManage && b.status !== 'cancelled' && b.status !== 'delivered' && <Link className="font-medium text-red-700 hover:underline" href={`/${L}/admin/bookings/${b.id}#cancel`}>{t('a.bk.cancel')}</Link>}
              </div></TD>
            </TR>))}</tbody>
        </Table></TableWrap>
      )}
      {pages > 1 && <div className="flex items-center justify-center gap-3 text-sm">
        {page > 1 && <Link className={link} href={qs({ page: String(page - 1) })}>← {t('a.bk.prev')}</Link>}<span>{page} / {pages}</span>
        {page < pages && <Link className={link} href={qs({ page: String(page + 1) })}>{t('a.bk.next')} →</Link>}</div>}
    </div>
  );
}
