// End-to-end quantities with Caesar's site pieces (engine team, 24.12). What the customer's screen counts (ui/catalog.js
// modelLines, real engine/site-catalog.json) and what the server writes for the rep (supabase/functions/api/lines.ts, real
// site.json) must be the same list: small, medium, large and very large events, every event kind and food, the app's table
// and chair or "דגם אחר" (a site table, a site chair, or both), and the guest count changed with the same pick. Checked against
// the CEO's rules as written in engine/rules.json, which this test reads and never changes: tables enough for the seated with
// none spare, chairs = the engine's (seated + 5%), and nothing but the table, chair and cloth lines moves when a model is
// swapped in. No AI, no network. Run: node --experimental-strip-types tests/e2e-site-quantities.test.mts
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
import { checkLines, cleanInput } from '../supabase/functions/api/lines.ts';
const require = createRequire(import.meta.url);
const E = require('../engine/engine.js');
const R = JSON.parse(fs.readFileSync('engine/rules.json', 'utf8')), C = JSON.parse(fs.readFileSync('engine/catalog.json', 'utf8'));
E.use(R, C);
const SITE = JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json', 'utf8'));
const ES = Object.assign(Object.create(E), { site: SITE });
// the screen's own models, chosen by the screen's own rule from the file the screen fetches
const app = fs.readFileSync('ui/catalog.js', 'utf8');
const pick = (re: RegExp) => { const m = re.exec(app); assert.ok(m, String(re)); return m[0]; };
const cat = JSON.parse(fs.readFileSync('engine/site-catalog.json', 'utf8'));
const items: any[] = Array.isArray(cat.items) ? cat.items : Object.values(cat.items);
const SITE_TB: string[] = [], SITE_CH: string[] = [], P: any = {};
for (const i of items) {
  if (!/^site-\d{1,6}$/.test(i.id) || (i.app_ids && i.app_ids.length)) continue;
  const pt = Math.round(+i.per_table || 0);
  if (i.group === 'seating' && /כיסא גובה רגיל/.test(i.site_category || '') && !/^(הדום|שרפרף|פוף)/.test(i.name || '')) { P[i.id] = { n: i.name, pt: 0 }; SITE_CH.push(i.id); }
  else if (i.group === 'tables' && pt > 0 && pt <= 40 && !i.with_chairs) { P[i.id] = { n: i.name, pt }; SITE_TB.push(i.id); }
}
assert.ok(/i\.group==='tables'&&pt>0&&pt<=40&&!i\.with_chairs/.test(app) && /כיסא גובה רגיל/.test(app), 'the screen still picks its models this way');
const S: any = { layout: '', pick: {} };
const g: any = {};
new Function('g', 'E', 'S', 'P', 'SITE_TB', 'SITE_CH', `const ENG_OK=true,CaesarEngine=E;let modelOn,modelOff,modelLines;
  ${pick(/^modelOn=[^\n]*/m)};${pick(/^modelOff=[^\n]*/m)};${pick(/^modelLines=function\(inp,o\)\{[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*/m)}
  g.modelOff=modelOff;g.modelLines=modelLines`)(g, E, S, P, SITE_TB, SITE_CH);
// every model the screen offers is a model on the server too, with the same count of diners
for (const id of SITE_TB) { assert.equal(SITE[id]?.m, 1, id + ' is no table model on the server'); assert.equal(SITE[id].p, P[id].pt, id + ' diners differ'); }
for (const id of SITE_CH) assert.equal(SITE[id]?.m, 1, id + ' is no chair model on the server');
const appTables = Object.keys(C.items || C).filter((k) => (C.items || C)[k].group === 'tables' && !(R.no_model && R.no_model[k])); // (30.12) a table that is no model: tests/ten-a-table.test.mts
const q = (ls: any[], id: string) => ls.filter((l) => l.id === id).reduce((a, l) => a + (l.q ?? l.qty), 0);
const rest = (ls: any[], drop: Set<string>) => ls.filter((l) => !drop.has(l.id) && l.id !== 'tablecloth').map((l) => l.id + ':' + (l.q ?? l.qty)).sort().join(' ');
let n = 0, swapped = 0, tabled = 0; const bad: string[] = [];
const sizes: [string, number[]][] = [['small', [8, 15, 30]], ['medium', [60, 100]], ['large', [180, 300]], ['very large', [600, 1000]]];
for (const [, gs] of sizes) for (const kind of ['wedding', 'brit', 'company', 'birthday', 'mitzvah', 'family']) for (const food of ['served', 'buffet', 'light', 'none'])
for (const swap of ['', 'tbs', 'chs', 'both']) for (const [gi, guests] of gs.entries()) {
  const t = appTables[(guests + kind.length) % appTables.length];
  S.pick = { table: t, chair: 'ch-byron' };
  if (swap === 'tbs' || swap === 'both') S.pick.tbs = SITE_TB[(guests * 7 + food.length) % SITE_TB.length];
  if (swap === 'chs' || swap === 'both') S.pick.chs = SITE_CH[(guests * 3 + kind.length) % SITE_CH.length];
  // the guest count changes with the same pick (the first size of each band goes to the next, then back)
  for (const gg of [guests, gs[(gi + 1) % gs.length], guests]) {
    n++;
    const off = g.modelOff();
    const ein = { guests: gg, event: { kind, food }, table: t, chair: 'ch-byron', cloth: false, tableware: 'yes', off, want: [], mine: [] };
    const o = E.compute(ein), screen = g.modelLines(ein, o);
    if (swap) { assert.ok(screen.length === (swap === 'both' ? 2 : 1) || !(o.seated > 0), 'the screen made no model line ' + swap); swapped += screen.length; }
    const site = screen.map((l: any) => ({ id: l.id, q: l.qty }));
    const inp = cleanInput({ ...ein, site }, gg)!; const c: any = checkLines(ES, inp, []);
    const tag = `${gg} ${kind} ${food} ${t} ${swap || 'app'}`;
    if (c.error) { bad.push('server error ' + tag); continue; }
    // the screen's count is the server's count, line by line
    for (const l of screen) if (q(c.lines, l.id) !== l.qty) bad.push(`screen ${l.id}:${l.qty} vs server ${q(c.lines, l.id)} ${tag}`);
    if (o.seated > 0) {
      tabled++;
      const tb = S.pick.tbs || t, per = S.pick.tbs ? P[tb].pt : o.per_table, tq = q(c.lines, tb);
      if (tq * per < o.seated) bad.push(`too few tables ${tq}x${per}<${o.seated} ${tag}`);
      if ((tq - 1) * per >= o.seated) bad.push(`a spare table ${tq}x${per} for ${o.seated} ${tag}`);
      const cq = q(c.lines, S.pick.chs || 'ch-byron');
      if (cq !== o.chairs) bad.push(`chairs ${cq} vs ${o.chairs} ${tag}`);
      if (o.chairs !== Math.ceil(o.seated * 1.05) && o.chairs !== Math.round(o.seated * 1.05)) bad.push(`chairs ${o.chairs} not seated+5% ${tag}`);
      if (S.pick.tbs && q(c.lines, t)) bad.push(`the app's table stays beside the model ${tag}`);
      if (S.pick.chs && q(c.lines, 'ch-byron')) bad.push(`the app's chair stays beside the model ${tag}`);
    }
    // a model changes nothing else: the same list as the app's own table and chair, but for those lines
    if (swap) {
      const plain = checkLines(ES, cleanInput({ ...ein, off: [], site: [] }, gg)!, []) as any;
      const drop = new Set([t, 'ch-byron', ...site.map((s: any) => s.id)]);
      if (rest(plain.lines, drop) !== rest(c.lines, drop)) bad.push(`other lines moved ${tag}`);
    }
    if (c.lines.some((l: any) => !(l.q > 0))) bad.push(`a zero line ${tag}`);
  }
}
assert.ok(swapped > 1500 && tabled > 2000, `too few model lines checked (${swapped}, ${tabled})`);
assert.deepEqual(bad.slice(0, 12), [], `${bad.length} of ${n} lists differ`);
console.log(`ok site quantities end to end: ${n} lists, ${swapped} site model lines (4 sizes, 6 kinds, 4 foods, app or site table and chair, guest count changed) match the screen and the CEO's rules`);
