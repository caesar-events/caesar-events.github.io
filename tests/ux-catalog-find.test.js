// Run: node tests/ux-catalog-find.test.js. Finding a piece among Caesar's 972 site pieces (UX catalog walk 24.12): the site
// spells one word several ways (כיסא/כסא, כורסא/כורסה/כורסת, שמשיה/שמשייה), so the search adds those spellings after the
// exact matches, and only when nothing at all matches it allows one wrong letter. Runs the real functions from ui/catalog.js
// against the real site list, with a small stand-in for catHit's words (the name and the site's category).
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const root = path.join(__dirname, '..'), cat = fs.readFileSync(path.join(root, 'ui/catalog.js'), 'utf8'), spec = require(path.join(root, 'spec/spec.js'));
const pick = (re) => { const m = re.exec(cat); assert.ok(m, String(re)); return m[0]; };
const catNorm = new Function('window', 'CaesarSpec', pick(/const catNorm=[^\n]*/) + '\n;return catNorm')({ CaesarSpec: spec }, spec);
const catWords = new Function('catNorm', pick(/const catWords=[^\n]*/) + '\n;return catWords')(catNorm);
const items = (c => Array.isArray(c.items) ? c.items : Object.values(c.items))(require(path.join(root, 'engine/site-catalog.json')));
const P = {}; items.forEach((i) => { P[i.id] = i; });
const a = cat.indexOf('const heFold='), b = cat.indexOf('\n', cat.indexOf('catHits='));
assert.ok(a > 0 && b > a, 'the near search is in ui/catalog.js');
const CATH = {}, catHit = (id, ws) => { const k = 'he|' + id, h = CATH[k] || (CATH[k] = catNorm(P[id].name + ' ' + (P[id].site_category || ''))); return ws.every((w) => h.includes(w)); };
const { catHits } = new Function('UIL', 'catHit', 'CATH', cat.slice(a, b) + '\n;return {catHits}')(() => 'he', catHit, CATH);
const ids = items.map((i) => i.id), find = (q) => catHits(ids, catWords(q)).map((id) => P[id].name), has = (q, w) => find(q).filter((n) => n.includes(w)).length;

assert.ok(items.length >= 900, 'the whole site list');
// one word, the site's other spellings
const arm = items.filter((i) => /כורס[אהת]/.test(i.name)).length;
assert.ok(arm >= 40 && find('כורסה').filter((n) => /כורס[אהת]/.test(n)).length === arm, 'כורסה finds every כורסא and כורסת (it found 1)');
assert.equal(find('כורסה')[0], items.find((i) => i.name.includes('כורסה')).name, 'the exact spelling comes first');
assert.ok(has('שמשייה', 'שמשיה') >= 10, 'שמשייה finds the umbrellas (it found none)');
assert.ok(has('כסא', 'כיסא') >= 100, 'כסא finds כיסא (the data says כיסא one way since 26.12, tools/site-catalog.mjs tidy)');
assert.ok(has('ספה', 'ספת') >= 20, 'ספה finds ספת');
assert.ok(has('ספסלים', 'ספסל') >= 10, 'a plural with ם finds the single word');
// and not other words that fold alike
assert.equal(find('כיסא').filter((n) => /^כוס /.test(n)).length, 0, 'כיסא does not bring cups (כוסות)');
assert.equal(find('כרית').filter((n) => n.includes('כוורת')).length, 0, 'כרית does not bring כוורת');
assert.equal(find('שולחן צד').length, items.filter((i) => catHit(i.id, catWords('שולחן צד'))).length, 'when the exact words find pieces, nothing loose is added for a short word');
// one wrong letter, only when nothing else matches
assert.ok(has('שולכן', 'שולחן') >= 100, 'a typo still finds the tables');
assert.ok(has('נפוליון', 'נפוליאון') >= 4, 'a missing letter still finds the piece');
assert.equal(find('קקקקק').length, 0, 'nothing like it: the empty-search line shows');
assert.ok(/<p class="lnone lempty" role="status">\$\{tu\('לא מצאנו ציוד בשם הזה\. אפשר לכתוב אותו בבקשה לנציג בשלב הבא\.'\)\}<\/p>/.test(cat), 'the no-results line');
assert.equal((cat.match(/catHits\(ids,ws\)/g) || []).length, 3, 'both searches (all equipment, another model) use it, and the count a screen reader hears');
assert.ok(!/priceTxt|₪/.test(cat.slice(a, b)), 'no prices');
// back from a piece's own sheet ("חזרה לכל הציוד"): the list opens at the same place, on the same piece, not at the group's top
assert.ok(/function catItem\(id\)\{const l=\$\('catl'\);CAT\.st=l\?l\.scrollTop:0;CAT\.from=id;openItem\(id\);/.test(cat), 'the place is kept before the piece sheet replaces the list');
assert.ok(cat.includes("st=$('catl')?$('catl').scrollTop:CAT.st||0,"), 'the rebuilt list scrolls back to it');
assert.ok(cat.includes('else if(CAT.from){const r=l.querySelector(`.it[data-id="${CAT.from}"] .itm`);if(r)r.focus({preventScroll:true})}CAT.st=0;CAT.from=\'\'}'), 'and the same piece has the focus, once');
assert.ok(/x\.onclick=\(\)=>\{CAT\.back=false;CAT\.ret=true;openCat\(\)\}/.test(cat), 'the back button opens the same catalog (group and search kept)');
console.log('ux-catalog-find: ok');
