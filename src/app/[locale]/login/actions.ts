'use server';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { changePasswordSchema, emailSchema, loginSchema } from '@/lib/validation/schemas';
import { portalHome } from '@/lib/auth/permissions';
import { writeAudit } from '@/lib/audit';
import { rateLimit } from '@/lib/rate-limit';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';
import { safeNextPath } from '@/lib/utils';
import type { RoleCode } from '@/types';

export interface FormState { error?: string; success?: string }
const localeOf = (v: FormDataEntryValue | null): Locale => (typeof v === 'string' && isLocale(v) ? v : defaultLocale);
const INVALID: FormState = { error: 'auth.invalidCredentials' };

export async function loginAction(_: FormState, formData: FormData): Promise<FormState> {
  const locale = localeOf(formData.get('locale'));
  if (!hasSupabaseEnv()) return { error: 'errors.setupMissing' };
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;

  const { identifier, password, next } = parsed.data;
  let email = identifier.toLowerCase();

  // Brute-force protection: durable per-identifier lockout (login_history) + per-IP burst limit.
  const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  if (!rateLimit(`login:${ip ?? 'unknown'}`, 30, 15 * 60_000)) return { error: 'a.login.tooMany' };
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count: failures } = await createAdminClient().from('login_history').select('id', { count: 'exact', head: true }).eq('identifier', email).eq('success', false).gte('created_at', since);
  if ((failures ?? 0) >= 8) return { error: 'a.login.tooMany' };
  const note = (success: boolean, reason?: string, userId?: string) => createAdminClient().from('login_history')
    .insert({ user_id: userId ?? null, identifier: email.slice(0, 120), success, reason: reason ?? null, ip, user_agent: (headers().get('user-agent') ?? '').slice(0, 250) }).then(() => undefined, () => undefined);

  // Username -> email lookup happens server-side only (service role); the browser never sees it.
  if (!email.includes('@')) {
    const { data } = await createAdminClient().from('profiles').select('email').eq('username', email).maybeSingle();
    if (!data?.email) { await note(false, 'unknown_user'); return INVALID; }           // same message as a wrong password: no user enumeration
    email = data.email;
  }

  const supabase = createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) { await note(false, 'bad_password'); return INVALID; }
  await note(true, undefined, data.user.id);

  const admin = createAdminClient();
  const { data: profile } = await admin.from('profiles').select('is_active,must_change_password,roles(code)').eq('id', data.user.id).single();
  const roleRel = profile?.roles as unknown as { code: RoleCode } | { code: RoleCode }[] | null;
  const role = (Array.isArray(roleRel) ? roleRel[0]?.code : roleRel?.code) as RoleCode | undefined;
  if (!profile || !role || !profile.is_active) {
    await supabase.auth.signOut();
    return { error: 'auth.accountDisabled' };
  }

  await admin.from('profiles').update({ last_login_at: new Date().toISOString() }).eq('id', data.user.id);
  await writeAudit({ actorId: data.user.id, actorRole: role, action: 'LOGIN', table: 'auth', data: { ip } });

  if (profile.must_change_password) redirect(`/${locale}/change-password`);
  redirect(`/${locale}${safeNextPath(next?.replace(/^\/(en|ur|ar)(?=\/|$)/, ''), portalHome(role))}`);
}

export async function signOutAction(locale: Locale) {
  await createClient().auth.signOut();
  redirect(`/${locale}/login`);
}

export async function forgotPasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const locale = localeOf(formData.get('locale'));
  const parsed = emailSchema.safeParse(Object.fromEntries(formData));
  const fip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  if (!rateLimit(`forgot:${fip}`, 5, 15 * 60_000)) return { success: 'auth.linkSent' };   // silently drop floods; same answer, no enumeration
  if (parsed.success && hasSupabaseEnv()) {
    const site = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
    await createClient().auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${site}/auth/callback?next=${encodeURIComponent(`/${locale}/reset-password`)}`,
    });
  }
  return { success: 'auth.linkSent' };          // identical response whether or not the account exists
}

export async function changePasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const locale = localeOf(formData.get('locale'));
  const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const mismatch = parsed.error.issues.some((i) => i.message === 'mismatch');
    return { error: mismatch ? 'auth.passwordMismatch' : 'auth.passwordWeak' };
  }
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'auth.sessionExpired' };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: /same|weak|short/i.test(error.message) ? 'auth.passwordWeak' : 'common.somethingWrong' };

  // Only the server (service role) may clear the forced-change flag; the DB guard blocks users from doing it themselves.
  const admin = createAdminClient();
  await admin.from('profiles').update({ must_change_password: false }).eq('id', user.id);
  const { data: p } = await admin.from('profiles').select('roles(code)').eq('id', user.id).single();
  const rel = p?.roles as unknown as { code: RoleCode } | { code: RoleCode }[] | null;
  const role = (Array.isArray(rel) ? rel[0]?.code : rel?.code) ?? 'customer';
  await writeAudit({ actorId: user.id, actorRole: role, action: 'PASSWORD_CHANGED', table: 'auth' });
  redirect(`/${locale}${portalHome(role as RoleCode)}`);
}
