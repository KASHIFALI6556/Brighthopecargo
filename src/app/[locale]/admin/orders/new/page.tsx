import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/card';
import { createOrderAction } from '../actions';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const cls = 'mt-1 block w-full rounded-lg border border-navy-100 bg-white px-3 py-2 text-sm';
export default async function NewOrder({ params, searchParams }: { params: { locale: Locale }; searchParams: { err?: string } }) {
  await requireOffice(params.locale, 'orders.manage');
  const t = await getT(params.locale); const sb = createClient();
  const [{ data: cust }, { data: prods }] = await Promise.all([
    sb.from('customers').select('id,full_name,phone,customer_code').order('created_at', { ascending: false }).limit(500),
    sb.from('products').select('id,sku,name_en,price,sale_price,stock_quantity').eq('is_active', true).order('name_en')]);
  return (
    <div className="space-y-5"><h1 className="text-2xl font-bold">{t('a.ord.new')}</h1>{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}
      <Card><CardBody><form action={createOrderAction} className="grid gap-4 sm:grid-cols-2"><input type="hidden" name="locale" value={params.locale} />
        <label className="text-sm font-medium sm:col-span-2">{t('a.pay.customer')} *<select name="customer_id" required className={cls}><option value="" />{cust?.map((c) => <option key={c.id} value={c.id}>{c.full_name} — {c.phone} ({c.customer_code})</option>)}</select></label>
        <div className="space-y-2 sm:col-span-2"><p className="text-sm font-medium">{t('a.ord.items')} *</p>
          {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="grid grid-cols-[1fr_6rem] gap-2"><select name="product_id" className={cls} defaultValue=""><option value="">—</option>{prods?.map((p) => <option key={p.id} value={p.id} disabled={p.stock_quantity <= 0}>{p.name_en} ({p.sku}) — {Number(p.sale_price ?? p.price).toFixed(3)} · {t('a.f.stock_quantity')}: {p.stock_quantity}</option>)}</select>
            <input name="quantity" type="number" min={1} step={1} defaultValue={1} className={cls} dir="ltr" /></div>)}</div>
        <label className="text-sm font-medium">{t('a.ord.shipping')}<input name="shipping_amount" type="number" step="0.001" min="0" defaultValue="0" className={cls} dir="ltr" /></label>
        <label className="text-sm font-medium">VAT %<input name="vat_percent" type="number" step="0.01" min="0" max="100" defaultValue="0" className={cls} dir="ltr" /></label>
        <label className="text-sm font-medium">{t('a.ord.shipName')}<input name="shipping_name" className={cls} /></label>
        <label className="text-sm font-medium">{t('a.ord.shipPhone')}<input name="shipping_phone" className={cls} dir="ltr" /></label>
        <label className="text-sm font-medium sm:col-span-2">{t('a.ord.shipAddress')}<input name="shipping_address" className={cls} /></label>
        <label className="text-sm font-medium sm:col-span-2">{t('a.bk.note')}<input name="notes" maxLength={300} className={cls} /></label>
        <div><Button type="submit">{t('a.ord.create')}</Button></div></form></CardBody></Card></div>
  );
}
