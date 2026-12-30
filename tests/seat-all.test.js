// Run: node tests/seat-all.test.js   (no dependencies)
// Noam, 29.12: "כלל אצבע כמות המשתתפים זה כמות היושבים בשולחן ללא יוצא מן הכלל השולחנות בר והספות זה תמיד בנוסף /
// שלקוח רוצה אירוע ל20 איש אני רוצה תמיד מקום בשולחן וכיסאות ל20 ולא פחות מזה".
// Up to max_guests every guest has a seat at a dining table, whatever the kind, seating, layout, time, models or room in the photo.
// Bar tables and lounge corners come on top. A count the customer set by hand still wins. Over max_guests the old rule stays.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const R = require('../engine/rules.json');
const CAT = require('../engine/catalog.json');
E.use(R, CAT);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const per = id => R.per_table[id] || R.per_table_default;
const qty = (o, id) => (o.lines.find(l => l.id === id) || { qty: 0 }).qty;
const seatsOk = (o, g, table, chair, what) => {
  assert.equal(o.seated, g, what + ': seated');
  assert.ok(qty(o, table) * per(table) >= g, what + `: tables ${qty(o, table)} x ${per(table)} < ${g}`);
  assert.ok(qty(o, chair) >= g, what + `: chairs ${qty(o, chair)} < ${g}`);
};
const GUESTS = [8, 20, 21, 40, 60, 99, 100];
const KINDS = Object.keys(R.kind_profile);
const TIMES = ['morning', 'noon', 'evening', undefined];
const TABLES = Object.keys(R.per_table).filter(k => /^tb-/.test(k) && !(R.no_model && R.no_model[k])); // (30.12) a table that is no model: tests/ten-a-table.test.mts
const CHAIRS = Object.keys(CAT.items || CAT).filter(k => /^ch-/.test(k));

t('the rule is on, and only up to max_guests', () => { assert.equal(R.seat_all, true); assert.equal(R.max_guests, 100); });

t('every kind, seating, layout and time: a seat at a table for every guest', () => {
  let c = 0;
  for (const kind of KINDS) for (const seating of [undefined, 'full', 'mixed', 'standing']) for (const layout of [undefined, 'rows', 'long', 'bar'])
    for (const time of TIMES) for (const food of [undefined, 'buffet', 'served', 'none']) for (const g of GUESTS) {
      const o = E.compute({ guests: g, event: { kind, seating, layout, time, food, month: 7 } });
      seatsOk(o, g, R.defaults.table, R.defaults.chair, `${kind}/${seating}/${layout}/${time}/${food}/${g}`);
      assert.equal(o.seat_pct, 100); assert.equal(o.alt, 0); c++;
    }
  assert.ok(c > 10000);
});

t('another table or chair model never seats fewer', () => {
  for (const table of TABLES) for (const chair of CHAIRS) for (const kind of ['company', 'toast', 'wedding']) for (const g of GUESTS) {
    const o = E.compute({ guests: g, table, chair, event: { kind, seating: 'standing' } });
    seatsOk(o, g, table, chair, `${table}/${chair}/${kind}/${g}`);
  }
});

t('a small place in the photo keeps every seat (the rep gets the note)', () => {
  const all = Object.keys(CAT.items || CAT), fits = Object.fromEntries(all.map(id => [id, false]));
  for (const kind of KINDS) for (const g of GUESTS) {
    const o = E.compute({ guests: g, fits, event: { kind, seating: 'mixed' } });
    seatsOk(o, g, R.defaults.table, R.defaults.chair, `fits ${kind}/${g}`);
  }
});

t('what the customer asked for or picked never takes seats away', () => {
  for (const g of GUESTS) {
    const o = E.compute({ guests: g, want: ['sofam', 'hibar', 'bar'], asked: ['sofam', 'hibar'], event: { kind: 'toast', seating: 'standing' } });
    seatsOk(o, g, R.defaults.table, R.defaults.chair, 'asked ' + g);
  }
});

t('bar tables and lounge corners come on top, as the old share sized them', () => {
  const o = E.compute({ guests: 100, event: { kind: 'company' } });
  seatsOk(o, 100, R.defaults.table, R.defaults.chair, 'company 100');
  assert.ok(qty(o, R.bar_table.table) > 0, 'bar tables on top');
  assert.ok(o.lines.some(l => l.rule === 'lounge_corner' || l.rule === 'lounge_low'), 'a lounge corner on top');
  assert.ok(o.lines.filter(l => ['bar_table', 'lounge_corner', 'lounge_low'].includes(l.rule)).every(l => /בנוסף לכיסא ליד שולחן לכל אחד מ-100/.test(l.reason)), 'the reason says on top');
  const bar = E.compute({ guests: 40, event: { kind: 'toast', layout: 'bar' } });
  seatsOk(bar, 40, R.defaults.table, R.defaults.chair, 'bar layout 40');
  assert.ok(qty(bar, R.bar_table.table) >= 40 / R.bar_table.per);
});

t('no line says that some guests stand', () => {
  for (const kind of KINDS) for (const g of GUESTS) {
    const o = E.compute({ guests: g, event: { kind, seating: 'mixed' } });
    assert.ok(!o.assumptions.some(a => /עומדים|בעמידה|יושבים \d+ אורחים/.test(a)), kind + ' ' + g + ': ' + o.assumptions.join(' | '));
  }
});

t('a 0 the customer set by hand still wins', () => {
  const z = E.compute({ guests: 40, hand_qty: { [R.defaults.table]: 0 }, event: { kind: 'wedding' } });
  assert.equal(qty(z, R.defaults.table), 0);
});

t('(30.12) a table or chair count above 0 that seats fewer than the guests is raised, with a line; a 0 stays', () => {
  const o = E.compute({ guests: 60, hand_qty: { [R.defaults.table]: 3, [R.defaults.chair]: 54 }, event: { kind: 'birthday', food: 'served' } });
  seatsOk(o, 60, R.defaults.table, R.defaults.chair, 'raised');
  assert.equal(o.assumptions.filter(a => /לא מספיקים ל-60 האורחים/.test(a)).length, 2);
  const big = E.compute({ guests: 40, hand_qty: { [R.defaults.table]: 6, [R.defaults.chair]: 50 }, event: { kind: 'wedding' } });
  assert.equal(qty(big, R.defaults.table), 6); assert.equal(qty(big, R.defaults.chair), 50);
});

t('spare chairs stay', () => {
  const o = E.compute({ guests: 60, event: { kind: 'company' } });
  assert.equal(qty(o, R.defaults.chair), Math.ceil(60 * (1 + R.spare_pct / 100)));
});

t('seats and chairs never go down as guests go up, past 100 too', () => {
  for (const kind of KINDS) for (const seating of [undefined, 'mixed', 'standing']) {
    let prev = { seated: 0, chairs: 0, tables: 0 };
    for (let g = 1; g <= 150; g++) {
      const o = E.compute({ guests: g, event: { kind, seating } });
      for (const k of Object.keys(prev)) assert.ok(o[k] >= prev[k], `${k} ${prev[k]} -> ${o[k]} at ${g} ${kind}/${seating}`);
      prev = { seated: o.seated, chairs: o.chairs, tables: o.tables };
    }
  }
});

t('over max_guests the list for max_guests still seats at least max_guests (Noam: "להשאיר עד 100")', () => {
  const o = E.compute({ guests: 150, event: { kind: 'company' } });
  assert.equal(o.over_max, true);
  assert.ok(o.seated >= R.max_guests && o.chairs >= R.max_guests);
});

console.log(`\n${n} seat-all tests passed`);
