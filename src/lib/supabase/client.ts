import { createBrowserClient } from '@supabase/ssr';
import { supabaseEnv } from './env';

/** Browser client — anon key only, always subject to RLS. */
export const createClient = () => createBrowserClient(supabaseEnv.url, supabaseEnv.anonKey);
