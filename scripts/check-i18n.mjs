// npm run i18n:check — every language has the same keys, and every t('key') used in src/ exists.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const langs = ['en', 'ar', 'ur'];
const dict = Object.fromEntries(langs.map((l) => [l, JSON.parse(readFileSync(`src/lib/i18n/dictionaries/${l}.json`, 'utf8'))]));
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
const keys = Object.fromEntries(langs.map((l) => [l, new Set(flat(dict[l]))]));
let bad = 0;
// Office (admin) screens: keys under `a.` may fall back to English in ar/ur (see lib/i18n/get-dictionary.ts),
// except the navigation / KPI / login blocks, which must be translated.
const mayFallback = (k) => k.startsWith('a.') && !/^a\.(nav|kpi|chart|login|lock|recent)\./.test(k);
const NOT_KEYS = new Set(['roles.code']);   // database column names that look like keys
for (const l of langs) for (const k of keys.en) if (!keys[l].has(k) && !(l !== 'en' && mayFallback(k))) { console.error(`✖ ${l}: missing ${k}`); bad++; }
for (const l of langs) for (const k of keys[l]) if (!keys.en.has(k)) { console.error(`✖ ${l}: extra key not in en: ${k}`); bad++; }
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|ts)$/.test(f) ? [p] : []; });
const used = new Set();
for (const f of walk('src')) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) used.add(m[1]);
  for (const m of src.matchAll(/(?:labelKey|titleKey|descKey|labelKey=)\s*[:=]\s*'([a-zA-Z0-9_.]+)'/g)) used.add(m[1]);
  for (const m of src.matchAll(/'((?:a|nav|admin|cart|book|v|payment|track|items|shop|home|intro|how|about|contact|destinations|services|footer|whatsapp|auth|common|errors|roles|brand)\.[a-zA-Z0-9_.]+)'/g)) used.add(m[1]);
}
const dynamicPrefixes = ['track.status.', 'admin.status.', 'roles.', 'how.s', 'a.agp.state.', 'a.err.', 'a.method.', 'a.nav.', 'a.status.', 'a.state.', 'a.f.', 'a.res.', 'a.ord.', 'a.rep.', 'a.nt.type.'];
for (const k of used) if (!NOT_KEYS.has(k) && !keys.en.has(k) && !dynamicPrefixes.some((p) => k.startsWith(p) && k.length <= p.length)) { console.error(`✖ used but missing in en: ${k}`); bad++; }
console.log(bad ? `\n${bad} problem(s)` : `✓ i18n OK — ${keys.en.size} keys × ${langs.length} languages, ${used.size} used keys checked`);
process.exit(bad ? 1 : 0);
