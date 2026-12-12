'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireOffice } from '@/lib/auth/session';
import { callRpc } from '@/lib/admin/act';
import { createClient } from '@/lib/supabase/server';
import { uuidOk } from '@/lib/admin/util';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

const s = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v.trim() : ''; };
/** Move a shipment to another hub and/or agent (assign_agent checks bookings.manage; this page is Super Admin only). */
export async function reassignShipmentAction(fd: FormData) {
  const lv = s(fd, 'locale'); const L: Locale = isLocale(lv) ? lv : defaultLocale; const me = await requireOffice(L);
  const back = `/${L}/admin/all-hubs?hub=${encodeURIComponent(s(fd, 'back'))}`;
  if (me.role !== 'super_admin') redirect(`/${L}/admin?denied=1`);
  const sno = s(fd, 'sno'); const hub = s(fd, 'hub_id'); const agent = s(fd, 'agent_id');
  if (!sno || !uuidOk(hub) || (agent && !uuidOk(agent))) redirect(`${back}&err=invalid`);
  const { data: b } = await createClient().from('bookings').select('id').eq('booking_number', sno).maybeSingle();
  if (!b) redirect(`${back}&err=not_found`);
  const r = await callRpc('assign_agent', { p_booking: b.id, p_agent: agent || null, p_hub: hub });
  revalidatePath(`/${L}/admin/all-hubs`); redirect(`${back}&${r.ok ? 'ok=1' : `err=${r.error}`}`);
}
