import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert } from '@/components/ui/alert';
import { CollectionPanel, NotePanel, StatusPanel } from '@/components/agent/panels';
import { requireAgent } from '@/lib/agent/session';
import { signedUrls } from '@/lib/agent/upload';
import { createClient } from '@/lib/supabase/server';
import { getBookingDoc, waUrl } from '@/lib/admin/booking-doc';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { one, uuidOk } from '@/lib/admin/util';
import { company } from '@/config/company';
import { cn } from '@/lib/utils';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const F = ({ k, v }: { k: string; v: React.ReactNode }) => <div><dt className="text-xs uppercase tracking-wide text-navy-700/70">{k}</dt><dd className="mt-0.5 break-words font-medium">{v || '—'}</dd></div>;
const btn = 'rounded-lg px-3 py-2 text-sm font-medium';

export default async function AgentShipment({ params }: { params: { locale: Locale; id: string } }) {
  const L = params.locale; const agent = await requireAgent(L); const t = await getT(L);
  if (!uuidOk(params.id)) notFound();
  const b = await getBookingDoc(params.id);                       // RLS: null unless the booking is in one of the agent's hubs
  if (!b) notFound();
  const sb = createClient();
  const [{ data: events }, { data: notes }, { data: cols }, { data: pod }] = await Promise.all([
    sb.from('tracking_events').select('id,event_type,description,location,occurred_at,photo_path,profiles:created_by(full_name,username),box:shipment_boxes!inner(box_number,booking_id)').eq('box.booking_id', b.id).order('occurred_at', { ascending: false }).limit(80),
    sb.from('agent_notes').select('id,category,note,created_at,profiles:author_id(full_name,username)').eq('booking_id', b.id).order('created_at', { ascending: false }).limit(50),
    sb.from('agent_collections').select('id,collection_number,amount,method,status,collected_at,review_note').eq('booking_id', b.id).order('created_at', { ascending: false }),
    sb.from('delivery_proofs').select('id,proof_number,receiver_name,delivered_at').eq('booking_id', b.id).maybeSingle(),
  ]);
  const urls = await signedUrls((events ?? []).map((e) => e.photo_path), `${agent.id}/`);   // an agent only gets links to its own uploads
  const open = !['cancelled', 'delivered'].includes(b.status);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? '';
  const trackUrl = `${site}/${L}/track?q=${b.tracking ?? ''}`;
  const hello = `BRIGHT HOPE CARGO\nS.No: ${b.sno}\nTracking: ${b.tracking ?? ''}\n${trackUrl}`;
  return (
    <div className="space-y-5">
      <Link href={`/${L}/agent/shipments`} className="text-sm font-medium text-royal-700 hover:underline">← {t('a.agp.nav.shipments')}</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold" dir="ltr">{b.sno}</h1>
        <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-navy-800">{t(`a.state.${b.status}`)}</span>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">{t(`a.pay.${b.paymentStatus}`)}</span>
        <span className="text-sm text-navy-700/70">{formatDateTime(b.createdAt, L)}</span>
      </div>
      <div className="flex flex-wrap gap-2 print:hidden" data-testid="agent-shortcuts">
        <a className={cn(btn, 'bg-emerald-600 text-white')} href={waUrl(b.sender.phone, hello)} target="_blank" rel="noopener noreferrer">{t('a.agp.wa.customer')}</a>
        <a className={cn(btn, 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200')} href={waUrl(b.receiver.phone, hello)} target="_blank" rel="noopener noreferrer">{t('a.agp.wa.receiver')}</a>
        {company.whatsapp.map((n) => <a key={n.e164} className={cn(btn, 'bg-white text-navy-800 ring-1 ring-navy-100')} href={waUrl(n.e164, `${t('a.agp.wa.officeHello')} ${b.sno}`)} target="_blank" rel="noopener noreferrer">{t('a.agp.wa.office')} <span dir="ltr">{n.display}</span></a>)}
        <a className={cn(btn, 'bg-sky-100 text-navy-800')} href={`https://wa.me/?text=${encodeURIComponent(trackUrl)}`} target="_blank" rel="noopener noreferrer">{t('a.agp.wa.shareTracking')}</a>
        <Link className={cn(btn, 'bg-royal-600 text-white')} href={`/${L}/agent/shipments/${b.id}/receipt`}>{t('a.bk.printReceipt')}</Link>
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="grid gap-5 md:grid-cols-2">
            <Card><CardHeader><CardTitle>{t('book.sender')}</CardTitle></CardHeader><CardBody><dl className="grid gap-3 sm:grid-cols-2">
              <F k={t('book.f.senderName')} v={b.sender.name} /><F k={t('book.f.mobile')} v={<span dir="ltr">{b.sender.phone}</span>} /><F k={t('book.f.cpr')} v={<span dir="ltr">{b.sender.cpr}</span>} /><div className="sm:col-span-2"><F k={t('book.f.address')} v={b.sender.address} /></div></dl></CardBody></Card>
            <Card><CardHeader><CardTitle>{t('book.receiver')}</CardTitle></CardHeader><CardBody><dl className="grid gap-3 sm:grid-cols-2">
              <F k={t('book.f.receiverName')} v={b.receiver.name} /><F k={t('book.f.mobile')} v={<span dir="ltr">{b.receiver.phone}</span>} /><F k={t('book.f.city')} v={b.receiver.city} /><F k={t('book.f.district')} v={b.receiver.district} /><div className="sm:col-span-2"><F k={t('book.f.address')} v={b.receiver.address} /></div></dl></CardBody></Card>
          </div>
          <Card><CardHeader><CardTitle>{t('book.shipment')}</CardTitle></CardHeader><CardBody><dl className="grid gap-3 sm:grid-cols-3">
            <F k={t('a.bk.col.destination')} v={`${b.country}${b.city ? ` — ${b.city}` : ''}`} /><F k={t('a.agp.col.boxes')} v={b.boxes} /><F k={t('a.agp.col.weight')} v={b.weight} />
            <F k={t('a.agp.col.tracking')} v={<span dir="ltr">{b.tracking}</span>} /><F k={t('a.agp.hub')} v={b.hub} /><F k={t('a.agp.mode')} v={b.mode} />
            <F k={t('a.bk.col.total')} v={money(b.total, b.currency)} /><F k={t('a.bk.col.paid')} v={money(b.paid, b.currency)} /><F k={t('a.bk.col.balance')} v={<span className={b.balance > 0 ? 'text-red-700' : ''}>{money(b.balance, b.currency)}</span>} /></dl>
            {b.items.length > 0 && <ul className="mt-4 list-inside list-disc text-sm">{b.items.map((i) => <li key={i.id}>{i.description} × {i.quantity}</li>)}</ul>}
            <ul className="mt-4 grid gap-1 text-sm sm:grid-cols-2">{b.boxList.map((x) => <li key={x.id} dir="ltr">#{x.box_number} · {x.tracking_number} · {t(`a.box.${x.status}`)}</li>)}</ul>
          </CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.agp.history')}</CardTitle></CardHeader><CardBody>
            <p className="mb-3 text-xs text-navy-700/70">{t('a.agp.historyImmutable')}</p>
            {events?.length ? <ol className="space-y-3">{events.map((e) => { const p = one<{ full_name: string | null; username: string | null }>(e.profiles); const bx = one<{ box_number: number }>(e.box);
              return <li key={e.id} className="border-s-2 border-royal-300 ps-3 text-sm"><p className="font-medium">{t(`a.agp.state.${e.event_type}`)} <span className="text-xs text-navy-700/60">#{bx?.box_number}</span></p>
                {e.description && <p>{e.description}</p>}<p className="text-xs text-navy-700/60">{formatDateTime(e.occurred_at, L)} · {e.location} · {p?.full_name ?? p?.username ?? ''}</p>
                {e.photo_path && urls[e.photo_path] && <a href={urls[e.photo_path]} target="_blank" rel="noopener noreferrer" className="text-xs text-royal-700 hover:underline">{t('a.agp.viewPhoto')}</a>}</li>; })}</ol> : <p className="text-sm text-navy-700/70">{t('a.agp.none')}</p>}
          </CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.agp.hubNotes')}</CardTitle></CardHeader><CardBody>
            {notes?.length ? <ul className="space-y-3">{notes.map((n) => { const p = one<{ full_name: string | null; username: string | null }>(n.profiles); return <li key={n.id} className="rounded-lg bg-sky-50 p-3 text-sm"><p className="text-xs font-semibold text-royal-700">{t(`a.agp.cat.${n.category}`)}</p><p>{n.note}</p><p className="text-xs text-navy-700/60">{formatDateTime(n.created_at, L)} · {p?.full_name ?? p?.username ?? ''}</p></li>; })}</ul> : <p className="text-sm text-navy-700/70">{t('a.agp.none')}</p>}
          </CardBody></Card>
        </div>
        <div className="space-y-5">
          {pod && <Alert variant="success">{t('a.agp.deliveredTo', { name: pod.receiver_name })} — <span dir="ltr">{pod.proof_number}</span></Alert>}
          {b.status === 'cancelled' && <Alert variant="error">{t('a.state.cancelled')}</Alert>}
          {open && agent.perms.includes('agent.status') && <StatusPanel id={b.id} boxes={b.boxList.map((x) => ({ id: x.id, box_number: x.box_number }))} />}
          {open && agent.perms.includes('agent.deliver') && ['out_for_delivery', 'arrived'].includes(b.status) && <Link href={`/${L}/agent/deliveries/${b.id}`} className="block rounded-xl bg-emerald-600 p-4 text-center font-semibold text-white">{t('a.agp.recordDelivery')}</Link>}
          {agent.perms.includes('agent.notes') && <NotePanel id={b.id} />}
          {agent.perms.includes('agent.payments') && b.status !== 'cancelled' && (<>
            <CollectionPanel id={b.id} balance={b.balance} />
            {cols && cols.length > 0 && <Card><CardHeader><CardTitle>{t('a.agp.myCollections')}</CardTitle></CardHeader><CardBody><ul className="space-y-2 text-sm">{cols.map((c) => <li key={c.id}><span dir="ltr">{c.collection_number}</span> · {money(c.amount)} · {t(`a.method.${c.method}`)} · <b>{t(`a.agp.cstatus.${c.status}`)}</b>{c.review_note ? ` — ${c.review_note}` : ''}</li>)}</ul></CardBody></Card>}
          </>)}
        </div>
      </div>
    </div>
  );
}
