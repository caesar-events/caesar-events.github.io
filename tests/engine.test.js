// Run: node tests/engine.test.js   (no dependencies)
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine.js'));
E.use(require('../rules.json'), require('../catalog.json'));
const qty = (o, id) => (o.lines.find(l => l.id === id) || { qty: 0 }).qty;
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

t('home event 30, defaults', () => {
  const o = E.compute({ guests: 30, event: { kind: 'family' } });
  assert.equal(o.seat_pct, 70); assert.equal(o.seated, 21); assert.equal(o.alt, 9);
  assert.equal(qty(o, 'tb-oak'), 3);           // 21 / 10
  assert.equal(qty(o, 'ch-byron'), 23);        // 21 * 1.05
  assert.equal(qty(o, 'sofam'), 1); assert.equal(qty(o, 'hibar'), 1); assert.equal(qty(o, 'barstool-cross'), 2);
  assert.equal(qty(o, 'reception'), 1); assert.equal(qty(o, 'bin'), 3);
  assert.equal(qty(o, 'umb'), 0); assert.equal(qty(o, 'fan'), 0);
  assert.ok(o.lines.find(l => l.id === 'plate').optional);
});
t('full meal 50, buffet, summer day outside, Greek', () => {
  const o = E.compute({ guests: 50, event: { kind: 'holiday', food: 'buffet', season: 'summer', time: 'day', setting: 'outdoor', style: 'יווני' }, table: 'tb-x', chair: 'ch-nap', tableware: 'yes' });
  assert.equal(o.seated, 50); assert.equal(o.alt, 0);
  assert.equal(qty(o, 'tb-x'), 5); assert.equal(qty(o, 'ch-nap'), 53);
  assert.equal(qty(o, 'buffet-greek'), 5); assert.equal(qty(o, 'bar-greek'), 3);
  assert.equal(qty(o, 'umb'), 10); assert.equal(qty(o, 'fan'), 10); assert.equal(qty(o, 'heater'), 0);
  assert.equal(qty(o, 'sofam'), 0);
  assert.equal(qty(o, 'plate'), 106); assert.ok(!o.lines.find(l => l.id === 'plate').optional);
});
t('winter evening outside, served, no tableware, umbrella removed', () => {
  const o = E.compute({ guests: 40, event: { kind: 'company', food: 'served', season: 'winter', time: 'evening', setting: 'outdoor' }, tableware: 'no', off: ['umb'] });
  assert.equal(o.seat_pct, 80); assert.equal(qty(o, 'heater'), 8); assert.equal(qty(o, 'umb'), 0);
  assert.equal(qty(o, 'plate'), 0); assert.equal(qty(o, 'buffet-wash-white'), 0);
});
t('standing / bar layout', () => {
  const o = E.compute({ guests: 60, event: { kind: 'toast', layout: 'bar' } });
  assert.equal(o.seated, 0); assert.equal(qty(o, 'hibar'), 6); assert.equal(qty(o, 'barstool-cross'), 12); assert.equal(qty(o, 'tb-oak'), 0);
});
t('oval table needs cloth, round includes it, Louis 120 seats 6', () => {
  assert.equal(qty(E.compute({ guests: 20, event: { seating: 'full' }, table: 'tb-oval' }), 'tablecloth'), 2);
  assert.equal(qty(E.compute({ guests: 20, event: { seating: 'full' }, table: 'tb-round' }), 'tablecloth'), 0);
  assert.equal(qty(E.compute({ guests: 20, event: { seating: 'full' }, table: 'tb-louis-120' }), 'tb-louis-120'), 4);
});
t('no floor for the sofa', () => {
  const o = E.compute({ guests: 30, event: { kind: 'brit' }, fits: { sofam: false } });
  assert.equal(qty(o, 'sofam'), 0); assert.ok(o.removed.some(r => r.id === 'sofam'));
});
t('every line has a name, a group and a picture or a page', () => {
  for (const k of Object.keys(require('../rules.json').kind_profile)) {
    const o = E.compute({ guests: 100, event: { kind: k, food: 'buffet', season: 'summer', setting: 'both' }, tableware: 'yes' });
    for (const l of o.lines) { assert.ok(l.name && l.group, l.id); assert.ok(l.img || l.source_url, l.id); assert.ok(l.qty > 0 && Number.isInteger(l.qty), l.id); }
  }
});
t('origin, removed names and top-level aliases for the spec page', () => {
  const o = E.compute({ guests: 30, event: { kind: 'brit' }, table: 'tb-oak', off: ['sofam'] });
  assert.equal(o.lines.find(l => l.id === 'tb-oak').origin, 'picked');
  assert.equal(o.lines.find(l => l.id === 'ch-byron').origin, 'auto');
  assert.ok(o.removed.find(r => r.id === 'sofam').name);
  assert.equal(o.event_type, 'brit'); assert.equal(o.seated_guests, o.seated); assert.equal(o.reserve_pct, 5);
});
console.log(n, 'tests passed');
