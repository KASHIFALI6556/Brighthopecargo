'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAgent } from '@/lib/agent/session';
import { saveAgentImage, saveDataUrlPng } from '@/lib/agent/upload';
import { callRpc } from '@/lib/admin/act';
import { str, uuidOk } from '@/lib/admin/util';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

export interface AState { error?: string; ok?: boolean; ref?: string }
const loc = (fd: FormData): Locale => { const v = fd.get('locale'); return typeof v === 'string' && isLocale(v) ? v : defaultLocale; };
// Every action: (1) server-side agent gate, (2) validate input, (3) call a SECURITY DEFINER function that re-checks permission + hub in the database.
const STATES = ['received_at_hub', 'processing', 'packed', 'dispatched', 'in_transit', 'arrived_at_hub', 'customs_clearance', 'out_for_delivery', 'on_hold'];
const CATS = ['shipment_received', 'packaging_issue', 'address_issue', 'delay', 'customer_unavailable', 'customs_issue', 'other'];
const METHODS = ['cash', 'bank_transfer', 'online', 'cheque', 'card', 'other'];

export async function statusAction(_: AState, fd: FormData): Promise<AState> {
  const L = loc(fd); const agent = await requireAgent(L, 'agent.status');
  const id = str(fd, 'booking_id'); const state = str(fd, 'state');
  if (!uuidOk(id) || !STATES.includes(state)) return { error: 'invalid_state' };
  const boxes = fd.getAll('box_ids').map(String).filter(uuidOk);
  const up = await saveAgentImage(agent.id, 'status', fd.get('photo')); if (up.error) return { error: up.error };
  const r = await callRpc('update_shipment_status', { p: { booking_id: id, state, note: str(fd, 'note').slice(0, 300), is_public: true, box_ids: boxes, photo_path: up.path ?? null } });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/${L}/agent/shipments/${id}`); revalidatePath(`/${L}/agent`);
  return { ok: true };
}

export async function noteAction(_: AState, fd: FormData): Promise<AState> {
  const L = loc(fd); await requireAgent(L, 'agent.notes');
  const id = str(fd, 'booking_id'); const category = str(fd, 'category'); const note = str(fd, 'note');
  if (!uuidOk(id) || !CATS.includes(category)) return { error: 'invalid' };
  if (note.length < 2 || note.length > 1000) return { error: 'required' };
  const r = await callRpc('add_hub_note', { p: { booking_id: id, category, note } });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/${L}/agent/shipments/${id}`); return { ok: true };
}

export async function collectionAction(_: AState, fd: FormData): Promise<AState> {
  const L = loc(fd); await requireAgent(L, 'agent.payments');
  const id = str(fd, 'booking_id'); const method = str(fd, 'method'); const amount = Number(str(fd, 'amount'));
  if (!uuidOk(id) || !METHODS.includes(method)) return { error: 'invalid' };
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return { error: 'invalid_amount' };
  const r = await callRpc('agent_record_collection', { p: { booking_id: id, amount, method, reference: str(fd, 'reference').slice(0, 100), note: str(fd, 'note').slice(0, 300) } });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/${L}/agent/shipments/${id}`); revalidatePath(`/${L}/agent/payments`); return { ok: true };
}

export async function deliveryAction(_: AState, fd: FormData): Promise<AState> {
  const L = loc(fd); const agent = await requireAgent(L, 'agent.deliver');
  const id = str(fd, 'booking_id'); if (!uuidOk(id)) return { error: 'invalid' };
  const name = str(fd, 'receiver_name'); if (name.length < 2) return { error: 'receiver_required' };
  const when = str(fd, 'delivered_at');
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when) ? `${when}:00+03:00` : '';      // entered in Bahrain time
  const photo = await saveAgentImage(agent.id, 'delivery', fd.get('photo')); if (photo.error) return { error: photo.error };
  const sig = await saveDataUrlPng(agent.id, 'signature', str(fd, 'signature')); if (sig.error) return { error: sig.error };
  const r = await callRpc('record_delivery', { p: { booking_id: id, receiver_name: name, receiver_phone: str(fd, 'receiver_phone').slice(0, 30), remarks: str(fd, 'remarks').slice(0, 500), delivered_at: iso, photo_path: photo.path ?? null, signature_path: sig.path ?? null } });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/${L}/agent/deliveries`); revalidatePath(`/${L}/agent/shipments/${id}`); revalidatePath(`/${L}/agent`);
  return { ok: true, ref: (r.data as { proof_number?: string } | undefined)?.proof_number };
}

function parseItems(text: string) {
  return text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 50).map((l) => {
    const m = /^(.*?)(?:\s*[x×*]\s*(\d{1,4}))?$/i.exec(l);
    return { name: (m?.[1] || l).slice(0, 120), quantity: Number(m?.[2] ?? 1) || 1 };
  });
}
export async function fieldBookingAction(_: AState, fd: FormData): Promise<AState> {
  const L = loc(fd); const agent = await requireAgent(L, 'agent.book');
  const hub = str(fd, 'hub_id'); if (hub && !uuidOk(hub)) return { error: 'invalid' };
  const files = fd.getAll('photos').filter((f): f is File => typeof f !== 'string' && f.size > 0).slice(0, 5);
  const attachments: string[] = [];
  for (const f of files) { const u = await saveAgentImage(agent.id, 'booking', f); if (u.error) return { error: u.error }; if (u.path) attachments.push(u.path); }
  const boxes = Number(str(fd, 'boxes')); const weight = Number(str(fd, 'weight_kg'));
  const r = await callRpc<{ reference: string }>('agent_submit_request', { p: {
    hub_id: hub || null,
    sender: { name: str(fd, 'sender_name'), phone: str(fd, 'sender_phone'), cpr: str(fd, 'sender_cpr'), address: str(fd, 'sender_address') },
    receiver: { name: str(fd, 'receiver_name'), phone: str(fd, 'receiver_phone'), address: str(fd, 'receiver_address') },
    shipment: { destination_code: str(fd, 'country'), city: str(fd, 'city'), boxes, weight_kg: weight, shipping_mode: str(fd, 'shipping_mode') },
    items: parseItems(str(fd, 'items')), notes: str(fd, 'notes'), attachments,
  } });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/${L}/agent/field-booking`);
  return { ok: true, ref: r.data?.reference };
}

export async function createManifestAction(fd: FormData) {
  const L = loc(fd); await requireAgent(L, 'agent.manifest');
  const hub = str(fd, 'hub_id'); const dest = str(fd, 'destination_hub_id');
  const r = await callRpc<{ id: string }>('create_manifest', { p: { hub_id: uuidOk(hub) ? hub : null, destination_hub_id: uuidOk(dest) ? dest : null, transport_mode: str(fd, 'transport_mode') || null, transport_reference: str(fd, 'transport_reference').slice(0, 80), notes: str(fd, 'notes').slice(0, 300) } });
  if (!r.ok || !r.data?.id) redirect(`/${L}/agent/manifests?err=${r.error ?? 'failed'}`);
  redirect(`/${L}/agent/manifests/${r.data.id}`);
}
async function manifestOp(fd: FormData, fn: () => Promise<{ ok: boolean; error?: string }>, id: string, L: Locale) {
  const r = await fn(); revalidatePath(`/${L}/agent/manifests/${id}`);
  redirect(`/${L}/agent/manifests/${id}${r.ok ? '?ok=1' : `?err=${r.error ?? 'failed'}`}`);
}
export async function manifestAddAction(fd: FormData) {
  const L = loc(fd); await requireAgent(L, 'agent.manifest'); const id = str(fd, 'manifest_id'); if (!uuidOk(id)) redirect(`/${L}/agent/manifests`);
  const ids = fd.getAll('box_ids').map(String).filter(uuidOk); if (!ids.length) redirect(`/${L}/agent/manifests/${id}?err=none_selected`);
  await manifestOp(fd, () => callRpc('manifest_add_boxes', { p_manifest: id, p_boxes: ids }), id, L);
}
export async function manifestRemoveAction(fd: FormData) {
  const L = loc(fd); await requireAgent(L, 'agent.manifest'); const id = str(fd, 'manifest_id'); const box = str(fd, 'box_id'); if (!uuidOk(id) || !uuidOk(box)) redirect(`/${L}/agent/manifests`);
  await manifestOp(fd, () => callRpc('manifest_remove_box', { p_manifest: id, p_box: box }), id, L);
}
export async function manifestDispatchAction(fd: FormData) {
  const L = loc(fd); await requireAgent(L, 'agent.manifest'); const id = str(fd, 'manifest_id'); if (!uuidOk(id)) redirect(`/${L}/agent/manifests`);
  await manifestOp(fd, () => callRpc('manifest_dispatch', { p_manifest: id }), id, L);
}
export async function manifestDeleteAction(fd: FormData) {
  const L = loc(fd); await requireAgent(L, 'agent.manifest'); const id = str(fd, 'manifest_id'); if (!uuidOk(id)) redirect(`/${L}/agent/manifests`);
  const r = await callRpc('manifest_delete', { p_manifest: id });
  redirect(`/${L}/agent/manifests${r.ok ? '?ok=1' : `?err=${r.error ?? 'failed'}`}`);
}

export async function messageAction(_: AState, fd: FormData): Promise<AState> {
  const L = loc(fd); await requireAgent(L);
  const body = str(fd, 'body'); if (body.length < 1 || body.length > 2000) return { error: 'required' };
  const booking = str(fd, 'booking_id');
  const r = await callRpc('send_agent_message', { p: { subject: str(fd, 'subject').slice(0, 120), body, booking_id: uuidOk(booking) ? booking : null } });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/${L}/agent/messages`); return { ok: true };
}
export async function markMessagesReadAction(fd: FormData) {
  const L = loc(fd); await requireAgent(L); await createClient().rpc('mark_messages_read', { p_agent: null });
  revalidatePath(`/${L}/agent/messages`); redirect(`/${L}/agent/messages`);
}
export async function markNotificationsReadAction(fd: FormData) {
  const L = loc(fd); await requireAgent(L);
  await createClient().from('notifications').update({ is_read: true, read_at: new Date().toISOString() }).eq('is_read', false);
  revalidatePath(`/${L}/agent/notifications`); redirect(`/${L}/agent/notifications`);
}

/** Own profile only: harmless fields. Role, username, email, active flag and hub assignment are Super-Admin-only (DB trigger enforces it too). */
export async function profileAction(_: AState, fd: FormData): Promise<AState> {
  const L = loc(fd); const agent = await requireAgent(L);
  const name = str(fd, 'full_name'); const phone = str(fd, 'phone'); const address = str(fd, 'address');
  if (name.length < 2 || name.length > 100) return { error: 'required' };
  if (phone && !/^\+?[0-9 ()-]{6,20}$/.test(phone)) return { error: 'invalid_phone' };
  const patch: Record<string, unknown> = { full_name: name, phone: phone || null, address: address.slice(0, 300) || null };
  const file = fd.get('avatar');
  if (file && typeof file !== 'string' && file.size > 0) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) return { error: 'bad_file' };
    const path = `${agent.id}/avatar-${Date.now()}.${file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'}`;
    const { error } = await createAdminClient().storage.from('avatars').upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: true });
    if (error) return { error: 'upload_failed' };
    patch.avatar_path = path;
  }
  const { error } = await createClient().from('profiles').update(patch).eq('id', agent.id);
  if (error) return { error: 'failed' };
  revalidatePath(`/${L}/agent/profile`); return { ok: true };
}
