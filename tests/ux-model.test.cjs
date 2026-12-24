// UX 23.12, "דגם אחר": a table or chair model from Caesar's site (engine/site-catalog.json, per_table from the engine team) in
// place of the app's own. The app's piece goes into off, the site model takes its line, counted as the engine counts: tables from the
// seated guests and the model's per_table, chairs as many as the engine's. The order carries the model in site[] with that count.
'use strict';
const assert = require('assert'), fs = require('fs');
const app = fs.readFileSync('index.html', 'utf8') + '\n' + fs.readFileSync('ui/catalog.js', 'utf8'); // the models live in ui/catalog.js (speed budget, 23.12)
const pick = (re) => { const m = re.exec(app); assert.ok(m, String(re)); return m[0]; };
const E = require('../engine/engine.js'); E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
const g = {};
new Function('g', 'E', `const S=g.S,P=g.P,SITE_TB=['site-t'],SITE_CH=['site-c'],ENG_OK=true,CaesarEngine=E;
  let modelOn,modelOff,modelLines;${pick(/^modelOn=[^\n]*/m)};${pick(/^modelOff=[^\n]*/m)};${pick(/^modelLines=function\(inp,o\)\{[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*/m)}
  g.modelOn=modelOn;g.modelOff=modelOff;g.modelLines=modelLines`)(Object.assign(g, {
  S: { layout: '', pick: { table: 'tb-oak', chair: 'ch-byron', tbs: 'site-t', chs: 'site-c', x: {} } },
  P: { 'site-t': { n: 'שולחן זהב טופ מראה', pt: 10, d: '240/120 ס״מ' }, 'site-c': { n: 'כיסא שבלי לבן', d: '' } },
}), E);
assert.deepStrictEqual(g.modelOff(), ['tb-oak', 'ch-byron'], 'the app\'s table and chair go into off');
const inp = { guests: 60, event: { layout: 'rows' }, table: 'tb-oak', chair: 'ch-byron', off: g.modelOff() };
const o = E.compute(inp);
assert.ok(!o.lines.some((l) => l.id === 'tb-oak' || l.id === 'ch-byron'), 'the engine leaves the app\'s pieces out');
const m = g.modelLines(inp);
assert.strictEqual(m[0].id, 'site-t'); assert.strictEqual(m[0].qty, Math.ceil(o.seated / 10)); assert.strictEqual(m[0].rule, 'per_table.site');
assert.strictEqual(m[0].reason, `${o.seated} אורחים ליד שולחנות, עד 10 לשולחן`, 'the engine\'s own words, so the other languages read it too');
assert.strictEqual(m[1].id, 'site-c'); assert.strictEqual(m[1].qty, o.chairs); assert.strictEqual(m[1].rule, 'spare_pct');
g.S.layout = 'bar'; assert.deepStrictEqual(g.modelOff(), [], 'a standing event has bar tables, no model'); g.S.layout = '';
g.S.pick.tbs = 'site-x'; assert.deepStrictEqual(g.modelOff(), ['ch-byron'], 'an id that is not a site table is ignored'); g.S.pick.tbs = 'site-t';
// the seating diagram reads the model's table line (rule per_table.*) and chair line (spare_pct)
global.window = {}; require('../viz/seatplan.js');
const sp = (window.CaesarSeatPlan || window.SeatPlan || Object.values(window).find((v) => v && typeof v.build === 'function'));
if (sp && typeof sp.build === 'function') {
  const out = { ...o, lines: m.concat(o.lines), tables: m[0].qty, per_table: 10 };
  const plan = sp.build(out, { layout: 'rows', guests: 60 });
  assert.strictEqual(plan.tables, m[0].qty, 'the diagram draws the model\'s tables');
}
// the screen: the order sends the model with its count, choosing the app's piece again drops the model, no prices
assert.ok(/input:sp\.engine\?engineInput\(\):undefined/.test(app), 'the order carries the models in site[]');
assert.ok(/S\.pick\.chs='';if\(S\.pick\.chair!==id\)/.test(app) && /S\.pick\.tbs='';if\(S\.pick\.table!==id\)/.test(app));
assert.ok(/^let CAT=\{\}[^\n]*modelOn=\(\)=>'',modelOff=\(\)=>\[\],modelLines=\(\)=>\[\],modelLine=\(\)=>''/m.test(app), 'until ui/catalog.js is there, no model is known');
assert.ok(/i\.group==='tables'&&pt>0&&pt<=40&&!i\.with_chairs\)/.test(app), 'only a table with its count and no chairs of its own is a model');
assert.ok(/i\.group==='seating'&&\/כיסא גובה רגיל\/\.test\(i\.site_category\|\|''\)&&!\/\^\(הדום\|שרפרף\|פוף\)\/\.test/.test(app), 'only a dining chair is a chair model: poufs, stools, kids\' and bride chairs are add-ons');
assert.ok(!/with_chairs\)\)return/.test(app), 'any other site table is not dropped: it is an ordinary add-on, so every site piece can be picked');
assert.ok(/i\.site=m\.map\(l=>\(\{id:l\.id,q:l\.qty\}\)\)\.concat\(i\.site\)/.test(app), 'the model goes first in site[], so the server counts it and not an added site table');
assert.ok(/removed:\(o\.removed\|\|\[\]\)\.filter\(r=>!gone\.has\(r\.id\)\)/.test(app), 'the app\'s piece the model replaced is not "removed at your request"');
assert.ok(/for\(const k of \['tbs','chs'\]\)if\(modelOn\(k\)\)shown\.add\(S\.pick\[k\]\)/.test(app), 'the model is not counted as an item we added');
const ml = pick(/^modelLine=k=>[^\n]*\n[^\n]*\n[^\n]*/m);
assert.ok(!/priceTxt|priceOf|₪/.test(ml) && /בציור מופיע שולחן דומה/.test(ml), 'no prices; the drawing is said to show a similar table');
const lang = fs.readFileSync('chat/lang.js', 'utf8');
for (const w of ['דגם מהאתר של קיסר', 'בציור מופיע שולחן דומה.', 'בציור מופיע כיסא דומה.', 'להחליף', 'לבטל', 'שולחן אחר מהאתר של קיסר', 'כיסא אחר מהאתר של קיסר', 'דגם אחר: שולחנות', 'דגם אחר: כיסאות']) assert.ok(lang.includes(`'${w}':[`), w);
// engine 24.12 (sample run): the cloths follow the site table, the same as the server (tests/lines.test.mts)
{
  const c = {};
  new Function('c', `let CL=c.cl,OFF=[];const engineIn=()=>({cloth:CL,off:OFF}),CaesarEngine={catalog:{tablecloth:{name:'מפת כותנה'}}};let clothFor;${pick(/^clothFor=\(t,ls\)=>\{[^\n]*\n[^\n]*\n[^\n]*/m)};c.f=(cl,t,ls,off=[])=>{CL=cl;OFF=off;return clothFor(t,ls)}`)(c);
  const t = { id: 'site-t', qty: 6, group: 'tables' }, cloth = { id: 'tablecloth', qty: 8, rule: 'cloth' }, other = { id: 'chair', qty: 63 };
  const q = (ls) => ls.filter((l) => l.id === 'tablecloth').map((l) => l.qty);
  assert.deepStrictEqual(q(c.f(true, t, [cloth, other])), [6], 'one cloth per site table when the customer asked for cloths');
  assert.deepStrictEqual(q(c.f('style', t, [cloth, other])), [6], 'the style brings them too');
  assert.deepStrictEqual(q(c.f(false, t, [cloth, other])), [], 'none only because the app table needed one');
  assert.deepStrictEqual(q(c.f(true, t, [other])), [6], 'the app table came with its cloth: the site table gets the cloths asked for');
  assert.strictEqual(c.f(true, t, [other]).find((l) => l.id === 'tablecloth').name, 'מפת כותנה', 'named as the engine names it');
  assert.deepStrictEqual(q(c.f(false, t, [other])), []);
  assert.deepStrictEqual(c.f(true, undefined, [cloth, other]), [cloth, other], 'no site table: the engine\'s cloths stand');
  assert.deepStrictEqual(q(c.f(true, t, [other], ['tablecloth'])), [], 'cloths the customer took out stay out (edge check 24.12)');
}
console.log('ok ux model (another table or chair from Caesar\'s site, counted as the engine counts)');
