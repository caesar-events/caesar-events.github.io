// Run: node tests/engine-wide-sweep.test.js   (no dependencies, a few seconds)
// The wide sweep (14.12): every event kind at 10, 20, 50, 120, 300 and 600 guests, in every season, indoors and outdoors,
// with every food, seating answer, layout and kind of table, checked against the CEO's ratios and the team's decisions:
// 70% seated (95% at a bar mitzvah, everyone at a served meal or a small event), round tables never joined into one long
// table, whole quantities, a chair for every seated guest plus the reserve, and one more guest never takes anything away.
// engine-sweep.test.js covers up to 120 guests; this one goes to the 1,000 the server accepts (over 100 goes to a rep).
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const R = require('../engine/rules.json');
// (29.12) these checks pin the CEO's seat share, which now only sizes the bar tables and lounge corners on top of a seat for
// every guest (rules seat_all, Noam). They run with seat_all off; tests/seat-all.test.js checks the rule that is on.
E.use(Object.assign({}, R, { seat_all: false }), require('../engine/catalog.json'));

const up = x => Math.ceil(x - 1e-9);
const spare = 1 + (R.spare_pct || 0) / 100;
const bad = {};
const fail = (what, tag) => { (bad[what] = bad[what] || { n: 0, first: tag }).n++; };
const KINDS = Object.keys(R.kind_profile).concat(['']);
const SIZES = [10, 20, 50, 120, 300, 600];
// the large pieces: one more guest adds at most one of each (a table, a sofa, a bar, a heater…), or one more lounge corner,
// which can hold two of a piece (the low corner's two pairs of poufs)
const LARGE = new Set(['tables', 'lounge', 'bar', 'buffet', 'comfort']);
const perCorner = Math.max(...Object.values(R.lounge_corner.items), ...Object.values((R.lounge_low || {}).items || {}));
const maxStep = l => l.group === 'lounge' ? perCorner : 1;

// the share the CEO's rules seat, with the team's two floors (everyone at a small event; fewer than alt_min left standing sit too)
function expectedShare(g, ev) {
  let prof = R.kind_profile[ev.kind] || R.kind_profile.other;
  if (ev.seating === 'standing') prof = 'reception';
  if (ev.seating === 'mixed') prof = 'mixed';
  let pct = R.seat_pct[prof] ?? R.seat_pct.reception;
  if (ev.seating === 'full' || (R.served_full_seating && ev.food === 'served' && !ev.seating)) pct = 100;
  return pct;
}

function check(g, ev, table, o) {
  const tag = JSON.stringify({ guests: g, table, ...ev });
  const L = o.lines;
  for (const l of L) {
    if (!Number.isInteger(l.qty) || l.qty <= 0) fail('a quantity that is not a whole number above 0: ' + l.id, tag);
    if (LARGE.has(l.group) && l.qty > up(g / 2)) fail('a large piece for every two guests or more: ' + l.id, tag);
  }
  if (g > R.max_guests && !o.over_max) fail('over the limit and not passed to a rep', tag);
  if (ev.layout === 'bar') {
    if (o.seated !== 0 || L.some(l => l.rule === 'spare_pct')) fail('dining chairs at a standing event', tag);
    if (!L.some(l => l.id === R.bar_table.table)) fail('a standing event with no bar tables', tag);
    return;
  }
  if (o.seated + o.alt !== g) fail('seated and standing do not add up to the guests', tag);
  if (o.tables * o.per_table < o.seated) fail('not enough table places for the seated guests', tag);
  if (o.chairs !== up(o.seated * spare)) fail('chairs are not the seated guests plus the reserve', tag);
  // chairs only at tables: the dining chair line is the seated guests plus the reserve, nothing else adds to it
  const chairLine = L.find(l => l.rule === 'spare_pct');
  if (!chairLine || chairLine.qty !== o.chairs) fail('the chair line differs from the chairs at tables', tag);
  if (ev.layout === 'long' && (R.round_tables || []).includes(table) && L.some(l => /מחוברים/.test(l.reason || ''))) fail('round tables joined into one long table', tag);
  if (ev.layout === 'long' && (R.round_tables || []).includes(table) && !o.assumptions.some(a => /עגולים/.test(a))) fail('round tables with a long-table request and no note', tag);
  const pct = expectedShare(g, ev);
  const share = up(g * pct / 100);
  if (o.seated < share) fail('fewer seated than the CEO\'s share', tag);
  // above the small-event and never-drops floors (at 43 guests 70% is already more than 30), the share is exact
  if (g >= 50 && pct < 100 && g - share >= (R.alt_min || 0) && o.seated !== share) fail(`seated is not ${pct}% at ${g} guests`, tag);
  if (o.alt === 0 && L.some(l => /^(lounge|bar_table)/.test(l.rule || ''))) fail('a lounge or bar table when everyone sits', tag);
}

let runs = 0;
for (const kind of KINDS)
for (const g of SIZES)
for (const season of ['summer', 'winter', 'mid', ''])
for (const setting of ['indoor', 'outdoor', 'both', ''])
for (const food of ['buffet', 'served', 'light', 'none', ''])
for (const seating of ['', 'full', 'mixed', 'standing'])
for (const layout of ['rows', 'long', 'bar'])
for (const table of ['tb-oak', 'tb-round', 'tb-louis-120']) {
  const ev = { kind, season, setting, food, seating, layout, time: 'day' };
  runs++;
  let o;
  try { o = E.compute({ guests: g, event: ev, table }); } catch (e) { fail('throws: ' + e.message, JSON.stringify({ g, ev })); continue; }
  check(g, ev, table, o);
}

// one more guest, at every size from 1 to 600, never takes a piece away and adds at most one large piece of each kind.
// At a standing event the extra stools drop by one when a bar table comes in with its own stools, so stools count with the tables.
const stoolsTotal = o => { const t = o.lines.find(l => l.id === R.bar_table.table), s = o.lines.find(l => l.id === R.bar_table.stool); return (t ? t.qty * R.bar_table.stools_included : 0) + (s ? s.qty : 0); };
for (const kind of ['company', 'mitzvah', 'wedding', 'family', 'birthday'])
for (const seating of ['', 'mixed', 'standing'])
for (const layout of ['rows', 'bar'])
for (const food of ['buffet', 'served', '']) {
  const ev = { kind, season: 'summer', setting: 'outdoor', food, seating, layout, time: 'day' };
  let prev = null;
  for (let g = 1; g <= 600; g++) {
    const o = E.compute({ guests: g, event: ev }); runs++;
    const tag = JSON.stringify({ guests: g, ...ev });
    if (prev) {
      for (const l of prev.lines) {
        const n = o.lines.find(x => x.id === l.id);
        if (l.id === R.bar_table.stool) continue;
        if (!n) fail('one more guest takes a piece away: ' + l.id, tag);
        else if (n.qty < l.qty) fail('one more guest lowers a quantity: ' + l.id, tag);
        else if (LARGE.has(l.group) && n.qty - l.qty > maxStep(l)) fail('one more guest adds more than one: ' + l.id, tag);
      }
      if (stoolsTotal(o) < stoolsTotal(prev)) fail('one more guest takes bar stools away', tag);
    }
    prev = o;
  }
}

const keys = Object.keys(bad);
for (const k of keys) console.log(`FAIL ${k}: ${bad[k].n} times, first ${bad[k].first}`);
assert.equal(keys.length, 0, `${keys.length} kinds of problem in ${runs} runs`);
console.log(`ok, ${runs} runs of the engine, every one sound`);
