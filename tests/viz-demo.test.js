// Run: node tests/viz-demo.test.js   (no dependencies)
// The demo link makes no picture. For the sample place only, a picture made earlier for that same photo
// (assets/demo-viz.jpg) is shown after a short wait, marked as a sample, so the demo and the walkthrough show the real
// waiting box, arrival and result screen. Their own photo in the demo, or a missing file, leaves the demo as it was.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const grab = (re, what) => { const m = html.match(re); assert.ok(m, what + ' not found'); return m[0]; };
const block = grab(/const DEMO_VIZ='[^']*';[\s\S]*?const DEMO_WAIT=\d+;\n/, 'the demo picture block');
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

function env({ LIVE = false, photo = '', loads = true } = {}) {
  const e = { S: { scr: 'result', photo }, VZ: { on: false, busy: false, img: '', key: '' }, keeps: 0, later: [], imgs: [] };
  class Img { set src(u) { e.imgs.push(u); this._u = u; if (loads) e.later.push(() => this.onload && this.onload()); } }
  const f = new Function('S', 'VZ', 'LIVE', 'keep', 'vizKey', 'Image', 'setTimeout', 'document',
    block.replace('const DEMO_WAIT=6000;', 'const DEMO_WAIT=0;').replace(/const DEMO_VIZ='[^']*'/, "const DEMO_VIZ='assets/demo-viz.jpg'") + '\nreturn {vizDemo, demoViz, DEMO_VIZ, ok:()=>DEMO_OK};');
  Object.assign(e, f(e.S, e.VZ, LIVE, () => { e.keeps++; }, () => 'K', Img, (fn) => { e.later.push(fn); }, { querySelector: () => null })); // no wait box drawn here, so vizDone() returns at once
  e.run = () => { while (e.later.length) e.later.shift()(); };
  return e;
}

(async () => {
  await t('demo, sample place, file there: pictures count as on and the demo plays', async () => {
    const e = env(); assert.equal(e.VZ.on, false, 'off until the file is known to load'); e.run();
    assert.deepEqual(e.imgs, ['assets/demo-viz.jpg']); assert.equal(e.VZ.on, true); assert.equal(e.vizDemo(), true);
  });
  await t('demo with their own photo: stays off (that sample is of another place)', async () => {
    const e = env({ photo: 'data:x' }); e.run(); assert.equal(e.VZ.on, false); assert.equal(e.vizDemo(), false);
  });
  await t('until the sample picture is in the repo the path is empty and nothing is loaded', async () => {
    const path = /const DEMO_VIZ='([^']*)'/.exec(html)[1];
    if (path) assert.ok(fs.existsSync(__dirname + '/../' + path), path + ' must be in the repo');
    assert.match(html, /if\(!LIVE&&DEMO_VIZ\)setTimeout\(/);
  });
  await t('demo with no file: stays off', async () => {
    const e = env({ loads: false }); e.run(); assert.equal(e.VZ.on, false);
  });
  await t('live: the file is never loaded and the server decides', async () => {
    const e = env({ LIVE: true }); e.run(); assert.deepEqual(e.imgs, []); assert.equal(e.VZ.on, false);
    e.VZ.on = true; assert.equal(e.VZ.on, true); assert.equal(e.vizDemo(), false, 'live is never the demo');
  });
  await t('the demo shows the waiting box first, then the sample arrives with the fade', async () => {
    const e = env(); e.run();
    const p = e.demoViz(); assert.equal(e.VZ.busy, true, 'waiting box'); e.run(); await p;
    assert.equal(e.VZ.busy, false); assert.equal(e.VZ.img, 'assets/demo-viz.jpg'); assert.equal(e.VZ.fresh, 1); assert.equal(e.VZ.key, 'K'); assert.equal(e.VZ.id, '');
  });
  await t('nothing is sent in the demo: realistic() turns to the sample before any request', async () => {
    const r = grab(/async function realistic\(again\)\{[^\n]*\n[^\n]*\n[^\n]*\n/, 'realistic()');
    assert.match(r, /if\(vizDemo\(\)\)return demoViz\(\);\n/); assert.ok(r.indexOf('vizDemo()') < (r.indexOf('fetch(') + 1 || Infinity));
  });
  await t('marked as a sample, no 360 and no other take in the demo', async () => {
    assert.match(html, /vizDemo\(\)\?'הדמיה לדוגמה':/);
    assert.match(html, /בדמו ההדמיה מוכנה מראש ולא משתנה לפי הבחירות/);
    assert.match(html, /vizDemo\(\)\?'':'<button class="vb alt" onclick="realistic\(1\)">/);
    assert.match(html, /function panoOk\(\)\{return!!VZ\.id&&LIVE\}/, '360 needs a stored picture on the live server');
  });
  console.log(n + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
