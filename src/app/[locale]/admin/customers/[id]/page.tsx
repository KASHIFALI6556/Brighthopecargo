import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card, CardBody, CardHeader, CardTitle, StatCard } from '@/components/ui/card';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { CustomerForm } from '@/components/admin/customer-form';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDate, formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function CustomerDetail({ params }: { params: { locale: Locale; id: string } }) {
  const profile = await requireOffice(params.locale, 'customers.view', 'customers.manage', 'bookings.view');
  if (!uuidOk(params.id)) notFound();
  const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  const { data: c } = await sb.from('customers').select('id,customer_code,full_name,phone,cpr,address,email,notes').eq('id', params.id).maybeSingle();
  if (!c) notFound();
  const [{ data: sum }, { data: bks }, { data: pays }] = await Promise.all([
    sb.from('v_customer_summary').select('*').eq('id', c.id).maybeSingle(),
    sb.from('v_booking_list').select('id,sno,created_at,country,city,total,paid,balance,payment_status,status').eq('customer_id', c.id).order('created_at', { ascending: false }),
    sb.from('payments').select('id,payment_number,paid_at,amount,method,kind').eq('customer_id', c.id).order('paid_at', { ascending: false }).limit(50),
  ]);
  return (
    <div className="space-y-5">
      <Link href={`/${L}/admin/customers`} className="text-sm font-medium text-royal-700 hover:underline">← {t('a.nav.customers')}</Link>
      <h1 className="text-2xl font-bold">{c.full_name} <span className="text-sm font-normal text-navy-700/70" dir="ltr">{c.customer_code}</span></h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('a.cu.col.bookings')} value={sum?.total_bookings ?? 0} /><StatCard label={t('a.cu.col.weight')} value={`${Number(sum?.total_weight_kg ?? 0).toFixed(3)} kg`} />
        <StatCard label={t('a.cu.col.payments')} value={money(sum?.total_payments)} /><StatCard label={t('a.cu.col.outstanding')} value={money(sum?.outstanding)} /></div>
      {profile.permissions.includes('customers.manage') ? <Card><CardHeader><CardTitle>{t('a.cu.details')}</CardTitle></CardHeader><CardBody><CustomerForm c={c} /></CardBody></Card> : null}
      <Card><CardHeader><CardTitle>{t('a.cu.bookingHistory')}</CardTitle></CardHeader><CardBody className="p-0"><TableWrap className="border-0"><Table><THead><tr><TH>{t('a.conv.sno')}</TH><TH>{t('admin.requests.date')}</TH><TH>{t('a.bk.col.destination')}</TH><TH>{t('a.conv.total')}</TH><TH>{t('a.conv.paid')}</TH><TH>{t('a.conv.balance')}</TH><TH>{t('a.bk.col.payment')}</TH></tr></THead>
        <tbody>{(bks ?? []).map((b) => <TR key={b.id}><TD dir="ltr"><Link className="font-semibold text-royal-700 hover:underline" href={`/${L}/admin/bookings/${b.id}`}>{b.sno}</Link></TD><TD>{formatDate(b.created_at, L)}</TD><TD>{b.country}{b.city ? ` — ${b.city}` : ''}</TD><TD dir="ltr">{money(b.total)}</TD><TD dir="ltr">{money(b.paid)}</TD><TD dir="ltr">{money(b.balance)}</TD><TD>{t(`a.pay.${b.payment_status}`)}</TD></TR>)}</tbody></Table></TableWrap></CardBody></Card>
      <Card><CardHeader><CardTitle>{t('a.bk.paymentHistory')}</CardTitle></CardHeader><CardBody><ul className="divide-y divide-navy-100 text-sm">{(pays ?? []).length === 0 && <li>—</li>}{(pays ?? []).map((p) => <li key={p.id} className="flex justify-between py-1.5"><span dir="ltr">{p.payment_number} <span className="text-xs text-navy-700/70">{p.paid_at ? formatDateTime(p.paid_at, L) : ''} · {t(`a.method.${p.method}`)}</span></span><span dir="ltr" className={p.kind === 'refund' ? 'text-red-700' : 'text-emerald-700'}>{p.kind === 'refund' ? '−' : '+'}{money(p.amount)}</span></li>)}</ul></CardBody></Card>
    </div>
  );
}
