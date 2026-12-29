// release 15, UX: what the engine offers and doesn't add (contract "offers": heaters and umbrellas when the chat only guessed the place,
// heaters at a morning or noon in April and November, #1095) leads "להוסיף עוד" at the engine's count with a short reason, and one tap
// adds it as the customer's own pick, so the engine's line (and the rep's) carries it and the count follows the guests.
'use strict';
const assert = require('assert'), fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8'), css = fs.readFileSync('ui/v2-screens.css', 'utf8'), lang = fs.readFileSync('chat/lang.js', 'utf8');
const pick = (re, what) => { const m = re.exec(html); assert.ok(m, what || String(re)); return m[0]; };
const E = require('../engine/engine.js'); E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
const base = { guests: 60, date: '2027-01-20', event: { layout: 'rows', setting: 'outdoor', time: 'evening', guessed: ['setting'] }, table: 'tb-oak', chair: 'ch-byron' };
// the page, with the engine's real output
const g = { S: { event: base.event, pick: { x: {} }, xMine: {} }, toasts: [], kept: 0 };
const inp = () => Object.assign({}, base, { want: Object.keys(g.S.pick.x).filter((k) => g.S.pick.x[k] === true), mine: Object.keys(g.S.xMine), off: Object.keys(g.S.pick.x).filter((k) => g.S.pick.x[k] === false) });
new Function('g', 'E', `const S=g.S,tu=x=>x,esc=x=>String(x),heL=()=>'',uiAct=(a,n)=>a+' '+n,shPic=id=>'<img data-id="'+id+'">',shNm=id=>({heater:'פטריית חימום',umb:'שמשיה'})[id]||id,
  unitQty=(id,q)=>q+' יחידות',engOut=()=>E.compute(g.inp()),engQ=id=>{const l=engOut().lines.find(l=>l.id===id);return l?l.qty:0},keep=()=>{g.kept++},toast=m=>g.toasts.push(m);
  ${pick(/const shOffers=[^\n]*/, 'shOffers')};${pick(/const offLead=[^\n]*/, 'offLead')};${pick(/function shopOffers\(\)\{[^\n]*\n[^\n]*/, 'shopOffers')}
  ${pick(/function takeOffer\(id\)\{[^\n]*\n[^\n]*/, 'takeOffer')}
  g.shOffers=shOffers;g.shopOffers=shopOffers;g.takeOffer=takeOffer`)(Object.assign(g, { inp }), E);
let row = g.shopOffers();
assert.ok(/אם האירוע בחוץ:<\/b> <span>פטריית חימום<\/span>, 12 יחידות/.test(row), 'a guessed place in January: the row offers 12 heaters, the CEO\'s 1 per 5, with its reason');
assert.ok(/onclick="takeOffer\('heater'\)" aria-label="להוסיף פטריית חימום"/.test(row), 'one + adds them');
g.takeOffer('heater');
assert.strictEqual(g.S.pick.x.heater, true); assert.strictEqual(g.S.xMine.heater, true);
assert.strictEqual(g.kept, 1); assert.deepStrictEqual(g.toasts, ['נוסף לרשימה: פטריית חימום (12).']);
assert.strictEqual(g.shopOffers(), '', 'once added, the offer row is gone');
let o = E.compute(inp());
assert.strictEqual(o.lines.find((l) => l.id === 'heater').qty, 12, 'the engine adds them at its own count, so the rep and both mails get the line');
assert.ok(!o.assumptions.some((a) => a.includes('לא נוספו שמשיות או פטריות חימום')), 'and the rep no longer reads that none were added');
g.S.pick.x.heater = false; assert.strictEqual(g.shopOffers(), '', 'taken off by hand afterwards, it is not offered again');
// an umbrella on a summer day, a guessed place; the count follows the guests
g.S.pick.x = {}; g.S.xMine = {}; base.date = '2027-07-20'; base.event = Object.assign({}, base.event, { time: 'day' }); g.S.event = base.event;
row = g.shopOffers(); assert.ok(/אם האירוע בחוץ:<\/b> <span>שמשיה<\/span>, 12 יחידות/.test(row), 'a summer day: 12 umbrellas offered');
g.takeOffer('umb'); base.guests = 80; assert.strictEqual(E.compute(inp()).lines.find((l) => l.id === 'umb').qty, 16, '80 guests: the umbrellas follow, 16');
base.guests = 60;
// a place the customer told: nothing is offered, and a tap on a stale offer does nothing
g.S.pick.x = {}; g.S.xMine = {}; base.event = Object.assign({}, base.event, { guessed: [] }); g.S.event = base.event;
assert.strictEqual(g.shopOffers(), ''); g.kept = 0; g.takeOffer('umb'); assert.strictEqual(g.kept, 0); assert.ok(!g.S.xMine.umb);
// the reason for #1095's April and November mornings, where the place is known: "אם יהיה קר:" (no lead about the place)
g.S.event = { setting: 'outdoor', time: 'noon' };
const lead = new Function('S', 'tu', pick(/const offLead=[^\n]*/) + ';return offLead()')(g.S, (x) => x);
assert.strictEqual(lead, 'אם יהיה קר:');
// the screen
assert.ok(html.includes("<h2 class=\"shadd\">${tu('להוסיף עוד')}</h2>${shopOffers()}${shopOff()}${shopRows()}"), 'the offers lead "להוסיף עוד"');
assert.ok(/ofs=new Set\(typeof shOffers==='function'\?shOffers\(\)\.map\(f=>f\.id\):\[\]\)/.test(html) && html.includes("if(id==='crew'||ofs.has(id))continue"), 'an offered piece shows once');
assert.ok(/\.shof\{[^}]*\}/.test(css) && /\.shofa\{[^}]*width:44px;height:44px/.test(css), 'a 44px + on each offer row');
for (const k of ['אם האירוע בחוץ:', 'אם יהיה קר:', 'נוסף לרשימה:']) assert.ok(lang.includes(`'${k}':[`), 'translated: ' + k);
console.log('ux-offers: ok');
