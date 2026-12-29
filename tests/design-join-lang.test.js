// Run: node tests/design-join-lang.test.js   (no dependencies)
// UI design 26.12, seen on the live site: in English, Russian and Arabic the sign-up line stayed Hebrew, because the live
// "נשלח לכם קוד קצר למייל." was glued to the sentence before it, and the screen's translator looks up one text node as a whole.
// The code line sits in its own <span>, so each sentence is its own node, and both are in chat/lang.js.
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const html = (fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8') + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */), lang = fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8');
assert.ok(html.includes("' <span>נשלח לכם קוד קצר למייל.</span>'") && html.includes("' <span>מייל או טלפון אחרים יקבלו קוד קצר למייל.</span>'"), 'the code line is its own text node');
assert.ok(!html.includes("${LIVE?' נשלח לכם קוד קצר למייל.':''}"), 'not glued to the sentence before it');
for (const s of ['נשלח לכם קוד קצר למייל.', 'מיד אחר כך ממשיכים לשאלות על האירוע. המפרט יגיע למייל, ונציג של קיסר אירועים יחזור אליכם בטלפון.', 'מיד אחר כך רואים את הרשימה. המפרט יגיע למייל, ונציג של קיסר אירועים יחזור אליכם בטלפון.', 'מייל וטלפון, פעם אחת. המפרט יגיע למייל, ונציג של קיסר אירועים יחזור אליכם בטלפון. התמונה ומספר האורחים מחכים לכם.', 'כדי לשלוח את המפרט צריך מייל וטלפון. כל מה שבחרתם שמור.'])
  assert.ok(lang.includes("'" + s + "':["), 'en, ru, ar for: ' + s);
console.log('ok sign-up line: the code sentence is its own node, every sentence has its en, ru, ar');
