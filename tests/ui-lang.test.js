// Run: node tests/ui-lang.test.js — the customer's screens after the chat follow the chat's language (14.12).
// 1. Every fixed line index.html wraps in tu('…') has English, Russian and Arabic in chat/lang.js, with no Hebrew left.
// 2. tu() keeps Hebrew for a Hebrew chat, and until lang.js is there it keeps Hebrew and asks for it once.
// 3. The lines with a number or a name (bar tables, the long table, thanks, the request number, guests) are built in each language.
// 5. On the way to sending (UX 14.12): the field hints, the send bar, a slow or lost connection, a failed send, the note that
//    names stay Hebrew, the questions and answers, and the guests chip are in each language; the page's dir and lang follow (design).
// 6. The downloaded spec page (spec/spec.js documentHTML) follows the chat's language: headings, facts, badges, captions, dir and lang.
// 7. The 26 products (coordinator 14.12): each has its name in English, Russian and Arabic, the same as the catalog's
//    screen_names when the catalog carries them; the list row, the card and the item sheet show it with the Hebrew name small under it.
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
  ['נחבר את 3 השולחנות לשולחן ארוך אחד, וכולם יישבו יחד.', /join the 3 tables/, /3 стола/, /الـ3/],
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
    ['12 יחידות', /^12 units$/, /^12 штук$/, /^12 قطعة$/], ['3 סטים', /^3 sets$/, /^3 набора$/, /^3 أطقم$/], ['2 זוגות', /^2 pairs$/, /^2 пары$/, /^زوجان$/], ['2 יחידות', /^2 units$/, /^2 штуки$/, /^قطعتان$/],
    ['יש מקום לעד 40 אורחים', /^Room for up to 40 guests$/, /^Места до 40 гостей$/, /40/], ['יש מקום ל־200 אורחים ויותר', /^Room for 200 guests or more$/, /200 гостей и больше$/, /200/],
    ['סגנון בוהו שיק', /^Boho chic style$/, /^Стиль: бохо-шик$/, /بوهو/],
    ['רשימה ל־30 אורחים. אפשר להחליף כל פריט, והרשימה מתעדכנת.', /^A list for 30 guests\./, /^Список на 30 гостей\./, /30/],
    ['20 בינואר', /^January 20$/, /^20 января$/, /^20 كانون الثاني$/], ['בת מצווה', /^Bat mitzvah$/, /^Бат-мицва$/, /ميتسفا/], ['בחורף', /^In winter$/, /^Зимой$/, /الشتاء/]];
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
{
  // the messages index.html passes through fail(), SEND_FAIL() and q(), which wrap them in tu() themselves
  const passed = [...html.matchAll(/\b(?:fail|SEND_FAIL|q)\(([^;]*?)\)(?:;|\}|\s*\$\{|\s*\n)/g)].flatMap((m) => [...m[1].matchAll(/'([^'$]*[א-ת][^'$]*)'/g)].map((x) => x[1]));
  assert.ok(passed.length >= 20, 'found the passed messages: ' + passed.length);
  const keepHe = (t) => /^נציג של קיסר אירועים חוזר אליכם/.test(t); // the CEO's own reply time goes inside, so it waits for Caesar's answer
  for (const s of passed.filter((t) => !keepHe(t))) assert.ok(TR[s] && TR[s].every((t) => t && !HE.test(t)), 'no translation for: ' + s);
  for (const s of ['שולחים לנציג', 'שולחים לנציג…', 'לשלוח לנציג', 'אין חיבור כרגע. כל מה שבחרתם שמור, ונמשיך כשהחיבור יחזור.', 'בטלפון'])
    assert.ok(TR[s] && TR[s].every((t) => t && !HE.test(t)), 'no translation for: ' + s);
  assert.match(html, /function render\(\)\{uiDir\(\);/, 'every draw sets the page language and direction');
  assert.match(html, /h\.dir=\(L==='he'\|\|L==='ar'\)\?'rtl':'ltr'/, 'Arabic stays right to left');
  assert.match(html, /\{uiDir\(\);keep\(\)\}/, 'lang.js arriving redraws with keep(), so focus and scroll stay');
  assert.match(html, /UID\(\)!=='he'&&\(!window\.CaesarSpec\|\|!CaesarSpec\.heLeft\|\|CaesarSpec\.heLeft\([^)]*\)[^?]*\)\?' '\+tu\('חלק מהשמות וההסברים/, 'the checkout says some names and notes stay Hebrew, only for another language, and only when one does (spec night 29.12)');
  const chip = vm.runInContext('uiChipL', ctx);
  const want = { en: [/^ guests · 12 tables$/, /^ of about 600 guests · one bar table$/], ru: [/^ гостей · 12 столов$/, /^ из примерно 600 гостей · один барный стол$/], ar: [/^ ضيفًا · 12 طاولة$/, /^ من نحو 600 ضيف · طاولة بار واحدة$/] };
  for (const L of ['en', 'ru', 'ar']) {
    const a = chip(120, 0, false, 12, L), b = chip(400, 600, true, 1, L);
    assert.ok(want[L][0].test(a) && !HE.test(a), `${L} chip: ${a}`);
    assert.ok(want[L][1].test(b) && !HE.test(b), `${L} big chip: ${b}`);
    const c = uiLine('רשימה ל-400 אורחים מתוך כ-600. נציג של קיסר ישלים את השאר.', L);
    assert.ok(c && c.includes('400') && c.includes('600') && !HE.test(c), `${L} big list: ${c}`);
  }
  n++;
}
// 5. The "sent" screen when the email didn't go out builds its line from parts (14.12): every combination has its translation.
{
  assert.ok(html.includes("tu('המייל עם המפרט לא יצא הפעם'+(o.delivered?', אבל הנציג קיבל הכול':'')+(o.spec&&window.CaesarSpec?', ואפשר להוריד עותק כאן למטה':'')+'.')"));
  for (const d of ['', ', אבל הנציג קיבל הכול']) for (const c of ['', ', ואפשר להוריד עותק כאן למטה']) {
    const s = 'המייל עם המפרט לא יצא הפעם' + d + c + '.';
    assert.ok(TR[s], 'no translation for: ' + s); TR[s].forEach((t) => assert.ok(t && !HE.test(t), s));
  }
  n++;
}
{
  const SP = require('../spec/spec.js');
  const TRI = { en: 0, ru: 1, ar: 2 };
  const out = { v: 1, guests: 50, seated: 35, lines: [
    { id: 'tb-oak', qty: 4, group: 'tables', name: 'שולחן עץ אלון ענק', reason: '35 אורחים ליד שולחנות, 10 לשולחן', pictured: true },
    { id: 'plates', qty: 74, group: 'tableware', name: 'צלחות', reason: '2 לכל סועד ועוד 5%', optional: true },
    { id: 'bin', qty: 5, group: 'service', name: 'פח', reason: '' } ], removed: [{ id: 'umb', reason: 'הלקוח הוריד' }] };
  const f = SP.fromEngine(out, { guests: 50, picked: ['tb-oak'], nameOf: (id) => ({ umb: 'שמשייה' }[id] || id) });
  for (const L of ['en', 'ru', 'ar']) {
    SP.setLang((t) => (TR[t] && TR[t][TRI[L]]) || uiLine(t, L) || t);
    const doc = SP.documentHTML({ no: 'K-1', guests: 50, lang: L, picture: 'x.webp', note: 'בלי פרחים', ...f });
    assert.match(doc, new RegExp(`<html lang="${L}" dir="${L === 'ar' ? 'rtl' : 'ltr'}">`), `${L}: page language and direction`);
    const words = doc.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<b dir="auto">[^<]*<\/b>/g, '').replace(/<small class="hn" lang="he" dir="rtl">[^<]*<\/small>/g, '').replace(/<div class="r" dir="auto">[^<]*<\/div>/g, '').replace(/<span lang="he" dir="rtl">[^<]*<\/span>/g, '').replace(/<p class="p" dir="auto">[^<]*<\/p>/g, '');
    const left = (words.match(/[֐-׿][֐-׿ ,.:'"״-]*/g) || []).map((x) => x.trim()).filter(Boolean);
    assert.deepEqual(left, [], `${L}: Hebrew left on the page outside names, reasons and the customer's words`);
    assert.ok(doc.includes('<b dir="auto">שמשייה') || doc.includes('שמשייה'), `${L}: the removed item keeps its name`);
    if (L === 'en') {
      assert.match(doc, /<th colspan="2">T[a-z]/, 'en: a group heading starts with a capital');
      assert.match(SP.documentHTML({ guests: 50, ...f }), /<html lang="he" dir="rtl">[\s\S]*המפרט לאירוע שלכם/, 'the screens translate but the spec has no lang: the page stays Hebrew in words too, not English words on a Hebrew page');
      assert.match(doc, /<p class="lnote">/, 'en: the Hebrew-names note has its own class, not the picture caption');
      // spec QA 8, 9: names in the page's language with the Hebrew under them; the tableware set and its pieces translated
      SP.setLang((t) => (TR[t] && TR[t][0]) || uiLine(t, 'en') || t, (l) => (l.id === 'tb-oak' ? 'Large oak table' : ''));
      const tw = SP.fromEngine({ v: 1, guests: 20, lines: [{ id: 'tb-oak', qty: 2, group: 'tables', name: 'שולחן עץ אלון ענק', reason: '' }, { id: 'dish', qty: 20, group: 'tableware', name: 'סט כלים לסועד', reason: 'צלחת לבנה 21, מזלג 21' }] }, { guests: 20, picked: ['tb-oak'] });
      const d2 = SP.documentHTML({ guests: 20, lang: 'en', ...tw });
      assert.ok(d2.includes('<b dir="auto">Large oak table</b><small class="hn" lang="he" dir="rtl">שולחן עץ אלון ענק</small>'), 'en: a product name with the Hebrew under it');
      assert.ok(d2.includes('<b dir="auto">Place setting</b><small class="hn" lang="he" dir="rtl">סט כלים לסועד</small>'), 'en: the tableware set by its name');
      assert.ok(!/צלחת לבנה 21/.test(d2.replace(/<small class="hn"[^>]*>[^<]*<\/small>/g, '')), 'en: the set\'s pieces translated');
      // 21.12 English walk: the style the screens translate is translated on the page too, and a removed piece goes by the app's name
      SP.setLang((t) => (TR[t] && TR[t][0]) || uiLine(t, 'en') || t, (l) => (l.id === 'heater' ? 'Patio heater' : ''));
      const d3 = SP.documentHTML({ guests: 20, lang: 'en', style: 'יווני', ...tw, removed: [{ id: 'heater', name: 'פטריית חימום' }, { id: 'zz', name: 'משהו בלי שם' }] });
      assert.ok(d3.includes('<b dir="auto">White</b>') && !d3.includes('יווני'), 'en: the style in English (the white set, once "יווני")');
      assert.ok(d3.includes('Patio heater, <span lang="he" dir="rtl">משהו בלי שם</span>'), 'en: a removed piece by its English name, one with none marked Hebrew');
      assert.ok(!SP.documentHTML({ guests: 20, style: 'יווני', ...tw }).includes('יווני') && SP.documentHTML({ guests: 20, style: 'יווני', ...tw }).includes('<b dir="auto">לבן</b>'), 'he: the style reads "לבן", as both mails do (whiteStyle; Noam 21.12, changed 26.12)');
    }
  }
  SP.setLang(null);
  assert.match(SP.documentHTML({ guests: 50, ...f }), /<html lang="he" dir="rtl">[\s\S]*המפרט לאירוע שלכם/, 'a Hebrew chat keeps the Hebrew page');
  const SN = vm.runInContext('SN', ctx);
  const ids = [...html.slice(html.indexOf('const P={'), html.indexOf('\n};', html.indexOf('const P={'))).matchAll(/^\s*['"]?([a-z][\w-]*)['"]?\s*:\s*\{/gm)].map((m) => m[1]);
  assert.equal(ids.length, 26, 'the 26 products in P: ' + ids.join(','));
  for (const id of ids) {
    assert.ok(SN[id] && SN[id].length === 3, 'no screen name for ' + id);
    SN[id].forEach((t, i) => { assert.ok(t && !HE.test(t), `${id}: ${t}`); if (i === 2) assert.match(t, /[\u0600-\u06FF]/, `${id} Arabic`); if (i === 1) assert.match(t, /[А-яЁё]/, `${id} Russian`); });
  }
  const cat = JSON.parse(fs.readFileSync('engine/catalog.json', 'utf8')).screen_names;
  if (cat) for (const id of ids) assert.deepEqual(SN[id], [cat[id].en, cat[id].ru, cat[id].ar], 'lang.js and the catalog differ for ' + id);
  for (const k of ['לבן', 'חול', 'ירוק מרווה', 'כחול', 'ורוד עתיק', 'שחור']) assert.ok(TR[k] && TR[k].every((t) => t && !HE.test(t)), 'colour ' + k);
  // the helper itself: Hebrew alone for a Hebrew chat or before lang.js; the chat's language plus the colour once it is here
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const COLORS = { white: ['לבן'], black: ['שחור'] };
  for (const [lang, loaded, want] of [['he', true, ''], ['ru', false, ''], ['en', true, 'Black Napoleon chair · black'], ['ar', true, 'كرسي نابليون أسود · أسود']]) {
    const p = page(lang, loaded); Object.assign(p, { SN: loaded ? SN : undefined, COLORS, esc }); p.S.col = { 'ch-napblk': 'black' };
    vm.runInContext('this.uiNm=uiNm;this.heNm=heNm', p);
    assert.equal(p.uiNm('ch-napblk', 1), want, lang + ' name');
    if (want) assert.equal(p.uiNm('ch-napblk'), SN['ch-napblk'][{ en: 0, ar: 2 }[lang]], 'no colour on the card');
    assert.equal(p.heNm('כיסא'), '<small class="he-nm" lang="he" dir="rtl">כיסא</small>');
  }
  assert.ok(html.includes('(uiNm(l.id,1))}<small>') && html.includes('${heNm(nameOf(l.id))}'), 'the list row shows the name and the Hebrew under it');
  assert.ok(html.includes('<b dir="auto">${esc(t)}</b>${heNm(pn(id))}') && html.includes('<h4 dir="auto">${esc(t)}</h4>${heNm(pn(id))}'), 'the card and the item sheet too');
  n++;
}
{
  // the leftover-Hebrew sweep (#575): every engine piece has a name, every product note a translation, and the numbered
  // lines of the picture, the steps, the tableware and the seating diagram come out with no Hebrew left
  const SN = vm.runInContext('SN', ctx), CN = vm.runInContext('CN', ctx);
  const items = JSON.parse(fs.readFileSync('engine/catalog.json', 'utf8')).items;
  for (const id of Object.keys(items)) {
    const t = SN[id] || CN[id];
    assert.ok(t && t.length === 3 && t.every((x) => x && !HE.test(x)), 'no name in other languages for the engine piece ' + id);
  }
  const P = html.slice(html.indexOf('const P={'), html.indexOf('\n};', html.indexOf('const P={')));
  const notes = [...P.matchAll(/\bd:'([^']+)'/g)].map((m) => m[1]);
  assert.ok(notes.length >= 24, 'the product notes: ' + notes.length);
  for (const d of [...notes, 'עמדת הגשה בדגם שמתאים לסגנון', 'עץ כפרי, עמדת הגשה', 'סט לכל אורח ועוד 5% רזרבה', 'סט כלים לסועד', 'סט כיבוד קל לסועד', 'כוסות ומפיות לסועד'])
    assert.ok(TR[d] && TR[d].every((x) => x && !HE.test(x)), 'no translation for ' + d);
  const lines = ['ציור של הציוד שבחרתם על התמונה של המקום, ל־21 אורחים', 'שלב 4 מתוך 5', 'צלחת לבנה 39, מזלג 26, סכין 13, כוס יין 26, מפית כותנה 13',
    'בשיחה אמרתם שהאירוע בקיץ. בחרו את היום, כדי שהנציג יבדוק שהציוד פנוי.', '45 אורחים · 4 שולחנות · 32 מקומות ישיבה', 'תרשים הושבה · 12 אורחים · 2 שולחנות · 12 מקומות ישיבה',
    '3 ברים', '2 שולחנות בר', '5 מזנונים', 'עוד 13 אורחים בפינות הישיבה ובעמידה', '20 אורחים · אירוע קליל, בלי שולחנות אוכל'];
  for (const L of ['en', 'ru', 'ar']) for (const l of lines) { const t = uiLine(l, L); assert.ok(t && !HE.test(t), `${L}: ${l} -> ${t}`); }
  const what = vm.runInContext('uiWhat', ctx);
  assert.equal(what(2, 13, ['בר', 'מפות'], 'en'), '2 tables, 13 chairs, bar, tablecloths');
  assert.equal(what(1, 21, ['צוות הקמה'], 'ru'), '1 стол, 21 стул, команда расстановки');
  assert.ok(!HE.test(what(6, 63, ['ספה', 'שולחן בר', 'כורסאות', 'שולחנות צד', 'כלי אוכל'], 'ar')), 'the sent screen line in Arabic');
  const CKF = vm.runInContext('CKF', ctx);
  for (const k of ['pre', 'inst', 'no', 'add', 'qty']) assert.ok(CKF[k].length === 3 && CKF[k].every((x) => !HE.test(x)), 'checkout update frame ' + k);
  for (const k of ['מאווררים', 'פטריות חימום', 'שמשיות', 'פחים', 'קיסר סטודיו', 'סגירת השיחה', 'השיחה', 'תשובות מוכנות', 'שליחה', 'רחוב, מספר, יישוב'])
    assert.ok(TR[k] && TR[k].every((x) => x && !HE.test(x)), 'no translation for ' + k);
  assert.ok(html.includes("CaesarSpec.setLang(tu,l=>UID()==='he'?false:"), 'the spec rows get the name hook');
  assert.ok(html.includes("${(d=>d?`<small>${d}</small>`:'')(unitNb(tud(x.d)))}") && html.includes("${(d=>d?`<p>${d}</p>`:'')(unitNb(tud(x.d)))}") && html.includes("(L==='ru'||L==='ar')"), 'the product notes on the card and in the item sheet; a note with no translation is left out in Russian and Arabic');
  n++;
}
console.log(`ui lang: ${n} checks passed, ${all.length} screen lines translated`);
