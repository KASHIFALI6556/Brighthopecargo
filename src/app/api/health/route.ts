import { NextResponse } from 'next/server';
import { hasSupabaseEnv } from '@/lib/supabase/env';

export const dynamic = 'force-dynamic';
// Public liveness probe. Reveals nothing beyond "up" and whether config is present.
export const GET = () => NextResponse.json({ status: 'ok', configured: hasSupabaseEnv() });
