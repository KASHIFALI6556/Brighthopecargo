import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { one } from './util';

export interface BookingDoc {
  id: string; sno: string; tracking: string | null; createdAt: string; status: string; paymentStatus: string; currency: string;
  sender: { name: string; phone: string | null; cpr: string | null; address: string | null; email: string | null; customerId: string };
  receiver: { name: string | null; phone: string | null; address: string | null; city: string | null; village: string | null; district: string | null; landmark: string | null; police: string | null };
  country: string; countryCode: string; city: string | null; hub: string; hubId: string; agent: string | null; agentId: string | null; mode: string | null; boxSize: string | null;
  boxes: number; weight: number; rate: number; insurance: number; packing: number; additional: number; discount: number; vatPercent: number; vat: number;
  subtotal: number; total: number; paid: number; balance: number; notes: string | null; instructions: string | null; eta: string | null; cancelledReason: string | null;
  reference: string | null; sourceRequestId: string | null;
  items: { id: string; description: string; quantity: number }[];
  boxList: { id: string; box_number: number; tracking_number: string; weight_kg: number | null; status: string }[];
  payments: { id: string; payment_number: string; paid_at: string | null; amount: number; method: string; kind: string; reference: string | null; note: string | null; receipt_id: string | null; receipt_number: string | null }[];
  bookingReceipt: { id: string; receipt_number: string; issued_at: string } | null;
  lastMethod: string | null;
}

/** Everything a booking page / receipt / label needs, read with the caller's RLS. */
export async function getBookingDoc(id: string): Promise<BookingDoc | null> {
  const sb = createClient();
  const { data: b, error: bErr } = await sb.from('bookings').select(`*,
    customer:customers(id,full_name,phone,cpr,address,email),
    destination:destinations(code,name_en), city:cities(name_en), hub:hubs(id,name),
    agent:agents!bookings_agent_id_fkey(profiles(id,full_name,username)), mode:shipping_modes(name_en), box_size:box_sizes(name_en),
    request:booking_requests!bookings_source_request_id_fkey(request_number)`).eq('id', id).maybeSingle();
  // TEMPORARY DEBUG: shows the real database error instead of a 404
   if (bErr) console.error('getBookingDoc', bErr.code, bErr.message);
  if (!b) return null;
  const [{ data: items }, { data: boxes }, { data: pays }, { data: rcs }] = await Promise.all([
    sb.from('booking_items').select('id,description,quantity').eq('booking_id', id).order('created_at'),
    sb.from('shipment_boxes').select('id,box_number,tracking_number,weight_kg,status').eq('booking_id', id).order('box_number'),
    sb.from('payments').select('id,payment_number,paid_at,amount,method,kind,reference,note').eq('booking_id', id).order('paid_at'),
    sb.from('receipts').select('id,receipt_number,issued_at,kind,payment_id').eq('booking_id', id),
  ]);
  const rcByPay = new Map((rcs ?? []).filter((r) => r.payment_id).map((r) => [r.payment_id as string, r]));
  const c = one(b.customer), d = one(b.destination), ag = one(one(b.agent)?.profiles);
  const payments = (pays ?? []).map((p) => ({ ...p, amount: Number(p.amount), receipt_id: rcByPay.get(p.id)?.id ?? null, receipt_number: rcByPay.get(p.id)?.receipt_number ?? null }));
  const bookingReceipt = (rcs ?? []).find((r) => r.kind === 'booking') ?? null;
  return {
    id: b.id, sno: b.booking_number, tracking: b.tracking_number, createdAt: b.created_at, status: b.status, paymentStatus: b.payment_status, currency: b.currency,
    sender: { name: c?.full_name ?? '', phone: c?.phone ?? null, cpr: c?.cpr ?? null, address: c?.address ?? null, email: c?.email ?? null, customerId: c?.id ?? '' },
    receiver: { name: b.receiver_name, phone: b.receiver_phone, address: b.receiver_address, city: b.receiver_city, village: b.receiver_village, district: b.receiver_district, landmark: b.receiver_landmark, police: b.receiver_police_station },
    country: d?.name_en ?? '', countryCode: d?.code ?? '', city: one(b.city)?.name_en ?? b.receiver_city ?? null, hub: one(b.hub)?.name ?? '', hubId: one(b.hub)?.id ?? b.hub_id,
    agent: ag ? (ag.full_name ?? ag.username) : null, agentId: ag?.id ?? null, mode: one(b.mode)?.name_en ?? null, boxSize: one(b.box_size)?.name_en ?? null,
    boxes: b.box_count, weight: Number(b.total_weight_kg), rate: Number(b.rate_per_kg), insurance: Number(b.insurance), packing: Number(b.packing),
    additional: Number(b.additional_charges), discount: Number(b.discount_amount), vatPercent: Number(b.vat_percent), vat: Number(b.vat_amount),
    subtotal: Number(b.subtotal), total: Number(b.total), paid: Number(b.amount_paid), balance: Number(b.total) - Number(b.amount_paid),
    notes: b.notes, instructions: b.special_instructions, eta: b.estimated_delivery_date, cancelledReason: b.cancelled_reason,
    reference: one(b.request)?.request_number ?? null, sourceRequestId: b.source_request_id,
    items: items ?? [], boxList: (boxes ?? []).map((x) => ({ ...x, weight_kg: x.weight_kg === null ? null : Number(x.weight_kg) })), payments,
    bookingReceipt: bookingReceipt ? { id: bookingReceipt.id, receipt_number: bookingReceipt.receipt_number, issued_at: bookingReceipt.issued_at } : null,
    lastMethod: [...payments].reverse().find((p) => p.kind === 'payment')?.method ?? null,
  };
}

/** wa.me link with a ready message (digits only, no +). */
export const waUrl = (phone: string | null | undefined, text: string) =>
  `https://wa.me/${(phone ?? '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(text)}`;