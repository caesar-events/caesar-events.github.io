// Run: node tests/ux-second-event.test.js. A second event on the same phone (UX walk 24.12): "אירוע חדש" starts
// clean. The first event's picture trouble (an error, the failure count, a picture still being looked for) must not
// greet the second event, or one failed try would read as "it failed twice" and offer to go on without a picture.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const i = html.indexOf('const EV_FRESH='), j = html.indexOf("go('home')}", i);
assert.ok(i > 0 && j > i, 'resetAll found');
const src = html.slice(i, j + "go('home')}".length);
const VZ = { on: true, busy: false, img: 'data:old', id: 'v1', key: 'k1', sig: 's1', err: 'ההדמיה לא נוצרה הפעם.', code: 500, fails: 2 };
const S = { seating: 'lounge', lounge: 3, photo: null, lost: { id: 'v0', key: 'k0' }, vsig: 's1', vidKey: 'k1', jobKey: 'k1', made: true, order: { no: 'K-1' } };
let went = '';
const env = { VZ, S, CH: { a: [1], fin: true, key: 'x' }, CHAT_PEND: 1, dropEv() {}, fresh: () => ({}), go: s => { went = s }, URL: { revokeObjectURL() {} }, sessionStorage: { removeItem() {} } };
new Function('env', 'with(env){' + src + ';resetAll()}')(env);
assert.equal(went, 'home');
assert.equal(VZ.img, '', 'the old picture is gone');
assert.equal(VZ.err, '', 'no old picture error');
assert.equal(VZ.code, 0, 'no old error code (limit, photo, floor)');
assert.equal(VZ.fails, 0, 'the failure count starts again');
assert.equal(VZ.key + VZ.sig + VZ.id, '', 'nothing ties the next picture to the old one');
assert.ok(VZ.on, 'the picture service itself stays on');
assert.equal(S.lost, '', 'the old event\'s missing picture is not looked for');
assert.equal(S.vsig + S.vidKey + S.jobKey, '', 'old picture keys dropped');
assert.equal(S.order, null);
assert.equal(S.seating, '', 'only sofas from the last event does not carry over (code on #1157)'); assert.equal(S.lounge, undefined, 'nor its lounge count');
console.log('ux-second-event: ok');
