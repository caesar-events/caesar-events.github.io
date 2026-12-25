// Run: node tests/ux-retake-kept.test.js
// UX retake walk, 25.12: a photo that has to be taken again (a selfie, no place in the picture, a place too small for
// the guests) keeps the guest count, the answers and the list. The card that asks for a new photo now says so where the
// customer decides: on the photo screen and on the picture card of the list screen.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8'), lang = fs.readFileSync('chat/lang.js', 'utf8');
const line = (html.match(/const keptLine=[^;]*;/) || [])[0];
assert.ok(line, 'keptLine is defined');
const kept = (S) => new Function('S', line.replace(/;$/, '').replace('const keptLine=', 'return (') + ')()')(S);
assert.strictEqual(kept({}), '', 'nothing to keep yet: no line');
assert.strictEqual(kept({ advised: true }), ' התשובות שלכם שמורות.', 'answers only, before the list');
assert.strictEqual(kept({ made: true }), ' הרשימה שלכם נשמרת.', 'a list without the chat');
assert.strictEqual(kept({ made: true, advised: true }), ' הרשימה והתשובות שלכם נשמרות.', 'list and answers');
assert.ok(html.includes("PHOTO_ERR={t:w[0],b:w[1]+keptLine(),stop:1}"), 'the photo screen card says it');
assert.ok(html.includes("(w=>notice(tu(w[0]),tuAll(w[1]+(VZ.stop==='other'?'':keptLine())),'','','photo'))"), 'the picture card on the list says it');
for (const k of ['הרשימה והתשובות שלכם נשמרות.', 'הרשימה שלכם נשמרת.', 'התשובות שלכם שמורות.']) {
  const l = lang.split('\n').find(x => x.startsWith(`'${k}':[`));
  assert.ok(l, 'no en/ru/ar for: ' + k);
  assert.strictEqual(JSON.parse(l.slice(l.indexOf(':[') + 1).replace(/,$/, '').replace(/'/g, '"')).length, 3, 'three languages: ' + k);
}
console.log('ok ux-retake-kept');
