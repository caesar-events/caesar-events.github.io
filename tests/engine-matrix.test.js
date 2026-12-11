// Every event type x season x place x time x food, at 10, 30, 50, 80 and 100 guests: the engine's list must stay sound.
// Run: node tests/engine-matrix.test.js
const path = require('path'), assert = require('assert');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const R = require(path.join(__dirname, '..', 'engine', 'rules.json'));
E.use(R, require(path.join(__dirname, '..', 'engine', 'catalog.json')));
const kinds = Object.keys(R.kind_profile).concat(['']);
const seasons = ['summer', 'winter', 'mid', ''], settings = ['indoor', 'outdoor', 'both', ''], times = ['morning', 'day', 'evening', ''];
const foods = ['buffet', 'served', 'light', 'none', ''], guestsList = [10, 30, 50, 80, 100];
const q = (o, id) => (o.lines.find(l => l.id === id) || { qty: 0 }).qty;
const sumGroup = (o, g) => o.lines.filter(l => l.group === g).reduce((a, l) => a + l.qty, 0);
let n = 0; const fails = [];
for (const kind of kinds) for (const season of seasons) for (const setting of settings) for (const time of times) for (const food of foods) for (const g of guestsList) {
  const ev = { kind, season, setting, time, food, layout: 'rows' };
  const o = E.compute({ guests: g, event: ev }); n++;
  const tag = JSON.stringify({ g, ...ev });
  const check = (ok, what) => { if (!ok) fails.push(what + ' ' + tag); };
  for (const l of o.lines) check(Number.isInteger(l.qty) && l.qty > 0 && l.name && l.group, 'bad line ' + l.id);
  check(new Set(o.lines.map(l => l.id)).size === o.lines.length, 'duplicate line');
  check(o.tables > 0 && o.chairs >= o.seated && o.tables * o.per_table >= o.seated, 'seating');
  check(o.seated <= g, 'more seated than guests');
  check(!q(o, 'heater') || season === 'winter', 'heater outside winter');
  check(!q(o, 'fan') || season === 'summer', 'fan outside summer');
  check(!(q(o, 'heater') || q(o, 'umb')) || setting !== 'indoor', 'heater or umbrella indoors');
  check(!q(o, 'umb') || time !== 'evening', 'umbrella in the evening');
  check(!sumGroup(o, 'buffet') || food === 'buffet' || food === 'light', 'buffet without buffet food');
  check(food !== 'buffet' || sumGroup(o, 'buffet') > 0, 'buffet food without a buffet');
  const stations = sumGroup(o, 'buffet') + o.lines.filter(l => /^bar(-|$)/.test(l.id)).reduce((a, l) => a + l.qty, 0);
  check(q(o, 'bin') + q(o, 'bin-plastic-black') >= stations, 'fewer bins than stations');
  check(q(o, 'reception') === 1, 'reception table');
}
if (fails.length) { console.log(fails.length + ' failures, first ones:'); for (const f of fails.slice(0, 15)) console.log(' ', f); }
assert.strictEqual(fails.length, 0);
console.log('engine matrix: ' + n + ' cases passed');
