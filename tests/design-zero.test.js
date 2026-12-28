// Release 10, design: a 0 the customer sets for the tables or the chairs stays a 0, on the page and in the picture's order (code's review 28.12:
// nTables and nChairs read a number, not truthiness). The minus at the last one takes it to 0 with "להחזיר", which hands the count back to the engine.
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const line = (start) => { const i = html.indexOf(start); assert.ok(i >= 0, start); return html.slice(i, html.indexOf('\n', i)).replace(/\s*\/\/.*$/, ''); };
const tSrc = line('const nTables=()=>'), cSrc = line('const nChairs=()=>');
const mk = (S, out) => new Function('S', 'engOut', 'SEATS', tSrc.replace(/,nBar=.*$/, ';') + '\n' + cSrc.replace(/,perTable=.*$/, ';') + '\nreturn{nTables,nChairs};')(S, () => out, 10);

// 1. the customer's own 0 is a 0
let f = mk({ guests: 30, layout: 'rows', pick: { table: 't1', chair: 'c1' }, hq: { t1: 0, c1: 0 } }, { tables: 3, chairs: 30 });
ok(f.nTables() === 0 && f.nChairs() === 0, 'a 0 set by hand stays 0');
// 2. a count set by hand wins over the engine's
f = mk({ guests: 30, layout: 'rows', pick: { table: 't1', chair: 'c1' }, hq: { c1: 33 } }, { tables: 3, chairs: 30 });
ok(f.nChairs() === 33 && f.nTables() === 3, 'the hand count wins, the other keeps the engine\'s');
// 3. the engine's own 0 is a number too, and no number falls back to the guests
f = mk({ guests: 30, layout: 'rows', pick: { table: 't1', chair: 'c1' } }, { tables: 0, chairs: 0 });
ok(f.nTables() === 0 && f.nChairs() === 0, 'an engine 0 is not the default count');
f = mk({ guests: 30, layout: 'rows', pick: { table: 't1', chair: 'c1' } }, null);
ok(f.nTables() === 3 && f.nChairs() === 30, 'with no engine, the guests decide');
// 4. a standing event keeps its own count
f = mk({ guests: 30, layout: 'bar', pick: { table: 't1', chair: 'c1' }, hq: { t1: 0 } }, { tables: 0, chairs: 0 });
ok(f.nTables() === 3 && f.nChairs() === 30, 'bar layout is not touched');
// 5. the minus reaches 0 for a seat, with an undo that gives the count back; the picture gets the page's numbers
ok(/n=Math\.max\(0,Math\.min\(1000,cur\+d\)\),seat=CHAIRS\.includes\(id\)\|\|TABLES\.includes\(id\);/.test(html), 'the minus floor is 0');
ok(html.includes("if(!n&&seat){keep();undoToast(id,k=>{delete S.hq[k];keep()});return}"), 'the last one off offers "להחזיר"');
ok(html.includes("b.onclick=()=>{hideToast();(back||choose)(id)}"), 'the undo runs the given way back');
ok(html.includes("CaesarViz.plan({...eo,lines,...(S.layout!=='bar'&&typeof nTables==='function'?{tables:nTables(),chairs:nChairs()}:{})}"), 'the picture is ordered with the page\'s counts');
console.log(`design-zero: ${n} checks passed`);
// 6. every card the engine counts gets − and +, and every sheet offers "להסיר מהאירוע" (UX walk 28.12); the bar's notice names the engine's model
const ok2 = (c, m) => { assert.ok(c, m); console.log('ok - ' + m); };
ok2(html.includes("hq=HANDQ()&&(P[id]||Object.keys(engCat(id)).length)&&!/^site-/.test(id)&&!l.items&&!l.parts;"), 'cards the engine added have steppers');
ok2(html.includes('function shRemove(id)') && html.includes("tu('להסיר מהאירוע')"), 'the sheet has a remove link');
ok2(html.includes("if(!b.querySelector('.shrm'))b.insertAdjacentHTML('beforeend',shRmLink(id))"), 'the app\'s own sheet gets the link too');
ok2(html.includes("engToggle(id);undoToast(id,k=>engToggle(k),nm)"), 'a piece the engine added comes back with "להחזיר"');
ok2(html.includes("nm=id==='bar'&&typeof barNm==='function'?barNm():''"), 'the bar notice takes the listed model\'s name');
ok2(html.includes("if(!n){delete S.hq[id];shRemove(id);return}"), 'the minus at one removes the same way as the link');
const lang = fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8');
ok2(/'להסיר מהאירוע':\['Remove from the event','Убрать из мероприятия','إزالة من المناسبة'\]/.test(lang), 'the link is in four languages');
// 7. engine's report 28.12: after the bar comes off, the row card and the notice still name the style's model (from removed[]); site pieces take the engine's CN names
ok2(/const barNm=\(\)=>\{const o=engOut\(\),b=o&&\(\[\.\.\.\(o\.lines\|\|\[\]\),\.\.\.\(o\.removed\|\|\[\]\)\]\)\.find\(l=>isDrinksBar\(l\.id\)&&l\.id!=='bar'\)/.test(html), 'the bar name reads listed and removed lines');
{ const i = html.indexOf('const barNm='), src = html.slice(i, html.indexOf('\n', i)).replace(/\s*\/\/.*$/, '');
  const f = new Function('engOut', 'isDrinksBar', 'uiLn', src + ';return barNm')(() => ({ lines: [], removed: [{ id: 'bar-white', name: 'בר משקאות לבן' }] }), (id) => /^bar(-|$)/.test(id), () => '');
  ok2(f() === 'בר משקאות לבן', 'a removed white bar is still called the white bar'); }
ok2(html.includes("const shNm=id=>shName({id});") && html.includes("l.id==='bar'&&typeof barNm==='function'&&barNm()||uiNm(l.id)||uiLn(l.id)||pn(l.id)"), 'cards and rows share one naming, with uiLn for site pieces');
const css = fs.readFileSync(path.join(__dirname, '..', 'ui', 'v2-screens.css'), 'utf8');
ok2(css.includes('.shc .shn,.shm .shn{overflow-wrap:anywhere;hyphens:auto}'), 'a long word in a translated name breaks inside the card instead of being clipped');
