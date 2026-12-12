import type { SupabaseClient } from '@supabase/supabase-js';

export interface Col { key: string; kind: 'text' | 'num' | 'money' }
export interface Result { cols: Col[]; rows: Record<string, unknown>[]; totals?: Record<string, number> }
export interface Def { slug: string; perm?: string }
export const AGENT_REPORTS: Def[] = [
  { slug: 'daily-bookings' }, { slug: 'monthly-bookings' }, { slug: 'delivered' }, { slug: 'pending' },
  { slug: 'total-weight' }, { slug: 'total-boxes' }, { slug: 'collections', perm: 'agent.payments' }, { slug: 'performance' },
];
export const reportDef = (slug: string) => AGENT_REPORTS.find((r) => r.slug === slug);

const LIST: Col[] = [{ key: 'sno', kind: 'text' }, { key: 'tracking', kind: 'text' }, { key: 'date', kind: 'text' }, { key: 'sender', kind: 'text' }, { key: 'receiver', kind: 'text' },
  { key: 'destination', kind: 'text' }, { key: 'boxes', kind: 'num' }, { key: 'weight', kind: 'num' }, { key: 'status', kind: 'text' }, { key: 'payment', kind: 'text' }];
type B = { sno: string; tracking_number: string | null; booking_date: string; sender: string; receiver: string; country: string; city: string | null; city_text: string | null; boxes: number; weight_kg: number; status: string; payment_status: string; total: number; created_at: string };
const toRow = (b: B) => ({ sno: b.sno, tracking: b.tracking_number ?? '', date: b.booking_date, sender: b.sender, receiver: b.receiver, destination: `${b.country}${b.city ?? b.city_text ? ` — ${b.city ?? b.city_text}` : ''}`, boxes: b.boxes, weight: Number(b.weight_kg), status: b.status, payment: b.payment_status });
const SEL = 'sno,tracking_number,booking_date,sender,receiver,country,city,city_text,boxes,weight_kg,status,payment_status,total,created_at';

/** Page through results (PostgREST caps a response at 1000 rows). */
async function all<T>(q: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 20000; from += 1000) { const { data, error } = await q(from, from + 999); if (error) throw error; out.push(...(data ?? [])); if (!data || data.length < 1000) break; }
  return out;
}
const sum = (rows: Record<string, unknown>[], k: string) => rows.reduce((a, r) => a + Number(r[k] ?? 0), 0);

/** Every query runs as the signed-in agent, so RLS limits the data to the agent's hubs. */
export async function runAgentReport(sb: SupabaseClient, slug: string, p: { from: string; to: string }): Promise<Result> {
  const bookings = (apply: (q: any) => any) => all<B>((f, t) => apply(sb.from('v_booking_list').select(SEL).neq('status', 'cancelled').order('created_at', { ascending: false })).range(f, t));
  if (slug === 'daily-bookings') { const rows = (await bookings((q) => q.eq('booking_date', p.to))).map(toRow); return { cols: LIST, rows, totals: { boxes: sum(rows, 'boxes'), weight: sum(rows, 'weight') } }; }
  if (slug === 'pending') { const rows = (await bookings((q) => q.not('status', 'in', '(delivered,cancelled)'))).map(toRow); return { cols: LIST, rows, totals: { boxes: sum(rows, 'boxes'), weight: sum(rows, 'weight') } }; }
  if (slug === 'delivered') {
    const data = await all<B & { id: string }>((f, t) => sb.from('v_booking_list').select(`id,${SEL}`).eq('status', 'delivered').gte('created_at', `${p.from}T00:00:00+03:00`).lte('created_at', `${p.to}T23:59:59+03:00`).order('created_at', { ascending: false }).range(f, t));
    const rows = data.map(toRow); return { cols: LIST, rows, totals: { boxes: sum(rows, 'boxes'), weight: sum(rows, 'weight') } };
  }
  if (slug === 'monthly-bookings' || slug === 'total-weight' || slug === 'total-boxes') {
    const data = await bookings((q) => q.gte('booking_date', p.from).lte('booking_date', p.to));
    const by = new Map<string, { date: string; bookings: number; boxes: number; weight: number; total: number }>();
    for (const b of data) { const r = by.get(b.booking_date) ?? { date: b.booking_date, bookings: 0, boxes: 0, weight: 0, total: 0 }; r.bookings++; r.boxes += b.boxes; r.weight += Number(b.weight_kg); r.total += Number(b.total); by.set(b.booking_date, r); }
    const rows = [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
    const cols: Col[] = slug === 'total-weight' ? [{ key: 'date', kind: 'text' }, { key: 'weight', kind: 'num' }] : slug === 'total-boxes' ? [{ key: 'date', kind: 'text' }, { key: 'boxes', kind: 'num' }]
      : [{ key: 'date', kind: 'text' }, { key: 'bookings', kind: 'num' }, { key: 'boxes', kind: 'num' }, { key: 'weight', kind: 'num' }, { key: 'total', kind: 'money' }];
    return { cols, rows, totals: Object.fromEntries(cols.filter((c) => c.kind !== 'text').map((c) => [c.key, sum(rows, c.key)])) };
  }
  if (slug === 'collections') {
    const data = await all<{ collection_number: string; collected_at: string; amount: number; method: string; reference: string | null; status: string; bookings: unknown }>((f, t) => sb.from('agent_collections').select('collection_number,collected_at,amount,method,reference,status,bookings(booking_number)').gte('collected_at', `${p.from}T00:00:00+03:00`).lte('collected_at', `${p.to}T23:59:59+03:00`).order('collected_at', { ascending: false }).range(f, t));
    const rows = data.map((c) => ({ collection: c.collection_number, date: c.collected_at.slice(0, 10), sno: (Array.isArray(c.bookings) ? c.bookings[0] : c.bookings as { booking_number?: string } | null)?.booking_number ?? '', amount: Number(c.amount), method: c.method, reference: c.reference ?? '', status: c.status }));
    return { cols: [{ key: 'collection', kind: 'text' }, { key: 'date', kind: 'text' }, { key: 'sno', kind: 'text' }, { key: 'amount', kind: 'money' }, { key: 'method', kind: 'text' }, { key: 'reference', kind: 'text' }, { key: 'status', kind: 'text' }], rows, totals: { amount: sum(rows, 'amount') } };
  }
  if (slug === 'performance') {
    const days = Math.min(60, Math.max(7, Math.round((Date.parse(p.to) - Date.parse(p.from)) / 86400000) + 1));
    const { data, error } = await sb.rpc('agent_dashboard', { p_days: days }); if (error) throw error;
    const d = (data as { daily: { day: string; bookings: number; delivered: number; updates: number; collected: number }[] }).daily.filter((x) => x.day >= p.from && x.day <= p.to);
    const rows = d.map((x) => ({ date: x.day, bookings: x.bookings, delivered: x.delivered, updates: x.updates, collected: Number(x.collected) }));
    return { cols: [{ key: 'date', kind: 'text' }, { key: 'bookings', kind: 'num' }, { key: 'delivered', kind: 'num' }, { key: 'updates', kind: 'num' }, { key: 'collected', kind: 'money' }], rows, totals: { bookings: sum(rows, 'bookings'), delivered: sum(rows, 'delivered'), updates: sum(rows, 'updates'), collected: sum(rows, 'collected') } };
  }
  throw new Error('unknown_report');
}
