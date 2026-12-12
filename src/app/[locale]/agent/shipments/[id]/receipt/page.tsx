import { notFound } from 'next/navigation';
import { PrintBar } from '@/components/admin/print-bar';
import { ReceiptA4, ReceiptThermal } from '@/components/admin/receipt-doc';
import { requireAgent } from '@/lib/agent/session';
import { getBookingDoc, waUrl } from '@/lib/admin/booking-doc';
import { trackingQr } from '@/lib/admin/qr';
import { getT } from '@/lib/i18n/get-dictionary';
import { money } from '@/lib/admin/calc';
import { uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

/** Agents may view/print the receipt of bookings in their own hubs only (getBookingDoc reads through RLS). */
export default async function AgentReceipt({ params, searchParams }: { params: { locale: Locale; id: string }; searchParams: { fmt?: string } }) {
  await requireAgent(params.locale);
  if (!uuidOk(params.id)) notFound();
  const t = await getT(params.locale);
  const b = await getBookingDoc(params.id);
  if (!b) notFound();
  const fmt = searchParams.fmt === 'thermal' ? 'thermal' : 'a4';
  const qr = await trackingQr(b.tracking, params.locale);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? '';
  const wa = waUrl(b.sender.phone, `BRIGHT HOPE CARGO — Receipt ${b.bookingReceipt?.receipt_number ?? ''}\nS.No: ${b.sno}\nTracking: ${b.tracking}\nTotal: ${money(b.total, b.currency)} | Paid: ${money(b.paid, b.currency)} | Balance: ${money(b.balance, b.currency)}\nTrack: ${site}/${params.locale}/track?q=${b.tracking}`);
  return (
    <div className="space-y-4 print:space-y-0">
      <style>{fmt === 'thermal' ? '@page{size:80mm auto;margin:2mm}' : '@page{size:A4;margin:8mm}'}</style>
      <PrintBar targetId="receipt-sheet" fileName={`receipt-${b.sno}`} waHref={wa} baseHref={`/${params.locale}/agent/shipments/${b.id}/receipt`} format={fmt}
        formats={[{ key: 'a4', label: t('a.rc.a4') }, { key: 'thermal', label: t('a.rc.thermal') }]} />
      {fmt === 'thermal' ? <ReceiptThermal b={b} qr={qr} /> : <ReceiptA4 b={b} qr={qr} />}
    </div>
  );
}
