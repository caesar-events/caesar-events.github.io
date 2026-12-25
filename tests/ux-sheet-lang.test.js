// Run: node tests/ux-sheet-lang.test.js. UX walk 25.12 (English, Arabic at 375): on the list screen the guests sheet
// ("כמה אורחים?", "סיימתי") and the start-over sheet stayed in Hebrew. Both now run the same language sweep as the other sheets.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
const body = (name) => { const i = html.indexOf('function ' + name + '('); assert.ok(i > 0, name); return html.slice(i, html.indexOf('\nfunction ', i + 10)); };
for (const f of ['openGuests', 'askReset']) assert.ok(body(f).includes("uiSweep($('sheetBody'),1)"), f + ' sweeps its sheet');
for (const k of ['כמה אורחים?', 'סיימתי', 'אורח אחד פחות', 'אורח אחד יותר', 'מספר אורחים', 'להתחיל מחדש?', 'האירוע שבניתם יימחק.', 'כן, מהתחלה', 'ביטול'])
  assert.ok(lang.includes("'" + k + "':['"), 'en/ru/ar for ' + k);
console.log('ux-sheet-lang: ok');
