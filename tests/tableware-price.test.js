// Run: node tests/tableware-price.test.js
// The builder's tableware card costs what the engine's set costs (UX night pass 12.12): the full set at a meal,
// its share by pieces per guest at light refreshments (plate, fork, 2 cups, napkin = 5 of 9) and with no food (cups and napkin = 3 of 9).
const assert = require('assert'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const E = require(path.join(R, 'engine', 'engine.js')); E.use(require(path.join(R, 'engine', 'rules.json')), require(path.join(R, 'engine', 'catalog.json')));
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const line = (head) => { const a = html.indexOf(head); assert.ok(a >= 0, 'not found in index.html: ' + head); return html.slice(a, html.indexOf('\n', a)); };
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const make = (input) => new Function('window', 'engOut', 'P', 'S', line('const setShare=') + '\n' + line('const priceOf=') + '\nreturn priceOf;')(
  { CaesarEngine: E }, () => (input ? E.compute(input) : null), { dish: { p: 14 }, umb: { p: 90 } }, { guests: 60 });
const ev = (food) => ({ guests: 60, event: { kind: 'brit', food }, want: [], mine: [] });

t('a meal: the full set price', () => assert.equal(make(ev('served'))('dish'), 14));
t('light refreshments: 5 of the 9 pieces', () => assert.equal(make(ev('light'))('dish'), Math.round(14 * 5 / 9)));
t('no food: cups and napkin, 3 of the 9 pieces', () => assert.equal(make(ev('none'))('dish'), Math.round(14 * 3 / 9)));
t('engine not loaded yet, or tableware off: the card keeps its own price', () => {
  assert.equal(make(null)('dish'), 14);
  assert.equal(make(Object.assign(ev('light'), { tableware: 'no' }))('dish'), 14);
});
t('Caesar priced the sets (rules.json set_price, question 24): his price wins over the share', () => {
  const R0 = E.rules; E.use(Object.assign({}, R0, { set_price: { light: 9, none: 4 } }), require(path.join(R, 'engine', 'catalog.json')));
  try {
    assert.equal(make(ev('light'))('dish'), 9);
    assert.equal(make(ev('none'))('dish'), 4);
    assert.equal(make(ev('served'))('dish'), 14, 'a meal keeps the full set price');
  } finally { E.use(R0, require(path.join(R, 'engine', 'catalog.json'))); }
});
t('a set price of 0 or a missing one keeps the share', () => {
  const R0 = E.rules; E.use(Object.assign({}, R0, { set_price: { light: 0 } }), require(path.join(R, 'engine', 'catalog.json')));
  try { assert.equal(make(ev('light'))('dish'), Math.round(14 * 5 / 9)); assert.equal(make(ev('none'))('dish'), Math.round(14 * 3 / 9)); }
  finally { E.use(R0, require(path.join(R, 'engine', 'catalog.json'))); }
});
t('whole shekels at every full-set price, never below 1 (coordinator 14.12, so item prices can never show agorot)', () => {
  for (let p = 1; p <= 60; p++) for (const food of ['light', 'none']) {
    const f = new Function('window', 'engOut', 'P', 'S', line('const setShare=') + '\n' + line('const priceOf=') + '\nreturn priceOf;')(
      { CaesarEngine: E }, () => E.compute(ev(food)), { dish: { p } }, { guests: 60 });
    const v = f('dish');
    assert.ok(Number.isInteger(v) && v >= 1 && v <= p, `full set ${p}, ${food}: ${v}`);
  }
});
t('other cards are unchanged', () => assert.equal(make(ev('light'))('umb'), 90));
t('the card names the set it prices', () => {
  assert.ok(/t==='light'\?'סט כיבוד קל לסועד'/.test(html));
});
console.log(n, 'tests passed');
