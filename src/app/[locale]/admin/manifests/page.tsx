import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { one } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

/** Read-only view of every hub manifest (agents create them in the agent portal). */
export default async function AdminManifests({ params }: { params: { locale: Locale } }) {
  const L = params.locale; await requireOffice(L, 'shipments.view', 'shipments.update'); const t = await getT(L); const sb = createClient();
  const { data: list } = await sb.from('manifests').select('id,manifest_number,status,created_at,dispatched_at,transport_mode,transport_reference,origin:hubs!manifests_origin_hub_id_fkey(name),agent:profiles!manifests_agent_id_fkey(full_name,username)').order('created_at', { ascending: false }).limit(40);
  const ids = (list ?? []).map((m) => m.id);
  const { data: rows } = ids.length ? await sb.from('manifest_boxes').select('manifest_id,box:shipment_boxes!inner(box_number,tracking_number,weight_kg,booking:bookings!inner(booking_number,receiver_name))').in('manifest_id', ids) : { data: [] };
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('a.agp.nav.manifests')}</h1>
      {(list?.length ?? 0) === 0 && <Alert variant="info">{t('a.agp.none')}</Alert>}
      {list?.map((m) => { const o = one<{ name: string }>(m.origin); const a = one<{ full_name: string | null; username: string }>(m.agent); const lines = (rows ?? []).filter((r) => r.manifest_id === m.id);
        return <details key={m.id} id={m.manifest_number} className="rounded-xl border border-navy-100 bg-white p-4"><summary className="flex cursor-pointer flex-wrap items-center gap-3"><span className="font-bold" dir="ltr">{m.manifest_number}</span><span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold">{t(`a.agp.mstatus.${m.status}`)}</span><span className="text-sm">{o?.name}</span><span className="text-sm text-navy-700/70">{a?.full_name ?? a?.username}</span><span className="text-xs text-navy-700/60">{formatDateTime(m.dispatched_at ?? m.created_at, L)} · {lines.length} {t('a.agp.col.boxes')}</span>
          <a className="ms-auto text-sm font-medium text-royal-700 hover:underline" href={`/api/agent/manifests/${m.id}/excel?locale=${L}`}>Excel</a></summary>
          <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">{lines.map((r, i) => { const bx = one<{ box_number: number; tracking_number: string; booking: unknown }>(r.box); const bk = one<{ booking_number: string; receiver_name: string | null }>(bx?.booking); return <li key={i} dir="ltr">{bk?.booking_number} · #{bx?.box_number} · {bx?.tracking_number}</li>; })}</ul></details>; })}
      <p className="text-xs text-navy-700/60"><Link href={`/${L}/admin/hubs`} className="text-royal-700 hover:underline">{t('a.nav.hubs')}</Link></p>
    </div>
  );
}
