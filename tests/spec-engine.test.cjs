// Run: node tests/spec-engine.test.cjs   (needs engine.js, rules.json and catalog.json, which come from the engine branch)
// The spec page must show the quantity engine's answer exactly: same lines, same quantities, every line with a name,
// a reason and a known group, and nothing the server would refuse (ids, sizes).
const path = require('path'), fs = require('fs'), R = path.join(__dirname, '..');
if (!fs.existsSync(path.join(R, 'engine', 'engine.js'))) { console.log('spec-engine skipped: engine.js not on this branch yet'); process.exit(0); }
const assert = require('assert');
const E = require(path.join(R, 'engine', 'engine.js')); E.use(require(path.join(R, 'engine', 'rules.json')), require(path.join(R, 'engine', 'catalog.json')));
const S = require(path.join(R, 'spec', 'spec.js'));
const ID = /^[a-z0-9][a-z0-9-]{1,39}$/, G = new Set(S.GROUPS);
const cases = [
  { guests: 50, table: 'tb-oak', chair: 'ch-byron', event: { kind: 'mitzvah', season: 'summer', setting: 'outdoor', time: 'day', food: 'buffet', style: 'בוהו שיק' } },
  { guests: 20, table: 'tb-oak', chair: 'ch-byron', event: { kind: 'brit', season: 'winter', setting: 'outdoor', food: 'served' } },
  { guests: 100, table: 'tb-oak', chair: 'ch-byron', event: { kind: 'company', food: 'light', seating: 'standing' } },
  { guests: 40, event: { kind: 'family', layout: 'bar' } },
  { guests: 120, table: 'tb-oak', chair: 'ch-byron', event: { kind: 'wedding', food: 'served' } },
  { guests: 60, table: 'tb-oak', chair: 'ch-byron', event: { kind: 'birthday', setting: 'outdoor', season: 'summer', time: 'day' }, off: ['umb', 'fan'] },
];
for (const inp of cases) {
  const o = E.compute(inp), sp = S.fromEngine(o, { guests: inp.guests, seats: 8, picked: [inp.table, inp.chair] });
  const shown = o.lines.filter((l) => l.qty > 0 || l.id === 'crew');
  assert.equal(sp.lines.length, shown.length, inp.event.kind + ' line count');
  for (const l of sp.lines) {
    const e = o.lines.find((x) => x.id === l.id);
    assert.ok(e, 'extra line ' + l.id);
    assert.equal(l.q, e.qty, 'qty ' + l.id);
    assert.ok(ID.test(l.id) && l.name && l.name.length <= 80 && l.q <= 5000, 'server would refuse ' + l.id);
    assert.ok(l.reason, 'no reason ' + l.id);
    assert.ok(!l.group || G.has(l.group), 'unknown group ' + l.group);
    assert.equal(l.optional, !!e.optional, 'optional ' + l.id);
  }
  if (inp.table) assert.equal(sp.lines[0].group, 'tables', 'tables first');
  const html = S.listHTML(sp, (l) => `${l.name}|${S.qtyText(l)}|${l.reason}`) + S.documentHTML({ ...sp, guests: inp.guests });
  assert.ok(!/undefined|NaN/.test(html), 'bad text on the page');
  if (inp.guests > 100) assert.ok(o.over_max && sp.assumptions.some((a) => /100/.test(a)), 'over 100 note for the rep');
}
console.log('spec-engine ok', cases.length);
