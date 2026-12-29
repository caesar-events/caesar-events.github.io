// UX 23.12 (caesar/ux-catalog-picking-23-12.md): Caesar's ~1,000 site pieces without a wall of rows on a phone.
// The add list keeps the app's pieces, every picked piece and up to CAT_FEW site pieces per group; one row opens the whole
// catalog in a full sheet with search, a button per group and the site's sub-groups. No prices anywhere (Noam 22.12).
'use strict';
const assert = require('assert'), fs = require('fs');
const app = fs.readFileSync('index.html', 'utf8') + '\n' + fs.readFileSync('ui/catalog.js', 'utf8'); // the sheet and the site load are in ui/catalog.js (speed budget, 23.12)
const pick = (re) => { const m = re.exec(app); assert.ok(m, String(re)); return m[0]; };
const g = {};
const src = ['catSub', 'addShort', 'catWords'].map((n) => pick(new RegExp(`(const ${n}=|function ${n}\\(|^${n}=function\\()[^\\n]*`, 'm')).replace(/^addShort=function\(/, 'function addShort(')).join('\n');
// the pieces the snippets lean on, as small stand-ins
new Function('g', `const P=g.P,isOn=g.isOn,lgOf=g.lgOf,window={};const CAT_FEW=3,ENG_X=[],engShow=()=>false;${pick(/const isSite=[^\n]*/)};${pick(/const dupEng=[^\n]*/)};
  ${pick(/const catNorm=[^\n]*/)};${src};g.catNorm=catNorm;g.catSub=catSub;g.addShort=addShort;g.catWords=catWords`)(Object.assign(g, {
  P: { 'site-1': { sc: 'כלי אוכל וציוד מטבח · כוסות + שתייה חמה' }, 'site-2': { sc: 'שולחנות · עד 4 אנשים (בר/בית-קפה)' }, 'site-3': { sc: 'ציוד משלים לאירוע' } },
  isOn: (id) => id === 'site-9', lgOf: (id) => (/^site-[0-9]$/.test(id) ? 'tableware' : 'lounge'),
}));
assert.strictEqual(g.catSub('site-1'), 'כוסות + שתייה חמה', 'a sub-group reads as the site\'s own last words');
assert.strictEqual(g.catSub('site-2'), 'שולחנות עד 4 אנשים (בר/בית-קפה)', '"עד 4 אנשים" keeps the word before it');
assert.strictEqual(g.catSub('site-3'), 'ציוד משלים לאירוע');
const ids = ['sofa', 'site-1', 'site-2', 'site-3', 'site-4', 'site-5', 'site-9'];
const sh = g.addShort(ids);
assert.deepStrictEqual(sh.keep, ['sofa', 'site-1', 'site-2', 'site-3', 'site-9'], 'app pieces, 3 site pieces per group, and a picked one beyond them');
assert.strictEqual(sh.rest, 2);
assert.deepStrictEqual(g.catWords('כוסות  יין'), ['כוס', 'יינ'], 'a plural finds the single word');
const hit = (q, name) => g.catWords(q).every((w) => g.catNorm(name).includes(w));
assert.ok(hit('שולחנות', 'שולחן לואי עגול'), 'a plural finds a name with the final letter');
assert.ok(hit('שולחן', 'שולחנות צד'), 'and the other way round');
assert.ok(hit('צלחות', 'צלחת הגשה'), 'צלחות finds צלחת');
assert.ok(hit('75 ס"מ', 'קוטר 75 ס״מ'), 'the two kinds of quote mark are one');
assert.ok(hit('שמשיה', 'שֻׁמְשִׁיָּה'), 'no niqqud');
// the add list goes through addShort and ends with the catalog row; the catalog never brings chairs, tables or prices
assert.ok(app.includes("${(A=>{const sh=addShort(A);return lgList(sh.keep,row,sh.rest>0)+catOpenRow(A,sh.rest)})(addIds())}"));
assert.ok(/^let CAT=\{\},siteIn=\(\)=>\[\],siteOver=\(\)=>0,siteOut=o=>o,addShort=ids=>\(\{keep:ids,rest:0\}\),catOpenRow=\(\)=>''/m.test(app), 'until ui/catalog.js is there, no site piece shows or is sent');
const cat = fs.readFileSync('ui/catalog.js', 'utf8'); // the whole sheet and the site load
assert.ok(cat.length > 2000 && !/priceTxt|priceOf|nis\(|₪/.test(cat), 'no prices in the catalog');
assert.ok(!/CHAIRS|TABLES/.test(cat.replace(/Chairs and tables[^*]*/, '')), 'chairs and tables are not in the catalog');
assert.ok(/function openCat\(\.\.\.a\)\{catLoad\(\)\.then\(\(\)=>catOpen\(\.\.\.a\)/.test(app) && /add\('ui\/catalog\.js',ok\)/.test(app), 'the sheet loads when it first opens, not with the first screens (29.12: after the shared catalog loader)');
{ // "יווני" in a search finds the white piece: the word is turned white before the final letters are folded (23.12)
  const spec = require('../spec/spec.js'), norm = new Function('window', 'CaesarSpec', pick(/const catNorm=[^\n]*/) + ';return catNorm')({ CaesarSpec: spec }, spec);
  assert.strictEqual(norm('שולחן יווני'), norm('שולחן לבן'), '"יווני" in a search finds the white piece');
  assert.ok(norm('כיסא יוונית').includes(norm('לבנה')));
}
{ // in English, Russian or Arabic a search finds Caesar's site pieces too: their names are Hebrew, so the Hebrew word brings the customer's word (UX 23.12)
  const spec = require('../spec/spec.js');
  const { catNorm, catKw } = new Function('window', 'CaesarSpec', pick(/const catNorm=[\s\S]*?return s\};/) + '\n' + pick(/const CAT_KW=[\s\S]*?const catKw=[^\n]*/) + ';return {catNorm,catKw}')({ CaesarSpec: spec }, spec);
  const hay = (he, L) => { const h = catNorm(he); return h + ' ' + catNorm(catKw(h, L)); };
  assert.ok(hay('שמשיה ריביירה שמנת', 'en').includes('umbrella'), 'umbrella finds the site umbrella');
  assert.ok(hay('כיסא זהב דוכס', 'ru').includes(catNorm('стул')), 'стул finds a site chair');
  assert.ok(hay('שולחן פסיפס לבן עגול', 'ar').includes(catNorm('طاولة')), 'طاولة finds a site table, with its ة');
  assert.ok(hay('שולחן יווני', 'en').includes('white'), '"יווני" is white in English too');
  assert.ok(!hay('שולחן סלון מלבני', 'en').includes('white'), 'מלבני (rectangular) is not לבן');
  assert.strictEqual(catKw(catNorm('שמשיה'), 'he'), '', 'Hebrew needs no extra words');
  const stem = new Function(pick(/const catStem=[^\n]*/) + ';return catStem')();
  const finds = (he, L, q) => { const h = hay(he, L), w = catNorm(q); return h.includes(w) || (stem(w) && h.includes(stem(w))); };
  assert.ok(finds('כיסא זהב דוכס', 'ru', 'стулья') && finds('שולחן עגול', 'ru', 'круглые'), 'a Russian plural or another ending finds it');
  assert.ok(finds('שולחן עגול לבן', 'ar', 'مستديرة') && finds('שולחן עגול לבן', 'ar', 'الطاولات') && finds('כיסא לבן', 'ar', 'بيضاء'), 'Arabic: round, the tables, white');
  assert.ok(finds('כיסא זהב דוכס', 'en', 'chairs') && finds('שמשיה', 'en', 'umbrellas'), 'an English plural finds it');
  assert.ok(!finds('כיסא זהב דוכס', 'ru', 'столы') && !finds('שולחן עגול', 'en', 'chairs'), 'and not the wrong piece');
}
{ // in the "another table/chair" sheet a site piece's size reads in the customer's language, and stays Hebrew as a whole where a word has no translation (UX 23.12)
  let L = 'ar';
  const sizeL = new Function('UIL', pick(/const SIZE_W=[\s\S]*?sizeL=d=>[^\n]*/) + ';return sizeL')(() => L);
  assert.strictEqual(sizeL('240/120 ס״מ, גובה 75'), '240/120 سم, ارتفاع 75');
  L = 'ru'; assert.strictEqual(sizeL('קוטר 160 ס"מ'), 'диаметр 160 см');
  L = 'en'; assert.strictEqual(sizeL('משולש 50 ס"מ'), 'משולש 50 ס"מ', 'an untranslated word keeps the whole size Hebrew');
  L = 'he'; assert.strictEqual(sizeL('קוטר 160 ס״מ'), 'קוטר 160 ס״מ');
  assert.ok(/<small>\$\{sub\}<\/small>/.test(pick(/function mdlRow\([^\n]*\n[^\n]*/)), 'the Arabic "up to N per table" is not inside the Hebrew size');
}
{ // the site's sub-group headings read in the customer's language: every heading the site list has, in en/ru/ar (UX 23.12)
  const T = JSON.parse(pick(/const SUB_L=(\{.*?\}),subL/).replace(/^const SUB_L=/, '').replace(/,subL$/, ''));
  const P = {}, catSub = new Function('P', pick(/const catSub=id=>[^\n]*/).replace(/ \/\/.*$/, '') + ';return catSub')(P);
  const site = require('../engine/site-catalog.json'), items = Array.isArray(site.items) ? site.items : Object.values(site.items);
  for (const i of items) { P.x = { sc: i.site_category }; const h = catSub('x'); if (h) assert.ok(T[h] && T[h].length === 3 && T[h].every(w => w && !/[\u05D0-\u05EA]/.test(w)), 'heading "' + h + '" has its three translations'); }
  assert.ok(!/price|₪|מחיר/i.test(JSON.stringify(T)), 'no prices');
  assert.ok(!/price|₪|מחיר/.test(pick(/const CAT_KW=[\s\S]*?const catKw=[^\n]*/)), 'no prices');
}
assert.ok(/const back=CAT\.back;closeSheet\(\);/.test(app) && /CAT\.back=0;/.test(pick(/function closeSheet\(\)[^\n]*/)), 'a piece opened from the catalog goes back to it, and only then');
// every new word has its three translations
const lang = fs.readFileSync('chat/lang.js', 'utf8');
for (const w of ['לכל הציוד של קיסר', 'כל הציוד של קיסר', 'סיימתי', 'חזרה לכל הציוד']) assert.ok(lang.includes(`'${w}':[`), w);
assert.ok(fs.readFileSync('tools/preview/states.html', 'utf8').includes("sc:i.site_category||''"), 'the preview passes the site\'s sub-group');

// the real app reads Caesar's site list itself (23.12, contract.md "site"): tables and chairs stay out, a piece the app has stays out,
// the picked pieces go to the engine's input as site:[{id,q}] and show on the spec as the customer's own lines
const load = pick(/function siteFill\(\)\{(?:[^\n]*\n){8}[^\n]*/); // ui/catalog.js (29.12: one line more, the overlay read)
assert.ok(/i\.group==='seating'&&/.test(load) && /\(i\.group==='tables'&&pt>0/.test(load) && /a\.some\(x=>P\[x\]\)\)return/.test(load), 'model tables and chairs go to "דגם אחר", not the add list; a piece the app has stays out');
assert.ok(/fetch\('engine\/site-catalog\.json'\)/.test(load) && !/https?:/.test(load), 'read from this site only');
assert.ok(/site:siteIn\(\)/.test(pick(/function engineIn\(\)[^\n]*\n[^\n]*/)), 'the engine input carries the picked site pieces');
const s2 = {};
new Function('g', `const S={add:{'site-1':true,'site-2':false,sofa:true,'site-9':true}},P={'site-1':{n:'כוס יין',g:'tableware',d:'250 מ"ל'},'site-2':{n:'x',g:'decor'}};
  let siteIn,siteOver,siteOut;const modelLines=()=>[],modelOff=()=>[];${pick(/^siteIn=[^\n]*/m)};${pick(/^siteOver=[^\n]*/m)};${pick(/^siteOut=[^\n]*\n[^\n]*/m)};g.siteIn=siteIn;g.siteOut=siteOut`)(s2);
assert.deepStrictEqual(s2.siteIn(), [{ id: 'site-1', q: 1 }], 'only picked site pieces the app knows, one of each');
const out = s2.siteOut({ lines: [{ id: 'sofa', q: 1 }] });
assert.deepStrictEqual(out.lines[1], { id: 'site-1', name: 'כוס יין', qty: 1, unit: null, group: 'tableware', optional: false, rule: null, reason: 'בחרתם', origin: 'picked', pictured: false, checked: true, size: '250 מ"ל' }, 'the engine line shape (qty), as the server writes it (api/lines.ts), and the customer reads that they chose it');
assert.strictEqual(s2.siteOut({ lines: [{ id: 'site-1', q: 2 }] }).lines.length, 1, 'never twice');
{ // past the 60 site pieces a request takes (lines.ts MAX_SITE), the phone counts the rest so the spec and the rep say so (spec 23.12)
  const s3 = {}, add = {}, P = {};
  for (let i = 1; i <= 64; i++) { add['site-' + i] = true; P['site-' + i] = { n: 'פריט ' + i, g: 'decor' }; }
  new Function('g', 'S', 'P', `let siteIn,siteOver,siteOut;const modelLines=()=>[],modelOff=()=>[];${pick(/^siteIn=[^\n]*/m)};${pick(/^siteOver=[^\n]*/m)};${pick(/^siteOut=[^\n]*\n[^\n]*/m)};g.siteIn=siteIn;g.siteOver=siteOver;g.siteOut=siteOut`)(s3, { add }, P);
  assert.strictEqual(s3.siteIn().length, 60, 'the request takes 60');
  assert.strictEqual(s3.siteOver(), 4, 'four more counted');
  assert.strictEqual(s3.siteOut({ lines: [] }).site_more, 4, 'the spec gets the count');
  assert.ok(!('site_more' in s2.siteOut({ lines: [] })), 'none past 60, no count');
  assert.ok(/more:siteOver\(\)\|\|undefined/.test(app) && /a\.more\|\|a\.photo(?:\|\|a\.room)?\?a:undefined/.test(app), "the phone's own notes carry the count to the rep");
}
console.log('ok ux catalog (short add list, whole catalog sheet, forgiving search, the site list in the app)');
{ // a long site name reads well on a phone: a real dash before its second part, a space round a slash between words, and the row may wrap anywhere (UX 23.12)
  const siteNm = new Function(pick(/const siteNm=[^\n]*/) + ';return siteNm')();
  assert.strictEqual(siteNm('כורסת ראטן ריפוד אפור -מודול פינה'), 'כורסת ראטן ריפוד אפור – מודול פינה');
  assert.strictEqual(siteNm('בונבונייר ברלה גבוהה/בונבונייר ברלה נמוכה'), 'בונבונייר ברלה גבוהה\u00a0/ בונבונייר ברלה נמוכה', 'the slash stays with the word before it');
  assert.strictEqual(siteNm('שולחן בר עץ אלון (160/60)'), 'שולחן בר עץ אלון (160/60)', 'a size keeps its slash');
  assert.ok((app.match(/P\[i\.id\]=\{n:siteNm\(siteTidy\(i\.name\)\),/g) || []).length === 2, 'both kinds of site piece get the cleaned name');
  assert.ok(/\.itm \.tx\{[^}]*overflow-wrap:anywhere/.test(require('fs').readFileSync('index.html', 'utf8')), 'a long word never pushes the row wider than the phone');
}
console.log('ok ux catalog long names');
