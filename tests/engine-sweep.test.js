// Run: node tests/engine-sweep.test.js   (no dependencies)
// The night round of 27.12: every event kind, indoors, outdoors and both, every season, food and seating answer,
// at 20, 40, 60, 100, 200 and 400 guests (14,040 lists). For each list: every line is a catalog item with a name and
// a whole, positive count; no price and no "יווני" anywhere; enough chairs and table places for the seated guests;
// seated + standing = guests; over 100 guests is marked for the rep. As guests grow, no line disappears and no
// count falls. 60 guests outdoors in winter with a buffet gives the CEO's own ratio: 12 heaters, 12 bins, 6 buffets, 3 bars.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const CAT = require('../engine/catalog.json');
E.use(require('./ceo-rules.js')(require('../engine/rules.json')), CAT);
const ids = new Set(Object.keys(CAT.items));
const KINDS = ['brit', 'henna', 'enlist', 'birthday', 'family', 'mitzvah', 'mimouna', 'bachelorette', 'toast', 'wedding', 'company', 'holiday', 'other'];
const GUESTS = [20, 40, 60, 100, 200, 400];
const bad = [];
let n = 0;
for (const kind of KINDS) for (const setting of ['indoor', 'outdoor', 'both']) for (const season of ['summer', 'winter', 'mid'])
  for (const food of ['buffet', 'served', 'light', 'none', '']) for (const seating of ['full', 'mixed', 'standing', '']) {
    let last = null;
    for (const guests of GUESTS) {
      n++;
      const o = E.compute({ guests, event: { kind, setting, season, food, seating, time: 'evening' } });
      const tag = `${kind}/${setting}/${season}/${food || '-'}/${seating || '-'}/${guests}`;
      const j = JSON.stringify(o);
      if (/יווני/.test(j)) bad.push(`${tag}: יווני`);
      if (/price|₪|מחיר/.test(j)) bad.push(`${tag}: a price`);
      for (const l of o.lines) {
        if (!ids.has(l.id)) bad.push(`${tag}: ${l.id} is not in the catalog`);
        if (!l.name) bad.push(`${tag}: ${l.id} has no name`);
        if (!(Number.isInteger(l.qty) && l.qty > 0)) bad.push(`${tag}: ${l.id} qty ${l.qty}`);
        if (/undefined|NaN|null/.test(l.reason || '')) bad.push(`${tag}: ${l.id} reason "${l.reason}"`);
      }
      const sum = (g, re) => o.lines.filter((l) => l.group === g && re.test(l.id)).reduce((s, l) => s + l.qty, 0);
      if (o.seated > 0 && sum('seating', /^ch-/) < o.seated) bad.push(`${tag}: chairs < seated ${o.seated}`);
      if (o.seated > 0 && sum('tables', /^tb-/) * o.per_table < o.seated) bad.push(`${tag}: table places < seated ${o.seated}`);
      if (o.seated + o.alt !== guests) bad.push(`${tag}: seated ${o.seated} + alt ${o.alt} != ${guests}`);
      if ((guests > 100) !== !!o.over_max) bad.push(`${tag}: over_max ${o.over_max}`);
      const q = Object.fromEntries(o.lines.map((l) => [l.id, l.qty]));
      if (last) for (const id in last) {
        if (!(id in q)) bad.push(`${tag}: ${id} disappeared (was ${last[id]})`);
        else if (q[id] < last[id]) bad.push(`${tag}: ${id} fell ${last[id]} -> ${q[id]}`);
      }
      last = q;
    }
  }
assert.strictEqual(n, 14040);
assert.deepStrictEqual(bad.slice(0, 20), [], `${bad.length} problems`);
const ceo = E.compute({ guests: 60, event: { kind: 'wedding', setting: 'outdoor', season: 'winter', food: 'buffet' } });
const by = (g) => ceo.lines.filter((l) => l.group === g).reduce((s, l) => s + l.qty, 0);
assert.deepStrictEqual([by('comfort'), ceo.lines.filter((l) => l.id === 'bin' || /^bin/.test(l.id)).reduce((s, l) => s + l.qty, 0), by('buffet'), by('bar')], [12, 12, 6, 3]);
console.log(`ok engine sweep: ${n} lists`);
