// Product decision 13.12: when the event date is known, the season comes from the date (May to October summer,
// November to April winter, rules.season_by_month) and wins over the season the customer answered.
// The case spec found: a December event answered "summer" got 13 fans.
'use strict';
const path = require('path'), assert = require('assert');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
const qty = (o, id) => o.lines.filter(l => l.id === id).reduce((s, l) => s + l.qty, 0);
const run = (date, season, o = {}) => E.compute({ guests: 65, date, event: { kind: 'wedding', season, setting: 'outdoor', time: 'evening', food: 'buffet', ...o } });
let n = 0; const t = (name, f) => { f(); n++; };

t('a December event answered "summer": no fans, heaters outside, and a note for the rep', () => {
  const answered = run('', 'summer');
  assert.equal(qty(answered, 'fan'), 13, 'the case spec saw');
  const o = run('2026-12-24', 'summer');
  assert.equal(o.season, 'winter'); assert.equal(o.season_from, 'date');
  assert.equal(qty(o, 'fan'), 0); assert.equal(qty(o, 'heater'), 13);
  assert.ok(o.assumptions.includes('לפי תאריך האירוע (24.12) זה אירוע חורף, ולא קיץ כמו שנאמר בשיחה.'));
});
t('a July event answered "winter": fans, no heaters', () => {
  const o = run('2027-07-08', 'winter');
  assert.equal(o.season, 'summer'); assert.equal(qty(o, 'fan'), 13); assert.equal(qty(o, 'heater'), 0);
});
t('every month falls in one season, at both ends of each', () => {
  const want = { 1: 'winter', 2: 'winter', 3: 'winter', 4: 'winter', 5: 'summer', 6: 'summer', 7: 'summer', 8: 'summer', 9: 'summer', 10: 'summer', 11: 'winter', 12: 'winter' };
  for (const [m, s] of Object.entries(want)) for (const d of ['01', '28']) assert.equal(run(`2027-${String(m).padStart(2, '0')}-${d}`, 'mid').season, s, `month ${m}`);
});
t('the date agrees with the answer: no note', () => {
  const o = run('2027-06-10', 'summer');
  assert.equal(o.season_from, 'date'); assert.ok(!o.assumptions.some(a => a.includes('לפי תאריך')));
});
t('a spring answer with a May date is summer: fans, umbrellas only by day', () => {
  const o = run('2027-05-15', 'mid', { time: 'day' });
  assert.equal(qty(o, 'fan'), 13); assert.equal(qty(o, 'umb'), 13);
  assert.ok(o.assumptions.some(a => a.includes('זה אירוע קיץ, ולא אביב או סתיו')));
});
t('no season answered but a date: the season is set and the "season unknown" note is gone', () => {
  const o = run('2027-01-20', '');
  assert.equal(o.season, 'winter'); assert.equal(qty(o, 'heater'), 13);
  assert.ok(!o.assumptions.some(a => a.includes('לא ידוע אם האירוע בקיץ או בחורף')));
});
t('no date, or a date that is not YYYY-MM-DD: the answer stays', () => {
  for (const d of [undefined, '', '24.12.2026', '2026-12', 20261224, '2026-13-01']) {
    const o = E.compute({ guests: 65, date: d, event: { kind: 'wedding', season: 'summer', setting: 'outdoor', time: 'evening', food: 'buffet' } });
    assert.equal(o.season, 'summer', String(d)); assert.equal(o.season_from, 'answer'); assert.equal(qty(o, 'fan'), 13);
  }
});
console.log(`${n} season-from-date tests passed`);
