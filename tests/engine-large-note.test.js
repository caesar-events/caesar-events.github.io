// Run: node tests/engine-large-note.test.js   (no dependencies)
// Over 100 guests the customer still sees the full list, with one line that the rep will size the large items (rules.large_note).
'use strict';
const path = require('path'), assert = require('assert');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const R = require('../engine/rules.json'), C = require('../engine/catalog.json');
E.use(require('./ceo-rules.js')(R), C);
let n = 0; const t = (name, f) => { f(); n++; };
const note = (guests, event) => E.compute({ guests, event: Object.assign({ kind: 'company' }, event) }).large_note;

t('up to max_guests there is no line', () => {
  assert.equal(R.max_guests, 100);
  for (const g of [1, 30, 99, 100]) assert.equal(note(g, { setting: 'outdoor', season: 'summer', time: 'day', food: 'buffet' }), '');
});

t('over max_guests, a summer day outside: buffets, fans and umbrellas, in UX\'s words', () => {
  assert.equal(note(101, { setting: 'outdoor', season: 'summer', time: 'day', food: 'buffet' }),
    'באירוע של יותר מ-100 אורחים, הנציג יתאים איתכם את הכמות של הפריטים הגדולים: מזנונים, ברים, פינות ישיבה, מאווררים ושמשיות.');
});

t('names only what is on the list, in the set order', () => {
  // winter evening outside: buffets and heaters, no fans or umbrellas
  assert.equal(note(150, { setting: 'outdoor', season: 'winter', time: 'evening', food: 'buffet' }),
    'באירוע של יותר מ-100 אורחים, הנציג יתאים איתכם את הכמות של הפריטים הגדולים: מזנונים, ברים, פינות ישיבה ופטריות חימום.');
  // no food, indoors, spring, everyone seated: none of the large items, no line
  assert.equal(note(120, { setting: 'indoor', season: 'mid', time: 'evening', food: 'none', seating: 'full' }), '');
  // the same with some guests away from the tables: their lounge corners are named (14.12)
  assert.equal(note(120, { setting: 'indoor', season: 'mid', time: 'evening', food: 'none' }),
    'באירוע של יותר מ-100 אורחים, הנציג יתאים איתכם את הכמות של הפריטים הגדולים: פינות ישיבה.');
  // one item alone has no "ו"
  // (a family meal has no bar, and with everyone seated no lounge corner)
  const one = note(120, { kind: 'family', setting: 'indoor', season: 'mid', time: 'evening', food: 'buffet', seating: 'full' });
  assert.ok(one.endsWith('הגדולים: מזנונים.'), one);
});

t('a model of an item counts (a retro fan is still a fan)', () => {
  // spring indoors with no food adds no fan by itself, so only the picked model can put fans in the line
  const o = E.compute({ guests: 120, event: { kind: 'company', setting: 'indoor', season: 'mid', time: 'evening', food: 'none', seating: 'full' }, want: ['fan-retro'] });
  assert.deepEqual(o.lines.filter(l => l.id.startsWith('fan') && l.qty > 0).map(l => l.id), ['fan-retro']);
  assert.ok(o.large_note.endsWith('הגדולים: מאווררים.'), o.large_note);
});

t('the site keeps guests at 100 and sends the typed number as big: the line shows, the quantities do not change', () => {
  const ev = { kind: 'company', setting: 'outdoor', season: 'summer', time: 'day', food: 'buffet' };
  const at100 = E.compute({ guests: 100, event: ev }), big = E.compute({ guests: 100, big: 250, event: ev });
  assert.equal(at100.large_note, '');
  assert.equal(big.large_note, 'באירוע של יותר מ-100 אורחים, הנציג יתאים איתכם את הכמות של הפריטים הגדולים: מזנונים, ברים, פינות ישיבה, מאווררים ושמשיות.');
  assert.deepEqual(big.lines.map(l => [l.id, l.qty]), at100.lines.map(l => [l.id, l.qty]));
  assert.equal(big.over_max, false, 'over_max is still about the guests counted');
  assert.equal(E.compute({ guests: 100, big: 100, event: ev }).large_note, '');
  const html = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(/function engineIn\(\)[\s\S]*?big:S\.big\|\|undefined\}\}/.test(html), 'engineIn sends S.big');
});

t('no large_note in rules turns the line off', () => {
  const r = require('./ceo-rules.js')(R); delete r.large_note; E.use(r, C);
  try { assert.equal(note(150, { setting: 'outdoor', season: 'summer', time: 'day', food: 'buffet' }), ''); } finally { E.use(require('./ceo-rules.js')(R), C); }
});

console.log(`all ${n} engine large-note tests passed`);
