// Run: node tests/engine-sweep.test.js   (no dependencies, about one second)
// Every combination of event kind, guest count, place, season, time, food and seating the chat can produce
// (about 100,000 runs), checked against rules that must always hold, whatever the numbers in rules.json say.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const C = require('../engine/catalog.json');
E.use(require('../engine/rules.json'), C);
const CAT = Array.isArray(C.items) ? Object.fromEntries(C.items.map(c => [c.id, c])) : C.items;

const bad = {};
const fail = (what, guests, ev) => { (bad[what] = bad[what] || { n: 0, first: { guests, ev } }).n++; };
let runs = 0;
for (const kind of ['mitzvah', 'birthday', 'family', 'brit', 'company', 'wedding', 'henna', 'holiday', 'other'])
for (const guests of [5, 12, 30, 31, 45, 60, 80, 100, 120])
for (const setting of ['indoor', 'outdoor', 'both', ''])
for (const season of ['summer', 'winter', 'mid', ''])
for (const time of ['morning', 'day', 'evening', ''])
for (const food of ['buffet', 'served', 'light', 'none', ''])
for (const seating of ['', 'full', 'mixed', 'standing']) {
  const ev = { kind, setting, season, time, food, seating };
  runs++;
  let o;
  try { o = E.compute({ guests, event: ev }); } catch (e) { fail('throws: ' + e.message, guests, ev); continue; }
  const L = o.lines, has = re => L.some(l => re.test(l.id));
  for (const l of L) {
    if (!(l.qty > 0)) fail('a line with no quantity: ' + l.id, guests, ev);
    if (!CAT[l.id]) fail('a product missing from the catalog: ' + l.id, guests, ev);
    if (!l.reason) fail('a line with no reason: ' + l.id, guests, ev);
  }
  if (new Set(L.map(l => l.id)).size !== L.length) fail('the same product twice', guests, ev);
  if (o.seated + o.alt !== guests) fail('seated and not seated do not add up to the guests', guests, ev);
  if (L.filter(l => l.rule === 'spare_pct').reduce((s, l) => s + l.qty, 0) < o.seated) fail('fewer chairs than seated guests', guests, ev);
  if (o.alt === 0 && L.some(l => /^(lounge|bar_table)/.test(l.rule || ''))) fail('a lounge or bar table when everyone sits', guests, ev);
  if (has(/heat/) && season !== 'winter') fail('heaters outside winter', guests, ev);
  if (has(/^umb/) && (setting === 'indoor' || time === 'evening')) fail('umbrellas indoors or in the evening', guests, ev);
  if (has(/^buffet/) && !['buffet', 'light'].includes(food)) fail('a buffet without buffet food', guests, ev);
  if (food === 'none' && L.some(l => ['plate', 'fork', 'knife'].includes(l.id))) fail('plates or cutlery with no food', guests, ev);
  if (guests > 100 && !o.over_max) fail('over 100 guests not passed to a rep', guests, ev);
}
const msgs = Object.entries(bad).map(([k, v]) => `${v.n}x ${k}, first: ${JSON.stringify(v.first)}`);
assert.deepEqual(msgs, [], msgs.join('\n'));
console.log(`${runs} event combinations, all rules hold`);
