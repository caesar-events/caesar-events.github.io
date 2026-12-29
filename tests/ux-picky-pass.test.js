// Run: node tests/ux-picky-pass.test.js — the UX picky pass from the result screen on (26.12, caesar/sprint-26-12/ux-picky-pass.md).
// 2. A general list for 60 counts chairs and tables for the 42 who sit; the result screen and the spec's head now say so, the
//    guests chip says "42 יושבים", and the guests screen gives the same table count as the result (no more "עד 6" beside 5).
// 7. "להוסיף צוות הקמה" and "להוסיף מפות" on the spec jumped back to the list without adding; now they add and stay on the spec.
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
const code = grab(/const seatN=[^\n]*/) + '\n' + grab(/let ckPrev=null;const ckWhy=[^\n]*\n[^\n]*/);
const run = (S, out) => { const c = vm.createContext({ S, engOut: () => out, CaesarSpec: { forCustomer: (r) => r } }); vm.runInContext(code + ';this.seatHe=seatHe;this.ckWhy=ckWhy;this.reset=()=>{ckPrev=null}', c); return c; };

// 2: 42 of 60 sit
{
  const lounge = [{ id: 'sofam', rule: 'lounge_corner' }, { id: 'arm', rule: 'lounge_corner' }];
  const c = run({ guests: 60, layout: '', big: 0 }, { seated_guests: 42, lines: lounge });
  const he = c.seatHe();
  assert.equal(he, '42 מתוך 60 האורחים יושבים ליד שולחנות, והשאר בעמידה ובפינות ישיבה.');
  assert.equal(tu(he, 'en'), '42 of the 60 guests sit at tables, the rest stand or sit in the lounge areas.');
  assert.ok(/^42 из 60 гостей сидят за столами/.test(tu(he, 'ru')), tu(he, 'ru'));
  assert.equal(tu(he, 'ar'), 'يجلس 42 من 60 ضيفًا إلى الطاولات، والباقون واقفون أو في زوايا الجلوس.');
  // a few standing guests (under the rules' alt_min) get a bar table and no lounge corner, so the line says only that they stand (chat review 26.12)
  const few = run({ guests: 24, layout: '', big: 0 }, { seated_guests: 21, lines: [{ id: 'hibar', rule: 'bar_table' }] }).seatHe();
  assert.equal(few, '21 מתוך 24 האורחים יושבים ליד שולחנות, והשאר בעמידה.');
  assert.equal(tu(few, 'en'), '21 of the 24 guests sit at tables, the rest stand.');
  assert.ok(/остальные стоят\.$/.test(tu(few, 'ru')) && /والباقون واقفون\.$/.test(tu(few, 'ar')), tu(few, 'ru') + ' | ' + tu(few, 'ar'));
  assert.equal(tu('2 שולחנות ל-21 יושבים, השאר בעמידה', 'en'), 'Two tables for 21 seated guests, the rest standing'.replace('Two', '2'));
  assert.ok(/والباقون واقفون$/.test(tu('2 שולחנות ל-21 יושבים, השאר בעמידה', 'ar')));
  assert.ok(/والباقون واقفون أو في زوايا الجلوس$/.test(tu('5 שולחנות ל-42 יושבים, השאר בעמידה ובפינות ישיבה', 'ar')));
  assert.ok(/^21 из 30 гостей сидит/.test(tu('21 מתוך 30 האורחים יושבים ליד שולחנות, והשאר בעמידה ובפינות ישיבה.', 'ru')), 'Russian verb follows 21');
  assert.equal(run({ guests: 60, layout: '', big: 0 }, { seated_guests: 60 }).seatHe(), '', 'everyone sits: no line');
  assert.equal(run({ guests: 100, layout: '', big: 150 }, { seated_guests: 70 }).seatHe(), '', 'a list for part of a bigger event keeps its own line');
  assert.equal(run({ guests: 60, layout: 'bar', big: 0 }, { seated_guests: 0 }).seatHe(), '', 'bar tables only: no line');
  assert.ok(!html.includes("+(seatHe()?' '+tu(seatHe()):'')+'</p>") && html.includes("${seatN()?' · '+tu(seatN()+"), 'UX 27.12: the general list card stays short; the guests chip on the result screen gives the seated count');
  assert.ok(html.includes(":seatHe()||S.guests+' אורחים.')"), "the spec's head says it in place of the bare guest count");
}
  assert.ok(html.includes("${seatN()?' · '+tu(seatN()+' יושבים'):''}</button>"), 'the guests chip says how many sit');
  assert.equal(tu('42 יושבים', 'en'), '42 seated'); assert.equal(tu('42 יושבים', 'ru'), '42 сидят'); assert.equal(tu('21 יושבים', 'ru'), '21 сидит');
  assert.equal(tu('42 יושבים', 'ar'), '42 جالسًا'); assert.equal(tu('5 יושבים', 'ar'), '5 جالسون');
  assert.ok(!html.includes('לפי כמה מהאורחים יושבים`'), 'the guests screen no longer says "up to 6" when the result says 5');
  // the guests screen's count line ("N tables for the seated") went with the screen (UX 28.12 night); the result's guests chip says how many sit
// 7: the two buttons add the piece and stay on the spec
assert.ok(html.includes("ckAdd('crew')\">${tu('להוסיף צוות הקמה')}") && html.includes("ckAdd('cloth')\">${tu('להוסיף מפות')}"));
{
  const log = [], S = { add: { crew: false, cloth: true } };
  const c = vm.createContext({ S, setAdd: (k) => { log.push('add:' + k); S.add[k] = !S.add[k]; }, toast: (m) => log.push('toast:' + m), $: (id) => ({ focus: () => log.push('focus:' + id) }), document: { querySelector: () => null } });
  vm.runInContext(grab(/function ckAdd\(k\)\{[^\n]*/), c);
  c.ckAdd('crew'); c.ckAdd('cloth');
  assert.deepEqual(log, ['add:crew', 'toast:הוספנו צוות הקמה לרשימה.', 'focus:inc-no', 'toast:הוספנו מפה לכל שולחן. את הצבע אפשר לשנות ברשימה.', 'focus:inc-no'], 'adds once, never takes off what is on, says so, stays');
  assert.equal(S.add.crew, true); assert.equal(S.add.cloth, true);
}
for (const s of ['הוספנו צוות הקמה לרשימה.', 'הוספנו מפה לכל שולחן. את הצבע אפשר לשנות ברשימה.', 'חלק מאותה פינת ישיבה']) for (const L of ['en', 'ru', 'ar']) assert.ok(TR[s] && !/[\u0590-\u05FF]/.test(TR[s][{ en: 0, ru: 1, ar: 2 }[L]]), s + ' ' + L);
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
  assert.ok(html.includes('const ckRow=l=>{const x=P[l.id];if(!x&&l.reason)l={...l,reason:ckWhy(l)};'), 'an engine line the app does not carry (the bar stools) gets the same words');
}
console.log('ux-picky-pass: ok');
