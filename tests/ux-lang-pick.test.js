// Run: node tests/ux-lang-pick.test.js — the start screen offers עברית · English · Русский · العربية, and the four screens before
// the chat (start, photo, guests, sign-up) follow the pick; the chat starts in it (UX 21.12: an RU/AR walk had to get through 4 Hebrew screens first).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8'), chat = fs.readFileSync('chat/chat.js', 'utf8');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx), uiLine = vm.runInContext('uiLine', ctx);
// the row is on the plain home screen and on the drawn one, each name in its own language
for (const [k, n] of [['he', 'עברית'], ['en', 'English'], ['ru', 'Русский'], ['ar', 'العربية']])
  assert.ok(html.includes(`lang="${k}"`) && html.includes(`setLang('${k}')">${n}</button>`), `row: ${n}`);
assert.match(html, /function setLang\(k\)\{/, 'setLang');
assert.match(html, /localStorage\.getItem\('ks_lang'\)/, 'the pick is kept on this phone');
assert.match(html, /const UIL=\(\)=>\{const l=\(S\.event&&S\.event\.lang\)\|\|S\.lang;/, 'the screens follow the chat language, else the pick');
assert.match(html, /\$\('scr'\)\.innerHTML=V\[S\.scr\]\(\);uiSweep\(\$\('scr'\)\);/, 'each drawing of the screen is swept');
assert.match(chat, /\['en','ru','ar'\]\.includes\(S\.lang\)\?S\.lang:k\}/, 'the chat starts in the pick until Hebrew is typed');
// every fixed line of the four screens has all three languages (the lines the sweep looks up)
const lines = ['מבית קיסר אירועים, ציוד לאירועים.', 'האירוע שלכם,', 'מתמונה אחת.', 'מצלמים את המקום.', 'מקבלים רשימת ציוד והדמיה.', 'נציג חוזר עם הצעת מחיר.',
  'להתחיל מתמונה', 'בלי עלות ובלי התחייבות.', 'פרטיות', 'נגישות', 'בחרו תמונה של המקום', 'צלמו את המקום', 'איך מצלמים?', 'לבחור תמונה', 'לפתוח מצלמה', 'מהגלריה',
  'אין תמונה? להמשיך במקום לדוגמה', 'עדיף בלי אנשים בתמונה.', 'בדמו היא לא יוצאת מהמכשיר הזה.', 'חזרה', 'כמה אורחים?', 'אורח אחד פחות', 'מספר אורחים',
  'יותר מ-100 אורחים?', 'להמשיך לשאלות על האירוע', 'לדלג ולראות רשימה כללית', 'תמונה אחרת', 'רגע לפני שממשיכים', 'שם', '(לא חובה)', 'מייל', 'טלפון', 'להמשיך', 'קוד אימות'];
for (const h of lines) { assert.ok(TR[h] && TR[h].length === 3 && TR[h].every(Boolean), `TR: ${h}`); assert.ok(html.includes(h), `on a screen: ${h}`); }
// the sign-up line's four shapes are whole keys, as the screen builds them
for (const b of ['checkout', 'chat', 'analyze', 'photo']) {
  const m = html.match(/<h2>רגע לפני שממשיכים<\/h2><p class="sub">\$\{([^\n]*?)\}\$\{LIVE/);
  const t = new Function('S', 'return ' + m[1])({ back: b });
  assert.ok(TR[t], `sign-up line (${b}): ${t}`);
}
// the guests screen's table count before the questions
assert.equal(uiLine('כ־3 שולחנות, לפי השולחן שתבחרו', 'ru'), 'Около 3 столов, в зависимости от выбранного стола');
assert.equal(uiLine('כ־12 שולחנות, לפי השולחן שתבחרו', 'ar'), 'حوالي 12 طاولة، حسب الطاولة التي تختارونها');
assert.equal(uiLine('כ־שולחן אחד, לפי השולחן שתבחרו', 'en'), 'About one table, depending on the table you choose');
console.log('ux-lang-pick: ok');
