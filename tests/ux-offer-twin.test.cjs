// release 16, UX walk 29.12: while the heaters are only offered, the row at the top of "להוסיף עוד" is the one place to add them.
// Caesar's own "פטריית חימום" (a site item whose alias is the app's heater) used to keep its own + in "נוחות במקום" beside the offer.
'use strict';
const assert = require('assert'), fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const m = /function shopRows\(\)\{[^\n]*\n[^\n]*\n[^\n]*/.exec(html); assert.ok(m, 'shopRows');
const run = (offered, onIds) => new Function('ctx', `const {P,ENG_X,LG,SH_ROW}=ctx,shOffers=()=>ctx.offered.map(id=>({id,qty:12})),addIds=()=>['heater','site-h','site-flame','site-umb'],
  lgOf=()=>'comfort',isOn=id=>ctx.on.includes(id),engQ=id=>ctx.on.includes(id)?12:0,qtyOf=()=>1,shNm=id=>P[id].n,noRoom=()=>false,roomAsked=()=>false,
  tu=x=>x,uiCap=x=>x,esc=x=>String(x),heL=()=>'',shPic=()=>'',unitQty=(i,q)=>q+'',uiAct=(a,n)=>a+' '+n;${m[0]};return shopRows()`)({
  P: { heater: { n: 'פטריית חימום' }, 'site-h': { n: 'פטריית חימום', a: ['heater'] }, 'site-flame': { n: 'פטריית חימום להבה' }, 'site-umb': { n: 'שמשיה', a: ['umb'] } },
  ENG_X: ['heater'], LG: [['comfort', 'נוחות במקום']], SH_ROW: 8, offered, on: onIds });
let h = run(['heater'], []);
assert.ok(!/data-id|onclick="openItem\('site-h'\)"/.test(h.replace(/site-flame|site-umb/g, '')), 'offered: neither the heater nor its site twin has its own card in the group row');
assert.ok(/openItem\('site-flame'\)/.test(h), 'a different heater model stays');
assert.ok(/openItem\('site-umb'\)/.test(h), 'an umbrella that is not offered stays');
h = run(['heater'], ['site-h']);
assert.ok(/openItem\('site-h'\)/.test(h), 'a twin the customer already picked by hand still shows, with its count');
h = run([], []);
assert.ok(/openItem\('site-h'\)/.test(h), 'with nothing offered, the site heater is back');
console.log('ux-offer-twin: ok');
