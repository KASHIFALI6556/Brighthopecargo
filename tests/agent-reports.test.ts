import { test } from 'node:test'; import assert from 'node:assert/strict';
import { runAgentReport, reportDef, AGENT_REPORTS } from '../src/lib/agent/reports.ts';
const rows = [
 { sno: 'B1', tracking_number: 'T1', booking_date: '2026-12-01', sender: 'A', receiver: 'X', country: 'Pakistan', city: 'Lahore', city_text: null, boxes: 2, weight_kg: '10.500', status: 'confirmed', payment_status: 'unpaid', total: 100, created_at: '2026-12-01T08:00:00Z' },
 { sno: 'B2', tracking_number: 'T2', booking_date: '2026-12-01', sender: 'B', receiver: 'Y', country: 'Pakistan', city: null, city_text: 'Multan', boxes: 1, weight_kg: '5.000', status: 'delivered', payment_status: 'paid', total: 50, created_at: '2026-12-01T09:00:00Z' },
 { sno: 'B3', tracking_number: null, booking_date: '2026-12-03', sender: 'C', receiver: 'Z', country: 'Pakistan', city: 'Karachi', city_text: null, boxes: 4, weight_kg: '20', status: 'in_transit', payment_status: 'paid', total: 80, created_at: '2026-12-03T09:00:00Z' },
];
const sb = { from: () => { const q: any = new Proxy({}, { get: (_t, k) => (k === 'range' ? () => Promise.resolve({ data: rows, error: null }) : () => q) }); return q; },
  rpc: async () => ({ data: { daily: [{ day: '2026-12-01', bookings: 2, delivered: 1, updates: 3, collected: '12.5' }, { day: '2026-12-09', bookings: 9, delivered: 9, updates: 9, collected: 9 }] }, error: null }) } as any;
const P = { from: '2026-12-01', to: '2026-12-31' };

test('monthly bookings groups per day and totals', async () => {
  const r = await runAgentReport(sb, 'monthly-bookings', P);
  assert.deepEqual(r.rows.map((x) => x.date), ['2026-12-01', '2026-12-03']);
  assert.equal(r.rows[0].bookings, 2); assert.equal(r.rows[0].boxes, 3); assert.equal(r.rows[0].weight, 15.5);
  assert.deepEqual(r.totals, { bookings: 3, boxes: 7, weight: 35.5, total: 230 });
});
test('total weight / total boxes use a single value column', async () => {
  const w = await runAgentReport(sb, 'total-weight', P); assert.deepEqual(w.cols.map((c) => c.key), ['date', 'weight']); assert.equal(w.totals!.weight, 35.5);
  const b = await runAgentReport(sb, 'total-boxes', P); assert.equal(b.totals!.boxes, 7);
});
test('list reports format destination and numbers', async () => {
  const r = await runAgentReport(sb, 'pending', P);
  assert.equal(r.rows[0].destination, 'Pakistan — Lahore'); assert.equal(r.rows[1].destination, 'Pakistan — Multan'); assert.equal(typeof r.rows[0].weight, 'number');
});
test('performance filters the daily series to the requested range', async () => {
  const r = await runAgentReport(sb, 'performance', { from: '2026-12-01', to: '2026-12-02' });
  assert.equal(r.rows.length, 1); assert.equal(r.totals!.collected, 12.5);
});
test('collections report is permission-gated by definition', () => {
  assert.equal(reportDef('collections')!.perm, 'agent.payments'); assert.equal(AGENT_REPORTS.length, 8); assert.equal(reportDef('nope'), undefined);
});
