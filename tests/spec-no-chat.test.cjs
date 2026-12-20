// Run: node tests/spec-no-chat.test.cjs
// The order screen builds the spec with specNow(). The chat's words (when, where, food) come from eventFacts() in chat/chat.js.
// If chat.js has not loaded (a slow or blocked script), specNow must still build the spec, or the order screen cannot open.
const assert = require('assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const a = html.indexOf('function specNow(o){'), b = html.indexOf('\n}\n', a);
assert.ok(a >= 0 && b > a, 'specNow not found in index.html');
const src = html.slice(a, b + 3);
const globals = ['window', 'S', 'SEATS', 'nameOf', 'P', 'AREAS', 'VZ', 'vizShown', 'noteOut', 'lines', 'roomIds', 'engineOut', 'NOTE_MAX', 'SOFT_NOTE'];
const make = (extra) => new Function(...globals, "const UID=()=>'he';" + (extra || '') + src + '\nreturn specNow;');
// UID (the screens' language, in index.html itself, not chat.js) is 'he' here: the spec carries lang:'he'
const S = { guests: 40, layout: 'rows', addr: ' רחוב הים 1 ', area: 'sharon', date: '2027-01-21', style: 'בוהו', pick: { table: 'tb-oak', chair: 'ch-byron' }, add: {}, col: {}, event: { kind_name: 'יום הולדת', time: 'evening', season: 'winter' } };
const args = [{}, S, 8, (id) => id, {}, { sharon: ['השרון'] }, {}, () => false, () => '', () => [{ id: 'tb-oak', q: 5 }], () => [], () => null, 300, ''];
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
t('no chat.js: specNow still builds the spec, without the chat\'s words', () => {
  const sp = make()(...args)();
  assert.equal(sp.guests, 40); assert.equal(sp.dateText, '21.1.2027'); assert.equal(sp.address, 'רחוב הים 1'); assert.equal(sp.areaName, 'השרון');
  assert.equal(sp.whenText, undefined);
  assert.deepEqual(sp.lines, [{ id: 'tb-oak', q: 5 }]);
});
t('with chat.js: the chat\'s words are on the spec as before', () => {
  const sp = make("function eventFacts(e){return{whenText:'בחורף, בערב',placeText:'בחוץ',foodText:''}}\n")(...args)();
  assert.equal(sp.whenText, 'בחורף, בערב'); assert.equal(sp.placeText, 'בחוץ');
});
console.log(`spec without chat: ${n} tests passed`);
