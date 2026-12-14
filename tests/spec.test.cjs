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
// guests away from the tables: one guest in the singular (UX, 13.12), more in the plural
assert.strictEqual(S.forCustomer('שולחן בר לכל 15 אורחים שלא ליד שולחן (1)'), 'שולחן בר לכל 15 אורחים שלא יושבים ליד שולחן (אצלכם אורח אחד כזה)');
assert.strictEqual(S.forCustomer('שולחן בר לכל 15 אורחים שלא ליד שולחן (12)'), 'שולחן בר לכל 15 אורחים שלא יושבים ליד שולחן (אצלכם 12 אורחים כאלה)');
console.log('spec.js ok');
