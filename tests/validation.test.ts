import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingSchema, contactSchema, fieldErrors, paymentProofSchema, trackQuerySchema } from '../src/lib/validation/public.ts';

const U = '11111111-1111-1111-1111-111111111111';
const valid = () => ({
  idempotency_key: U, language: 'ur', hp_check: '',
  sender: { name: 'Mohammad Kashif', phone: '+973 3311 1222', cpr: '900101234', address: 'Flat 1, Manama', country: 'Bahrain', email: '' },
  receiver: { name: 'Ahmed Raza', phone: '+92 300 1234567', address: 'House 5', city: 'Lahore', district: 'Lahore', village: '', landmark: '', police_station: '' },
  shipment: { destination_code: 'PK', destination_city_id: U, destination_city_text: '', box_count: '3', total_weight_kg: '45.5', box_size: 'medium', shipping_mode: 'door_to_door', special_instructions: '' },
  items: [{ type: 'cargo', id: U, quantity: 2 }],
});
const errs = (mutate: (b: any) => void) => { const b: any = valid(); mutate(b); const r = bookingSchema.safeParse(b); return r.success ? {} : fieldErrors(r.error); };

test('a complete valid booking passes (numbers arrive as strings from inputs and are coerced)', () => {
  const r = bookingSchema.safeParse(valid()); assert.ok(r.success);
  assert.equal(r.data.shipment.box_count, 3); assert.equal(r.data.shipment.total_weight_kg, 45.5);
});
test('every required field is enforced with a translatable message key', () => {
  const e = errs((b) => { b.sender.name = ''; b.sender.phone = ''; b.sender.cpr = ''; b.sender.address = ''; b.receiver.name = ''; b.receiver.phone = ''; b.receiver.address = ''; b.receiver.city = ''; b.receiver.district = ''; });
  for (const k of ['sender.name', 'sender.phone', 'sender.cpr', 'sender.address', 'receiver.name', 'receiver.phone', 'receiver.address', 'receiver.city', 'receiver.district']) assert.ok(e[k], `${k} should fail`);
  assert.equal(e['sender.name'], 'v.required'); assert.equal(e['sender.cpr'], 'v.cpr'); assert.equal(e['sender.phone'], 'v.phone');
});
test('optional fields may be empty: email, village, landmark, police station, instructions', () => { assert.deepEqual(errs(() => {}), {}); });
test('CPR must be exactly 9 digits', () => {
  for (const bad of ['12345678', '1234567890', '90010123a', '900 101 234']) assert.equal(errs((b) => { b.sender.cpr = bad; })['sender.cpr'], 'v.cpr', bad);
});
test('phone numbers: accepts international formats, rejects junk and too short/long', () => {
  for (const ok of ['+97333111222', '+973 3311 1222', '0300-1234567', '(973) 33111222']) assert.equal(errs((b) => { b.sender.phone = ok; })['sender.phone'], undefined, ok);
  for (const bad of ['abc', '12345', '+1234567890123456789', '33<script>']) assert.equal(errs((b) => { b.sender.phone = bad; })['sender.phone'], 'v.phone', bad);
});
test('email: optional, but if present must be valid', () => {
  assert.equal(errs((b) => { b.sender.email = 'nope'; })['sender.email'], 'v.email');
  assert.equal(errs((b) => { b.sender.email = 'a@b.com'; })['sender.email'], undefined);
});
test('boxes 1–500 whole numbers; weight > 0 and ≤ 5000', () => {
  for (const bad of ['0', '-1', '1.5', '501', '', 'abc']) assert.equal(errs((b) => { b.shipment.box_count = bad; })['shipment.box_count'], 'v.boxes', `boxes=${bad}`);
  for (const bad of ['0', '-3', '5001', '', 'abc']) assert.equal(errs((b) => { b.shipment.total_weight_kg = bad; })['shipment.total_weight_kg'], 'v.weight', `weight=${bad}`);
  assert.deepEqual(errs((b) => { b.shipment.box_count = '500'; b.shipment.total_weight_kg = '5000'; }), {});
});
test('destination city: either a catalogue city OR typed text is required', () => {
  assert.equal(errs((b) => { b.shipment.destination_city_id = ''; })['shipment.destination_city_id'], 'v.city');
  assert.deepEqual(errs((b) => { b.shipment.destination_city_id = ''; b.shipment.destination_city_text = 'Okara'; }), {});
});
test('at least one CARGO or custom item is required (packing/products alone are not enough)', () => {
  assert.equal(errs((b) => { b.items = []; })['items'], 'v.noItems');
  assert.equal(errs((b) => { b.items = [{ type: 'packing', id: U, quantity: 1 }]; })['items'], 'v.noItems');
  assert.deepEqual(errs((b) => { b.items = [{ type: 'custom', name: 'Prayer mats', quantity: 2 }]; }), {});
});
test('item quantities and ids are validated', () => {
  assert.ok(errs((b) => { b.items = [{ type: 'cargo', id: U, quantity: 0 }]; })['items.0.quantity']);
  assert.ok(errs((b) => { b.items = [{ type: 'cargo', id: 'not-uuid', quantity: 1 }]; })['items.0.id']);
  assert.ok(errs((b) => { b.items = [{ type: 'custom', name: 'x'.repeat(101), quantity: 1 }]; })['items.0.name']);
});
test('honeypot: a filled hidden field still parses (the API route drops it silently, so bots learn nothing)', () => {
  const b: any = valid(); b.hp_check = 'http://spam'; const r = bookingSchema.safeParse(b); assert.ok(r.success); assert.equal(r.data.hp_check, 'http://spam');
});
test('phone numbers are normalised (spaces, dashes, brackets removed) so formatting cannot dodge per-phone limits', () => {
  const b: any = valid(); b.sender.phone = '+973 3311-1222'; b.receiver.phone = '(0300) 123 4567';
  const r = bookingSchema.safeParse(b); assert.ok(r.success); assert.equal(r.data.sender.phone, '+97333111222'); assert.equal(r.data.receiver.phone, '03001234567');
});
test('payment proof: amount must be positive; required text enforced', () => {
  const base = { idempotency_key: U, booking_ref: 'BK-26-000001', customer_name: 'Ali', amount: '35.5' };
  assert.ok(paymentProofSchema.safeParse(base).success);
  assert.ok(!paymentProofSchema.safeParse({ ...base, amount: '0' }).success);
  assert.ok(!paymentProofSchema.safeParse({ ...base, amount: '-5' }).success);
  assert.ok(!paymentProofSchema.safeParse({ ...base, booking_ref: '' }).success);
});
test('contact: needs an email or a phone', () => {
  const base = { name: 'Ali', message: 'Hello there' };
  assert.ok(!contactSchema.safeParse(base).success);
  assert.ok(contactSchema.safeParse({ ...base, email: 'a@b.com' }).success);
  assert.ok(contactSchema.safeParse({ ...base, phone: '+97333111222' }).success);
});
test('tracking query: accepts reference formats, rejects injection characters and absurd lengths', () => {
  for (const ok of ['BK-26-000123', 'RQ-26-000123-7F2A', 'BHC2612000001AAA', ' bk-26-000123 ']) assert.ok(trackQuerySchema.safeParse(ok).success, ok);
  for (const bad of ["' OR 1=1 --", 'abc', 'A'.repeat(41), '<script>alert(1)</script>', '']) assert.ok(!trackQuerySchema.safeParse(bad).success, bad);
});
