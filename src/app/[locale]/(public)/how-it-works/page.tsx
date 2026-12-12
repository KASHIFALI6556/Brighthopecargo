import Link from 'next/link';
import type { Metadata } from 'next';
import { PageHeader } from '@/components/public/page-header';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/how-it-works', 'how.title', 'how.subtitle');

export default async function HowPage({ params }: { params: { locale: Locale } }) {
  const t = await getT(params.locale);
  return (<><PageHeader title={t('how.title')} subtitle={t('how.subtitle')} />
    <div className="mx-auto max-w-3xl px-4 py-10">
      <ol className="space-y-5">
        {[1, 2, 3, 4, 5].map((n) => (
          <li key={n} className="flex gap-4 rounded-xl border border-navy-100 bg-white p-5 shadow-sm">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-royal-600 text-lg font-bold text-white" dir="ltr">{n}</span>
            <div><h2 className="text-lg font-bold text-navy-900">{t(`how.s${n}t`)}</h2><p className="mt-1 text-navy-700/80">{t(`how.s${n}d`)}</p></div>
          </li>
        ))}
      </ol>
      <p className="mt-8 text-center"><Link href={`/${params.locale}/book`} className="inline-flex h-12 items-center rounded-full bg-royal-600 px-8 font-bold text-white hover:bg-royal-700">{t('nav.book')}</Link></p>
    </div></>);
}
