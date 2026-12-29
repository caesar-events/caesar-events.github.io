// (29.12, coordinator's decision after chat's walk of a memorial for 60 with light food) For a memorial the list adds no
// drinks bar and no lounge corner by itself (rules.memorial). Seating, tables, the buffet, comfort pieces and bins follow the
// usual rules, and a bar or corner the customer asks for or picks stays.
const assert = require('assert'), path = require('path'), R = path.join(__dirname, '..');
const E = require(path.join(R, 'engine', 'engine.js'));
const rules = require(path.join(R, 'engine', 'rules.json')), catalog = require(path.join(R, 'engine', 'catalog.json'));
E.use(rules, catalog);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok ' + name); };
const base = { guests: 60, table: 'tb-oak', chair: 'ch-nap', off: [], want: [], mine: [], tableware: 'ask' };
const run = (ev, o = {}) => E.compute({ ...base, ...o, event: ev });
const ids = r => new Set(r.lines.map(l => l.id));
const isBar = id => /^bar(-|$)/.test(id) && !/^barstool/.test(id);
const m = { kind: 'other', kind_text: 'אזכרה לאבא', food: 'light', setting: 'indoor', season: 'winter', time: 'day' };
t('a memorial gets no drinks bar and no lounge corner, and says so', () => {
  for (const kind_text of ['אזכרה לאבא', 'גילוי מצבה', 'ערב שבעה', 'יום השנה לפטירת סבתא', 'memorial for dad', 'shiva', 'поминки', 'تأبين']) {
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
  for (const kind_text of ['חגיגת שלושים לחברה', 'יום הולדת 30', 'מסיבת שבע ברכות', 'Haddad family dinner']) {
    assert.ok(!run({ ...m, kind_text }).assumptions.includes(rules.memorial.note), kind_text);
  }
});
console.log(n + ' memorial tests passed');
