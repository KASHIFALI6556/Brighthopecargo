// PostgREST returns a joined row as an object or a one-element array depending on the relationship; normalise it.
export const one = <T = any,>(v: unknown): T | null => ((Array.isArray(v) ? v[0] ?? null : v ?? null) as T | null);
export const str = (fd: FormData, k: string) => { const v = fd.get(k); return typeof v === 'string' ? v.trim() : ''; };
export const num = (fd: FormData, k: string) => { const v = str(fd, k); return v === '' ? null : Number(v); };
export const uuidOk = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
/** Escape characters that have meaning inside a PostgREST .or()/.ilike() filter. */
export const likeSafe = (s: string) => s.replace(/[%,()*\\]/g, ' ').trim();
