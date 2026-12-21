// Run: node tests/spec.test.cjs  (spec.js against an engine answer shaped like contract.md v1)
const assert = require('assert');
const S = require('../spec/spec.js');
const out = {
  v: 1, rules_version: '2026-12-11-ceo-partial', profile: 'home', seat_pct: 70, guests: 50, seated: 35, alt: 15, per_table: 10, tables: 4, chairs: 37,
  lines: [
    { id: 'plates', qty: 74, group: 'tableware', name: 'צלחות', reason: '2 לכל סועד ועוד 5%', rule: 'tableware.plate', pictured: false, optional: true },
    { id: 'tb-oak', qty: 4, group: 'tables', name: 'שולחן עץ אלון ענק', reason: '35 אורחים ליד שולחנות, 10 לשולחן', rule: 'seats.tb-oak', pictured: true },
    { id: 'ch-byron', qty: 37, group: 'seating', name: 'כיסא ביירון', reason: 'כיסא לכל סועד ועוד 5%', pictured: true },
    { id: 'lounge', qty: 1, group: 'lounge', name: 'פינת ישיבה', unit: 'פינות', reason: 'פינה לכל 20 אורחים שלא ליד שולחן', pictured: true },
    { id: 'fan', qty: 0, group: 'comfort', name: 'מאוורר', reason: 'x' },
    { id: 'bin', qty: 5, group: 'service', name: 'פח', reason: '' },
  ],
  removed: [{ id: 'umb', reason: 'הלקוח הוריד' }], assumptions: ['המנכ"ל עוד לא ענה על מאווררים'],
};
const f = S.fromEngine(out, { guests: 50, picked: ['tb-oak', 'ch-byron'], nameOf: (id) => ({ umb: 'שמשייה' }[id] || id) });
assert.deepStrictEqual(f.lines.map((l) => l.id), ['tb-oak', 'ch-byron', 'lounge', 'bin', 'plates'], 'group order, zero lines dropped');
assert.strictEqual(f.lines[0].q, 4); assert.strictEqual(f.lines[0].origin, 'picked'); assert.strictEqual(f.lines[2].origin, 'auto');
assert.ok(f.lines[3].reason.length > 0, 'a line without a reason still gets one');
assert.strictEqual(f.lines[4].optional, true);
assert.strictEqual(S.qtyText(f.lines[2]), '1 פינות');
assert.deepStrictEqual(f.removed, [{ id: 'umb', name: 'שמשייה', reason: 'הלקוח הוריד' }]);
assert.strictEqual(f.assumptions.length, 1);
const spec = { no: 'K-1', guests: 50, eventType: 'ברית', ...f };
const doc = S.documentHTML(spec);
for (const t of ['שולחנות', 'כלי אוכל', 'לאישורכם', 'מה שהורדנו לבקשתכם', 'שמשייה', 'סוג האירוע']) assert.ok(doc.includes(t), t);
assert.ok(!doc.includes('המנכ"ל'), 'notes for the rep stay off the customer page');
const list = S.listHTML(spec, (l) => `<i>${l.id}</i>`);
assert.ok(list.indexOf('tb-oak') < list.indexOf('מה שהוספנו') && list.indexOf('lounge') > list.indexOf('מה שהוספנו'));
// the old app list still works
const old = S.annotate([{ id: 'ch-byron', q: 30 }, { id: 'tb-oval', q: 4 }], { guests: 30, seats: 8 });
assert.ok(old[0].reason.includes('30') && old.every((l) => l.origin === 'picked'));
// tableware: the customer sees one line whose number is the place settings (diners and the spare), as the event screen shows
const tw = S.forCustomerLines([{ id: 'plate', q: 159, group: 'tableware', name: 'צלחת' }, { id: 'napkin', q: 53, group: 'tableware', name: 'מפית' }, { id: 'tb-oak', q: 5, group: 'tables', name: 'שולחן' }]);
const one = tw.find((l) => l.id === 'tableware'); assert.strictEqual(one.sets, 53); assert.strictEqual(S.qtyText(one), '53 סטים');
assert.strictEqual(S.setsOf([{ group: 'tableware', qty: 106 }, { group: 'tableware', qty: 53 }, { group: 'tables', qty: 2 }]), 53, 'engine lines (qty) too');
assert.strictEqual(S.setsOf([]), 0);
// a date said in the chat fills the spec's date
const T = '2026-12-11';
const D = (t, want) => assert.strictEqual(S.dateOf(t, T), want, t);
D('15 במאי', '2027-05-15'); D('ב-15 למאי', '2027-05-15'); D('ה-15 במאי 2027', '2027-05-15'); D('15 מאי', '2027-05-15');
D('האירוע יהיה ב 3 בינואר, בערב', '2027-01-03'); D('20 בדצמבר', '2026-12-20'); D('10 בדצמבר', '2027-12-10');
D('15.5', '2027-05-15'); D('15/05/27', '2027-05-15'); D('15.5.2027', '2027-05-15'); D('May 15', '2027-05-15'); D('15 may', '2027-05-15');
D('50 אורחים', ''); D('בשעה 19:30', ''); D('במאי', ''); D('31.2', ''); D('15.5.2026', ''); D('1.1.2030', ''); D('2.5 שעות', ''); D('2.5', '2027-05-02');
D('29.2', '2028-02-29');
assert.strictEqual(S.dateFromAnswers([{ q: 'מתי?', a: '15 במאי' }, { q: 'איפה?', a: 'בחצר' }, { q: '', a: 'בעצם ב-20 במאי' }], T), '2027-05-20', 'the newest date wins');
assert.strictEqual(S.dateFromAnswers([{ q: 'מתי?', a: 'בקיץ, בערב' }], T), '');
// a piece the engine listed with no floor in the customer's photo (index.html roomIds): the screen and the saved page say the rep checks it
{
  const sp = S.fromEngine(out, { guests: 50, tight: ['lounge'] });
  const lounge = sp.lines.find((l) => l.id === 'lounge'), bin = sp.lines.find((l) => l.id === 'bin');
  assert.strictEqual(lounge.room, true); assert.ok(!('room' in bin), 'only the flagged piece');
  assert.ok(S.rowHTML(lounge, '').includes(S.ROOM_NOTE) && !S.rowHTML(bin, '').includes(S.ROOM_NOTE));
  const doc = S.documentHTML(sp);
  assert.strictEqual(doc.split(S.ROOM_NOTE).length - 1, 1);
  assert.ok(!S.documentHTML(S.fromEngine(out, { guests: 50 })).includes(S.ROOM_NOTE), 'no tight, no line');
  // no photo, the sample place was read: the note names the sample place (UX round 19)
  const ss = S.fromEngine(out, { guests: 50, tight: ['lounge'], sample: true }), sl = ss.lines.find((l) => l.id === 'lounge');
  assert.strictEqual(sl.room, 'sample');
  assert.ok(S.rowHTML(sl, '').includes(S.ROOM_NOTE_SAMPLE) && !S.rowHTML(sl, '').includes(S.ROOM_NOTE));
  assert.ok(S.documentHTML(ss).includes(S.ROOM_NOTE_SAMPLE) && !S.documentHTML(ss).includes('שצילמתם'));
}

// spec QA 14.12: a customer with about 800 guests reads the same count as in the mail; the engine's large-items line is kept; long text wraps
{
  const f = S.fromEngine({ lines: [{ id: 'tb-oak', qty: 10, group: 'tables', name: 'שולחן', origin: 'picked' }], large_note: 'באירוע של יותר מ-100 אורחים, הנציג יתאים איתכם את הכמות' }, { guests: 100 });
  assert.strictEqual(f.largeNote, 'באירוע של יותר מ-100 אורחים, הנציג יתאים איתכם את הכמות');
  const big = S.documentHTML({ guests: 100, big: 800, ...f, note: 'https://example.com/' + 'x'.repeat(80) });
  assert.ok(big.includes('<b dir="auto">100 מתוך כ-800</b>'), 'the guests row says 100 of about 800');
  assert.ok(big.includes('<p class="p">באירוע של יותר מ-100 אורחים'), 'the large-items line is in the download');
  assert.ok(/\.p\{[^}]*overflow-wrap:anywhere/.test(big), 'a long link in the note wraps');
  const small = S.documentHTML({ guests: 40, big: 0, ...S.fromEngine({ lines: [{ id: 'tb-oak', qty: 4, group: 'tables', name: 'שולחן' }] }, { guests: 40 }) });
  assert.ok(small.includes('<b dir="auto">40</b>') && !small.includes('מתוך כ-'), 'a normal event keeps its plain count');
}

// UX #580: a Hebrew name or reason on a page in another language carries lang="he"
{
  const line = { id: 'fan', qty: 2, name: 'מאוורר', reason: 'חם בקיץ', group: 'climate', origin: 'auto' };
  const heRow = S.rowHTML(line);
  assert.ok(!/lang="he"/.test(heRow), 'no lang on a Hebrew page');
  global.document = { documentElement: { lang: 'en' } };
  const enRow = S.rowHTML(line);
  assert.ok(/<span lang="he" dir="rtl">מאוורר<\/span>/.test(enRow), 'name marked Hebrew on an English page');
  assert.ok(/<em class="spec-r" lang="he" dir="rtl">/.test(enRow), 'reason marked Hebrew on an English page');
  const enOk = S.rowHTML({ ...line, name: 'Fan', reason: 'Hot in summer' });
  assert.ok(!/lang="he"/.test(enOk), 'English text gets no lang');
  delete global.document;
  S.setUiLang(() => 'ar');
  assert.ok(/lang="he"/.test(S.rowHTML(line)), 'the app\'s own language (setUiLang) decides');
  S.setUiLang(() => 'he');
  assert.ok(!/lang="he"/.test(S.rowHTML(line)), 'Hebrew screen: no lang');
  S.setUiLang(null);
}
// guests away from the tables: one guest in the singular (UX, 13.12), more in the plural
assert.strictEqual(S.forCustomer('שולחן בר לכל 15 אורחים שלא ליד שולחן (1)'), 'שולחן בר לכל 15 אורחים שלא יושבים ליד שולחן (אצלכם אורח אחד כזה)');
assert.strictEqual(S.forCustomer('שולחן בר לכל 15 אורחים שלא ליד שולחן (12)'), 'שולחן בר לכל 15 אורחים שלא יושבים ליד שולחן (אצלכם 12 אורחים כאלה)');
// the downloaded page says what the mail and the app say (UX 20.12): "בכפוף לזמינות", and "no carrying" only without a setup crew
{
  const plain = S.documentHTML(spec), crew = S.documentHTML({ ...spec, lines: [...spec.lines, { id: 'crew', name: 'צוות הקמה', q: 1, reason: '' }] });
  assert.ok(plain.includes('הכול בכפוף לזמינות.') && !plain.includes('כפוף לאישור זמינות'));
  assert.ok(plain.includes('המחיר לא כולל סבלות'), 'no crew: the carrying line is there');
  assert.ok(crew.includes('הכול בכפוף לזמינות.') && !crew.includes('המחיר לא כולל סבלות'), 'with a setup crew it is gone');
}
// over 100 guests: the engine's Hebrew line is rebuilt in the customer's language on the page and the screen (spec, 21.12)
{
  const he = 'באירוע של יותר מ-100 אורחים, הנציג יתאים איתכם את הכמות של הפריטים הגדולים: מזנונים, ברים, פינות ישיבה ופטריות חימום.';
  assert.strictEqual(S.largeNoteText(he, 'he'), he);
  assert.strictEqual(S.largeNoteText(he, 'en'), 'With more than 100 guests, the representative will adjust the quantity of the large items with you: buffets, bars, lounge corners and patio heaters.');
  assert.strictEqual(S.largeNoteText(he, 'ru'), 'Если гостей больше 100, представитель согласует с вами количество крупных предметов: буфеты, бары, зоны отдыха и уличные обогреватели.');
  assert.strictEqual(S.largeNoteText(he, 'ar'), 'في مناسبة لأكثر من 100 ضيف، سيحدد المندوب معكم كمية القطع الكبيرة: البوفيهات، البارات، زوايا الجلوس ومدافئ خارجية.');
  assert.strictEqual(S.largeNoteText('באירוע של יותר מ-100 אורחים, הנציג יתאים איתכם את הכמות של הפריטים הגדולים: פינות ישיבה.', 'en'), 'With more than 100 guests, the representative will adjust the quantity of the large items with you: lounge corners.');
  assert.strictEqual(S.largeNoteText('משהו אחר', 'ru'), 'משהו אחר', 'any other text comes back as it was');
  assert.strictEqual(S.largeNoteText('', 'en'), '');
  // the template the parser reads is the one rules.json writes (a change there must change the parser too)
  const R = require('../engine/rules.json').large_note;
  assert.strictEqual(R.text, 'באירוע של יותר מ-{max} אורחים, הנציג יתאים איתכם את הכמות של הפריטים הגדולים: {items}.');
  for (const it of R.items) assert.ok(S.largeNoteText(R.text.replace('{max}', '100').replace('{items}', it.name), 'en') !== R.text.replace('{max}', '100').replace('{items}', it.name), 'every large item has its words: ' + it.name);
  const page = S.documentHTML({ ...spec, lang: 'en', largeNote: he });
  assert.ok(page.includes('patio heaters') && !page.includes('הפריטים הגדולים'), 'the English page carries the English line');
}
console.log('spec.js ok');
