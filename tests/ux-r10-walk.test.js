// Run: node tests/ux-r10-walk.test.js
// UX's walk of release 9 (28.12), for release 10: the saved events sit under the start on a computer, the time step asks
// "מתי ביום?" (its answers are a part of the day, not an hour), English rows start with a capital, and the finish button and
// the sending screen's title share one name in each language.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8'), chat = fs.readFileSync('chat/chat.js', 'utf8'), app = fs.readFileSync('ui/v2-app.css', 'utf8');
const lang = fs.readFileSync('chat/lang.js', 'utf8');
// 1440: the saved events list has its own row under the start, aligned to the start like the rest of the column
assert.match(app, /\.hero\.dark\.plain \.evs\{grid-row:8;/, 'the saved events get a row of their own on a computer');
assert.match(app, /\.hero\.dark\.plain \.evs li\{justify-content:flex-start\}/, 'and line up with their heading');
// the time step
assert.ok(chat.includes("TIME_Q='מתי ביום?'"), 'the time step asks "מתי ביום?"');
assert.ok(!/באיזו שעה/.test(chat + lang + html), 'the old question is gone');
assert.ok(lang.includes("'מתי ביום?':['What time of day?'"), 'and it has its translations');
// one name: the button and the title
const tr = k => (lang.match(new RegExp("'" + k + "':\\[('[^']*'),('[^']*'),('[^']*')\\]")) || []).slice(1);
assert.deepEqual(tr('לסיום ההזמנה'), tr('סיום ההזמנה'), 'the finish button and the sending title read the same in en/ru/ar');
assert.equal(tr('סיום ההזמנה')[0], "'Finish your order'");
// capitals: the shop's group names and the chat's summary rows (Hebrew and Arabic have none, and are left as they are)
assert.ok(html.includes('<h3 class="shr">${uiCap(tu(t))}</h3>'), 'a shop row heading starts with a capital');
assert.ok(chat.includes("t=L==='he'||L==='ar'?t:t.charAt(0).toUpperCase()+t.slice(1)"), 'a summary row starts with a capital');
console.log('ok UX walk of release 9: saved events, "מתי ביום?", capitals, one finish name');
