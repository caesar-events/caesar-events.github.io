// Run: node tests/ux-lang-pick.test.js — the start screen offers עברית · English · Русский · العربية, and the four screens before
// the chat (start, photo, guests, sign-up) follow the pick; the chat starts in it (UX 21.12: an RU/AR walk had to get through 4 Hebrew screens first).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = (fs.readFileSync('index.html', 'utf8') + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */), chat = fs.readFileSync('chat/chat.js', 'utf8');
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
const lines = ['מבית קיסר אירועים, ציוד לאירועים.', 'האירוע שלכם,', 'מתמונה אחת.', 'מצלמים את המקום.', 'מקבלים רשימת ציוד והדמיה.', 'נציג חוזר אליכם עם הפרטים.',
  'להתחיל מתמונה', 'בלי התחייבות.', 'פרטיות', 'נגישות', 'בחרו תמונה של המקום', 'צלמו את המקום', 'איך מצלמים?', 'לבחור תמונה', 'לפתוח מצלמה', 'מהגלריה',
  'אין תמונה? להמשיך במקום לדוגמה', 'תמונה טובה', 'כל השטח, מרחוק ומהפינה, בלי אנשים.', 'בדמו התמונה לא יוצאת מהמכשיר הזה.', 'חזרה', 'כמה אורחים?', 'אורח אחד פחות', 'מספר אורחים',
  'להמשיך לשאלות על האירוע', 'לדלג ולראות רשימה כללית', 'תמונה אחרת', 'רגע לפני שממשיכים', 'שם', '(לא חובה)', 'מייל', 'טלפון', 'להמשיך', 'הקוד במייל שלכם', 'רגע לפני ההדמיה', 'רגע לפני השליחה', 'לשלוח לי קוד', 'לשלוח קוד חדש', 'לתקן את המייל'];
for (const h of lines) { assert.ok(TR[h] && TR[h].length === 3 && TR[h].every(Boolean), `TR: ${h}`); assert.ok(html.includes(h), `on a screen: ${h}`); }
// the sign-up line's four shapes are whole keys, as the screen builds them
for (const b of ['checkout', 'chat', 'analyze', 'event', 'photo']) {
  const m = html.match(/<p class="v2-lede">\$\{([^\n]*?)\}\$\{LIVE/);
  const t = new Function('S', 'return ' + m[1])({ back: b });
  assert.ok(TR[t], `sign-up line (${b}): ${t}`);
}
// the guests screen's table count before the questions
assert.equal(uiLine('כ־3 שולחנות, לפי השולחן שתבחרו', 'ru'), 'Около 3 столов, в зависимости от выбранного стола');
assert.equal(uiLine('כ־12 שולחנות, לפי השולחן שתבחרו', 'ar'), 'حوالي 12 طاولة، حسب الطاولة التي تختارونها');
assert.equal(uiLine('כ־שולחן אחד, לפי השולחן שתבחרו', 'en'), 'About one table, depending on the table you choose');
console.log('ux-lang-pick: ok');
// the photo tips and the "more than 100" sheets on those screens follow the pick too
assert.equal((html.match(/uiSweep\(\$\('sheetBody'\),1\)/g) || []).length, 3, 'the photo-tips, guests and start-over sheets are swept (UX walk 25.12; the big-count sheet is gone, Noam 29.12)');
for (const h of ['איך מצלמים את המקום', 'עומדים בפינה, כך שרוב הרצפה נכנסת לתמונה.', 'לא במקום עכשיו? אפשר תמונה מהגלריה, גם כזו ששלח לכם המקום.', 'כמה אורחים יגיעו בערך?', 'למשל 150', 'לשמור', 'בעצם עד 100 אורחים'])
  assert.ok(TR[h] && TR[h].every(Boolean), `sheet line: ${h}`);
assert.equal(uiLine('יגיעו בערך 150 אורחים. לשנות?', 'ru'), 'Будет около 150 гостей. Изменить?');
assert.equal(TR['אורח אחד פחות'][0], 'One fewer guest');
console.log('ux-lang-pick (sheets): ok');
// errors and the returning customer's lines on those screens follow the pick too (UX 22.12)
assert.match(html, /function joinErr\(id,m\)\{const f=\$\(id\),e=\$\('jerr'\);if\(e\)e\.textContent=typeof tu==='function'\?tu\(m\):m;/, 'sign-up errors go through tu');
assert.match(html, /function toast\(m,k\)\{m=typeof tuAll==='function'\?tuAll\(m\):tu\(m\);/, 'toasts are read sentence by sentence');
for (const h of ['כתבו מייל, כדי שנוכל לשלוח לכם את המפרט.', 'מספר הטלפון לא נראה שלם. בדקו אותו ונסו שוב.', 'היו היום יותר מדי ניסיונות. נסו שוב מחר.',
  'התמונה חשוכה מדי', 'התמונה קטנה מדי', 'לא מצאנו רצפה פנויה בתמונה', 'כתבו את מספר האורחים, למשל 150.', 'שמחים לראות אתכם שוב,'])
  assert.ok(TR[h] && TR[h].every(Boolean), `error/greeting line: ${h}`);
assert.equal(uiLine('האירוע שלכם ל־30 אורחים, ב־5.8 שמור במכשיר הזה.', 'en'), 'Your event for 30 guests on 5.8 is saved on this device.');
assert.equal(uiLine('המפרט שלכם (בקשה K-1) כבר אצל הנציג.', 'ru'), 'Ваш список (заявка K-1) уже у представителя.');
assert.match(html, /<bdi>\$\{esc\(firstName\(\)\)\}<\/bdi>/, 'the name is kept apart, so a Hebrew name does not turn the line Hebrew');
console.log('ux-lang-pick (errors): ok');
