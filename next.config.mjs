/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];
let supabaseHost;
try { supabaseHost = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').hostname; } catch { /* not configured yet */ }

const supa = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : '';
const supaWs = supa.replace(/^http/, 'ws');
const isDev = process.env.NODE_ENV !== 'production';
// Content-Security-Policy. Next.js 14 emits inline bootstrap scripts, so script-src needs 'unsafe-inline'
// (a per-request nonce would force every page to be dynamic). Everything else is locked to self + Supabase.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supa}`.trim(),
  "font-src 'self' data:",
  `connect-src 'self' ${supa} ${supaWs}`.trim(),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  ...(isDev ? [] : ['upgrade-insecure-requests']),
].join('; ');
securityHeaders.push({ key: 'Content-Security-Policy', value: csp });
securityHeaders.push({ key: 'Cross-Origin-Opener-Policy', value: 'same-origin' });

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { remotePatterns: supabaseHost ? [{ protocol: /^(localhost|127\.)/.test(supabaseHost) ? 'http' : 'https', hostname: supabaseHost, pathname: '/storage/v1/object/public/**' }] : [] },
  async headers() { return [{ source: '/:path*', headers: securityHeaders }]; },
};
export default nextConfig;
