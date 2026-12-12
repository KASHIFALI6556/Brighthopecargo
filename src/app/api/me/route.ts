import { NextResponse } from 'next/server';
import { withAuth } from '@/lib/api/guard';

export const dynamic = 'force-dynamic';
// Example protected route — the pattern every Phase 2+ route should follow.
export const GET = withAuth('any', async (profile) =>
  NextResponse.json({ id: profile.id, username: profile.username, role: profile.role, language: profile.preferredLanguage }));
