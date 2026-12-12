import Link from 'next/link';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { Alert } from '@/components/ui/alert';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { money } from '@/lib/admin/calc';
import { likeSafe } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const PAGE = 30;

export default async function CustomersPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { q?: string; page?: string; owing?: string } }) {
  await requireOffice(params.locale, 'customers.view', 'customers.manage', 'bookings.view');
  const t = await getT(params.locale); const L = params.locale;
  const page = Math.max(1, Number(searchParams.page) || 1); const s = likeSafe(searchParams.q ?? '');
  let q = createClient().from('v_customer_summary').select('*', { count: 'exact' }).order('created_at', { ascending: false }).range((page - 1) * PAGE, page * PAGE - 1);
  if (s) q = q.or(['customer_code', 'full_name', 'phone', 'cpr', 'email'].map((c) => `${c}.ilike.%${s}%`).join(','));
  if (searchParams.owing) q = q.gt('outstanding', 0);
  const { data, count, error } = await q;
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t('a.nav.customers')} <span className="text-sm font-normal text-navy-700/70">({count ?? 0})</span></h1>
        <form method="get" className="flex flex-wrap items-center gap-2"><input name="q" defaultValue={searchParams.q} placeholder={t('a.cu.search')} className="h-9 rounded-lg border border-navy-100 px-3 text-sm" />
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="owing" value="1" defaultChecked={!!searchParams.owing} />{t('a.cu.owing')}</label><button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button></form></div>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {!error && (data?.length ?? 0) === 0 ? <Alert variant="info">{t('a.cu.none')}</Alert> : (
        <TableWrap><Table><THead><tr>{['id', 'name', 'mobile', 'cpr', 'address', 'email', 'bookings', 'weight', 'payments', 'outstanding'].map((k) => <TH key={k}>{t(`a.cu.col.${k}`)}</TH>)}</tr></THead>
          <tbody>{data?.map((c) => <TR key={c.id}><TD dir="ltr" className="font-semibold">{c.customer_code}</TD><TD><Link className="font-medium text-royal-700 hover:underline" href={`/${L}/admin/customers/${c.id}`}>{c.full_name}</Link></TD><TD dir="ltr">{c.phone}</TD><TD dir="ltr">{c.cpr ?? '—'}</TD>
            <TD className="max-w-[14rem] truncate" title={c.address ?? ''}>{c.address ?? '—'}</TD><TD dir="ltr">{c.email ?? '—'}</TD><TD dir="ltr">{c.total_bookings}</TD><TD dir="ltr">{Number(c.total_weight_kg).toFixed(3)}</TD>
            <TD dir="ltr">{money(c.total_payments)}</TD><TD dir="ltr" className={Number(c.outstanding) > 0 ? 'font-semibold text-red-700' : ''}>{money(c.outstanding)}</TD></TR>)}</tbody></Table></TableWrap>)}
      {pages > 1 && <div className="flex items-center justify-center gap-3 text-sm">{page > 1 && <Link className="text-royal-700" href={`?q=${s}&page=${page - 1}`}>← {t('a.bk.prev')}</Link>}<span>{page} / {pages}</span>{page < pages && <Link className="text-royal-700" href={`?q=${s}&page=${page + 1}`}>{t('a.bk.next')} →</Link>}</div>}
    </div>
  );
}
