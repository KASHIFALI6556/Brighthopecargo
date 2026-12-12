import { notFound } from 'next/navigation';
import { PrintBar } from '@/components/admin/print-bar';
import { requireOffice } from '@/lib/auth/session';
import { getBookingDoc } from '@/lib/admin/booking-doc';
import { trackingQr } from '@/lib/admin/qr';
import { company } from '@/config/company';
import { uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function LabelsPage({ params }: { params: { locale: Locale; id: string } }) {
  await requireOffice(params.locale, 'bookings.view', 'bookings.manage', 'shipments.view', 'shipments.update');
  if (!uuidOk(params.id)) notFound();
  const b = await getBookingDoc(params.id);
  if (!b) notFound();
  const labels = await Promise.all(b.boxList.map(async (x) => ({ ...x, qr: await trackingQr(x.tracking_number, params.locale) })));
  return (
    <div className="space-y-4">
      <style>{'@page{size:A4;margin:8mm}'}</style>
      <PrintBar targetId="labels-sheet" fileName={`labels-${b.sno}`} baseHref="" format="a4" />
      <div id="labels-sheet" className="grid grid-cols-2 gap-3 bg-white p-2 print:gap-2" data-testid="labels">
        {labels.map((l) => (
          <div key={l.id} className="break-inside-avoid rounded border-2 border-slate-900 p-3 text-[12px]" style={{ fontFamily: 'Arial, Helvetica, sans-serif' }}>
            <div className="flex items-center justify-between border-b-2 border-slate-900 pb-1"><span className="flex items-center gap-1.5 font-extrabold" style={{ color: '#0f2a5c' }}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src="/brand/logo-circle.png" alt="" width={28} height={28} className="h-7 w-7 rounded-full" />{company.name}</span><span className="font-bold">BOX {l.box_number}/{b.boxes}</span></div>
            <div className="mt-2 flex items-start gap-2"><div className="flex-1">
              <p className="text-[10px] uppercase text-slate-500">To</p><p className="text-sm font-bold">{b.receiver.name}</p><p dir="ltr">{b.receiver.phone}</p>
              <p>{[b.receiver.village, b.receiver.city, b.receiver.district].filter(Boolean).join(', ')}</p><p>{b.receiver.address}</p>
              <p className="mt-1 text-base font-extrabold">{b.country}{b.city ? ` — ${b.city}` : ''}</p></div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.qr} alt="" width={84} height={84} className="h-[84px] w-[84px]" /></div>
            <div className="mt-2 border-t border-slate-400 pt-1"><p className="text-[10px] uppercase text-slate-500">From</p><p>{b.sender.name} · <span dir="ltr">{b.sender.phone}</span></p></div>
            <div className="mt-1 flex items-end justify-between"><div><p className="text-[10px] text-slate-500">S.No <b className="text-slate-900" dir="ltr">{b.sno}</b> · {l.weight_kg ?? ''} kg (total {b.weight} kg)</p>
              <p className="font-mono text-base font-extrabold tracking-wider" dir="ltr">{l.tracking_number}</p></div></div>
          </div>))}
      </div>
    </div>
  );
}
