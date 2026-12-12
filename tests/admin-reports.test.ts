import { test } from 'node:test'; import assert from 'node:assert/strict';
import { runReport, REPORTS } from '../src/lib/admin/reports.ts';

/** Minimal chainable fake of the Supabase query builder: returns rows[table] split by range() like PostgREST. */
function fake(tables: Record<string, unknown[]>) {
  return { from(table: string) {
    let a = 0, b = 999;
    const q: any = { select: () => q, gte: () => q, lte: () => q, eq: () => q, order: () => q, range: (x: number, y: number) => { a = x; b = y; return q; },
      then: (res: (v: unknown) => void) => res({ data: (tables[table] ?? []).slice(a, b + 1), error: null }) };
    return q;
  } } as any;
}

test('every report has a unique slug and a permission', () => {
  assert.equal(new Set(REPORTS.map((r) => r.slug)).size, REPORTS.length);
  for (const r of REPORTS) assert.ok(r.perm && r.cols.length > 0, r.slug);
});
test('list reports page past the 1000-row PostgREST cap (no missing records)', async () => {
  const customers = Array.from({ length: 2503 }, (_, i) => ({ customer_code: `CU${i}`, full_name: `N${i}`, phone: '+97300000000', email: null, address: null, created_at: '2026-12-01T10:00:00Z' }));
  const r = await runReport(fake({ customers }), 'customers-list', { from: '2026-12-01', to: '2026-12-12' });
  assert.equal(r.rows.length, 2503);
  assert.equal(r.rows[2502].customer_code, 'CU2502');
});
test('shipments-list flattens the embedded booking and destination', async () => {
  const shipment_boxes = [{ tracking_number: 'T1', box_number: 1, weight_kg: '5.5', status: 'in_transit', created_at: '2026-12-02T10:00:00Z', booking: { booking_number: 'B1', receiver_name: 'R', destination: { name_en: 'Pakistan' } } }];
  const r = await runReport(fake({ shipment_boxes }), 'shipments-list', { from: '2026-12-01', to: '2026-12-12' });
  assert.deepEqual(r.rows[0], { tracking_number: 'T1', sno: 'B1', box_number: 1, weight_kg: '5.5', receiver: 'R', country: 'Pakistan', status: 'in_transit', created_date: '2026-12-02' });
  assert.equal(r.totals?.weight_kg, 5.5);
});
test('products-list and agents-list map embedded relations', async () => {
  const p = await runReport(fake({ products: [{ sku: 'S', name_en: 'Tape', price: 5, sale_price: null, stock_quantity: 3, is_active: true, category: [{ name_en: 'General' }] }] }), 'products-list', { from: '', to: '' });
  assert.equal(p.rows[0].category, 'General'); assert.equal(p.rows[0].active, 'Yes'); assert.equal(p.totals?.stock, 3);
  const a = await runReport(fake({ agents: [{ agent_code: 'AG1', profiles: { full_name: 'X', username: 'x', email: 'e', is_active: false }, destination: { name_en: 'India' } }] }), 'agents-list', { from: '', to: '' });
  assert.equal(a.rows[0].country, 'India'); assert.equal(a.rows[0].active, 'No');
});
