// Run: node tests/viz-photo-lang.test.js   (no dependencies)
// The photo and guests screens follow the picked language (#658): their picture lines (a photo too small or too dark, an
// iPhone-format photo, a photo that didn't open, no free floor, the dark-photo note) are looked up by the screen sweep, so
// each one needs English, Russian and Arabic, and each must still be on a screen as written (viz 21.12).
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(__dirname + `/../chat/${f}.js`, 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx);
const lines = ['התמונה קטנה מדי', 'רואים בה מעט מדי פרטים. אפשר לצלם שוב, או לבחור מהגלריה את התמונה המקורית ולא עותק מוקטן.', 'התמונה חשוכה מדי',
  'קשה לראות בה את המקום. אפשר לצלם שוב באור יום או כשהאור דולק.', 'התמונה לא נפתחה בדפדפן הזה',
  'זו תמונה בפורמט של אייפון. אפשר לצלם את המקום ישר מכאן, או לצלם מסך של התמונה ולבחור את תמונת המסך.', 'התמונה לא נפתחה', 'אפשר לבחור תמונה אחרת.',
  'אפשר לצלם שוב, או לבחור תמונה אחרת מהגלריה.', 'לא מצאנו רצפה פנויה בתמונה', 'נסו תמונה רחבה יותר של המקום, מגובה העיניים.', 'התשובות שלכם שמורות.',
  'לנסות תמונה אחרת', 'פותחים את התמונה…', 'התמונה יצאה חשוכה, ואולי לא נראה בה את הרצפה.', 'אפשר להמשיך כך, או', 'לבחור תמונה מוארת יותר', 'לצלם שוב באור'];
let n = 0;
for (const h of lines) {
  assert.ok(TR[h] && TR[h].length === 3 && TR[h].every((x) => x && !/[\u0590-\u05FF]/.test(x)), `TR (en, ru, ar, no Hebrew): ${h}`);
  assert.ok(html.includes(h), `still on a screen as written: ${h}`); n++;
}
// the iPhone-format line shown as a toast (not on the photo screen) goes through tu() in its two parts, as the toast can't split it
assert.ok(html.includes("toast(tu(PHOTO_ERR.t)+'. '+tu(PHOTO_ERR.b),'warn')"), 'the iPhone-format toast translates its title and words');
console.log(n + 1 + ' tests passed');
