// Run: node tests/engine-ratios.test.js   (no dependencies)
// The counts follow rules.json, whatever its numbers are: when Noam or the CEO changes a ratio, a table size or the
// small-event limit, this test follows the new number instead of breaking, and still catches the engine counting wrong.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const R = require('../engine/rules.json');
// (29.12) these checks pin the CEO's seat share, which now only sizes the bar tables and lounge corners on top of a seat for
// every guest (rules seat_all, Noam). They run with seat_all off; tests/seat-all.test.js checks the rule that is on.
E.use(require('./ceo-rules.js')(R, { seat_all: false }), require('../engine/catalog.json'));
const up = Math.ceil, rt = R.ratios;
const qty = (o, re) => o.lines.filter(l => re.test(l.id)).reduce((s, l) => s + l.qty, 0);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

t('high ratios: buffets, bars, bins, umbrellas, fans and heaters at every guest count from 1 to 100', () => {
  for (let g = 1; g <= 100; g++) {
    const day = E.compute({ guests: g, event: { kind: 'family', food: 'buffet', setting: 'outdoor', season: 'summer', time: 'day' } });
    assert.equal(qty(day, /^buffet/), up(g / rt.buffet.per), `buffets for ${g}`);
    assert.equal(qty(day, /^bar(-|$)/), 0, `no bar at a family meal (${g})`);    // skip_kinds
    assert.equal(qty(day, /^umb/), up(g / rt.umb.per), `umbrellas for ${g}`);
    assert.equal(qty(day, /^fan/), up(g / rt.fan.per), `fans for ${g}`);
    assert.equal(qty(day, /^heat/), 0);
    assert.equal(qty(day, /^bin$/), Math.max(up(g / rt.bin.per), up(g / rt.buffet.per)), `bins for ${g}`);
    const night = E.compute({ guests: g, event: { kind: 'company', food: 'buffet', setting: 'outdoor', season: 'winter', time: 'evening' } });
    assert.equal(qty(night, /^bar(-|$)/), up(g / rt.bar.per), `bars for ${g}`);
    assert.equal(qty(night, /^heat/), up(g / rt.heater.per), `heaters for ${g}`);
    assert.equal(qty(night, /^umb/), 0); assert.equal(qty(night, /^fan/), 0);
    assert.equal(qty(night, /^bin$/), Math.max(up(g / rt.bin.per), up(g / rt.buffet.per) + up(g / rt.bar.per)), `bins with bars for ${g}`);
  }
});

t('small events: everyone sits up to the limit, the share applies one guest above it, and a few left over still sit', () => {
  const max = R.small_full_seating_max;
  for (const kind of ['family', 'company', 'birthday']) {
    const at = E.compute({ guests: max, event: { kind } });
    assert.equal(at.seated, max, `${kind} ${max}`); assert.equal(at.alt, 0);
    assert.ok(at.assumptions.some(a => a.includes(String(max))), 'says why everyone sits');
    const above = E.compute({ guests: max + 1, event: { kind } });
    const pct = R.seat_pct[R.kind_profile[kind]];
    let seated = up((max + 1) * pct / 100); if (max + 1 - seated < R.alt_min) seated = max + 1;
    if (R.seat_never_drops) seated = Math.max(seated, max);   // one more guest never takes chairs away
    assert.equal(above.seated, seated, `${kind} ${max + 1}`);
    // "most stand" or "some sit, some stand" keeps the share even in a small event
    assert.ok(E.compute({ guests: max, event: { kind, seating: 'mixed' } }).alt > 0, `${kind} mixed ${max}`);
  }
  for (let g = 1; g <= 100; g++) {
    const o = E.compute({ guests: g, event: { kind: 'company' } });
    if (o.alt > 0 && o.alt < R.alt_min) {
      // only when seating never drops: a few guests left over get bar tables, not a lounge corner
      assert.ok(R.seat_never_drops, `never fewer than ${R.alt_min} away from the tables (${g})`);
      assert.equal(qty(o, /^(sofam|pouf|arm|coffee)$/), 0, `no lounge for ${o.alt} standing (${g})`);
      assert.ok(qty(o, /^hibar$/) > 0, `a bar table for ${o.alt} standing (${g})`);
    }
  }
});

t('every table type: tables follow its seats per table, round tables bring their own cloth, the rest only when needed', () => {
  for (const [table, per] of Object.entries(require('./ceo-rules.js')(R).per_table)) for (const g of [6, 30, 47, 100]) {
    const o = E.compute({ guests: g, table, event: { kind: 'wedding' } });     // a wedding seats everyone
    assert.equal(o.seated, g);
    assert.equal(qty(o, new RegExp('^' + table + '$')), up(g / per), `${table} for ${g}`);
    const cloths = qty(o, /^tablecloth$/);
    if ((R.cloth_included || []).includes(table)) assert.equal(cloths, 0, `${table} comes with its cloth`);
    else if ((R.cloth_needed || []).includes(table)) assert.equal(cloths, up(g / per), `${table} needs a cloth each`);
    else assert.equal(cloths, 0, `${table} goes out bare`);
  }
  const long = E.compute({ guests: 24, table: 'tb-oak', event: { kind: 'wedding', layout: 'long' } });
  assert.ok(long.lines.find(l => l.id === 'tb-oak').reason.includes('שולחן ארוך'), 'a long table says so');
  const bar = E.compute({ guests: 40, event: { kind: 'company', layout: 'bar' } });
  assert.equal(bar.seated, 0); assert.equal(qty(bar, /^hibar$/), up(40 / R.bar_table.per));
});

// (next release, coordinator) a bar the customer asked for or picked at an event whose rule adds none comes by the CEO's ratio,
// one per rt.bar.per guests, and never on top of the bars the ratio already put on the list
t('a bar asked for at a family meal or with no food comes by the ratio, never doubled', () => {
  for (const g of [1, 10, 20, 21, 40, 60, 99, 120]) {
    for (const event of [{ kind: 'family', food: 'buffet' }, { kind: 'wedding', food: 'none' }]) {
      const o = E.compute({ guests: g, want: ['bar'], asked: ['bar'], mine: [], event });
      assert.equal(qty(o, /^bar(-|$)/), up(g / rt.bar.per), `asked bar, ${event.kind}/${event.food}, ${g} guests`);
      assert.equal(E.compute({ guests: g, event }).lines.filter(l => /^bar(-|$)/.test(l.id)).length, 0, `no bar unasked (${g})`);
    }
    const ratio = E.compute({ guests: g, want: ['bar'], asked: ['bar'], mine: [], event: { kind: 'wedding', food: 'buffet' } });
    assert.equal(qty(ratio, /^bar(-|$)/), up(g / rt.bar.per), `no second bar on the ratio's (${g})`);
  }
});
// (next release, coordinator 28.12) a number the customer named wins over the ratio, and "בלי בר" takes every bar model off for good
t('a named number of bars wins; no bar means none, in any model, and the bins stay', () => {
  for (const event of [{ kind: 'wedding', food: 'buffet', style: 'קלאסי' }, { kind: 'family', food: 'buffet' }, { kind: 'wedding', food: 'buffet', style: 'יווני' }]) {
    for (const n of [1, 2, 4]) {
      const o = E.compute({ guests: 60, want: ['bar'], asked: ['bar'], asked_qty: { bar: n }, mine: [], event });
      assert.equal(qty(o, /^bar(-(?!stool)|$)/), n, `named ${n} bars, ${event.kind}`);
    }
    const none = E.compute({ guests: 60, off: ['bar'], event });
    assert.equal(qty(none, /^bar(-(?!stool)|$)/), 0, `no bar, ${event.kind}/${event.style || ''}`);
    assert.equal(qty(none, /^bin/), up(60 / rt.bin.per), 'bins still per guest');
    const wanted = E.compute({ guests: 60, off: ['bar'], want: ['bar'], asked: ['bar'], event });
    assert.equal(qty(wanted, /^bar(-(?!stool)|$)/), 0, 'off wins over an old ask');
  }
  // a nonsense number is ignored, the ratio stands
  for (const bad of [0, -1, 2.5, '3', 1000]) {
    const o = E.compute({ guests: 60, asked_qty: { bar: bad }, event: { kind: 'wedding', food: 'buffet' } });
    assert.equal(qty(o, /^bar(-(?!stool)|$)/), up(60 / rt.bar.per), `bad count ${bad}`);
  }
  // high bar tables and stools at a standing event are seating, not drinks bars: "no bar" leaves them
  const st = E.compute({ guests: 60, off: ['bar'], event: { kind: 'wedding', food: 'buffet', layout: 'bar', seating: 'standing' } });
  assert.ok(qty(st, new RegExp('^' + R.bar_table.table + '$')) > 0, 'high bar tables stay');
});
// (release 10, design's shop list) a count the customer set with − and + wins, 0 takes the line off, the cloths follow the tables,
// and a count below what the seated need goes through with a line for the rep
t('hand_qty: the customer count wins, 0 removes, cloths follow, a short count is noted', () => {
  const ev = { kind: 'wedding', food: 'buffet', style: 'קלאסי' };
  const base = E.compute({ guests: 60, event: ev, table: 'tb-oak', chair: 'ch-byron', cloth: true });
  const o = E.compute({ guests: 60, event: ev, table: 'tb-oak', chair: 'ch-byron', cloth: true, hand_qty: { 'tb-oak': 4, 'ch-byron': 70, 'bar-white': 0, umb: 3 } });
  const line = id => o.lines.find(l => l.id === id);
  assert.equal(line('tb-oak').qty, 4); assert.ok(line('tb-oak').hand); assert.equal(line('tb-oak').origin, 'picked');
  assert.ok(line('tb-oak').reason.includes(`(לפי החישוב שלנו: ${base.tables})`));
  assert.equal(line('ch-byron').qty, 70);
  assert.equal(line('tablecloth').qty, 4, 'cloths follow the tables the customer set');
  assert.ok(!line('bar-white') && o.removed.some(r => r.id === 'bar-white'));
  assert.equal(line('umb').qty, 3); assert.equal(line('umb').reason, '3 כמו שקבעתם');
  assert.equal(o.tables, 4);
  assert.ok(o.assumptions.some(a => a.startsWith('נבחרו 4 שולחנות')), 'a short table count is noted');
  assert.ok(!o.assumptions.some(a => a.startsWith('נבחרו 70 כיסאות')), 'enough chairs: no note');
  // nonsense is dropped: unknown ids, fractions, negatives, strings, over 5000
  const z = E.compute({ guests: 60, event: ev, hand_qty: { nope: 4, heater: 2.5, fan: -1, umb: '3', tablecloth: 5001 } });
  assert.ok(!z.lines.some(l => l.hand), 'nothing set');
  for (const bad of [null, [], 'x', 7]) assert.ok(!E.compute({ guests: 60, event: ev, hand_qty: bad }).lines.some(l => l.hand));
});
// (code's review 28.12) a word from the page that is one of an object's built-in names is never a piece, a kind or a holiday
t('built-in names ("constructor", "__proto__", "toString") pass as nothing', () => {
  const plain = E.compute({ guests: 40, event: { kind: 'family', food: 'buffet' } });
  for (const k of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
    const o = E.compute({ guests: 40, table: k, chair: k, want: [k], mine: [k], asked: [k], off: [], fits: { [k]: false }, hand_qty: { [k]: 3 },
      event: { kind: k, style: k, holiday: k, food: 'buffet' } });
    assert.ok(o.lines.every(l => /^[a-z0-9-]+$/.test(l.id) && l.id !== k), k);
    assert.equal(typeof o.profile, 'string', `profile for ${k}`);
    assert.equal(typeof o.per_table, 'number');
    assert.ok(!o.lines.some(l => l.hand), `no hand count for ${k}`);
    assert.equal(o.lines.find(l => l.group === 'tables').id, plain.lines.find(l => l.group === 'tables').id);
    const w = E.compute({ guests: 40, date: '2027-01-20', event: { kind: 'family', season: k } });
    assert.ok(!w.assumptions.some(a => /function|native code|\[object/.test(a)), `season ${k} with a date`);
  }
});
console.log(n, 'tests passed');

// (28.12, spec) a drinks bar the customer picked is the model of the ratio's bars, never a second bar
{
  const E = require('../engine/engine.js'); E.use(require('./ceo-rules.js')(require('../engine/rules.json'), { seat_all: false }), require('../engine/catalog.json'));
  const bars = o => o.lines.filter(l => /^bar(-(?!stool)|$)/.test(l.id)).map(l => `${l.id}x${l.qty}`).join(',');
  const base = { guests: 60, event: { kind: 'wedding', food: 'buffet', style: 'כפרי' } };
  const plain = bars(E.compute(base));
  assert.equal(plain, 'barx3', 'the CEO ratio: 3 bars for 60 guests in the style model');
  const o = E.compute({ ...base, bar_pick: 'bar-white' });
  assert.equal(bars(o), 'bar-whitex3', 'the picked model takes the ratio\'s place, the count stays');
  assert.equal(o.lines.find(l => l.id === 'bar-white').origin, 'picked');
  assert.equal(bars(E.compute({ ...base, bar_pick: 'barstool-cross' })), 'barx3', 'a bar stool is no drinks bar');
  assert.equal(bars(E.compute({ ...base, bar_pick: 'constructor' })), 'barx3', 'an id not in the catalog passes as nothing');
  assert.equal(bars(E.compute({ ...base, off: ['bar'], bar_pick: 'bar-white' })), '', '"בלי בר" still removes every bar');
  // a specific model tapped after the default "bar" in want wins over it (it was first-in-want before)
  assert.equal(bars(E.compute({ ...base, want: ['bar', 'bar-white'], mine: ['bar-white'] })), 'bar-whitex3');
  console.log('ok bar_pick: a picked bar counts toward the ratio');
}

// (release 10, design + viz) a whole kind set to 0 on the cards comes out as none, never as missing: tables 0 / chairs 0, no line,
// no cloth, and a line for the rep, so the picture order and the spec get 0 and nothing falls back to a default count
{
  const E = require('../engine/engine.js'); E.use(require('./ceo-rules.js')(require('../engine/rules.json'), { seat_all: false }), require('../engine/catalog.json'));
  const b = { guests: 60, event: { kind: 'birthday', food: 'buffet' } };
  const a = E.compute(b), t = a.lines.find(l => l.group === 'tables').id, c = a.lines.find(l => l.group === 'seating').id;
  const o = E.compute({ ...b, hand_qty: { [t]: 0, [c]: 0 } });
  assert.strictEqual(o.tables, 0); assert.strictEqual(o.chairs, 0);
  assert.ok(!o.lines.some(l => l.group === 'tables' || l.group === 'seating' || l.group === 'textile'), 'no table, chair or cloth line');
  assert.deepStrictEqual(o.removed.map(r => r.id).sort(), [t, c].sort());
  assert.ok(o.assumptions.some(x => x.startsWith('בחרתם בלי שולחנות אוכל')) && o.assumptions.some(x => x.startsWith('בחרתם בלי כיסאות')), 'the rep reads why');
  const ot = E.compute({ ...b, hand_qty: { [t]: 0 } });
  assert.strictEqual(ot.tables, 0); assert.strictEqual(ot.chairs, a.chairs, 'chairs alone stay at the count');
  const o1 = E.compute({ ...b, hand_qty: { [t]: 1, [c]: 1 } });
  assert.strictEqual(o1.tables, 1); assert.ok(o1.assumptions.some(x => x.startsWith('נבחר שולחן אחד, שמושיב')) && o1.assumptions.some(x => x.startsWith('נבחר כיסא אחד')), 'one reads in the singular');
  console.log('ok hand_qty 0 for a whole kind is none');
}

// (28.12, engine's sweep of the 32 samples) a line above 1000 still takes the customer's − and +: 350 guests at a buffet
// count 1,104 plates, and a cap of 1000 dropped 1,105 (and the page's + went down to 1000)
{ const b = { guests: 350, event: { kind: 'mimouna', setting: 'outdoor', season: 'mid', time: 'evening', food: 'buffet', style: 'קלאסי' } };
  const base = qty(E.compute(b), /^plate$/); assert.ok(base > 1000, 'the sample counts over 1000 plates: ' + base);
  for (const n of [base + 1, base - 1, 5000]) { const o = E.compute({ ...b, hand_qty: { plate: n } }), l = o.lines.find(x => x.id === 'plate');
    assert.strictEqual(l.qty, n, 'plate ' + n); assert.ok(l.hand && l.origin === 'picked', 'set by hand'); }
  assert.strictEqual(qty(E.compute({ ...b, hand_qty: { plate: 5001 } }), /^plate$/), base, 'above 5000 is dropped');
  console.log('ok a count above 1000 is the customer\'s too');
}

// (release 12) a place the short chat only guessed: what hangs on it is offered, not added; the customer's own word adds it
{ const ev = { kind: 'wedding', setting: 'outdoor', season: 'winter', time: 'evening', food: 'buffet', style: 'כפרי' };
  const said = E.compute({ guests: 60, event: ev }), g = E.compute({ guests: 60, event: { ...ev, guessed: ['setting', 'seating'] } });
  assert.strictEqual(qty(said, /^heater$/), 12, 'said outside in winter: the CEO\'s 12 heaters'); assert.deepStrictEqual(said.offers, []);
  assert.strictEqual(qty(g, /^heater$/), 0, 'guessed: no heater on the list');
  assert.deepStrictEqual(g.offers.map(o => [o.id, o.qty]), [['heater', 12]], 'offered at the rule\'s count');
  assert.ok(g.assumptions.some(a => a.startsWith('לא נשאל אם האירוע בפנים או בחוץ')), 'the rep reads why');
  assert.strictEqual(g.chairs, said.chairs, 'a guessed seating changes no count');
  assert.strictEqual(qty(E.compute({ guests: 60, event: { ...ev, guessed: ['seating'] } }), /^heater$/), 12, 'only the seating guessed: heaters as said');
  for (const extra of [{ hand_qty: { heater: 5 } }, { asked: ['heater'] }, { want: ['heater'], mine: ['heater'] }]) {
    const o = E.compute({ guests: 60, event: { ...ev, guessed: ['setting'] }, ...extra });
    assert.ok(qty(o, /^heater$/) > 0 && !o.offers.length, 'the customer adds it: ' + JSON.stringify(extra)); }
  const day = E.compute({ guests: 60, event: { ...ev, season: 'summer', time: 'day', guessed: ['setting'] } });
  assert.deepStrictEqual(day.offers.map(o => o.id), ['umb'], 'a summer day: umbrellas offered'); assert.ok(qty(day, /^fan$/) > 0, 'fans follow the season only');
  for (const bad of [['place'], 'setting', [1], null]) assert.strictEqual(qty(E.compute({ guests: 60, event: { ...ev, guessed: bad } }), /^heater$/), 12, 'nonsense guessed: as said ' + JSON.stringify(bad));
  console.log('ok a guessed place offers what hangs on it');
}

{ const E = require('../engine/engine.js'); assert.strictEqual(E.hand_qty, true); assert.strictEqual(E.bar_pick, true); console.log('ok the engine says it takes hand_qty and bar_pick'); }
