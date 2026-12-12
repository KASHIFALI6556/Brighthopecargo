import { test } from 'node:test'; import assert from 'node:assert/strict';
import { notifTitle, notifBody } from '../src/lib/notification-text.ts';
const dict: Record<string, string> = { 'a.nt.type.assignment': 'Shipment assigned', 'a.nt.type.new_request': 'New booking', 'a.nt.type.delivered': 'Delivered', 'a.state.in_transit': 'In transit' };
const t = (k: string) => dict[k] ?? k;
test('titles are localized and keep the reference', () => {
  assert.equal(notifTitle(t, { type: 'assignment', title: 'New shipment assigned: BK-26-1', body: null }), 'Shipment assigned: BK-26-1');
  assert.equal(notifTitle(t, { type: 'new_request', title: 'NEW BOOKING FROM ALI KHAN', body: 'RQ1' }), 'New booking: ALI KHAN');
  assert.equal(notifTitle(t, { type: 'delivered', title: 'Delivered', body: 'BK-1' }), 'Delivered');
});
test('unknown types and missing keys fall back to the stored English title', () => {
  assert.equal(notifTitle(t, { type: 'custom', title: 'Hello', body: null }), 'Hello');
  assert.equal(notifTitle(t, { type: 'hub_note', title: 'Hub note', body: null }), 'Hub note');
});
test('status bodies are translated', () => {
  assert.equal(notifBody(t, { type: 'booking_update', title: '', body: 'in_transit', data: { status: 'in_transit' } }), 'In transit');
  assert.equal(notifBody(t, { type: 'booking_update', title: '', body: 'x', data: { status: 'weird' } }), 'x');
  assert.equal(notifBody(t, { type: 'delivered', title: '', body: 'BK-1' }), 'BK-1');
});
