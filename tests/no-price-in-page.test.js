// Run: node tests/no-price-in-page.test.js
// Noam 22.12: "גם ללקוח וגם לא לצוות קיסר בשלב הזה אין מחירים באתר נקודה". Hiding prices on screen is not enough:
// nothing the browser downloads may carry a price, a delivery fee or the crew rate (code, release 10).
// This test fails if a price comes back into the page, the engine files or the catalog the page loads.
const assert = require('assert'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(R, f), 'utf8');
const html = read('index.html');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const objAt = (head) => { const a = html.indexOf(head); assert.ok(a >= 0, 'not found: ' + head); let d = 0, i = html.indexOf('{', a);
  for (let k = i; k < html.length; k++) { if (html[k] === '{') d++; else if (html[k] === '}' && --d === 0) return html.slice(i, k + 1); } return ''; };

t('the products table P has no price field', () => {
  const P = objAt('const P=');
  assert.ok(P.length > 500, 'P table found');
  assert.ok(!/[,{]\s*p\s*:\s*[\d.]/.test(P), 'a product carries p: (a price)');
});
t('the delivery areas carry names only', () => {
  const A = objAt('const AREAS=');
  assert.ok(!/\d{2,}/.test(A), 'a number in AREAS: ' + A);
});
t('no crew rate or price formula in the page', () => {
  assert.ok(!/15\*S\.guests|\/250\)\*250|setShare|setPrice/.test(html));
  assert.ok(/const priceOf=\(\)=>0;/.test(html));
});
t('the page never asks the database for price_ils', () => assert.ok(!/price_ils/.test(html)));
t('the totals add up nothing', () => {
  const a = html.indexOf('function totals(){'), b = html.indexOf('\n}\n', a), body = html.slice(a, b);
  assert.ok(/total:0/.test(body) && !/priceOf|AREAS|VAT/.test(body), body);
});
t('the engine files and catalogs the page loads hold no price', () => {
  for (const f of ['engine/rules.json', 'engine/catalog.json', 'engine/site-catalog.json']) {
    const s = read(f);
    assert.ok(!/"(p|price|price_ils|cost|set_price)"\s*:/.test(s), f);
    assert.ok(!/₪/.test(s), f);
  }
});
t('no shekel amount is written into the page itself', () => {
  for (const m of html.matchAll(/₪\s?\d|\d\s?₪/g)) assert.fail('shekel amount in page: ' + html.slice(m.index - 40, m.index + 20));
});
console.log(n + ' tests passed');
