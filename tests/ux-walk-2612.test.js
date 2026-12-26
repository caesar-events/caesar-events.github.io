// Run: node tests/ux-walk-2612.test.js   (no dependencies)
// UX walk 26.12 on the frozen version, five customers:
// - an April wedding outdoors heard "בחוץ בחורף": the engine's winter is November to April, so the line says the cooler months, as the list does
// - two out-of-catalog topics in one message read as if the first one was not passed on: each says it went to the rep
// - a memorial got "a lounge corner by the bar, or poufs for the kids" as ideas
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const chat = fs.readFileSync(path.join(__dirname, '..', 'chat', 'chat.js'), 'utf8'), lang = fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8');
const rules = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'engine', 'rules.json'), 'utf8'));
assert.ok(chat.includes("const HEAT='בחוץ בחודשים הקרירים: נוסיף פטריות חימום.';"));
assert.ok(!/בחוץ בחורף: נוסיף/.test(chat + lang), 'no "winter" heaters line left');
assert.ok((rules.season_by_month.winter || []).includes(4), 'April counts as winter for the heaters, which is why the line says the cooler months');
assert.ok(chat.includes("${k===last?why:why?OUT_TAIL:''}"), 'every out-of-catalog topic says it went to the rep, unless the reply already says so');
assert.ok(chat.includes("if(MOURN.test(ansOf('kind')))return ['שולחן אבירים ארוך במרכז','כיסאות נוחים לאורחים מבוגרים'];"));
for (const s of ['בחוץ בחודשים הקרירים: נוסיף פטריות חימום.', 'כיסאות נוחים לאורחים מבוגרים', 'רוצים להוסיף משהו במילים שלכם? למשל: שולחן אבירים ארוך במרכז, או כיסאות נוחים לאורחים מבוגרים.'])
  assert.ok(new RegExp("'" + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "':\\['[^']+','[^']+','[^']+'\\]").test(lang), 'en, ru, ar for: ' + s);
console.log('ok UX walk 26.12: cooler-months heaters line, each outside topic goes to the rep, memorial ideas');
