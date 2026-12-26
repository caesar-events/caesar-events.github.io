// Run: node tests/chat-ra-digits.test.js. UX cross-check 27.12: "юбилей мамы, 60 лет, будет человек 45" left the count at 30.
// A Russian or Arabic count in digits is read after the word for people ("человек 45") or after "we will be" ("нас будет 45",
// "رح نكون حوالي 70"), never as an hour, an age, a date or a table size. The rule lives in raGuests (chat/lang.js), so a Hebrew
// chat doesn't download it; the gloss hands the number to the Hebrew reader.
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const c = vm.createContext({}); for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), c);
const ra = vm.runInContext('raGuests', c), gl = vm.runInContext('glossed', c);
const cases = [['юбилей мамы, 60 лет, будет человек 45', 45], ['день рождения, нас будет 45', 45], ['придут где-то 45', 45], ['гостей около 70', 70],
  ['عيد ميلاد، سنكون حوالي 45', 45], ['حفلة، رح نكون 45', 45],
  ['праздник будет в 19 часов', 0], ['будет 15 числа', 0], ['будет 60 лет', 0], ['سنكون الساعة 8', 0], ['стол на человек 10', 0],
  ['сорок человек, 15 августа', 40]];
for (const [t, n] of cases) assert.equal(ra(t), n, t);
assert.ok(gl('день рождения, нас будет 45').includes('45 אורחים'), 'the gloss carries the count to the Hebrew reader');
// end to end: the first answer sets the count
const { run, idle } = require('../tools/chat-harness.js');
(async () => {
  for (const [say, n] of [['юбилей мамы, 60 лет, будет человек 45', 45], ['حفلة شركة بالشتا، رح نكون حوالي 70', 70]]) {
    const h = run('?live=1&chat=script', () => null); h.ctx.S.guests = 30; h.ctx.openChat(); await idle(h); await h.ctx.answer(say); await idle(h);
    assert.equal(h.ctx.S.guests, n, say);
  }
  console.log('chat-ra-digits: ok');
})();
