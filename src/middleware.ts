import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { defaultLocale, isLocale, LOCALE_COOKIE, locales } from '@/lib/i18n/config';
import { hasSupabaseEnv, supabaseEnv } from '@/lib/supabase/env';

const PROTECTED = ['admin', 'agent'];

function preferredLocale(req: NextRequest) {
  const cookie = req.cookies.get(LOCALE_COOKIE)?.value;
  if (isLocale(cookie)) return cookie;
  const accept = req.headers.get('accept-language')?.toLowerCase() ?? '';
  return locales.find((l) => accept.includes(l)) ?? defaultLocale;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const segments = pathname.split('/').filter(Boolean);

  // 1) Locale prefix: /login -> /en/login
  if (!isLocale(segments[0])) {
    const url = req.nextUrl.clone();
    url.pathname = `/${preferredLocale(req)}${pathname === '/' ? '' : pathname}`;
    return NextResponse.redirect(url);
  }
  const locale = segments[0];
  const response = NextResponse.next({ request: req });
  response.cookies.set(LOCALE_COOKIE, locale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });

  // 2) Portal gate: refresh the session cookie and require sign-in (role checks happen server-side in the layouts).
  if (PROTECTED.includes(segments[1] ?? '') && hasSupabaseEnv()) {
    let signedIn = false;
    try {
      const supabase = createServerClient(supabaseEnv.url, supabaseEnv.anonKey, {
        cookies: {
          getAll: () => req.cookies.getAll(),
          setAll: (list: { name: string; value: string; options: CookieOptions }[]) => list.forEach(({ name, value, options }) => response.cookies.set(name, value, options)),
        },
      });
      signedIn = Boolean((await supabase.auth.getUser()).data.user);
    } catch { signedIn = false; }
    if (!signedIn) {
      const url = req.nextUrl.clone();
      url.pathname = segments[1] === 'admin' ? `/${locale}/office` : `/${locale}/agent-login`;
      url.search = '';
      return NextResponse.redirect(url);
    }
  }
  return response;
}

export const config = {
  matcher: ['/((?!api|auth|_next/static|_next/image|favicon.ico|brand|.*\\..*).*)'],
};
