import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

// jsdom gaps
Element.prototype.scrollIntoView = vi.fn();
window.scrollTo = vi.fn() as never;
window.confirm = vi.fn(() => true);

// Relative API calls go to the running app (npm run start on :3100). Each test run presents its own client IP
// (x-forwarded-for) so the app's per-IP rate limits never couple separate runs together.
const realFetch = globalThis.fetch;
const testIp = `10.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  if (typeof input === 'string' && input.startsWith('/')) {
    const headers = new Headers(init?.headers); headers.set('x-forwarded-for', testIp);
    return realFetch(`${process.env.APP_URL ?? 'http://localhost:3100'}${input}`, { ...init, headers });
  }
  return realFetch(input, init);
}) as typeof fetch;

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: any) => { const { createElement } = require('react'); return createElement('a', { href, ...rest }, children); } }));
vi.mock('next/navigation', () => ({ usePathname: () => '/en/home', useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/image', () => ({ default: (p: any) => { const { createElement } = require('react'); return createElement('img', { alt: p.alt, src: p.src }); } }));

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); vi.restoreAllMocks(); window.confirm = vi.fn(() => true); });
import '@testing-library/jest-dom/vitest';
