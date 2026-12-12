import 'server-only';
import { NextResponse } from 'next/server';
import { getSessionProfile } from '@/lib/auth/session';
import type { RoleCode, SessionProfile } from '@/types';

/** Wrap API route handlers: 401 if signed out, 403 if role not allowed. Phase 2+ routes should all use this. */
export function withAuth<A extends unknown[]>(
  allowed: RoleCode[] | 'any',
  handler: (profile: SessionProfile, req: Request, ...rest: A) => Promise<Response>,
) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    const profile = await getSessionProfile();
    if (!profile) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
    if (profile.mustChangePassword) return NextResponse.json({ error: 'password_change_required' }, { status: 403 });
    if (allowed !== 'any' && !allowed.includes(profile.role)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
    return handler(profile, req, ...rest);
  };
}
