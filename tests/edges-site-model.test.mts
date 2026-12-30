// Edge check 24.12 (engine team): the server's list at the edges of size and shape, with and without "another model".
// 1 to 1,000 guests, every event kind and food, every app table, cloths off/on/by the style, the app's table kept or
// swapped for a site table (and the chair for a site chair). Checked against the CEO's rules as written (docs/contract.md):
// enough tables and no spare table, chairs = seated + 5%, everyone sits up to 30 guests, a cloth per table when cloths are
// on (or the table needs one), none for a swapped-out table, no zero lines, over_max above 100.
// No AI, no network. Run: node --experimental-strip-types tests/edges-site-model.test.mts
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
import { checkLines, cleanInput } from '../supabase/functions/api/lines.ts';
const require = createRequire(import.meta.url);
const E = require('../engine/engine.js');
const R = JSON.parse(fs.readFileSync('engine/rules.json','utf8')), C = JSON.parse(fs.readFileSync('engine/catalog.json','utf8'));
E.use(R, C);
const SITE = JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json','utf8'));
const ES = Object.assign(Object.create(E), { site: SITE });
const tables = Object.keys(C.items||C).filter(k=>(C.items||C)[k].group==='tables'&&!(R.no_model&&R.no_model[k])); // (30.12) no model: tests/ten-a-table.test.mts
const models = Object.entries(SITE).filter(([k,v]:any)=>v.g==='tables'&&v.m===1&&v.p>0).map(([k])=>k);
const chairsM = Object.entries(SITE).filter(([k,v]:any)=>v.g==='seating'&&v.m===1).map(([k])=>k);
let bad: string[] = [], n = 0;
for (const g of [1,5,10,12,15,20,29,30,31,99,100,101,150,400,500,999,1000]) for (const kind of ['wedding','brit','company','birthday','mitzvah','family']) for (const food of ['served','buffet','light','none']) for (const t of tables) for (const cloth of [false,true,'style']) for (const swap of [0,1,2]) {
  const site: any[] = []; const off: string[] = [];
  if (swap>=1) { site.push({id: models[(g+t.length)%models.length], q: 1}); off.push(t); }
  if (swap===2) { site.push({id: chairsM[g%chairsM.length], q: 1}); off.push('ch-byron'); }
  const raw = { guests: g, event: { kind, food }, table: t, chair: 'ch-byron', cloth, tableware: 'yes', off, want: [], mine: [], site };
  const inp = cleanInput(raw, g)!; const o = E.compute(inp); const c: any = checkLines(ES, inp, []);
  n++;
  if (c.error) { bad.push(`error ${JSON.stringify(raw)}`); continue; }
  const L = (id: string) => c.lines.find((l: any) => l.id === id);
  const seated = o.seated, chairsWant = o.chairs;
  // the table line (app's or site model)
  const tl = swap ? L(site[0].id) : L(t);
  const per = swap ? SITE[site[0].id].p : o.per_table;
  if (seated > 0) {
    if (!tl) { bad.push(`no table line g${g} ${kind} ${t} swap${swap}`); continue; }
    if (tl.q * per < seated) bad.push(`too few tables ${tl.q}x${per}<${seated} g${g} ${t} swap${swap}`);
    if ((tl.q - 1) * per >= seated) bad.push(`too many tables ${tl.q}x${per} for ${seated} g${g} ${t} swap${swap}`);
    const ch = swap===2 ? L(site[1].id) : L('ch-byron');
    if (!ch || ch.q !== chairsWant) bad.push(`chairs ${ch?.q} != ${chairsWant} g${g} swap${swap}`);
    if (chairsWant !== Math.ceil(seated * 1.05) && chairsWant !== Math.round(seated*1.05)) bad.push(`chairs ${chairsWant} vs seated ${seated}*1.05 g${g}`);
    const cl = c.lines.filter((l: any) => l.id === 'tablecloth').reduce((a: number, l: any) => a + l.q, 0);
    const wantCl = (cloth === true || cloth === 'style') ? tl.q : (!swap && (R.cloth_needed||[]).includes(t) ? tl.q : 0);
    const inc = !swap && (R.cloth_included||[]).includes(t);
    if (!inc && cl !== wantCl) bad.push(`cloths ${cl} want ${wantCl} g${g} ${t} cloth=${cloth} swap${swap}`);
    if (swap && c.removed.some((r: any) => r.id === t)) bad.push(`swapped table listed removed g${g} ${t}`);
  }
  for (const l of c.lines) if (!(l.q > 0) && l.id !== 'crew') bad.push(`zero line ${l.id} g${g}`);
  if (g > 100 && !o.over_max) bad.push(`no over_max g${g}`);
  if (g <= 30 && seated !== g) bad.push(`not everyone sits at ${g} guests: ${seated}`);
}
assert.deepEqual(bad.slice(0, 10), [], `${bad.length} problems`);
console.log(`edges with another model: ${n} server lists, all as the CEO's rules say`);
