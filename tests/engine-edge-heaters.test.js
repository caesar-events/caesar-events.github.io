// (29.12, coordinator's decision) The month split is ours, not the CEO's. In April and November an outdoor event in the morning or
// at noon gets no heaters by itself: they come back in offers at the CEO's count (1 per 5), with a note. Evening, no time given,
// and December to March stay as they are; a heater the customer picked, asked for or counted is added as before.
const assert = require('assert'), path = require('path'), R = path.join(__dirname, '..');
const E = require(path.join(R, 'engine', 'engine.js'));
const rules = require(path.join(R, 'engine', 'rules.json')), catalog = require(path.join(R, 'engine', 'catalog.json'));
E.use(rules, catalog);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok ' + name); };
const base = { guests: 60, table: 'tb-oak', chair: 'ch-nap', off: [], want: [], mine: [], tableware: 'no' };
const run = (time, date, o = {}, ev = {}) => E.compute({ ...base, date, ...o, event: { kind: 'wedding', setting: 'outdoor', food: 'buffet', time, ...ev } });
const heat = r => (r.lines.find(l => l.id === 'heater') || {}).qty || 0;
const offer = r => (r.offers.find(o => o.id === 'heater') || {}).qty || 0;
const note = rules.ratios.heater.edge.note;
t('April and November, morning or noon: offered at the CEO count, not added', () => {
  for (const date of ['2027-04-15', '2027-11-03']) for (const time of ['morning', 'day']) {
    const r = run(time, date);
    assert.equal(heat(r), 0, date + ' ' + time); assert.equal(offer(r), 12, date + ' ' + time + ' offer');
    assert.ok(r.assumptions.includes(note));
  }
});
t('evening, no time, and December to March stay as they are', () => {
  for (const [time, date] of [['evening', '2027-04-15'], ['', '2027-04-15'], [undefined, '2027-11-20'], ['day', '2027-12-10'], ['morning', '2027-03-01'], ['day', '2027-01-05']]) {
    const r = run(time, date);
    assert.equal(heat(r), 12, `${date} ${time}`); assert.equal(offer(r), 0); assert.ok(!r.assumptions.includes(note));
  }
});
t('a heater the customer picked, asked for or counted is added', () => {
  assert.equal(heat(run('day', '2027-04-15', { want: ['heater'], mine: ['heater'] })), 12, 'picked');
  const took = run('day', '2027-04-15', { mine: ['heater'] }).lines.find(l => l.id === 'heater');
  assert.ok(/^הוספתם בעצמכם. /.test(took.reason), 'the rep reads that the customer took the offer: ' + took.reason);
  assert.equal(took.origin, 'picked', 'a taken offer is the customer\'s, not under "מה שהוספנו בשבילכם" (UX 29.12)');
  assert.equal(run('evening', '2027-04-15').lines.find(l => l.id === 'heater').origin, 'auto', 'an evening heater stays ours');
  assert.ok(!/^הוספתם/.test(run('evening', '2027-04-15', { want: ['heater'], mine: ['heater'] }).lines.find(l => l.id === 'heater').reason), 'an evening heater is ours, not an offer taken');
  assert.equal(heat(run('day', '2027-04-15', { asked: ['heater'] })) > 0, true, 'asked');
  assert.equal(heat(run('day', '2027-04-15', { hand_qty: { heater: 6 } })), 6, 'counted');
});
t('a month said with no date: input.month', () => {
  const r = run('morning', '', { month: 4 }, { season: 'winter' });
  assert.equal(heat(r), 0); assert.equal(offer(r), 12);
  assert.equal(heat(run('morning', '', { month: 2 }, { season: 'winter' })), 12, 'February');
  assert.equal(heat(run('morning', '', {}, { season: 'winter' })), 12, 'no month: as before');
});
t('indoors and summer: no heaters either way', () => {
  assert.equal(heat(run('day', '2027-04-15', {}, { setting: 'indoor' })) + offer(run('day', '2027-04-15', {}, { setting: 'indoor' })), 0);
  assert.equal(offer(run('day', '2027-07-15')), 0);
});
console.log(n + ' edge-heater tests passed');
