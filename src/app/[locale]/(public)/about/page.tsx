import type { Metadata } from 'next';
import { PageHeader } from '@/components/public/page-header';
import { Card, CardBody } from '@/components/ui/card';
import { company } from '@/config/company';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/about', 'about.title', 'about.p1');

export default async function AboutPage({ params }: { params: { locale: Locale } }) {
  const t = await getT(params.locale);
  const facts = [[t('about.established'), String(company.established)], [t('about.locationLabel'), 'Manama, Bahrain'], [t('about.vatLabel'), company.vatNumber]];
  return (<><PageHeader title={t('about.title')} subtitle={t('about.subtitle')} />
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <p className="text-lg text-navy-800">{t('about.p1')}</p><p className="text-navy-800">{t('about.p2')}</p>
      <p className="rounded-xl bg-sky-50 p-5 text-center text-xl font-extrabold text-royal-700">{t('about.p3')}</p>
      <Card><CardBody><dl className="grid gap-4 sm:grid-cols-3">{facts.map(([k, v]) => <div key={k}><dt className="text-xs uppercase tracking-wide text-navy-700/70">{k}</dt><dd className="mt-0.5 font-semibold text-navy-900" dir="ltr">{v}</dd></div>)}</dl></CardBody></Card>
    </div></>);
}
