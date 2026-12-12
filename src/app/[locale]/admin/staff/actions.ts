'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createAccount, resetPassword, setActive, USERNAME_RE, type OfficeRole } from '@/lib/admin/accounts';
import { uuidOk } from '@/lib/admin/util';
import { writeAudit } from '@/lib/audit';
import { requireOffice } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';

const s = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v.trim() : ''; };
const loc = (fd: FormData): Locale => { const v = s(fd, 'locale'); return isLocale(v) ? v : defaultLocale; };
const ROLES: OfficeRole[] = ['super_admin', 'manager', 'staff'];

/** Managers may manage plain staff; creating or changing managers / super admins is for Super Admins only. */
async function target(id: string, actorRole: string) {
  const db = createAdminClient();
  const { data } = await db.from('profiles').select('id,is_active,role:roles(code)').eq('id', id).maybeSingle();
  const role = (Array.isArray(data?.role) ? data?.role[0] : data?.role)?.code as string | undefined;
  if (!data || !role || !ROLES.includes(role as OfficeRole)) return null;
  if (actorRole !== 'super_admin' && role !== 'staff') return null;
  return { id: data.id as string, role };
}
async function otherActiveSuperAdmins(excl: string) {
  const db = createAdminClient();
  const { data: r } = await db.from('roles').select('id').eq('code', 'super_admin').single();
  const { count } = await db.from('profiles').select('id', { count: 'exact', head: true }).eq('role_id', r?.id ?? '').eq('is_active', true).neq('id', excl);
  return count ?? 0;
}

export async function createStaffAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'staff.manage'); const base = `/${locale}/admin/staff`;
  const role = s(fd, 'role') as OfficeRole; if (!ROLES.includes(role) || (role !== 'staff' && me.role !== 'super_admin')) redirect(`${base}?err=forbidden`);
  const r = await createAccount(me.id, { username: s(fd, 'username').toLowerCase(), email: s(fd, 'email'), fullName: s(fd, 'full_name'), phone: s(fd, 'phone'), password: s(fd, 'password'), role });
  if (r.error || !r.id) redirect(`${base}?err=${r.error ?? 'failed'}`);
  await createAdminClient().from('staff').upsert({ profile_id: r.id, employee_code: `EMP-${s(fd, 'username').toUpperCase()}`, job_title: s(fd, 'job_title') || null }, { onConflict: 'profile_id' });
  revalidatePath(base); redirect(`${base}/${r.id}?ok=1`);
}

export async function updateStaffAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'staff.manage'); const id = s(fd, 'id'); const back = `/${locale}/admin/staff/${id}`;
  const tg = uuidOk(id) ? await target(id, me.role) : null; if (!tg) redirect(`/${locale}/admin/staff?err=forbidden`);
  const db = createAdminClient(); const upd: Record<string, unknown> = { full_name: s(fd, 'full_name'), phone: s(fd, 'phone') || null };
  if ((upd.full_name as string).length < 2) redirect(`${back}?err=required`);
  const role = s(fd, 'role') as OfficeRole;
  if (role && role !== tg.role) {
    if (me.role !== 'super_admin' || !ROLES.includes(role)) redirect(`${back}?err=forbidden`);
    if (tg.role === 'super_admin' && (await otherActiveSuperAdmins(id)) === 0) redirect(`${back}?err=last_super_admin`);
    const { data: rr } = await db.from('roles').select('id').eq('code', role).single(); upd.role_id = rr?.id;
  }
  const { error } = await db.from('profiles').update(upd).eq('id', id); if (error) redirect(`${back}?err=failed`);
  await db.from('staff').update({ job_title: s(fd, 'job_title') || null }).eq('profile_id', id);
  await writeAudit({ actorId: me.id, action: 'staff.update', table: 'profiles', recordId: id, data: { role } });
  revalidatePath(`/${locale}/admin/staff`); redirect(`${back}?ok=1`);
}

export async function staffPasswordAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'staff.manage'); const id = s(fd, 'id'); const back = `/${locale}/admin/staff/${id}`;
  const tg = uuidOk(id) ? await target(id, me.role) : null; if (!tg) redirect(`/${locale}/admin/staff?err=forbidden`);
  const err = await resetPassword(me.id, id, s(fd, 'password')); redirect(`${back}?${err ? `err=${err}` : 'ok=1'}`);
}

export async function staffActiveAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'staff.manage'); const id = s(fd, 'id'); const back = `/${locale}/admin/staff/${id}`;
  const tg = uuidOk(id) ? await target(id, me.role) : null; if (!tg) redirect(`/${locale}/admin/staff?err=forbidden`);
  const active = s(fd, 'active') === '1';
  if (!active && id === me.id) redirect(`${back}?err=cannot_self`);
  if (!active && tg.role === 'super_admin' && (await otherActiveSuperAdmins(id)) === 0) redirect(`${back}?err=last_super_admin`);
  const err = await setActive(me.id, id, active); revalidatePath(`/${locale}/admin/staff`); redirect(`${back}?${err ? `err=${err}` : 'ok=1'}`);
}

/** Per-user permission overrides. Super Admin only (matches the user_permissions RLS policy). */
export async function permissionsAction(fd: FormData) {
  const locale = loc(fd); const me = await requireOffice(locale, 'staff.manage'); const id = s(fd, 'id'); const back = `/${locale}/admin/staff/${id}`;
  if (me.role !== 'super_admin') redirect(`${back}?err=forbidden`);
  const tg = uuidOk(id) ? await target(id, me.role) : null; if (!tg || tg.role === 'super_admin') redirect(`${back}?err=forbidden`);
  const db = createAdminClient(); const { data: perms } = await db.from('permissions').select('id,code');
  const rows: { user_id: string; permission_id: string; granted: boolean }[] = [];
  for (const p of perms ?? []) { const v = s(fd, `p:${p.code}`); if (v === 'allow') rows.push({ user_id: id, permission_id: p.id, granted: true }); else if (v === 'deny') rows.push({ user_id: id, permission_id: p.id, granted: false }); }
  await db.from('user_permissions').delete().eq('user_id', id);
  if (rows.length) { const { error } = await db.from('user_permissions').insert(rows); if (error) redirect(`${back}?err=failed`); }
  await writeAudit({ actorId: me.id, action: 'staff.permissions', table: 'user_permissions', recordId: id, data: { overrides: rows.length } });
  redirect(`${back}?ok=1`);
}
void USERNAME_RE;
