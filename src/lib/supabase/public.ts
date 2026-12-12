import { createClient } from '@supabase/supabase-js';
import { supabaseEnv } from './env';
import { noStoreFetch } from './no-store';

/**
 * Cookie-less anon client, subject to RLS.
 *  - default: responses may be cached by Next (catalogue/services pages use `revalidate = 60`)
 *  - { live: true }: never cached (tracking lookups)
 */
export const createPublicClient = (opts?: { live?: boolean }) =>
  createClient(supabaseEnv.url, supabaseEnv.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(opts?.live ? { global: { fetch: noStoreFetch } } : {}),
  });

export const publicStorageUrl = (bucket: string, path: string) =>
  `${supabaseEnv.url}/storage/v1/object/public/${bucket}/${path}`;
