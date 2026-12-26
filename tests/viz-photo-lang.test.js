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
  'אפשר לצלם שוב, או לבחור תמונה אחרת מהגלריה.', 'בתמונה הזאת לא רואים מספיק רצפה פנויה להעמיד עליה את הציוד', 'צלמו שוב כשהטלפון מוטה מעט למטה, כך שהרצפה ממלאת את החצי התחתון של התמונה. אפשר גם להמשיך בלי הדמיה, והרשימה לא משתנה.', 'בחרו תמונה שרואים בה יותר מהרצפה, כך שהיא ממלאת את החצי התחתון של התמונה. אפשר גם להמשיך בלי הדמיה, והרשימה לא משתנה.', 'צלמו את המקום של האירוע עצמו, כמו חצר, גינה או אולם, מרחוק ככל האפשר.', 'בחרו תמונה של המקום של האירוע עצמו, כמו חצר, גינה או אולם, שצולמה מרחוק.', 'התשובות שלכם שמורות.',
  'בתמונה רואים בעיקר אנשים, ולא את המקום', 'לא רואים בתמונה מקום לאירוע', 'צלמו שוב רק את האזור של האירוע, בלי אנשים ובלי סלפי, מרחוק ככל האפשר.',
  'בחרו תמונה שרואים בה רק את האזור של האירוע, בלי אנשים ובלי סלפי, מרחוק ככל האפשר.', 'צלמו שוב את כל השטח, מרחוק ומהפינה, בלי אנשים.', 'בחרו תמונה שרואים בה את כל השטח, מרחוק ומהפינה, בלי אנשים.', 'לצלם שוב', 'לבחור תמונה אחרת', 'להמשיך בלי הדמיה',
  'לנסות תמונה אחרת', 'פותחים את התמונה…', 'התמונה יצאה חשוכה, ואולי לא נראה בה את הרצפה.', 'אפשר להמשיך כך, או', 'לבחור תמונה מוארת יותר', 'לצלם שוב באור'];
let n = 0;
for (const h of lines) {
  assert.ok(TR[h] && TR[h].length === 3 && TR[h].every((x) => x && !/[\u0590-\u05FF]/.test(x)), `TR (en, ru, ar, no Hebrew): ${h}`);
  assert.ok(html.includes(h), `still on a screen as written: ${h}`); n++;
}
// the iPhone-format line shown as a toast (not on the photo screen) goes through tu() in its two parts, as the toast can't split it
assert.ok(html.includes("toast(tu(PHOTO_ERR.t)+'. '+tu(PHOTO_ERR.b),'warn')"), 'the iPhone-format toast translates its title and words');
// every other photo toast (shown when the customer is not on the photo screen) translates in full too (viz 24.12): a too small or
// too dark photo and a photo that didn't open go part by part, and each plain toast line has its translation, whole or sentence by sentence
const pick = html.slice(html.indexOf('async function pickFile('), html.indexOf('const SCAN_SLOW='));
assert.ok(pick.includes("toast(tu(bad.t)+'. '+tu(bad.b),'warn')"), 'a too small or too dark photo: title and words each translated');
assert.ok(!/toast\(bad\.t\+/.test(pick), 'never the joined Hebrew line, which has no translation of its own');
assert.equal(pick.split("toast(tu(PHOTO_ERR.t)+'. '+tu(PHOTO_ERR.b),'warn')").length - 1, 2, 'the iPhone line and the photo that did not open');
const whole = (t) => !!TR[t] || (() => { const p = (t.match(/[^.?!]+[.?!]*/g) || []).map((x) => x.trim()).filter(Boolean); return p.length > 1 && p.every((x) => TR[x]); })(); // as tuAll in index.html
const cam = html.slice(html.indexOf('function camCancel('), html.indexOf('\n', html.indexOf('function camCancel(')));
const lits = [...(pick + cam).matchAll(/toast\('([^']+)'/g)].map((m) => m[1]);
assert.ok(lits.length >= 2, 'the plain toast lines were found');
for (const l of lits) { assert.ok(whole(l), 'toast line translates: ' + l); n++; }
console.log(n + 4 + ' tests passed');
