// release 14, UX list walk 29.12 (a wedding for 100 on a phone): a chair or table model from Caesar's site ("דגם אחר") keeps the
// customer's own count, its card has − and + and its sheet has "דגם אחר" and the way back, its remove really removes, and what the
// customer took off stays one tap away after its toast. A piece with no room asks the rep in the whole-catalog sheet too.
'use strict';
const assert = require('assert'), fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8'), cat = fs.readFileSync('ui/catalog.js', 'utf8'), app = html + '\n' + cat;
const pick = (src, re, what) => { const m = re.exec(src); assert.ok(m, what || String(re)); return m[0]; };
const E = require('../engine/engine.js'); E.use(require('../engine/rules.json'), require('../engine/catalog.json'));
const g = {};
new Function('g', 'E', `const S=g.S,P=g.P,SITE_TB=['site-t'],SITE_CH=['site-c'],ENG_OK=true,CaesarEngine=E;
  let modelOn,modelOff,modelLines;${pick(cat, /^modelOn=[^\n]*/m)};${pick(cat, /^modelOff=[^\n]*/m)};${pick(cat, /^modelLines=function\(inp,o\)\{[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*/m)}
  ${pick(html, /const handIn=\(\)=>\{[^\n]*/, 'handIn')}
  g.modelOn=modelOn;g.modelOff=modelOff;g.modelLines=modelLines;g.handIn=handIn`)(Object.assign(g, {
  S: { layout: '', pick: { table: 'tb-oak', chair: 'ch-byron', tbs: '', chs: 'site-c', x: {} }, hq: { 'ch-byron': 90, bin: 25 } },
  P: { 'site-t': { n: 'שולחן זהב', pt: 10 }, 'site-c': { n: 'כיסא שבלי לבן' } },
}), E);
// the engine never gets a count for the app's chair while a site model stands in for it (it read that as no chairs at all)
// and the customer's count travels under the model's own id, so the rep and both mails get it (#1094 on the server; the engine ignores a site id)
assert.deepStrictEqual(g.handIn(), { bin: 25, 'site-c': 90 }, 'the app chair\'s count goes to the server under the model\'s id, not the app chair\'s');
const inp = { guests: 100, event: { layout: 'rows' }, table: 'tb-oak', chair: 'ch-byron', off: g.modelOff(), hand_qty: g.handIn() };
const o = E.compute(inp), m = g.modelLines(inp, o), c = m.find((l) => l.id === 'site-c');
assert.ok(o.chairs > 0, 'the engine still counts the chairs');
assert.ok(c && c.qty === 90, 'the model takes the customer\'s 90, as the app chair had it');
assert.strictEqual(c.reason, `90 כמו שקבעתם (לפי החישוב שלנו: ${o.chairs})`, 'the rep reads that the customer set it, with our number beside it');
g.S.hq['ch-byron'] = 0; assert.ok(!g.modelLines(inp, o).some((l) => l.id === 'site-c'), 'a 0 takes the model\'s chairs off');
assert.deepStrictEqual(g.handIn(), { bin: 25, 'site-c': 0 }, 'a 0 on the model reaches the server too, so its line comes off there');
delete g.S.hq['ch-byron']; assert.strictEqual(g.modelLines(inp, o).find((l) => l.id === 'site-c').qty, o.chairs, 'with no count of theirs, the engine\'s');
g.S.pick.chs = ''; g.S.hq['ch-byron'] = 80; assert.deepStrictEqual(g.handIn(), { 'ch-byron': 80, bin: 25 }, 'with the app\'s own chair, its count goes to the engine as before');
// the screen
assert.ok(/mk=mdlKind\(id\),sq=site&&!mk/.test(html) && /qf=mk\?'modelQty'/.test(html), "the model's card has − and +");
assert.ok(/modelOn\('chs'\)===id\|\|/.test(html) && /modelOn\('tbs'\)===id\|\|/.test(html), 'the model sits where the chairs and tables sit, not at the end');
assert.ok(/if\(mdlKind\(id\)\)return modelItem\(id,l\)/.test(html), "a model's card opens its own sheet");
const mi = pick(html, /function modelItem\(id,l\)\{[\s\S]*?\n\/\/ \(release 14\) what the customer took off/, 'modelItem');
assert.ok(/openCat\('',k\)/.test(mi) && /'דגם אחר'/.test(mi) && /'לחזור ל\{x\}'/.test(mi) && /modelSet\(k,''\)/.test(mi) && /vzMdlDrawn\(k,id\)\?tu\('בהדמיה מופיע הדגם שבחרתם\.'\):tu\(k==='tbs'\?'בציור מופיע שולחן דומה\.':'בציור מופיע כיסא דומה\.'\)/.test(mi), 'its sheet: another model, the way back, and whether the drawing shows that model or a similar piece (vzMdlDrawn, viz-update-picture)');
assert.ok(/const mk=mdlKind\(id\);if\(mk\)\{const a=mdlApp\(mk\);S\.hq=Object\.assign\(\{\},S\.hq,\{\[a\]:0\}\)/.test(html), "its remove takes the chairs to 0 (it said 'removed' and changed nothing)");
assert.ok(/\$\{shopOff\(\)\}\$\{shopRows\(\)\}/.test(html) && /function offBack\(id\)/.test(html), 'what they took off opens the add list, one tap to bring back');
assert.ok(/function catPick\(id\)\{if\(typeof noRoom==='function'&&noRoom\(id\)\)\{askRoom\(id,1\)/.test(cat), "the catalog sheet's + on a piece with no room asks the rep");
assert.ok(/toast\(tu\('בחרתם \{x\}\.'\)\.replace\('\{x\}',pn\(id\)\)\+' '\+\(dr\?tu\('בהדמיה מופיע הדגם שבחרתם\.'\)/.test(cat), 'a new model says what changed and whether the drawing shows it (vzMdlDrawn)');
// walk 3: a piece taken to 0 and put back with its + in "להוסיף עוד" within the toast's 8 seconds lost its "להחזיר",
// which would have taken it out again (both are the same on/off switch)
{ const box = { dataset: { k: 'undo', id: 'cdl' } }; let hid = 0;
  new Function('$', 'hideToast', `${pick(html, /const undoOff=id=>\{[^;]*;[^}]*\}/, 'undoOff')};undoOff('x');undoOff('cdl')`)(() => box, () => hid++);
  assert.strictEqual(hid, 1, "only the same piece's undo goes"); }
assert.ok(/t\.dataset\.k='undo';t\.dataset\.id=id;/.test(html), 'the undo toast knows its piece');
assert.ok(/if\(was&&!isOn\(id\)\)undoToast\(id,null,nm\);else if\(isOn\(id\)&&typeof undoOff==='function'\)undoOff\(id\)/.test(html) && /else\{delete x\[id\];if\(typeof undoOff==='function'\)undoOff\(id\)\}/.test(html) && /setAdd\(id\);if\(isOn\(id\)&&typeof undoOff==='function'\)undoOff\(id\);openCat\(\)/.test(html), 'a + from the add row, the catalog or the engine piece takes the old undo away');
// walk 3: 30 to 40 guests brought a lounge corner and a bar table onto the list with no word; the toast names them now
{ let said = ''; const S = { guests: 40, hq: { 'ch-byron': 33 }, pick: { chair: 'ch-byron', table: 'tb-oak' } }, box = { m: '', v: [{ id: 'ch-byron', n: 'כיסא' }, { id: 'bin', n: 'פח' }] };
  const code = pick(html, /let GS0=0,GL0=null;const glIds=[^\n]*\nfunction guestsDone\(\)\{[^\n]*\n[^\n]*\n[^\n]*/, 'guestsDone');
  new Function('S', 'box', 'shName', 'tu', 'tuAll', 'closeSheet', 'toast', 'const shopLines=()=>box.v,shNm=k=>k,modelOn=k=>k==="chs"?box.m:"";' + code +
    "\n;GS0=30;GL0=glIds();box.v=[{id:'ch-byron',n:'כיסא'},{id:'sofa',n:'ספה'},{id:'hibar',n:'שולחן בר'}];guestsDone()")(
    S, box, (l) => l.n, (x) => x, (x) => x, () => {}, (m) => { said = m; });
  assert.strictEqual(said, 'הרשימה עודכנה ל־40 אורחים. הכמויות ששיניתם בעצמכם נשארו כמו שהן: כיסא (33). נוספו בגלל מספר האורחים: ספה, שולחן בר. ירדו בגלל מספר האורחים: פח.', said); }
// with a site model for the chairs the kept count is named as the model the card shows, not the app chair behind it
{ let said = ''; const S = { guests: 40, hq: { 'ch-byron': 20 }, pick: { chair: 'ch-byron', table: 'tb-oak' } }, box = { m: 'site-c', v: [{ id: 'site-c', n: 'כיסא אופרה' }] };
  const code = pick(html, /let GS0=0,GL0=null;const glIds=[^\n]*\nfunction guestsDone\(\)\{[^\n]*\n[^\n]*\n[^\n]*/, 'guestsDone');
  new Function('S', 'box', 'shName', 'tu', 'tuAll', 'closeSheet', 'toast', 'const shopLines=()=>box.v,shNm=k=>k,modelOn=k=>k==="chs"?box.m:"";' + code +
    "\n;GS0=30;GL0=glIds();guestsDone()")(S, box, (l) => l.n, (x) => x, (x) => x, () => {}, (m) => { said = m; });
  assert.strictEqual(said, 'הרשימה עודכנה ל־40 אורחים. הכמויות ששיניתם בעצמכם נשארו כמו שהן: כיסא אופרה (20).', said); }
// every new line in four languages
global.window = global; require('../chat/lang.js');
for (const k of ['בחרתם {x}.', 'חזרנו ל{x}.', 'לחזור ל{x}', 'החזרנו לרשימה:', 'הכמויות ששיניתם בעצמכם נשארו כמו שהן.', 'פריטים שהוצאתם', 'ברשימה יופיע הדגם שבחרתם.', 'נוספו בגלל מספר האורחים:', 'ירדו בגלל מספר האורחים:', 'ועוד {n}', 'הכמויות ששיניתם בעצמכם נשארו כמו שהן:', 'בציור מופיע כיסא דומה.', 'בציור מופיע שולחן דומה.'])
  assert.ok(Array.isArray(global.TR[k]) && global.TR[k].length === 3, 'translated: ' + k);
console.log('ok ux list walk: site models keep the customer\'s count and a way back, removed pieces come back (release 14)');
