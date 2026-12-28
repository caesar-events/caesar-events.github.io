// Run: node tests/spec-month-change.test.js   (no dependencies)
// UX 28.12: after the customer changed the month or the season in the chat ("בעצם בדצמבר", "בעצם בחורף", or a new season
// picked in the summary), the order screen kept the old month: its line under the title and the hint by the date field
// read the first month the customer ever named. Both now read saidMonth(): the newest answer that names a month or a
// season decides, and a month from another season than the chat's is dropped. These checks fail if an old month survives.
const fs = require('fs'), assert = require('assert/strict'), vm = require('vm');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), words = fs.readFileSync(__dirname + '/../chat/words.js', 'utf8');
const W = require('../chat/words.js');
const ctx = vm.createContext({ window: {} });
vm.runInContext(words, ctx); // monthIn, monthSeason, seasonOf, MONTHS as the page has them
vm.runInContext(html.match(/const saidMonth=.*;\n/)[0], ctx);
const said = (season, ...answers) => vm.runInContext('saidMonth(E)', Object.assign(ctx, { E: { season, answers: answers.map((a) => ({ a })) } }));
let n = 0; const t = (name, f) => { f(); n++; };
t('one month said', () => assert.equal(said('summer', 'חתונה ביוני בערב'), 6));
t('a later month wins over an earlier one', () => assert.equal(said('winter', 'חתונה ביוני', 'בעצם בדצמבר'), 12));
t('a later season with no month leaves no month', () => assert.equal(said('winter', 'חתונה ביוני', 'בעצם בחורף'), 0));
t('a month from another season than the chat now holds is not used', () => assert.equal(said('winter', 'חתונה ביוני'), 0));
t('a later answer that names no time keeps the month', () => assert.equal(said('summer', 'ביוני', 'מזנון, כ-40 אורחים'), 6));
t('English months too', () => assert.equal(said('winter', 'a wedding in June', 'actually in December'), 12)); // the chat's monthIn reads Hebrew and English month names only (28.12)
t('no answers, no month', () => { assert.equal(said('summer'), 0); assert.equal(vm.runInContext('saidMonth(null)', ctx), 0); });
// the screen: the line under the title, from spec.js headline with the month specNow passes
const S = require('../spec/spec.js');
t('the line under the title follows the newest month', () => {
  const m = said('winter', 'חתונה ביוני', 'בעצם בדצמבר');
  const h = S.headline({ eventType: 'חתונה', month: m, time: 'evening' });
  assert.ok(h.includes('דצמבר') && !h.includes('יוני'), h);
});
t('specNow passes saidMonth and the date hint reads it', () => {
  assert.ok(html.includes("month:typeof saidMonth==='function'?saidMonth(S.event):0,"), 'specNow');
  assert.ok(/const dateHint=\(\)=>\{[^\n]*saidMonth\(e\)/.test(html), 'dateHint');
  assert.ok(!/\(S\.event\.answers\|\|\[\]\)\.map\(x=>monthIn\(x&&x\.a\)\)\.find\(Boolean\)/.test(html), 'no first-month read is left');
});
assert.ok(W && typeof W.seasonOf === 'function');
console.log(`spec-month-change: ${n} checks passed`);
