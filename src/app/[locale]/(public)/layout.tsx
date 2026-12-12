import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { WhatsAppFloat } from '@/components/layout/whatsapp-float';
import { getT } from '@/lib/i18n/get-dictionary';
import { getAnnouncements } from '@/lib/data/public';
import type { Locale } from '@/lib/i18n/config';

export default async function PublicLayout({ children, params }: { children: React.ReactNode; params: { locale: Locale } }) {
  const t = await getT(params.locale); const ann = (await getAnnouncements())[0]; const L = params.locale;
  const msg = ann ? ((L === 'ar' ? ann.message_ar : L === 'ur' ? ann.message_ur : null) ?? ann.message_en) : null;
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-royal-600 focus:px-4 focus:py-2 focus:text-white">{t('nav.skip')}</a>
      {ann && msg && (
        <div className="bg-royal-700 px-4 py-2 text-center text-sm font-medium text-white" role="status">
          {ann.link_url && /^(https?:\/\/|\/)/.test(ann.link_url) ? <a href={ann.link_url} className="underline-offset-2 hover:underline">{msg}</a> : msg}
        </div>)}
      <Header locale={params.locale} />
      <main id="main" className="min-h-[60vh]">{children}</main>
      <Footer locale={params.locale} />
      <WhatsAppFloat label={t('whatsapp.label')} names={[t('whatsapp.cs', { n: 1 }), t('whatsapp.cs', { n: 2 })]} />
    </>
  );
}
