import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { likeSafe, one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

/** Look a shipment up by tracking number (box or booking), S.No or phone — inside the agent's own hubs only (RLS). */
export default async function AgentTracking({ params, searchParams }: { params: { locale: Locale }; searchParams: { q?: string } }) {
  const L = params.locale; await requireAgent(L); const t = await getT(L); const sb = createClient();
  const q = likeSafe(searchParams.q ?? '');
  type Box = { id: string; tracking_number: string; box_number: number; status: string; bookings: unknown };
  let boxes: Box[] = [];
  if (q) {
    const cols = 'id,tracking_number,box_number,status,bookings(id,booking_number,receiver_name)';
    const [{ data: byBox }, { data: books }] = await Promise.all([
      sb.from('shipment_boxes').select(cols).ilike('tracking_number', `%${q}%`).limit(30),
      sb.from('v_booking_list').select('id').or(['sno', 'tracking_number', 'sender_phone', 'receiver_phone', 'sender', 'receiver'].map((c) => `${c}.ilike.%${q}%`).join(',')).limit(30),
    ]);
    const ids = (books ?? []).map((x) => x.id as string);
    const { data: byBook } = ids.length ? await sb.from('shipment_boxes').select(cols).in('booking_id', ids).order('box_number').limit(60) : { data: [] as Box[] };
    const seen = new Set<string>();
    boxes = [...(byBox ?? []), ...(byBook ?? [])].filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true))) as Box[];
  }
  const { data: events } = q && boxes.length ? await sb.from('tracking_events').select('id,event_type,description,location,occurred_at,shipment_box_id').in('shipment_box_id', boxes.map((b) => b.id)).order('occurred_at', { ascending: false }).limit(60) : { data: [] };
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('a.agp.nav.tracking')}</h1>
      <form className="flex gap-2" method="get"><input name="q" defaultValue={searchParams.q} placeholder={t('a.agp.trackingPh')} className="h-10 flex-1 rounded-lg border border-navy-100 px-3 text-sm" dir="ltr" /><button className="h-10 rounded-lg bg-royal-600 px-5 text-sm font-medium text-white">{t('a.bk.search')}</button></form>
      {q && boxes.length === 0 && <Alert variant="info">{t('a.agp.none')}</Alert>}
      <ul className="space-y-3">{boxes.map((b) => { const bk = one<{ id: string; booking_number: string; receiver_name: string | null }>(b.bookings); const ev = (events ?? []).filter((e) => e.shipment_box_id === b.id);
        return <li key={b.id} className="rounded-xl border border-navy-100 bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><p><span className="font-semibold" dir="ltr">{b.tracking_number}</span> · #{b.box_number} · {t(`a.box.${b.status}`)}</p>
          <Link className="text-sm font-medium text-royal-700 hover:underline" href={`/${L}/agent/shipments/${bk?.id}`}>{bk?.booking_number} →</Link></div>
          <ol className="mt-2 space-y-1 text-sm">{ev.slice(0, 5).map((e) => <li key={e.id} className="text-navy-700">{t(`a.agp.state.${e.event_type}`)} <span className="text-xs text-navy-700/60">· {formatDateTime(e.occurred_at, L)} · {e.location}</span></li>)}</ol></li>; })}</ul>
    </div>
  );
}
