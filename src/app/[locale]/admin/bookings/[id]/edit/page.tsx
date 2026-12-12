import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { EditBookingForm } from '@/components/admin/edit-booking-form';
import { requireOffice } from '@/lib/auth/session';
import { getBookingDoc } from '@/lib/admin/booking-doc';
import { getT } from '@/lib/i18n/get-dictionary';
import { uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function EditBooking({ params }: { params: { locale: Locale; id: string } }) {
  await requireOffice(params.locale, 'bookings.manage');
  if (!uuidOk(params.id)) notFound();
  const t = await getT(params.locale);
  const b = await getBookingDoc(params.id);
  if (!b) notFound();
  if (b.status === 'cancelled') redirect(`/${params.locale}/admin/bookings/${b.id}`);
  return (
    <div className="space-y-5">
      <Link href={`/${params.locale}/admin/bookings/${b.id}`} className="text-sm font-medium text-royal-700 hover:underline">← {b.sno}</Link>
      <h1 className="text-2xl font-bold">{t('a.bk.editTitle')} <span dir="ltr">{b.sno}</span></h1>
      <EditBookingForm b={b} />
    </div>
  );
}
