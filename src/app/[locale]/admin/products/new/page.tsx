import { Alert } from '@/components/ui/alert';
import { Card, CardBody } from '@/components/ui/card';
import { ProductForm } from '@/components/admin/product-form';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
export default async function NewProduct({ params, searchParams }: { params: { locale: Locale }; searchParams: { err?: string } }) {
  await requireOffice(params.locale, 'products.manage');
  const t = await getT(params.locale); const sb = createClient();
  const [{ data: cats }, { data: dests }] = await Promise.all([sb.from('product_categories').select('id,name_en').order('sort_order'), sb.from('destinations').select('id,name_en').order('sort_order')]);
  return (<div className="space-y-5"><h1 className="text-2xl font-bold">{t('a.pr.new')}</h1>{searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}
    <Card><CardBody><ProductForm locale={params.locale} t={t} categories={cats ?? []} destinations={dests ?? []} selected={[]} /></CardBody></Card></div>);
}
