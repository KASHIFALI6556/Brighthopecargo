'use server';
import { revalidatePath } from 'next/cache';
import { callRpc } from '@/lib/admin/act';
import { str, uuidOk } from '@/lib/admin/util';
import { requireOffice } from '@/lib/auth/session';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

export interface SState { error?: string; ok?: boolean; updated?: number; failed?: { sno: string; error: string }[] }
export async function bulkStatusAction(_: SState, fd: FormData): Promise<SState> {
  const lv = fd.get('locale'); const locale: Locale = typeof lv === 'string' && isLocale(lv) ? lv : defaultLocale;
  await requireOffice(locale, 'shipments.update');
  const ids = fd.getAll('ids').map(String).filter(uuidOk);
  if (ids.length === 0) return { error: 'none_selected' };
  if (ids.length > 100) return { error: 'too_many' };
  const state = str(fd, 'state'); const note = str(fd, 'note');
  let updated = 0; const failed: { sno: string; error: string }[] = [];
  for (const id of ids) {
    const r = await callRpc('update_shipment_status', { p: { booking_id: id, state, note, is_public: true } });
    if (r.ok) updated++; else failed.push({ sno: id.slice(0, 8), error: r.error ?? 'failed' });
  }
  revalidatePath(`/${locale}/admin/shipments`); revalidatePath(`/${locale}/admin/bookings`);
  return { ok: failed.length === 0, updated, failed };
}
