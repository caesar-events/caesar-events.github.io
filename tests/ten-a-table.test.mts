// Run: node --experimental-strip-types tests/ten-a-table.test.mts
// Noam, 30.12: "הכלל אצבע החדש זה 10 בשולחן תמיד" / "כל 10 אנשים זה שולחן. אם רשום 45, 5 שולחנות. רשום 40, 4 שולחנות"
// / "תעשה בדיקות לראות שאין שם טעויות". A sweep through the real engine and the server's own rerun (lines.ts): every guest count
// the app takes, every event kind and food, every table model (ours and the site's), and the paths that went wrong on 30.12.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { checkLines, cleanInput } from '../supabase/functions/api/lines.ts';
const require = createRequire(import.meta.url);
const E = require('../engine/engine.js'), SP = require('../spec/spec.js');
const R = JSON.parse(fs.readFileSync('engine/rules.json', 'utf8')), CAT = JSON.parse(fs.readFileSync('engine/catalog.json', 'utf8'));
E.use(R, CAT);
const html = fs.readFileSync('index.html', 'utf8');
const MING = +(/MING=(\d+)/.exec(html) || [])[1], MAXG = R.max_guests;
assert.ok(MING >= 1 && MAXG === 100, 'the app takes ' + MING + ' to ' + MAXG);
const KINDS = Object.keys(R.kind_profile).concat(['']);
const FOODS = ['buffet', 'served', 'light', 'none', ''];
const TABLES = Object.keys(R.per_table).filter(k => /^tb-/.test(k));
const CHAIRS = Object.keys(CAT.items || CAT).filter(k => /^ch-/.test(k));
const need = (g: number) => Math.ceil(g / 10);
const qty = (o: any, id: string) => (o.lines.find((l: any) => l.id === id) || { qty: 0 }).qty;
const as = (id: string) => (R.no_model && R.no_model[id]) || id; // (30.12) a table that is no model is counted as its stand-in
const fails: string[] = [];
let runs = 0;
const check = (what: string, ok: boolean) => { runs++; if (!ok && fails.length < 50) fails.push(what); };

// 1. the rule itself: every table model seats 10, ours and the site's "דגם אחר" tables
for (const id of TABLES) check(`rules per_table ${id} = 10`, R.per_table[id] === 10);
check('per_table_default = 10', R.per_table_default === 10);
const site = JSON.parse(fs.readFileSync('engine/site-catalog.json', 'utf8'));
const siteItems: any[] = Array.isArray(site.items) ? site.items : Object.values(site.items || site);
const siteTables = siteItems.filter(i => i && i.group === 'tables' && Number(i.per_table) > 0);
assert.ok(siteTables.length > 10, 'site tables with a count of diners: ' + siteTables.length);
for (const i of siteTables) check(`site ${i.id} per_table = 10`, Math.round(+i.per_table) === 10);
const siteJson = JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json', 'utf8'));
for (const [id, c] of Object.entries<any>(siteJson.items || siteJson)) if (c && c.p && c.g === 'tables') check(`server site.json ${id} p = 10`, Math.round(+c.p) === 10);

// 2. the engine and the server's rerun: tables = guests / 10 rounded up, a chair at a table for every guest, the same numbers
//    on the list (the screen), in the spec and in the order (lines.ts)
for (let g = MING; g <= MAXG; g++) for (const kind of KINDS) for (const food of FOODS) for (const table of TABLES) {
  const chair = CHAIRS[(g + table.length) % CHAIRS.length];
  const inp = { guests: g, event: { kind, food, time: 'evening', layout: 'rows', style: '' }, table, chair, cloth: 'style', tableware: 'ask', off: [], want: [], mine: [] };
  const o = E.compute(inp), tag = `${g}/${kind || '-'}/${food || '-'}/${table}`;
  check(`${tag}: tables ${o.tables} = ${need(g)}`, o.tables === need(g) && qty(o, as(table)) === need(g));
  check(`${tag}: chairs ${qty(o, chair)} >= ${g}`, qty(o, chair) >= g && o.seated === g);
  if ((g + kind.length + food.length) % 7) continue; // the server's rerun and the spec on a seventh of the cases (they run the same engine)
  const c: any = checkLines(E, cleanInput(inp, g), []);
  const ct = c.lines && c.lines.find((l: any) => l.id === as(table)), cc = c.lines && c.lines.find((l: any) => l.id === chair);
  check(`${tag}: order tables ${ct && ct.q} = ${need(g)}, chairs ${cc && cc.q}`, !!ct && ct.q === need(g) && !!cc && cc.q === qty(o, chair));
  const sp = SP.build ? SP.build(o, {}) : null;
  if (sp && Array.isArray(sp.lines)) { const st = sp.lines.find((l: any) => l.id === as(table)); check(`${tag}: spec tables`, !st || st.qty === need(g)); }
}

// 3. the paths of 30.12: guests changed after the list (40 to 60 and back), after a table model swap, and a saved event opened
//    again with the old counts. A count above 0 that seats fewer than the guests is raised; the engine keeps none of the old one.
for (const table of TABLES) for (const [from, to] of [[40, 60], [60, 40], [45, 100], [100, 10], [10, 45]]) {
  const at = E.compute({ guests: from, table, event: { kind: 'birthday', food: 'served' } });
  const handT = Math.max(1, at.tables - 1), handC = Math.max(1, qty(at, R.defaults.chair) - 2); // the customer lowered both at the old count
  for (const hq of [{}, { [table]: at.tables, [R.defaults.chair]: qty(at, R.defaults.chair) }, { [table]: handT, [R.defaults.chair]: handC }]) {
    const o = E.compute({ guests: to, table, hand_qty: hq, event: { kind: 'birthday', food: 'served' } });
    const tq = qty(o, as(table)), cq = qty(o, R.defaults.chair);
    check(`${table} ${from}->${to} hq ${JSON.stringify(hq)}: seats ${tq * 10} >= ${to}, chairs ${cq}`, tq * 10 >= to && cq >= to);
  }
}
// the page drops the old counts itself on a guest change (seatRecount) and on the general list (hq:{}); and a saved event's old
// table count goes to the engine as hand_qty, which the check above covers
check('page: setGuests calls seatRecount', /function setGuests\(d\)\{[^\n]*seatRecount\(\)/.test(html));
check('page: the site model\'s tables on the list are seated / its count of diners', /const pt=P\[tb\]\.pt,q0=Math\.ceil\(o\.seated\/pt\)/.test(fs.readFileSync('ui/catalog.js', 'utf8')));

// 3b. (30.12, coordinator) the Louis 120 seats under 10, so it is no model: a saved event or a chat pick with it opens on the Louis 160,
//     its saved count moves along, and no Louis 120 stays on the list; a saved small site table (a 75 cm round) is no model either,
//     and the event opens without an error on the app's table, 10 a table
for (const g of [10, 36, 60, 100]) {
  const o = E.compute({ guests: g, table: 'tb-louis-120', hand_qty: { 'tb-louis-120': 2 }, event: { kind: 'wedding' } });
  check(`louis 120 at ${g}: on the louis 160, the saved 2 or more, none of the 120`, qty(o, 'tb-louis-160') === Math.max(need(g), 2) && qty(o, 'tb-louis-120') === 0 && o.assumptions.some((a: string) => /לא מושיב 10/.test(a)));
  const c: any = checkLines(E, cleanInput({ guests: g, event: { kind: 'wedding' }, table: 'tb-louis-120', chair: 'ch-nap', cloth: 'style', tableware: 'ask', off: [], want: [], mine: [] }, g), []);
  check(`louis 120 at ${g}: the order agrees`, !!c.lines && (c.lines.find((l: any) => l.id === 'tb-louis-160') || {}).q === need(g) && !c.lines.some((l: any) => l.id === 'tb-louis-120'));
  const small = siteItems.find(i => i && i.site_id === 710);
  check('the 75 cm round is no model', !!small && !small.per_table);
  const sid = small ? small.id : 'site-710';
  const Es = Object.assign(Object.create(E), { site: siteJson });
  const saved: any = checkLines(Es, cleanInput({ guests: g, event: { kind: 'wedding' }, table: 'tb-oak', chair: 'ch-nap', cloth: 'style', tableware: 'ask', off: [], want: [], mine: [], site: [{ id: sid, q: 1 }] }, g), []);
  check(`saved small site table at ${g}: opens, ${need(g)} oak tables`, !!saved.lines && (saved.lines.find((l: any) => l.id === 'tb-oak') || {}).q === need(g));
  const e2 = E.compute({ guests: g, table: sid, event: { kind: 'wedding' } });
  check(`saved small site table as the table at ${g}: ${need(g)} tables`, e2.tables === need(g));
}
check('site 1287 (the Louis 120 on the site) is no model', !(siteItems.find(i => i && i.site_id === 1287) || {}).per_table);

// 4. Noam's own two numbers
check('45 guests = 5 tables', E.compute({ guests: 45, event: { kind: 'wedding' } }).tables === 5);
check('40 guests = 4 tables', E.compute({ guests: 40, event: { kind: 'wedding' } }).tables === 4);

assert.deepEqual(fails, [], `${fails.length} of ${runs} failed`);
console.log(`ten a table: ${runs} checks, 0 failed (guests ${MING}-${MAXG}, ${KINDS.length} kinds, ${FOODS.length} foods, ${TABLES.length} table models, ${siteTables.length} site tables)`);
