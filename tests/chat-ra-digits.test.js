// Run: node tests/chat-ra-digits.test.js. UX cross-check 27.12: "юбилей мамы, 60 лет, будет человек 45" left the count at 30.
// A Russian or Arabic count in digits is read after the word for people ("человек 45") or after "we will be" ("нас будет 45",
// "سنكون حوالي 45"), never as an hour, an age, a date or a table size.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { run } = require('../tools/chat-harness.js');
const g = vm.runInContext('guestsIn', run('?live=1&chat=script', () => null).ctx);
const cases = [['юбилей мамы, 60 лет, будет человек 45', 45], ['день рождения, нас будет 45', 45], ['придут где-то 45', 45], ['гостей около 70', 70],
  ['عيد ميلاد، سنكون حوالي 45', 45], ['حفلة، رح نكون 45', 45],
  ['праздник будет в 19 часов', 0], ['будет 15 числа', 0], ['будет 60 лет', 0], ['سنكون الساعة 8', 0], ['стол на человек 10', 0],
  ['45 человек', 45], ['نحن 30 شخص', 30]];
for (const [t, n] of cases) assert.equal(g(t), n, t);
console.log('chat-ra-digits: ok');
