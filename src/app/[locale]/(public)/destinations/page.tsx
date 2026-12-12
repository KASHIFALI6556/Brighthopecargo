import Link from 'next/link';
import type { Metadata } from 'next';
import { Truck } from 'lucide-react';
import { PageHeader } from '@/components/public/page-header';
import { getPublicDestinations } from '@/lib/data/public';
import { pick } from '@/lib/i18n/localized';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import { waLink } from '@/config/company';
import type { Locale } from '@/lib/i18n/config';

export const revalidate = 60;
export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/destinations', 'destinations.title', 'destinations.subtitle');

export default async function DestinationsPage({ params }: { params: { locale: Locale } }) {
  const { locale } = params;
  const t = await getT(locale);
  const all = await getPublicDestinations();
  return (<><PageHeader title={t('destinations.title')} subtitle={t('destinations.subtitle')} />
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-10">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {all.map((d) => (
          <article key={d.code} className="flex flex-col rounded-xl border border-navy-100 bg-white p-6 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-xl font-extrabold text-navy-900">{pick(d as never, 'name', locale)}</h2>
              <span className={d.accepts_bookings ? 'rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700' : 'rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-navy-700'}>
                {d.accepts_bookings ? t('destinations.bookingOpen') : t('destinations.enquire')}
              </span>
            </div>
            {d.cities.length > 0 && <p className="mt-3 text-sm text-navy-700/80"><span className="font-semibold">{t('destinations.cities')}:</span> {d.cities.map((c) => c.name_en).join(', ')}</p>}
            <div className="mt-auto pt-4">
              {d.accepts_bookings
                ? <Link href={`/${locale}/book`} className="font-semibold text-royal-700 hover:underline">{t('nav.book')} →</Link>
                : <a href={waLink(0, `Hello, I would like to ship cargo to ${d.name_en}.`)} target="_blank" rel="noopener noreferrer" className="font-semibold text-royal-700 hover:underline">{t('destinations.contactCta')} →</a>}
            </div>
          </article>
        ))}
      </div>
      <section className="flex items-start gap-4 rounded-xl bg-sky-50 p-6">
        <Truck className="h-8 w-8 shrink-0 text-royal-600" aria-hidden />
        <div><h2 className="text-lg font-bold text-navy-900">{t('destinations.gccTitle')}</h2><p className="text-navy-700/80">{t('destinations.gccText')}</p></div>
      </section></div></>);
}
