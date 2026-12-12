import { notFound, redirect } from 'next/navigation';
import { PrintBar } from '@/components/admin/print-bar';
import { PaymentReceiptDoc } from '@/components/admin/receipt-doc';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { waUrl } from '@/lib/admin/booking-doc';
import { getT } from '@/lib/i18n/get-dictionary';
import { money } from '@/lib/admin/calc';
import { one, uuidOk } from '@/lib/admin/util';
import type { Locale } from '@/lib/i18n/config';

export const dynamic = 'force-dynamic';

export default async function PaymentReceiptPage({ params }: { params: { locale: Locale; id: string } }) {
  await requireOffice(params.locale, 'receipts.issue', 'payments.view', 'bookings.view');
  if (!uuidOk(params.id)) notFound();
  const { data: r } = await createClient().from('receipts').select(`id,receipt_number,kind,issued_at,total,booking_id,
    payment:payments(payment_number,paid_at,amount,method,reference,note,kind,currency,receiver:profiles!payments_received_by_fkey(full_name,username)),
    booking:bookings(id,booking_number,total,amount_paid,currency,customer:customers(full_name,phone))`).eq('id', params.id).maybeSingle();
  if (!r) notFound();
  if (r.kind === 'booking' && r.booking_id) redirect(`/${params.locale}/admin/bookings/${r.booking_id}/receipt`);
  const p = one(r.payment); const b = one(r.booking); const c = one(b?.customer);
  if (!p) notFound();
  const rc = one(p.receiver);
  const doc = { number: r.receipt_number, kind: r.kind, date: p.paid_at ?? r.issued_at, amount: Number(p.amount), method: p.method, reference: p.reference, note: p.note, paymentNumber: p.payment_number,
    sno: b?.booking_number ?? null, customer: c?.full_name ?? '—', total: b ? Number(b.total) : null, paid: b ? Number(b.amount_paid) : null, currency: p.currency ?? 'BHD', receivedBy: rc?.full_name ?? rc?.username ?? null };
  const t = await getT(params.locale);
  const wa = waUrl(c?.phone, `BRIGHT HOPE CARGO — ${r.kind === 'refund' ? 'Refund' : 'Payment'} receipt ${r.receipt_number}\nAmount: ${money(doc.amount, doc.currency)}${doc.sno ? `\nBooking: ${doc.sno}` : ''}`);
  return (
    <div className="space-y-4 print:space-y-0"><style>{'@page{size:A4;margin:8mm}'}</style>
      <PrintBar targetId="receipt-sheet" fileName={`receipt-${r.receipt_number}`} waHref={wa} baseHref={`/${params.locale}/admin/receipts/${r.id}`} format="a4" />
      <PaymentReceiptDoc r={doc} />
      <span className="sr-only">{t('a.nav.receipts')}</span></div>
  );
}
