import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { ProductForm } from '@/components/admin/product-form';
import { imageAction, deleteProductAction } from '../actions';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { publicStorageUrl } from '@/lib/supabase/public';
import { getT } from '@/lib/i18n/get-dictionary';
import { uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
export default async function ProductPage({ params, searchParams }: { params: { locale: Locale; id: string }; searchParams: { ok?: string; err?: string } }) {
  await requireOffice(params.locale, 'products.manage');
  if (!uuidOk(params.id)) notFound();
  const t = await getT(params.locale); const sb = createClient(); const L = params.locale;
  const { data: p } = await sb.from('products').select('*').eq('id', params.id).maybeSingle(); if (!p) notFound();
  const [{ data: cats }, { data: dests }, { data: sel }, { data: imgs }] = await Promise.all([
    sb.from('product_categories').select('id,name_en').order('sort_order'), sb.from('destinations').select('id,name_en').order('sort_order'),
    sb.from('product_destinations').select('destination_id').eq('product_id', p.id), sb.from('product_images').select('id,storage_path,is_primary').eq('product_id', p.id).order('sort_order')]);
  return (
    <div className="space-y-5">
      <Link href={`/${L}/admin/products`} className="text-sm font-medium text-royal-700 hover:underline">← {t('a.nav.products')}</Link>
      <h1 className="text-2xl font-bold">{p.name_en} <span className="text-sm font-normal text-navy-700/70" dir="ltr">{p.sku}</span></h1>
      {searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}
      <Card><CardHeader><CardTitle>{t('a.f.images')}</CardTitle></CardHeader><CardBody>
        {(imgs ?? []).length === 0 ? <p className="text-sm">—</p> : <div className="flex flex-wrap gap-4">{imgs!.map((i) => (
          <div key={i.id} className="w-36 space-y-2 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={publicStorageUrl('product-images', i.storage_path)} alt="" className={`h-28 w-36 rounded-lg object-cover ${i.is_primary ? 'ring-2 ring-royal-600' : ''}`} />
            <div className="flex justify-center gap-1">{['primary', 'delete'].map((op) => (op === 'primary' && i.is_primary) ? <span key={op} className="text-xs font-semibold text-royal-700">★ {t('a.f.primary')}</span> :
              <form key={op} action={imageAction}><input type="hidden" name="locale" value={L} /><input type="hidden" name="product_id" value={p.id} /><input type="hidden" name="image_id" value={i.id} /><input type="hidden" name="op" value={op} />
                <Button type="submit" size="sm" variant={op === 'delete' ? 'danger' : 'secondary'}>{t(op === 'delete' ? 'a.delete' : 'a.f.makePrimary')}</Button></form>)}</div></div>))}</div>}
      </CardBody></Card>
      <Card><CardBody><ProductForm p={p} locale={L} t={t} categories={cats ?? []} destinations={dests ?? []} selected={(sel ?? []).map((s) => s.destination_id)} /></CardBody></Card>
      <form action={deleteProductAction}><input type="hidden" name="locale" value={L} /><input type="hidden" name="id" value={p.id} /><Button type="submit" variant="danger" size="sm">{t('a.delete')}</Button><span className="ms-3 text-xs text-navy-700/70">{t('a.pr.deleteHint')}</span></form>
    </div>
  );
}
