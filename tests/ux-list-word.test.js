// Run: node tests/ux-list-word.test.js
// One word for one thing (coordinator 28.12, docs/ux-glossary.md): what the customer picks and changes before sending is
// "הרשימה"; from the button that leads to the sending screen ("להמשיך למפרט") on, it is "המפרט". en/ru/ar say "list" all along.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8'), lang = fs.readFileSync('chat/lang.js', 'utf8'), gl = fs.readFileSync('docs/ux-glossary.md', 'utf8');
// the event screen: the bar at the bottom, the note on what was added, the undo line and the picture's note say "הרשימה"
for (const s of ["tu(k===1?'פריט ברשימה':'פריטים ברשימה')", 'ברשימה יש עוד פריט אחד שהוספנו', "tu('הסרנו מהרשימה:')", 'הרשימה כוללת את כל הציוד'])
  assert.ok(html.includes(s), 'event screen: ' + s);
for (const s of ['במפרט יש עוד', "'פריטים במפרט'", "'פריט במפרט'", 'הסרנו מהמפרט', 'המפרט כולל את כל הציוד'])
  assert.ok(!html.includes(s) && !lang.includes(s), 'old word on the event screen: ' + s);
for (const k of ["'פריט ברשימה':[", "'פריטים ברשימה':[", "'הסרנו מהרשימה:':['Removed from the list:'"]) assert.ok(lang.includes(k), 'en/ru/ar: ' + k);
// from the sending step on it stays "המפרט"
for (const s of ['להמשיך למפרט', 'המפרט שלכם', 'המפרט נשלח']) assert.ok(html.includes(s), 'sending step: ' + s);
assert.ok(gl.includes('**הרשימה**') && gl.includes('איפה עוברים מ"רשימה" ל"מפרט"'), 'the glossary says where the word changes');
console.log('ok the list is "הרשימה" until the sending step');
