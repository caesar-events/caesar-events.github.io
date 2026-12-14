// Run: node tests/seatplan-lang.test.js — the seating diagram in the customer's language (14.12).
// On screen and in the downloaded spec the diagram's words follow the chat's language; the PNG for Caesar's rep stays Hebrew.
// 1. Every line the diagram translates has English, Russian and Arabic in chat/lang.js (a fixed line in TR, a count in uiLine).
// 2. With a translation nothing Hebrew is left but the product names, and English and Russian run left to right.
// 3. Without one (the rep's picture) the drawing is the Hebrew one, unchanged.
// 4. index.html: the screen and the download pass tu and the direction, the rep's PNG asks for Hebrew.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
const S = require(path.join(__dirname, '..', 'viz', 'seatplan.js'));
const R = require(path.join(__dirname, '..', 'engine', 'rules.json'));
E.use(R, require(path.join(__dirname, '..', 'engine', 'catalog.json')));
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'chat', f + '.js'), 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx), uiLine = vm.runInContext('uiLine', ctx);
const HE = /[֐-׿]/;
const LANGS = [['en', 0, 'ltr'], ['ru', 1, 'ltr'], ['ar', 2, 'rtl']];
const tr = (L, i) => (x) => (TR[x] ? TR[x][i] : uiLine(x, L)) || x;
let n = 0;

const cases = [];
for (const kind of Object.keys(R.kind_profile)) for (const seating of ['full', 'mixed', 'standing']) for (const layout of ['rows', 'long', 'bar'])
  for (const table of ['tb-oak', 'tb-round']) for (const g of [10, 12, 21, 40, 101, 150, 400]) {
    const o = E.compute({ guests: g, event: { kind, seating, layout, food: 'buffet', season: 'summer', setting: 'outdoor', time: 'evening' }, table, chair: 'ch-byron' });
    cases.push([o, { guests: g, layout, round: table === 'tb-round' }]);
  }

// 1. what the diagram asks to translate, over all the cases, and each answer in every language
const asked = new Set();
for (const [o, q] of cases) S.svg(o, { ...q, t: (x) => { asked.add(x); return x; } });
assert.ok(asked.size >= 20, 'lines asked: ' + asked.size);
for (const want of ['תרשים הושבה', 'סקיצה לתכנון, לא בקנה מידה.', 'המספר על כל שולחן הוא כמה יושבים בו.', 'אירוע קליל, בלי שולחנות אוכל', 'מזנון אחד', 'בר אחד', 'עמדת קבלה, ליד הכניסה', 'פינת ישיבה', 'וגם:'])
  assert.ok(asked.has(want), 'the cases reach: ' + want);
for (const s of asked) for (const [L, i] of LANGS) {
  const got = tr(L, i)(s);
  assert.ok(got !== s && got && !HE.test(got), `${L}: no translation for "${s}" (${got})`);
}
n++;
// the counts in Russian and Arabic agree with the number
{ const ru = tr('ru', 1), ar = tr('ar', 2), en = tr('en', 0);
  assert.equal(ru('21 שולחנות'), '21 стол'); assert.equal(ru('3 שולחנות'), '3 стола'); assert.equal(ru('12 מקומות ישיבה'), '12 мест');
  assert.equal(en('2 ברים'), '2 bars'); assert.equal(ar('5 שולחנות'), '5 طاولات'); assert.equal(ar('12 שולחנות'), '12 طاولة');
  assert.equal(en('עוד 4 אורחים בפינות הישיבה ובעמידה'), '4 more guests in the lounge corners and standing'); n++; }

// 2. translated: no Hebrew in any text or in the label a screen reader reads; the direction follows the language
for (const [L, i, dir] of LANGS) for (const [o, q] of cases) {
  const r = S.svg(o, { ...q, t: tr(L, i), dir, nameOf: (l) => 'Item ' + l.id });
  const texts = [...r.svg.matchAll(/<text\b([^>]*)>([^<]*)<\/text>/g)];
  for (const [, a, words] of texts) {
    assert.ok(!HE.test(words), `${L}: Hebrew left: ${words}`);
    if (/direction=/.test(a) && words !== 'CAESAR' && !/text-anchor="middle"/.test(a)) assert.ok(a.includes(`direction="${dir}"`), `${L}: ${words} runs ${a}`);
  }
  assert.ok(!HE.test(/aria-label="([^"]*)"/.exec(r.svg)[1]), `${L}: Hebrew in the label`);
}
n++;
// left to right, the text keeps its place: the end of an English line stands where a Hebrew line starts
{ const [o, q] = cases.find(([o]) => o.tables > 2);
  const he = S.svg(o, q).svg, en = S.svg(o, { ...q, t: tr('en', 0), dir: 'ltr' }).svg;
  const title = (svg) => /<text x="([\d.]+)" y="[\d.]+" direction="(\w+)" text-anchor="(\w+)"[^>]*>(?:Seating plan|תרשים הושבה)</.exec(svg).slice(1);
  // Hebrew starts at the right edge, English at the left edge (design, 14.12)
  assert.deepEqual(title(he).slice(1), ['rtl', 'start']); assert.deepEqual(title(en).slice(1), ['ltr', 'start']);
  assert.ok(+title(en)[0] < 40 && +title(he)[0] > 300, 'English title at the left margin, Hebrew at the right'); n++; }

// 3. no translation, or Hebrew passed through, is the Hebrew drawing
for (const [o, q] of cases.slice(0, 60)) {
  const a = S.svg(o, q).svg;
  assert.equal(S.svg(o, { ...q, t: null, dir: 'rtl' }).svg, a); assert.equal(S.svg(o, { ...q, t: (x) => x }).svg, a);
}
n++;

// 4. the page
{ const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const sp = html.slice(html.indexOf('function seatPlan('), html.indexOf('\n', html.indexOf('function seatPlan(') + 200));
  assert.match(sp, /function seatPlan\(rep\)/); assert.match(sp, /rep\?'he':UID\(\)/); assert.match(sp, /t:L==='he'\?null:tu/); assert.match(sp, /dir:L==='en'\|\|L==='ru'\?'ltr':'rtl'/);
  assert.match(html, /function planPng\(\)\{return new Promise\(res=>\{const sp=seatPlan\(true\);/, "the rep's PNG asks for Hebrew");
  assert.ok(!/seatPlan\(true\)/.test(html.replace(/function planPng[^\n]*/, '')), 'only the PNG asks for Hebrew'); n++; }

{ // the language names itself, and sets the direction when no dir is given
  const o = E.compute({ guests: 60, event: { kind: 'wedding', layout: 'rows', seating: 'full', food: 'buffet', season: 'summer', setting: 'outdoor', time: 'evening' }, table: 'tb-oak', chair: 'ch-byron' });
  const ru = S.svg(o, { guests: 60, layout: 'rows', lang: 'ru' }).svg, ar = S.svg(o, { guests: 60, layout: 'rows', lang: 'ar' }).svg, he = S.svg(o, { guests: 60, layout: 'rows', lang: 'he' }).svg;
  assert.match(ru, /<svg [^>]*lang="ru"/); assert.match(ar, /<svg [^>]*lang="ar"/); assert.doesNotMatch(he, /<svg [^>]*lang=/);
  const ltr = (x) => (x.match(/direction="ltr"/g) || []).length; // the CAESAR mark is always left-to-right
  assert.ok(ltr(ru) > ltr(he)); assert.equal(ltr(ar), ltr(he));
  assert.equal(he, S.svg(o, { guests: 60, layout: 'rows' }).svg, 'Hebrew unchanged'); n++; }
console.log(`seating diagram language: ${n} checks passed, ${asked.size} lines in ${cases.length} cases`);
