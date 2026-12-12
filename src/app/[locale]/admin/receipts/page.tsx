import Link from 'next/link';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { Alert } from '@/components/ui/alert';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { likeSafe, one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function ReceiptsPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { q?: string } }) {
  await requireOffice(params.locale, 'receipts.issue', 'payments.view', 'bookings.view');
  const t = await getT(params.locale); const L = params.locale;
  const s = likeSafe(searchParams.q ?? '');
  let q = createClient().from('receipts').select('id,receipt_number,kind,total,issued_at,booking:bookings(id,booking_number,customer:customers(full_name))').order('issued_at', { ascending: false }).limit(150);
  if (s) q = q.ilike('receipt_number', `%${s}%`);
  const { data, error } = await q;
  const kindLabel: Record<string, string> = { booking: t('a.rc.kindBooking'), payment: t('a.pay.payment'), refund: t('a.pay.refund') };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t('a.nav.receipts')}</h1>
        <form method="get" className="flex gap-2"><input name="q" defaultValue={searchParams.q} placeholder={t('a.rc.search')} className="h-9 rounded-lg border border-navy-100 px-3 text-sm" /><button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button></form></div>
      {error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      {!error && (data?.length ?? 0) === 0 ? <Alert variant="info">{t('a.rc.none')}</Alert> : (
        <TableWrap><Table><THead><tr><TH>{t('a.conv.receiptNo')}</TH><TH>{t('a.rc.type')}</TH><TH>{t('admin.requests.date')}</TH><TH>{t('a.conv.sno')}</TH><TH>{t('a.pay.customer')}</TH><TH>{t('a.conv.total')}</TH><TH>{t('a.actions')}</TH></tr></THead>
          <tbody>{data?.map((r) => { const b = one(r.booking); const cust = one(b?.customer); const href = r.kind === 'booking' && b ? `/${L}/admin/bookings/${b.id}/receipt` : `/${L}/admin/receipts/${r.id}`; return (
            <TR key={r.id}><TD dir="ltr" className="font-semibold">{r.receipt_number}</TD><TD>{kindLabel[r.kind] ?? r.kind}</TD><TD>{formatDateTime(r.issued_at, L)}</TD>
              <TD dir="ltr">{b ? <Link className="text-royal-700 hover:underline" href={`/${L}/admin/bookings/${b.id}`}>{b.booking_number}</Link> : '—'}</TD><TD>{cust?.full_name ?? '—'}</TD><TD dir="ltr">{money(r.total)}</TD>
              <TD><Link className="font-medium text-royal-700 hover:underline" href={href}>{t('a.rc.reprint')}</Link></TD></TR>); })}</tbody></Table></TableWrap>)}
    </div>
  );
}
