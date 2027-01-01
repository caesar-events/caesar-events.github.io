// Run: node tests/viz-site-draw.test.js   (no dependencies, no network, no paid calls)
// The pieces a customer adds from Caesar's site, or the staff add in the back office, drawn from their own photo (viz 29.12, the
// coordinator's decision; behind the server's SITE_DRAW switch, off): the plan offers them only when the page asks (siteImgOf),
// only furniture and visible pieces, the biggest first, at most SITE_MAX, each shown at most SITE_QTY times, only in photo slots
// the plan left free, never tables, chairs, cloths, tableware or kitchen pieces, and never one without its photo. Today's refs and
// order text stay exactly as they were; the pieces go in refs marked extra and in a second order text (itemsSite).
// The page shows "חלק ממה שהוספתם לא מופיע בהדמיה, אבל הוא ברשימה." under a current picture while a site piece isn't drawn.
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
t('asked (1.1, Noam: every chosen furniture piece): furniture groups and the reviewed floor pieces, in the order the picture needs them', () => {
  const p = V.plan(out(SITE), opt({ siteImgOf: img }));
  assert.deepEqual(p.siteRefs.map((r) => r.id), ['site-102', 'site-104', 'site-105', 'c-1a2b3c4d', 'site-108'], 'lounge, bar, a DJ table, a heater, then a single bar chair; a decor piece off the list waits');
  const st = p.siteRefs.find((r) => r.id === 'site-108');
  assert.ok(st.loose && /NOT one of the dining chairs and adds no seat/.test(st.desc) && st.qty === 6, 'a single chair or stool: its own place and count, never a seat at the tables');
  assert.ok(p.siteRefs.every((r) => r.extra === true && /^https:\/\//.test(r.img)));
  const why = Object.fromEntries(p.siteLeft.map((x) => [x.id, x.why]));
  assert.deepEqual(why, { 'site-101': 'not drawn', 'site-103': 'not drawn', 'site-106': 'not drawn', 'site-107': 'not drawn' });
  const q = V.plan(out([picked('site-3447', 'חבית יין מעץ', 'decor', 10)]), opt({ siteImgOf: img }));
  assert.deepEqual([q.siteRefs[0].id, q.siteRefs[0].qty], ['site-3447', 10], "Noam's wine barrel: drawn, ten ordered, ten drawn");
  const c = V.plan(out([picked('site-4674', 'מבנה חזית לבן קלאסי', 'custom'), picked('site-3455', 'במות', 'custom'), picked('site-3399', 'פמוט לבן', 'decor')]), opt({ siteImgOf: img }));
  assert.deepEqual(c.siteRefs.map((r) => r.id), ['site-4674'], 'a standing bar front is furniture; a stage and a candlestick are not');
});
t("today's refs and order text stay word for word; the second text is today's with one sentence after it", () => {
  const base = V.plan(out([]), opt()), p = V.plan(out(SITE), opt({ siteImgOf: img }));
  assert.deepEqual(p.refs, base.refs); assert.equal(p.items, base.items);
  assert.ok(p.itemsSite.startsWith(base.items + ' Also from the customer\'s own list'), p.itemsSite.slice(-200));
  for (const r of p.siteRefs) assert.ok(p.itemsSite.includes(`${r.qty}×${r.name}`), r.name);
  assert.ok(!/כוסות יין|מקרר|עמוד פרחים/.test(p.itemsSite), 'nothing that is not drawn is named');
});
t('the tables and chairs come first: site pieces take only the photo slots the plan left free', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ id: 'x' + i, name: 'פריט ' + i, qty: 1, group: 'decor', pictured: true }));
  const o = out([picked('site-102', 'פינת ישיבה ראטן', 'lounge')]); o.lines = o.lines.concat(many);
  const p = V.plan(o, opt({ siteImgOf: img }));
  assert.equal(p.refs.length, V.MAX_REFS); assert.equal(p.siteRefs.length, 0);
  assert.deepEqual(p.siteLeft.map((x) => x.why), ['no room']);
  assert.ok(p.siteLeft[0].told && /with no photo, as the words say: 1×פינת ישיבה ראטן/.test(p.itemsSite), 'no photo slot left: still named by count in the order text, and marked told');
  assert.deepEqual(p.refs.slice(0, 2).map((r) => r.id), ['tb-oak', 'ch-white']);
});
t('a site piece with no photo, a built piece or a hidden one is never drawn', () => {
  const p = V.plan(out([picked('site-201', 'פרגולה מעץ', 'decor'), picked('site-202', 'עציץ גדול', 'decor'), { ...picked('site-203', 'שטיח', 'decor'), hidden: true }]),
    opt({ siteImgOf: (l) => (l.id === 'site-202' ? '' : img(l)) }));
  assert.equal(p.siteRefs.length, 0);
  assert.deepEqual(Object.fromEntries(p.siteLeft.map((x) => [x.id, x.why])), { 'site-201': 'not drawn', 'site-202': 'not drawn', 'site-203': 'not drawn' }, 'decor off the reviewed floor list');
  const f = V.plan(out([picked('site-3248', 'פרגולה מעץ', 'decor'), picked('site-3198', 'כד ענקי', 'decor'), picked('site-3447', 'חבית יין מעץ', 'decor')]), opt({ siteImgOf: (l) => (l.id === 'site-3198' ? '' : img(l)) }));
  assert.deepEqual(Object.fromEntries(f.siteLeft.map((x) => [x.id, x.why])), { 'site-3198': 'no photo' }); assert.deepEqual(f.siteRefs.map((r) => r.id), ['site-3248', 'site-3447'], 'the wooden pergola and the barrel, in the order the picture lists them (1.1: pergolas are in)');
  assert.ok(/with no photo, as the words say: 1×כד ענקי/.test(f.itemsSite), 'the floor piece with no photo is described by name');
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
  assert.equal(line, 'חלק ממה שהוספתם לא מופיע בהדמיה, אבל הוא ברשימה.');
    const needle = "${cur&&(VZ.siteTold||[]).length?'<p class=\"vnote\">'+esc(tu(SITE_TOLD).replace('{x}',VZ.siteTold.join(', ')))+'</p>':cur&&(typeof siteIn==='function'?siteIn().length:0)>(VZ.siteDrawn||0)?'<p class=\"vnote\">'+tu(SITE_LINE)+'</p>':''}";
  const m = html.includes(needle) ? [needle] : null;
  assert.ok(m, 'the line is placed under the picture');
  const told = html.match(/SITE_TOLD='([^']+)'/)[1];
  const show = (cur, picks, drawn, names) => new Function('cur', 'siteIn', 'VZ', 'tu', 'SITE_LINE', 'SITE_TOLD', 'esc', 'return `' + m[0] + '`;')(cur, () => new Array(picks), { siteDrawn: drawn, siteTold: names }, (x) => x, line, told, (x) => x);
  assert.equal(show(true, 3, 1, ['כד ענקי', 'ספה X']), '<p class="vnote">לא מצוירים לפי התמונה שלהם: כד ענקי, ספה X. הם ברשימה.</p>', '1.1: the furniture with no photo in the picture is named, not promised as exact');
  assert.equal(show(true, 0, 0), '', 'nothing added: no line');
  assert.match(show(true, 2, 0), /חלק ממה שהוספתם לא מופיע בהדמיה/, 'switch off: two added, none drawn');
  assert.match(show(true, 3, 2), /חלק ממה שהוספתם/, 'three added, two drawn');
  assert.equal(show(true, 2, 2), '', 'all drawn: no line');
  assert.equal(show(false, 2, 0), '', 'an old picture has its own line');
  const lang = fs.readFileSync(R + 'chat/lang.js', 'utf8');
  assert.ok(lang.includes("'" + line + "':['Some of what you added isn\\'t in the picture, but it\\'s on the list.',"), 'English, Russian and Arabic');
});

t('first live runs: at most 6 site photos (code 1.1, load not measured); the rest named in the words and under the picture', () => {
  const eight = Array.from({ length: 8 }, (_, i) => picked('site-9' + i, 'ספה ' + i, 'lounge', 1));
  const p = V.plan(out(eight), opt({ siteImgOf: img }));
  assert.equal(V.SITE_MAX, 6); assert.equal(p.siteRefs.length, 6);
  assert.deepEqual(p.siteLeft.map((x) => [x.why, !!x.told]), [['no room', true], ['no room', true]]);
  assert.ok(/with no photo, as the words say: 1×ספה 6; 1×ספה 7/.test(p.itemsSite), p.itemsSite.slice(-160));
});

console.log('viz-site-draw: ' + n + ' passed');
