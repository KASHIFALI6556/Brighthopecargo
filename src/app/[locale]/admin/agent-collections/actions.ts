'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireOffice } from '@/lib/auth/session';
import { callRpc } from '@/lib/admin/act';
import { uuidOk } from '@/lib/admin/util';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

const s = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v.trim() : ''; };
/** Verify (creates the real payment + receipt) or reject an agent's collection. The DB functions require payments.verify (+ payments.record to verify). */
export async function reviewCollectionAction(fd: FormData) {
  const lv = s(fd, 'locale'); const L: Locale = isLocale(lv) ? lv : defaultLocale; await requireOffice(L, 'payments.verify');
  const id = s(fd, 'id'); const back = `/${L}/admin/agent-collections`;
  if (!uuidOk(id)) redirect(`${back}?err=invalid`);
  const r = s(fd, 'decision') === 'reject'
    ? await callRpc('reject_agent_collection', { p_id: id, p_note: s(fd, 'note').slice(0, 300) })
    : await callRpc('verify_agent_collection', { p: { id, note: s(fd, 'note').slice(0, 300) } });
  revalidatePath(back); redirect(`${back}?${r.ok ? 'ok=1' : `err=${r.error}`}`);
}
