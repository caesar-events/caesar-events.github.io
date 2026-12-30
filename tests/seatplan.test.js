// Run: node tests/seatplan.test.js   (no dependencies)
// The free seating diagram: every table and every seated guest of the engine's list is drawn, nothing more.
const assert = require('assert');
const path = require('path');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const S = require(path.join(__dirname, '..', 'viz', 'seatplan.js'));
// (29.12) these checks pin the CEO's seat share, which now only sizes the bar tables and lounge corners on top of a seat for
// every guest (rules seat_all, Noam). They run with seat_all off; tests/seat-all.test.js checks the rule that is on.
E.use(require('./ceo-rules.js')(require('../engine/rules.json'), { seat_all: false }), require('../engine/catalog.json'));
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const ev = (kind, extra) => Object.assign({ kind, season: 'summer', time: 'evening', setting: 'outdoor', food: 'buffet', style: 'כפרי' }, extra || {});
const count = (svg, cls) => (svg.match(new RegExp(`class="${cls}"`, 'g')) || []).length;
const clean = (svg) => { assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>')); assert.ok(!/NaN|undefined|Infinity/.test(svg)); };

t('a seated event: one drawn table per table on the list, one chair per seated guest (no spare chairs)', () => {
  const o = E.compute({ guests: 40, event: ev('brit', { setting: 'indoor', food: 'served' }), table: 'tb-oak', chair: 'ch-byron' });
  const r = S.svg(o, { guests: 40 });
  clean(r.svg);
  assert.equal(count(r.svg, 't'), o.tables); assert.equal(count(r.svg, 'c'), o.seated);
  assert.ok(o.chairs > o.seated);
  assert.equal(count(r.svg, 'r'), o.lines.find(l => l.id === 'bar').qty);   // the bars
  assert.equal(count(r.svg, 'e'), 1);                                        // the reception table
  assert.ok(r.svg.includes(`${o.tables} שולחנות`) && r.svg.includes(`${o.seated} מקומות ישיבה`) && r.svg.includes('>תרשים הושבה<'));
});
t('the number on each table is the guests who sit there, and they add up to the seated guests', () => {
  const o = E.compute({ guests: 95, event: ev('wedding', { seating: 'full' }), table: 'tb-oak', chair: 'ch-byron' });
  const r = S.svg(o, { guests: 95 });
  assert.equal(r.plan.at.reduce((a, b) => a + b, 0), o.seated);
  assert.ok(Math.max(...r.plan.at) <= o.per_table);
  assert.equal(count(r.svg, 'c'), o.seated);
});
t('buffets: every one on the list is drawn', () => {
  const o = E.compute({ guests: 150, event: ev('wedding'), table: 'tb-oak', chair: 'ch-byron' });
  const r = S.svg(o, { guests: 150 });
  const want = o.lines.filter(l => l.group === 'buffet').reduce((s, l) => s + l.qty, 0);
  assert.ok(want > 0); assert.equal(count(r.svg, 'b'), want);
  clean(r.svg);
});
t('one long table: the tables joined into long tables of up to 6, every seated guest along the sides', () => {
  const o = E.compute({ guests: 150, event: ev('wedding', { layout: 'long' }), table: 'tb-oak', chair: 'ch-byron' });
  const r = S.svg(o, { guests: 150, layout: 'long' });
  assert.equal(count(r.svg, 't'), Math.ceil(o.tables / 6)); assert.equal(r.plan.lines, 3);
  assert.equal(count(r.svg, 'c'), o.seated);
  clean(r.svg);
});
t('round tables: chairs around each one', () => {
  const o = E.compute({ guests: 120, event: ev('corporate', { setting: 'indoor' }), table: 'tb-round', chair: 'ch-byron' });
  const r = S.svg(o, { guests: 120, round: true });
  assert.ok(r.svg.includes('<circle class="t"'));
  assert.equal(count(r.svg, 't'), o.tables); assert.equal(count(r.svg, 'c'), o.seated);
});
t('a standing event: no dining tables, the bar tables with two stools each', () => {
  const o = E.compute({ guests: 50, event: ev('birthday', { layout: 'bar' }), table: 'tb-oak', chair: 'ch-byron' });
  const r = S.svg(o, { guests: 50, layout: 'bar' });
  const hibar = o.lines.filter(l => l.rule === 'bar_table').reduce((s, l) => s + l.qty, 0);
  assert.ok(hibar > 0 && r.plan.bar);
  assert.equal(count(r.svg, 't'), hibar); assert.equal(count(r.svg, 'c'), hibar * 2);
  assert.ok(r.svg.includes('אירוע קליל'));
  assert.ok(!r.svg.includes('המספר על כל שולחן'));   // no table carries a number here
  clean(r.svg);
});
t('what the diagram does not draw (fans, bins, umbrellas…) is named under it, with the quantity', () => {
  const o = E.compute({ guests: 150, event: ev('wedding'), table: 'tb-oak', chair: 'ch-byron' });
  const r = S.svg(o, { guests: 150, nameOf: l => 'שם ' + l.id });
  for (const id of ['fan', 'bin']) { const l = o.lines.find(x => x.id === id); assert.ok(l); assert.ok(r.svg.includes(l.qty > 1 ? `${l.qty} × שם ${id}` : `שם ${id}`), id); }
  assert.ok(!r.svg.includes('שם plate'));   // tableware is not in the picture or the diagram
});
t('names are escaped: a product name cannot break the drawing', () => {
  const o = E.compute({ guests: 150, event: ev('wedding'), table: 'tb-oak', chair: 'ch-byron' });
  const r = S.svg(o, { guests: 150, nameOf: () => '<script>"x"&' });
  assert.ok(!r.svg.includes('<script>') && r.svg.includes('&lt;script&gt;&quot;x&quot;&amp;'));
});
t('one long table with a round table: drawn as separate round tables, not one long table', () => {
  const o = E.compute({ guests: 60, event: ev('wedding', { seating: 'full', layout: 'long' }), table: 'tb-round', chair: 'ch-byron' });
  assert.equal(S.build(o, { guests: 60, layout: 'long', round: true }).long, false);
  assert.equal(S.build(o, { guests: 60, layout: 'long' }).long, true, 'a long table that is not round still joins');
  const r = S.svg(o, { guests: 60, layout: 'long', round: true }), rows = S.svg(o, { guests: 60, layout: 'rows', round: true });
  assert.equal(r.svg, rows.svg);
});
t('chairs at one long table follow the picture: up to 8 on the sides, then one at each end', () => {
  assert.deepStrictEqual(S.sides(8), { top: 4, bottom: 4, ends: 0 });
  assert.deepStrictEqual(S.sides(9), { top: 4, bottom: 4, ends: 1 });
  assert.deepStrictEqual(S.sides(10), { top: 4, bottom: 4, ends: 2 });
  assert.deepStrictEqual(S.sides(12), { top: 5, bottom: 5, ends: 2 });
});
t('every guest count and event kind draws cleanly', () => {
  for (const kind of ['brit', 'bar_mitzvah', 'wedding', 'birthday', 'corporate'])
    for (const g of [10, 25, 60, 100, 180, 400])
      for (const layout of ['rows', 'long', 'bar']) {
        const o = E.compute({ guests: g, event: ev(kind, { layout }), table: 'tb-oak', chair: 'ch-byron' });
        const r = S.svg(o, { guests: g, layout });
        clean(r.svg);
        if (!r.plan.bar) assert.equal(count(r.svg, 'c'), o.seated, `${kind} ${g} ${layout}`);
        assert.ok(r.width >= 360 && r.width < 2400 && r.height < 4000, `${kind} ${g} ${layout}: ${r.width}x${r.height}`);
      }
});
t('the note wraps into even lines: no line is a lone word when the text has more to share', () => {
  const texts = [['סקיצה לתכנון, לא בקנה מידה. המספר על כל שולחן הוא כמה יושבים בו.', ' '], ['עוד 24 אורחים בפינות הישיבה ובעמידה', ' '],
    ['וגם: 4 × מאוורר עומד · 6 × פח עץ · 9 × מפה לבנה · 80 × כלי אוכל לסועד · עמדת קבלה · 3 × פטריית חימום', ' · ']];
  for (const [text, sep] of texts)
    for (let per = 24; per <= 90; per++) { // 24 is the shortest line the diagram uses
      const lines = S.wrap(text, per, sep), greedy = [];
      for (const w of text.split(sep)) { const l = greedy[greedy.length - 1]; if (l != null && (l + sep + w).length <= per) greedy[greedy.length - 1] = l + sep + w; else greedy.push(w); }
      assert.equal(lines.join(sep), text, `${per}: nothing lost or reordered`);
      assert.ok(lines.every(l => l.length <= per || !l.includes(' ')), `${per}: a line is too long`);
      assert.ok(lines.length <= greedy.length, `${per}: more lines than needed`);
      const words = text.split(sep).length;
      if (lines.length > 1 && words >= 2 * lines.length) assert.ok(lines.every(l => l.split(sep).length >= 2), `${per}: lone word in ${JSON.stringify(lines)}`);
    }
});
t('the note on table numbers is a line of its own, never split with its last words alone', () => {
  for (const g of [12, 30, 60, 100]) {
    const o = E.compute({ guests: g, event: ev('birthday'), table: 'tb-oak', chair: 'ch-byron' });
    const r = S.svg(o, { guests: g });
    assert.ok(r.svg.includes('>המספר על כל שולחן הוא כמה יושבים בו.<'), `${g}: the sentence is not whole on one line`);
    assert.ok(r.svg.includes('>סקיצה לתכנון, לא בקנה מידה.<'), `${g}: the first sentence is not whole on one line`);
  }
  const bar = E.compute({ guests: 40, event: ev('birthday', { layout: 'bar' }), table: 'tb-oak', chair: 'ch-byron' });
  const rb = S.svg(bar, { guests: 40, layout: 'bar' });
  if (rb.plan.bar) assert.ok(!rb.svg.includes('כמה יושבים בו'), 'a standing event has no numbers on tables');
});
t('bars: a bar table the style picked is not counted as a drinks bar; the label has the spec\'s counts', () => {
  // the UX finding (round 6 and 7): a Milano bar table from the style (rule "want") was drawn and counted as a third bar
  for (const [kind, extra] of [['bat_mitzvah', {}], ['holiday', { holiday: 'hanukkah', season: 'winter', setting: 'indoor', food: 'served' }], ['brit', { time: 'day' }]]) {
    const o = E.compute({ guests: 40, event: ev(kind, Object.assign({ style: 'יווני', layout: 'rows' }, extra)), table: 'tb-oval', chair: 'ch-nap', want: ['hibar', 'bar'], mine: ['hibar'] });   // the customer's own bar table (one nobody picked stays out when everyone sits, 12.12)
    const r = S.svg(o, { guests: 40, layout: 'rows' });
    clean(r.svg);
    const drinks = o.lines.filter(l => /^bar(-|$)/.test(l.id)).reduce((a, l) => a + l.qty, 0);
    const tables = o.lines.filter(l => l.id === 'hibar' || /^bartable-/.test(l.id)).reduce((a, l) => a + l.qty, 0);
    assert.ok(drinks > 0 && tables > 0, kind + ': the case has both');
    assert.equal(r.plan.bars, drinks, kind + ': drinks bars as on the list');
    assert.equal(count(r.svg, 'r'), drinks, kind + ': one drawn bar per drinks bar');
    assert.ok(r.svg.includes(`>${S.barsLabel(r.plan)}<`), kind + ': the label is drawn');
  }
  assert.equal(S.barsLabel({ bars: 2, hibar: 1, bar: false }), '2 ברים, שולחן בר אחד');
  assert.equal(S.barsLabel({ bars: 1, hibar: 3, bar: false }), 'בר אחד, 3 שולחנות בר');
  assert.equal(S.barsLabel({ bars: 2, hibar: 6, bar: true }), '2 ברים', 'a standing event draws its bar tables on the floor');
  // a seated event with bar tables and no drinks bar names them under the diagram, so nothing on the list is hidden
  const nb = S.build({ lines: [{ id: 'tb-oak', qty: 3, rule: 'per_table.tb-oak' }, { id: 'ch-byron', qty: 25, rule: 'spare_pct' }, { id: 'hibar', qty: 2, rule: 'want', group: 'bar', name: 'שולחן בר מילאנו' }], seated: 24 }, { guests: 24 });
  assert.equal(nb.bars, 0); assert.ok(nb.rest.includes('2 × שולחן בר מילאנו'));
});
t('the lines under the diagram put the count in front, as on the event screen, and a single piece goes by name alone', () => {
  const lines = [{ id: 'tb-oak', qty: 3, rule: 'per_table.tb-oak' }, { id: 'ch-byron', qty: 25, rule: 'spare_pct' },
    { id: 'bin', qty: 6, pictured: true, name: 'פח אשפה דקורטיבי מעץ' }, { id: 'fan', qty: 1, pictured: true, name: 'מאוורר עומד' }];
  const r = S.svg({ lines, seated: 24 }, { guests: 24 });
  assert.deepEqual(r.plan.rest, ['6 × פח אשפה דקורטיבי מעץ', 'מאוורר עומד']);
  assert.ok(!r.svg.includes('פח אשפה דקורטיבי מעץ 6') && !r.svg.includes('מאוורר עומד 1'), 'no count stuck after the name');
});
t('the buffets label reads in Hebrew order, with one buffet in the singular', () => {
  const plan = (n) => S.svg({ lines: [{ id: 'tb-oak', qty: 3, rule: 'per_table.tb-oak' }, { id: 'ch-byron', qty: 25, rule: 'spare_pct' }, { id: 'buffet', qty: n, group: 'buffet', pictured: true, name: 'מזנון' }], seated: 24 }, { guests: 24 }).svg;
  assert.ok(plan(3).includes('>3 מזנונים<') && !plan(3).includes('מזנונים 3'));
  assert.ok(plan(1).includes('>מזנון אחד<'));
});
t('one guest left over reads "עוד אורח אחד", never "עוד 1 אורחים"', () => {
  const o = E.compute({ guests: 31, event: ev('brit'), table: 'tb-oak', chair: 'ch-byron' });
  const r = S.svg(o, { guests: 31 });
  assert.equal(r.plan.alt, 1);
  assert.ok(r.svg.includes('עוד אורח אחד בפינות הישיבה ובעמידה') && !r.svg.includes('עוד 1 אורחים'));
});
console.log(`${n} seating diagram tests passed`);
