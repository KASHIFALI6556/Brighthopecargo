import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { ConvertForm } from '@/components/admin/convert-form';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { one, uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function ConvertPage({ params }: { params: { locale: Locale; id: string } }) {
  await requireOffice(params.locale, 'requests.approve');
  if (!uuidOk(params.id)) notFound();
  const t = await getT(params.locale);
  const sb = createClient();
  const { data: r } = await sb.from('booking_requests')
    .select('id,request_number,status,sender_name,sender_phone,sender_cpr,receiver_name,receiver_phone,receiver_city,destination_id,hub_id,agent_id,box_count,total_weight_kg,converted_booking_id,destination:destinations(name_en),items:booking_request_items(id,name,quantity,item_type)')
    .eq('id', params.id).maybeSingle();
  if (!r) notFound();
  if (r.status === 'converted' && r.converted_booking_id) redirect(`/${params.locale}/admin/bookings/${r.converted_booking_id}`);
  const [{ data: hubs }, { data: agents }, { data: vat }] = await Promise.all([
    sb.from('hubs').select('id,name,destination_id').eq('is_active', true).order('name'),
    sb.from('agents').select('profile_id,agent_code,profiles!inner(full_name,username,is_active)').order('agent_code'),
    sb.from('company_settings').select('value').eq('key', 'vat_rate_percent').maybeSingle(),
  ]);
  const hubList = (hubs ?? []) as { id: string; name: string; destination_id: string }[];
  const defHub = hubList.find((h) => h.id === r.hub_id)?.id ?? hubList.find((h) => h.destination_id === r.destination_id)?.id ?? hubList[0]?.id ?? null;
  const agentList = (agents ?? []).map((a) => { const p = one(a.profiles); return { id: a.profile_id as string, name: `${p?.full_name ?? p?.username ?? ''} (${a.agent_code})`, active: p?.is_active }; }).filter((a) => a.active);
  const items = (r.items ?? []) as { id: string; name: string; quantity: number; item_type: string }[];
  return (
    <div className="space-y-5">
      <Link href={`/${params.locale}/admin/requests/${r.id}`} className="text-sm font-medium text-royal-700 hover:underline">← {r.request_number}</Link>
      <h1 className="text-2xl font-bold">{t('a.conv.title')}</h1>
      <Card><CardHeader><CardTitle>{t('a.conv.fromRequest')}</CardTitle></CardHeader><CardBody className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div><p className="text-xs uppercase text-navy-700/70">{t('admin.requests.sender')}</p><p className="font-medium">{r.sender_name}</p><p dir="ltr">{r.sender_phone}</p><p dir="ltr">{r.sender_cpr}</p></div>
        <div><p className="text-xs uppercase text-navy-700/70">{t('book.receiver')}</p><p className="font-medium">{r.receiver_name}</p><p dir="ltr">{r.receiver_phone}</p><p>{r.receiver_city}</p></div>
        <div><p className="text-xs uppercase text-navy-700/70">{t('admin.requests.destination')}</p><p className="font-medium">{one(r.destination)?.name_en}</p></div>
        <div><p className="text-xs uppercase text-navy-700/70">{t('admin.requests.items')}</p><p>{items.filter((i) => i.item_type === 'cargo' || i.item_type === 'custom').map((i) => `${i.name} ×${i.quantity}`).join(', ') || '—'}</p></div>
      </CardBody></Card>
      <ConvertForm requestId={r.id} boxes={r.box_count ?? 1} weight={Number(r.total_weight_kg ?? 0)} vatDefault={Number(vat?.value ?? 10)} hubs={hubList.map((h) => ({ id: h.id, name: h.name }))} defaultHub={defHub} defaultAgent={agentList.some((a) => a.id === r.agent_id) ? r.agent_id : null} agents={agentList} />
    </div>
  );
}
