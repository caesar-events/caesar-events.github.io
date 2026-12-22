// UX 22.12, a full walk as a customer on the phone (integration 82b4d8ac) found two of these:
// 1. A May event the customer called spring or autumn got the reason "קיץ: מאוורר לכל ..." on the fans, which reads as
//    if we didn't listen. The season comes from the date (13.12), so the reason now names the warm months, not summer.
// 2. A customer who chose EN, RU or AR saw the Hebrew home for a second on their next visit, then the screen flipped.
//    The page now waits (html.lwait hides #scr) until the kept language is in, and lets go after 1.5 seconds at most.
'use strict';
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
const o = E.compute({ guests: 60, date: '2027-05-13', event: { kind: 'bar_mitzvah', season: 'spring_autumn', setting: 'outdoor', time: 'evening', food: 'served' } });
const fan = o.lines.find(l => l.id === 'fan');
assert.ok(fan, 'a May date outside still gets fans');
assert.ok(!/קיץ/.test(fan.reason), `no "summer" in the fan reason: ${fan.reason}`);
assert.ok(/^אירוע בחודשים החמים: מאוורר לכל \d+ אורחים$/.test(fan.reason), fan.reason);

const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const uiLine = vm.runInContext('uiLine', ctx);
for (const L of ['en', 'ru', 'ar']) {
  const t = uiLine(fan.reason, L);
  assert.ok(t && !/[֐-׿]/.test(t), `${L}: ${t}`);
}

const html = fs.readFileSync('index.html', 'utf8');
assert.ok(/html\.lwait #scr\{visibility:hidden\}/.test(html), 'the screen waits while a kept language loads');
assert.ok(/h\.classList\.add\('lwait'\);setTimeout\(\(\)=>h\.classList\.remove\('lwait'\),1500\)/.test(html), 'only for a kept EN/RU/AR, and never longer than 1.5 seconds');
assert.ok(/function uiSweep\(el,sheet\)\{const L=UID\(\),dw=\(\)=>document\.documentElement\.classList\.remove\('lwait'\)/.test(html), 'the sweep lets the screen show');
assert.ok(/\.then\(\(\)=>keep\(\),\(\)=>\{uiAsk=0;dw\(\)\}\)/.test(html), 'a failed language load shows the Hebrew screen at once');
console.log('ux-walk-friction: ok');
