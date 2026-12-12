import 'server-only';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { RoleCode, SessionProfile } from '@/types';
import type { Locale } from '@/lib/i18n/config';
import { portalHome } from './permissions';

/** Validated against Supabase Auth (getUser), never just the cookie contents. Returns null if signed out/disabled. */
export async function getSessionProfile(): Promise<SessionProfile | null> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from('profiles')
    .select('id,email,username,full_name,preferred_language,is_active,must_change_password,roles(code)')
    .eq('id', user.id)
    .maybeSingle();
  if (!data || !data.is_active) return null;

  const roles = data.roles as unknown as { code: RoleCode } | { code: RoleCode }[] | null;
  const role = (Array.isArray(roles) ? roles[0]?.code : roles?.code) as RoleCode | undefined;
  if (!role) return null;

  return {
    id: data.id, email: data.email, username: data.username, fullName: data.full_name, role,
    preferredLanguage: data.preferred_language, mustChangePassword: data.must_change_password,
  };
}

/** Server-side authorisation gate for portal layouts/pages. */
export async function requireRole(locale: Locale, allowed: RoleCode[]): Promise<SessionProfile> {
  const profile = await getSessionProfile();
  if (!profile) redirect(`/${locale}/login`);
  if (profile.mustChangePassword) redirect(`/${locale}/change-password`);
  if (!allowed.includes(profile.role)) redirect(`/${locale}${portalHome(profile.role)}`);
  return profile;
}

/**
 * Office gate: signed in, active, office role, not locked, and (optionally) holding at least one of `anyOf`.
 * Missing permission -> back to the dashboard with ?denied=1 (the database enforces the same rules independently).
 */
export async function requireOffice(locale: Locale, ...anyOf: string[]): Promise<SessionProfile & { permissions: string[] }> {
  const { isLocked } = await import('./lock');
  const profile = await getSessionProfile();
  if (!profile) redirect(`/${locale}/office`);
  if (!['super_admin', 'manager', 'staff'].includes(profile.role)) redirect(`/${locale}${portalHome(profile.role)}`);
  if (profile.mustChangePassword) redirect(`/${locale}/change-password`);
  if (isLocked()) redirect(`/${locale}/office/locked`);
  const { data } = await createClient().rpc('my_permissions');
  const permissions = (data as string[] | null) ?? [];
  if (anyOf.length && !anyOf.some((p) => permissions.includes(p))) redirect(`/${locale}/admin?denied=1`);
  return { ...profile, permissions };
}
