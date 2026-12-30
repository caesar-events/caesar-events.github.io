// Run: node tests/guests-keep.test.js   (no dependencies)
// The customer's own guest count always stands (coordinator 13.12, UX edge flows #1). The space read from the photo only limits
// the drawing; over it the customer reads the room line and the tables and chairs carry the rep's room note. With no reading at
// all (the demo with the customer's own photo, a failed config fetch) nothing is limited and no "נכנסים עד" is shown.
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
globalThis.tu = globalThis.tu || ((s) => s); // tu(): the line in the chat's language (tests/viz-lang.test.js); these tests read Hebrew
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const line = re => { const m = html.match(re); assert.ok(m, 'not found in index.html: ' + re); return m[0]; };
const cut = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, a); return html.slice(i, html.indexOf(b, i)); };
const SPEC = require('../spec/spec.js');
let n = 0; const tests = [];
const t = (name, f) => tests.push([name, f]);

const parts = [line(/const cap=\(\)=>.*;/), line(/const room=\(\)=>.*;/), line(/const overRoom=\(\)=>.*;/), cut('const M2_GUEST=', 'const noFloorG='),  line(/const ROOM_LINE=\(\)=>.*;/),
  line(/const clampG=n=>.*;/), line(/const fits=k=>.*;/), line(/const roomIds=ids=>.*;/), cut('const SCAN_SLOW=', '\n// The furniture pictures'),
  line(/function seatRecount\(\)\{.*\}/), line(/function setGuests\(d\)\{.*\}/)].join('\n');
function app(o = {}) {
  const S = Object.assign({ scr: 'photo', busy: false, advised: true, hinted: true, made: false, guests: 30, photo: 'blob:x', plan: null, layout: '', mv: {},
    pick: { table: 'tb-oak', chair: 'ch-byron', x: {} } }, o.S || {});
  const toasts = [];
  const f = new Function('S', 'VZ', 'MAXG', 'MING', 'TIGHT', 'SAMPLE', 'EXTRAS', 'photoPlan', 'toast', 'go', 'document', 'matchMedia', '$', 'setTimeout',
    'clearTimeout', 'ANN', 'warmShot', 'realistic', 'render', 'totals', 'keep', 'describe',
    'const tu=s=>s;const plan=()=>S.photo?S.plan:SAMPLE;\n' + parts + '\nreturn{cap,room,overRoom,ROOM_LINE,clampG,roomIds,analyze,setGuests};');
  const api = f(S, { on: !!o.viz }, 100, 10, !!o.tight, o.sample || null, ['sofa', 'hibar', 'bar'], async () => (o.reading === undefined ? null : o.reading),
    m => toasts.push(m), () => {}, { querySelectorAll: () => [] }, () => ({ matches: true }), () => null, fn => { Promise.resolve().then(fn); return 0; },
    () => {}, { clear() {} }, () => {}, () => {}, () => {}, () => ({ total: 0 }), () => {}, () => '');
  return Object.assign(api, { S, toasts });
}

t('the false "נכנסים עד" line is gone from the site', () => {
  assert.ok(!html.includes('נכנסים עד'), 'no "נכנסים עד" anywhere in index.html');
  assert.ok(!/FALLBACK_MAX/.test(html), 'no made-up 64-guest limit');
});

t('no reading (demo with the customer\'s photo, or a failed config fetch): 80 guests stay 80, nothing shown, nothing marked', async () => {
  const a = app({ S: { guests: 80 }, reading: null });
  await a.analyze();
  assert.equal(a.S.guests, 80); assert.equal(a.room(), 0); assert.equal(a.overRoom(), false);
  assert.deepEqual(a.toasts, []);
  assert.deepEqual(a.roomIds(['tb-oak', 'ch-byron']), []);
  assert.equal(a.cap(), 100, 'the counter goes up to 100');
});

t('a real small reading: the count stays, the customer reads the room line, tables and chairs carry the rep\'s note', async () => {
  const a = app({ S: { guests: 60 }, reading: { usable: true, cap: 40 } });
  await a.analyze();
  assert.equal(a.S.guests, 60, 'never cut to the space');
  assert.equal(a.room(), 40); assert.equal(a.overRoom(), true);
  assert.deepEqual(a.toasts, [SPEC.ROOM_NOTE], 'the same words as the spec');
  assert.deepEqual(a.roomIds(['tb-oak', 'ch-byron', 'bin']), ['tb-oak', 'ch-byron']);
  a.S.layout = 'bar'; assert.deepEqual(a.roomIds(['hibar', 'bin']), ['hibar'], 'bar layout: the bar-height tables');
});

t('within the space nothing is shown or marked', async () => {
  const a = app({ S: { guests: 30 }, reading: { usable: true, cap: 40 } });
  await a.analyze();
  assert.equal(a.overRoom(), false); assert.deepEqual(a.toasts, []); assert.deepEqual(a.roomIds(['tb-oak', 'ch-byron']), []);
});

t('going over the space later says so once, and the count is not held back', async () => {
  const a = app({ S: { guests: 38 }, reading: { usable: true, cap: 40 } });
  await a.analyze();
  a.setGuests(5); assert.equal(a.S.guests, 43); assert.deepEqual(a.toasts, [SPEC.ROOM_NOTE]);
  a.setGuests(5); assert.equal(a.S.guests, 48); assert.equal(a.toasts.length, 1, 'once while over');
  a.setGuests(-20); a.setGuests(20); assert.equal(a.toasts.length, 2, 'again after coming back under');
});

t('the sample place: no limit unless the tight demo is on, and its own words', async () => {
  const sample = { cap: 30, rows: [] };
  const a = app({ S: { guests: 70, photo: null, sample: true }, sample });
  await a.analyze();
  assert.equal(a.S.guests, 70); assert.equal(a.room(), 0); assert.deepEqual(a.toasts, []);
  const b = app({ S: { guests: 70, photo: null, sample: true }, sample, tight: true });
  await b.analyze();
  assert.equal(b.S.guests, 70); assert.deepEqual(b.toasts, [SPEC.ROOM_NOTE_SAMPLE]);
});

t('the realistic picture mode never limits', async () => {
  const a = app({ S: { guests: 90 }, reading: { usable: true, cap: 40 }, viz: true });
  await a.analyze();
  assert.equal(a.S.guests, 90); assert.equal(a.room(), 0); assert.deepEqual(a.toasts, []);
});

t('the drawing with no reading and more than 8 tables draws 8 and does not break', () => {
  const src = cut('function slots(nT,front=0){', '\nconst SHADOW=');
  const slots = new Function('plan', 'LAYOUT', 'ROWS', src + '\nreturn slots;')(() => null, eval('(' + line(/const LAYOUT=\{[^}]*\}/).slice(13) + ')'), eval(line(/const ROWS=\[.*\];/).slice(11, -1)));
  assert.equal(slots(10).length, 8); assert.equal(slots(5).length, 5);
});

t('the screen head still says what the space fits when it was read', () => {
  assert.ok(html.includes('יש מקום ל־${MAXG} אורחים ויותר') && html.includes('יש מקום לעד ${pl.cap} אורחים'));
});

(async () => {
  for (const [name, f] of tests) { await f(); n++; console.log('ok', name); }
  console.log(`all ${n} guests-keep tests passed`);
})().catch(e => { console.error(e); process.exit(1); });
