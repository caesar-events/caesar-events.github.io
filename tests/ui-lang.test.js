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
// 4. The spec rows and the result screen (14.12): every reason the engine gives, the amounts, the place's capacity, the
// style, the list line, the headline's day, kind and season, and the note on the extra items. A reason with another
// shape (the tableware set names its pieces) stays Hebrew whole, never half translated.
{
  const E = require('../engine/engine.js'), R = require('../engine/rules.json'), Sp = require('../spec/spec.js');
  E.use(R, require('../engine/catalog.json'));
  const seen = new Map();
  for (const kind of Object.keys(R.kind_profile).concat([''])) for (const season of ['summer', 'winter', 'mid']) for (const setting of ['indoor', 'outdoor', 'both'])
    for (const time of ['morning', 'day', 'evening']) for (const food of ['buffet', 'served', 'light', 'none']) for (const seating of ['full', 'partial', 'standing'])
      for (const layout of ['rows', 'long', 'bar']) for (const g of [10, 37]) for (const want of [[], ['bar'], ['sofa']]) {
        const o = E.compute({ guests: g, want, event: { kind, season, setting, time, food, seating, layout, style: 'כפרי' } });
        for (const l of o.lines) if (l.group !== 'tableware') { const r = Sp.forCustomer(l.reason); const k = r.replace(/\d+(\.\d+)?/g, 'N'); if (!seen.has(k)) seen.set(k, r); }
      }
  assert.ok(seen.size >= 15, 'engine reasons found: ' + seen.size);
  for (const r of seen.values()) ['en', 'ru', 'ar'].forEach((L) => {
    const got = TR[r] ? TR[r][{ en: 0, ru: 1, ar: 2 }[L]] : uiLine(r, L);
    assert.ok(got && !HE.test(got), `${L}: reason "${r}" → "${got}"`);
  });
  const more = [
    ['כיסא לכל אורח: 30 אורחים', /^A chair for every guest: 30 guests$/, /30 гостей$/, /30/],
    ['4 שולחנות של עד 8 סועדים, מחוברים לשולחן אחד ארוך ל-30 אורחים', /^4 tables of up to 8 diners, joined/, /^4 стола до 8/, /^4 طاولات/],
    ['שולחן לכל 8 סועדים: 30 אורחים הם 4 שולחנות', /make 4 tables$/, /4 стола$/, /4 طاولات$/],
    ['אירוע קליל: שולחן בר לכל 4 אורחים', /^Casual event: a bar table for every 4 guests$/, /^Неформальное мероприятие: барный стол на каждые 4 гостя$/, /طاولة بار/],
    ['לפי מה שביקשתם: פינת ישיבה לכל 20 אורחים שלא יושבים ליד שולחן (אצלכם 11 אורחים כאלה)', /^As you asked: a lounge corner for every 20 guests not seated/, /^Как вы просили: зона отдыха/, /^كما طلبتم: /],
    ['בר משקאות לכל 20 אורחים, בדגם שבחרתם', /drinks bar for every 20 guests, in the model you chose$/, /в выбранной вами модели$/, /اخترتموه$/],
    ['12 יחידות', /^12 units$/, /^12 штук$/, /^12 قطعة$/], ['3 סטים', /^3 sets$/, /^3 набора$/, /^3 أطقم$/], ['2 זוגות', /^2 pairs$/, /^2 пары$/, /أزواج/],
    ['יש מקום לעד 40 אורחים', /^Room for up to 40 guests$/, /^Места до 40 гостей$/, /40/], ['יש מקום ל־200 אורחים ויותר', /^Room for 200 guests or more$/, /200 гостей и больше$/, /200/],
    ['סגנון בוהו שיק', /^Boho chic style$/, /^Стиль: бохо-шик$/, /بوهو/],
    ['רשימה ל־30 אורחים. אפשר להחליף כל פריט, והרשימה מתעדכנת.', /^A list for 30 guests\./, /^Список на 30 гостей\./, /30/],
    ['20 בינואר', /^January 20$/, /^20 января$/, /^20 يناير$/], ['בת מצווה', /^Bat mitzvah$/, /^Бат-мицва$/, /ميتسفا/], ['בחורף', /^In winter$/, /^Зимой$/, /الشتاء/]];
  for (const [s, ...want] of more) ['en', 'ru', 'ar'].forEach((L, i) => {
    const got = uiLine(s, L);
    assert.ok(want[i].test(got) && !HE.test(got), `${L}: ${s} → ${got}`);
  });
  assert.equal(uiLine('צלחת 30, מזלג 30', 'en'), '', 'the tableware set stays Hebrew');
  assert.equal(uiLine('בר משקאות לכל 20 אורחים; צלחת 30', 'en'), '', 'a reason with one unknown part stays Hebrew whole');
  const uiMore = vm.runInContext('uiMore', ctx);
  for (const k of [1, 2, 3, 5]) for (const L of ['en', 'ru', 'ar']) { const t = uiMore(k, k % 2 === 1, 'פוף', L); assert.ok(t && !HE.test(t.replace('פוף', '')) && t.includes('פוף'), `${L} more ${k}: ${t}`); }
  // the screen's other wrapped lines: the badges, the room note, the not-included names and the privacy line
  for (const s of ['הוספנו', 'לאישורכם', 'יחידה אחת', 'זוג אחד', 'לא בטוח שנכנס במקום שצילמתם. הנציג יבדוק איתכם.', 'לא בטוח שנכנס במקום לדוגמה. הנציג יבדוק איתכם.', 'מפות', 'כלי אוכל', 'קישוט שולחן', 'ההודעה המלאה על הפרטיות כתובה בעברית.', 'בוקר', 'שעות היום', 'ערב', 'מה שבחרתם', 'מה שהוספנו בשבילכם', 'הורדנו לבקשתכם:'])
    assert.ok(TR[s] && TR[s].every((t) => t && !HE.test(t)), 'no translation for: ' + s);
  n++;
}
console.log(`ui lang: ${n} checks passed, ${all.length} screen lines translated`);
