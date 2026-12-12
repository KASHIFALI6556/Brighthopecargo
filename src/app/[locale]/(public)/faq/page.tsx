import type { Metadata } from 'next';
import { PageHeader } from '@/components/public/page-header';
import { Alert } from '@/components/ui/alert';
import { getFaqs } from '@/lib/data/public';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const revalidate = 60;
export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/faq', 'nav.faq', 'faq.subtitle');

export default async function FaqPage({ params }: { params: { locale: Locale } }) {
  const t = await getT(params.locale); const L = params.locale; const faqs = await getFaqs();
  const pick = (a: string, ar: string | null, ur: string | null) => (L === 'ar' ? ar : L === 'ur' ? ur : null) ?? a;
  return (<><PageHeader title={t('nav.faq')} subtitle={t('faq.subtitle')} />
    <div className="mx-auto max-w-3xl space-y-3 px-4 py-10">{faqs.length === 0 ? <Alert variant="info">{t('faq.none')}</Alert> : faqs.map((f) => (
      <details key={f.id} className="group rounded-xl border border-navy-100 bg-white p-4 shadow-sm"><summary className="cursor-pointer font-semibold text-navy-900">{pick(f.question_en, f.question_ar, f.question_ur)}</summary>
        <p className="mt-3 whitespace-pre-line text-navy-700/90">{pick(f.answer_en, f.answer_ar, f.answer_ur)}</p></details>))}</div></>);
}
