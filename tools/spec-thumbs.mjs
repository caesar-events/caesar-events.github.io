// Rebuilds the small pictures list in spec/spec.js (between "LIGHT start" and "LIGHT end"), release 11 (spec, #984 rebuilt).
// The downloaded spec shows a small picture beside each line. 55 of the engine's pieces have only the big catalog picture on
// Caesar's site (about 60 KB and 2560 px each); each of them is also a piece on Caesar's site list (engine/site-catalog.json,
// app_ids) with a 160 px WebP of about 1.5 KB in assets/products/site/t/. This list sends the downloaded spec to that small copy.
// Run after the catalogs change: node tools/spec-thumbs.mjs   (tests/spec-doc-thumbs.test.cjs fails when the list is out of date)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const R = new URL('../', import.meta.url);
export function lightList() {
  const cat = JSON.parse(readFileSync(new URL('engine/catalog.json', R), 'utf8')), site = JSON.parse(readFileSync(new URL('engine/site-catalog.json', R), 'utf8')).items;
  const items = Array.isArray(cat.items) ? cat.items : Object.values(cat.items), by = new Map();
  for (const p of site) for (const a of p.app_ids || []) if (!by.has(a) && p.thumb && existsSync(new URL(p.thumb, R))) by.set(a, p.thumb);
  const out = {};
  for (const i of items) { const m = /^https:\/\/caesarevents\.com\/wp-content\/uploads\/(.+)$/.exec(String(i.img || '')); if (m && by.has(i.id)) out[m[1]] = by.get(i.id); }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}
export const block = (list) => '  // LIGHT start: made by tools/spec-thumbs.mjs, do not edit by hand\n  const LIGHT = {\n' +
  Object.entries(list).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n') + '\n  };\n  // LIGHT end';
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const f = new URL('spec/spec.js', R), s = readFileSync(f, 'utf8'), re = /  \/\/ LIGHT start[\s\S]*?\/\/ LIGHT end/;
  if (!re.test(s)) throw new Error('no LIGHT block in spec/spec.js');
  writeFileSync(f, s.replace(re, block(lightList())));
  console.log('spec-thumbs:', Object.keys(lightList()).length, 'small pictures');
}
