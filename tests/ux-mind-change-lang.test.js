// Run: node tests/ux-mind-change-lang.test.js
// UX walk 28.12, customers who change their mind after the summary, in English and Russian at 500 px (demo):
// - "Yes, in September" on the season check stayed Hebrew in English: the chip goes through the line translator.
// - The summary's month alone read "сентября, днём" in Russian (the "3 сентября" form): the month alone is "Сентябрь".
// - "Tailored to you from the chat:" was followed by the Hebrew "בחרנו לכם ..." line: it reads in the chat's language,
//   with the catalog's own names for the chair and the table.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const chat = fs.readFileSync('chat/chat.js', 'utf8'), html = fs.readFileSync('index.html', 'utf8'), lang = fs.readFileSync('chat/lang.js', 'utf8');
assert.ok(chat.includes("|^כן, ב\\S+$/.test(t)&&T(t)"), 'the "yes, in <month>" chip is translated');
assert.ok(lang.includes("if((x=s.match(/^כן, ב(\\S+)$/)))"), 'the line translator knows the chip');
assert.ok(chat.includes("(L==='ru'?'Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь'.split(' '):MON_TR[TRI[L]])[mo-1]"), 'a month alone is nominative in Russian');
assert.ok(html.includes("<b>הותאם לכם לפי השיחה:</b> ${esc(UIL()!=='he'&&typeof trWhole=='function'&&trWhole(S.advice,UIL())||S.advice)}"), 'the tailored line is translated');
assert.ok(lang.includes("return k&&(SN[k]||CN[k]||[])[i]||iso(n)}"), 'catalog names in the tailored line');
console.log('ok ux-mind-change-lang');
// A reload on the sign-up screen kept the answers but emptied the three fields (UX walk 28.12, test copy at 500 px):
// what the customer typed is kept in this tab as they type, like the rest of the event (sessionStorage, ks_s).
const join = fs.readFileSync('ui/join.js', 'utf8');
for (const [id, k] of [['em', 'S.mail=this.value.trim()'], ['ph', 'S.phone=this.value.trim()'], ['nm', 'S.name=this.value.trim().slice(0,60)']]) {
  const tag = join.match(new RegExp(`<input id="${id}"[^>]*>`));
  assert.ok(tag && tag[0].includes(`${k};stash()`), `${id} keeps what was typed`);
}
assert.ok(html.includes("var KEEP=['back','verify','meOff','mail','phone','name',"), 'mail, phone and name are among the kept fields');
assert.ok(html.includes("sessionStorage.setItem('ks_s'"), 'kept in this tab only');
console.log('ok sign-up fields survive a reload');
