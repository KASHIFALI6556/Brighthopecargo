import 'server-only';
import { cookies } from 'next/headers';

export const LOCK_COOKIE = 'bhc_lock';
const opts = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', maxAge: 60 * 60 * 24 };

export const isLocked = () => cookies().get(LOCK_COOKIE)?.value === '1';
export const setLocked = () => cookies().set(LOCK_COOKIE, '1', opts);
export const clearLock = () => cookies().set(LOCK_COOKIE, '', { ...opts, maxAge: 0 });

/** Development-only legacy passcode. Never active in production builds. */
export const devPasscodeEnabled = () => process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_PASSCODE === 'true';
