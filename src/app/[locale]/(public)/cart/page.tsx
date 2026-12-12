import type { Metadata } from 'next';
import { PageHeader } from '@/components/public/page-header';
import { CartView } from '@/components/public/cart-view';
import { getServices } from '@/lib/data/public';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const revalidate = 60;
export const generateMetadata = async ({ params }: { params: { locale: Locale } }): Promise<Metadata> => ({ ...(await pageMetadata(params.locale, '/cart', 'cart.title')), robots: { index: false } });

export default async function CartPage({ params }: { params: { locale: Locale } }) {
  const t = await getT(params.locale);
  const packing = (await getServices()).filter((s) => s.kind === 'packing' && s.show_in_cart);
  return (<><PageHeader title={t('cart.title')} /><div className="mx-auto max-w-6xl px-4 py-8"><CartView packingOptions={packing} /></div></>);
}
