'use server';
import { redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { loginSchema } from '@/lib/validation/schemas';
import { writeAudit } from '@/lib/audit';
import { defaultLocale, isLocale, type Locale } from '@/lib/i18n/config';
import type { RoleCode } from '@/types';

export interface AgentLoginState { error?: string }
const localeOf = (v: FormDataEntryValue | null): Locale => (typeof v === 'string' && isLocale(v) ? v : defaultLocale);
const INVALID: AgentLoginState = { error: 'auth.invalidCredentials' };

async function logAttempt(e: { userId?: string | null; identifier: string; success: boolean; reason?: string }) {
  const h = headers();
  try {
    await createAdminClient().from('login_history').insert({
      user_id: e.userId ?? null, identifier: e.identifier.slice(0, 120), success: e.success, reason: e.reason ?? null,
      ip: h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null, user_agent: (h.get('user-agent') ?? '').slice(0, 250),
    });
  } catch (err) { console.error('login_history write failed', err); }
}

/** Agent sign-in. Same protections as the office login: throttle, inactive/disabled accounts, role check, audit. */
export async function agentLoginAction(_: AgentLoginState, formData: FormData): Promise<AgentLoginState> {
  const locale = localeOf(formData.get('locale'));
  if (!hasSupabaseEnv()) return { error: 'errors.setupMissing' };
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return INVALID;
  const { identifier, password } = parsed.data;
  const admin = createAdminClient();
  const ident = identifier.toLowerCase();

  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count } = await admin.from('login_history').select('id', { count: 'exact', head: true }).eq('identifier', ident).eq('success', false).gte('created_at', since);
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
  if (role !== 'agent') { await supabase.auth.signOut(); await logAttempt({ userId: data.user.id, identifier: ident, success: false, reason: 'not_agent' }); return INVALID; }

  await logAttempt({ userId: data.user.id, identifier: ident, success: true });
  await admin.from('profiles').update({ last_login_at: new Date().toISOString() }).eq('id', data.user.id);
  await writeAudit({ actorId: data.user.id, actorRole: role, action: 'AGENT_LOGIN', table: 'auth' });
  if (p.must_change_password) redirect(`/${locale}/change-password`);
  redirect(`/${locale}/agent`);
}

export async function agentSignOutAction(locale: Locale) {
  const sb = createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (user) await writeAudit({ actorId: user.id, actorRole: 'agent', action: 'AGENT_LOGOUT', table: 'auth' });
  await sb.auth.signOut();
  redirect(`/${locale}/agent-login`);
}
