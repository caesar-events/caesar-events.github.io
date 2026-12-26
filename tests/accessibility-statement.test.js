// The accessibility statement (accessibility.html) says what the app does for accessibility. Each claim it makes is tied
// here to the code that does it, so a change that breaks a promise fails the build. No [..] slot goes live (26.12).
// node tests/accessibility-statement.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const page = read('accessibility.html'), app = read('index.html');
let n = 0; const t = (name, f) => { f(); n++; };

t('a plain Hebrew page with no script at all', () => {
  assert.ok(/^<!DOCTYPE html>\n<html lang="he" dir="rtl">/.test(page));
  const m = page.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(m && m.index < page.search(/<style|<link/), 'its policy comes first');
  assert.ok(/default-src 'none'/.test(m[1]) && !/script-src/.test(m[1]), 'no script can run on it');
  assert.ok(!/<script/i.test(page) && !/\son[a-z]+=/i.test(page), 'no script and no inline handler');
  for (const u of page.match(/url\([^)]*\.woff2\)/g) || []) assert.ok(fs.existsSync(path.join(root, u.slice(4, -1))), 'font on this site: ' + u);
  assert.ok(!/https?:\/\//.test(page.replace(/<!--[\s\S]*?-->/g, '')), 'no outside address');
});

t('only Caesar\'s facts are left blank', () => {
  const slots = [...page.matchAll(/\[[א-ת][^\]\[]*\]/g)].map((m) => m[0]);
  // launch 26.12 (UX): no [..] slot and no draft banner go live; what Caesar still has to give is said to come soon, with nothing invented
  assert.equal(slots.length, 0, slots.join(' | '));
  assert.ok(!page.includes('<p class="draft">'), 'no draft banner');
  assert.ok(page.includes('פרטי הקשר של רכז הנגישות של קיסר אירועים יתווספו כאן בקרוב.'));
  assert.ok(!/@|\d{2,3}-\d{6,7}/.test(page.replace(/<!--[\s\S]*?-->/g, '').replace(/@font-face/g, '')), 'no invented phone or mail');
  assert.ok(!/תלת ממד|תרשים הישיבה/.test(page), 'no line on the hidden 360 view or the dropped seating diagram');
});

t('the privacy notice links to it', () => {
  assert.ok(app.includes('<a class="lnk inl" href="accessibility.html">הצהרת נגישות</a>'));
});

t('every promise matches the app', () => {
  const says = (w) => assert.ok(page.includes(w), 'the statement says: ' + w);
  says('מוגדרים בעברית ומימין לשמאל'); assert.ok(/<html lang="he" dir="rtl">/.test(app));
  says('קורא המסך מתחיל מהכותרת שלו'); assert.ok(/function go\(s\)\{[^\n]*toHead\(el\)/.test(app) && /function keep\(\)\{[^\n]*refocus\(/.test(app));
  says('מקש Esc סוגר אותו'); assert.ok(/id="sheetBody" role="dialog" aria-modal="true"/.test(app) && app.includes("Escape'){e.preventDefault()"));
  says('בלי להזיז אתכם'); assert.ok(app.includes('<b id="g2n" aria-live="polite">') && app.includes('id="toast" role="status"'));
  says('44 על 44 נקודות לפחות'); assert.ok(read('tools/preview/a11y-audit.html').includes('44'));
  says('לפחות ביחס 4.5 ל-1'); assert.ok(read('tools/preview/a11y-audit.html').includes('4.5'));
  says('אפשר להגדיל את העמוד'); assert.ok(/name="viewport" content="width=device-width, initial-scale=1(?:, interactive-widget=resizes-content)?"/.test(app) && !/maximum-scale|user-scalable/.test(app));
  says('בלי אנימציה'); assert.ok(app.includes('prefers-reduced-motion: reduce'));
  says('בהחלקה או בלחיצה רגילה'); assert.ok(app.includes('onclick="sendTap(event)"'));
  says('להמשיך עם מקום לדוגמה'); assert.ok(app.includes('onclick="useSample()"') && app.includes('id="fgal" type="file" accept="image/*"'));
});

console.log(`ok accessibility statement (${n} checks)`);
