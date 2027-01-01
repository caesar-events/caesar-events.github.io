// Run: node --experimental-strip-types tests/lounge-count.test.mts
// (1.1.2027) Noam on live: "תוסיף עוד פינות לאונג׳" changed nothing; and "אני לא רוצה שולחנות עם אורחים, אני רוצה שהכל יהיה
// פינות עם ספות ופינות ישיבה". input.lounge is the count of lounge sets; event.seating 'lounge' is the no-tables wish (docs/contract.md).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { checkLines, cleanInput } from '../supabase/functions/api/lines.ts';
const require = createRequire(import.meta.url);
const E = require('../engine/engine.js'), SP = require('../spec/spec.js');
const R = JSON.parse(fs.readFileSync('engine/rules.json', 'utf8'));
E.use(R, JSON.parse(fs.readFileSync('engine/catalog.json', 'utf8')));
let n = 0; const t = (name: string, f: () => void) => { f(); n++; };
const q = (o: any, id: string) => (o.lines.find((l: any) => l.id === id) || { qty: 0 }).qty;
const SET = Object.keys(R.lounge_corner.items);
const KINDS = Object.keys(R.kind_profile), SEATS = ['', 'full', 'mixed', 'standing'];
const base = (g: number, kind: string, seating: string, more: any = {}) => ({ guests: g, event: { kind, seating, time: 'evening', setting: 'outdoor', food: 'buffet' }, ...more });

t('left out, the list is word for word as before', () => {
  assert.equal(E.lounge, true);
  for (const g of [10, 30, 60, 100]) for (const kind of KINDS) for (const seating of SEATS) {
    const a = E.compute(base(g, kind, seating)), b = E.compute(base(g, kind, seating, { lounge: undefined }));
    assert.deepEqual(a.lines, b.lines);
    assert.equal(a.seating_lounge, false);
    const onList = a.lines.filter((l: any) => a.lounge_set.includes(l.id));
    assert.ok(onList.every((l: any) => l.qty % a.lounge_sets === 0 || a.lounge_sets === 0), `${g} ${kind} ${seating}`);
  }
});

t('lounge 3 gives three of each piece of the set, on top of a table seat for every guest', () => {
  for (const g of [10, 40, 60, 100]) for (const kind of ['wedding', 'company', 'family', 'birthday']) for (const seating of SEATS) {
    const o = E.compute(base(g, kind, seating, { lounge: 3 }));
    assert.equal(o.lounge_sets, 3);
    const set = o.lounge_set;
    assert.ok(set.length >= 2, 'the set has its pieces');
    for (const id of set) assert.equal(q(o, id) % 3, 0, `${g} ${kind} ${seating} ${id}`);
    assert.ok(o.chairs >= g && o.tables === Math.ceil(g / 10), `${g} ${kind} ${seating}: a table seat each`);
    const line = o.lines.find((l: any) => set.includes(l.id));
    assert.match(line.reason, /3 פינות ישיבה, כמו שביקשתם/);
  }
  const w = E.compute(base(40, 'wedding', '', { lounge: 3 }));
  assert.deepEqual(SET.map(id => q(w, id)), SET.map(id => 3 * R.lounge_corner.items[id]));
});

t('lounge 0 takes the set off; a picked model replaces the set\'s sofa; hand counts on the set give way', () => {
  const o = E.compute(base(60, 'company', 'standing', { lounge: 0 }));
  assert.equal(o.lounge_sets, 0);
  assert.ok(SET.every(id => q(o, id) === 0) && SET.every(id => o.removed.some((r: any) => r.id === id)));
  const m = E.compute(base(40, 'wedding', '', { lounge: 2, want: ['sofa'] }));
  assert.equal(q(m, 'sofa'), 2); assert.equal(q(m, 'sofam'), 0);
  const h = E.compute(base(60, 'company', 'standing', { lounge: 2, hand_qty: { sofam: 7, arm: 1 } }));
  assert.equal(q(h, 'sofam'), 2); assert.equal(q(h, 'arm'), 2);
});

t("no tables with guests, only lounge corners (Noam's own sentence)", () => {
  for (const g of [10, 23, 40, 100]) {
    const o = E.compute(base(g, 'wedding', 'lounge'));
    assert.equal(o.tables, 0); assert.equal(o.chairs, 0); assert.equal(o.seating_lounge, true);
    assert.ok(!o.lines.some((l: any) => l.group === 'tables' || (l.group === 'seating' && /^ch-/.test(l.id))), `${g}: no dining table or chair`);
    assert.equal(o.lounge_sets, Math.ceil(g / R.lounge_corner.seats));
    assert.ok(o.lounge_sets * R.lounge_corner.seats >= g);
    assert.ok(o.assumptions.some((a: string) => /בלי שולחנות אורחים/.test(a)));
  }
  const few = E.compute(base(40, 'wedding', 'lounge', { lounge: 4 }));
  assert.equal(few.lounge_sets, 4); assert.ok(few.assumptions.some((a: string) => /מושיבות כ-20 מתוך 40/.test(a)));
  // a seating the chat only guessed is never the no-tables wish: the tables stay (code's review, 1.1)
  const g = E.compute({ guests: 40, event: { kind: 'wedding', seating: 'lounge', guessed: ['seating'] } });
  assert.equal(g.tables, 4); assert.ok(g.chairs >= 40); assert.equal(g.seating_lounge, false);
  const gs: any = checkLines(E, cleanInput({ guests: 40, event: { kind: 'wedding', seating: 'lounge', guessed: ['seating'] }, table: 'tb-oak', chair: 'ch-nap', off: [], want: [], mine: [] }, 40), []);
  assert.equal((gs.lines.find((l: any) => l.id === 'tb-oak') || {}).q, 4, 'the order keeps the tables too');
  // every other seating keeps a table seat for every guest
  for (const seating of SEATS) assert.equal(E.compute(base(40, 'wedding', seating)).chairs >= 40, true);
});

t('the order and the spec read the same count (server rerun, lines.ts)', () => {
  const inp = { ...base(40, 'wedding', ''), table: 'tb-oak', chair: 'ch-nap', cloth: 'style', tableware: 'ask', off: [], want: [], mine: [], lounge: 3 };
  const c: any = checkLines(E, cleanInput(inp, 40), []);
  for (const id of SET) assert.equal((c.lines.find((l: any) => l.id === id) || {}).q, 3 * R.lounge_corner.items[id], id);
  const c2: any = checkLines(E, cleanInput({ ...inp, lounge: 99 }, 40), []);
  assert.ok(!c2.lines.some((l: any) => SET.includes(l.id)), 'a count out of range is ignored: the rule decides (none at a wedding of 40)');
  const lo: any = checkLines(E, cleanInput({ ...inp, lounge: undefined, event: { ...inp.event, seating: 'lounge' } }, 40), []);
  assert.ok(!lo.lines.some((l: any) => l.id === 'tb-oak' || l.id === 'ch-nap'), 'no tables on the order either');
  assert.equal((lo.lines.find((l: any) => l.id === 'sofam') || {}).q, 8);
  if (SP.build) { const o = E.compute(inp); const sp = SP.build(o, {}); if (sp && Array.isArray(sp.lines)) assert.equal((sp.lines.find((l: any) => l.id === 'sofam') || {}).qty, 3); }
});

console.log(`${n} lounge count tests passed`);
