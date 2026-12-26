// design 26.12, UX's picky-customer pass (caesar/sprint-26-12/ux-picky-pass.md, findings 1, 4, 5 and 6): in "כל הציוד של קיסר" and
// "דגם אחר" a piece with a picture comes before one with its group's icon; the sheet opens on the first group (seating), not on
// "ציוד נוסף"; a few pieces the site files where a customer won't look show in the app's right group and under a heading that fits;
// כיסא is spelled one way, a doubled word is said once and ס״מ is written one way. The site's own data is not changed: P.g (the
// site's group) is what the order keeps, dg is only where the app shows the piece. siteFill runs here on the real catalog.
'use strict';
const assert = require('assert'), fs = require('fs');
const app = fs.readFileSync('index.html', 'utf8'), cat = fs.readFileSync('ui/catalog.js', 'utf8');
const pick = (src, re) => { const m = re.exec(src); assert.ok(m, String(re)); return m[0]; };
const site = JSON.parse(fs.readFileSync('engine/site-catalog.json', 'utf8'));
const items = Array.isArray(site.items) ? site.items : Object.values(site.items);
// the app's own pieces (index.html's P): a site piece linked to one of them stays the app's
const APP = Object.fromEntries([...pick(app, /^const P=\{[\s\S]*?\n\};/m).matchAll(/(?:^|[\s,{])'?([a-z][\w-]*)'?:\{(?:n|s):'/gm)].map((m) => [m[1], { n: m[1] }]));
const g = { P: { ...APP }, S: { scr: 'photo' } };
const EC = require('../engine/catalog.json').items;
new Function('g', 'items', 'EC', `const P=g.P,S=g.S,ADDS=[],SITE_TB=[],SITE_CH=[],keep=()=>{},engCat=id=>(Array.isArray(EC)?EC.find(e=>e.id===id):EC[id])||{};
  const fetch=()=>Promise.resolve({ok:true,json:()=>Promise.resolve({items})});
  ${pick(cat, /^const siteNm=[^\n]*/m)}
  ${pick(cat, /^const siteTidy=[^\n]*/m)}
  ${pick(cat, /^const siteView=(?:[^\n]*\n){1,12}?  return null\};/m)}
  ${pick(cat, /^const sImg=[^\n]*/m)}
  ${pick(cat, /^function siteFill\(\)\{[^\n]*\n(?:[^\n]*\n){1,12}?[^\n]*keep\(\)\}\)\}/m)}
  ${pick(cat, /^const sEng=[^\n]*/m)}
  ${pick(cat, /^function siteEngPics\(\)\{[^\n]*/m)}
  g.run=siteFill;g.TB=SITE_TB;g.CH=SITE_CH;g.ADDS=ADDS`)(g, items, EC);
g.run().then(() => {
  const P = g.P, ids = Object.keys(P).filter((id) => /^site-/.test(id)), byId = Object.fromEntries(items.map((i) => [i.id, i]));
  const nm = (re) => ids.filter((id) => re.test(byId[id].site_name || byId[id].name)); // the site's own words (the data is tidy too since 26.12)
  // names and sizes (finding 6)
  for (const id of ids) {
    assert.ok(!/(^|[\s(])כסא($|[\s)])/.test(P[id].n), `${id} ${P[id].n}: כיסא spelled one way`);
    assert.ok(!/(^|\s)([\u05D0-\u05EA]{2,})\s+\2($|\s)/.test(P[id].n), `${id} ${P[id].n}: a doubled word`);
    assert.ok(!/ס"מ/.test(P[id].n + P[id].d), `${id}: ס״מ written one way`);
  }
  assert.ok(nm(/^כסא /).length > 10, 'the site does spell it כסא');
  assert.strictEqual(P['site-1515'].n, 'שולחן בר אלון טבעי');
  assert.strictEqual(P['site-1492'].n, 'עמדה ל־DJ');
  // the site's data stays as it is: the group the order keeps is the site's
  for (const id of ids) assert.strictEqual(P[id].g, String(byId[id].group || ''), `${id}: P.g is the site's group`);
  // groups and headings (findings 4 and 5)
  const lg = (id) => P[id].dg || P[id].g;
  for (const id of nm(/^(הדום|שרפרף|פוף)/).filter((id) => byId[id].group === 'seating')) assert.ok(lg(id) === 'lounge' && P[id].sc === 'הדומים ושרפרפים', `${id} ${P[id].n}: with the other poufs and stools`);
  for (const id of g.ADDS.filter((id) => byId[id].group === 'tables')) assert.ok(!/שולחנות (מפוארים|פלטה)/.test(P[id].sc), `${id} ${P[id].n}: a DJ stand or a pergola is not under the dining tables' heading`);
  assert.strictEqual(lg('site-6563'), 'kitchen', 'the kitchen sink is in the kitchen');
  assert.strictEqual(lg('site-8334'), 'bar', 'the champagne bucket is at the bar');
  for (const id of ['site-4719', 'site-1566']) assert.strictEqual(lg(id), 'buffet', `${P[id].n}: with the buffets and counters`);
  assert.strictEqual(lg('site-1477'), 'lounge', 'the coffee table for a lounge corner is with the lounge tables');
  for (const id of g.TB.concat(g.CH)) assert.ok(!P[id].dg && P[id].sc === String(byId[id].site_category || '').slice(0, 80), `${id}: a model keeps the site's own heading`);
  const L = (h) => new RegExp(`"${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}":\\["[^"]+","[^"]+","[^"]+"\\]`).test(cat);
  for (const id of ids) { const c = String(P[id].sc || ''), i = c.lastIndexOf(' · '), t = i < 0 ? c : c.slice(i + 3); if (P[id].dg || /נוספים|לבר|מיוחדות/.test(t)) assert.ok(L(t), `heading "${t}" in all four languages`); }
  // the site's stages, branding and works (pool roofing, car displays, terrace work) are kept, last in their group (coordinator 26.12)
  const late = nm(/תצוגות רכבים|קירוי בריכות|עבודות טראס/);
  assert.strictEqual(late.length, 3, 'all still in the catalog');
  const cust = g.ADDS.filter((id) => lg(id) === 'custom'), first = cust.findIndex((id) => P[id].late);
  assert.ok(first > 0 && cust.slice(first).every((id) => P[id].late) && late.every((id) => P[id].late), 'last in their group');
  const own = (i) => (i.app_ids || []).some((a) => APP[a]);
  assert.strictEqual(g.ADDS.length + g.TB.length + g.CH.length, items.filter((i) => !own(i)).length, 'nothing removed: every site piece the app has no piece of its own for is an add-on or a model');
  // all 972 can be found (coordinator 26.12): as a site piece in "כל הציוד" or "דגם אחר", or as the app's own piece it is linked to.
  // One linked only to an engine piece (כיסא קיסר, a heater) is a site piece now, with the engine's photo of it
  assert.strictEqual(items.length, 972);
  for (const i of items) assert.ok(P[i.id] || own(i), `${i.id} ${i.name}: can be found`);
  const eng = items.filter((i) => (i.app_ids || []).length && !own(i));
  assert.ok(eng.length >= 50 && eng.every((i) => P[i.id] && P[i.id].a && P[i.id].img), 'a site piece linked to an engine piece is in the catalog, with a picture');
  assert.ok(/addShort=function\(ids\)\{const n=\{\},keep=\[\];let rest=0;ids\.forEach\(id=>\{if\(dupEng\(id\)\)return;/.test(cat), 'the add list shows the engine\'s bin once, not the site\'s too');
  assert.ok(/const add=siteIn\(\)\.filter\(p=>!o\.lines\.some\(l=>l\.id===p\.id\|\|\(P\[p\.id\]\.a\|\|\[\]\)\.includes\(l\.id\)\)\)/.test(cat), 'the engine already lists it: counted once, the engine\'s line stands');
  // pictures first, in the site's order otherwise (finding 1)
  const f = {};
  new Function('f', 'P', `${pick(cat, /^const picFirst=[^\n]*/m)};f.p=picFirst`)(f, { a: {}, b: { img: 'x' }, c: { q: 'k' }, d: {}, e: { img: 'y' } });
  assert.deepStrictEqual(f.p(['a', 'b', 'c', 'd', 'e']), ['b', 'c', 'e', 'a', 'd']);
  assert.ok(/const L=picFirst\(G\.filter\(id=>catSub\(id\)===s\)\)/.test(cat), 'each heading\'s list, the models\' too');
  // the sheet opens on the first group, seating (finding 4): only back from a piece's own sheet does it stay where it was
  assert.ok(/CAT\.g=g&&gs\.includes\(g\)\?g:CAT\.ret&&gs\.includes\(CAT\.g\)\?CAT\.g:\(gs\[0\]\|\|''\);CAT\.ret=false;/.test(cat));
  assert.ok(/x\.onclick=\(\)=>\{CAT\.back=false;CAT\.ret=true;openCat\(\)\}/.test(cat));
  assert.ok(/^const LG=\[\['lounge',/m.test(app), 'seating is the first group');
  assert.ok(/lgOf=id=>\{const g=\(P\[id\]&&\(P\[id\]\.dg\|\|P\[id\]\.g\)\)/.test(app), 'the app shows a piece in its dg');
  console.log(`design-picky-catalog: ok (${ids.filter((id) => P[id].dg).length} pieces shown in another group, ${ids.filter((id) => /(^|[\s(])כסא|טבעי טבעי|ל DJ/.test(byId[id].name)).length} names tidied)`);
}).catch((e) => { console.error(e); process.exit(1); });
