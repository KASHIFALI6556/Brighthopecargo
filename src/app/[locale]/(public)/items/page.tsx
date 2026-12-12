import type { Metadata } from 'next';
import { PageHeader } from '@/components/public/page-header';
import { ItemsCatalog } from '@/components/public/items-catalog';
import { getCargoCatalog } from '@/lib/data/public';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const revalidate = 60;
export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/items', 'items.title', 'items.subtitle');

export default async function ItemsPage({ params }: { params: { locale: Locale } }) {
  const t = await getT(params.locale);
  const categories = await getCargoCatalog();
  return (<><PageHeader title={t('items.title')} subtitle={t('items.subtitle')} /><div className="mx-auto max-w-7xl px-4 py-8"><ItemsCatalog categories={categories} /></div></>);
}
