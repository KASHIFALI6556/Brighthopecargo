import { NextResponse } from 'next/server';
import { bookingSchema, fieldErrors } from '@/lib/validation/public';
import { createAdminClient } from '@/lib/supabase/admin';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: Request) {
  if (!hasSupabaseEnv()) return json({ error: 'not_configured' }, 503);
  if (Number(req.headers.get('content-length') ?? 0) > 200_000) return json({ error: 'too_large' }, 413);
  if (!rateLimit(`booking:${clientIp(req)}`, 10, 60 * 60 * 1000)) return json({ error: 'rate_limited' }, 429);

  let body: unknown;
  try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }

  const parsed = bookingSchema.safeParse(body);
  if (!parsed.success) return json({ errors: fieldErrors(parsed.error) }, 422);
  const { hp_check, ...payload } = parsed.data;
  if (hp_check) return json({ ok: true, bot: true });            // honeypot tripped: pretend success, store nothing

  const { data, error } = await createAdminClient().rpc('submit_booking_request', { p: payload });
  if (error) {
    const code = error.message.trim();
    if (code === 'rate_limited') return json({ error: 'rate_limited' }, 429);
    if (code === 'no_cargo_items') return json({ errors: { items: 'v.noItems' } }, 422);
    if (/^invalid_/.test(code)) return json({ error: 'invalid_selection' }, 422);
    console.error('[booking] rpc failed:', code);                 // never log the payload (contains CPR)
    return json({ error: 'server_error' }, 500);
  }
  return json({ reference: data.reference, createdAt: data.created_at, duplicate: data.duplicate, orderNumber: data.order_number ?? null });
}
