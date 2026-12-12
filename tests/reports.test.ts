import { test } from 'node:test'; import assert from 'node:assert/strict';
import { runReport } from '../src/lib/admin/reports.ts';
const rows = [
 { booking_date:'2026-12-01', country:'Pakistan', hub:'PK', agent:null, status:'confirmed', boxes:2, weight_kg:10.5, total:100, paid:40, balance:60, customer_id:'c1', sender:'A', sender_phone:'1', payment_status:'partially_paid' },
 { booking_date:'2026-12-05', country:'Pakistan', hub:'PK', agent:'Ag', status:'delivered', boxes:1, weight_kg:5, total:50, paid:50, balance:0, customer_id:'c2', sender:'B', sender_phone:'2', payment_status:'paid' },
 { booking_date:'2026-11-30', country:'India', hub:'IN', agent:'Ag', status:'cancelled', boxes:1, weight_kg:1, total:9, paid:0, balance:9, customer_id:'c1', sender:'A', sender_phone:'1', payment_status:'unpaid' },
];
const stub = { from: () => { const q: any = { select:()=>q, gte:()=>q, lte:()=>q, order:()=>q, eq:()=>q, range:()=>Promise.resolve({ data: rows, error: null }) }; return q; } } as any;
test('country-wise excludes cancelled and sums', async () => {
  const r = await runReport(stub, 'country-wise', { from:'2026-11-01', to:'2026-12-31' });
  assert.equal(r.rows.length, 1); assert.equal(r.rows[0].total, 150); assert.equal(r.rows[0].weight_kg, 15.5); assert.equal(r.totals!.balance, 60);
});
test('customer outstanding only owing, excl cancelled', async () => {
  const r = await runReport(stub, 'customer-outstanding', { from:'2026-11-01', to:'2026-12-31' });
  assert.equal(r.rows.length, 1); assert.equal(r.rows[0].sender, 'A'); assert.equal(r.rows[0].balance, 60);
});
test('agent performance groups unassigned and counts delivered', async () => {
  const r = await runReport(stub, 'agent-performance', { from:'2026-11-01', to:'2026-12-31' });
  const ag = r.rows.find((x) => x.agent === 'Ag')!; assert.equal(ag.delivered, 1); assert.equal(r.rows.find((x) => x.agent === '—')!.bookings, 1);
});
test('monthly groups by month', async () => {
  const r = await runReport(stub, 'monthly-bookings', { from:'2026-11-01', to:'2026-12-31' }); assert.deepEqual(r.rows.map((x) => x.month), ['2026-12']); assert.equal(r.rows[0].bookings, 2);
});
