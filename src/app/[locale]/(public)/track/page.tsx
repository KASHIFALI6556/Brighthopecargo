import type { Metadata } from 'next';
import { PageHeader } from '@/components/public/page-header';
import { TrackPanel } from '@/components/public/track-panel';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/track', 'nav.track', 'track.subtitle');

export default async function TrackPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { q?: string } }) {
  const t = await getT(params.locale);
  const q = typeof searchParams.q === 'string' ? searchParams.q.slice(0, 40) : '';
  return (<><PageHeader title={t('track.title')} subtitle={t('track.subtitle')} /><div className="mx-auto max-w-4xl px-4 py-10"><TrackPanel initialQuery={q} /></div></>);
}
