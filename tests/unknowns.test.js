// Run: node tests/unknowns.test.js
// The app stays safe while Caesar's answers are still open (coordinator, 12.12):
// - a product at price 0 (added in the back office, or not priced yet) reads "את המחיר ייתן לכם הנציג" and never breaks a total;
// - a bar model whose picture doesn't load falls back to the app's own bar;
// - forks and knives come out as separate lines or as one cutlery set, by one switch in rules.json (rules.cutlery).
const assert = require('assert'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const E = require(path.join(R, 'engine', 'engine.js'));
const rules = require(path.join(R, 'engine', 'rules.json')), catalog = require(path.join(R, 'engine', 'catalog.json'));
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const line = (head) => { const a = html.indexOf(head); assert.ok(a >= 0, 'not found in index.html: ' + head); return html.slice(a, html.indexOf('\n', a)); };
const block = (head) => { const a = html.indexOf(head); assert.ok(a >= 0, 'not found in index.html: ' + head); return html.slice(a, html.indexOf('\n}\n', a) + 2); };
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

// ---- forks and knives: one switch ----
const meal = { guests: 50, event: { kind: 'brit', food: 'served' }, want: [], mine: [], tableware: 'yes' };
const ids = (o) => o.lines.filter((l) => l.group === 'tableware').map((l) => l.id);
const withRules = (extra, f) => { E.use(Object.assign({}, rules, extra), catalog); try { return f(); } finally { E.use(rules, catalog); } };

t('today (rules.cutlery "separate"): forks and knives are their own lines', () => {
  assert.strictEqual(rules.cutlery, 'separate');
  E.use(rules, catalog);
  const o = E.compute(meal), q = (id) => (o.lines.find((l) => l.id === id) || {}).qty;
  assert.ok(ids(o).includes('fork') && ids(o).includes('knife') && !ids(o).includes('cutlery-set'));
  assert.strictEqual(q('fork'), Math.ceil(50 * 1.05) * rules.tableware.fork);
  assert.strictEqual(q('knife'), Math.ceil(50 * 1.05) * rules.tableware.knife);
});
t('rules.cutlery "set": one cutlery-set line per diner in place of every fork and knife', () => withRules({ cutlery: 'set' }, () => {
  const o = E.compute(meal);
  assert.ok(!ids(o).includes('fork') && !ids(o).includes('knife'));
  const l = o.lines.find((l) => l.id === 'cutlery-set');
  assert.ok(l, 'a cutlery-set line');
  assert.strictEqual(l.qty, Math.ceil(50 * 1.05));
  assert.strictEqual(l.name, catalog.items['cutlery-set'].name);
  assert.ok(ids(o).includes('plate') && ids(o).includes('napkin'), 'the other pieces stay');
}));
t('rules.cutlery "set" with 2 sets per diner', () => withRules({ cutlery: 'set', cutlery_set_per_diner: 2 }, () => {
  assert.strictEqual(E.compute(meal).lines.find((l) => l.id === 'cutlery-set').qty, Math.ceil(50 * 1.05) * 2);
}));
t('rules.cutlery "set" at light refreshments (a fork only): still one set line', () => withRules({ cutlery: 'set' }, () => {
  const o = E.compute(Object.assign({}, meal, { event: { kind: 'brit', food: 'light' } }));
  assert.deepStrictEqual(ids(o).filter((id) => /fork|knife|cutlery/.test(id)), ['cutlery-set']);
}));
t('no food at all: no cutlery either way', () => withRules({ cutlery: 'set' }, () => {
  const o = E.compute(Object.assign({}, meal, { event: { kind: 'brit', food: 'none' } }));
  assert.deepStrictEqual(ids(o).filter((id) => /fork|knife|cutlery/.test(id)), []);
}));
t('the server copy of the engine is the same', () => {
  for (const f of ['engine.js', 'rules.json', 'catalog.json'])
    assert.strictEqual(fs.readFileSync(path.join(R, 'engine', f), 'utf8'), fs.readFileSync(path.join(R, 'supabase/functions/api/engine', f), 'utf8'), f);
});

// ---- no prices in the page (Noam 22.12: "אין מחירים באתר נקודה"; code, release 10) ----
const prices = (P, linesOut) => new Function('P', 'S', 'lines', line('const nis=') + '\n' + line('const NO_PRICE=') + '\n' + line('const priceTxt=') + '\n' + line('const priceOf=') + '\n' + block('function totals(){') +
  '\nreturn {priceOf, priceTxt, totals, NO_PRICE};')(P, { guests: 40, area: 'center' }, () => linesOut);

t('no product has a price in the page, and priceOf is always 0', () => {
  const f = prices({ a: {}, e: { p: 120 } }, []);
  for (const id of ['a', 'e', 'crew', 'dish']) assert.strictEqual(f.priceOf(id), 0, id);
  assert.strictEqual(f.priceTxt(0), 'את המחיר ייתן לכם הנציג');
});
t('the totals keep the count of items and add up nothing', () => {
  const T = prices({}, [{ id: 'a', q: 3 }, { id: 'e', q: 2 }]).totals();
  assert.deepStrictEqual([T.sub, T.del, T.vat, T.total, T.items], [0, 0, 0, 0, 5]);
});
t('the live catalog never asks for price_ils', () => {
  assert.ok(!/price_ils/.test(html));
});

// ---- the bar's picture ----
const pics = (eo) => new Function('engOut', 'esc', 'src', 'tsrc', 'P', 'GLYPH', line('const isDrinksBar=') + '\n' + line('const barPic=') + '\n' + line('const thumb=') + '\nreturn {barPic, thumb};')(
  () => eo, (s) => String(s), (k, z) => `assets/products/f-${k}-${z || 'sun'}.webp`, (k) => `assets/products/t/f-${k}-sun.webp`, { bar: { q: 'bar', img: '' }, umb: { q: 'umb' } }, {});
const cat = catalog.items;
t('a style\'s bar model shows its own picture, with the app\'s bar behind it', () => {
  const p = pics({ lines: [{ id: 'bar-white', img: cat['bar-white'].img }] });
  assert.strictEqual(p.barPic(), cat['bar-white'].img);
  const h = p.thumb('bar');
  assert.ok(h.includes('src="' + cat['bar-white'].img + '"') && h.includes('data-fb="assets/products/t/f-bar-sun.webp"'), h);
});
t('the rustic bar, or a model with no picture: the app\'s own bar', () => {
  assert.strictEqual(pics({ lines: [{ id: 'bar', img: cat.bar.img }] }).barPic(), '');
  assert.strictEqual(pics({ lines: [{ id: 'bar-black', img: null }] }).barPic(), '');
  assert.strictEqual(pics({ lines: [{ id: 'bar-greek', img: 'https://elsewhere.example/x.jpg' }] }).barPic(), '', 'only Caesar\'s own site');
  assert.ok(pics(null).thumb('bar').includes('src="assets/products/t/f-bar-sun.webp"'));
});
t('a picture that doesn\'t load is swapped once by one listener', () => {
  assert.ok(/document\.addEventListener\('error',e=>\{const im=e\.target;if\(!im\|\|im\.tagName!=='IMG'\|\|!\('fb' in im\.dataset\)\)return;const fb=im\.dataset\.fb;delete im\.dataset\.fb;/.test(html));
});
t('the list rows from the spec carry the fallback (the bar row gets the app\'s bar)', () => {
  const S = require(path.join(R, 'spec', 'spec.js'));
  const l = { id: 'bar-white', name: cat['bar-white'].name, q: 1, reason: '' };
  assert.ok(S.rowHTML(l, cat['bar-white'].img, 'assets/products/f-bar-sun.webp').includes('data-fb="assets/products/f-bar-sun.webp"'));
  assert.ok(S.rowHTML(l, cat['bar-white'].img).includes('data-fb=""'), 'no fallback: a plain mark');
  assert.ok(/CaesarSpec\.rowHTML\(l,l\.img\|\|'',isDrinksBar\(l\.id\)\?tsrc\(P\.bar\.q\):''\)/.test(html));
});
console.log(n, 'tests passed');
