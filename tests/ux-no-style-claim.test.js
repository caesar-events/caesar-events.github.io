// Run: node tests/ux-no-style-claim.test.js. The chat asks no style question (Noam 21.12: no furniture style in the
// pre-chat), so nothing the customer reads may say they chose a style: a piece added for the look reads "לפי סגנון
// האירוע", in all four languages (UX residue sweep 24.12).
const fs = require('fs'), assert = require('assert/strict'), R = __dirname + '/../';
const files = ['engine/engine.js', 'supabase/functions/api/engine/engine.js', 'ui/catalog.js', 'supabase/functions/api/lines.ts', 'chat/lang.js', 'supabase/functions/advise/index.ts', 'index.html', 'spec/spec.js'];
const CLAIM = /הסגנון שבחרתם|ולסגנון שבחרתם|style you (?:picked|chose)|выбранн\S* (?:вами )?стил|الأسلوب الذي اخترتم/;
for (const f of files) {
  const lines = fs.readFileSync(R + f, 'utf8').split('\n').filter((l) => !/^\s*\/\//.test(l)).map((l) => l.replace(/\/\/ .*$/, ''));
  const bad = lines.filter((l) => CLAIM.test(l));
  assert.equal(bad.length, 0, `${f}: a customer line still says they chose a style: ${bad.map((l) => l.trim().slice(0, 80)).join(' | ')}`);
}
const lang = fs.readFileSync(R + 'chat/lang.js', 'utf8');
assert.ok(lang.includes("'לפי סגנון האירוע':['To suit the style of the event','Под стиль мероприятия','بما يناسب أسلوب المناسبة']"));
assert.ok(lang.includes("'מפה לכל שולחן, לפי סגנון האירוע':['A tablecloth for every table, to suit the style of the event',"));
const eng = fs.readFileSync(R + 'engine/engine.js', 'utf8');
assert.ok(eng.includes("'לפי סגנון האירוע', 'want'") && eng.includes("'מפה לכל שולחן, לפי סגנון האירוע'"), 'the engine writes the new reason');
// the result's place line names no style either, since the customer never picked one (UX walk 25.12: "· סגנון לבן")
const html = fs.readFileSync(R + 'index.html', 'utf8');
assert.ok(!html.includes("tu('סגנון '+STYLES[styleOf()].n)"), 'no "סגנון X" on the result screen');
console.log('ux-no-style-claim: ok');
