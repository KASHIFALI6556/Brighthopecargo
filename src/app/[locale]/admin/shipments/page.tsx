import { BulkStatus } from '@/components/admin/bulk-status';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function ShipmentsPage({ params, searchParams }: { params: { locale: Locale }; searchParams: { country?: string; ship?: string } }) {
  const profile = await requireOffice(params.locale, 'shipments.view', 'shipments.update');
  const t = await getT(params.locale); const sb = createClient();
  let q = sb.from('v_booking_list').select('id,sno,tracking_number,receiver,country,city,boxes,status,shipment_status,hub').not('status', 'in', '(delivered,cancelled,draft)').order('created_at', { ascending: false }).limit(200);
  if (searchParams.country) q = q.eq('country_code', searchParams.country);
  if (searchParams.ship) q = q.eq('shipment_status', searchParams.ship);
  const [{ data }, { data: countries }] = await Promise.all([q, sb.from('destinations').select('code,name_en').order('sort_order')]);
  const sel = 'h-9 rounded-lg border border-navy-100 bg-white px-2 text-sm';
  const rows = (data ?? []).map((b) => ({ id: b.id, sno: b.sno, tracking: b.tracking_number, receiver: b.receiver, destination: `${b.country}${b.city ? ` — ${b.city}` : ''}`, boxes: b.boxes, status: b.status, shipment: b.shipment_status, hub: b.hub }));
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('a.nav.shipments')}</h1>
      <form method="get" className="flex flex-wrap gap-2"><select name="country" defaultValue={searchParams.country ?? ''} className={sel}><option value="">{t('a.bk.allCountries')}</option>{countries?.map((c) => <option key={c.code} value={c.code}>{c.name_en}</option>)}</select>
        <select name="ship" defaultValue={searchParams.ship ?? ''} className={sel}><option value="">{t('a.bk.anyShipment')}</option>{['pending', 'received_at_hub', 'packed', 'manifested', 'in_transit', 'customs', 'arrived', 'out_for_delivery'].map((x) => <option key={x} value={x}>{t(`a.box.${x}`)}</option>)}</select>
        <button className="h-9 rounded-lg bg-royal-600 px-4 text-sm font-medium text-white">{t('a.bk.filter')}</button></form>
      {profile.permissions.includes('shipments.update') ? <BulkStatus rows={rows} /> : <p className="text-sm text-navy-700/70">{t('a.err.forbidden')}</p>}
    </div>
  );
}
