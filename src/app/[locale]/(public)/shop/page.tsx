import Link from 'next/link';
import Image from 'next/image';
import type { Metadata } from 'next';
import { Package } from 'lucide-react';
import { PageHeader } from '@/components/public/page-header';
import { AddToCartButton } from '@/components/public/add-to-cart-button';
import { ServiceIcon } from '@/components/public/service-icon';
import { Alert } from '@/components/ui/alert';
import { getProducts, getServices } from '@/lib/data/public';
import { formatMoney, pick } from '@/lib/i18n/localized';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const revalidate = 60;
export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/shop', 'nav.shop', 'shop.subtitle');

export default async function ShopPage({ params }: { params: { locale: Locale } }) {
  const { locale } = params;
  const t = await getT(locale);
  const [products, services] = await Promise.all([getProducts(), getServices()]);
  const packing = services.filter((s) => s.kind === 'packing' && s.show_in_cart);
  return (
    <>
      <PageHeader title={t('shop.title')} subtitle={t('shop.subtitle')} />
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10">
        <section aria-labelledby="products-h">
          <h2 id="products-h" className="mb-2 text-2xl font-extrabold text-navy-900">{t('shop.productsTitle')}</h2>
          <p className="mb-5 text-sm text-navy-700/70">{t('shop.separateNote')}</p>
          {products.length === 0 ? <Alert variant="info">{t('shop.noProducts')}</Alert> : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {products.map((p) => {
                const inStock = p.availability === 'out_of_stock' ? false : p.availability === 'in_stock' || p.availability === 'preorder' ? true : p.stock_quantity > 0; const name = pick(p as never, 'name', locale);
                return (
                  <article key={p.id} className="flex flex-col overflow-hidden rounded-xl border border-navy-100 bg-white shadow-sm">
                    <div className="relative aspect-square bg-sky-50">
                      {p.imageUrl ? <Image src={p.imageUrl} alt={name} fill sizes="(max-width:640px) 100vw, 25vw" className="object-cover" /> : <div className="flex h-full items-center justify-center text-sky-300"><Package className="h-16 w-16" aria-hidden /></div>}
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      {p.category && <p className="text-xs font-medium uppercase tracking-wide text-royal-600">{pick(p.category as never, 'name', locale)}</p>}
                      <h3 className="font-bold text-navy-900">{name}</h3>
                      {pick(p as never, 'description', locale) && <p className="line-clamp-3 text-sm text-navy-700/80">{pick(p as never, 'description', locale)}</p>}
                      <div className="mt-auto space-y-2 pt-2">
                        <p className="font-bold text-navy-900" dir="ltr">{p.price !== null ? formatMoney(p.price, p.currency, locale) : t('shop.priceOnRequest')}{p.originalPrice !== null && <span className="ms-2 text-xs font-normal text-navy-700/60 line-through">{formatMoney(p.originalPrice, p.currency, locale)}</span>}</p>
                        <p className={inStock ? 'text-xs font-medium text-emerald-600' : 'text-xs font-medium text-red-600'}>{inStock ? t('shop.inStock') : t('shop.outOfStock')}</p>
                        <AddToCartButton disabled={!inStock} line={{ key: `product:${p.id}`, type: 'product', refId: p.id, quantity: 1, names: { en: p.name_en, ar: p.name_ar, ur: p.name_ur }, unitPrice: p.price, currency: p.currency }} />
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {packing.length > 0 && (
          <section aria-labelledby="packing-h">
            <h2 id="packing-h" className="mb-5 text-2xl font-extrabold text-navy-900">{t('shop.packingTitle')}</h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {packing.map((s) => (
                <div key={s.id} className="flex flex-col gap-3 rounded-xl border border-navy-100 bg-white p-5 shadow-sm">
                  <div className="inline-flex w-fit rounded-lg bg-sky-100 p-3 text-royal-600"><ServiceIcon code={s.code} className="h-6 w-6" /></div>
                  <h3 className="font-bold text-navy-900">{pick(s as never, 'name', locale)}</h3>
                  <p className="text-sm text-navy-700/80">{pick(s as never, 'description', locale)}</p>
                  <div className="mt-auto"><AddToCartButton labelKey="cart.packingAdd" line={{ key: `packing:${s.id}`, type: 'packing', refId: s.id, quantity: 1, names: { en: s.name_en, ar: s.name_ar, ur: s.name_ur }, unitPrice: s.price, currency: 'BHD' }} /></div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-2xl bg-sky-50 p-8 text-center">
          <h2 className="text-xl font-extrabold text-navy-900">{t('shop.cargoCta')}</h2><p className="mt-1 text-navy-700/80">{t('shop.cargoCtaText')}</p>
          <Link href={`/${locale}/items`} className="mt-4 inline-flex h-11 items-center rounded-full bg-royal-600 px-7 font-semibold text-white hover:bg-royal-700">{t('shop.chooseItems')}</Link>
        </section>
      </div>
    </>
  );
}
