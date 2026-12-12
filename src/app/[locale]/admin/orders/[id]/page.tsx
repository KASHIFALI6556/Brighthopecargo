import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { orderStatusAction, orderPaymentAction } from '../actions';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { one, uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const NEXT: Record<string, string[]> = { pending: ['confirmed', 'cancelled'], confirmed: ['processing', 'cancelled'], processing: ['shipped', 'cancelled'], shipped: ['delivered'] };
const cls = 'mt-1 block w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm';

export default async function OrderPage({ params, searchParams }: { params: { locale: Locale; id: string }; searchParams: { ok?: string; err?: string } }) {
  const profile = await requireOffice(params.locale, 'orders.view', 'orders.manage');
  if (!uuidOk(params.id)) notFound();
  const t = await getT(params.locale); const L = params.locale; const sb = createClient();
  const can = (p: string) => profile.permissions.includes(p) || profile.role === 'super_admin';
  const { data: o } = await sb.from('orders').select('*, customer:customers(id,full_name,phone,customer_code)').eq('id', params.id).maybeSingle(); if (!o) notFound();
  const [{ data: items }, { data: pays }] = await Promise.all([
    sb.from('order_items').select('id,product_name,sku,quantity,unit_price,line_total').eq('order_id', o.id),
    sb.from('payments').select('id,payment_number,paid_at,amount,method,kind').eq('order_id', o.id).order('paid_at', { ascending: false })]);
  const c = one<{ id: string; full_name: string; phone: string; customer_code: string }>(o.customer); const balance = Number(o.total) - Number(o.amount_paid ?? 0);
  const methods = ['cash', 'bank_transfer', 'online', 'other'];
  return (
    <div className="space-y-5">
      <Link href={`/${L}/admin/orders`} className="text-sm font-medium text-royal-700 hover:underline">← {t('a.nav.orders')}</Link>
      <h1 className="text-2xl font-bold" dir="ltr">{o.order_number} <span className="text-sm font-normal">· {t(`a.ord.status.${o.status}`)} · {t(`a.pay.${o.payment_status}`)}</span></h1>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card><CardHeader><CardTitle>{t('a.ord.items')}</CardTitle></CardHeader><CardBody className="p-0"><TableWrap className="border-0"><Table><THead><tr><TH>SKU</TH><TH>{t('a.f.name_en')}</TH><TH>{t('a.ord.qty')}</TH><TH>{t('a.ord.unit')}</TH><TH>{t('a.conv.total')}</TH></tr></THead>
            <tbody>{items?.map((i) => <TR key={i.id}><TD dir="ltr">{i.sku}</TD><TD>{i.product_name}</TD><TD dir="ltr">{i.quantity}</TD><TD dir="ltr">{money(i.unit_price)}</TD><TD dir="ltr">{money(i.line_total)}</TD></TR>)}</tbody></Table></TableWrap>
            <dl className="space-y-1 border-t border-navy-100 p-4 text-sm"><div className="flex justify-between"><dt>{t('a.conv.subtotal')}</dt><dd dir="ltr">{money(o.subtotal)}</dd></div><div className="flex justify-between"><dt>{t('a.ord.shipping')}</dt><dd dir="ltr">{money(o.shipping_amount)}</dd></div><div className="flex justify-between"><dt>VAT</dt><dd dir="ltr">{money(o.vat_amount)}</dd></div>
              <div className="flex justify-between font-bold"><dt>{t('a.conv.total')}</dt><dd dir="ltr">{money(o.total)}</dd></div><div className="flex justify-between"><dt>{t('a.conv.paid')}</dt><dd dir="ltr">{money(o.amount_paid)}</dd></div><div className="flex justify-between font-semibold"><dt>{t('a.conv.balance')}</dt><dd dir="ltr">{money(balance)}</dd></div></dl></CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.bk.paymentHistory')}</CardTitle></CardHeader><CardBody><ul className="divide-y divide-navy-100 text-sm">{(pays ?? []).length === 0 && <li>—</li>}{pays?.map((p) => <li key={p.id} className="flex justify-between py-1.5"><Link className="text-royal-700 hover:underline" href={`/${L}/admin/receipts`} dir="ltr">{p.payment_number} <span className="text-xs text-navy-700/70">{p.paid_at ? formatDateTime(p.paid_at, L) : ''} · {t(`a.method.${p.method}`)}</span></Link><span dir="ltr" className={p.kind === 'refund' ? 'text-red-700' : 'text-emerald-700'}>{p.kind === 'refund' ? '−' : '+'}{money(p.amount)}</span></li>)}</ul></CardBody></Card>
        </div>
        <div className="space-y-5">
          <Card><CardHeader><CardTitle>{t('a.pay.customer')}</CardTitle></CardHeader><CardBody className="space-y-1 text-sm"><Link className="font-semibold text-royal-700 hover:underline" href={`/${L}/admin/customers/${c?.id}`}>{c?.full_name}</Link><p dir="ltr">{c?.phone}</p>{o.shipping_address && <p>{o.shipping_name} · {o.shipping_address}</p>}{o.notes && <p className="text-navy-700/70">{o.notes}</p>}</CardBody></Card>
          {can('orders.manage') && NEXT[o.status] && <Card><CardHeader><CardTitle>{t('a.bk.updateStatus')}</CardTitle></CardHeader><CardBody className="flex flex-wrap gap-2">{NEXT[o.status].map((st) => <form key={st} action={orderStatusAction}><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={o.id} /><input type="hidden" name="status" value={st} /><Button type="submit" size="sm" variant={st === 'cancelled' ? 'danger' : 'primary'}>{t(`a.ord.status.${st}`)}</Button></form>)}</CardBody></Card>}
          {can('payments.record') && o.status !== 'cancelled' && <Card><CardHeader><CardTitle>{t('a.bk.recordPayment')}</CardTitle></CardHeader><CardBody><form action={orderPaymentAction} className="space-y-3"><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={o.id} /><input type="hidden" name="kind" value="payment" />
            <label className="block text-sm font-medium">{t('a.pay.amount')}<input name="amount" type="number" step="0.001" min="0.001" max={balance > 0 ? balance : undefined} defaultValue={balance > 0 ? balance : undefined} required className={cls} dir="ltr" /></label>
            <label className="block text-sm font-medium">{t('a.conv.method')}<select name="method" className={cls}>{methods.map((m) => <option key={m} value={m}>{t(`a.method.${m}`)}</option>)}</select></label>
            <label className="block text-sm font-medium">{t('a.pay.reference')}<input name="reference" maxLength={80} className={cls} /></label><Button type="submit" disabled={balance <= 0}>{t('a.bk.recordPayment')}</Button></form></CardBody></Card>}
          {can('payments.refund') && Number(o.amount_paid) > 0 && <Card><CardHeader><CardTitle>{t('a.bk.refund')}</CardTitle></CardHeader><CardBody><form action={orderPaymentAction} className="space-y-3"><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={o.id} /><input type="hidden" name="kind" value="refund" />
            <label className="block text-sm font-medium">{t('a.pay.amount')}<input name="amount" type="number" step="0.001" min="0.001" max={Number(o.amount_paid)} required className={cls} dir="ltr" /></label>
            <label className="block text-sm font-medium">{t('a.pay.refundReason')}<input name="note" required maxLength={200} className={cls} /></label><Button type="submit" variant="danger" size="sm">{t('a.bk.refund')}</Button></form></CardBody></Card>}
        </div>
      </div>
    </div>
  );
}
