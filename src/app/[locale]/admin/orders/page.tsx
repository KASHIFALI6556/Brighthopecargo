import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDate } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { likeSafe, one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const ORDER_STATUSES = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'];
export default async function OrdersPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { q?: string; st?: string; pay?: string; page?: string } }) {
  const profile = await requireOffice(params.locale, 'orders.view', 'orders.manage');
  const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  const canManage = profile.permissions.includes('orders.manage') || profile.role === 'super_admin';
  const page = Math.max(1, Number(searchParams.page) || 1); const PAGE = 30;
  let q = sb.from('orders').select('id,order_number,created_at,status,payment_status,total,amount_paid,customer:customers(full_name,phone)', { count: 'exact' }).order('created_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (searchParams.st && ORDER_STATUSES.includes(searchParams.st)) q = q.eq('status', searchParams.st);
  if (searchParams.pay && ['unpaid', 'partially_paid', 'paid', 'refunded'].includes(searchParams.pay)) q = q.eq('payment_status', searchParams.pay);
  const s = likeSafe(searchParams.q ?? ''); if (s) q = q.ilike('order_number', `%${s}%`);
  const { data, count, error } = await q; const sel = 'h-9 rounded-lg border border-navy-100 bg-white px-2 text-sm';
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t('a.nav.orders')} <span className="text-sm font-normal text-navy-700/70">({count ?? 0})</span></h1>{canManage && <Link href={`/${L}/admin/orders/new`} className="rounded-lg bg-royal-600 px-4 py-2 text-sm font-medium text-white">+ {t('a.ord.new')}</Link>}</div>
      <p className="text-sm text-navy-700/70">{t('a.ord.separate')}</p>
      <form method="get" className="flex flex-wrap gap-2"><input name="q" defaultValue={searchParams.q} placeholder={t('a.ord.search')} className="h-9 rounded-lg border border-navy-100 px-3 text-sm" />
        <select name="st" defaultValue={searchParams.st ?? ''} className={sel}><option value="">{t('a.ord.anyStatus')}</option>{ORDER_STATUSES.map((x) => <option key={x} value={x}>{t(`a.ord.status.${x}`)}</option>)}</select>
        <select name="pay" defaultValue={searchParams.pay ?? ''} className={sel}><option value="">{t('a.bk.anyPayment')}</option>{['unpaid', 'partially_paid', 'paid', 'refunded'].map((x) => <option key={x} value={x}>{t(`a.pay.${x}`)}</option>)}</select>
        <button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button></form>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {!error && (data?.length ?? 0) === 0 ? <Alert variant="info">{t('a.ord.none')}</Alert> : (
        <TableWrap><Table><THead><tr><TH>{t('a.ord.no')}</TH><TH>{t('admin.requests.date')}</TH><TH>{t('a.pay.customer')}</TH><TH>{t('a.conv.total')}</TH><TH>{t('a.conv.paid')}</TH><TH>{t('a.bk.col.payment')}</TH><TH>{t('a.ord.statusCol')}</TH></tr></THead>
          <tbody>{data!.map((o) => { const c = one<{ full_name: string; phone: string }>(o.customer); return <TR key={o.id}><TD dir="ltr"><Link className="font-semibold text-royal-700 hover:underline" href={`/${L}/admin/orders/${o.id}`}>{o.order_number}</Link></TD><TD>{formatDate(o.created_at, L)}</TD><TD>{c?.full_name}<div className="text-xs text-navy-700/70" dir="ltr">{c?.phone}</div></TD><TD dir="ltr">{money(o.total)}</TD><TD dir="ltr">{money(o.amount_paid)}</TD><TD>{t(`a.pay.${o.payment_status}`)}</TD><TD>{t(`a.ord.status.${o.status}`)}</TD></TR>; })}</tbody></Table></TableWrap>)}
      {pages > 1 && <div className="flex items-center justify-center gap-3 text-sm">{page > 1 && <Link className="text-royal-700" href={`?q=${s}&st=${searchParams.st ?? ''}&page=${page - 1}`}>← {t('a.bk.prev')}</Link>}<span>{page} / {pages}</span>{page < pages && <Link className="text-royal-700" href={`?q=${s}&st=${searchParams.st ?? ''}&page=${page + 1}`}>{t('a.bk.next')} →</Link>}</div>}
    </div>
  );
}
