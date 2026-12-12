import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, Plane, Ship, Truck } from 'lucide-react';
import type { Metadata } from 'next';
import { Logo } from '@/components/layout/logo';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { getT } from '@/lib/i18n/get-dictionary';
import { company } from '@/config/company';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '', 'brand.name', 'brand.tagline');

export default async function IntroPage({ params }: { params: { locale: Locale } }) {
  const { locale } = params;
  const t = await getT(locale);
  return (
    <main className="relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-navy-950 via-navy-800 to-royal-700 px-4 pb-6 pt-12 text-center text-white sm:py-10">
      <div className="absolute end-4 top-4"><Suspense fallback={null}><LanguageSwitcher tone="light" /></Suspense></div>
      <div className="pointer-events-none absolute -start-24 -top-24 h-80 w-80 rounded-full bg-sky-300/10 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-24 -end-24 h-96 w-96 rounded-full bg-royal-400/20 blur-3xl" aria-hidden />

      <div className="relative z-10 flex max-w-3xl flex-col items-center gap-4 sm:gap-6">
        <Logo size="xl" showText={false} priority className="drop-shadow-2xl [&_img]:!h-36 [&_img]:!w-36 [@media(max-height:700px)]:[&_img]:!h-28 [@media(max-height:700px)]:[&_img]:!w-28 [&_img]:ring-4 [&_img]:ring-white/20 sm:[&_img]:!h-48 sm:[&_img]:!w-48" />
        <div>
          <h1 className="text-3xl font-extrabold tracking-wide sm:text-5xl" dir="ltr">BRIGHT HOPE CARGO</h1>
          <p className="mt-1 text-base text-sky-200 sm:mt-2 sm:text-xl">{t('brand.tagline')}</p>
          <p className="mt-1 text-sm font-semibold uppercase tracking-[0.25em] text-sky-300">{t('intro.since', { year: company.established })}</p>
        </div>
        <p className="rounded-full bg-white/10 px-5 py-1.5 text-base font-bold tracking-wide backdrop-blur sm:px-6 sm:py-2 sm:text-lg">{t('intro.trust')}</p>
        <ul className="grid w-full gap-1.5 text-sky-100 sm:w-auto sm:grid-cols-2 sm:gap-2">
          {['intro.l1', 'intro.l2', 'intro.l3', 'intro.l4'].map((k) => <li key={k} className="rounded-lg border border-white/15 bg-white/5 px-4 py-1.5 text-sm font-medium sm:py-2">{t(k)}</li>)}
        </ul>
        <div className="flex items-center gap-5 text-sky-300 [@media(max-height:700px)]:hidden" aria-hidden><Plane className="h-7 w-7" /><Ship className="h-7 w-7" /><Truck className="h-7 w-7" /></div>
        <Link href={`/${locale}/home`}
          className="inline-flex h-12 items-center gap-3 rounded-full bg-white px-8 text-base font-extrabold tracking-wide sm:h-14 sm:px-10 sm:text-lg text-navy-900 shadow-xl transition hover:scale-105 hover:bg-sky-100 focus-visible:ring-4 focus-visible:ring-sky-300">
          {t('intro.openWebsite')}<ArrowRight className="h-5 w-5 rtl:rotate-180" />
        </Link>
      </div>
    </main>
  );
}
