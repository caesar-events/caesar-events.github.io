// The phone's guide (index.html guideOf, viz 27.12): built only when the server asks for it, from the emptied photo and the photo
// check's reading, with the catalog cut-outs; any doubt gives no guide (the picture is then made as today).
const assert = require('node:assert');
const fs = require('node:fs');
const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
const src = html.match(/async function guideOf\(V,p,eo\)\{[\s\S]*?\n\}\n/); assert.ok(src, 'guideOf not found');
const L = require('../viz/guide-layout.js'), D = require('../viz/guide-draw.js');
const READ = { usable: true, horizon: 53.3, floor: { farLeft: [0, 59.3], farRight: [62.5, 59.7], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 12.5 };
let n = 0;
const run = async (o = {}) => {
  const drawn = [], fetched = [];
  class Img { set src(u) { this.u = u; this.naturalWidth = /^data:/.test(u) ? 896 : 140; this.naturalHeight = /^data:/.test(u) ? 1200 : 330; this.width = this.naturalWidth; this.height = this.naturalHeight; setTimeout(() => (o.broken && o.broken.test(u) ? this.onerror(new Error('404')) : this.onload()), 0); } get src() { return this.u; } }
  const env = {
    S: { guideOn: true, floorRead: READ, clrOk: true, clr: 'job-1', ...(o.S || {}) }, TICKET: 't', VIZ: 'https://x.test/visualize',
    window: { CaesarGuide: L, CaesarGuideDraw: D }, CaesarGuide: L, CaesarGuideDraw: D, Image: Img,
    fetch: async (u, init) => { fetched.push(JSON.parse(init.body)); return o.fetchFails ? { ok: false } : { ok: true, json: async () => ({ image: 'AAAA', mime: 'image/jpeg' }) }; },
    document: { createElement: () => ({ getContext: () => ({ drawImage: (im) => drawn.push(im.u), save() {}, restore() {}, translate() {}, scale() {} }), toDataURL: () => 'data:image/jpeg;base64,GUIDE' }) },
    P: { 'tb-oval': { q: 'oval' }, 'tb-round': { q: 'round' }, 'ch-nap': { q: 'nap-q', f: 'nap-f', r: 'nap-r' }, 'ch-rio': { q: 'rio-q', f: 'rio-f' }, bar: { q: 'bar' }, sofa: { q: 'sofa' } },
    src: (k) => 'assets/products/f-' + k + '-sun.webp', tint: () => '', VZ: {},
  };
  const f = new Function(...Object.keys(env), src[0] + '\nreturn guideOf;')(...Object.values(env));
  const V = { refs: [{ qty: o.tables ?? 3 }, { qty: o.chairs ?? 21 }] }, p = { table: o.table || 'tb-oval', chair: o.chair || 'ch-nap' }, eo = { lines: [{ id: 'bar', qty: 2 }, { id: 'sofa', qty: 1 }] };
  return { g: await f(V, p, eo), drawn, fetched, VZ: env.VZ };
};
const t = async (name, f) => { await f(); n++; };
(async () => {
  await t('when the server asks: the emptied photo is fetched, the pieces pasted, and the counts placed go with the mock-up', async () => {
    const r = await run();
    assert.deepEqual(r.fetched, [{ ticket: 't', fetch: 'job-1' }]);
    assert.equal(r.g.data, 'GUIDE'); assert.equal(r.g.tables, 3); assert.equal(r.g.chairs, 21); assert.equal(r.g.round, false);
    assert.ok(r.drawn[0].startsWith('data:'), 'the photo first'); assert.ok(r.drawn.some((u) => /nap-r/.test(u)), 'rear view on the camera\'s side');
    assert.deepEqual(r.VZ.guideCount, { tables: 3, asked: 3 });
  });
  await t('no guide when the server didn\'t ask, there is no reading or emptied photo, or the table is not oval or round', async () => {
    for (const o of [{ S: { guideOn: false } }, { S: { floorRead: null } }, { S: { clrOk: false } }, { table: 'tb-oak' }, { tables: 0 }, { fetchFails: true }])
      assert.equal((await run(o)).g, null, JSON.stringify(o));
  });
  await t('a table or chair cut-out that won\'t load: no guide; a missing bar photo only leaves the bar out', async () => {
    assert.equal((await run({ broken: /oval/ })).g, null);
    const r = await run({ broken: /f-bar/ }); assert.ok(r.g); assert.ok(!r.drawn.some((u) => /f-bar/.test(u)));
  });
  await t('a chair with no rear view uses its front view on the camera\'s side', async () => {
    const r = await run({ chair: 'ch-rio' }); assert.ok(r.g); assert.ok(!r.drawn.some((u) => /-r-sun/.test(u))); assert.ok(r.drawn.some((u) => /rio-f/.test(u)));
  });
  console.log(`ok ${n} guide phone tests passed`);
})().catch((e) => { console.error(e); process.exit(1); });
