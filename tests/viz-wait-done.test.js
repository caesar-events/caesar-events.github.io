// Run: node tests/viz-wait-done.test.js   (no dependencies)
// When the picture lands while the wait box shows, vizDone() (index.html) marks the box .done and holds it for
// VZ_DONE_MS so design's bar can finish; never on a failure, never without the box, never under reduced motion.
// It is called on the three paths a picture lands by: a new picture, a picture picked up again, the demo picture.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const m = html.match(/const VZ_DONE_MS=\d+;\nasync function vizDone\(\)\{[^\n]*\n/); assert.ok(m, 'vizDone() not found');
let n = 0;
async function load({ box = true, err = '', img = 'data:x', reduced = false } = {}) {
  const cls = new Set(), waits = [];
  const env = {
    VZ: { err, img },
    document: { querySelector: (q) => (q === '.vwait' && box ? { classList: { add: (c) => cls.add(c) } } : null) },
    matchMedia: () => ({ matches: reduced }),
    setTimeout: (f, ms) => { waits.push(ms); f(); },
  };
  const api = new Function(...Object.keys(env), m[0] + '\nreturn {vizDone, VZ_DONE_MS};')(...Object.values(env));
  await api.vizDone();
  return { cls, waits, ms: api.VZ_DONE_MS };
}
(async () => {
  const t = async (name, f) => { await f(); n++; console.log('ok', name); };
  await t('a landed picture marks the box done and holds it a moment', async () => {
    const r = await load(); assert.ok(r.cls.has('done')); assert.deepEqual(r.waits, [r.ms]); assert.ok(r.ms > 0 && r.ms <= 400, 'short');
  });
  await t('no hold on a failure, without the box, or with no picture', async () => {
    for (const o of [{ err: 'x' }, { box: false }, { img: '' }]) { const r = await load(o); assert.equal(r.cls.size, 0); assert.equal(r.waits.length, 0); }
  });
  await t('under reduced motion the picture shows at once', async () => {
    const r = await load({ reduced: true }); assert.equal(r.cls.size, 0); assert.equal(r.waits.length, 0);
  });
  await t('called on all three landing paths, before the box is taken away', async () => {
    assert.ok(html.includes("vizFails();if(!VZ.err)await vizDone();VZ.busy=false;"), 'new picture');
    assert.ok(html.includes("if(!how)vizFails();if(got)await vizDone();stash();VZ.busy=VZ.back=false;"), 'picked up again');
    assert.ok(/VZ\.img=DEMO_VIZ;[^\n]*await vizDone\(\);VZ\.busy=false;/.test(html), 'demo picture');
    assert.ok(html.includes('.vwait.done i::after{animation:none;transform:scaleX(1)}'), 'the bar shows full');
  });
  console.log(n + ' tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
