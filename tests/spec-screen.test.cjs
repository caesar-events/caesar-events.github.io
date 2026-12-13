// Run: node tests/spec-screen.test.cjs   (needs engine.js, rules.json and catalog.json)
// The event screen and the spec say the same thing (UX round 7):
//  - the note "במפרט יש עוד N פריטים" counts only what the screen does not show: the screen's tablecloth and tableware
//    add-ons are the spec's tablecloth and tableware lines, so they are not counted again;
//  - the tablecloth has the screen's name and colour on the spec ("מפה לשולחן · לבן"), and the order carries the colour;
//  - the spec page's title line has the event type, the day and the time of day.
const assert = require('assert'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const E = require(path.join(R, 'engine', 'engine.js')); E.use(require(path.join(R, 'engine', 'rules.json')), require(path.join(R, 'engine', 'catalog.json')));
const CaesarSpec = require(path.join(R, 'spec', 'spec.js'));
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const fnSrc = (head, next) => { const a = html.indexOf(head), b = html.indexOf(next, a); assert.ok(a >= 0 && b > a, 'not found in index.html: ' + head); return html.slice(a, b); };
const specCount = new Function('specNow', 'lines', 'P', 'CaesarSpec', 'window', 'ADDS', 'isOn', 'const ENG_X=[],engQ=()=>0;' + fnSrc('function specCount(){', 'function downloadSpec(') + '\nreturn specCount;');
const P = { cloth: { n: 'מפה לשולחן' }, dish: { n: 'סט כלים לסועד' }, hibar: { n: 'שולחן בר' }, bar: { n: 'בר' }, umb: { n: 'שמשיה' }, 'tb-oval': { n: 'שולחן אובלי' }, 'ch-nap': { n: 'כיסא נפוליאון' } };
const ctx = (g, col) => ({ guests: g, seats: 8, nameOf: (id) => (P[id] || {}).n || id, screen: (id) => (P[id] ? { name: P[id].n, color: col[id] || '' } : null) });

for (const [kind, extra] of [['bat_mitzvah', {}], ['holiday', { holiday: 'hanukkah', season: 'winter', setting: 'indoor', food: 'served' }]]) {
  t(kind + ': the screen\'s cloth is not counted as one more item in the spec', () => {
    const inp = { guests: 40, event: Object.assign({ kind, season: 'summer', time: 'evening', setting: 'outdoor', food: 'buffet', style: 'יווני', layout: 'rows' }, extra), table: 'tb-oval', chair: 'ch-nap', cloth: 'style', tableware: 'ask', want: ['hibar', 'bar'], mine: [] };
    const o = E.compute(inp), sp = { engine: true, ...CaesarSpec.fromEngine(o, { ...ctx(40, { cloth: 'white' }), picked: ['tb-oval', 'ch-nap', 'cloth'] }) };
    assert.ok(sp.lines.some((l) => l.id === 'tablecloth'), 'the case has a tablecloth');
    const screen = [{ id: 'tb-oval' }, { id: 'ch-nap' }, { id: 'cloth' }, ...['hibar', 'bar'].filter((id) => o.lines.some((l) => l.id === id && l.qty > 0)).map((id) => ({ id }))];
    const c = specCount(() => sp, () => screen, P, CaesarSpec, { CaesarSpec }, [], () => false)();
    const ls = CaesarSpec.forCustomerLines(sp.lines), shownIds = new Set(screen.map((l) => l.id).concat('tablecloth'));
    assert.ok(!c.extra.includes('מפה לשולחן') && !c.extra.includes('מפת כותנה'), 'the cloth is on the screen');
    assert.equal(c.extra.length, ls.filter((l) => !shownIds.has(l.id) && !l.optional).length);
    assert.equal(c.all, ls.length);
  });
}
t('tableware on the screen (the add-on is on) is not counted again', () => {
  const o = E.compute({ guests: 40, event: { kind: 'brit', season: 'summer', time: 'day', setting: 'outdoor', food: 'served', layout: 'rows' }, table: 'tb-oval', chair: 'ch-nap', tableware: 'yes' });
  const sp = { engine: true, ...CaesarSpec.fromEngine(o, { ...ctx(40, {}), picked: ['tb-oval', 'ch-nap'] }) };
  assert.ok(sp.lines.some((l) => l.group === 'tableware' && !l.optional), 'firm tableware lines');
  const c = specCount(() => sp, () => [{ id: 'tb-oval' }, { id: 'ch-nap' }, { id: 'dish' }], P, CaesarSpec, { CaesarSpec }, [], () => false)();
  assert.ok(!c.extra.includes('סט כלים לסועד'));
});
t('the tablecloth has the screen\'s name and colour on the page, the download and the order', () => {
  const o = E.compute({ guests: 30, event: { kind: 'birthday', style: 'קלאסי', layout: 'rows' }, table: 'tb-knight', chair: 'ch-louis', cloth: 'style' });
  for (const [col, word] of [['white', 'לבן'], ['sage', 'ירוק מרווה']]) {
    const sp = CaesarSpec.fromEngine(o, { ...ctx(30, { cloth: col }), picked: ['tb-knight', 'ch-louis', 'cloth'] });
    const l = sp.lines.find((x) => x.id === 'tablecloth');
    assert.equal(l.name, 'מפה לשולחן'); assert.equal(l.color, col);
    assert.equal(CaesarSpec.nameText(l), 'מפה לשולחן · ' + word);
    assert.ok(CaesarSpec.rowHTML(l, '').includes('מפה לשולחן · ' + word), 'the spec screen row');
    assert.ok(CaesarSpec.documentHTML({ guests: 30, ...sp }).includes('מפה לשולחן · ' + word), 'the download');
    assert.ok(!CaesarSpec.documentHTML({ guests: 30, ...sp }).includes('מפת כותנה'));
  }
  // the order sends the line's colour (white too), so the rep's email names it
  assert.ok(/color:l\.color\|\|/.test(html), 'order lines carry l.color');
  const dl = fs.readFileSync(path.join(R, 'supabase', 'functions', 'api', 'deliver.ts'), 'utf8');
  assert.ok(/COLOR_NAMES[^;]*white: "לבן"/.test(dl), 'the rep email knows white');
});
t('the added-for-you intro names "לאישורכם" only when a line is marked so', () => {
  const row = (l) => `<i>${l.id}</i>`, mine = { id: 'a', name: 'כיסא', qty: 10, origin: 'picked' };
  const plain = CaesarSpec.listHTML({ lines: [mine, { id: 'b', name: 'פח', qty: 2, origin: 'auto' }] }, row);
  const opt = CaesarSpec.listHTML({ lines: [mine, { id: 'b', name: 'פח', qty: 2, origin: 'auto', optional: true }] }, row);
  assert.ok(plain.includes('מה שהוספנו בשבילכם') && opt.includes('מה שהוספנו בשבילכם'));
  assert.ok(!plain.includes('לאישורכם'), 'no line is marked, so the intro does not explain the mark');
  assert.ok(opt.includes('פריט שמסומן "לאישורכם" הוא המלצה'), 'a marked line gets the explanation');
  assert.ok(plain.includes('לפי מספר האורחים וסוג האירוע. אפשר לבקש מהנציג להוריד או לשנות כל פריט.'));
});
t('the spec page title line: event type, day, time of day', () => {
  assert.equal(CaesarSpec.headline({ eventType: 'בת מצווה', date: '2027-01-20', time: 'evening' }), 'בת מצווה · 20 בינואר · בערב');
  assert.equal(CaesarSpec.headline({ eventType: 'חג (חנוכה)', date: '2026-12-24' }), 'חג (חנוכה) · 24 בדצמבר');
  assert.equal(CaesarSpec.headline({ date: '2027-03-05', time: 'morning' }), '5 במרץ · בבוקר');
  assert.equal(CaesarSpec.headline({}), '');
  assert.equal(CaesarSpec.headline({ eventType: 'ברית', date: '2027-13-01' }), 'ברית');
  // no day picked yet: the season from the chat stands in for it, never the time of day twice
  assert.equal(CaesarSpec.headline({ eventType: 'אירוע חברה', time: 'evening', whenText: 'בחורף, בערב' }), 'אירוע חברה · בחורף · בערב');
  assert.equal(CaesarSpec.headline({ eventType: 'אירוע חברה', time: 'evening', whenText: 'בערב' }), 'אירוע חברה · בערב');
  assert.equal(CaesarSpec.headline({ eventType: 'יום הולדת', whenText: 'באביב או בסתיו' }), 'יום הולדת · באביב או בסתיו');
  assert.equal(CaesarSpec.headline({ eventType: 'בת מצווה', date: '2027-01-20', time: 'evening', whenText: 'בקיץ, בערב' }), 'בת מצווה · 20 בינואר · בערב', 'a picked day wins over the season');
  assert.ok(/\.\.\.eventFacts\(S\.event\)/.test(html), 'specNow passes whenText');
  assert.ok(html.includes('CaesarSpec.headline(sp)') && html.includes('${ckHead(SP)}'), 'the spec page shows it (ckHead, which the date field also redraws)');
  assert.ok(/eventType:S\.event&&S\.event\.kind_name\|\|'',date:S\.date\|\|'',time:S\.event&&S\.event\.time/.test(html), 'specNow passes the date and time');
});
console.log(`${n} screen-and-spec tests passed`);
