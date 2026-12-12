import 'server-only';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { supabaseEnv } from './env';
import { noStoreFetch } from './no-store';

/** Server client bound to the caller's session — still subject to RLS. Use this by default. */
export function createClient() {
  const cookieStore = cookies();
  return createServerClient(supabaseEnv.url, supabaseEnv.anonKey, {
    global: { fetch: noStoreFetch },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(list: { name: string; value: string; options: CookieOptions }[]) {
        try { list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); }
        catch { /* called from a Server Component; middleware refreshes the session */ }
      },
    },
  });
}
