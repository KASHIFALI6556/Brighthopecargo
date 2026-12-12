'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { callRpc } from '@/lib/admin/act';
import { num, str, uuidOk } from '@/lib/admin/util';
import { requireOffice } from '@/lib/auth/session';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

export interface BState { error?: string; ok?: boolean; info?: Record<string, unknown> }
const loc = (fd: FormData): Locale => { const v = fd.get('locale'); return typeof v === 'string' && isLocale(v) ? v : defaultLocale; };
const done = (locale: Locale, id: string): BState => { revalidatePath(`/${locale}/admin/bookings/${id}`); revalidatePath(`/${locale}/admin/bookings`); return { ok: true }; };

export async function editBookingAction(_: BState, fd: FormData): Promise<BState> {
  const locale = loc(fd); await requireOffice(locale, 'bookings.manage');
  const id = str(fd, 'id'); if (!uuidOk(id)) return { error: 'failed' };
  const p: Record<string, unknown> = {};
  for (const k of ['receiver_name', 'receiver_phone', 'receiver_address', 'receiver_city', 'receiver_village', 'receiver_district', 'receiver_landmark', 'receiver_police_station', 'special_instructions', 'notes', 'estimated_delivery_date']) p[k] = str(fd, k);
  for (const k of ['total_weight_kg', 'rate_per_kg', 'insurance', 'packing', 'additional_charges', 'discount', 'vat_percent']) { const v = num(fd, k); if (v !== null) p[k] = v; }
  const r = await callRpc('update_booking', { p_id: id, p });
  if (!r.ok) return { error: r.error };
  redirect(`/${locale}/admin/bookings/${id}`);
}

export async function statusAction(_: BState, fd: FormData): Promise<BState> {
  const locale = loc(fd); await requireOffice(locale, 'shipments.update');
  const id = str(fd, 'booking_id'); if (!uuidOk(id)) return { error: 'failed' };
  const ids = fd.getAll('box_ids').map(String).filter(uuidOk);
  const r = await callRpc('update_shipment_status', { p: { booking_id: id, state: str(fd, 'state'), note: str(fd, 'note'), box_ids: ids, is_public: fd.get('is_public') !== 'off' } });
  if (!r.ok) return { error: r.error };
  return done(locale, id);
}

export async function assignAgentAction(_: BState, fd: FormData): Promise<BState> {
  const locale = loc(fd); await requireOffice(locale, 'bookings.manage');
  const id = str(fd, 'booking_id'); if (!uuidOk(id)) return { error: 'failed' };
  const r = await callRpc('assign_agent', { p_booking: id, p_agent: str(fd, 'agent_id') || null, p_hub: str(fd, 'hub_id') || null });
  if (!r.ok) return { error: r.error };
  return done(locale, id);
}

export async function paymentAction(_: BState, fd: FormData): Promise<BState> {
  const locale = loc(fd);
  const refund = str(fd, 'kind') === 'refund';
  await requireOffice(locale, refund ? 'payments.refund' : 'payments.record');
  const id = str(fd, 'booking_id'); if (!uuidOk(id)) return { error: 'failed' };
  const amount = num(fd, 'amount'); if (!amount || amount <= 0) return { error: 'invalid_amount' };
  const r = await callRpc<Record<string, unknown>>(refund ? 'record_refund' : 'record_payment', { p: { booking_id: id, amount, method: str(fd, 'method') || 'cash', reference: str(fd, 'reference'), note: str(fd, 'note') } });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/${locale}/admin/payments`);
  return { ...done(locale, id), info: r.data };
}

export async function cancelAction(_: BState, fd: FormData): Promise<BState> {
  const locale = loc(fd); await requireOffice(locale, 'bookings.manage');
  const id = str(fd, 'booking_id'); if (!uuidOk(id)) return { error: 'failed' };
  const r = await callRpc('cancel_booking', { p_id: id, p_reason: str(fd, 'reason') });
  if (!r.ok) return { error: r.error };
  return done(locale, id);
}
