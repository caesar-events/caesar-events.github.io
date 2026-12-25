// Run: node tests/ux-en-walk.test.js — what the English phone walk of 21.12 found.
// 1) The idea chips at the last question read as labels, so they start with a capital in English and Russian
//    ("A lounge corner by the bar"); the question that offers the same ideas in a sentence keeps them lower case.
// 2) One spelling of "color" in the English screens: the colour picker says "Color", so the lines do too.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const chat = fs.readFileSync('chat/chat.js', 'utf8');
assert.ok(chat.includes('onclick="wishIdea(this)">${esc(capFirst(T1(o)))}</button>'), 'the idea chip shows its words with a capital first letter');
const m = chat.match(/const capFirst=t=>\{[^\n]*\};/);
assert.ok(m, 'capFirst is defined');
const capFirst = vm.runInNewContext(m[0] + ';capFirst');
assert.equal(capFirst('a lounge corner by the bar'), 'A lounge corner by the bar');
assert.equal(capFirst('пуфы для детей'), 'Пуфы для детей');
assert.equal(capFirst('مقاعد بوف للأطفال'), 'مقاعد بوف للأطفال', 'Arabic has no capitals');
assert.equal(capFirst('פופים לילדים'), 'פופים לילדים', 'Hebrew stays as it is');
assert.equal(capFirst(''), '');
// the gloss still finds a capitalised idea: it compares in lower case
assert.ok(/const ideaGloss=[^\n]*t\.toLowerCase\(\)\.indexOf\(x\.toLowerCase\(\)\)/.test(chat), 'ideaGloss matches without case, so "A lounge corner" still gets its Hebrew words');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx);
const en = Object.values(TR).filter(Array.isArray).map(v => v[0]).filter(v => typeof v === 'string');
assert.deepEqual(en.filter(v => /colour/i.test(v)), [], 'English lines say "color", as the picker does');
console.log('ux-en-walk: ok');
