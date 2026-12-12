import test from 'node:test';
import assert from 'node:assert/strict';
import { waPhone, waLink, waFor, waMessage, trackingUrl } from '../src/lib/whatsapp.ts';

const co = { name: 'BRIGHT HOPE CARGO', vatNumber: '2200145274000002', supportE164: '+97333690224' };
test('waPhone normalises and validates', () => {
  assert.equal(waPhone('+973 3369-0224'), '97333690224');
  assert.equal(waPhone('0097333690224'), '97333690224');
  assert.equal(waPhone('abc'), null);
  assert.equal(waPhone('12345'), null);
  assert.equal(waPhone(null), null);
  assert.equal(waPhone('1234567890123456'), null);
});
test('waLink encodes text and refuses invalid numbers', () => {
  assert.equal(waLink('+97333690224', 'a b&c'), 'https://wa.me/97333690224?text=a%20b%26c');
  assert.equal(waLink('xx', 'hi'), null);
  assert.ok(waLink(null, 'share')!.startsWith('https://wa.me/?text='));
});
test('every message exists in all languages and carries the key facts', () => {
  const c = { co, name: 'Ali', sno: 'BHC-1', tracking: 'BHC2612000001', trackUrl: 'https://x.test/en/track?q=BHC2612000001', total: 'BHD 22.000', paid: 'BHD 10.000', balance: 'BHD 12.000', receiptNo: 'RC1' };
  for (const l of ['en', 'ar', 'ur'] as const) for (const k of ['confirm', 'receipt', 'track', 'delivered', 'reminder', 'support'] as const) {
    const m = waMessage(k, l, c); assert.ok(m.includes('BHC-1'), `${l}/${k}`); assert.ok(!m.includes('undefined'));
  }
  assert.ok(waMessage('reminder', 'en', c).includes('BHD 12.000'));
});
test('support goes to the company number; others to the customer', () => {
  const c = { co, sno: 'S1' };
  assert.ok(waFor('support', 'en', '+923001234567', c)!.startsWith('https://wa.me/97333690224'));
  assert.ok(waFor('track', 'en', '+923001234567', c)!.startsWith('https://wa.me/923001234567'));
  assert.equal(waFor('track', 'en', 'bad', c), null);
});
test('trackingUrl builds a locale URL', () => assert.equal(trackingUrl('https://x.test/', 'ur', 'A B'), 'https://x.test/ur/track?q=A%20B'));
