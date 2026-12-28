// UX 22.12, a full walk as a customer on the phone in English and Arabic (integration 45a5c80f) found these:
// 1. An Arabic request, "إضاءة دافئة ومفارش بيضاء", was one part: "و" is glued to the next word and the Arabic comma did not split.
//    The lighting line answered it, the tablecloths got no word, and the chat skipped "See your event". Russian "и" the same.
// 2. A part the out-of-catalog line already answered was said again next to a part with its own outcome:
//    "A tent, stage or chuppah: I don't add this..." and then "a small stage for speeches: I've passed it to the representative".
// 3. An engagement ("خطوبة", "помолвка", "engagement", "אירוסין") came back on the list as "Small wedding". It keeps the wedding's
//    equipment (kind 'wedding', and kind_name stays one of the server's names), and the list screen names it (kind_said).
'use strict';
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const W = require('../chat/words.js');
const { drive } = require('../tools/chat-harness.js');
const eq = (t, want) => assert.deepStrictEqual(W.wishParts(t), want, t);
eq('إضاءة دافئة ومفارش بيضاء', ['إضاءة دافئة', 'مفارش بيضاء']);
eq('مفارش، كراسي بيضاء', ['مفارش', 'كراسي بيضاء']);
eq('освещение и белые скатерти', ['освещение', 'белые скатерти']);
eq('مفارش وردية', ['مفارش وردية']); // وردية is pink, not "and"
eq('طاولة طويلة في الوسط', ['طاولة طويلة في الوسط']);
eq('מפות לבנות ותאורה חמה', ['מפות לבנות', 'תאורה חמה']);
// chat review 22.12: two colours are one part, and a word that itself starts with و keeps it
eq('белые и розовые скатерти', ['белые и розовые скатерти']);
eq('مفارش بيضاء ووردية', ['مفارش بيضاء ووردية']);
eq('زينة ورود على الطاولات ومفارش بيضاء', ['زينة ورود على الطاولات', 'مفارش بيضاء']);
eq('مفارش بيضاء وورود', ['مفارش بيضاء', 'ورود']);
assert.deepStrictEqual(W.clothWish('مفارش بيضاء'), { color: 'white', other: false });
assert.deepStrictEqual(W.clothWish('розовые скатерти'), { color: 'pink', other: false });
assert.strictEqual(W.clothWish('بدون مفارش'), null, 'no tablecloths asks for none');
for (const t of ['خطوبة لابنتي', 'помолвка дочери', 'engagement party']) assert.strictEqual((W.kindOf(t) || {}).id, 'wedding', t);
assert.strictEqual(W.kindOf('منصة للخطابات'), null, 'a speech is not an engagement');
const lang = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), lang);
assert.strictEqual(vm.runInContext('TR["אירוסין"].join("|")', lang), 'Engagement|Помолвка|خطوبة');
assert.ok(/eventType:S\.event&&\(S\.event\.kind_said\|\|S\.event\.kind_name\)\|\|''/.test(fs.readFileSync('index.html', 'utf8')), 'the list headline reads kind_said first');
const base = (kind, wish) => ['walk', 'ai', 30, '', kind, { when: 'בחורף בערב', place: 'בחוץ', food: 'הגשה לשולחנות', wish }];
(async () => {
  let r = await drive(base('אירוסין', 'إضاءة دافئة ومفارش بيضاء'));
  assert.deepStrictEqual(r.got.replies, ['مفارش بيضاء: נכנס לרשימה.'], 'the tablecloths get their answer, the lighting is not said twice');
  assert.ok(r.h.ctx.S.add.cloth && r.h.ctx.S.col.cloth === 'white');
  r = await drive(base('אירוע חברה', 'белые и розовые скатерти'));
  assert.ok(!r.got.replies.some(x => /^белые:/.test(x)), 'the first colour is not read back alone: ' + r.got.replies.join(' | '));
  r = await drive(base('אירוע חברה', 'زينة ورود على الطاولات ومفارش بيضاء'));
  assert.ok(!r.got.replies.some(x => /^رود/.test(x)), 'ورود keeps its و: ' + r.got.replies.join(' | '));
  r = await drive(base('אירוע חברה', 'a small stage for speeches and white tablecloths'));
  assert.deepStrictEqual(r.got.replies, ['white tablecloths: נכנס לרשימה.'], 'the stage is said once, by the out-of-catalog line');
  r = await drive(base('אירוע חברה', 'מפות לבנות ותאורה חמה'));
  assert.deepStrictEqual(r.got.replies, ['מפות לבנות: נכנס לרשימה.']);
  for (const [k, said] of [['خطوبة لابنتي', 'אירוסין'], ['помолвка дочери', 'אירוסין'], ['engagement party', 'אירוסין'], ['חתונה קטנה', ''], ['خطوبة وعرس', '']]) {
    const e = vm.runInContext('eventProfile()', (await drive(base(k, 'לא'))).h.ctx);
    assert.strictEqual(e.kind, 'wedding', k); assert.strictEqual(e.kind_name, 'חתונה קטנה', k); assert.strictEqual(e.kind_said, said, k);
  }
  console.log('ux-walk-friction2: ok');
})().catch(e => { console.error(e.message || e); process.exit(1); });
