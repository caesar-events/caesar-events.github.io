// Run: node tests/viz-place.test.js   (no dependencies, no network, nothing paid)
// viz 25.12, from Noam's phone test: a selfie in a small office came back as a large hall full of tables. The picture server now
// checks each new picture against the customer's photo (tests/visualize-handler.test.mts). Here, the phone's side:
// - the server's "place" answer (no picture of the real place could be made) shows Noam's words, calmly, with the way to
//   take another photo, and counts as no failure that another try would fix;
// - a picture that holds only part of the order (few_seats) shows one calm line under it, and only under that picture;
// - the three lines are translated into English, Russian and Arabic.
const fs = require('fs'), vm = require('vm'), assert = require('assert/strict');
const root = __dirname + '/../';
const html = fs.readFileSync(root + 'index.html', 'utf8');
const grab = (re, what) => { const m = html.match(re); assert.ok(m, what + ' not found'); return m[0]; };
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

const msgs = grab(/const SMALL_T=[^\n]*\n/, 'SMALL_T, SMALL_B, FEW_LINE');
const src = msgs + grab(/^const PIC_RE=.*$/m, 'PIC_RE') + '\n' + grab(/const LOST_MSG=[^\n]*\n/, 'LOST_MSG') + grab(/const VIZ_PAUSED=[^\n]*\n/, 'VIZ_PAUSED')
  + grab(/^const FLOOR='floor'[^\n]*\n/m, 'FLOOR')
  + grab(/async function realistic\(again\)\{[\s\S]*?\n\}\n/, 'realistic()') + grab(/function vizFails\(\)\{[^\n]*\n/, 'vizFails()');
const PIC = 'data:image/jpeg;base64,' + 'A'.repeat(400);
function page(answer) {
  const e = { S: { scr: 'result', job: '', lost: '', pick: {}, guests: 60, layout: 'rows' }, VZ: { busy: false, img: '', key: '', id: '', fails: 0 }, toasts: [] };
  const env = {
    S: e.S, VZ: e.VZ, LIVE: true, VIZ: 'https://fake/visualize-next', ANN: { clear() {} }, CLR: {},
    keep() {}, stash() {}, vizKey: () => 'K', vizShown: () => !!e.VZ.img && e.VZ.key === 'K', vizDemo: () => false, demoViz() {},
    plan: () => ({}), pictured: () => ({}), uuid: () => 'job1', vizBody: async (job) => ({ job }),
    fetch: async () => ({ ok: answer.status < 300, status: answer.status, json: async () => answer.body }),
    pullViz: async () => ({ r: { ok: false, status: 404 }, d: {} }), reJoin() {}, toast: (m) => e.toasts.push(m), tu: (x) => x,
    picGet: async () => '', picSave() {}, picDrop() {}, setTimeout: (f) => setImmediate(f), AbortSignal: {},
  };
  Object.assign(e, new Function(...Object.keys(env), src + '\nreturn {realistic, SMALL_T, SMALL_B, FEW_LINE};')(...Object.values(env)));
  return e;
}

(async () => {
  await t("the server's 'place' answer: Noam's words, the way to another photo, and no failure to retry", async () => {
    const p = page({ status: 422, body: { error: 'place', tries: 2 } });
    await p.realistic();
    assert.equal(p.VZ.code, 'small'); assert.equal(p.VZ.img, '', 'no picture of another place is shown');
    assert.equal(p.VZ.err, p.SMALL_T + '. ' + p.SMALL_B);
    assert.match(p.SMALL_T, /נראה קטן ביחס למספר האורחים/, 'the place looks small for the guests, in his words');
    assert.match(p.SMALL_B, /לצלם שוב/, 'and the customer is asked to photograph it again');
    assert.equal(p.VZ.fails, 0, 'another try of the same photo would not help, so it is no failure in a row');
    assert.ok(/bad&&VZ\.code==='small'\?notice\(tu\(SMALL_T\),tu\(SMALL_B\),'','','photo'\)/.test(html), 'shown as a calm notice with the button to another photo, like the no-floor one');
  });
  await t('another 422 keeps its own message', async () => {
    const p = page({ status: 422, body: { error: 'blocked' } });
    await p.realistic();
    assert.equal(p.VZ.code, 422); assert.match(p.VZ.err, /אי אפשר להכין הדמיה מהתמונה הזו/);
  });
  await t('a picture with only part of the order: one calm line under that picture only', async () => {
    let p = page({ status: 200, body: { id: 'job1', image: PIC.split(',')[1], mime: 'image/jpeg', few_seats: true } });
    await p.realistic();
    assert.equal(p.S.vfew, 'job1'); assert.equal(p.VZ.id, 'job1');
    p = page({ status: 200, body: { id: 'job2', image: PIC.split(',')[1], mime: 'image/jpeg' } });
    p.S.vfew = 'job1'; await p.realistic();
    assert.equal(p.S.vfew, '', 'a full picture clears the line');
    assert.ok(html.includes(`\${S.vfew&&S.vfew===VZ.id?'<p class="vnote">'+tu(FEW_LINE)+'</p>':''}`), 'the line is drawn under the picture it belongs to');
    assert.ok(/var KEEP=\[[^\]]*'vfew'/.test(html), 'kept over a reload, with the picture');
  });
  await t('the three lines are translated', async () => {
    const ctx = vm.createContext({});
    for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(root + 'chat/' + f + '.js', 'utf8'), ctx);
    const TR = vm.runInContext('TR', ctx), p = page({ status: 500, body: {} });
    for (const s of [p.SMALL_T, p.SMALL_B, p.FEW_LINE]) {
      assert.ok(Array.isArray(TR[s]) && TR[s].length === 3 && TR[s].every((x) => x && !/[֐-׿]/.test(x)), 'translated: ' + s);
    }
  });
  console.log(`all ${n} place tests passed`);
})().catch((e) => { console.error(e); process.exit(1); });
