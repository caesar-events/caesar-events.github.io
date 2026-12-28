// Run: node tests/ux-lang-walk2.test.js
// UX walk 28.12, a first-time customer in English, Russian and Arabic on the test copy, start screen to sign-up (500 px):
// - After the chat, the note on a hand-off read "יותר מ-100 אורחים: Передал представителю..." in Russian and Arabic:
//   the label of a hand-off line reads in the chat's language when the app knows it (the customer's own words stay as typed).
// - Arabic start button "بدء بصورة" read as a noun; the other buttons speak to the customer ("اختاروا", "تابعوا").
// - Arabic sign-up said "ممثل" for the representative, the rest of the app says "مندوب".
// - The photo tile paired an infinitive with an imperative in Russian and a noun with an imperative in Arabic.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const chat = fs.readFileSync('chat/chat.js', 'utf8'), lang = fs.readFileSync('chat/lang.js', 'utf8');
assert.ok(chat.includes("const lb=m[1].replace(/ ⟨[^⟩]*⟩/g,''),in1=`<b><bdi>${esc(L!=='he'&&trWhole(lb,L)||lb)}</bdi>:</b>"), 'a hand-off label is translated when known');
const ctx = {}; vm.createContext(ctx); vm.runInContext(lang + ';this.TR=TR;this.trWhole=typeof trWhole=="function"?trWhole:null', ctx);
const TR = ctx.TR;
assert.deepEqual([...TR['יותר מ-100 אורחים']], ['More than 100 guests', 'Больше 100 гостей', 'أكثر من 100 ضيف'], 'the over-100 label has all three languages');
assert.equal(TR['להתחיל מתמונה'][2], 'ابدأوا بصورة');
assert.ok(TR['המפרט יגיע למייל, ונציג של קיסר אירועים יחזור אליכם בטלפון רק לגבי האירוע הזה.'][2].includes('مندوب قيصر للمناسبات'));
assert.ok(!/ممثل/.test(lang), 'one word for the representative in Arabic');
assert.equal(TR['או לגרור תמונה לכאן'][1], 'или перетащить сюда');
assert.equal(TR['או לגרור תמונה לכאן'][2], 'أو سحب صورة إلى هنا');
console.log('ok ux-lang-walk2');
