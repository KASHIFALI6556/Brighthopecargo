import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addLine, removeLine, sanitize, setNotes, setQuantity, toSubmitItems, totals, MAX_LINES, type CartLine } from '../src/lib/cart/cart.ts';

const U1 = '11111111-1111-1111-1111-111111111111', U2 = '22222222-2222-2222-2222-222222222222', U3 = '33333333-3333-3333-3333-333333333333';
const cargo = (id: string, q = 1): CartLine => ({ key: `cargo:${id}`, type: 'cargo', refId: id, quantity: q, names: { en: 'Milk Powder' } });
const product = (id: string, price: number | null, q = 1): CartLine => ({ key: `product:${id}`, type: 'product', refId: id, quantity: q, names: { en: 'Box' }, unitPrice: price });

test('adding the same item merges quantities instead of duplicating', () => {
  let c: CartLine[] = [];
  c = addLine(c, cargo(U1, 2)); c = addLine(c, cargo(U1, 3));
  assert.equal(c.length, 1); assert.equal(c[0].quantity, 5);
});
test('quantity can be changed, and 0 removes the line', () => {
  let c = addLine([], cargo(U1, 2));
  c = setQuantity(c, `cargo:${U1}`, 7); assert.equal(c[0].quantity, 7);
  c = setQuantity(c, `cargo:${U1}`, 0); assert.equal(c.length, 0);
});
test('quantity is clamped to 9999 and NaN/negative never corrupt the cart', () => {
  let c = addLine([], cargo(U1, 9990)); c = addLine(c, cargo(U1, 500)); assert.equal(c[0].quantity, 9999);
  c = setQuantity(c, `cargo:${U1}`, Number.NaN); assert.equal(c.length, 0);
  assert.equal(addLine([], cargo(U1, -5)).length, 0);
});
test('remove + notes work and notes are capped at 300 chars', () => {
  let c = [cargo(U1), cargo(U2)];
  c = setNotes(c, `cargo:${U1}`, 'x'.repeat(500)); assert.equal(c[0].notes?.length, 300);
  c = removeLine(c, `cargo:${U2}`); assert.equal(c.length, 1);
});
test('totals: exact decimal maths (0.1 + 0.2 = 0.3), unpriced products reported separately, cargo never priced', () => {
  const t = totals([product(U1, 0.1, 1), product(U2, 0.2, 1), product(U3, null, 2), cargo(U1, 4),
    { key: 'custom:a', type: 'custom', quantity: 2, names: { en: 'Mats' } }, { key: 'packing:p', type: 'packing', refId: U2, quantity: 1, names: { en: 'Wrap' } }]);
  assert.equal(t.pricedSubtotal, 0.3); assert.equal(t.unpricedProducts, 1);
  assert.equal(t.cargoLines, 2); assert.equal(t.cargoUnits, 6); assert.equal(t.productLines, 3); assert.equal(t.packingLines, 1);
});
test('totals: 3-decimal BHD prices and quantities', () => {
  assert.equal(totals([product(U1, 1.5, 4), product(U2, 0.125, 3)]).pricedSubtotal, 6.375);
});
test('line cap prevents unbounded carts', () => {
  let c: CartLine[] = [];
  for (let i = 0; i < MAX_LINES + 20; i++) c = addLine(c, { key: `custom:${i}`, type: 'custom', quantity: 1, names: { en: `n${i}` } });
  assert.equal(c.length, MAX_LINES);
});
test('sanitize drops malformed / tampered localStorage entries and keeps valid ones', () => {
  const good = cargo(U1, 2);
  const out = sanitize([good, null, 'x', { ...good, key: 'a', type: 'hack' }, { ...good, names: {} }, { ...good, refId: 'not-a-uuid' },
    { ...good, quantity: 0 }, { ...good, quantity: 1e9, key: 'cargo:big' }, { ...good, unitPrice: -5, key: 'cargo:neg' }]);
  assert.deepEqual(out.map((l) => l.key), [`cargo:${U1}`, 'cargo:big', 'cargo:neg']);
  assert.equal(out[1].quantity, 9999); assert.equal(out[2].unitPrice, null);
  assert.deepEqual(sanitize('garbage'), []); assert.deepEqual(sanitize({ a: 1 }), []);
});
test('submit payload sends ids only for catalogue items (server re-reads names and prices), names only for custom', () => {
  const items = toSubmitItems([cargo(U1, 3), product(U2, 9.99, 1), { key: 'custom:z', type: 'custom', quantity: 2, names: { en: 'Prayer mats' }, notes: 'new' }]);
  assert.deepEqual(items[0], { type: 'cargo', quantity: 3, id: U1 });
  assert.deepEqual(items[1], { type: 'product', quantity: 1, id: U2 });          // no price sent
  assert.deepEqual(items[2], { type: 'custom', quantity: 2, notes: 'new', name: 'Prayer mats' });
});
