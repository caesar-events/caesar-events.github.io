// Run: node tests/model-compare-page.test.js   (no dependencies)
// The model comparison judging page (tools/preview/model-compare.html), run against a tiny fake page:
// - both models' pictures show per scenario, labelled A and B, with the model hidden until "reveal"
// - the A/B order is fixed per scenario (same seed, same letters) and not the same in every scenario
// - the automatic seat check is shown red when it differs from the spec
// - scores add up per model, and a 0 on "venue kept" or "made-up text" counts as a fail
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../tools/preview/model-compare.html', 'utf8');
const src = html.match(/<script>([\s\S]*)<\/script>/)[1];
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };

function page(seed) {
  const els = {}, store = { 'vizcmp-seed': String(seed) };
  const el = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', style: {}, onchange: null, onclick: null, querySelector: () => ({}) });
  const body = { cls: new Set(), classList: { toggle(c) { body.cls.has(c) ? body.cls.delete(c) : body.cls.add(c); }, contains: (c) => body.cls.has(c) } };
  const document = { getElementById: el, addEventListener() {}, body };
  const localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const api = new Function('document', 'localStorage', 'URL', 'navigator', 'confirm',
    src + '\nreturn { set(d, f, s) { data = d; files = f; scores = s; }, draw, totals, order, el: document.getElementById };')(
    document, localStorage, { createObjectURL: (f) => 'blob:' + f.name }, {}, () => true);
  return { api, el, body };
}
const plan = (n, tables, chairs, extra = {}) => ({ name: n + '-plan', want: { tables, chairs, at: [], refs: ['1xשולחן'] }, aspect: '3:4', photo: 'assets/venue.jpg', guests: 50, style: 'x', refImgs: [{ name: 'שולחן', qty: tables, img: 'assets/products/f-round-sun.webp' }], ...extra });
const data = {
  spent: 1.2,
  results: [
    plan('S1', 7, 50, { edit: { chair: 'ch-byron' }, pano: true }),
    { name: 'S1-pro', ok: true, ms: 30000, cost: 0.14 }, { name: 'S1-pro-seats', seen: { tables: 7, chairs: 50 }, cost: 0.001 },
    { name: 'S1-nb3', ok: true, ms: 20000, cost: 0.05 }, { name: 'S1-nb3-seats', seen: { tables: 6, chairs: 44 }, cost: 0.001 },
    { name: 'S1-pro-edit', ok: true, ms: 1, cost: 0.1 }, { name: 'S1-nb3-edit', ok: false, status: 500, ms: 1, cost: 0 },
    { name: 'S1-pro-360', ok: true, ms: 1, cost: 0.2 }, { name: 'S1-nb3-360', ok: true, ms: 1, cost: 0.08 },
    plan('S2', 12, 120), { name: 'S2-pro', ok: true, ms: 1, cost: 0.14 }, { name: 'S2-nb3', ok: true, ms: 1, cost: 0.05 },
    plan('S3', 0, 0), plan('S4', 5, 42),
  ],
};
// a real object URL is a random id; here a number, kept so a test can find a picture
const ids = ['S1-pro', 'S1-nb3', 'S1-pro-edit', 'S1-pro-360', 'S1-nb3-360', 'S2-pro', 'S2-nb3'];
const files = Object.fromEntries(ids.map((k, i) => [k + '.jpg', 'blob:u' + i]));

ok('each scenario shows the spec, the venue photo and two pictures labelled A and B', () => {
  const { api, el } = page(7); api.set(data, files, {}); api.draw();
  const out = el('out').innerHTML;
  for (const s of ['S1', 'S2', 'S3', 'S4']) assert.match(out, new RegExp(`<h2>${s} `));
  assert.match(out, /src="\.\.\/\.\.\/assets\/venue\.jpg"/);
  assert.match(out, /src="\.\.\/\.\.\/assets\/products\/f-round-sun\.webp"/);
  assert.match(out, /src="blob:u0"/); assert.match(out, /src="blob:u1"/);
  assert.match(out, /אין תמונה \(500/); // the failed edit says so instead of a blank
  assert.match(out, /מבט מסביב \(360\)/);
});
ok('the model name, cost and time are in the page only inside parts hidden until reveal', () => {
  const { api, el } = page(7); api.set(data, files, {}); api.draw();
  const out = el('out').innerHTML.replace(/<span class="who">[^<]*<\/span>/g, '').replace(/<div class="meta after">[^<]*<\/div>/g, '');
  assert.doesNotMatch(out, /gemini|\bpro\b|nb3/);
  assert.match(el('sum').innerHTML, /מוסתר עד חשיפה/);
});
ok('the A/B order is stable for a seed and differs between scenarios for some seed', () => {
  const a = page(7).api, b = page(7).api;
  for (const s of ['S1', 'S2', 'S3', 'S4']) assert.deepEqual(a.order(s), b.order(s));
  let mixed = false;
  for (let seed = 1; seed < 20 && !mixed; seed++) { const o = page(seed).api; mixed = new Set(['S1', 'S2', 'S3', 'S4'].map((s) => o.order(s)[0])).size === 2; }
  assert.ok(mixed);
});
ok('a seat check that misses the spec is shown red, one that matches green', () => {
  const { api, el } = page(7); api.set(data, files, {}); api.draw();
  const out = el('out').innerHTML;
  assert.match(out, /seen bad">בדיקה אוטומטית: 6 שולחנות, 44 כיסאות \(ביקשנו 7 ו-50\)/);
  assert.match(out, /seen ok">בדיקה אוטומטית: 7 שולחנות, 50 כיסאות/);
});
ok('scores add up per model, a missing picture and a 0 on venue or made-up text count as fails', () => {
  const { api } = page(7);
  api.set(data, files, {
    'S1-pro': { count: 2, catalog: 2, venue: 2, notext: 2, noextra: 2 },
    'S1-nb3': { count: 1, catalog: 2, venue: 0, notext: 2, noextra: 2 },
  });
  const t = api.totals();
  assert.equal(t.pro.pts, 10); assert.equal(t.pro.max, 10); assert.equal(t.pro.fail, 0);
  assert.equal(t.nb3.pts, 7); assert.equal(t.nb3.max, 10);
  assert.equal(t.nb3.fail, 2); // the edit that made no picture, and venue 0
  assert.ok(Math.abs(t.pro.cost - (0.14 + 0.1 + 0.2 + 0.14 + 0.001)) < 1e-9);
});
console.log(n + ' tests passed');
