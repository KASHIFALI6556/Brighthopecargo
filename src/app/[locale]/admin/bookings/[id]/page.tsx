import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { AgentPanel, CancelPanel, PaymentPanel, StatusPanel } from '@/components/admin/booking-panels';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { getBookingDoc } from '@/lib/admin/booking-doc';
import { WhatsAppMenu } from '@/components/admin/whatsapp-menu';
import { getT } from '@/lib/i18n/get-dictionary';
import { formatDate, formatDateTime } from '@/lib/i18n/localized';
import { money } from '@/lib/admin/calc';
import { one, uuidOk } from '@/lib/admin/util';
import { cn } from '@/lib/utils';
import { signedUrls } from '@/lib/agent/upload';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';
const F = ({ k, v }: { k: string; v: React.ReactNode }) => <div><dt className="text-xs uppercase tracking-wide text-navy-700/70">{k}</dt><dd className="mt-0.5 break-words font-medium">{v || '—'}</dd></div>;

export default async function BookingDetail({ params }: { params: { locale: Locale; id: string } }) {
  const profile = await requireOffice(params.locale, 'bookings.view', 'bookings.manage');
  if (!uuidOk(params.id)) notFound();
  const L = params.locale; const t = await getT(L); const P = profile.permissions;
  const b = await getBookingDoc(params.id);
  if (!b) notFound();
  const sb = createClient();
  const [{ data: events }, { data: agents }, { data: hubs }] = await Promise.all([
    sb.from('tracking_events').select('id,event_type,description,location,is_public,occurred_at,photo_path,created_by,profiles:created_by(full_name,username),box:shipment_boxes!inner(box_number,booking_id)').eq('box.booking_id', b.id).order('occurred_at', { ascending: false }).limit(60),
    sb.from('agents').select('profile_id,agent_code,profiles!inner(full_name,username,is_active)'),
    sb.from('hubs').select('id,name').eq('is_active', true).order('name'),
  ]);
  // Hub notes and proof of delivery written by agents (office users only; the DB policies already scope these rows).
  const [{ data: hubNotes }, { data: pod }] = await Promise.all([
    sb.from('agent_notes').select('id,category,note,created_at,profiles:author_id(full_name,username)').eq('booking_id', b.id).order('created_at', { ascending: false }).limit(30),
    sb.from('delivery_proofs').select('id,proof_number,receiver_name,receiver_phone,remarks,photo_path,signature_path,delivered_at,profiles:agent_id(full_name,username)').eq('booking_id', b.id).maybeSingle()]);
  const links = await signedUrls([pod?.photo_path, pod?.signature_path, ...(events ?? []).map((e) => e.photo_path)]);
  const agentList = (agents ?? []).filter((a) => one(a.profiles)?.is_active).map((a) => ({ id: a.profile_id as string, name: `${one(a.profiles)?.full_name ?? one(a.profiles)?.username} (${a.agent_code})` }));
  const closed = b.status === 'cancelled';
  const btn = 'rounded-lg px-3 py-2 text-sm font-medium';
  return (
    <div className="space-y-5">
      <Link href={`/${L}/admin/bookings`} className="text-sm font-medium text-royal-700 hover:underline">← {t('a.nav.bookings')}</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold" dir="ltr">{b.sno}</h1>
        <span className={cn('rounded-full px-3 py-1 text-xs font-semibold', closed ? 'bg-red-100 text-red-800' : 'bg-sky-100 text-navy-800')}>{t(`a.state.${b.status}`)}</span>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">{t(`a.pay.${b.paymentStatus}`)}</span>
        <span className="text-sm text-navy-700/70">{formatDateTime(b.createdAt, L)}</span>
        <div className="ms-auto flex flex-wrap gap-2 print:hidden">
          {P.includes('bookings.manage') && !closed && <Link className={cn(btn, 'bg-sky-100 text-navy-800')} href={`/${L}/admin/bookings/${b.id}/edit`}>{t('a.edit')}</Link>}
          <Link className={cn(btn, 'bg-royal-600 text-white')} href={`/${L}/admin/bookings/${b.id}/receipt`}>{t('a.bk.printReceipt')}</Link>
          <Link className={cn(btn, 'bg-sky-100 text-navy-800')} href={`/${L}/admin/bookings/${b.id}/labels`}>{t('a.bk.printLabel')}</Link>
          <WhatsAppMenu locale={L as 'en' | 'ar' | 'ur'} phone={b.sender.phone} label={t('a.bk.whatsapp')} note={t('a.wa.note')} noPhone={t('a.wa.noPhone')} align="end"
            kindLabels={{ confirm: t('a.wa.confirm'), receipt: t('a.wa.receipt'), track: t('a.wa.track'), delivered: t('a.wa.delivered'), reminder: t('a.wa.reminder'), support: t('a.wa.support') }}
            sno={b.sno} name={b.sender.name} tracking={b.tracking} total={money(b.total, b.currency)} paid={money(b.paid, b.currency)} balance={money(b.balance, b.currency)}
            receiptNo={b.bookingReceipt?.receipt_number} receiver={b.receiver.name} />
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="grid gap-5 md:grid-cols-2">
            <Card><CardHeader><CardTitle>{t('book.sender')}</CardTitle></CardHeader><CardBody><dl className="grid gap-3 sm:grid-cols-2">
              <F k={t('book.f.senderName')} v={<Link className="text-royal-700 hover:underline" href={`/${L}/admin/customers/${b.sender.customerId}`}>{b.sender.name}</Link>} /><F k={t('book.f.mobile')} v={<span dir="ltr">{b.sender.phone}</span>} />
              <F k={t('book.f.cpr')} v={<span dir="ltr">{b.sender.cpr}</span>} /><F k={t('book.f.email')} v={<span dir="ltr">{b.sender.email}</span>} /><div className="sm:col-span-2"><F k={t('book.f.address')} v={b.sender.address} /></div></dl></CardBody></Card>
            <Card><CardHeader><CardTitle>{t('book.receiver')}</CardTitle></CardHeader><CardBody><dl className="grid gap-3 sm:grid-cols-2">
              <F k={t('book.f.receiverName')} v={b.receiver.name} /><F k={t('book.f.mobile')} v={<span dir="ltr">{b.receiver.phone}</span>} />
              <F k={t('book.f.city')} v={b.receiver.city} /><F k={t('book.f.village')} v={b.receiver.village} /><F k={t('book.f.district')} v={b.receiver.district} /><F k={t('book.f.policeStation')} v={b.receiver.police} />
              <F k={t('book.f.landmark')} v={b.receiver.landmark} /><div className="sm:col-span-2"><F k={t('book.f.address')} v={b.receiver.address} /></div></dl></CardBody></Card>
          </div>
          <Card><CardHeader><CardTitle>{t('book.shipment')}</CardTitle></CardHeader><CardBody><dl className="grid gap-3 sm:grid-cols-3">
            <F k={t('a.bk.col.destination')} v={`${b.country}${b.city ? ` — ${b.city}` : ''}`} /><F k={t('book.f.mode')} v={b.mode} /><F k={t('book.f.boxSize')} v={b.boxSize} />
            <F k={t('a.conv.tracking')} v={<span dir="ltr">{b.tracking}</span>} /><F k={t('a.bk.reference')} v={b.reference ? <Link className="text-royal-700 hover:underline" dir="ltr" href={`/${L}/admin/requests/${b.sourceRequestId}`}>{b.reference}</Link> : null} />
            <F k={t('a.conv.hub')} v={b.hub} /><F k={t('a.conv.agent')} v={b.agent} /><F k={t('a.conv.eta')} v={b.eta ? formatDate(b.eta, L) : null} /><F k={t('a.bk.receipt')} v={<span dir="ltr">{b.bookingReceipt?.receipt_number}</span>} />
            <div className="sm:col-span-3"><F k={t('book.f.instructions')} v={b.instructions} /></div>{b.notes && <div className="sm:col-span-3"><F k={t('a.conv.notes')} v={b.notes} /></div>}
            {b.cancelledReason && <div className="sm:col-span-3"><F k={t('a.bk.cancelReason')} v={b.cancelledReason} /></div>}</dl>
            <div className="mt-4 overflow-x-auto"><table className="w-full text-sm"><thead className="text-navy-700"><tr><th className="py-1 text-start">#</th><th className="text-start">{t('a.conv.tracking')}</th><th className="text-start">{t('a.conv.weight')}</th><th className="text-start">{t('admin.requests.status')}</th></tr></thead>
              <tbody>{b.boxList.map((x) => <tr key={x.id} className="border-t border-navy-100"><td className="py-1.5">{x.box_number}</td><td dir="ltr">{x.tracking_number}</td><td dir="ltr">{x.weight_kg}</td><td>{t(`a.box.${x.status}`)}</td></tr>)}</tbody></table></div></CardBody></Card>
          <Card><CardHeader><CardTitle>{t('a.bk.charges')}</CardTitle></CardHeader><CardBody className="text-sm">
            {([['a.bk.weightRate', `${b.weight} kg × ${money(b.rate, b.currency)}`], ['a.conv.insurance', money(b.insurance, b.currency)], ['a.conv.packing', money(b.packing, b.currency)], ['a.conv.additional', money(b.additional, b.currency)], ['a.conv.discount', `− ${money(b.discount, b.currency)}`], [`${t('a.conv.vat')} (${b.vatPercent}%)`, money(b.vat, b.currency)]] as [string, string][]).map(([k, v]) => <div key={k} className="flex justify-between py-1"><span>{k.startsWith('a.') ? t(k) : k}</span><span dir="ltr">{v}</span></div>)}
            <div className="mt-2 flex justify-between border-t border-navy-100 pt-2 text-base font-bold"><span>{t('a.conv.grand')}</span><span dir="ltr">{money(b.total, b.currency)}</span></div>
            <div className="flex justify-between py-1"><span>{t('a.conv.paid')}</span><span dir="ltr">{money(b.paid, b.currency)}</span></div>
            <div className="flex justify-between py-1 font-bold text-red-700"><span>{t('a.conv.balance')}</span><span dir="ltr">{money(b.balance, b.currency)}</span></div></CardBody></Card>
          <div className="grid gap-5 md:grid-cols-2">
            <Card><CardHeader><CardTitle>{t('a.bk.items')}</CardTitle></CardHeader><CardBody><ul className="divide-y divide-navy-100 text-sm">{b.items.length === 0 && <li>—</li>}{b.items.map((i) => <li key={i.id} className="flex justify-between py-1.5"><span>{i.description}</span><span dir="ltr">× {i.quantity}</span></li>)}</ul></CardBody></Card>
            <Card><CardHeader><CardTitle>{t('a.bk.paymentHistory')}</CardTitle></CardHeader><CardBody><ul className="divide-y divide-navy-100 text-sm">{b.payments.length === 0 && <li>—</li>}
              {b.payments.map((p) => <li key={p.id} className="flex items-center justify-between gap-2 py-1.5"><span><span className="font-medium" dir="ltr">{p.payment_number}</span><span className="block text-xs text-navy-700/70">{p.paid_at ? formatDateTime(p.paid_at, L) : ''} · {t(`a.method.${p.method}`)}{p.note ? ` · ${p.note}` : ''}</span></span>
                <span className="text-end"><span className={p.kind === 'refund' ? 'text-red-700' : 'text-emerald-700'} dir="ltr">{p.kind === 'refund' ? '−' : '+'}{money(p.amount, b.currency)}</span>{p.receipt_id && <Link className="block text-xs text-royal-700 hover:underline" href={`/${L}/admin/receipts/${p.receipt_id}`}>{p.receipt_number}</Link>}</span></li>)}</ul></CardBody></Card>
          </div>
          <Card><CardHeader><CardTitle>{t('a.bk.timeline')}</CardTitle></CardHeader><CardBody><ol className="space-y-3 text-sm">
            {(events ?? []).length === 0 && <li>—</li>}
            {(events ?? []).map((e) => <li key={e.id} className="border-s-2 border-royal-400 ps-3"><span className="font-semibold">{t(`a.state.${e.event_type}`)}</span> <span className="text-xs text-navy-700/70">· #{one(e.box)?.box_number} · {formatDateTime(e.occurred_at, L)} · {one(e.profiles)?.full_name ?? one(e.profiles)?.username ?? '—'}{!e.is_public ? ` · ${t('a.bk.internal')}` : ''}</span>{e.description && <p className="text-navy-700">{e.description}</p>}{e.location && <p className="text-xs text-navy-700/70">{e.location}</p>}{e.photo_path && links[e.photo_path] && <a className="text-xs text-royal-700 underline" target="_blank" rel="noopener noreferrer" href={links[e.photo_path]}>{t('a.agp.viewPhoto')}</a>}</li>)}</ol></CardBody></Card>
          {pod && <Card><CardHeader><CardTitle>{t('a.agp.proofOfDelivery')} <span dir="ltr" className="text-sm font-normal">{pod.proof_number}</span></CardTitle></CardHeader><CardBody className="space-y-1 text-sm">
            <p>{t('a.agp.receivedBy')}: <b>{pod.receiver_name}</b> {pod.receiver_phone ? <span dir="ltr">({pod.receiver_phone})</span> : null}</p><p>{formatDateTime(pod.delivered_at, L)} · {one(pod.profiles)?.full_name ?? one(pod.profiles)?.username}</p>{pod.remarks && <p>{pod.remarks}</p>}
            <p className="flex gap-4">{pod.photo_path && links[pod.photo_path] && <a className="text-royal-700 underline" target="_blank" rel="noopener noreferrer" href={links[pod.photo_path]}>{t('a.agp.deliveryPhoto')}</a>}{pod.signature_path && links[pod.signature_path] && <a className="text-royal-700 underline" target="_blank" rel="noopener noreferrer" href={links[pod.signature_path]}>{t('a.agp.signature')}</a>}</p></CardBody></Card>}
          {(hubNotes ?? []).length > 0 && <Card><CardHeader><CardTitle>{t('a.agp.hubNotes')}</CardTitle></CardHeader><CardBody><ul className="space-y-2 text-sm">{hubNotes?.map((n) => <li key={n.id} className="rounded-lg bg-sky-50 p-3"><p className="text-xs font-semibold text-royal-700">{t(`a.agp.cat.${n.category}`)} · {one(n.profiles)?.full_name ?? one(n.profiles)?.username} · {formatDateTime(n.created_at, L)}</p><p>{n.note}</p></li>)}</ul></CardBody></Card>}
        </div>
        <div className="space-y-5 print:hidden">
          {!closed && P.includes('shipments.update') && <StatusPanel id={b.id} boxes={b.boxList} />}
          {!closed && P.includes('bookings.manage') && <AgentPanel id={b.id} agentId={b.agentId} hubId={b.hubId} agents={agentList} hubs={hubs ?? []} />}
          {!closed && (P.includes('payments.record') || P.includes('payments.refund')) && <PaymentPanel id={b.id} balance={b.balance} paid={b.paid} canRefund={P.includes('payments.refund')} currency={b.currency} />}
          {!closed && P.includes('bookings.manage') && b.status !== 'delivered' && <CancelPanel id={b.id} />}
        </div>
      </div>
    </div>
  );
}
