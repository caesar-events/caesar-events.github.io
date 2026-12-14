// Run: node tests/ui-lang.test.js — the customer's screens after the chat follow the chat's language (14.12).
// 1. Every fixed line index.html wraps in tu('…') has English, Russian and Arabic in chat/lang.js, with no Hebrew left.
// 2. tu() keeps Hebrew for a Hebrew chat, and until lang.js is there it keeps Hebrew and asks for it once.
// 3. The lines with a number or a name (bar tables, the long table, thanks, the request number, guests) are built in each language.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx), uiLine = vm.runInContext('uiLine', ctx);
const HE = /[֐-׿]/;
let n = 0;
const fixed = [...new Set([...html.matchAll(/tu\('([^'$]+)'\)/g)].map((m) => m[1]))];
const inTernary = [...html.matchAll(/tu\(\(?[^()']*\)?\?'([^']+)':'([^']+)'\)/g)].flatMap((m) => [m[1], m[2]]);
const all = [...new Set([...fixed, ...inTernary])];
assert.ok(all.length >= 40, 'found the wrapped lines: ' + all.length);
for (const s of all) {
  assert.ok(TR[s], 'no translation for: ' + s);
  TR[s].forEach((t, i) => assert.ok(t && !HE.test(t), `${['en', 'ru', 'ar'][i]} for "${s}" is empty or still Hebrew`));
}
n++;
const helper = html.slice(html.indexOf('const UIL='), html.indexOf('\n', html.indexOf('function tu(s){')));
function page(lang, loaded) {
  const c = { S: { event: lang ? { lang } : null, scr: 'result' }, asked: 0, renders: 0 };
  c.loadChat = () => { c.asked++; return { then: (f) => ({ then: () => {} }) }; };
  vm.createContext(c);
  if (loaded) { c.TR = TR; c.TRI = { en: 0, ru: 1, ar: 2 }; c.uiLine = uiLine; }
  vm.runInContext(helper + '\nthis.tu=tu;this.UID=UID;', c);
  return c;
}
{ const p = page('he', true); assert.equal(p.tu('המפרט שלכם'), 'המפרט שלכם'); assert.equal(p.UID(), 'he'); assert.equal(p.asked, 0); n++; }
{ const p = page(null, true); assert.equal(p.tu('המפרט שלכם'), 'המפרט שלכם', 'no event, no language'); n++; }
{ const p = page('ru', false); assert.equal(p.tu('המפרט שלכם'), 'המפרט שלכם', 'Hebrew until lang.js is there');
  p.tu('מה כלול'); assert.equal(p.asked, 1, 'asks for it once'); assert.equal(p.UID(), 'he'); n++; }
{ const p = page('en', true); assert.equal(p.tu('המפרט שלכם'), 'Your list'); assert.equal(p.UID(), 'en');
  assert.equal(p.tu('שורה שאין לה תרגום'), 'שורה שאין לה תרגום', 'a line with no translation stays as written'); n++; }
const cases = [
  ['1 שולחנות בר, לכל אחד שני כיסאות בר. חלק מהאורחים בעמידה, וזה תופס הרבה פחות מקום.', /^1 bar table,/, /^1 барный стол,/, /^طاولة بار واحدة/],
  ['5 שולחנות בר, לכל אחד שני כיסאות בר. חלק מהאורחים בעמידה, וזה תופס הרבה פחות מקום.', /^5 bar tables,/, /^5 барных столов,/, /^5 طاولات بار/],
  ['נחבר את 3 השולחנות לשולחן ארוך אחד, כדי שכולם ייכנסו.', /join the 3 tables/, /3 стола/, /الـ3/],
  ['תודה Dana, המפרט נשלח', /^Thank you, Dana\./, /^Спасибо, Dana!/, /Dana/],
  ['בקשה מס׳ 1042', /^Request no\. 1042$/, /^Заявка № 1042$/, /1042/],
  ['21 אורחים.', /^21 guests\.$/, /^21 гость\.$/, /21/]];
for (const [s, ...want] of cases) ['en', 'ru', 'ar'].forEach((L, i) => {
  const got = uiLine(s, L);
  assert.ok(want[i].test(got) && !HE.test(got.replace(/דנה/g, '')), `${L}: ${s} → ${got}`);
});
n++;
console.log(`ui lang: ${n} checks passed, ${all.length} screen lines translated`);
