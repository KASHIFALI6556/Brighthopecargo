import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcReceipt } from '../src/lib/admin/calc.ts';

test('known receipt value', () => {
  const c = calcReceipt({ weightKg: 45.5, ratePerKg: 2.35, insurance: 3, packing: 2.5, additional: 1.25, discount: 4, vatPercent: 10, paid: 50 });
  assert.deepEqual(c, { base: 106.925, subtotal: 112.425, taxable: 109.675, vat: 10.968, grand: 120.643, paid: 50, balance: 70.643 });
});
test('zero rate and empty inputs', () => {
  const c = calcReceipt({ weightKg: 10, ratePerKg: 0, insurance: 0, packing: 0, additional: 0, discount: 0, vatPercent: 0, paid: 0 });
  assert.equal(c.grand, 0); assert.equal(c.balance, 0);
});
test('discount larger than total is flagged', () => {
  assert.equal(calcReceipt({ weightKg: 1, ratePerKg: 1, insurance: 0, packing: 0, additional: 0, discount: 5, vatPercent: 10, paid: 0 }).error, 'discount_exceeds_total');
});
test('half-up rounding of VAT', () => {
  // taxable 0.005 * 10% = 0.0005 -> rounds to 0.001 (half up)
  assert.equal(calcReceipt({ weightKg: 1, ratePerKg: 0.005, insurance: 0, packing: 0, additional: 0, discount: 0, vatPercent: 10, paid: 0 }).vat, 0.001);
});
