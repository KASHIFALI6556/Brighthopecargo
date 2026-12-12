import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Table, TableWrap, TD, TH, THead, TR } from '@/components/ui/table';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { money } from '@/lib/admin/calc';
import { likeSafe, one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
export default async function ProductsPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { q?: string; cat?: string; st?: string; ok?: string; err?: string } }) {
  const profile = await requireOffice(params.locale, 'products.view', 'products.manage');
  const t = await getT(params.locale); const sb = createClient(); const L = params.locale;
  const canManage = profile.permissions.includes('products.manage') || profile.role === 'super_admin';
  let q = sb.from('products').select('id,sku,name_en,price,sale_price,purchase_price,stock_quantity,availability,is_active,is_featured,category:product_categories(name_en)').order('created_at', { ascending: false }).limit(300);
  const s = likeSafe(searchParams.q ?? ''); if (s) q = q.or(`sku.ilike.%${s}%,name_en.ilike.%${s}%,name_ar.ilike.%${s}%,name_ur.ilike.%${s}%`);
  if (searchParams.cat) q = q.eq('category_id', searchParams.cat);
  if (searchParams.st === 'active') q = q.eq('is_active', true); if (searchParams.st === 'inactive') q = q.eq('is_active', false); if (searchParams.st === 'low') q = q.lte('stock_quantity', 5);
  const [{ data, error }, { data: cats }] = await Promise.all([q, sb.from('product_categories').select('id,name_en').order('sort_order')]);
  const sel = 'h-9 rounded-lg border border-navy-100 bg-white px-2 text-sm';
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">{t('a.nav.products')}</h1>
        <div className="flex gap-2">{canManage && <><Link href={`/${L}/admin/manage/categories`} className="rounded-lg border border-navy-100 px-3 py-2 text-sm font-medium">{t('a.nav.categories')}</Link><Link href={`/${L}/admin/products/new`} className="rounded-lg bg-royal-600 px-4 py-2 text-sm font-medium text-white">+ {t('a.pr.new')}</Link></>}</div></div>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}{error && <Alert variant="error">{t('common.somethingWrong')}</Alert>}
      <form method="get" className="flex flex-wrap gap-2"><input name="q" defaultValue={searchParams.q} placeholder={t('a.pr.search')} className="h-9 rounded-lg border border-navy-100 px-3 text-sm" />
        <select name="cat" defaultValue={searchParams.cat ?? ''} className={sel}><option value="">{t('a.pr.allCats')}</option>{cats?.map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}</select>
        <select name="st" defaultValue={searchParams.st ?? ''} className={sel}><option value="">{t('a.pr.anyStatus')}</option><option value="active">{t('a.pr.active')}</option><option value="inactive">{t('a.pr.inactive')}</option><option value="low">{t('a.pr.low')}</option></select>
        <button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button></form>
      {(data?.length ?? 0) === 0 ? <Alert variant="info">{t('a.pr.none')}</Alert> : (
        <TableWrap><Table><THead><tr>{['sku', 'name_en', 'category_id', 'price', 'sale_price', 'purchase_price', 'stock_quantity', 'availability', 'is_active'].map((k) => <TH key={k}>{t(`a.f.${k}`)}</TH>)}</tr></THead>
          <tbody>{data!.map((p) => <TR key={p.id}><TD dir="ltr" className="font-semibold">{p.sku}</TD><TD>{canManage ? <Link className="font-medium text-royal-700 hover:underline" href={`/${L}/admin/products/${p.id}`}>{p.name_en}</Link> : p.name_en}{p.is_featured && ' ★'}</TD>
            <TD>{one<{ name_en: string }>(p.category)?.name_en ?? '—'}</TD><TD dir="ltr">{money(p.price)}</TD><TD dir="ltr">{p.sale_price === null ? '—' : money(p.sale_price)}</TD><TD dir="ltr">{p.purchase_price === null ? '—' : money(p.purchase_price)}</TD>
            <TD dir="ltr" className={p.stock_quantity <= 5 ? 'font-semibold text-red-700' : ''}>{p.stock_quantity}</TD><TD>{t(`a.f.av_${p.availability}`)}</TD><TD>{p.is_active ? '✓' : '—'}</TD></TR>)}</tbody></Table></TableWrap>)}
    </div>
  );
}
