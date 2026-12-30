// Run: node tests/engine-edges.test.js   (no dependencies)
// The edges the 32 sample events and the sweep don't reach (coordinator, 13.12): very small and very large guest counts,
// every month and holiday now that the date decides the season, kids' events, and mixed seating. Rules that must always hold.
'use strict';
const path = require('path'), assert = require('assert');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const R = require('../engine/rules.json'), C = require('../engine/catalog.json');
// (29.12) these checks pin the CEO's seat share, which now only sizes the bar tables and lounge corners on top of a seat for
// every guest (rules seat_all, Noam). They run with seat_all off; tests/seat-all.test.js checks the rule that is on.
E.use(Object.assign({}, R, { seat_all: false }), C);
const CAT = Array.isArray(C.items) ? Object.fromEntries(C.items.map(c => [c.id, c])) : C.items;
const qty = (o, id) => o.lines.filter(l => l.id === id).reduce((s, l) => s + l.qty, 0);
const grp = (o, g) => o.lines.filter(l => l.group === g).reduce((s, l) => s + l.qty, 0);
let n = 0; const t = (name, f) => { f(); n++; };
const sound = (o, tag) => {
  for (const l of o.lines) {
    assert.ok(Number.isInteger(l.qty) && l.qty > 0, `${tag}: ${l.id} qty ${l.qty}`);
    assert.ok(CAT[l.id], `${tag}: ${l.id} not in the catalog`);
  }
  assert.equal(new Set(o.lines.map(l => l.id + '|' + (l.color || ''))).size, o.lines.length, `${tag}: a line twice`);
  assert.ok(o.seated <= o.guests && o.seated >= 0, `${tag}: seated ${o.seated} of ${o.guests}`);
  assert.ok(o.chairs >= o.seated, `${tag}: chairs ${o.chairs} < seated ${o.seated}`);
  assert.ok(!o.seated || o.tables * o.per_table >= o.seated, `${tag}: table seats`);
  assert.ok(!JSON.stringify(o).includes('NaN') && !JSON.stringify(o).includes('undefined'), `${tag}: NaN or undefined in the output`);
};

t('very small and very large guest counts stay sound', () => {
  for (const guests of [0, 1, 2, 3, 9, 10, 11, 29, 30, 31, 99, 100, 101, 150, 300, 500, 999, 1000, 5000, -5, 'abc', null])
    for (const food of ['buffet', 'served', 'light', 'none'])
      for (const seating of ['', 'mixed', 'standing']) {
        const o = E.compute({ guests, event: { kind: 'company', food, seating, setting: 'outdoor', season: 'summer', time: 'day' } });
        sound(o, JSON.stringify({ guests, food, seating }));
        assert.ok(o.guests >= 1 && o.guests <= 1000, 'guests clamped to 1..1000: ' + o.guests);
        assert.equal(o.over_max, o.guests > R.max_guests, 'over_max at ' + guests);
      }
});

t('over the limit, the rep is told once and the list still scales', () => {
  const a = E.compute({ guests: 300, event: { kind: 'wedding', food: 'served' } }), b = E.compute({ guests: 500, event: { kind: 'wedding', food: 'served' } });
  assert.ok(a.over_max && b.over_max);
  assert.equal(a.assumptions.filter(x => x.includes(String(R.max_guests))).length, 1);
  assert.equal(a.seated, 300); assert.equal(b.seated, 500);
  assert.ok(b.tables > a.tables && b.chairs > a.chairs);
});

t('one to three guests: still one table and a chair for each', () => {
  for (const guests of [1, 2, 3]) {
    const o = E.compute({ guests, event: { kind: 'family', food: 'served' } });
    assert.equal(o.seated, guests); assert.ok(o.tables >= 1); assert.ok(o.chairs >= guests);
  }
});

t('every day of the year gives the season of its month', () => {
  const monthOf = {}; for (const [s, ms] of Object.entries(R.season_by_month)) for (const m of ms) monthOf[m] = s;
  for (let d = new Date(Date.UTC(2027, 0, 1)); d < new Date(Date.UTC(2029, 0, 1)); d = new Date(d.getTime() + 864e5)) {
    const iso = d.toISOString().slice(0, 10);
    const o = E.compute({ guests: 60, date: iso, event: { kind: 'company', setting: 'outdoor', season: 'mid', time: 'day', food: 'buffet' } });
    assert.equal(o.season, monthOf[d.getUTCMonth() + 1], iso); assert.equal(o.season_from, 'date', iso);
    // (29.12) a noon event in April or November gets heaters offered, not added (rules heater.edge, tests/engine-edge-heaters.test.js)
    const edge = R.ratios.heater.edge.months.includes(d.getUTCMonth() + 1);
    assert.equal(qty(o, 'heater') > 0, o.season === 'winter' && !edge, iso + ' heaters'); assert.equal(o.offers.some(x => x.id === 'heater'), o.season === 'winter' && edge, iso + ' heaters offered'); assert.equal(qty(o, 'fan') > 0, o.season === 'summer', iso + ' fans');
  }
});

t('a date that is no real day, or not a date, leaves the season to the answer', () => {
  for (const date of ['2027-02-30', '2027-13-01', '2027-00-10', '27-06-10', '2027/06/10', 'מחר', '', null, 20270610]) {
    const o = E.compute({ guests: 60, date, event: { kind: 'company', season: 'winter', setting: 'outdoor' } });
    assert.equal(o.season, 'winter', String(date)); assert.notEqual(o.season_from, 'date', String(date));
  }
});

t('every holiday: its season without a date or answer, the date when there is one, the answer over the holiday', () => {
  for (const [h, s] of Object.entries(R.season_by_holiday)) {
    const o = E.compute({ guests: 60, event: { kind: 'holiday', holiday: h, setting: 'outdoor' } });
    assert.equal(o.season, s, h); assert.equal(o.season_from, 'holiday', h);
    const other = s === 'summer' ? 'winter' : 'summer';
    const a = E.compute({ guests: 60, event: { kind: 'holiday', holiday: h, season: other, setting: 'outdoor' } });
    assert.equal(a.season, other, h + ' answer'); assert.equal(a.season_from, 'answer', h + ' answer');
    const d = E.compute({ guests: 60, date: other === 'summer' ? '2027-07-01' : '2027-01-10', event: { kind: 'holiday', holiday: h, setting: 'outdoor' } });
    assert.equal(d.season, other, h + ' date'); assert.equal(d.season_from, 'date', h + ' date');
  }
  const u = E.compute({ guests: 60, event: { kind: 'holiday', holiday: 'not-a-holiday', setting: 'outdoor' } });
  assert.equal(u.season_from, '');
});

t("kids' events: soft cups and soft bar, never wine glasses; grown-ups with kids keep the usual set", () => {
  const KR = R.kids_event;
  for (const words of ['יום הולדת 8', 'יום הולדת לילד בן 6', 'מסיבת ילדים', 'kids party', 'בת 12']) {
    const o = E.compute({ guests: 40, event: { kind: 'birthday', kind_name: words, food: 'buffet' } });
    sound(o, words);
    for (const [from, to] of Object.entries(KR.tableware_swap)) { assert.equal(qty(o, from), 0, words + ' ' + from); assert.ok(qty(o, to) > 0, words + ' ' + to); }
    assert.ok(o.assumptions.includes(KR.note), words);
  }
  for (const words of ['יום הולדת 40 עם הילדים', 'יום הולדת 13', 'גם ילדים וגם מבוגרים', 'יום הולדת 30']) {
    const o = E.compute({ guests: 40, event: { kind: 'birthday', kind_name: words, food: 'buffet' } });
    assert.ok(!o.assumptions.includes(KR.note), words);
  }
  const w = E.compute({ guests: 40, event: { kind: 'wedding', kind_name: 'חתונה עם ילדים', food: 'buffet' } });
  assert.ok(!w.assumptions.includes(KR.note), 'a wedding is not a kids event');
});

t('mixed seating: some sit, some stand, at every size and kind', () => {
  for (const kind of Object.keys(R.kind_profile)) for (const guests of [10, 31, 45, 60, 100, 300]) {
    const o = E.compute({ guests, event: { kind, seating: 'mixed', food: 'buffet' } });
    sound(o, kind + ' ' + guests);
    const pct = R.seat_pct.mixed ?? R.seat_pct.reception, stand = guests - Math.ceil(guests * pct / 100);
    // a mix seats the mixed share; when fewer than alt_min would stand, everyone gets a chair (CEO: no corner for 3 people)
    assert.equal(o.seated, stand < R.alt_min ? guests : guests - stand, `${kind} ${guests}: seated in a mix`);
    const note = o.assumptions.find(x => x.includes('עומדים'));
    assert.ok(note && note.includes(String(guests)), `${kind} ${guests}: the mix note`);
    if (o.seated === guests) assert.ok(!note.includes(`${guests} מתוך ${guests}`), `${kind} ${guests}: "${note}"`);
  }
});

t('standing: the reception share sits, whatever the kind, and alt_min still rounds a tiny standing group up', () => {
  for (const kind of ['company', 'wedding', 'holiday', 'family']) for (const guests of [10, 31, 50, 100]) {
    const o = E.compute({ guests, event: { kind, seating: 'standing', food: 'light' } });
    sound(o, 'standing ' + kind + ' ' + guests);
    const stand = guests - Math.ceil(guests * R.seat_pct.reception / 100);
    assert.equal(o.seated, stand < R.alt_min ? guests : guests - stand, `standing ${kind} ${guests}`);
  }
});

// round tables never join into one long table (sanity sweep 13.12): the reason doesn't say so, and a note explains the rows
t('a long-table request with round tables keeps rows', () => {
  for (const table of R.round_tables) {
    const o = E.compute({ guests: 40, event: { kind: 'holiday', food: 'served', layout: 'long' }, table });
    const tl = o.lines.find(l => l.id === ((R.no_model && R.no_model[table]) || table)); // (30.12) the Louis 120 opens on its stand-in
    assert.ok(tl && !/ארוך/.test(tl.reason), `${table}: ${tl && tl.reason}`);
    assert.ok(o.assumptions.some(a => /עגולים/.test(a)), table);
  }
  const o = E.compute({ guests: 40, event: { kind: 'holiday', food: 'served', layout: 'long' }, table: 'tb-oak' });
  assert.ok(/מחוברים לשולחן ארוך/.test(o.lines.find(l => l.id === 'tb-oak').reason));
  assert.ok(!o.assumptions.some(a => /עגולים/.test(a)));
  for (const id of R.round_tables) assert.ok(CAT[id] && /עגול/.test(CAT[id].name), id);
});

// fits:{id:false} (no floor for it in the photo) never drops the seating itself, so no chairs or cloths are left without a table
// (sanity sweep 13.12, latent). Other pieces still go, as before.
t('fits never removes the dining tables, their chairs or a standing event\'s bar tables', () => {
  const ev = { kind: 'company', food: 'buffet', setting: 'outdoor', season: 'summer', time: 'evening' };
  const base = E.compute({ guests: 60, event: ev, table: 'tb-oak', chair: 'ch-byron', cloth: true });
  const o = E.compute({ guests: 60, event: ev, table: 'tb-oak', chair: 'ch-byron', cloth: true, fits: { 'tb-oak': false, 'ch-byron': false, sofam: false } });
  assert.equal(qty(o, 'tb-oak'), qty(base, 'tb-oak'));
  assert.equal(qty(o, 'ch-byron'), qty(base, 'ch-byron'));
  assert.equal(qty(o, 'tablecloth'), qty(base, 'tablecloth'));
  assert.ok(qty(o, 'tb-oak') > 0 && qty(o, 'tablecloth') > 0);
  assert.ok(!o.removed.some(r => r.id === 'tb-oak' || r.id === 'ch-byron'), JSON.stringify(o.removed));
  assert.ok(qty(base, 'sofam') > 0 && qty(base, R.bar_table.table) > 0, 'the base event has a lounge corner and a high table');
  { assert.equal(qty(o, 'sofam'), 0); assert.ok(o.removed.some(r => r.id === 'sofam' && /אין מקום/.test(r.reason))); }
  sound(o, 'fits seating');
  const bar = E.compute({ guests: 40, event: Object.assign({}, ev, { layout: 'bar' }), fits: { [R.bar_table.table]: false, [R.bar_table.stool]: false } });
  assert.ok(qty(bar, R.bar_table.table) > 0, 'bar layout keeps its high tables');
  const rows = E.compute({ guests: 60, event: ev, fits: { [R.bar_table.table]: false } });
  assert.equal(qty(rows, R.bar_table.table), 0, 'outside the bar layout a high table with no floor still goes');
  assert.ok(rows.removed.some(r => r.id === R.bar_table.table));
});

console.log(`all ${n} engine edge tests passed`);
