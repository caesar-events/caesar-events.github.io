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
{ // printed on A4 (14.12): rows, pictures and group headings never split; from page 2 a line names Caesar and the request; a page count
  const h = S.documentHTML({ ...spec, no: 'K-9"\\</style><script>x</script>' });
  const css = h.slice(h.indexOf('<style>'), h.indexOf('</style>'));
  assert.ok(/@page\{size:A4;/.test(css), 'A4');
  assert.ok(css.includes('@page:first{@top-right{content:none}}'), 'page 1 has its own header, so the running line starts on page 2');
  assert.ok(/@top-right\{content:"קיסר אירועים · המפרט לאירוע · K-9\\"\\\\\\3c \/style>\\3c script>x\\3c \/script>"/.test(css), 'the request number is kept inside the CSS string: ' + css.match(/@top-right\{content:"[^;]*/)[0]);
  assert.strictEqual(h.split('</style>').length, 2, 'nothing in the request number ends the style early');
  const ff = S.documentHTML({ ...spec, no: 'K\f1\r\n2' });
  assert.ok(/@top-right\{content:"[^"]*K 1 2"/.test(ff), 'form feed and line breaks become one space, so the CSS string stays closed');
  assert.ok(css.includes('content:counter(page) "/" counter(pages)'), 'page count with no spaces, so it reads 1/2 in a right-to-left page too');
  const print = css.slice(css.indexOf('@media print{'));
  assert.ok(/tr\{[^}]*break-inside:avoid/.test(print) && /img\{[^}]*break-inside:avoid/.test(print), 'a row or a picture never splits across pages');
  assert.ok(/tr:has\(th\)\{[^}]*break-after:avoid/.test(print) && /h2\{[^}]*break-after:avoid/.test(print), 'a heading stays with what follows it');
  assert.ok(!S.documentHTML({ ...spec, no: '' }).includes('המפרט לאירוע · "'), 'no request number: no trailing dot');
}
{ // the seating diagram in the downloaded spec (14.12): a picture of the phone's own drawing, at the end; never raw SVG in the page
  const P = require('../viz/seatplan.js');
  const sm = P.svg(out, { guests: 50 });
  const h = S.documentHTML({ ...spec, plan: { svg: sm.svg, width: sm.width, height: sm.height } });
  const fig = h.match(/<figure class="plan( tall)?"><img src="data:image\/svg\+xml;charset=utf-8,([^"]+)" width="(\d+)" height="(\d+)" alt="תרשים הושבה"><\/figure>/);
  assert.ok(fig, 'one figure with the drawing as a data: picture');
  assert.strictEqual(decodeURIComponent(fig[2]), sm.svg, 'the drawing itself, unchanged');
  assert.ok(!h.includes('<svg'), 'no SVG markup in the page: nothing inside the drawing can run or restyle it');
  assert.ok(h.indexOf('<figure class="plan') > h.indexOf('<p class="s">'), 'last, after the small print: the list and the note stay together');
  assert.strictEqual(!!fig[1], sm.height > sm.width * 1.3);
  const print = h.slice(h.indexOf('@media print{'));
  assert.ok(/\.plan\{[^}]*break-inside:avoid/.test(print) && /\.plan img\{[^}]*max-height:12\.5cm/.test(print) && /\.plan\.tall img\{max-height:24cm\}/.test(print), 'half a page at most; a tall one a page; never split');
  // a tall drawing (a big event) gets a page of its own
  const tall = S.documentHTML({ ...spec, plan: { svg: '<svg x="1"></svg>', width: 500, height: 1900 } });
  assert.ok(tall.includes('<figure class="plan tall">'));
  // anything that is not a drawing with a size is left out, and so is no plan at all
  for (const bad of [null, {}, { svg: '<img src=x onerror=alert(1)>', width: 10, height: 10 }, { svg: '<svg></svg>', width: 0, height: 10 }, { svg: '<svg x></svg>', width: 'a', height: 5 }])
    assert.ok(!S.documentHTML({ ...spec, plan: bad }).includes('<figure'), JSON.stringify(bad));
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
  assert.ok(plain.includes('סבלות לא כלולה'), 'no crew: the carrying line is there');
  assert.ok(crew.includes('הכול בכפוף לזמינות.') && !crew.includes('סבלות לא כלולה'), 'with a setup crew it is gone');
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
// a growing catalog (22.12): a group the contract doesn't name gets its own heading, each such group kept together, never
// under the last known group's heading; a list of known groups is unchanged
{
  const f = S.fromEngine({ v: 1, guests: 20, lines: [{ id: 'tb-oak', qty: 2, group: 'tables', name: 'שולחן', reason: '' }, { id: 'lamp', qty: 4, group: 'lighting', name: 'מנורה', reason: '' },
    { id: 'stage', qty: 1, group: 'stage', name: 'במה', reason: '' }, { id: 'lamp2', qty: 2, group: 'lighting', name: 'פנס', reason: '' }, { id: 'plate', qty: 20, group: 'tableware', name: 'צלחת', reason: '' }] }, { guests: 20 });
  assert.deepStrictEqual(f.lines.map((l) => l.id), ['tb-oak', 'plate', 'lamp', 'lamp2', 'stage'], 'known groups first, then each new group together');
  const heads = (S.documentHTML({ guests: 20, ...f }).match(/<th colspan="2">[^<]*/g) || []).map((h) => h.slice(16));
  assert.deepStrictEqual(heads, ['שולחנות', 'כלי אוכל', 'ציוד נוסף'], 'one heading for the new groups');
  const known = S.documentHTML({ guests: 20, ...S.fromEngine({ v: 1, guests: 20, lines: [{ id: 'tb-oak', qty: 2, group: 'tables', name: 'שולחן', reason: '' }] }, { guests: 20 }) });
  assert.ok(!known.includes('ציוד נוסף'), 'no extra heading when every group is known');
}
// one piece reads "יחידה אחת" also when the catalog gives the plural unit (the new catalog, 22.12)
assert.strictEqual(S.qtyText({ id: 'x', q: 1, unit: 'יחידות' }), 'יחידה אחת');
// lines in another order (a saved order, the server's copy) still get one heading per group (22.12, design's note on #681)
{
  const mixed = [{ id: 'a', q: 1, group: 'tables', name: 'שולחן' }, { id: 'b', q: 2, group: 'seating', name: 'כיסא' }, { id: 'c', q: 3, group: 'tables', name: 'שולחן 2' }, { id: 'd', q: 1, group: 'zz-new', name: 'חדש' }, { id: 'e', q: 1, group: 'seating', name: 'כיסא 2' }];
  const heads = (S.documentHTML({ guests: 20, lines: mixed }).match(/<th colspan="2">[^<]*/g) || []).map((h) => h.slice(16));
  assert.deepStrictEqual(heads, ['שולחנות', 'ישיבה', 'ציוד נוסף'], 'each heading once, in the groups\' order');
}
{ // a piece from Caesar's site: its size under its name on the spec page and the download, sizes keep their unit (spec 23.12)
  const site = { id: 'site-1512', qty: 4, group: 'tables', origin: 'picked', name: 'שולחן לואי עגול שחור (בר/בית קפה) קוטר 75ס"מ', size: '200/80 ס״מ, גובה 75–110 לבחירה' };
  const sp = S.fromEngine({ lines: [site, { id: 'tb-round', qty: 3, group: 'tables', name: 'שולחן עגול' }] }, { guests: 30 });
  const ls = sp.lines || sp, l = ls[0];
  assert.strictEqual(l.size, '200/80 ס״מ, גובה 75–110 לבחירה', 'fromEngine keeps the size');
  assert.strictEqual(S.nameText(l), 'שולחן לואי עגול שחור (בר/בית קפה) קוטר 75\u00a0ס"מ', 'a size in the name keeps its unit');
  assert.strictEqual(S.unitNb('40×40 ס״מ, 2 מ׳, 120 מנות'), '40×40\u00a0ס״מ, 2\u00a0מ׳, 120 מנות', 'a word that only starts like a unit stays');
  const he = S.documentHTML({ ...sp, guests: 30 }), en = S.documentHTML({ ...sp, guests: 30, lang: 'en' });
  assert.ok(he.includes('<div class="r">200/80\u00a0ס״מ, גובה 75–110 לבחירה</div>'), 'download: the size under the name');
  assert.ok(en.includes('<div class="r" lang="he" dir="rtl">200/80\u00a0ס״מ'), 'download in English: the Hebrew size keeps its direction');
  assert.ok(S.rowHTML(l).includes('<em class="spec-r spec-size" lang="he" dir="rtl">200/80\u00a0ס״מ'), 'spec page row: the size');
  assert.ok(!S.rowHTML(ls[1]).includes('spec-size') && !S.documentHTML({ guests: 20, lines: [ls[1]] }).includes('undefined'), 'no size, no line');
  const evil = S.fromEngine({ lines: [{ ...site, size: '<img src=x onerror=alert(1)>' }] }, { guests: 30 });
  assert.ok(!S.documentHTML({ ...evil, guests: 30 }).includes('<img src=x'), 'the size is escaped');
}
{ // a size in meters keeps its unit too ("שמשיה ... קוטר 3 מטר", Caesar's site, 23.12); the three copies of unitNb stay the same
  assert.strictEqual(S.unitNb('שמשיה בצבע שמנת קוטר 3 מטר'), 'שמשיה בצבע שמנת קוטר 3\u00a0מטר');
  assert.strictEqual(S.unitNb('2 מטרים, 5 מ"מ, 3 מטרו'), '2\u00a0מטרים, 5\u00a0מ"מ, 3 מטרו', 'only whole units');
  const fs = require('fs'), re = (f, r) => (r.exec(fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8')) || [])[1];
  const a = re('spec/spec.js', /unitNb = [^\n]*?\.replace\((\/[^\n]*?\/g)/), b = re('index.html', /const unitNb=[^\n]*?\.replace\((\/[^\n]*?\/g)/), c = re('supabase/functions/api/deliver.ts', /unitNb = [^\n]*?\.replace\((\/[^\n]*?\/g)/);
  assert.ok(a && a === b && a === c, 'spec.js, index.html and deliver.ts use one unitNb pattern');
}
{ // a tableware piece from Caesar's site keeps its own line for the customer; only the app's pieces make the set (23.12)
  const ls = [{ id: 'plate', q: 40, group: 'tableware', name: 'צלחת' }, { id: 'fork', q: 40, group: 'tableware', name: 'מזלג' }, { id: 'napkin', q: 40, group: 'tableware', name: 'מפית' },
    { id: 'site-3001', q: 2, group: 'tableware', name: 'סיר שחור עם ידיות מוזהבות', size: 'קוטר 30 ס״מ' }];
  const c = S.forCustomerLines(ls);
  assert.strictEqual(c.length, 2, 'the set line and the site pot');
  assert.ok(c.some((l) => l.id === 'tableware' && l.items.length === 3), 'the set holds the app\'s three pieces');
  assert.ok(c.some((l) => l.id === 'site-3001' && l.size === 'קוטר 30 ס״מ'), 'the pot keeps its line and size');
  assert.strictEqual(S.setsOf(ls), 40, 'a site piece is not counted as a place setting');
  const only = S.forCustomerLines([ls[3], { ...ls[3], id: 'site-3002', name: 'קערה' }]);
  assert.strictEqual(only.length, 2, 'two site pieces alone are not a set');
}
{ // site pieces past the 60 a request takes: the spec page and the download say the rep will go over the rest (23.12)
  const sp = S.fromEngine({ lines: [{ id: 'site-1', qty: 1, name: 'כיסא', group: 'seating', origin: 'picked' }, { id: 'tb', qty: 2, name: 'שולחן', group: 'tables', origin: 'auto' }], site_more: 12 }, { guests: 20 });
  assert.strictEqual(sp.siteMore, 12);
  assert.ok(S.documentHTML({ ...sp, guests: 20 }).includes(S.SITE_MORE_NOTE) && S.listHTML(sp, () => '<i></i>').includes(S.SITE_MORE_NOTE), 'download and screen');
  assert.ok(!S.listHTML({ ...sp, siteMore: 0 }, () => '').includes(S.SITE_MORE_NOTE), 'none past 60, no line');
  assert.strictEqual(S.fromEngine({ lines: [], site_more: 'x' }, { guests: 20 }).siteMore, 0, 'a number only');
}
{ // a size the site's name already holds whole gets no second line; a size with more than the name keeps it (24.12)
  const sp = S.fromEngine({ lines: [{ id: 'site-1', qty: 1, group: 'custom', name: 'מבנה דיספליי אובלי 120/160', size: '120/160' },
    { id: 'site-2', qty: 1, group: 'tableware', name: 'קערה קלאסית עגולה קוטר 30 עומק 7.5', size: 'קוטר 30' },
    { id: 'site-3', qty: 1, group: 'tables', name: 'שולחן עץ מלא שלבים מלבני צר (200/60) במבחר גבהים', size: '200/60 ס״מ, גובה 30–110 לבחירה' }] }, { guests: 20 });
  const ls = sp.lines || sp, d = S.documentHTML({ ...sp, guests: 20 }), by = (id) => ls.find((l) => l.id === id);
  assert.strictEqual(S.sizeText(by('site-1')), '', 'the name holds it'); assert.strictEqual(S.sizeText(by('site-2')), '', 'the name holds it');
  assert.ok(S.sizeText(by('site-3')).startsWith('200/60'), 'more than the name: kept');
  assert.ok(!d.includes('<div class="r">120/160</div>') && d.includes('<div class="r">200/60'), 'download');
}
console.log('spec.js ok');
