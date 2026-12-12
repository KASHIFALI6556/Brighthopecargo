import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { supabaseEnv } from './env';
import { noStoreFetch } from './no-store';

/**
 * Service-role client: BYPASSES Row Level Security.
 * Server-only (the `server-only` import fails the build if this is pulled into client code).
 * Use sparingly and only after you have authorised the caller yourself.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
  return createClient(supabaseEnv.url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: noStoreFetch } });
}
