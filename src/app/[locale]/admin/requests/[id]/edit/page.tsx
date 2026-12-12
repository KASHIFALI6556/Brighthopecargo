import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { EditRequestForm } from '@/components/admin/edit-request-form';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function EditRequest({ params }: { params: { locale: Locale; id: string } }) {
  await requireOffice(params.locale, 'requests.approve');
  if (!uuidOk(params.id)) notFound();
  const t = await getT(params.locale);
  const { data: r } = await createClient().from('booking_requests').select('*').eq('id', params.id).maybeSingle();
  if (!r) notFound();
  if (['converted', 'rejected', 'spam'].includes(r.status)) redirect(`/${params.locale}/admin/requests/${r.id}`);
  return (
    <div className="space-y-5">
      <Link href={`/${params.locale}/admin/requests/${r.id}`} className="text-sm font-medium text-royal-700 hover:underline">← {r.request_number}</Link>
      <h1 className="text-2xl font-bold">{t('a.req.editTitle')}</h1>
      <EditRequestForm r={r} />
    </div>
  );
}
