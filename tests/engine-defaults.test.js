// Run: node tests/engine-defaults.test.js   (no dependencies)
// The defaults the app ships with while Caesar's CEO has not answered (caesar/assumptions-if-no-answer.md, items 1-20).
// Unlike engine-ratios.test.js, which follows whatever rules.json says, this test pins the literal numbers on purpose:
// when an answer from Caesar changes a default, the test named after that item fails, so the change is seen and the
// matching line in the doc and in ceo-questions.md is updated together. Each test name starts with its item number.
// Items with no engine part (10, 11, 13-18) are covered elsewhere or are not code: catalog, privacy notice, CRM.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const R = require('../engine/rules.json');
// (29.12) these checks pin the CEO's seat share, which now only sizes the bar tables and lounge corners on top of a seat for
// every guest (rules seat_all, Noam). They run with seat_all off; tests/seat-all.test.js checks the rule that is on.
E.use(require('./ceo-rules.js')(R, { seat_all: false }), require('../engine/catalog.json'));
const qty = (o, re) => o.lines.filter(l => re.test(l.id)).reduce((s, l) => s + l.qty, 0);
const run = (guests, event) => E.compute({ guests, event });
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

t('#1 bins: one per 5 guests, and at least one by every buffet and bar', () => {
  assert.equal(R.ratios.bin.per, 5); assert.equal(R.ratios.bin.basis, 'guests');
  assert.deepEqual(R.ratios.bin.at_least_one_per, ['buffet', 'bar']);
  // 100 guests, 10 buffets + 5 bars = 15 < 20 → 20 bins
  assert.equal(qty(run(100, { kind: 'company', food: 'buffet', setting: 'outdoor', season: 'summer', time: 'day' }), /^bin$/), 20);
});

t('#2 company event: 70% seated', () => {
  assert.equal(R.seat_pct.company, 70); assert.equal(R.kind_profile.company, 'company');
  const o = run(100, { kind: 'company', food: 'buffet' });
  assert.equal(o.seat_pct, 70); assert.equal(o.seated, 70);
});

t('#3 reception (toast, mimouna): 70% seated', () => {
  assert.equal(R.seat_pct.reception, 70);
  assert.equal(run(100, { kind: 'toast', food: 'buffet' }).seated, 70);
});

t('#4 ratios as the CEO wrote them: buffet 1/10, bar 1/20, umbrella, fan and heater 1/5', () => {
  const r = R.ratios;
  assert.deepEqual([r.buffet.per, r.bar.per, r.umb.per, r.fan.per, r.heater.per], [10, 20, 5, 5, 5]);
  const day = run(100, { kind: 'company', food: 'buffet', setting: 'outdoor', season: 'summer', time: 'day' });
  assert.deepEqual([qty(day, /^buffet/), qty(day, /^bar(-|$)/), qty(day, /^umb/), qty(day, /^fan/)], [10, 5, 20, 20]);
  assert.equal(qty(run(100, { kind: 'company', food: 'buffet', setting: 'outdoor', season: 'winter', time: 'evening' }), /^heat/), 20);
});

t('#5 kind of event → seating share (our assumption, marked to the customer)', () => {
  assert.deepEqual(R.seat_pct, { full: 100, mitzvah: 95, company: 70, reception: 70, home: 70 });
  assert.deepEqual(R.kind_profile, { holiday: 'full', wedding: 'full', mitzvah: 'mitzvah', company: 'company', birthday: 'company', enlist: 'company', bachelorette: 'company', toast: 'reception', mimouna: 'reception', family: 'home', brit: 'home', henna: 'home', other: 'home' });
  assert.equal(R.kind_profile_assumed, true);
  assert.ok(run(80, { kind: 'birthday', food: 'buffet' }).assumptions.some(a => a.includes('הנחה שלנו')));
});

t('#6 small events: up to 30 everyone sits, and fewer than 5 left standing sit too', () => {
  assert.equal(R.small_full_seating_max, 30); assert.equal(R.alt_min, 5);
  assert.equal(run(30, { kind: 'company', food: 'buffet' }).seated, 30);
  // 31 would be ceil(31*0.7) = 22, but seat_never_drops keeps the 30 seated at 30 guests (#424, CEO question 29)
  assert.equal(R.seat_never_drops, true);
  assert.equal(run(31, { kind: 'company', food: 'buffet' }).seated, 30);
  assert.equal(run(60, { kind: 'mitzvah', food: 'buffet' }).seated, 60); // 95% = 57, 3 standing → all sit
});

t('#7 over 100 guests: the list is still shown, marked over the limit for the rep', () => {
  assert.equal(R.max_guests, 100);
  const o = run(101, { kind: 'wedding', food: 'served' });
  assert.equal(o.over_max, true); assert.ok(o.lines.length > 0);
  assert.ok(o.assumptions.some(a => a.includes('עד 100 אורחים')));
  assert.equal(run(100, { kind: 'wedding', food: 'served' }).over_max, false);
});

t('#8 light refreshments: one buffet and the light set; no food: cups and a napkin only', () => {
  assert.equal(R.ratios.buffet.light, 1);
  assert.deepEqual(R.tableware_light, { plate: 1, fork: 1, cup: 2, napkin: 1 });
  assert.deepEqual(R.tableware_none, { cup: 2, napkin: 1 });
  const light = run(50, { kind: 'company', food: 'light' });
  assert.equal(light.tableware_set, 'light'); assert.equal(qty(light, /^buffet/), 1);
  assert.equal(qty(light, /^plate$/), light.diners); assert.equal(qty(light, /^cup$/), 2 * light.diners); assert.equal(qty(light, /^knife$/), 0);
  const none = run(50, { kind: 'toast', food: 'none' });
  assert.deepEqual([qty(none, /^plate$/), qty(none, /^fork$/), qty(none, /^knife$/)], [0, 0, 0]);
  assert.equal(qty(none, /^cup$/), 2 * none.diners); assert.equal(qty(none, /^napkin$/), none.diners);
});

t('#9 forks and knives as separate lines, not a cutlery set', () => {
  assert.equal(R.cutlery, 'separate');
  const o = run(50, { kind: 'company', food: 'served' });
  assert.ok(qty(o, /^fork$/) > 0 && qty(o, /^knife$/) > 0); assert.equal(qty(o, /^cutlery-set$/), 0);
});

t('#12 which bar for which style', () => {
  assert.deepEqual(R.bar_by_style, { 'יווני': 'bar-greek', 'בוהו': 'bar', 'כפרי': 'bar', 'לבן': 'bar-white', 'קלאסי': 'bar-white', 'עסקי': 'bar-white', 'מודרני': 'bar-white', default: 'bar' });
  assert.equal(qty(run(100, { kind: 'company', food: 'buffet', style: 'יווני' }), /^bar-greek$/), 5);
});

t('#19 a served meal seats everyone, also at a company or home event, unless the customer said some stand', () => {
  assert.equal(R.served_full_seating, true);
  assert.equal(run(50, { kind: 'company', food: 'served' }).seated, 50);
  assert.equal(run(50, { kind: 'family', food: 'served' }).seated, 50);
  assert.ok(run(50, { kind: 'company', food: 'served', seating: 'mixed' }).seated < 50);
});

t('#20 pool lounger and umbrella by event (list screen, rules.json extra_fit)', () => {
  const f = R.extra_fit;
  assert.deepEqual(f.bed.setting, ['outdoor', 'both']);
  assert.deepEqual(f.bed.skip_kinds, ['mitzvah', 'brit']);
  for (const w of ['אזכרה', 'שבעה']) assert.ok(new RegExp(f.bed.skip_text, 'i').test(w), w);
  assert.ok(new RegExp(f.bed.needs_word, 'i').test('יש בריכה'));
  assert.deepEqual(f.umb.setting, ['outdoor', 'both', '']);
});

console.log(n + ' engine default tests passed');
