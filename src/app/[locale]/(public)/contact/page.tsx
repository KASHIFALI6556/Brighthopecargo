import type { Metadata } from 'next';
import { Mail, MapPin, MessageCircle } from 'lucide-react';
import { PageHeader } from '@/components/public/page-header';
import { ContactForm } from '@/components/public/contact-form';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { company } from '@/config/company';
import { getT } from '@/lib/i18n/get-dictionary';
import { getCompanyLive } from '@/lib/data/public';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/contact', 'nav.contact', 'contact.subtitle');

export default async function ContactPage({ params }: { params: { locale: Locale } }) {
  const t = await getT(params.locale); const live = await getCompanyLive(company);
  return (<><PageHeader title={t('contact.title')} subtitle={t('contact.subtitle')} />
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-2">
      <div className="space-y-4">
        <Card><CardBody className="space-y-4">
          <div className="flex items-start gap-3"><Mail className="mt-1 h-5 w-5 shrink-0 text-royal-600" aria-hidden /><div><p className="text-xs uppercase tracking-wide text-navy-700/70">{t('contact.emailLabel')}</p><a href={`mailto:${live.email}`} className="break-all font-semibold text-navy-900 hover:underline" dir="ltr">{live.email}</a></div></div>
          <div className="flex items-start gap-3"><MessageCircle className="mt-1 h-5 w-5 shrink-0 text-[#25D366]" aria-hidden /><div><p className="text-xs uppercase tracking-wide text-navy-700/70">{t('contact.phoneLabel')}</p>
            <div className="mt-1 flex flex-wrap gap-2">{live.whatsapp.map((n, i) => <a key={n.e164} href={n.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#25D366] px-4 text-sm font-semibold text-white hover:bg-[#1ebe5a]"><MessageCircle className="h-4 w-4" aria-hidden />{t('whatsapp.cs', { n: i + 1 })}</a>)}</div></div></div>
          <div className="flex items-start gap-3"><MapPin className="mt-1 h-5 w-5 shrink-0 text-royal-600" aria-hidden /><div><p className="text-xs uppercase tracking-wide text-navy-700/70">{t('contact.addressLabel')}</p><p className="font-semibold text-navy-900" dir="ltr">{live.address}</p></div></div>
        </CardBody></Card>
        <Card><CardHeader><CardTitle>{t('contact.locationTitle')}</CardTitle></CardHeader><CardBody className="space-y-3">
          <p className="text-navy-800" dir="ltr">{live.address}</p>
          <a href={company.mapUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg bg-sky-100 px-4 font-semibold text-navy-800 hover:bg-sky-200"><MapPin className="h-4 w-4" aria-hidden />{t('contact.openMap')}</a>
        </CardBody></Card>
      </div>
      <Card><CardHeader><CardTitle>{t('contact.formTitle')}</CardTitle></CardHeader><CardBody><ContactForm /></CardBody></Card>
    </div></>);
}
