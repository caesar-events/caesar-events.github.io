// Run: node tests/chat-wish-size.test.js. UX cross-check 27.12: "שיהיה אלגנטי, ובר גדול" was answered "בר גדול: נכנס לרשימה."
// while the spec held the usual 3 bars for 50 guests. A piece that is in by the usual count is still in, but a bigger size or
// more of it is the representative's to settle, and the line says so in all four languages.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { run } = require('../tools/chat-harness.js');
const plain = a => JSON.parse(JSON.stringify((a || []).map(x => String(x && x.t || x).replace(/<[^>]+>/g, ''))));
const say = (note, lines, x = {}) => { const c = run('?live=1&chat=script', () => null).ctx; c.window = { CaesarSpec: {} }; c.specNow = () => ({ lines });
  Object.assign(c.S, { note, pick: { chair: 'ch-byron', table: 'tb-oak', x }, event: { setting: 'outdoor' } }); return plain(vm.runInContext('wishReplies()', c)) };
const bars = [{ id: 'bar', qty: 3 }], hi = [{ id: 'hibar', qty: 2 }];
assert.deepEqual(say('בר משקאות גדול', bars), ['בר משקאות גדול: נכנס לרשימה, ואת הגודל העברתי לנציג.'], 'a bigger bar: the size goes to the representative');
assert.deepEqual(say('עוד שולחנות בר גבוהים', hi, { hibar: true }), ['שולחנות בר גבוהים: נכנס לרשימה, ואת הכמות העברתי לנציג.'], '"עוד" is dropped from the part, but the extra ones still go to the representative');
assert.deepEqual(say('need 2 bars', [{ id: 'bar', qty: 2 }]), ['need 2 bars: נכנס לרשימה.'], 'a plain ask keeps the plain line');
assert.deepEqual(say('a bigger drinks bar', bars), ['a bigger drinks bar: נכנס לרשימה, ואת הגודל העברתי לנציג.'], 'English');
assert.deepEqual(say('больше барных столов', hi, { hibar: true }), ['больше барных столов: נכנס לרשימה, ואת הכמות העברתי לנציג.'], 'Russian "больше" is more');
assert.deepEqual(say('طاولات بار أكثر', hi, { hibar: true }), ['طاولات بار أكثر: נכנס לרשימה, ואת הכמות העברתי לנציג.'], 'Arabic "أكثر" is more');
// what the customer sees: the line keeps its tick, and the words are translated
const chat = require('node:fs').readFileSync('chat/chat.js', 'utf8');
assert.ok(chat.includes("נכנס לרשימה(?:\\.|, ואת ה(?:כמות|גודל) העברתי לנציג\\.)"), 'the bubble reads the new line as "in the spec" (✓ style)');
const lang = require('node:fs').readFileSync('chat/lang.js', 'utf8');
for (const k of ['נכנס לרשימה, ואת הכמות העברתי לנציג.', 'נכנס לרשימה, ואת הגודל העברתי לנציג.']) assert.ok(lang.includes(`'${k}':['`), 'translated: ' + k);
console.log('chat-wish-size: ok');
