// Run: node tests/ux-vlist-lang.test.js. UX walk 25.12 (Arabic at 360): the line under the picture, "מה בהדמיה: 7 פריטים",
// stayed Hebrew on English, Russian and Arabic screens. It now speaks the screen's language, with the right count words.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
const i = html.indexOf('function vizListLine(){'), src = html.slice(i, html.indexOf('\nfunction ', i + 10));
const ln = (re) => lang.match(re)[0];
const helpers = ln(/const ruN=.*?,ruG=/).replace(/,ruG=$/, ';') + ln(/const arGen=.*?;/);
const mk = (L, n) => new Function('UID', 'VZ', 'vizShown', 'specCount', 'lines', helpers + src + ';return vizListLine()')(() => L, { on: 1 }, () => 1, () => ({ all: n }), () => []);
assert.ok(mk('he', 7).includes('מה בהדמיה: <b>7 פריטים</b>'));
assert.ok(mk('he', 1).includes('<b>פריט אחד</b>'));
assert.ok(mk('en', 7).includes("What's in the visualization: <b>7 items</b>"));
assert.ok(mk('en', 1).includes('<b>1 item</b>'));
assert.ok(mk('ru', 7).includes('Что на визуализации: <b>7 позиций</b>'));
assert.ok(mk('ru', 3).includes('<b>3 позиции</b>'));
assert.ok(mk('ar', 7).includes('ما في الصورة التوضيحية: <b>7 بنود</b>'));
assert.ok(mk('ar', 2).includes('<b>بندان</b>'));
assert.ok(mk('ar', 12).includes('<b>12 بندًا</b>'));
assert.ok(mk('ar', 1).includes('<b>بند واحد</b>'));
for (const L of ['en', 'ru', 'ar']) assert.ok(!/[\u0590-\u05FF]/.test(mk(L, 7)), L + ' has no Hebrew');
console.log('ux-vlist-lang: ok');
