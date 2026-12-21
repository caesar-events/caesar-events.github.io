// Run: node tests/ux-date-soft.test.js — a rough day stays rough after sending (UX #503, rebuilt on integration 21.12).
// A customer who tapped "עוד לא סגרנו יום" and picked a rough day sees it marked "(משוער)" on the done screen, both in "מתי"
// and in the last step of the timeline; and the order screen's season hint leaves as soon as a day is picked.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
assert.ok(html.includes("soft:!!S.dateSoft,nextText:"), 'the order remembers that the day is rough');
assert.equal((html.match(/\$\{esc\(o\.dateText\)\}\$\{o\.soft\?' \('\+tu\('משוער'\)\+'\)':''\}/g) || []).length, 2, 'both places on the done screen mark it');
assert.ok(html.includes(`if($('dhint'))$('dhint').hidden=!!this.value;`) && html.includes('<small class="hint" id="dhint">'), 'the season hint leaves once a day is picked');
const vm = require('node:vm'), c = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), c);
const TR = vm.runInContext('TR', c);
assert.equal(JSON.stringify(TR['משוער']), JSON.stringify(['approximate', 'примерно', 'تقريبي']));
console.log('ux-date-soft: ok');
