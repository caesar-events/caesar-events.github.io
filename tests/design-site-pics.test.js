// design 26.12 (Noam: "למה אין תמונות כאן? אני רוצה תמונות לכל מה שיש תמונה באתר"): every piece from Caesar's site that has a
// picture in our copy (engine/site-catalog.json) shows it in the app's lists, the "דגם אחר" tables and chairs included. Before
// this, a model showed the box glyph. siteFill runs here on the real catalog, then each piece's row thumbnail is drawn.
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
  ${pick(cat, /^const sImg=[^\n]*/m)}
  ${pick(cat, /^const siteTidy=[^\n]*/m)}
  ${pick(cat, /^const siteView=(?:[^\n]*\n){1,12}?  return null\};/m)}
  ${pick(cat, /^function siteFill\(\)\{[^\n]*\n(?:[^\n]*\n){1,12}?[^\n]*keep\(\)\}\)\}/m)}
  g.run=siteFill;g.TB=SITE_TB;g.CH=SITE_CH;g.ADDS=ADDS`)(g, items, EC);
g.run().then(() => {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const t = {};
  new Function('t', 'P', 'esc', `const barPic=()=>'',tsrc=q=>q,lgOf=()=>'x',GLYPH={},lgGl=()=>'<span class="gl" aria-hidden="true">BOX</span>';
    ${pick(app, /^const thumb=\(id,big\)=>[^\n]*/m)}
    t.thumb=thumb`)(t, g.P, esc);
  assert.ok(g.TB.length > 15 && g.CH.length > 20, 'the site tables and chairs are models'); // (30.12) 10 a table: the small tops are no models
  let shown = 0;
  for (const i of items) {
    if (!/^site-\d+$/.test(i.id) || !g.P[i.id]) continue;
    const h = t.thumb(i.id);
    if (i.img) {
      assert.ok(/^<img src="assets\/products\/site\//.test(h) && !/BOX/.test(h), `${i.id} ${i.name}: has a picture, shows the box`);
      if (i.thumb) assert.ok(h.includes(`src="${i.thumb}"`), `${i.id}: the row uses the small copy`);
      assert.ok(t.thumb(i.id, true).includes(`src="${i.img}"`), `${i.id}: the piece's own sheet uses the big picture`);
      shown++;
    } else assert.ok(/BOX/.test(h), `${i.id}: no picture in our copy, so its group's icon`);
  }
  assert.ok(shown > 800, `pictures shown: ${shown}`);
  // the site lists a main picture for these, but our copy has none yet (engine/site/media.tsv has them, pictures.tsv does not)
  const NOT_COPIED = ['site-2192', 'site-2194', 'site-1859', 'site-3448', 'site-4318'];
  for (const id of g.TB.concat(g.CH)) assert.ok(g.P[id].img || NOT_COPIED.includes(id), `${id} ${g.P[id].n}: a model without a picture`);
  assert.deepStrictEqual(Object.keys(g.P).filter((id) => /^site-/.test(id) && !g.P[id].img).sort(), NOT_COPIED.slice().sort(), 'the only site pieces the app shows with no picture');
  // only our own copy of the pictures: a picture address that is not in assets/products/site/ is not shown
  const p = {};
  new Function('p', `${pick(cat, /^const sImg=[^\n]*/m)}
  p.i=sImg;p.t=sTh`)(p);
  assert.strictEqual(p.i('https://example.com/x.jpg'), ''); assert.strictEqual(p.i('assets/products/site/../x.jpg'), '');
  assert.strictEqual(p.t('assets/products/site/t/1290.webp'), 'assets/products/site/t/1290.webp');
  // the model rows (Noam's photo): a second part of the name that is only a measurement is not a line of its own,
  // and the size keeps "גובה 75" together
  const m = {};
  new Function('m', `${pick(cat, /^const mdlMeasure=[^\n]*/m)}
  m.f=mdlMeasure;m.nb=lastNb`)(m);
  for (const s of ["1.6\u00a0מ'", '120/60', '1.2-1.4מ', '2 מטר']) assert.ok(m.f(s), s);
  for (const s of ['מושב שמנת', 'כרית פשתן שחורה', 'TULUM']) assert.ok(!m.f(s), s);
  assert.strictEqual(m.nb('240/120 ס״מ, גובה 75'), '240/120 ס״מ, גובה\u00a075');
  assert.ok(/\.itm \.tx small \.msz\{display:block\}/.test(fs.readFileSync('ui/ui.css', 'utf8')), 'seats and size each on a line');
  console.log(`design-site-pics: ok (${shown} pieces with their picture, ${g.TB.length} tables and ${g.CH.length} chairs as models)`);
}).catch((e) => { console.error(e); process.exit(1); });
// (26.12) nothing in the catalog loads from caesarevents.com any more: every site picture is our own copy (engine #871),
// and the app's side tables, which are Caesar's "סט שולחנות מרכבה" (engine same-as.tsv), show Caesar's photo of it
{ const fs2 = require('fs'), path2 = require('path');
  const catSrc = fs2.readFileSync(path2.join(__dirname, '..', 'ui', 'catalog.js'), 'utf8');
  assert.ok(!/caesarevents\.com|siteEngPics|sEng=/.test(catSrc), 'the catalog code takes no picture from caesarevents.com');
  const appSrc = fs2.readFileSync(path2.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(/coffee:\{[^}]*img:'assets\/products\/site\/1609\.jpg',th:'assets\/products\/site\/t\/1609\.webp'\}/.test(appSrc), 'side tables show Caesar\'s photo');
  assert.ok(fs2.existsSync(path2.join(__dirname, '..', 'assets/products/site/1609.jpg')) && fs2.existsSync(path2.join(__dirname, '..', 'assets/products/site/t/1609.webp')), 'and the photo is in the repo'); }
