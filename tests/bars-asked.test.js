// Run: node tests/bars-asked.test.js   (no dependencies)
// Noam, 30.12: "לא משנה מה ביקשתי תמיד זה הציב לי מזנונים בתמונה תבדוק שהצ׳אט תמיד מזין לפי מה שצריך ולא אוטומטי".
// A drinks bar comes by itself only when the customer asked for one, took one or named a count (rules ratios.bar.ask_only);
// otherwise the ratio's bars are offered under "להוסיף עוד". A buffet comes by itself only for a buffet meal; at light food it is
// offered (ratios.buffet.light_offer). Once wanted, the CEO's ratios give the count.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const R = require('../engine/rules.json');
E.use(R, require('../engine/catalog.json'));
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const isBar = id => /^bar(-(?!stool)|$)/.test(id), isBuffet = id => /^buffet(-|$)/.test(id);
const sum = (ls, f) => ls.filter(l => f(l.id)).reduce((a, l) => a + l.qty, 0);
const KINDS = Object.keys(R.kind_profile);

t('the switches are on', () => { assert.equal(R.ratios.bar.ask_only, true); assert.equal(R.ratios.buffet.light_offer, true); });

t('no bar by itself, at any kind, food or size; offered at the ratio count where the ratio covers it', () => {
  for (const kind of KINDS) for (const food of ['buffet', 'served', 'light', 'none', '']) for (const g of [20, 40, 60, 100]) {
    const o = E.compute({ guests: g, event: { kind, food } });
    assert.equal(sum(o.lines, isBar), 0, `${kind}/${food}/${g}: no bar on the list`);
    const off = o.offers.filter(x => isBar(x.id));
    assert.ok(off.length <= 1, `${kind}/${food}/${g}: one bar offer at most`);
    if (off.length) assert.equal(off[0].qty, Math.ceil(g / R.ratios.bar.per), `${kind}/${food}/${g}: offered at the CEO's ratio`);
  }
});

t('a bar they asked for, took, picked or counted comes at the ratio (or their count)', () => {
  const ev = { kind: 'birthday', food: 'served' };
  assert.equal(sum(E.compute({ guests: 40, want: ['bar'], asked: ['bar'], event: ev }).lines, isBar), 2, 'asked');
  assert.equal(sum(E.compute({ guests: 40, want: ['bar'], mine: ['bar'], event: ev }).lines, isBar), 2, 'took it');
  assert.equal(sum(E.compute({ guests: 40, bar_pick: 'bar-white', event: ev }).lines, isBar), 2, 'picked from the site list');
  assert.equal(sum(E.compute({ guests: 40, want: ['bar'], asked: ['bar'], asked_qty: { bar: 1 }, event: ev }).lines, isBar), 1, 'named one');
  assert.equal(sum(E.compute({ guests: 40, want: ['bar'], mine: [], event: ev }).lines, isBar), 0, 'on screen by default, nobody took it');
});

t('a buffet comes by itself only for a buffet meal; at light food it is offered, and taken it comes', () => {
  for (const kind of KINDS) for (const g of [20, 40, 100]) {
    assert.equal(sum(E.compute({ guests: g, event: { kind, food: 'buffet' } }).lines, isBuffet), Math.ceil(g / R.ratios.buffet.per), `${kind}/${g} buffet meal`);
    for (const food of ['served', 'none', '']) assert.equal(sum(E.compute({ guests: g, event: { kind, food } }).lines, isBuffet), 0, `${kind}/${food}/${g}`);
    const light = E.compute({ guests: g, event: { kind, food: 'light' } });
    assert.equal(sum(light.lines, isBuffet), 0, `${kind}/light/${g}: not on the list`);
    assert.equal(sum(light.offers, isBuffet), R.ratios.buffet.light, `${kind}/light/${g}: offered`);
  }
  const bm = E.compute({ guests: 40, event: { kind: 'brit', food: 'light' } }).offers.find(x => isBuffet(x.id)).id;
  assert.equal(sum(E.compute({ guests: 40, want: [bm], mine: [bm], event: { kind: 'brit', food: 'light' } }).lines, isBuffet), 1, 'taken');
});

t('bins follow what is really on the list', () => {
  const o = E.compute({ guests: 40, event: { kind: 'birthday', food: 'served' } });
  const bin = o.lines.find(l => l.id === 'bin');
  assert.ok(bin && !/בר משקאות/.test(bin.reason), 'no bar named in the bins\' reason');
});

console.log(`\n${n} bars-asked tests passed`);
