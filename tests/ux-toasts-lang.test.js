// Run: node tests/ux-toasts-lang.test.js — the toasts after the chat follow the chat's language (UX 21.12).
// toast() runs its line through tu(), and every toast the customer can meet after the chat has English, Russian and Arabic.
// The scan screen after the chat takes the chat's direction (live RU walk 21.12).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx), uiLine = vm.runInContext('uiLine', ctx);
const HE = /[֐-׿]/;
assert.match(html, /function toast\(m,k\)\{m=typeof tuAll==='function'\?tuAll\(m\):tu\(m\);/, 'toast() translates its line (sentence by sentence where the whole line has no translation, UX 22.12)');
const after = ['הרשת איטית כרגע ולא קיבלנו תשובה. נסו שוב בעוד רגע.', 'אין חיבור לאינטרנט כרגע. בדקו את הרשת ונסו שוב.',
  'גררו שולחן, ספה או בר למקום חדש.', 'המקום הזה תפוס. נסו לגרור למקום פנוי.', 'חזרנו לסידור המקורי.',
  'ההדמיה היא עכשיו התמונה של המקום.', 'אפשר לכתוב עד 2,000 אורחים. לאירוע גדול יותר נציג יחזור אליכם.', 'כתבו את מספר האורחים, למשל 150.'];
for (const s of after) {
  assert.ok(html.includes(s), 'still a toast in index.html: ' + s);
  assert.ok(TR[s], 'no translation for: ' + s);
  TR[s].forEach((t, i) => assert.ok(t && !HE.test(t), `${['en', 'ru', 'ar'][i]} for "${s}"`));
}
for (const [s, en] of [['עדכנו ל-150 אורחים.', 'Updated to 150 guests.'], ['הרשימה עודכנה ל־81 אורחים.', 'The list is updated for 81 guests.']]) {
  assert.equal(uiLine(s, 'en'), en);
  for (const L of ['ru', 'ar']) { const t = uiLine(s, L); assert.ok(t && !HE.test(t), L + ': ' + s); }
}
assert.ok(html.includes("toast('עדכנו ל-'+S.guests+' אורחים.')") && html.includes("toast(tuAll('הרשימה עודכנה ל־'+S.guests+' אורחים.'+(S.hq&&Object.keys(S.hq).length?' הכמויות ששיניתם בעצמכם נשארו כמו שהן.':''))"), 'the guests toasts keep the shape uiLine reads');
// the scan screen right after the chat ("Секунду, расставляем.") takes the chat's direction, so a Russian line isn't laid out right to left
assert.match(html, /function uiDir\(\)\{const L=UID\(\),/, 'every screen follows the language shown (the start screen\'s pick, then the chat\'s), scan included');
// the small Hebrew name under a translated name follows the page's side, not its own dir=rtl (RU checkout card, 21.12)
assert.match(fs.readFileSync('ui/ui.css', 'utf8'), /\.he-nm\{display:block;text-align:match-parent;/, 'Hebrew name aligns with the page');
console.log('ux-toasts-lang: ok');
