import 'server-only';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getSessionProfile } from '@/lib/auth/session';
import { portalHome } from '@/lib/auth/permissions';
import type { Locale } from '@/lib/i18n/config';
import type { SessionProfile } from '@/types';

export interface AgentHub { id: string; code: string; name: string }
export interface AgentCtx extends SessionProfile { perms: string[]; hubs: AgentHub[]; agentCode: string | null; isAllHubs: boolean }

/**
 * Agent gate. Signed in, active, role = agent, password already changed. The returned `perms`/`hubs` are only used to
 * decide what to SHOW; every action is re-checked inside the database (agent_can + my_hub_ids, RLS).
 */
export async function requireAgent(locale: Locale, needs?: string): Promise<AgentCtx> {
  const profile = await getSessionProfile();
  if (!profile) redirect(`/${locale}/agent-login`);
  if (profile.mustChangePassword) redirect(`/${locale}/change-password`);
  if (profile.role !== 'agent') redirect(`/${locale}${portalHome(profile.role)}`);
  const sb = createClient();
  const [{ data: perms }, { data: hubs }, { data: ag }] = await Promise.all([
    sb.rpc('my_agent_permissions'),
    sb.from('hubs').select('id,code,name').eq('is_active', true).order('name'),   // RLS: only the agent's own hubs
    sb.from('agents').select('agent_code,is_all_hubs').eq('profile_id', profile.id).maybeSingle(),
  ]);
  const p = (perms as string[] | null) ?? [];
  if (needs && !p.includes(needs)) redirect(`/${locale}/agent?denied=1`);
  return { ...profile, perms: p, hubs: (hubs as AgentHub[] | null) ?? [], agentCode: ag?.agent_code ?? null, isAllHubs: ag?.is_all_hubs ?? false };
}
