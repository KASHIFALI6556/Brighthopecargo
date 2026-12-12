import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowRight } from 'lucide-react';
import { TrackPanel } from '@/components/public/track-panel';
import { ServiceIcon } from '@/components/public/service-icon';
import { getT } from '@/lib/i18n/get-dictionary';
import { getBanners, getPublicDestinations, getPublicSettings, getServices, pickSetting } from '@/lib/data/public';
import { pick } from '@/lib/i18n/localized';
import { company } from '@/config/company';
import { pageMetadata, siteUrl } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const revalidate = 60;
export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/home', 'home.metaTitle', 'home.heroText');

export default async function HomePage({ params }: { params: { locale: Locale } }) {
  const { locale } = params;
  const t = await getT(locale);
  const [services, destinations, banners, settings] = await Promise.all([getServices(), getPublicDestinations(), getBanners(), getPublicSettings()]);
  const heroTitle = pickSetting(settings, 'home_title', locale) ?? t('track.title'); const heroSub = pickSetting(settings, 'home_subtitle', locale) ?? t('track.subtitle');
  const highlights = services.filter((s) => s.kind === 'service').slice(0, 6);
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'LocalBusiness', name: company.name, slogan: company.tagline, foundingDate: String(company.established),
    email: company.email, url: `${siteUrl()}/${locale}/home`, image: `${siteUrl()}/brand/logo-circle.png`,
    address: { '@type': 'PostalAddress', streetAddress: 'Gudaiibiya, Behind American Mission Hospital', addressLocality: 'Manama', addressCountry: 'BH' },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="bg-gradient-to-br from-navy-950 via-navy-800 to-royal-700 text-white">
        <div className="mx-auto max-w-4xl px-4 pb-14 pt-10 md:pt-14">
          <p className="text-center text-sm font-semibold uppercase tracking-[0.2em] text-sky-300">{t('intro.trust')}</p>
          <h1 className="mt-3 text-center text-3xl font-extrabold leading-tight md:text-5xl">{heroTitle}</h1>
          <p className="mx-auto mt-2 max-w-xl text-center text-sky-100">{heroSub}</p>
          <div className="mt-6 rounded-2xl bg-white p-4 text-navy-900 shadow-2xl md:p-6"><TrackPanel compact /></div>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href={`/${locale}/book`} className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-7 font-bold text-navy-900 hover:bg-sky-100">{t('nav.book')}<ArrowRight className="h-4 w-4 rtl:rotate-180" /></Link>
            <Link href={`/${locale}/items`} className="inline-flex h-12 items-center rounded-full border border-white/40 px-7 font-semibold hover:bg-white/10">{t('cart.browseItems')}</Link>
          </div>
        </div>
      </section>


      {banners.length > 0 && (
        <section aria-label="Highlights" className="mx-auto max-w-7xl px-4 pt-10">
          <div className="grid gap-4 md:grid-cols-2">{banners.map((b) => {
            const title = (locale === 'ar' ? b.title_ar : locale === 'ur' ? b.title_ur : null) ?? b.title_en; const sub = (locale === 'ar' ? b.subtitle_ar : locale === 'ur' ? b.subtitle_ur : null) ?? b.subtitle_en;
            const inner = (<div className="relative overflow-hidden rounded-xl bg-navy-900 text-white shadow-sm">{b.imageUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={b.imageUrl} alt="" className="h-48 w-full object-cover opacity-70" />}
              <div className={b.imageUrl ? 'absolute inset-0 flex flex-col justify-end p-5' : 'p-5'}><h2 className="text-lg font-extrabold">{title}</h2>{sub && <p className="text-sm text-sky-100">{sub}</p>}</div></div>);
            return b.link_url && /^(https?:\/\/|\/)/.test(b.link_url) ? <a key={b.id} href={b.link_url}>{inner}</a> : <div key={b.id}>{inner}</div>; })}</div>
        </section>)}

      <section className="mx-auto max-w-7xl px-4 py-14">
        <div className="mb-8 text-center"><h2 className="text-2xl font-extrabold text-navy-900 md:text-3xl">{t('home.servicesTitle')}</h2><p className="mt-1 text-navy-700/70">{t('home.servicesText')}</p></div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {highlights.map((s) => (
            <div key={s.id} className="rounded-xl border border-navy-100 bg-white p-5 shadow-sm">
              <div className="mb-3 inline-flex rounded-lg bg-sky-100 p-3 text-royal-600"><ServiceIcon code={s.code} className="h-6 w-6" /></div>
              <h3 className="font-bold text-navy-900">{pick(s as never, 'name', locale)}</h3>
              <p className="mt-1 text-sm text-navy-700/80">{pick(s as never, 'description', locale)}</p>
            </div>
          ))}
        </div>
        <p className="mt-6 text-center"><Link href={`/${locale}/services`} className="font-semibold text-royal-700 hover:underline">{t('home.viewAll')} →</Link></p>
      </section>

      <section className="bg-sky-50 py-14">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="mb-8 text-center text-2xl font-extrabold text-navy-900 md:text-3xl">{t('how.title')}</h2>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((n) => (
              <li key={n} className="rounded-xl bg-white p-4 text-center shadow-sm">
                <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-royal-600 font-bold text-white" dir="ltr">{n}</span>
                <h3 className="mt-2 font-semibold text-navy-900">{t(`how.s${n}t`)}</h3>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 text-center">
        <h2 className="text-2xl font-extrabold text-navy-900 md:text-3xl">{t('home.destTitle')}</h2>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {destinations.map((d) => <span key={d.code} className="rounded-full border border-navy-100 bg-white px-5 py-2 font-semibold text-navy-800 shadow-sm">{pick(d as never, 'name', locale)}</span>)}
        </div>
        <p className="mt-4"><Link href={`/${locale}/destinations`} className="font-semibold text-royal-700 hover:underline">{t('home.viewAll')} →</Link></p>
      </section>

      <section className="bg-navy-900 py-12 text-center text-white">
        <div className="mx-auto max-w-2xl px-4">
          <h2 className="text-2xl font-extrabold">{t('home.ctaTitle')}</h2><p className="mt-2 text-sky-200">{t('home.ctaText')}</p>
          <Link href={`/${locale}/book`} className="mt-5 inline-flex h-12 items-center rounded-full bg-white px-8 font-bold text-navy-900 hover:bg-sky-100">{t('nav.book')}</Link>
        </div>
      </section>
    </>
  );
}
