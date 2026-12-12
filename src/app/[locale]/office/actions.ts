'use server';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { loginSchema } from '@/lib/validation/schemas';
import { writeAudit } from '@/lib/audit';
import { clearLock, devPasscodeEnabled, setLocked } from '@/lib/auth/lock';
import { getSessionProfile } from '@/lib/auth/session';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';
import type { RoleCode } from '@/types';

export interface OfficeState { error?: string }
const localeOf = (v: FormDataEntryValue | null): Locale => (typeof v === 'string' && isLocale(v) ? v : defaultLocale);
const INVALID: OfficeState = { error: 'auth.invalidCredentials' };
const OFFICE: RoleCode[] = ['super_admin', 'manager', 'staff'];

async function logAttempt(e: { userId?: string | null; identifier: string; success: boolean; reason?: string }) {
  const h = headers();
  try {
    await createAdminClient().from('login_history').insert({
      user_id: e.userId ?? null, identifier: e.identifier.slice(0, 120), success: e.success, reason: e.reason ?? null,
      ip: h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null, user_agent: (h.get('user-agent') ?? '').slice(0, 250),
    });
  } catch (err) { console.error('login_history write failed', err); }
}

export async function officeLoginAction(_: OfficeState, formData: FormData): Promise<OfficeState> {
  const locale = localeOf(formData.get('locale'));
  if (!hasSupabaseEnv()) return { error: 'errors.setupMissing' };
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;
  const { identifier, password } = parsed.data;
  const admin = createAdminClient();
  const ident = identifier.toLowerCase();

  // Throttle: 8 failures per identifier in 15 minutes
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count } = await admin.from('login_history').select('id', { count: 'exact', head: true })
    .eq('identifier', ident).eq('success', false).gte('created_at', since);
  if ((count ?? 0) >= 8) return { error: 'a.login.tooMany' };

  let email = ident;
  if (!email.includes('@')) {
    const { data } = await admin.from('profiles').select('email').eq('username', email).maybeSingle();
    if (!data?.email) { await logAttempt({ identifier: ident, success: false, reason: 'unknown_user' }); return INVALID; }
    email = data.email;
  }

  const supabase = createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) { await logAttempt({ identifier: ident, success: false, reason: 'bad_password' }); return INVALID; }

  const { data: p } = await admin.from('profiles').select('is_active,must_change_password,roles(code)').eq('id', data.user.id).single();
  const rel = p?.roles as unknown as { code: RoleCode } | { code: RoleCode }[] | null;
  const role = (Array.isArray(rel) ? rel[0]?.code : rel?.code) as RoleCode | undefined;
  if (!p || !role || !p.is_active) { await supabase.auth.signOut(); await logAttempt({ userId: data.user.id, identifier: ident, success: false, reason: 'disabled' }); return { error: 'auth.accountDisabled' }; }
  if (!OFFICE.includes(role)) { await supabase.auth.signOut(); await logAttempt({ userId: data.user.id, identifier: ident, success: false, reason: 'not_office' }); return INVALID; }

  await logAttempt({ userId: data.user.id, identifier: ident, success: true });
  await admin.from('profiles').update({ last_login_at: new Date().toISOString() }).eq('id', data.user.id);
  await writeAudit({ actorId: data.user.id, actorRole: role, action: 'OFFICE_LOGIN', table: 'auth' });
  clearLock();
  if (p.must_change_password) redirect(`/${locale}/change-password`);
  redirect(`/${locale}/admin`);
}

export async function lockSystemAction(locale: Locale) {
  setLocked();
  redirect(`/${locale}/office/locked`);
}

export async function unlockAction(_: OfficeState, formData: FormData): Promise<OfficeState> {
  const locale = localeOf(formData.get('locale'));
  const secret = String(formData.get('password') ?? '');
  const profile = await getSessionProfile();
  if (!profile || !OFFICE.includes(profile.role)) redirect(`/${locale}/office`);

  // Development-only legacy passcode. Compiled out of behaviour in production (devPasscodeEnabled() is false).
  if (devPasscodeEnabled() && secret === '0000') { clearLock(); redirect(`/${locale}/admin`); }

  const email = profile.email;
  if (!email) return INVALID;
  const { error } = await createClient().auth.signInWithPassword({ email, password: secret });
  if (error) { await logAttempt({ userId: profile.id, identifier: profile.username ?? email, success: false, reason: 'unlock_failed' }); return INVALID; }
  clearLock();
  redirect(`/${locale}/admin`);
}

export async function officeSignOutAction(locale: Locale) {
  clearLock();
  await createClient().auth.signOut();
  redirect(`/${locale}/office`);
}
