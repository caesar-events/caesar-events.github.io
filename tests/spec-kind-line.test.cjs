// The spec screen's line under "what we added" (night 27.12, as #911 did on the result screen): it names the kind of event
// only when the chat matched one (spec.eventType); an unmatched kind reads "by the number of guests". Same in the four languages.
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const S = require('../spec/spec.js');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'chat', f + '.js'), 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx);
const lines = [{ id: 'chair', name: 'כיסא', q: 30, origin: 'picked', group: 'seating' }, { id: 'bin', name: 'פח', q: 6, origin: 'auto', group: 'service' }];
const row = (l) => `<i>${l.name}</i>`;
S.setLang(null);
const known = S.listHTML({ lines, eventType: 'חתונה' }, row), unknown = S.listHTML({ lines, eventType: '' }, row);
assert.ok(known.includes('לפי מספר האורחים וסוג האירוע.'), 'a matched kind is named');
assert.ok(unknown.includes('לפי מספר האורחים. אפשר לבקש') && !unknown.includes('סוג האירוע'), 'no kind, no "kind of event"');
const opt = S.listHTML({ lines: [lines[0], { ...lines[1], optional: true }], eventType: '' }, row);
assert.ok(opt.includes('לפי מספר האורחים. פריט שמסומן "לאישורכם"'), 'with an item for approval');
for (const [k, i] of [['en', 0], ['ru', 1], ['ar', 2]]) {
  S.setLang((t) => (TR[t] && TR[t][i]) || t);
  for (const sp of [{ lines, eventType: '' }, { lines: [lines[0], { ...lines[1], optional: true }], eventType: '' }]) assert.ok(!/[א-ת]/.test(S.listHTML(sp, () => '').replace(/<[^>]+>/g, '')), k + ': translated');
}
S.setLang(null);
console.log('ok spec-kind-line');
