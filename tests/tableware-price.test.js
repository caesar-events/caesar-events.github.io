// Run: node tests/tableware-price.test.js
// The tableware card once took its price from the engine's set (UX night pass 12.12). Since release 10 no price is in the page at all
// (Noam 22.12: "אין מחירים באתר נקודה"), so this test now checks that the share and set-price code is gone and the card asks the rep.
const assert = require('assert'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
t('no set share or set price is worked out in the page', () => {
  assert.ok(!/const setShare=|const setPrice=/.test(html));
  assert.ok(/const priceOf=\(\)=>0;/.test(html));
});
t('the engine rules hold no set price', () => {
  const rules = JSON.parse(fs.readFileSync(path.join(R, 'engine', 'rules.json'), 'utf8'));
  assert.ok(!('set_price' in rules));
});
console.log(n + ' tests passed');
