import Link from 'next/link';
import { Banknote, Building2, Coins, CreditCard, CalendarDays, CalendarRange, AlertCircle, Undo2 } from 'lucide-react';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { Alert } from '@/components/ui/alert';
import { StatCard } from '@/components/ui/card';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function PaymentsPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { method?: string; kind?: string; from?: string; to?: string } }) {
  await requireOffice(params.locale, 'payments.view', 'payments.record');
  const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  let q = sb.from('payments').select('id,payment_number,paid_at,amount,method,kind,reference,note,booking:bookings(id,booking_number),order:orders(id,order_number),customer:customers(full_name),receipts(id,receipt_number)').order('paid_at', { ascending: false }).limit(100);
  if (searchParams.method) q = q.eq('method', searchParams.method);
  if (searchParams.kind) q = q.eq('kind', searchParams.kind);
  if (searchParams.from) q = q.gte('paid_at', searchParams.from);
  if (searchParams.to) q = q.lte('paid_at', `${searchParams.to}T23:59:59+03:00`);
  const [{ data: fin }, { data, error }] = await Promise.all([sb.rpc('finance_summary'), q]);
  const f = (fin ?? {}) as Record<string, number>;
  const sel = 'h-9 rounded-lg border border-navy-100 bg-white px-2 text-sm';
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('a.nav.payments')}</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="finance">
        <StatCard label={t('a.fin.cash')} value={money(f.cash_received)} icon={<Banknote className="h-5 w-5" />} />
        <StatCard label={t('a.fin.bank')} value={money(f.bank_transfers)} icon={<Building2 className="h-5 w-5" />} />
        <StatCard label={t('a.fin.total')} value={money(f.total_collection)} icon={<Coins className="h-5 w-5" />} />
        <StatCard label={t('a.fin.outstanding')} value={money(f.outstanding_cargo)} icon={<AlertCircle className="h-5 w-5" />} />
        <StatCard label={t('a.fin.daily')} value={money(f.daily_collection)} icon={<CalendarDays className="h-5 w-5" />} />
        <StatCard label={t('a.fin.monthly')} value={money(f.monthly_collection)} icon={<CalendarRange className="h-5 w-5" />} />
        <StatCard label={t('a.fin.online')} value={money(f.online)} icon={<CreditCard className="h-5 w-5" />} />
        <StatCard label={t('a.fin.refunds')} value={money(f.refunds)} icon={<Undo2 className="h-5 w-5" />} />
      </div>
      <p className="text-xs text-navy-700/70">{t('a.fin.split', { cargo: money(f.cargo_collection), product: money(f.product_collection) })}</p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <form className="flex flex-wrap items-center gap-2" method="get">
          <select name="method" defaultValue={searchParams.method ?? ''} className={sel}><option value="">{t('a.pay.anyMethod')}</option>{['cash', 'bank_transfer', 'online', 'other'].map((m) => <option key={m} value={m}>{t(`a.method.${m}`)}</option>)}</select>
          <select name="kind" defaultValue={searchParams.kind ?? ''} className={sel}><option value="">{t('a.pay.anyKind')}</option><option value="payment">{t('a.pay.payment')}</option><option value="refund">{t('a.pay.refund')}</option></select>
          <input type="date" name="from" defaultValue={searchParams.from} className={sel} aria-label={t('a.bk.from')} /><input type="date" name="to" defaultValue={searchParams.to} className={sel} aria-label={t('a.bk.to')} />
          <button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button></form>
        <form action={`/${L}/admin/bookings`} method="get" className="flex items-center gap-2"><input name="q" placeholder={t('a.pay.findBooking')} className="h-9 rounded-lg border border-navy-100 px-3 text-sm" /><button className="h-9 rounded-lg bg-sky-100 px-4 text-sm font-medium text-navy-800">{t('a.pay.goRecord')}</button></form>
      </div>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {!error && (data?.length ?? 0) === 0 ? <Alert variant="info">{t('a.pay.none')}</Alert> : (
        <TableWrap><Table>
          <THead><tr><TH>{t('a.pay.no')}</TH><TH>{t('admin.requests.date')}</TH><TH>{t('a.pay.for')}</TH><TH>{t('a.pay.customer')}</TH><TH>{t('a.conv.method')}</TH><TH>{t('a.pay.reference')}</TH><TH>{t('a.pay.amount')}</TH><TH>{t('a.nav.receipts')}</TH></tr></THead>
          <tbody>{data?.map((p) => { const bk = one(p.booking); const od = one(p.order); const rc = Array.isArray(p.receipts) ? p.receipts[0] : p.receipts as { id: string; receipt_number: string } | null; return (
            <TR key={p.id}><TD dir="ltr" className="font-semibold">{p.payment_number}</TD><TD>{p.paid_at ? formatDateTime(p.paid_at, L) : '—'}</TD>
              <TD dir="ltr">{bk ? <Link className="text-royal-700 hover:underline" href={`/${L}/admin/bookings/${bk.id}`}>{bk.booking_number}</Link> : od ? <Link className="text-royal-700 hover:underline" href={`/${L}/admin/orders/${od.id}`}>{od.order_number}</Link> : '—'}</TD>
              <TD>{one(p.customer)?.full_name ?? '—'}</TD><TD>{t(`a.method.${p.method}`)}</TD><TD dir="ltr">{p.reference ?? '—'}</TD>
              <TD dir="ltr" className={p.kind === 'refund' ? 'font-semibold text-red-700' : 'font-semibold text-emerald-700'}>{p.kind === 'refund' ? '−' : '+'}{money(p.amount)}</TD>
              <TD>{rc ? <Link className="text-royal-700 hover:underline" dir="ltr" href={`/${L}/admin/receipts/${rc.id}`}>{rc.receipt_number}</Link> : '—'}</TD></TR>); })}</tbody>
        </Table></TableWrap>)}
    </div>
  );
}
