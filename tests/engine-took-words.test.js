// (29.12, release 16, UX) a piece the customer took from the offer row reads "הוספתם בעצמכם. " and then the rule's own reason:
// one full stop, no doubled colon, in all four languages.
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const R = path.join(__dirname, '..'), E = require(path.join(R, 'engine', 'engine.js'));
E.use(require(path.join(R, 'engine', 'rules.json')), require(path.join(R, 'engine', 'catalog.json')));
const c = vm.createContext({}); for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(path.join(R, 'chat', f + '.js'), 'utf8'), c);
const uiReason = vm.runInContext('uiReason', c);
const r = E.compute({ guests: 60, table: 'tb-oak', chair: 'ch-nap', off: [], want: [], mine: ['heater'], date: '2027-04-20', event: { kind: 'family', setting: 'outdoor', time: 'day', food: 'buffet' } });
const why = r.lines.find(l => l.id === 'heater').reason;
assert.equal(why, 'הוספתם בעצמכם. אירוע בחוץ בחודשים הקרירים: פטריית חימום לכל 5 אורחים');
assert.equal((why.match(/:/g) || []).length, 1, 'one colon');
const want = ['You added this yourself. ', 'Вы добавили это сами. ', 'أضفتم هذا بأنفسكم. '];
for (let i = 0; i < 3; i++) {
  const t = uiReason(why, i);
  assert.ok(t && t.startsWith(want[i]), i + ': ' + t);
  assert.equal(t.slice(want[i].length), uiReason(why.slice('הוספתם בעצמכם. '.length), i), 'then the rule\'s reason as it reads alone');
  assert.ok(!/[\u0590-\u05FF]/.test(t), 'no Hebrew left: ' + t);
}
const u = E.compute({ guests: 60, table: 'tb-oak', chair: 'ch-nap', off: [], want: ['umb'], mine: ['umb'], date: '2027-07-10', event: { kind: 'wedding', setting: 'outdoor', time: 'day', food: 'buffet', guessed: ['setting'] } }).lines.find(l => l.id === 'umb');
assert.ok(uiReason(u.reason, 0).startsWith('You added this yourself. '), u.reason);
// (release 16, code + spec) the guessed-place note names only what is still offered, and keeps its start for the rep mail's filter
const g = (o, ev) => E.compute({ guests: 60, table: 'tb-oak', chair: 'ch-nap', off: [], want: [], mine: [], ...o, event: { kind: 'wedding', setting: 'outdoor', food: 'buffet', time: 'day', guessed: ['setting'], ...ev } }).assumptions.filter(a => a.startsWith('לא נשאל אם האירוע בפנים או בחוץ'));
assert.deepEqual(g({ date: '2027-01-10' }), ['לא נשאל אם האירוע בפנים או בחוץ, לכן לא נוספו פטריות חימום.'], 'winter: heaters only');
assert.deepEqual(g({ date: '2027-07-10' }), ['לא נשאל אם האירוע בפנים או בחוץ, לכן לא נוספו שמשיות.'], 'summer: umbrellas only');
assert.deepEqual(g({ date: '2027-01-10', mine: ['heater'] }), [], 'the heater taken: nothing left to name');
assert.deepEqual(g({ date: '2027-07-10', off: ['umb'] }), [], 'umbrellas taken off: nothing is offered');
assert.deepEqual(g({ date: '2027-04-10', time: 'day' }, { guessed: [] }), [], 'an edge-month offer has its own note, not this one');
console.log('engine-took-words: ok');
