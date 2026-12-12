import Link from 'next/link';
import type { Metadata } from 'next';
import { PageHeader } from '@/components/public/page-header';
import { ServiceIcon } from '@/components/public/service-icon';
import { Alert } from '@/components/ui/alert';
import { getServices } from '@/lib/data/public';
import { pick } from '@/lib/i18n/localized';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const revalidate = 60;
export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/services', 'services.title', 'services.subtitle');

export default async function ServicesPage({ params }: { params: { locale: Locale } }) {
  const { locale } = params;
  const t = await getT(locale);
  const services = await getServices();
  return (<><PageHeader title={t('services.title')} subtitle={t('services.subtitle')} />
    <div className="mx-auto max-w-7xl px-4 py-10">
      {services.length === 0 ? <Alert variant="info">{t('common.noData')}</Alert> : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s) => (
            <article key={s.id} className="rounded-xl border border-navy-100 bg-white p-6 shadow-sm">
              <div className="mb-3 inline-flex rounded-lg bg-sky-100 p-3 text-royal-600"><ServiceIcon code={s.code} className="h-7 w-7" /></div>
              <h2 className="text-lg font-bold text-navy-900">{pick(s as never, 'name', locale)}</h2>
              <p className="mt-1 text-sm text-navy-700/80">{pick(s as never, 'description', locale)}</p>
            </article>
          ))}
        </div>
      )}
      <p className="mt-10 text-center"><Link href={`/${locale}/book`} className="inline-flex h-12 items-center rounded-full bg-royal-600 px-8 font-bold text-white hover:bg-royal-700">{t('services.bookNow')}</Link></p>
    </div></>);
}
