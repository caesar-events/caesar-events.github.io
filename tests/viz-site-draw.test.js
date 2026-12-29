// Run: node tests/viz-site-draw.test.js   (no dependencies, no network, no paid calls)
// The pieces a customer adds from Caesar's site, or the staff add in the back office, drawn from their own photo (viz 29.12, the
// coordinator's decision; behind the server's SITE_DRAW switch, off): the plan offers them only when the page asks (siteImgOf),
// only furniture and visible pieces, the biggest first, at most SITE_MAX, each shown at most SITE_QTY times, only in photo slots
// the plan left free, never tables, chairs, cloths, tableware or kitchen pieces, and never one without its photo. Today's refs and
// order text stay exactly as they were; the pieces go in refs marked extra and in a second order text (itemsSite).
// The page shows "ההדמיה מציגה את הציוד העיקרי. מה שהוספתם נמצא ברשימה." under a current picture while a site piece isn't drawn.
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const R = path.join(__dirname, '..') + '/';
const V = require(R + 'viz/viz.js');
let n = 0; const t = (name, f) => { f(); n++; };

const ours = () => [
  { id: 'tb-oak', name: 'שולחן עץ אלון', qty: 3, group: 'tables', rule: 'per_table.oak', pictured: true },
  { id: 'ch-white', name: 'כיסא לבן', qty: 30, group: 'seating', rule: 'spare_pct', pictured: true },
  { id: 'sofa', name: 'ספה לבנה', qty: 1, group: 'lounge', pictured: true },
];
const picked = (id, name, group, qty = 1) => ({ id, name, qty, group, rule: null, origin: 'picked', pictured: false, reason: 'בחרתם' });
const out = (extra) => ({ guests: 30, seated: 30, per_table: 10, tables: 3, lines: ours().concat(extra) });
const opt = (more = {}) => ({ imgOf: (l) => 'assets/' + l.id + '.jpg', descOf: (l) => l.size || '', layout: 'rows', cloth: 'לבן', guests: 30, ...more });
const img = (l) => 'https://kizbawgcjjyhyvwvudgg.supabase.co/storage/v1/object/public/products/catalog/img/0f1e2d3c-4b5a-4968-8776-65544332211' + (l.id.length % 10) + '.jpg';

const SITE = [
  picked('site-101', 'כוסות יין', 'tableware', 60),
  picked('site-102', 'פינת ישיבה ראטן', 'lounge', 1),
  picked('site-103', 'עמוד פרחים לבן', 'decor', 10),
  picked('site-104', 'בר משקאות עץ', 'bar', 1),
  picked('site-105', 'שולחן DJ', 'tables', 1),
  picked('site-106', 'מפה עגולה', 'textile', 3),
  picked('c-1a2b3c4d', 'תנור חימום', 'comfort', 2),
  picked('site-107', 'מקרר', 'kitchen', 1),
  picked('site-108', 'כיסא בר גבוה', 'seating', 6),
];

t('without the page asking, the plan is exactly as before: no site pieces, no second text', () => {
  const a = V.plan(out(SITE), opt()), b = V.plan(out([]), opt());
  assert.deepEqual(a.refs, b.refs); assert.equal(a.items, b.items);
  assert.deepEqual([a.siteRefs, a.itemsSite], [[], '']);
});
t('asked: only furniture and visible pieces, the biggest first, at most 3, each shown at most 4 times', () => {
  const p = V.plan(out(SITE), opt({ siteImgOf: img }));
  assert.deepEqual(p.siteRefs.map((r) => r.id), ['site-102', 'site-104', 'c-1a2b3c4d'], 'lounge, bar, comfort; decor waits');
  assert.ok(p.siteRefs.every((r) => r.extra === true && /^https:\/\//.test(r.img)));
  const why = Object.fromEntries(p.siteLeft.map((x) => [x.id, x.why]));
  assert.deepEqual(why, { 'site-101': 'not drawn', 'site-105': 'not drawn', 'site-106': 'not drawn', 'site-107': 'not drawn', 'site-108': 'not drawn', 'site-103': 'no room' });
  const q = V.plan(out([picked('site-103', 'עמוד פרחים לבן', 'decor', 10)]), opt({ siteImgOf: img }));
  assert.equal(q.siteRefs[0].qty, V.SITE_QTY, 'ten ordered, four drawn');
});
t("today's refs and order text stay word for word; the second text is today's with one sentence after it", () => {
  const base = V.plan(out([]), opt()), p = V.plan(out(SITE), opt({ siteImgOf: img }));
  assert.deepEqual(p.refs, base.refs); assert.equal(p.items, base.items);
  assert.ok(p.itemsSite.startsWith(base.items + ' Also from the customer\'s own list'), p.itemsSite.slice(-200));
  for (const r of p.siteRefs) assert.ok(p.itemsSite.includes(`${r.qty}×${r.name}`), r.name);
  assert.ok(!/כוסות יין|מקרר|שולחן DJ/.test(p.itemsSite), 'nothing that is not drawn is named');
});
t('the tables and chairs come first: site pieces take only the photo slots the plan left free', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ id: 'x' + i, name: 'פריט ' + i, qty: 1, group: 'decor', pictured: true }));
  const o = out([picked('site-102', 'פינת ישיבה ראטן', 'lounge')]); o.lines = o.lines.concat(many);
  const p = V.plan(o, opt({ siteImgOf: img }));
  assert.equal(p.refs.length, V.MAX_REFS); assert.equal(p.siteRefs.length, 0);
  assert.deepEqual(p.siteLeft.map((x) => x.why), ['no room']);
  assert.deepEqual(p.refs.slice(0, 2).map((r) => r.id), ['tb-oak', 'ch-white']);
});
t('a site piece with no photo, a built piece or a hidden one is never drawn', () => {
  const p = V.plan(out([picked('site-201', 'פרגולה מעץ', 'decor'), picked('site-202', 'עציץ גדול', 'decor'), { ...picked('site-203', 'שטיח', 'decor'), hidden: true }]),
    opt({ siteImgOf: (l) => (l.id === 'site-202' ? '' : img(l)) }));
  assert.equal(p.siteRefs.length, 0);
  assert.deepEqual(Object.fromEntries(p.siteLeft.map((x) => [x.id, x.why])), { 'site-201': 'built', 'site-202': 'no photo', 'site-203': 'not offered' });
});

// the page: the request carries them marked extra and the second text; the line under a current picture; the key
const html = fs.readFileSync(R + 'index.html', 'utf8');
t('the page sends the site pieces marked extra, after its own photos, and the second text only when there is one', () => {
  assert.ok(html.includes("V.refs.concat(V.siteRefs||[]).map(async r=>{const base={name:r.name,desc:r.desc,qty:r.qty,...(r.extra?{extra:true}:{})};"));
  assert.ok(html.includes("refs,items:V.items,...(V.itemsSite?{items_site:V.itemsSite}:{}),"));
  assert.ok(html.includes("siteImgOf:l=>ownImg(P[l.id]&&P[l.id].img||'')"));
  assert.ok(html.includes("VZ.siteDraw=d.site===true;VZ.siteDrawn=d.site===true?VZ.siteAsk||0:0;"), 'the server says whether it drew them');
});
t('under a current picture, the line shows while the customer has a site piece the picture does not draw', () => {
  const line = html.match(/SITE_LINE='([^']+)'/)[1];
  assert.equal(line, 'ההדמיה מציגה את הציוד העיקרי. מה שהוספתם נמצא ברשימה.');
    const needle = "${cur&&(typeof siteIn==='function'?siteIn().length:0)>(VZ.siteDrawn||0)?'<p class=\"vnote\">'+tu(SITE_LINE)+'</p>':''}";
  const m = html.includes(needle) ? [needle] : null;
  assert.ok(m, 'the line is placed under the picture');
  const show = (cur, picks, drawn) => new Function('cur', 'siteIn', 'VZ', 'tu', 'SITE_LINE', 'return `' + m[0] + '`;')(cur, () => new Array(picks), { siteDrawn: drawn }, (x) => x, line);
  assert.equal(show(true, 0, 0), '', 'nothing added: no line');
  assert.match(show(true, 2, 0), /ההדמיה מציגה את הציוד העיקרי/, 'switch off: two added, none drawn');
  assert.match(show(true, 3, 2), /ההדמיה מציגה/, 'three added, two drawn');
  assert.equal(show(true, 2, 2), '', 'all drawn: no line');
  assert.equal(show(false, 2, 0), '', 'an old picture has its own line');
  const lang = fs.readFileSync(R + 'chat/lang.js', 'utf8');
  assert.ok(lang.includes("'" + line + "':['The picture shows the main equipment. What you added is in the list.',"), 'English, Russian and Arabic');
});

console.log('viz-site-draw: ' + n + ' passed');
