'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAccount, resetPassword, setActive } from '@/lib/admin/accounts';
import { uuidOk } from '@/lib/admin/util';
import { writeAudit } from '@/lib/audit';
import { requireOffice } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

const s = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v.trim() : ''; };
const loc = (fd: FormData): Locale => { const v = s(fd, 'locale'); return isLocale(v) ? v : defaultLocale; };

async function isAgent(id: string) {
  if (!uuidOk(id)) return false;
  const { data } = await createAdminClient().from('agents').select('profile_id').eq('profile_id', id).maybeSingle(); return !!data;
}
const AGENT_PERMS = ['agent.status', 'agent.book', 'agent.manifest', 'agent.deliver', 'agent.payments', 'agent.notes'];
/** Profile extras: address + photo (service role, after the caller was authorised) and, for Super Admin only, the agent.* permission overrides. */
async function saveExtras(id: string, fd: FormData, superAdmin: boolean) {
  const db = createAdminClient();
  const patch: Record<string, unknown> = { address: s(fd, 'address').slice(0, 300) || null };
  const file = fd.get('avatar');
  if (file && typeof file !== 'string' && file.size > 0) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) return 'bad_file';
    const path = `${id}/avatar-${Date.now()}.${file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'}`;
    const up = await db.storage.from('avatars').upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: true });
    if (up.error) return 'upload_failed'; patch.avatar_path = path;
  }
  const r = await db.from('profiles').update(patch).eq('id', id); if (r.error) return 'failed';
  if (superAdmin && s(fd, 'perms_present') === '1') {
    const want = new Set(fd.getAll('perms').map(String).filter((x) => AGENT_PERMS.includes(x)));
    const { data: perms } = await db.from('permissions').select('id,code').in('code', AGENT_PERMS);
    const ids = (perms ?? []).map((x) => x.id);
    await db.from('user_permissions').delete().eq('user_id', id).in('permission_id', ids);
    const denied = (perms ?? []).filter((x) => !want.has(x.code)).map((x) => ({ user_id: id, permission_id: x.id, granted: false }));
    if (denied.length) { const ins = await db.from('user_permissions').insert(denied); if (ins.error) return 'failed'; }
  }
  return null;
}
async function saveAgentRow(id: string, fd: FormData) {
  const db = createAdminClient(); const commission = Number(s(fd, 'commission_rate') || 0);
  if (!(commission >= 0 && commission <= 100)) return 'invalid_amount';
  const dest = uuidOk(s(fd, 'destination_id')) ? s(fd, 'destination_id') : null; const all = fd.get('is_all_hubs') === 'on';
  const { error } = await db.from('agents').update({ company_name: s(fd, 'company_name') || null, destination_id: dest, commission_rate: commission, is_all_hubs: all }).eq('profile_id', id);
  if (error) return 'failed';
  await db.from('agent_hubs').delete().eq('agent_id', id);
  const hubs = all ? [] : fd.getAll('hub_ids').map(String).filter(uuidOk);
  if (hubs.length) { const r = await db.from('agent_hubs').insert(hubs.map((h) => ({ agent_id: id, hub_id: h }))); if (r.error) return 'failed'; }
  return null;
}

export async function createAgentAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'agents.manage'); const base = `/${locale}/admin/agents`;
  const username = s(fd, 'username').toLowerCase();
  const r = await createAccount(me.id, { username, email: s(fd, 'email'), fullName: s(fd, 'full_name'), phone: s(fd, 'phone'), password: s(fd, 'password'), role: 'agent' });
  if (r.error || !r.id) redirect(`${base}?err=${r.error ?? 'failed'}`);
  const db = createAdminClient();
  const code = `AG-${username.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)}`;
  const { error } = await db.from('agents').insert({ profile_id: r.id, agent_code: code });
  if (error) { await db.auth.admin.deleteUser(r.id); redirect(`${base}?err=${error.code === '23505' ? 'duplicate' : 'failed'}`); }
  const err = (await saveAgentRow(r.id, fd)) ?? (await saveExtras(r.id, fd, me.role === 'super_admin')); if (err) redirect(`${base}/${r.id}?err=${err}`);
  await writeAudit({ actorId: me.id, actorRole: me.role, action: 'agent.create', table: 'agents', recordId: r.id });
  revalidatePath(base); redirect(`${base}/${r.id}?ok=1`);
}

export async function updateAgentAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'agents.manage'); const id = s(fd, 'id'); const back = `/${locale}/admin/agents/${id}`;
  if (!(await isAgent(id))) redirect(`/${locale}/admin/agents?err=forbidden`);
  if (s(fd, 'full_name').length < 2) redirect(`${back}?err=required`);
  const db = createAdminClient();
  await db.from('profiles').update({ full_name: s(fd, 'full_name'), phone: s(fd, 'phone') || null }).eq('id', id);
  const before = await db.from('agent_hubs').select('hub_id').eq('agent_id', id);
  const err = (await saveAgentRow(id, fd)) ?? (await saveExtras(id, fd, me.role === 'super_admin')); if (err) redirect(`${back}?err=${err}`);
  const after = await db.from('agent_hubs').select('hub_id').eq('agent_id', id);
  await writeAudit({ actorId: me.id, actorRole: me.role, action: 'agent.update', table: 'agents', recordId: id, data: { hubs_before: (before.data ?? []).map((x) => x.hub_id), hubs_after: (after.data ?? []).map((x) => x.hub_id), all_hubs: fd.get('is_all_hubs') === 'on' } });
  revalidatePath(`/${locale}/admin/agents`); redirect(`${back}?ok=1`);
}

export async function agentPasswordAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'agents.manage'); const id = s(fd, 'id'); const back = `/${locale}/admin/agents/${id}`;
  if (!(await isAgent(id))) redirect(`/${locale}/admin/agents?err=forbidden`);
  const err = await resetPassword(me.id, id, s(fd, 'password')); redirect(`${back}?${err ? `err=${err}` : 'ok=1'}`);
}

export async function agentActiveAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'agents.manage'); const id = s(fd, 'id'); const back = `/${locale}/admin/agents/${id}`;
  if (!(await isAgent(id))) redirect(`/${locale}/admin/agents?err=forbidden`);
  const err = await setActive(me.id, id, s(fd, 'active') === '1'); revalidatePath(`/${locale}/admin/agents`); redirect(`${back}?${err ? `err=${err}` : 'ok=1'}`);
}

/** Office -> agent message (DB function checks agents.manage). */
export async function adminMessageAgentAction(fd: FormData) {
  const locale = loc(fd); await requireOffice(locale, 'agents.manage'); const id = s(fd, 'id'); const back = `/${locale}/admin/agents/${id}`;
  if (!(await isAgent(id))) redirect(`/${locale}/admin/agents?err=forbidden`);
  const body = s(fd, 'body'); if (!body || body.length > 2000) redirect(`${back}?err=required`);
  const { data, error } = await (await import('@/lib/supabase/server')).createClient().rpc('send_agent_message', { p: { agent_id: id, subject: s(fd, 'subject').slice(0, 120), body } });
  void data; redirect(`${back}?${error ? 'err=failed' : 'ok=1'}#messages`);
}
