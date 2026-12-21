// Run: node tests/seatplan-bars.test.js   (no dependencies)
// known-issues #7 (11.12): the seating drawing once counted a Milano bar table that came from the style as a drinks bar
// ("ברים 3" on the drawing, 2 bars in the spec). The drawing now tells them apart by the product. This locks it in over
// every kind of event, style, size and layout: the drawn drinks bars always equal the spec's drinks bars.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const S = require(path.join(__dirname, '..', 'viz', 'seatplan.js'));
E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
let cases = 0, withBarTable = 0;
for (const kind of ['brit', 'bar_mitzvah', 'wedding', 'birthday', 'corporate'])
  for (const style of ['בוהו', 'כפרי', 'מודרני', 'יוקרתי'])
    for (const guests of [20, 30, 45, 80, 150])
      for (const layout of ['rows', 'long', 'bar']) {
        let o;
        try { o = E.compute({ guests, event: { kind, season: 'summer', time: 'evening', setting: 'outdoor', food: 'buffet', style, layout }, table: 'tb-oak', chair: 'ch-byron' }); } catch (e) { continue; }
        const r = S.svg(o, { guests, layout });
        const drinks = o.lines.filter((l) => /^bar(-|$)/.test(l.id)).reduce((s, l) => s + l.qty, 0);
        const drawn = (r.svg.match(/class="r"/g) || []).length;
        assert.equal(drawn, drinks, `${kind} ${style} ${guests} ${layout}: ${drawn} bars drawn, ${drinks} in the spec`);
        if (o.lines.some((l) => l.id === 'hibar' || /^bartable-/.test(l.id))) withBarTable++;
        cases++;
      }
assert.ok(cases > 250, 'the matrix ran'); assert.ok(withBarTable > 0, 'some cases have bar tables next to the bars');
// the case from the report: a brit, 30 guests, boho
const o = E.compute({ guests: 30, event: { kind: 'brit', season: 'summer', time: 'evening', setting: 'outdoor', food: 'buffet', style: 'בוהו' }, table: 'tb-oak', chair: 'ch-byron' });
const drinks = o.lines.filter((l) => /^bar(-|$)/.test(l.id)).reduce((s, l) => s + l.qty, 0);
assert.equal((S.svg(o, { guests: 30 }).svg.match(/class="r"/g) || []).length, drinks);
console.log(`seating drawing bars: ${cases} cases (${withBarTable} with bar tables), the drawn bars always match the spec`);
