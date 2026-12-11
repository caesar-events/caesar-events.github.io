// Run: node tests/small-events.test.js
// The optional small-event rates in rules.json (ratios.bin/buffet/fan.small): up to 50 guests, gentler counts.
// This is a proposal waiting for Noam's yes; without the `small` field the engine is exactly as before.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const R = require('../engine/rules.json'), C = require('../engine/catalog.json');
const base = JSON.parse(JSON.stringify(R)); for (const r of Object.values(base.ratios)) if (r && typeof r === 'object') delete r.small;
const qty = (o, ids) => o.lines.filter(l => [].concat(ids).includes(l.id) || [].concat(ids).includes(l.group)).reduce((a, l) => a + l.qty, 0);
const run = (rules, guests, event) => { E.use(rules, C); return E.compute({ guests, event }); };
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const summerBuffet = { kind: 'family', season: 'summer', time: 'evening', setting: 'outdoor', food: 'buffet' };

t('rules carry the proposal for bins, buffets and fans only, up to 50 guests', () => {
  for (const k of ['bin', 'buffet', 'fan']) { assert.equal(R.ratios[k].small.max_guests, 50); assert.ok(R.ratios[k].small.per > R.ratios[k].per); }
  for (const k of ['bar', 'umb', 'heater', 'reception']) assert.equal(R.ratios[k].small, undefined);
});
t('30 guests, summer buffet outdoors: 3 bins, 2 buffets, 3 fans instead of 6, 3, 6', () => {
  const o = run(R, 30, summerBuffet), b = run(base, 30, summerBuffet);
  assert.equal(qty(b, 'bin'), 6); assert.equal(qty(b, 'buffet'), 3); assert.equal(qty(b, 'fan'), 6);
  assert.equal(qty(o, 'bin'), 3); assert.equal(qty(o, 'buffet'), 2); assert.equal(qty(o, 'fan'), 3);
  assert.ok(o.lines.find(l => l.id === 'fan').reason.includes('לכל 10'));
});
t('a bin still stands by every buffet and bar', () => {
  const o = run(R, 12, { ...summerBuffet, kind: 'mitzvah' });
  const stations = qty(o, 'buffet') + o.lines.filter(l => /^bar(-|$)/.test(l.id)).reduce((a, l) => a + l.qty, 0);
  assert.ok(qty(o, 'bin') >= stations && stations > 0);
});
t('50 guests uses the small rate, 51 the CEO rate', () => {
  assert.equal(qty(run(R, 50, summerBuffet), 'fan'), 5);
  assert.equal(qty(run(R, 51, summerBuffet), 'fan'), 11);
});
t('over 50 guests nothing changes, for every kind of event', () => {
  for (const guests of [51, 80, 100]) for (const food of ['buffet', 'served', 'light']) for (const kind of ['family', 'mitzvah', 'company', 'wedding']) {
    const ev = { ...summerBuffet, food, kind };
    assert.deepEqual(run(R, guests, ev).lines.map(l => [l.id, l.qty]), run(base, guests, ev).lines.map(l => [l.id, l.qty]));
  }
});
console.log(`small events: ${n} tests passed`);
