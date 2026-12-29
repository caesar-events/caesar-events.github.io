// Run: node tests/engine-monotone.test.js   (no dependencies, about a second)
// One more guest never takes chairs or tables away (rules.seat_never_drops, coordinator's call after the 13.12 sanity sweep).
// Walks every event type, seating answer, food and layout from 1 to 150 guests, one guest at a time.
'use strict';
const path = require('path'), assert = require('assert');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const R1 = require('../engine/rules.json'), C = require('../engine/catalog.json');
// (29.12) these checks pin the CEO's seat share, which now only sizes the bar tables and lounge corners on top of a seat for
// every guest (rules seat_all, Noam). They run with seat_all off; tests/seat-all.test.js checks the rule that is on.
const R = Object.assign({}, R1, { seat_all: false });
E.use(R, C);
const grp = (o, g) => o.lines.filter(l => l.group === g).reduce((s, l) => s + l.qty, 0);
let n = 0; const t = (name, f) => { f(); n++; };

t('seated, chairs and dining tables never go down as guests go up', () => {
  const bad = [];
  for (const kind of Object.keys(R.kind_profile).concat(['']))
  for (const seating of ['', 'full', 'mixed', 'standing'])
  for (const food of ['buffet', 'served', 'light', 'none'])
  for (const layout of ['rows', 'long']) {
    let prev = null;
    for (let g = 1; g <= 150; g++) {
      const o = E.compute({ guests: g, event: { kind, seating, food, layout } });
      const now = { seated: o.seated, chairs: o.chairs, tables: o.tables };
      if (prev) for (const k of Object.keys(now)) if (now[k] < prev[k]) bad.push(`${k} ${prev[k]}→${now[k]} at ${g} ${JSON.stringify({ kind, seating, food, layout })}`);
      prev = now;
    }
  }
  assert.deepStrictEqual(bad.slice(0, 5), [], `${bad.length} drops`);
});

t('the 31st guest keeps the 30 seats and gets a bar table, not a lounge corner', () => {
  const ev = { kind: 'company', food: 'buffet', layout: 'rows' };
  const a = E.compute({ guests: 30, event: ev }), b = E.compute({ guests: 31, event: ev });
  assert.equal(a.seated, 30);
  assert.equal(b.seated, 30);
  assert.equal(b.alt, 1);
  assert.equal(grp(b, 'lounge'), 0);
  assert.ok(b.lines.some(l => l.id === R.bar_table.table));
  assert.ok(b.assumptions.some(x => /לא פחות ממה שהיה יושב באירוע קטן יותר/.test(x)));
});

t('a bar mitzvah of 100 seats the 99 of a bar mitzvah of 99', () => {
  const o = E.compute({ guests: 100, event: { kind: 'mitzvah', food: 'buffet' } });
  assert.equal(o.seated, 99);
  assert.equal(grp(o, 'lounge'), 0);
});

t('fewer than alt_min standing never get a lounge corner; alt_min or more still do', () => {
  for (let g = 1; g <= 150; g++) for (const kind of ['company', 'mitzvah', 'family', 'toast']) {
    const o = E.compute({ guests: g, event: { kind, food: 'buffet' } });
    if (o.alt > 0 && o.alt < R.alt_min) assert.equal(grp(o, 'lounge'), 0, `${kind} ${g}`);
    if (o.alt >= R.alt_min) assert.ok(grp(o, 'lounge') > 0, `${kind} ${g}`);
  }
});

t('the bar layout and full seating are untouched', () => {
  for (const g of [12, 31, 80]) {
    assert.equal(E.compute({ guests: g, event: { kind: 'company', layout: 'bar' } }).seated, 0);
    assert.equal(E.compute({ guests: g, event: { kind: 'wedding' } }).seated, g);
  }
});

t('with seat_never_drops off, the old numbers come back', () => {
  E.use(Object.assign({}, R, { seat_never_drops: false }), C);
  try { assert.equal(E.compute({ guests: 31, event: { kind: 'company', food: 'buffet' } }).seated, 22); }
  finally { E.use(R, C); }
});

t('a new lounge corner only when at least next_at are left over past the last full corner', () => {
  const lc = R.lounge_corner, q = (o, id) => (o.lines.find(l => l.id === id) || { qty: 0 }).qty;
  assert.equal(lc.next_at, 10);
  const want = a => a < R.alt_min ? 0 : Math.max(1, Math.floor(a / lc.per) + (a % lc.per >= lc.next_at ? 1 : 0));
  const seen = {};
  let prev = 0;
  for (let g = 1; g <= 150; g++) {
    const o = E.compute({ guests: g, event: { kind: 'company', food: 'buffet', layout: 'rows' } });
    assert.equal(q(o, 'sofam'), want(o.alt), `corners for ${o.alt} away at ${g}`);
    assert.ok(q(o, 'sofam') >= prev, `corners never drop (${g})`); prev = q(o, 'sofam');
    seen[o.alt] = q(o, 'sofam');
  }
  for (const [a, c] of [[25, 1], [29, 1], [30, 2], [45, 2]]) if (a in seen) assert.equal(seen[a], c, `${a} away`);
  assert.equal(want(21), 1); assert.equal(want(30), 2); assert.equal(want(50), 3);
});

t('without next_at, one corner per 20 rounded up comes back', () => {
  E.use(Object.assign({}, R, { lounge_corner: Object.assign({}, R.lounge_corner, { next_at: 0 }) }), C);
  try {
    const o = E.compute({ guests: 70, event: { kind: 'company', food: 'buffet' } });
    assert.equal((o.lines.find(l => l.id === 'sofam') || {}).qty, Math.ceil(o.alt / R.lounge_corner.per));
  } finally { E.use(R, C); }
});

console.log(`all ${n} engine monotone tests passed`);
