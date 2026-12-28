// Run: node tests/viz-once.test.js   (no dependencies, no network, nothing paid)
// The wait for a picture, run through the page's own realistic() and recover() with a made-up picture server (viz 24.12):
// - a double tap, or a tap while the phone is still looking for a picture that didn't arrive in time, asks the server once;
// - after a failure, "לנסות שוב" asks once more, and never by itself;
// - the phone stopping to wait (a timeout, a locked screen) looks for the picture instead of asking for a new one, so the day's
//   count is not used twice (the server gives the slot back for a picture Google never made: tests/viz-slot-back.test.mts);
// - the daily limit and the switched-off pictures end the wait with their own message, with no new try by itself;
// - a new photo after a picture makes a new picture of the new place, never an edit of the old one.
// The way on to the spec in each of these is checked on three phones by tools/e2e/viz-errors.mjs.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const grab = (re, what) => { const m = html.match(re); assert.ok(m, what + ' not found'); return m[0]; };
const src = grab(/^const PIC_RE=.*$/m, 'PIC_RE') + '\n' + grab(/const LOST_MSG=[^\n]*\n/, 'LOST_MSG') + grab(/const VIZ_PAUSED=[^\n]*\n/, 'VIZ_PAUSED')
  + grab(/async function realistic\(again\)\{[\s\S]*?\n\}\n/, 'realistic()') + grab(/function vizFails\(\)\{[^\n]*\n/, 'vizFails()')
  + grab(/async function recover\(id,key,tries,how\)\{[\s\S]*?\n\}\n/, 'recover()');
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };
const PIC = 'data:image/jpeg;base64,' + 'A'.repeat(400);

// server: what each POST to the picture server answers, in order ({status, body} | 'timeout' | 'hang'); pulls: what each look for a stored picture gets
function page({ server = [], pulls = [], S = {}, VZ = {} } = {}) {
  const e = { posts: 0, looks: 0, toasts: [], S: { scr: 'result', job: '', lost: '', pick: {}, guests: 40, layout: 'rows', ...S }, VZ: { busy: false, img: '', key: '', id: '', fails: 0, ...VZ } };
  let release; e.hold = new Promise((r) => { release = r; }); e.release = () => release();
  e.bodies = [];
  const fetch = async (_u, init) => {
    e.posts++; e.bodies.push(JSON.parse(init.body)); const a = server.shift() || { status: 500, body: {} };
    if (a === 'hang') await e.hold;
    if (a === 'timeout' || a === 'hang') { const x = new Error('timed out'); x.name = 'TimeoutError'; throw x; }
    return { ok: a.status >= 200 && a.status < 300, status: a.status, json: async () => a.body };
  };
  const pullViz = async () => { e.looks++; const a = pulls.shift() || 'wait'; await new Promise((r) => setImmediate(r));
    return a === 'pic' ? { r: { ok: true, status: 200 }, d: { image: PIC.split(',')[1], mime: 'image/jpeg' } } : { r: { ok: false, status: 404 }, d: {} }; };
  const env = {
    S: e.S, VZ: e.VZ, LIVE: true, photoStop: () => '', stopSay: () => ['', ''], startClear() {}, VIZ: 'https://fake/visualize-next', ANN: { clear() {} }, CLR: {}, FLOOR: 'floor', NOFLOOR: '', NOFLOOR_T: '', NOFLOOR_B: '',
    keep() {}, stash() {}, vizKey: () => 'K', vizShown: () => !!e.VZ.img && e.VZ.key === 'K', vizDemo: () => false, demoViz() {},
    plan: () => ({}), pictured: () => ({}), uuid: (() => { let i = 0; return () => 'job' + ++i; })(), vizBody: async (job) => ({ job }),
    fetch, pullViz, reJoin() {}, toast: (m) => e.toasts.push(m), tu: (x) => x, picGet: async () => '', picSave() {}, picDrop() {},
    setTimeout: (f) => setImmediate(f), AbortSignal: {},
  };
  Object.assign(e, new Function(...Object.keys(env), src + '\nreturn {realistic, recover};')(...Object.values(env)));
  return e;
}
const ok = { status: 200, body: { id: 'job1', image: PIC.split(',')[1], mime: 'image/jpeg', provider: 'gemini' } };

(async () => {
  await t('a double tap asks the picture server once', async () => {
    const p = page({ server: [ok] });
    await Promise.all([p.realistic(), p.realistic(), p.realistic()]);
    assert.equal(p.posts, 1); assert.ok(p.VZ.img.startsWith('data:image/jpeg'), 'the picture is shown'); assert.equal(p.VZ.busy, false);
  });
  await t('a tap while the phone still looks for a late picture does not start a second one', async () => {
    const p = page({ server: [ok], pulls: ['wait', 'wait'], S: { lost: { id: 'old', key: 'K' } } });
    const first = p.realistic(); await new Promise((r) => setImmediate(r));
    await p.realistic(); await first;
    assert.equal(p.posts, 1, 'one new picture, after the two looks found nothing'); assert.equal(p.looks, 2);
  });
  await t('a late picture that is found is shown, and no new one is asked for', async () => {
    const p = page({ pulls: ['pic'], S: { lost: { id: 'old', key: 'K' } } });
    await p.realistic();
    assert.equal(p.posts, 0); assert.equal(p.VZ.id, 'old'); assert.ok(p.VZ.img);
  });
  await t('a failure asks nothing more by itself; "לנסות שוב" asks once more; two in a row count two', async () => {
    const p = page({ server: [{ status: 500, body: { error: 'provider failed' } }, { status: 503, body: {} }, ok] });
    await p.realistic(); assert.equal(p.posts, 1); assert.match(p.VZ.err, /ההדמיה לא נוצרה הפעם/); assert.equal(p.VZ.fails, 1);
    await new Promise((r) => setTimeout(r, 5)); assert.equal(p.posts, 1, 'no retry on its own');
    await p.realistic(); assert.equal(p.posts, 2); assert.equal(p.VZ.fails, 2);
    await p.realistic(); assert.equal(p.posts, 3); assert.equal(p.VZ.err, ''); assert.equal(p.VZ.fails, 0, 'a picture that arrives starts the count again');
  });
  await t('the phone stops waiting (a timeout): it looks for that picture instead of making another, and keeps looking quietly', async () => {
    const p = page({ server: ['timeout'], pulls: ['wait', 'wait', 'pic'] });
    await p.realistic();
    assert.equal(p.posts, 1, 'one request only'); assert.ok(p.looks >= 3, 'it looked for the same job'); assert.ok(p.VZ.img, 'and found it');
    assert.equal(p.VZ.id, 'job1', 'the same job, so the day\'s count is used once');
  });
  await t('leaving the screen during the wait and tapping again when back: still one request', async () => {
    const p = page({ server: ['hang', ok], pulls: ['pic'] });
    const first = p.realistic(); await new Promise((r) => setImmediate(r));
    p.S.scr = 'checkout'; await p.realistic(); p.S.scr = 'result'; await p.realistic();
    assert.equal(p.posts, 1, 'the taps while it waits ask nothing'); p.release(); await first;
    assert.equal(p.posts, 1); assert.equal(p.VZ.id, 'job1');
  });
  await t('the daily limit and switched-off pictures end the wait with their own words and no new try', async () => {
    const lim = page({ server: [{ status: 429, body: { error: 'limit' } }] });
    await lim.realistic(); assert.equal(lim.posts, 1); assert.match(lim.VZ.err, /נגמרו ההדמיות להיום\. אפשר לעבור לסיום ההזמנה/); assert.equal(lim.VZ.fails, 0, 'not counted as a failure to try again');
    const off = page({ server: [{ status: 429, body: { error: 'paused' } }] });
    await off.realistic(); assert.equal(off.VZ.paused, true); assert.match(off.VZ.err, /אפשר לעבור לסיום ההזמנה/); assert.equal(off.posts, 1);
    await new Promise((r) => setTimeout(r, 5)); assert.equal(off.posts, 1);
  });
  await t('off the result screen, a failure is told once as a toast', async () => {
    const p = page({ server: [{ status: 500, body: {} }], S: { scr: 'checkout' } });
    await p.realistic(); assert.equal(p.toasts.length, 1); assert.match(p.toasts[0], /אפשר לשלוח את המפרט גם בלי הדמיה/);
  });
  await t('a new photo after a picture: a new picture of the new place, never an edit of the old one', async () => {
    const p = page({ server: [ok, { ...ok, body: { ...ok.body, id: 'job2' } }, { ...ok, body: { ...ok.body, id: 'job3' } }], S: { photo: 'blob:yard' } });
    await p.realistic(); assert.equal(p.bodies[0].prev, undefined, 'the first picture is new');
    p.VZ.key = 'changed'; await p.realistic(); // a change of furniture on the same photo: the picture on screen is updated
    assert.equal(p.bodies[1].prev, 'job1', 'same place: a small edit of the picture on screen');
    p.S.photo = 'blob:hall'; p.VZ.key = 'changed'; await p.realistic(); // the customer picked another photo
    assert.equal(p.bodies[2].prev, undefined, 'another place: composed anew, never the old picture edited');
    assert.equal(p.posts, 3);
  });
  console.log(n + ' tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
