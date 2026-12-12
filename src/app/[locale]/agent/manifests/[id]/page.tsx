import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { PrintBar } from '@/components/admin/print-bar';
import { manifestAddAction, manifestDeleteAction, manifestDispatchAction, manifestRemoveAction } from '../../actions';
import { requireAgent } from '@/lib/agent/session';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDate, formatDateTime } from '@/lib/i18n/localized';
import { one, uuidOk } from '@/lib/admin/util';
import { company } from '@/config/company';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function ManifestPage({ params, searchParams }: { params: { locale: Locale; id: string }; searchParams: { err?: string; ok?: string } }) {
  const L = params.locale; const agent = await requireAgent(L, 'agent.manifest'); const t = await getT(L); const sb = createClient();
  if (!uuidOk(params.id)) notFound();
  const { data: m } = await sb.from('manifests').select('id,manifest_number,status,created_at,dispatched_at,transport_mode,transport_reference,notes,origin_hub_id,origin:hubs!manifests_origin_hub_id_fkey(name),agent:profiles!manifests_agent_id_fkey(full_name,username)').eq('id', params.id).maybeSingle();
  if (!m) notFound();
  const { data: rows } = await sb.from('manifest_boxes').select('shipment_box_id,box:shipment_boxes!inner(id,box_number,tracking_number,weight_kg,status,booking:bookings!inner(id,booking_number,receiver_name,receiver_city,customer:customers(full_name),destination:destinations(name_en)))').eq('manifest_id', m.id);
  const lines = (rows ?? []).map((r) => { const bx = one<any>(r.box); const bk = one<any>(bx?.booking); return { boxId: bx.id as string, tracking: bx.tracking_number as string, no: bx.box_number as number, weight: Number(bx.weight_kg ?? 0), status: bx.status as string, sno: bk?.booking_number as string, sender: one<any>(bk?.customer)?.full_name as string, receiver: bk?.receiver_name as string, dest: `${one<any>(bk?.destination)?.name_en ?? ''}${bk?.receiver_city ? ` — ${bk.receiver_city}` : ''}` }; })
    .sort((a, b) => a.sno.localeCompare(b.sno) || a.no - b.no);
  const draft = m.status === 'draft';
  // candidate boxes: this hub, not cancelled/delivered, not already on a live manifest
  let candidates: { id: string; tracking_number: string; box_number: number; booking: unknown }[] = [];
  if (draft) {
    const { data: all } = await sb.from('shipment_boxes').select('id,tracking_number,box_number,status,booking:bookings!inner(booking_number,hub_id,receiver_name)').eq('booking.hub_id', m.origin_hub_id).in('status', ['pending', 'received_at_hub', 'packed']).order('created_at', { ascending: false }).limit(300);
    const { data: used } = await sb.from('manifest_boxes').select('shipment_box_id');
    const taken = new Set((used ?? []).map((u) => u.shipment_box_id)); candidates = (all ?? []).filter((x) => !taken.has(x.id)) as typeof candidates;
  }
  const o = one<{ name: string }>(m.origin); const ag = one<{ full_name: string | null; username: string | null }>(m.agent);
  const hid = <><input type="hidden" name="locale" value={L} /><input type="hidden" name="manifest_id" value={m.id} /></>;
  const totalW = lines.reduce((s, l) => s + l.weight, 0);
  return (
    <div className="space-y-5">
      <Link href={`/${L}/agent/manifests`} className="text-sm font-medium text-royal-700 hover:underline print:hidden">← {t('a.agp.nav.manifests')}</Link>
      {searchParams.err && <Alert variant="error">{t(`a.err.${searchParams.err}`)}</Alert>}{searchParams.ok && <Alert variant="success">{t('a.saved')}</Alert>}
      <div className="flex flex-wrap items-center gap-3 print:hidden"><PrintBar targetId="manifest-sheet" fileName={`manifest-${m.manifest_number}`} baseHref={`/${L}/agent/manifests/${m.id}`} format="a4" />
        <a className="inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white" href={`/api/agent/manifests/${m.id}/excel?locale=${L}`}>Excel</a></div>
      <div id="manifest-sheet" className="space-y-4 rounded-xl border border-navy-100 bg-white p-6 print:border-0 print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-navy-100 pb-3"><div><p className="text-lg font-extrabold text-navy-900">{company.name}</p><p className="text-xs text-navy-700/70">{t('a.agp.manifestTitle')}</p></div>
          <div className="text-end text-sm"><p className="text-xl font-bold" dir="ltr">{m.manifest_number}</p><p>{t(`a.agp.mstatus.${m.status}`)}</p></div></div>
        <dl className="grid gap-3 text-sm sm:grid-cols-4"><div><dt className="text-xs text-navy-700/70">{t('a.agp.hub')}</dt><dd className="font-medium">{o?.name}</dd></div><div><dt className="text-xs text-navy-700/70">{t('a.agp.agent')}</dt><dd className="font-medium">{ag?.full_name ?? ag?.username ?? agent.fullName}</dd></div>
          <div><dt className="text-xs text-navy-700/70">{t('a.agp.col.date')}</dt><dd className="font-medium">{formatDate(m.dispatched_at ?? m.created_at, L)}</dd></div><div><dt className="text-xs text-navy-700/70">{t('a.agp.transportRef')}</dt><dd className="font-medium" dir="ltr">{[m.transport_mode ? t(`a.agp.tm.${m.transport_mode}`) : '', m.transport_reference].filter(Boolean).join(' · ') || '—'}</dd></div></dl>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-navy-100 text-start">{['no', 'sno', 'tracking', 'sender', 'receiver', 'destination', 'weight', 'status'].map((k) => <th key={k} className="px-2 py-2 text-start font-semibold">{t(`a.agp.col.${k === 'no' ? 'no' : k}`)}</th>)}<th className="px-2 print:hidden" /></tr></thead>
          <tbody>{lines.map((l, i) => <tr key={l.boxId} className="border-b border-navy-50"><td className="px-2 py-1.5">{i + 1}</td><td className="px-2" dir="ltr">{l.sno}</td><td className="px-2" dir="ltr">{l.tracking}</td><td className="px-2">{l.sender}</td><td className="px-2">{l.receiver}</td><td className="px-2">{l.dest}</td><td className="px-2" dir="ltr">{l.weight.toFixed(3)}</td><td className="px-2">{t(`a.box.${l.status}`)}</td>
            <td className="px-2 print:hidden">{draft && <form action={manifestRemoveAction}>{hid}<input type="hidden" name="box_id" value={l.boxId} /><button className="text-xs text-red-700 hover:underline">{t('a.agp.remove')}</button></form>}</td></tr>)}</tbody>
          <tfoot><tr className="font-semibold"><td colSpan={6} className="px-2 py-2">{t('a.fin.total')} — {lines.length} {t('a.agp.col.boxes')}</td><td className="px-2" dir="ltr">{totalW.toFixed(3)}</td><td /><td className="print:hidden" /></tr></tfoot></table></div>
        {m.notes && <p className="text-sm">{m.notes}</p>}
        <p className="text-xs text-navy-700/60">{formatDateTime(m.created_at, L)}</p>
      </div>
      {draft && (<div className="grid gap-5 lg:grid-cols-2 print:hidden">
        <Card><CardHeader><CardTitle>{t('a.agp.addBoxes')}</CardTitle></CardHeader><CardBody>
          {candidates.length === 0 ? <p className="text-sm text-navy-700/70">{t('a.agp.noCandidates')}</p> : <form action={manifestAddAction} className="space-y-3">{hid}
            <div className="max-h-72 space-y-1 overflow-y-auto text-sm">{candidates.map((c) => { const bk = one<{ booking_number: string; receiver_name: string | null }>(c.booking); return <label key={c.id} className="flex items-center gap-2"><input type="checkbox" name="box_ids" value={c.id} /><span dir="ltr">{bk?.booking_number} · #{c.box_number} · {c.tracking_number}</span><span className="text-xs text-navy-700/60">{bk?.receiver_name}</span></label>; })}</div>
            <Button type="submit">{t('a.agp.addSelected')}</Button></form>}
        </CardBody></Card>
        <Card><CardHeader><CardTitle>{t('a.agp.dispatch')}</CardTitle></CardHeader><CardBody className="space-y-3">
          <p className="text-sm text-navy-700/80">{t('a.agp.dispatchHint')}</p>
          <form action={manifestDispatchAction}>{hid}<Button type="submit" disabled={lines.length === 0}>{t('a.agp.markDispatched')}</Button></form>
          <form action={manifestDeleteAction}>{hid}<Button type="submit" variant="danger" size="sm">{t('a.agp.deleteManifest')}</Button></form>
        </CardBody></Card></div>)}
    </div>
  );
}
