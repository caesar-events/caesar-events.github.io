// The phone's guide (index.html guideOf, viz 27.12): built only when the server asks for it, from the emptied photo and the photo
// check's reading, with the catalog cut-outs; any doubt gives no guide (the picture is then made as today).
const assert = require('node:assert');
const fs = require('node:fs');
const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
const src = html.match(/async function guideOf\(n,p\)\{[\s\S]*?\n\}\n/); assert.ok(src, 'guideOf not found');
const needsSrc = html.match(/function guideNeeds\(p,c,eo\)\{[\s\S]*?\n\}\n/); assert.ok(needsSrc, 'guideNeeds not found');
const guideNeeds = new Function(needsSrc[0] + '\nreturn guideNeeds;')();
const L = require('../viz/guide-layout.js'), D = require('../viz/guide-draw.js'), GP = require('../viz/guide-phone.js');
const READ = { usable: true, horizon: 53.3, floor: { farLeft: [0, 59.3], farRight: [62.5, 59.7], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 12.5 };
let n = 0;
const run = async (o = {}) => {
  const drawn = [], fetched = [];
  class Img { set src(u) { this.u = u; this.naturalWidth = /^data:/.test(u) ? 896 : 140; this.naturalHeight = /^data:/.test(u) ? 1200 : 330; this.width = this.naturalWidth; this.height = this.naturalHeight; setTimeout(() => (o.broken && o.broken.test(u) ? this.onerror(new Error('404')) : this.onload()), 0); } get src() { return this.u; } }
  const env = {
    S: { guideOn: true, floorRead: READ, clrOk: true, clr: 'job-1', add: { cloth: !!o.cloth }, ...(o.S || {}) }, TICKET: 't', VIZ: 'https://x.test/visualize',
    window: { CaesarGuide: L, CaesarGuideDraw: D, CaesarGuidePhone: GP }, CaesarGuide: L, CaesarGuideDraw: D, CaesarGuidePhone: GP, guideLoad: async () => {}, Image: Img,
    fetch: async (u, init) => { fetched.push(JSON.parse(init.body)); return o.fetchFails ? { ok: false } : { ok: true, json: async () => ({ image: 'AAAA', mime: 'image/jpeg' }) }; },
    document: { createElement: () => ({ getContext: () => ({ drawImage: (im) => drawn.push(im.u), save() {}, restore() {}, translate() {}, scale() {} }), toDataURL: () => 'data:image/jpeg;base64,GUIDE' }) },
    P: { 'tb-oval': { q: 'oval' }, 'tb-round': { q: 'round', cl: 1 }, 'tb-oak': { q: 'oak' }, 'tb-x': { q: 'xt' }, 'tb-knight': { q: 'knight' }, 'tb-louis': { q: 'louis' }, 'ch-nap': { q: 'nap-q', f: 'nap-f', r: 'nap-r' }, 'ch-rio': { q: 'rio-q', f: 'rio-f' }, bar: { q: 'bar' }, sofa: { q: 'sofa' } },
    src: (k) => 'assets/products/f-' + k + '-sun.webp', tint: () => '', VZ: {},
  };
  const f = new Function(...Object.keys(env), src[0] + '\nreturn guideOf;')(...Object.values(env));
  const p = { table: o.table || 'tb-oval', chair: o.chair || 'ch-nap' };
  const n = 'needs' in o ? o.needs : guideNeeds(p, { [p.table]: o.tables ?? 3, [p.chair]: o.chairs ?? 21, bar: 2, sofa: 1 });
  return { g: await f(n, p), drawn, fetched, VZ: env.VZ };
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
  await t('no guide when the server didn\'t ask, there is no reading or emptied photo, or the table has no guide yet', async () => {
    for (const o of [{ S: { guideOn: false } }, { S: { floorRead: null } }, { S: { clrOk: false } }, { table: 'tb-louis' }, { tables: 0 }, { needs: null }, { fetchFails: true }])
      assert.equal((await run(o)).g, null, JSON.stringify(o));
  });
  await t('a table or chair cut-out that won\'t load: no guide; a missing bar photo only leaves the bar out', async () => {
    assert.equal((await run({ broken: /oval/ })).g, null);
    const r = await run({ broken: /f-bar/ }); assert.ok(r.g); assert.ok(!r.drawn.some((u) => /f-bar/.test(u)));
  });
  await t('a chair with no rear view uses its front view on the camera\'s side', async () => {
    const r = await run({ chair: 'ch-rio' }); assert.ok(r.g); assert.ok(!r.drawn.some((u) => /-r-sun/.test(u))); assert.ok(r.drawn.some((u) => /rio-f/.test(u)));
  });
  await t('long wooden tables get a guide: the table cut-out bare, or with its cloth when the customer added one', async () => {
    for (const [table, q] of [['tb-oak', 'oak'], ['tb-x', 'xt'], ['tb-knight', 'knight']]) {
      let r = await run({ table, tables: 4, chairs: 40 }); assert.ok(r.g, table); assert.equal(r.g.tables, 4); assert.equal(r.g.chairs, 40); assert.equal(r.g.round, false);
      assert.ok(r.drawn.some((u) => u.endsWith('f-' + q + '-sun.webp')), table + ' bare');
      r = await run({ table, tables: 4, chairs: 40, cloth: true }); assert.ok(r.drawn.some((u) => u.endsWith('f-' + q + '-c-sun.webp')), table + ' with cloth');
    }
    const r = await run({ table: 'tb-round' }); assert.ok(r.drawn.some((u) => u.endsWith('f-round-c-sun.webp')), 'the round table comes with its cloth');
  });
  await t('the short request and the engine\'s give the same guide for the same order; a count that differs is a doubt', async () => {
    const p = { table: 'tb-oak', chair: 'ch-nap' }, c = { 'tb-oak': 6, 'ch-nap': 60, bar: 3, sofa: 1, umb: 4 };
    const eo = { lines: [{ id: 'tb-oak', qty: 6 }, { id: 'ch-nap', qty: 60 }, { id: 'bar-white', qty: 3 }, { id: 'heater', qty: 12 }] };
    const short = guideNeeds(p, c), long = guideNeeds(p, c, eo);
    assert.deepEqual(short, { tables: 6, chairs: 60, bars: 2, sofa: 1 }); assert.deepEqual(long, short);
    const a = await run({ table: 'tb-oak', needs: short }), b = await run({ table: 'tb-oak', needs: long });
    assert.deepEqual(a.g, b.g); assert.deepEqual(a.drawn, b.drawn);
    assert.equal(guideNeeds(p, c, { lines: [{ id: 'tb-oak', qty: 7 }, { id: 'ch-nap', qty: 60 }] }), null, 'tables differ');
    assert.equal(guideNeeds(p, c, { lines: [{ id: 'tb-oak', qty: 6 }, { id: 'ch-nap', qty: 58 }] }), null, 'chairs differ');
    assert.equal(guideNeeds(p, { 'tb-oak': 6 }), null, 'no chairs');
  });
  await t('the home page carries none of the guide: its scripts load only when the server asks for a guide', async () => {
    assert.ok(!/<script src="viz\/guide-/.test(html), 'no guide script tag on the home page');
    assert.match(html, /S\.guideOn=d\.guide===true;if\(S\.guideOn\)guideLoad\(\)/);
  });
  console.log(`ok ${n} guide phone tests passed`);
})().catch((e) => { console.error(e); process.exit(1); });
