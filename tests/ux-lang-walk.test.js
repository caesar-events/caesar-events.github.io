// Run: node tests/ux-lang-walk.test.js — lines the live RU/AR walks (21.12) found still in Hebrew inside another language's chat.
// One answer that holds the event, a date or season and a time ("عيد ميلاد ... 15 مايو مساءً") gets the chat's own echo line,
// "הבנתי ש<האירוע> <מתי>, <שעה>.", which must read in the chat's language.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const trLine = vm.runInContext('trLine', ctx), HE = /[֐-׿]/;
assert.ok(/`הבנתי ש\$\{theKind\(\)\} \$\{dateWords\(dd\)\|\|\(\[3,4,10,11\]\.includes\(monthIn\(t\)\)\?'ב'\+MON_HE\[monthIn\(t\)-1\]:sx\[1\]\)\}, \$\{SAID\.time\[ti\]\}\.`/.test(fs.readFileSync('chat/chat.js', 'utf8')), 'the line this test reads is still built this way');
const cases = { 'הבנתי שיום ההולדת ב-15 במאי, בערב.': ['Noted: the birthday on May 15, in the evening.', 'Записал: день рождения, 15 мая, вечером.', 'سجّلت: عيد ميلاد، في 15 مايو، في المساء.'],
  'הבנתי שבר המצווה בקיץ, בבוקר.': ['Noted: the bar mitzvah in summer, in the morning.', 'Записал: бар-мицва, летом, утром.', 'سجّلت: بار ميتسفا، في الصيف، في الصباح.'],
  'הבנתי שאירוע החברה במרץ, בערב.': ['Noted: the company event in March, in the evening.', 'Записал: корпоратив, в марте, вечером.', 'سجّلت: حفل شركة، في مارس، في المساء.'], // a month whose season reads wrong is said as the month (chat 26.12)
  'הבנתי שהאירוע באביב או בסתיו, ביום.': ['Noted: the event in spring or autumn, during the day.', 'Записал: мероприятие, весной или осенью, днём.', 'سجّلت: المناسبة، في الربيع أو الخريف، في النهار.'] };
for (const [he, want] of Object.entries(cases)) ['en', 'ru', 'ar'].forEach((L, i) => assert.equal(trLine(he, L), want[i], `${L}: ${he}`));
// every kind the chat can name has a translation, so none of them leaves the whole line in Hebrew
const kinds = ['הברית', 'הבריתה', 'קריאת השם', 'פדיון הבן', 'החינה', 'מסיבת הגיוס', 'יום ההולדת', 'האירוח', 'בת המצווה', 'בר המצווה', 'האירוע', 'המימונה', 'מסיבת הרווקים', 'מסיבת הרווקות', 'הרמת הכוסית', 'החתונה', 'אירוע החברה', 'אירוע החג'];
const missing = kinds.filter((k) => !['en', 'ru', 'ar'].every((L) => { const t = trLine(`הבנתי ש${k} ב-3 בספטמבר, בערב.`, L); return t && !HE.test(t); }));
assert.deepEqual(missing, [], 'kinds still in Hebrew');
assert.equal(trLine('הבנתי שמשהו ב-3 בספטמבר, בערב.', 'en'), '', 'an unknown kind stays Hebrew whole (the leftover sweep marks it)');
console.log('ux-lang-walk: ok');
