import type { Metadata } from 'next';
import { PageHeader } from '@/components/public/page-header';
import { Alert } from '@/components/ui/alert';
import { getPublicSettings, pickSetting } from '@/lib/data/public';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const revalidate = 60;
export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/terms', 'nav.terms', 'terms.subtitle');

export default async function TermsPage({ params }: { params: { locale: Locale } }) {
  const t = await getT(params.locale); const text = pickSetting(await getPublicSettings(), 'terms', params.locale);
  return (<><PageHeader title={t('nav.terms')} subtitle={t('terms.subtitle')} />
    <div className="mx-auto max-w-3xl px-4 py-10">{text ? <div className="whitespace-pre-line leading-relaxed text-navy-800">{text}</div> : <Alert variant="info">{t('terms.none')}</Alert>}</div></>);
}
