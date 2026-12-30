// (29.12, coordinator's decision after chat's walk of a memorial for 60 with light food) For a memorial the list adds no
// drinks bar and no lounge corner by itself (rules.memorial). Seating, tables, the buffet, comfort pieces and bins follow the
// usual rules, and a bar or corner the customer asks for or picks stays.
const assert = require('assert'), path = require('path'), R = path.join(__dirname, '..');
const E = require(path.join(R, 'engine', 'engine.js'));
const rules = require(path.join(R, 'engine', 'rules.json')), catalog = require(path.join(R, 'engine', 'catalog.json'));
E.use(require('./ceo-rules.js')(rules), catalog);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok ' + name); };
const base = { guests: 60, table: 'tb-oak', chair: 'ch-nap', off: [], want: [], mine: [], tableware: 'ask' };
const run = (ev, o = {}) => E.compute({ ...base, ...o, event: ev });
const ids = r => new Set(r.lines.map(l => l.id));
const isBar = id => /^bar(-|$)/.test(id) && !/^barstool/.test(id);
const m = { kind: 'other', kind_text: 'אזכרה לאבא', food: 'light', setting: 'indoor', season: 'winter', time: 'day' };
t('a memorial gets no drinks bar and no lounge corner, and says so', () => {
  for (const kind_text of ['אזכרה לאבא', 'גילוי מצבה', 'שבעה', 'ניחום אבלים אצל המשפחה', 'ימי השבעה של סבא', 'יום השנה לפטירת סבתא', 'memorial for dad', 'shiva', 'tombstone unveiling', 'поминки', 'تأبين']) {
    const r = run({ ...m, kind_text });
    assert.ok(![...ids(r)].some(isBar), kind_text + ': no bar');
    for (const id of ['sofam', 'arm', 'coffee']) assert.ok(!ids(r).has(id), kind_text + ': no ' + id);
    assert.ok(r.assumptions.includes(rules.memorial.note), kind_text + ': the note');
  }
});
t('the rest follows the usual rules', () => {
  const r = run(m), p = run({ ...m, kind_text: 'מסיבה' }), q = id => (r.lines.find(l => l.id === id) || {}).qty;
  for (const id of ['tb-oak', 'ch-nap', 'bin', 'reception']) assert.equal(q(id), (p.lines.find(l => l.id === id) || {}).qty, id);
  assert.ok([...ids(r)].some(id => /^buffet/.test(id)), 'the buffet for the light food stays');
  assert.ok([...ids(p)].some(isBar) && ids(p).has('sofam'), 'a party of the same shape still gets them');
});
t('a bar or a corner the customer picked stays', () => {
  assert.ok([...ids(run(m, { want: ['bar'], mine: ['bar'] }))].some(isBar), 'a picked bar');
  assert.ok(ids(run(m, { want: ['sofam'], mine: ['sofam'] })).has('sofam'), 'a picked sofa brings its corner');
});
t('words that only look alike are no memorial', () => {
  for (const kind_text of ['חגיגת שלושים לחברה', 'יום הולדת 30', 'מסיבת שבע ברכות', 'Haddad family dinner', 'מסיבה בשבעה בדצמבר',
    'יומולדת לשבעה ילדים', 'product unveiling for our new car', 'company unveiling event', 'Memorial Day BBQ']) {
    assert.ok(!run({ ...m, kind_text }).assumptions.includes(rules.memorial.note), kind_text);
  }
  // code's finds: a known kind never loses its bar, even with a memorial-like word in the customer's first answer
  for (const [kind, kind_text] of [['wedding', 'חתונה בשבעה ביולי, 100 איש'], ['birthday', 'יום הולדת 40 בשבעה בערב'], ['birthday', 'אזכרה? לא, יום הולדת']]) {
    const r = run({ ...m, kind, kind_text });
    assert.ok(!r.assumptions.includes(rules.memorial.note), kind_text);
  }
  assert.ok([...ids(run({ ...m, kind: 'wedding', kind_text: 'חתונה בשבעה ביולי' }))].some(isBar), 'the wedding keeps its bar');
});
console.log(n + ' memorial tests passed');
