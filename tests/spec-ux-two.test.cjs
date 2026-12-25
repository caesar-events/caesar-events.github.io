// Run: node tests/spec-ux-two.test.cjs
// Two points from the UX walk at 375 px (25.12, caesar/sprint-25-12/ux-ten.md):
// 1. the line under "מה שהוספנו בשבילכם" explains the "לאישורכם" mark only when an item on the list carries it
// 2. in Russian and English the tableware set's pieces after the first are in lower case, as inside a sentence
const assert = require('assert/strict'), vm = require('vm'), fs = require('fs'), path = require('path');
const S = require('../spec/spec.js');
const MARK = 'פריט שמסומן "לאישורכם"';
const line = (id, origin, extra = {}) => ({ id, qty: 2, group: 'service', name: id, origin, reason: '', ...extra });
const mk = (lines) => S.fromEngine({ lines }, { guests: 20, picked: lines.filter((l) => l.origin === 'picked').map((l) => l.id) });
const row = () => '<i></i>';
const none = S.listHTML(mk([line('tb', 'picked'), line('bin', 'auto')]), row);
assert.ok(none.includes('לפי מספר האורחים וסוג האירוע. אפשר לבקש מהנציג להוריד או לשנות כל פריט.') && !none.includes(MARK), 'no marked item: no word on the mark');
const one = S.listHTML(mk([line('tb', 'picked'), line('bin', 'auto', { optional: true })]), row);
assert.ok(one.includes(MARK), 'a marked item: the line explains the mark');
console.log('ok the "לאישורכם" line only with a marked item');

const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'chat', f + '.js'), 'utf8'), ctx);
const uiLine = vm.runInContext('uiLine', ctx);
const he = 'צלחת לבנה 96, מזלג 64, סכין 32';
const ru = uiLine(he, 'ru'), en = uiLine(he, 'en'), ar = uiLine(he, 'ar');
for (const [L, t] of [['ru', ru], ['en', en]]) {
  assert.ok(t && t !== he, `${L}: the set line is translated`);
  const parts = t.split(', ');
  assert.ok(parts.length === 3 && parts.slice(1).every((p) => p[0] === p[0].toLowerCase()), `${L}: lower case after the first: ${t}`);
  assert.ok(parts[0][0] === parts[0][0].toUpperCase(), `${L}: the first piece keeps its capital: ${t}`);
}
assert.ok(ar && ar !== he && ar.includes('، '), 'Arabic keeps its own comma');
console.log('ok the tableware set reads as one line: ' + ru);
