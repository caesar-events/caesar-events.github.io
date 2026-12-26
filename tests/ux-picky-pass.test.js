// Run: node tests/ux-picky-pass.test.js — the UX picky pass from the result screen on (26.12, caesar/sprint-26-12/ux-picky-pass.md).
// 2. A general list for 60 counts chairs and tables for the 42 who sit; the result screen and the spec's head now say so.
// 7. "להוסיף צוות הקמה" and "להוסיף מפות" on the spec only open the list at that piece, so they say that: "לבחור ... ברשימה".
// 8. The pieces of one lounge corner say why once; the bar-stool line says the count is the rest. Screen only, no quantity changes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx), uiLine = vm.runInContext('uiLine', ctx);
const tu = (s, L) => (L === 'he' ? s : (TR[s] && TR[s][{ en: 0, ru: 1, ar: 2 }[L]]) || uiLine(s, L) || s);

// the helpers, taken from index.html and run with a fake engine
const grab = (re) => { const m = html.match(re); assert.ok(m, 'found ' + re); return m[0]; };
const code = grab(/const seatHe=[^\n]*/) + '\n' + grab(/let ckPrev=null;const ckWhy=[^\n]*\n[^\n]*/);
const run = (S, out) => { const c = vm.createContext({ S, engOut: () => out, CaesarSpec: { forCustomer: (r) => r } }); vm.runInContext(code + ';this.seatHe=seatHe;this.ckWhy=ckWhy;this.reset=()=>{ckPrev=null}', c); return c; };

// 2: 42 of 60 sit
{
  const c = run({ guests: 60, layout: '', big: 0 }, { seated_guests: 42 });
  const he = c.seatHe();
  assert.equal(he, '42 מתוך 60 האורחים יושבים ליד שולחנות, והשאר בעמידה ובפינות ישיבה.');
  assert.equal(tu(he, 'en'), '42 of the 60 guests sit at tables, the rest stand or sit in the lounge areas.');
  assert.ok(/^42 из 60 гостей сидят за столами/.test(tu(he, 'ru')), tu(he, 'ru'));
  assert.ok(/^يجلس 42 من 60 ضيفًا/.test(tu(he, 'ar')), tu(he, 'ar'));
  assert.ok(/^21 из 30 гостей сидит/.test(tu('21 מתוך 30 האורחים יושבים ליד שולחנות, והשאר בעמידה ובפינות ישיבה.', 'ru')), 'Russian verb follows 21');
  assert.equal(run({ guests: 60, layout: '', big: 0 }, { seated_guests: 60 }).seatHe(), '', 'everyone sits: no line');
  assert.equal(run({ guests: 100, layout: '', big: 150 }, { seated_guests: 70 }).seatHe(), '', 'a list for part of a bigger event keeps its own line');
  assert.equal(run({ guests: 60, layout: 'bar', big: 0 }, { seated_guests: 0 }).seatHe(), '', 'bar tables only: no line');
  assert.ok(html.includes("+(seatHe()?' '+tu(seatHe()):'')+'</p>"), 'the general list card on the result screen says it');
  assert.ok(html.includes(":seatHe()||S.guests+' אורחים.')"), "the spec's head says it in place of the bare guest count");
}
// 7: the two buttons say what they do
assert.ok(html.includes("toItem('crew')\">${tu('לבחור צוות הקמה ברשימה')}") && html.includes("toItem('cloth')\">${tu('לבחור מפות ברשימה')}"));
assert.ok(!html.includes("${tu('להוסיף צוות הקמה')}") && !html.includes("${tu('להוסיף מפות')}"), 'the old labels are gone from the spec');
for (const s of ['לבחור צוות הקמה ברשימה', 'לבחור מפות ברשימה', 'חלק מאותה פינת ישיבה']) for (const L of ['en', 'ru', 'ar']) assert.ok(TR[s] && !/[\u0590-\u05FF]/.test(TR[s][{ en: 0, ru: 1, ar: 2 }[L]]), s + ' ' + L);
// 8: one lounge corner, one reason; the bar stools
{
  const c = run({ guests: 60 }, null);
  const why = 'פינת ישיבה לכל 20 אורחים שלא יושבים ליד שולחן (אצלכם 18 אורחים כאלה)';
  const rows = [{ group: 'lounge', reason: why }, { group: 'lounge', reason: why }, { group: 'lounge', reason: why }].map((l) => c.ckWhy(l));
  assert.deepEqual(rows, [why, 'חלק מאותה פינת ישיבה', 'חלק מאותה פינת ישיבה']);
  c.reset();
  assert.equal(c.ckWhy({ group: 'bar', reason: 'בר משקאות לכל 20 אורחים' }), 'בר משקאות לכל 20 אורחים');
  assert.equal(c.ckWhy({ group: 'bar', reason: 'בר משקאות לכל 20 אורחים' }), 'בר משקאות לכל 20 אורחים', 'only a lounge corner folds its reason');
  const st = c.ckWhy({ group: 'bar', reason: '4 כיסאות בר לכל שולחן בר, 2 כבר מגיעים איתו' });
  assert.equal(st, 'לכל שולחן בר 4 כיסאות בר: 2 מגיעים עם השולחן, וכאן השאר');
  assert.equal(tu(st, 'en'), 'Each bar table gets 4 bar stools: 2 come with the table, and these are the rest');
  assert.ok(!/[\u0590-\u05FF]/.test(tu(st, 'ru') + tu(st, 'ar')), 'Russian and Arabic');
  assert.ok(html.includes('function ckList(sp){ckSeen=ckSig(sp);ckPrev=null;'), 'each list starts fresh');
}
console.log('ux-picky-pass: ok');
