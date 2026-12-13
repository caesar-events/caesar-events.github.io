// Run: node --experimental-strip-types tests/engine-property.test.mts   (part of tools/test.sh)
// Property test for the quantity engine (coordinator, 13.12): every event type x every guest count from 1 to 500 x indoors
// and outdoors x every season x every food answer, with and without `fits`, and the rules that must hold for all of them:
//   1. counts are whole, positive numbers, every id is in the catalog, no line twice
//   2. the number seated never drops as guests grow (same event, one guest more), and neither do tables or chairs
//   3. no chairs or cloths without a dining table; seats at the tables cover everyone seated
//   4. round tables are never "joined into one long table"
//   5. the light and no-food tableware sets are the sets in rules.json, and the builder prices them from tableware_set
//   6. the screen's list and the server's list (mail, saved order, rep page) come from the same function on the same input
//   7. a price-0 item never shows a price, and the server's list carries no price at all
// Kept under 10 seconds: the walks run every guest count; the slower checks (server list, fits) run on every 7th.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { checkLines, cleanInput } from '../supabase/functions/api/lines.ts';
const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const t0 = Date.now();

const load = (dir: string) => {
  const g = globalThis as any; delete g.CaesarEngine;
  const f = path.join(ROOT, dir, 'engine.js'); delete require.cache[f];
  const m = require(f), e = m && m.compute ? m : g.CaesarEngine;
  e.use(JSON.parse(fs.readFileSync(path.join(ROOT, dir, 'rules.json'), 'utf8')), JSON.parse(fs.readFileSync(path.join(ROOT, dir, 'catalog.json'), 'utf8')));
  return e;
};
const E = load('engine');                           // what the phone runs
const S = load('supabase/functions/api/engine');    // what the api runs (tools/sync-engine.sh copies it)
const R = E.rules, CAT = E.catalog;
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const line = (head: string) => { const a = html.indexOf(head); assert.ok(a >= 0, 'not found in index.html: ' + head); return html.slice(a, html.indexOf('\n', a)); };

const KINDS = Object.keys(R.kind_profile), SETTINGS = ['indoor', 'outdoor'], SEASONS = ['summer', 'winter', 'mid'], FOODS = ['buffet', 'served', 'light', 'none'];
const TABLE_GROUP = new Set(Object.keys(CAT).filter((id) => CAT[id].group === 'tables'));
const qty = (o: any, id: string) => o.lines.filter((l: any) => l.id === id).reduce((s: number, l: any) => s + l.qty, 0);
const grp = (o: any, g: string) => o.lines.filter((l: any) => l.group === g).reduce((s: number, l: any) => s + l.qty, 0);
const extras = Object.keys(CAT).filter((id) => !['tables', 'seating', 'tableware'].includes(CAT[id].group));
let runs = 0, checks = 0;
const run = (inp: any) => { runs++; return E.compute(inp); };

// 1 + 3: one output on its own
const sound = (o: any, tag: string) => {
  for (const l of o.lines) {
    assert.ok(Number.isInteger(l.qty) && l.qty > 0, `${tag}: ${l.id} qty ${l.qty}`);
    assert.ok(CAT[l.id], `${tag}: ${l.id} is not in the catalog`);
  }
  assert.equal(new Set(o.lines.map((l: any) => l.id + '|' + (l.color || ''))).size, o.lines.length, `${tag}: a line twice`);
  for (const k of ['seated', 'tables', 'chairs', 'guests']) assert.ok(Number.isInteger(o[k]) && o[k] >= 0, `${tag}: ${k} ${o[k]}`);
  assert.ok(o.seated <= o.guests, `${tag}: seated ${o.seated} of ${o.guests}`);
  assert.ok(o.chairs >= o.seated, `${tag}: chairs ${o.chairs} < seated ${o.seated}`);
  assert.ok(!o.seated || o.tables * o.per_table >= o.seated, `${tag}: ${o.tables} tables of ${o.per_table} for ${o.seated} seated`);
  const dining = o.lines.filter((l: any) => TABLE_GROUP.has(l.id)).reduce((s: number, l: any) => s + l.qty, 0);
  if (grp(o, 'seating') > 0 || grp(o, 'textile') > 0) assert.ok(dining > 0, `${tag}: chairs or cloths with no dining table`);
  assert.ok(grp(o, 'textile') <= dining, `${tag}: more cloths than tables`);
  checks++;
};

// 5: tableware matches its set; the builder's dish price is the set's share (index.html setShare/priceOf)
const wareSets: Record<string, Record<string, number>> = { full: R.tableware, light: R.tableware_light, none: R.tableware_none };
const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
let cur: any = null; // the output the builder's engOut() returns; one compiled builder for every run
const builderPrice = new Function('window', 'engOut', 'P', 'S', line('const setShare=') + '\n' + line('const priceOf=') + '\nreturn priceOf;')(
  { CaesarEngine: E }, () => cur, { dish: { p: 14 } }, { guests: 40 });
const builder = (o: any) => { cur = o; return builderPrice; };
const ware = (o: any, tag: string) => {
  const set = o.tableware_set;
  if (!set) return;
  assert.ok(wareSets[set], `${tag}: tableware_set ${set}`);
  const ids = o.lines.filter((l: any) => l.group === 'tableware').map((l: any) => l.id === 'cup-soft' ? 'cup' : l.id);
  for (const id of ids) assert.ok(id === 'cutlery-set' ? wareSets[set].fork || wareSets[set].knife : wareSets[set][id], `${tag}: ${id} is not in the ${set} set`);
  const share = set === 'full' ? 1 : sum(wareSets[set]) / sum(R.tableware);
  assert.equal(builder(o)('dish'), Math.round(14 * share * 100) / 100, `${tag}: dish price for the ${set} set`);
  checks++;
};

// 6: the server's list is the api's engine on cleanInput of what the phone sends; same ids and numbers as the screen
const same = (inp: any, o: any, tag: string) => {
  const c: any = checkLines(S, cleanInput(inp, inp.guests, inp.date || ''), []);
  assert.ok(c && c.checked, `${tag}: server list not checked`);
  assert.deepEqual(c.lines.map((l: any) => [l.id, l.q]), o.lines.map((l: any) => [l.id, l.qty]), `${tag}: the server's list differs from the screen`);
  for (const l of c.lines) assert.ok(!('price' in l) && !('p' in l), `${tag}: a price in the server's line ${l.id}`);
  checks++;
};

// 7: every id the engine lists, priced 0 in the catalog, reads as "the rep gives the price"
const price0 = new Function('P', 'S', 'engOut', 'window', line('const nis=') + '\n' + line('const NO_PRICE=') + '\n' + line('const priceTxt=') + '\n' + line('const setShare=') + '\n' + line('const priceOf=') + '\nreturn {priceOf, priceTxt, NO_PRICE};')(
  new Proxy({}, { get: () => ({ p: 0 }) }), { guests: 40 }, () => null, {});
const seen = new Set<string>();

// the main walk: kind x setting x season x food, guests 1..500 one at a time
const walk = (tag: string, base: (g: number) => any, every: (g: number, inp: any, o: any) => void = () => {}) => {
  let prev: any = null;
  for (let g = 1; g <= 500; g++) {
    const inp = base(g), o = run(inp), at = `${tag} g=${g}`;
    sound(o, at); ware(o, at);
    for (const l of o.lines) seen.add(l.id);
    if (prev) {
      assert.ok(o.seated >= prev.seated, `${at}: seated dropped ${prev.seated} -> ${o.seated}`);
      assert.ok(o.tables >= prev.tables, `${at}: tables dropped ${prev.tables} -> ${o.tables}`);
      assert.ok(o.chairs >= prev.chairs, `${at}: chairs dropped ${prev.chairs} -> ${o.chairs}`);
    }
    if (g % 7 === 0) every(g, inp, o);
    prev = o;
  }
};
const noFits = (inp: any, o: any, tag: string) => {
  // fits on: no floor for any extra, nor for the chosen table and chair. Extras may go; the seating never does (#452).
  const f = run(Object.assign({}, inp, { fits: Object.fromEntries(extras.concat(['tb-oak', 'ch-byron']).map((id) => [id, false])) }));
  sound(f, tag + ' fits');
  assert.deepEqual([f.seated, f.tables, f.chairs, qty(f, 'tb-oak'), qty(f, 'ch-byron')], [o.seated, o.tables, o.chairs, qty(o, 'tb-oak'), qty(o, 'ch-byron')], `${tag}: fits changed the seating`);
  for (const l of f.lines) assert.ok(!extras.includes(l.id) || l.group === 'textile' || l.rule === 'want', `${tag}: ${l.id} stayed with no floor`);
  checks++;
};

for (const kind of KINDS) for (const setting of SETTINGS) for (const season of SEASONS) for (const food of FOODS) {
  const ev = { kind, setting, season, food, time: season === 'summer' && setting === 'outdoor' ? 'day' : 'evening' };
  const base = (g: number) => ({ guests: g, date: '', event: Object.assign({ layout: 'rows', style: '' }, ev), table: 'tb-oak', chair: 'ch-byron', cloth: 'style', tableware: 'ask', off: [], want: [], mine: [], asked: [] });
  walk(`${kind}/${setting}/${season}/${food}`, base, (g, inp, o) => { same(inp, o, `${kind}/${setting}/${season}/${food} g=${g}`); noFits(inp, o, `${kind}/${setting}/${season}/${food} g=${g}`); });
}
// seating answers ("some sit, some stand", "mostly standing") and the standing layout
for (const kind of KINDS) for (const food of FOODS) for (const seating of ['mixed', 'standing']) {
  walk(`${kind}/${food}/${seating}`, (g) => ({ guests: g, event: { kind, food, seating, setting: 'outdoor', season: 'mid', time: 'evening', layout: 'rows' }, table: 'tb-oak', chair: 'ch-byron' }));
}
for (const kind of KINDS) {
  walk(`${kind}/bar layout`, (g) => ({ guests: g, event: { kind, food: 'light', setting: 'outdoor', season: 'mid', time: 'evening', layout: 'bar' } }),
    (g, inp, o) => { assert.equal(o.seated, 0); assert.ok(qty(o, R.bar_table.table) > 0, `${kind} bar g=${g}: no high tables`); checks++; });
}
// 4: round tables with a long-table request stay in rows, at every size
for (const table of R.round_tables) for (const kind of ['wedding', 'holiday', 'family', 'company']) {
  walk(`${kind}/${table}/long`, (g) => ({ guests: g, event: { kind, food: 'served', setting: 'outdoor', season: 'mid', time: 'evening', layout: 'long' }, table, chair: 'ch-louis' }),
    (g, inp, o) => {
      const tl = o.lines.find((l: any) => l.id === table);
      if (tl) assert.ok(!/ארוך/.test(tl.reason), `${table} g=${g}: ${tl.reason}`);
      assert.ok(!o.lines.some((l: any) => /מחוברים לשולחן ארוך/.test(l.reason)), `${table} g=${g}: a line says joined`);
      checks++;
    });
}

// 7, once per id: everything the engine ever listed, at price 0, shows no number; the server's files show no price at all
for (const id of new Set([...seen, ...Object.keys(CAT)])) {
  assert.equal(price0.priceTxt(price0.priceOf(id) * 3), price0.NO_PRICE, `${id} at price 0 shows a price`);
  checks++;
}
for (const f of ['lines.ts', 'deliver.ts', 'mail.ts']) assert.ok(!fs.readFileSync(path.join(ROOT, 'supabase/functions/api', f), 'utf8').includes('₪'), `${f} writes a price`);

const ms = Date.now() - t0;
// the budget is 10 seconds; on a shared CI runner timing varies, so it is checked on a developer's machine only
if (!process.env.CI) assert.ok(ms < 10000, `took ${ms} ms, over 10 seconds`);
console.log(`engine property test: ${runs} engine runs, ${checks} checks, ${seen.size} different items listed, ${ms} ms`);
