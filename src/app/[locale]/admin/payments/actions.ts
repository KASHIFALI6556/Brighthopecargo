'use server';
import { revalidatePath } from 'next/cache';
import { callRpc } from '@/lib/admin/act';
import { num, str, uuidOk } from '@/lib/admin/util';
import { requireOffice } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

export interface PState { error?: string; ok?: boolean }
const loc = (fd: FormData): Locale => { const v = fd.get('locale'); return typeof v === 'string' && isLocale(v) ? v : defaultLocale; };

export async function verifyProofAction(_: PState, fd: FormData): Promise<PState> {
  const locale = loc(fd); await requireOffice(locale, 'payments.verify');
  const id = str(fd, 'id'); if (!uuidOk(id)) return { error: 'failed' };
  const sno = str(fd, 'sno').toUpperCase();
  const sb = createClient();
  if (sno) {
    const { data: b } = await sb.from('bookings').select('id').or(`booking_number.eq.${sno.replace(/[^A-Z0-9-]/g, '')},tracking_number.eq.${sno.replace(/[^A-Z0-9-]/g, '')}`).maybeSingle();
    if (!b) return { error: 'booking_not_found' };
    const l = await callRpc('link_proof_to_booking', { p_submission: id, p_booking: b.id });
    if (!l.ok) return { error: l.error };
  }
  const r = await callRpc('verify_payment_proof', { p: { submission_id: id, amount: num(fd, 'amount'), method: str(fd, 'method') || 'bank_transfer', note: str(fd, 'note') } });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/${locale}/admin/payment-proofs`); revalidatePath(`/${locale}/admin/payments`);
  return { ok: true };
}

export async function rejectProofAction(_: PState, fd: FormData): Promise<PState> {
  const locale = loc(fd); await requireOffice(locale, 'payments.verify');
  const id = str(fd, 'id'); if (!uuidOk(id)) return { error: 'failed' };
  const r = await callRpc('reject_payment_proof', { p_submission: id, p_note: str(fd, 'note') });
  if (!r.ok) return { error: r.error };
  revalidatePath(`/${locale}/admin/payment-proofs`);
  return { ok: true };
}
