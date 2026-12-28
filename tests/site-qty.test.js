// Run: node tests/site-qty.test.js — a piece picked from Caesar's site list takes − and + like the app's pieces (28.12 night, engine's card sweep).
// Before: every site piece went out as one (siteIn q:1) and its card showed the count read-only, so "10 white Napoleon chairs from the
// site" could not be ordered. Now S.add[id] holds the count (true = 1), siteIn sends it, and the card's − and + change it.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const cat = fs.readFileSync('ui/catalog.js', 'utf8'), html = fs.readFileSync('index.html', 'utf8');
const line = cat.split('\n').find(l => l.startsWith('siteIn='));
const ctx = { S: { add: { 'site-935': 7, 'site-1486': true, 'site-1': false, 'site-2': 9000, cloth: true, 'site-3': 0 } }, P: { 'site-935': {}, 'site-1486': {}, 'site-1': {}, 'site-2': {}, 'site-3': {} } };
vm.createContext(ctx); vm.runInContext('var siteIn;' + line + ';this.siteIn=siteIn;', ctx);
assert.deepEqual(JSON.parse(JSON.stringify(ctx.siteIn())), [{ id: 'site-935', q: 7 }, { id: 'site-1486', q: 1 }, { id: 'site-2', q: 5000 }], 'a count goes out as it is, true as one, at most 5000, off pieces not at all');
// the card: a site piece on the list has − and + wired to siteQty, the model table or chair does not
assert.ok(/sq=site&&!!P\[id\]&&!!\(S\.add&&S\.add\[id\]\)&&modelOn\('tbs'\)!==id&&modelOn\('chs'\)!==id/.test(html), 'a site piece on the list gets the steppers, the site model does not');
assert.ok(/onclick="\$\{qf\}\('\$\{id\}',-1\)">−<\/button>/.test(html) && /onclick="\$\{qf\}\('\$\{id\}',1\)">\+<\/button>/.test(html), 'both buttons call the right counter');
// siteQty: +1 from one is two, the minus at one takes the piece off the usual way
const fn = html.slice(html.indexOf('function siteQty('), html.indexOf('\n', html.indexOf('function siteQty(')));
const removed = []; const c2 = { S: { add: { 'site-935': true } }, shRemove: (id) => removed.push(id), keep: () => {} };
vm.createContext(c2); vm.runInContext(fn + ';this.siteQty=siteQty;', c2);
c2.siteQty('site-935', 1); assert.equal(c2.S.add['site-935'], 2); c2.siteQty('site-935', -1); assert.equal(c2.S.add['site-935'], 1);
c2.siteQty('site-935', -1); assert.deepEqual(removed, ['site-935'], 'the minus at one takes it off (its toast offers "להחזיר")');
c2.S.add['site-935'] = 4999; c2.siteQty('site-935', 5); assert.equal(c2.S.add['site-935'], 5000, 'never above what the server takes');
console.log('site qty: 3 checks passed');
