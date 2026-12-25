// Run: node tests/ux-ar-counts.test.js. Arabic counts (design's Arabic walk 25.12): 3 to 10 take the plural, 11 to 99 the
// singular with tanween, and 100, 200, 101, 102 the singular without it ("100 كرسي", not "100 كراسي").
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const what = vm.runInContext('uiWhat', ctx), arN = vm.runInContext('arN', ctx);
assert.equal(what(10, 100, [], 'ar'), '10 طاولات، 100 كرسي', 'the done screen in design\'s walk');
assert.equal(arN(5, 'كراسي', 'كرسيًا'), '5 كراسي');
assert.equal(arN(30, 'كراسي', 'كرسيًا'), '30 كرسيًا');
assert.equal(arN(111, 'كراسي', 'كرسيًا'), '111 كرسيًا');
assert.equal(arN(200, 'طاولات', 'طاولة'), '200 طاولة');
assert.equal(arN(102, 'مقاعد', 'مقعدًا'), '102 مقعد');
assert.equal(arN(105, 'مقاعد', 'مقعدًا'), '105 مقاعد', '103 to 110 take the plural, as 3 to 10');
console.log('ux-ar-counts: ok');
