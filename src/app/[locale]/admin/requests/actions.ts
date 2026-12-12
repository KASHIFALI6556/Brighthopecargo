'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { callRpc } from '@/lib/admin/act';
import { num, str, uuidOk } from '@/lib/admin/util';
import { requireOffice } from '@/lib/auth/session';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

export interface ActState { error?: string; ok?: boolean; result?: Record<string, unknown> }
const loc = (fd: FormData): Locale => { const v = fd.get('locale'); return typeof v === 'string' && isLocale(v) ? v : defaultLocale; };

export async function setStatusAction(_: ActState, fd: FormData): Promise<ActState> {
  const locale = loc(fd); await requireOffice(locale, 'requests.approve');
  const id = str(fd, 'id'); if (!uuidOk(id)) return { error: 'failed' };
  const r = await callRpc('set_request_status', { p_id: id, p_status: str(fd, 'status'), p_reason: str(fd, 'reason') || null });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/${locale}/admin/requests`);
  return { ok: true };
}

export async function editRequestAction(_: ActState, fd: FormData): Promise<ActState> {
  const locale = loc(fd); await requireOffice(locale, 'requests.approve');
  const id = str(fd, 'id'); if (!uuidOk(id)) return { error: 'failed' };
  const patch: Record<string, unknown> = {};
  for (const k of ['sender_name', 'sender_phone', 'sender_cpr', 'sender_address', 'sender_email', 'receiver_name', 'receiver_phone', 'receiver_address',
    'receiver_city', 'receiver_village', 'receiver_district', 'receiver_landmark', 'receiver_police_station', 'special_instructions', 'admin_note']) patch[k] = str(fd, k);
  const boxes = num(fd, 'box_count'); const w = num(fd, 'total_weight_kg');
  if (boxes !== null) patch.box_count = boxes; if (w !== null) patch.total_weight_kg = w;
  const r = await callRpc('update_request', { p_id: id, p: patch });
  if (!r.ok) return { error: r.error };
  redirect(`/${locale}/admin/requests/${id}`);
}

export async function convertAction(_: ActState, fd: FormData): Promise<ActState> {
  const locale = loc(fd); await requireOffice(locale, 'requests.approve');
  const id = str(fd, 'request_id'); if (!uuidOk(id)) return { error: 'failed' };
  const r = await callRpc<Record<string, unknown>>('convert_request_to_booking', { p: {
    request_id: id, rate_per_kg: num(fd, 'rate_per_kg') ?? 0, insurance: num(fd, 'insurance') ?? 0, packing: num(fd, 'packing') ?? 0,
    additional_charges: num(fd, 'additional_charges') ?? 0, discount: num(fd, 'discount') ?? 0, vat_percent: num(fd, 'vat_percent') ?? 0,
    amount_received: num(fd, 'amount_received') ?? 0, payment_method: str(fd, 'payment_method') || 'cash',
    agent_id: str(fd, 'agent_id') || null, hub_id: str(fd, 'hub_id') || null, notes: str(fd, 'notes'),
    box_count: num(fd, 'box_count'), total_weight_kg: num(fd, 'total_weight_kg'), estimated_delivery_date: str(fd, 'estimated_delivery_date') || null,
  } });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/${locale}/admin`);
  return { ok: true, result: r.data };
}
