// release 14 walk (29.12, Hebrew at 1440): a chair model from Caesar's site ("דגם אחר") that the customer took off showed in the
// summary as "הורדנו לבקשתכם: כיסא נפוליאון לבן", our chair it stood in for. siteOut names the model there, and while the model is
// on the list our chair stays out of "removed" as before.
'use strict';
const assert = require('assert'), fs = require('fs');
const cat = fs.readFileSync('ui/catalog.js', 'utf8');
const pick = (re, what) => { const m = re.exec(cat); assert.ok(m, what || String(re)); return m[0]; };
const E = require('../engine/engine.js'); E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
const g = {};
new Function('g', 'E', `const S=g.S,P=g.P,SITE_TB=['site-t'],SITE_CH=['site-c'],ENG_OK=true,CaesarEngine=E,clothFor=(t,ls)=>ls,siteIn=()=>[],siteOver=()=>0;
  let modelOn,modelOff,modelLines,siteOut;${pick(/^modelOn=[^\n]*/m)};${pick(/^modelOff=[^\n]*/m)};${pick(/^modelLines=function\(inp,o\)\{[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*/m)}
  ${pick(/^siteOut=[^\n]*\n[^\n]*/m, 'siteOut')}
  g.modelOff=modelOff;g.siteOut=siteOut`)(Object.assign(g, {
  S: { layout: '', pick: { table: 'tb-oak', chair: 'ch-nap', tbs: '', chs: 'site-c', x: {} }, hq: { 'ch-nap': 0 } },
  P: { 'site-t': { n: 'שולחן זהב', pt: 10 }, 'site-c': { n: 'כיסא אופרה לבן' } },
}), E);
const inp = { guests: 40, event: { layout: 'rows' }, table: 'tb-oak', chair: 'ch-nap', off: g.modelOff(), hand_qty: { 'site-c': 0 } };
let o = g.siteOut(E.compute(inp));
assert.ok(!o.lines.some((l) => l.id === 'site-c' || l.id === 'ch-nap'), 'taken off: no chairs in the list');
assert.deepStrictEqual(o.removed.filter((r) => /^(site-c|ch-nap)$/.test(r.id)).map((r) => [r.id, r.name]), [['site-c', 'כיסא אופרה לבן']], 'the summary names the model the customer took off');
// with the model on the list, our chair is not "removed" at all
g.S.hq = { 'ch-nap': 41 };
o = g.siteOut(E.compute(Object.assign({}, inp, { hand_qty: { 'site-c': 41 } })));
assert.strictEqual(o.lines.find((l) => l.id === 'site-c').qty, 41);
assert.ok(!o.removed.some((r) => /^(site-c|ch-nap)$/.test(r.id)), 'nothing reads as removed while the model is listed');
// our own chair taken off (no model): named as before
g.S.pick.chs = ''; g.S.hq = {};
o = g.siteOut(E.compute({ guests: 40, event: { layout: 'rows' }, table: 'tb-oak', chair: 'ch-nap', off: ['ch-nap'] }));
assert.ok(o.removed.some((r) => r.id === 'ch-nap'), 'our chair, when it is the one taken off');
console.log('ux-model-removed: ok');
