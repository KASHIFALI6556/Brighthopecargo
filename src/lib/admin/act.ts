import 'server-only';
import { createClient } from '@/lib/supabase/server';

export interface ActResult<T = unknown> { ok: boolean; data?: T; error?: string }

/** Friendly error code from a Postgres exception raised by our functions ('overpayment', 'forbidden: x', ...). */
export function errorCode(message: string | undefined | null): string {
  const m = (message ?? '').trim();
  if (/^forbidden/i.test(m) || /permission denied|row-level security|not allowed/i.test(m)) return 'forbidden';
  const code = m.split(/[:\s]/)[0];
  return /^[a-z_]+$/.test(code) ? code : 'failed';
}

/** Call a SECURITY DEFINER function as the signed-in user (permissions are enforced inside the database). */
export async function callRpc<T = Record<string, unknown>>(fn: string, args: Record<string, unknown>): Promise<ActResult<T>> {
  const { data, error } = await createClient().rpc(fn, args);
  if (error) return { ok: false, error: errorCode(error.message) };
  return { ok: true, data: data as T };
}
