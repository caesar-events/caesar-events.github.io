// Run: node tests/spec-month-change.test.js   (no dependencies)
// UX 28.12: after the customer changed the month or the season in the chat ("בעצם בדצמבר", "בעצם בחורף", or a new season
// picked in the summary), the order screen kept the old month: its line under the title and the hint by the date field
// read the first month the customer ever named. The chat's monthOfEvent (chat/words.js) now gives the newest month that
// fits the event's season, and both places read it. These checks fail if an old month survives on the spec's side.
const fs = require('fs'), assert = require('assert/strict'), vm = require('vm');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), words = fs.readFileSync(__dirname + '/../chat/words.js', 'utf8');
const ctx = vm.createContext({ window: {} });
vm.runInContext(words, ctx);
// the exact expression the order screen passes to the spec (specNow), run on an event
const expr = html.match(/month:(typeof monthOfEvent==='function'&&S\.event\?monthOfEvent\(\(S\.event\.answers\|\|\[\]\)\.map\(x=>x&&x\.a\),S\.event\.season\):0),/);
assert.ok(expr, 'specNow passes the month from monthOfEvent');
const said = (season, ...answers) => vm.runInContext(expr[1], Object.assign(ctx, { S: { event: { season, answers: answers.map((a) => ({ a })) } } }));
const hintSrc = html.match(/const dateHint=\(\)=>\{.*?\};/)[0];
const hint = (season, ...answers) => vm.runInContext('{' + hintSrc + ';dateHint()}', Object.assign(ctx, { S: { event: { season, answers: answers.map((a) => ({ a })) } }, eventFacts: () => ({ whenText: { winter: 'בחורף', summer: 'בקיץ' }[season] || '' }) }));
const S = require('../spec/spec.js');
const line = (season, ...answers) => S.headline({ eventType: 'חתונה', month: said(season, ...answers), whenText: { winter: 'בחורף', summer: 'בקיץ' }[season], time: 'evening' });
let n = 0; const t = (name, f) => { f(); n++; };
t('one month said', () => assert.equal(said('summer', 'חתונה ביוני בערב'), 6));
t('a later month wins over an earlier one', () => { assert.equal(said('winter', 'חתונה ביוני', 'בעצם בדצמבר'), 12); const l = line('winter', 'חתונה ביוני', 'בעצם בדצמבר'); assert.ok(l.includes('דצמבר') && !l.includes('יוני'), l); });
t('a later season with no month leaves no old month', () => { assert.equal(said('winter', 'חתונה ביוני', 'בעצם בחורף'), 0); const l = line('winter', 'חתונה ביוני', 'בעצם בחורף'); assert.ok(!l.includes('יוני'), l); });
t('a season changed in the summary drops the month from the other season', () => { assert.equal(said('winter', 'חתונה ביוני'), 0); assert.ok(!hint('winter', 'חתונה ביוני').includes('ביוני')); });
t('the date hint names the newest month', () => assert.ok(hint('winter', 'ביוני', 'בעצם בדצמבר').includes('בדצמבר') && !hint('winter', 'ביוני', 'בעצם בדצמבר').includes('ביוני')));
t('a later answer that names no time keeps the month', () => assert.equal(said('summer', 'ביוני', 'מזנון, כ-40 אורחים'), 6));
t('English months too', () => assert.equal(said('winter', 'a wedding in June', 'actually in December'), 12)); // the chat's monthIn reads Hebrew and English month names only (28.12)
t('no answers, no month', () => assert.equal(said('summer'), 0));
console.log(`spec-month-change: ${n} checks passed`);
