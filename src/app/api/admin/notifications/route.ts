import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/** Current user's own notifications (RLS: user_id = auth.uid()). */
export async function GET() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { data } = await supabase.from('notifications').select('id,type,title,body,data,is_read,created_at').order('created_at', { ascending: false }).limit(30);
  const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('is_read', false);
  return NextResponse.json({ items: data ?? [], unread: count ?? 0 }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Mark all of the current user's notifications as read. */
export async function POST(req: Request) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { id?: unknown };
  let q = supabase.from('notifications').update({ is_read: true, read_at: new Date().toISOString() }).eq('is_read', false);
  if (typeof body.id === 'string' && /^[0-9a-f-]{36}$/i.test(body.id)) q = q.eq('id', body.id);
  await q;
  return NextResponse.json({ ok: true });
}
