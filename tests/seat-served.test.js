// Run: node tests/seat-served.test.js   (no dependencies)
// Food served at the tables: everyone sits (CEO meal kit, rules.json served_full_seating),
// so the chat never asks about seating then. The customer's own "standing" or "mixed" still wins.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const R = require('../engine/rules.json');
// (29.12) these checks pin the CEO's seat share, which now only sizes the bar tables and lounge corners on top of a seat for
// every guest (rules seat_all, Noam). They run with seat_all off; tests/seat-all.test.js checks the rule that is on.
E.use(Object.assign({}, R, { seat_all: false }), require('../engine/catalog.json'));
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

t('the CEO rule is on', () => assert.equal(R.served_full_seating, true));

t('served food seats everyone, for every kind of event', () => {
  for (const kind of Object.keys(R.kind_profile)) for (const guests of [45, 80]) {
    const o = E.compute({ guests, event: { kind, food: 'served' } });
    assert.equal(o.seat_pct, 100, kind + ' ' + guests);
    assert.equal(o.seated, guests, kind + ' ' + guests);
  }
});

t('a buffet keeps the seat share of the event kind', () => {
  const o = E.compute({ guests: 80, event: { kind: 'company', food: 'buffet' } });
  assert.equal(o.seat_pct, R.seat_pct.company);
  assert.ok(o.seated < 80);
});

t("the customer's own words win over served food", () => {
  const st = E.compute({ guests: 80, event: { kind: 'company', food: 'served', seating: 'standing' } });
  assert.ok(st.seat_pct < 100, 'standing');
  const mx = E.compute({ guests: 80, event: { kind: 'company', food: 'served', seating: 'mixed' } });
  assert.ok(mx.seat_pct < 100, 'mixed');
});

t('neither chat asks about seating after served food', () => {
  const q = fs.readFileSync(path.join(__dirname, '..', 'chat', 'questions.js'), 'utf8');
  const aiq = (q.match(/const AIQ=\[([^\]]*)\]/) || [])[1] || '';
  assert.ok(aiq && !/seating/.test(aiq), 'the AI chat has no seating question');
  const c = fs.readFileSync(path.join(__dirname, '..', 'chat', 'chat.js'), 'utf8');
  assert.ok(/function seatSkip\(/.test(c), 'the scripted chat drops the seating question after served food');
});

console.log(`all ${n} seat-served tests passed`);
