import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { createClient } from '@/lib/supabase/server';
import { requireOffice } from '@/lib/auth/session';
import { RequestStatusForms } from '@/components/admin/request-actions';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { signedUrls } from '@/lib/agent/upload';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? v[0] ?? null : v);

export default async function RequestDetail({ params }: { params: { locale: Locale; id: string } }) {
  const profile = await requireOffice(params.locale, 'requests.view');
  const canAct = profile.permissions.includes('requests.approve');
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const t = await getT(params.locale);
  const { data: r } = await createClient().from('booking_requests')
    .select('*, destination:destinations(name_en), city:cities(name_en), box_size:box_sizes(name_en), mode:shipping_modes(name_en), items:booking_request_items(id,item_type,name,quantity,unit_price,notes), order:orders(order_number), agent:profiles!booking_requests_agent_id_fkey(full_name,username), hub:hubs!booking_requests_hub_id_fkey(name), booking:bookings!booking_requests_converted_booking_id_fkey(id,booking_number,tracking_number)')
    .eq('id', params.id).maybeSingle();
  if (!r) notFound();
  const photos = r.source === 'agent' ? await signedUrls((r.attachments ?? []) as string[]) : {};     // office users with requests.view only (gate above)
  const agentRow = one(r.agent as { full_name: string | null; username: string } | null); const hubRow = one(r.hub as { name: string } | null);
  const F = ({ k, v }: { k: string; v: React.ReactNode }) => <div><dt className="text-xs uppercase tracking-wide text-navy-700/70">{k}</dt><dd className="mt-0.5 break-words font-medium text-navy-900">{v || '—'}</dd></div>;
  const items = (r.items ?? []) as { id: string; item_type: string; name: string; quantity: number; unit_price: number | null; notes: string | null }[];
  const group = (types: string[]) => items.filter((i) => types.includes(i.item_type));
  const ItemList = ({ title, list }: { title: string; list: typeof items }) => list.length === 0 ? null : (
    <div><h3 className="mb-1 text-sm font-semibold">{title}</h3><ul className="divide-y divide-navy-100 rounded-lg border border-navy-100 text-sm">
      {list.map((i) => <li key={i.id} className="flex justify-between gap-3 px-3 py-2"><span>{i.name}{i.notes ? <em className="ms-2 text-xs text-navy-700/60">({i.notes})</em> : null}</span><span className="font-semibold" dir="ltr">× {i.quantity}{i.unit_price !== null ? ` @ ${i.unit_price}` : ''}</span></li>)}
    </ul></div>);
  return (
    <div className="space-y-5">
      <Link href={`/${params.locale}/admin/requests`} className="text-sm font-medium text-royal-700 hover:underline">← {t('admin.requests.back')}</Link>
      <div className="flex flex-wrap items-baseline gap-3"><h1 className="text-2xl font-bold" dir="ltr">{r.request_number}</h1><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">{t(`admin.status.${r.status}`)}</span><span className="text-sm text-navy-700/70">{formatDateTime(r.created_at, params.locale)}</span></div>
      {r.source === 'agent' && (
        <Card><CardBody className="space-y-2 text-sm"><p><span className="me-2 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">{t('a.agp.agentSubmitted')}</span>{t('a.agp.submittedBy')}: <b>{agentRow?.full_name ?? agentRow?.username}</b> · {t('a.agp.hub')}: <b>{hubRow?.name}</b></p>
          {Object.values(photos).length > 0 && <div className="flex flex-wrap gap-2">{Object.values(photos).map((u, i) => <a key={i} href={u} target="_blank" rel="noopener noreferrer" className="text-royal-700 underline">{t('a.agp.viewPhoto')} {i + 1}</a>)}</div>}</CardBody></Card>)}
      {canAct && (r.status === 'new' || r.status === 'contacted') && (
        <Card><CardBody className="flex flex-wrap items-start gap-6">
          <div className="flex flex-wrap gap-2">
            <Link href={`/${params.locale}/admin/requests/${r.id}/convert`} className="rounded-lg bg-royal-600 px-4 py-2 text-sm font-medium text-white hover:bg-royal-700">{t('a.req.approve')}</Link>
            <Link href={`/${params.locale}/admin/requests/${r.id}/edit`} className="rounded-lg bg-sky-100 px-4 py-2 text-sm font-medium text-navy-800">{t('a.edit')}</Link>
          </div>
          <div className="min-w-[16rem] flex-1"><RequestStatusForms id={r.id} /></div>
        </CardBody></Card>)}
      {r.status === 'converted' && one(r.booking as { id: string; booking_number: string; tracking_number: string | null } | null) && (() => { const b = one(r.booking as { id: string; booking_number: string; tracking_number: string | null } | null)!; return (
        <Card><CardBody className="text-sm">{t('a.req.convertedTo')}: <Link className="font-semibold text-royal-700 hover:underline" dir="ltr" href={`/${params.locale}/admin/bookings/${b.id}`}>{b.booking_number}</Link> · <span dir="ltr">{b.tracking_number}</span></CardBody></Card>); })()}
      {r.status === 'rejected' && r.rejected_reason && <Card><CardBody className="text-sm"><b>{t('a.req.rejectReason')}:</b> {r.rejected_reason}</CardBody></Card>}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card><CardHeader><CardTitle>{t('book.sender')}</CardTitle></CardHeader><CardBody><dl className="grid gap-3 sm:grid-cols-2">
          <F k={t('book.f.senderName')} v={r.sender_name} /><F k={t('book.f.mobile')} v={<span dir="ltr">{r.sender_phone}</span>} />
          <F k={t('book.f.cpr')} v={<span dir="ltr">{r.sender_cpr}</span>} /><F k={t('book.f.country')} v={r.sender_country} />
          <F k={t('book.f.email')} v={<span dir="ltr">{r.sender_email}</span>} /><F k={t('book.f.address')} v={r.sender_address} /></dl></CardBody></Card>
        <Card><CardHeader><CardTitle>{t('book.receiver')}</CardTitle></CardHeader><CardBody><dl className="grid gap-3 sm:grid-cols-2">
          <F k={t('book.f.receiverName')} v={r.receiver_name} /><F k={t('book.f.mobile')} v={<span dir="ltr">{r.receiver_phone}</span>} />
          <F k={t('book.f.city')} v={r.receiver_city} /><F k={t('book.f.village')} v={r.receiver_village} /><F k={t('book.f.district')} v={r.receiver_district} />
          <F k={t('book.f.policeStation')} v={r.receiver_police_station} /><F k={t('book.f.landmark')} v={r.receiver_landmark} /><F k={t('book.f.address')} v={r.receiver_address} /></dl></CardBody></Card>
        <Card><CardHeader><CardTitle>{t('book.shipment')}</CardTitle></CardHeader><CardBody><dl className="grid gap-3 sm:grid-cols-2">
          <F k={t('book.f.destCountry')} v={one(r.destination as { name_en: string } | null)?.name_en} /><F k={t('book.f.destCity')} v={one(r.city as { name_en: string } | null)?.name_en ?? r.destination_city_text} />
          <F k={t('book.f.boxes')} v={r.box_count} /><F k={t('book.f.weight')} v={r.total_weight_kg} /><F k={t('book.f.boxSize')} v={one(r.box_size as { name_en: string } | null)?.name_en} />
          <F k={t('book.f.mode')} v={one(r.mode as { name_en: string } | null)?.name_en} /><F k={t('admin.requests.language')} v={r.language} />
          <F k={t('admin.requests.order')} v={one(r.order as { order_number: string } | null)?.order_number} /><div className="sm:col-span-2"><F k={t('book.f.instructions')} v={r.special_instructions} /></div></dl></CardBody></Card>
        <Card><CardHeader><CardTitle>{t('admin.requests.items')}</CardTitle></CardHeader><CardBody className="space-y-4">
          <ItemList title={t('cart.cargoSection')} list={group(['cargo', 'custom'])} /><ItemList title={t('book.products')} list={group(['product'])} /><ItemList title={t('book.packing')} list={group(['packing'])} />
          {items.length === 0 && <p className="text-sm text-navy-700/70">{t('admin.requests.noItems')}</p>}</CardBody></Card>
      </div>
    </div>
  );
}
