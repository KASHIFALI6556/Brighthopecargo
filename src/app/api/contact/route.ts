import { NextResponse } from 'next/server';
import { contactSchema, fieldErrors } from '@/lib/validation/public';
import { createAdminClient } from '@/lib/supabase/admin';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: Request) {
  if (!hasSupabaseEnv()) return json({ error: 'not_configured' }, 503);
  if (Number(req.headers.get('content-length') ?? 0) > 50_000) return json({ error: 'too_large' }, 413);
  if (!rateLimit(`contact:${clientIp(req)}`, 5, 60 * 60 * 1000)) return json({ error: 'rate_limited' }, 429);
  let body: unknown;
  try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) return json({ errors: fieldErrors(parsed.error) }, 422);
  const { hp_check, ...v } = parsed.data;
  if (hp_check) return json({ ok: true, bot: true });
  const { error } = await createAdminClient().from('contact_messages').insert({
    name: v.name, email: v.email || null, phone: v.phone || null, subject: v.subject || null, message: v.message, language: v.language ?? null,
  });
  if (error) { console.error('[contact] insert failed:', error.message); return json({ error: 'server_error' }, 500); }
  return json({ ok: true });
}
