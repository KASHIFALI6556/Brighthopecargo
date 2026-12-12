import { calcReceipt } from '/home/claude/work/bright-hope-cargo/src/lib/admin/calc.ts';
import { execFileSync } from 'node:child_process';
const r = (max, dp) => Number((Math.random() * max).toFixed(dp));
const cases = Array.from({ length: 600 }, () => ({ w: r(300, 3) + 0.001, rate: r(8, 3), ins: r(20, 3), pack: r(20, 3), add: r(20, 3), disc: r(5, 3), vat: [0, 5, 10, 7.5, 12.25][Math.floor(Math.random() * 5)], paid: r(50, 3) }));
const sql = cases.map((c, i) => `select ${i}, (calc_receipt(${c.w},${c.rate},${c.ins},${c.pack},${c.add},${c.disc},${c.vat},${c.paid}))::text`).join(';\n');
let out;
try { out = execFileSync('psql', ['-h', '/tmp', '-U', 'postgres', '-d', 'bhc_test', '-At', '-F', '|', '-c', sql], { encoding: 'utf8' }); } catch (e) { out = e.stdout; }
const rows = new Map(); for (const line of out.split('\n')) { const m = line.match(/^(\d+)\|(.*)$/); if (m) rows.set(+m[1], JSON.parse(m[2])); }
let bad = 0, sqlErr = 0, checked = 0;
cases.forEach((c, i) => {
  const t = calcReceipt({ weightKg: c.w, ratePerKg: c.rate, insurance: c.ins, packing: c.pack, additional: c.add, discount: c.disc, vatPercent: c.vat, paid: c.paid });
  const s = rows.get(i);
  if (!s) { if (!t.error) sqlErr++; return; }   // SQL raises on negative taxable; TS flags it
  checked++;
  for (const k of ['base', 'subtotal', 'taxable', 'vat', 'grand', 'balance']) if (Math.abs(t[k] - s[k]) > 1e-9) { bad++; if (bad < 5) console.log('MISMATCH', i, k, t[k], s[k], c); }
});
console.log(`parity: checked=${checked} mismatches=${bad} unexpectedSqlErrors=${sqlErr}`);
