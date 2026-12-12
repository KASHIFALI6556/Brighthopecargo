import { NextResponse } from 'next/server';
import { createPublicClient } from '@/lib/supabase/public';
import { hasSupabaseEnv } from '@/lib/supabase/env';
import { trackQuerySchema } from '@/lib/validation/public';
import { clientIp, rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

export async function GET(req: Request) {
  if (!hasSupabaseEnv()) return NextResponse.json({ error: 'not_configured' }, { status: 503, headers });
  if (!rateLimit(`track:${clientIp(req)}`, 150, 10 * 60 * 1000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers });

  const q = trackQuerySchema.safeParse(new URL(req.url).searchParams.get('q') ?? '');
  if (!q.success) return NextResponse.json({ found: false }, { status: 404, headers });

  // Anonymous client on purpose: the database function exposes only masked, public fields.
  const { data, error } = await createPublicClient({ live: true }).rpc('track_lookup', { p_query: q.data });
  if (error) { console.error('[track] rpc failed:', error.message); return NextResponse.json({ error: 'server_error' }, { status: 500, headers }); }
  if (!data) return NextResponse.json({ found: false }, { status: 404, headers });
  return NextResponse.json(data, { headers });
}
