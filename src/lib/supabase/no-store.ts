// Next.js caches server-side fetch() results by default. Anything live or private (tracking, submissions,
// uploads, sessions) MUST bypass that cache, otherwise customers can see stale statuses.
export const noStoreFetch: typeof fetch = (input, init) => fetch(input, { ...init, cache: 'no-store' });
