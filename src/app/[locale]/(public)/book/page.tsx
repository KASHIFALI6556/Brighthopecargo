import type { Metadata } from 'next';
import { PageHeader } from '@/components/public/page-header';
import { BookingForm } from '@/components/public/booking-form';
import { Alert } from '@/components/ui/alert';
import { getBookingOptions } from '@/lib/data/public';
import { getT } from '@/lib/i18n/get-dictionary';
import { pageMetadata } from '@/lib/seo';
import type { Locale } from '@/lib/i18n/config';

export const revalidate = 60;
export const generateMetadata = ({ params }: { params: { locale: Locale } }): Promise<Metadata> => pageMetadata(params.locale, '/book', 'nav.book', 'book.subtitle');

export default async function BookPage({ params }: { params: { locale: Locale } }) {
  const t = await getT(params.locale);
  const opts = await getBookingOptions();
  const ready = opts.destinations.length > 0 && opts.boxSizes.length > 0 && opts.modes.length > 0;
  return (<><PageHeader title={t('book.title')} subtitle={t('book.subtitle')} />
    <div className="mx-auto max-w-4xl px-4 py-10">
      {ready ? <BookingForm destinations={opts.destinations} boxSizes={opts.boxSizes} modes={opts.modes} /> : <Alert variant="error">{t('book.serverError')}</Alert>}
    </div></>);
}
