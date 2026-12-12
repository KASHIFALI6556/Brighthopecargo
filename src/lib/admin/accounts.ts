import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { writeAudit } from '@/lib/audit';

export type OfficeRole = 'super_admin' | 'manager' | 'staff';
export const USERNAME_RE = /^[a-z0-9_.-]{3,32}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export interface NewAccount { username: string; email: string; fullName: string; phone?: string; password: string; role: OfficeRole | 'agent' }

/** Password policy for accounts created by the office (the person must change it at first login anyway). */
export function passwordProblem(p: string): string | null {
  if (p.length < 8) return 'weak_password';
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return 'weak_password';
  return null;
}
export const randomPassword = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; let s = ''; const b = crypto.getRandomValues(new Uint8Array(12)); for (const x of b) s += a[x % a.length]; return `${s}7`; };

/** Create Auth user + profile. Service role is used only here, after the caller was authorised by the server action. */
export async function createAccount(actorId: string, a: NewAccount): Promise<{ id?: string; error?: string }> {
  if (!USERNAME_RE.test(a.username)) return { error: 'invalid_username' };
  if (!EMAIL_RE.test(a.email)) return { error: 'invalid_email' };
  if (a.fullName.length < 2) return { error: 'required' };
  const pw = passwordProblem(a.password); if (pw) return { error: pw };
  const db = createAdminClient();
  const { data: dup } = await db.from('profiles').select('id').or(`username.eq.${a.username},email.eq.${a.email.toLowerCase()}`).maybeSingle();
  if (dup) return { error: 'duplicate' };
  const { data: role } = await db.from('roles').select('id').eq('code', a.role).single(); if (!role) return { error: 'failed' };
  const created = await db.auth.admin.createUser({ email: a.email.toLowerCase(), password: a.password, email_confirm: true, user_metadata: { username: a.username, full_name: a.fullName } });
  if (created.error || !created.data.user) return { error: /password/i.test(created.error?.message ?? '') ? 'weak_password' : /registered|exists/i.test(created.error?.message ?? '') ? 'duplicate' : 'failed' };
  const id = created.data.user.id;
  const { error } = await db.from('profiles').update({ role_id: role.id, full_name: a.fullName, phone: a.phone || null, must_change_password: true, is_active: true }).eq('id', id);
  if (error) { await db.auth.admin.deleteUser(id); return { error: 'failed' }; }
  await writeAudit({ actorId, action: 'account.create', table: 'profiles', recordId: id, data: { username: a.username, role: a.role } });
  return { id };
}

export async function resetPassword(actorId: string, userId: string, password: string): Promise<string | null> {
  const pw = passwordProblem(password); if (pw) return pw;
  const db = createAdminClient();
  const r = await db.auth.admin.updateUserById(userId, { password }); if (r.error) return 'failed';
  await db.from('profiles').update({ must_change_password: true }).eq('id', userId);
  await writeAudit({ actorId, action: 'account.password_reset', table: 'profiles', recordId: userId });
  return null;
}

export async function setActive(actorId: string, userId: string, active: boolean): Promise<string | null> {
  const db = createAdminClient();
  const { error } = await db.from('profiles').update({ is_active: active }).eq('id', userId); if (error) return 'failed';
  await db.auth.admin.updateUserById(userId, { ban_duration: active ? 'none' : '876000h' });
  await writeAudit({ actorId, action: active ? 'account.activate' : 'account.deactivate', table: 'profiles', recordId: userId });
  return null;
}
