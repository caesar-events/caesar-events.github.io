// A picture of a piece from Caesar's site that fails to load (not copied yet, or a file that didn't arrive) never shows
// as a broken image: its <img> carries data-fb="" and data-lg (its group), and index.html's error handler swaps it for that
// group's gold icon, the same one a piece with no picture shows (the look is the design team's, 24.12). Engine team, 24.12. Run: node tests/site-pic-fallback.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0;
// 1. both places that draw a site piece's own picture (the list row and the add-on tile) ask for the fallback
// the list and spec rows show the 160px copy (th) when there is one, the piece's own sheet the 480px img (design, 25.12)
for (const src of ['${esc(x.th||x.img)}', '${esc(big?P[id].img:P[id].th||P[id].img)}']) {
  const i = html.indexOf(`<img src="${src}"`); assert.ok(i > 0, src);
  const tag = html.slice(i, html.indexOf('>', i));
  assert.ok(tag.includes('data-fb=""'), 'no fallback on ' + src); assert.ok(/data-lg="\$\{lgOf\((l\.)?id\)\}"/.test(tag), 'no group on ' + src); n++;
}
// 2. no picture: the group's icon, not an empty <img>
assert.ok(/P\[id\]\.img\?`<img[^`]*`:P\[id\]\.q\?`<img[^`]*`:GLYPH\[id\]\?`<span class="gl"[^`]*`:lgGl\(lgOf\(id\)\)/.test(html), 'no picture: the group icon'); n++;
// 3. the handler: an empty data-fb turns the failed <img> into a plain tile, once
const m = html.match(/document\.addEventListener\('error',(e=>\{const im=e\.target;if\(!im\|\|im\.tagName!=='IMG'\|\|!\('fb' in im\.dataset\)\)return;[\s\S]*?\}),true\);/);
assert.ok(m, 'error handler'); const handler = eval(m[1]);
const lgGl = (g) => `<span class="gl ph" aria-hidden="true"><svg>${g}</svg></span>`;
assert.ok(html.includes('const lgGl=g=>`<span class="gl ph" aria-hidden="true">'), 'the group icon');
const document = { createElement: (t) => ({ tag: t, className: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }) };
const im = { tagName: 'IMG', dataset: { fb: '', lg: 'tables' }, src: 'assets/products/site/site-1.jpg', replaceWith() { throw new Error('a plain tile'); } };
handler({ target: im });
assert.strictEqual(im.outerHTML, lgGl('tables'), 'the group\'s gold icon'); assert.ok(!('fb' in im.dataset)); n++;
handler({ target: im }); n++; // a second error on the same tag does nothing
const old = { tagName: 'IMG', dataset: { fb: '' }, replaceWith(x) { this.with = x; } };
handler({ target: old }); assert.strictEqual(old.with.className, 'gl', 'a picture with no group still gets the plain tile'); n++;
const other = { tagName: 'IMG', dataset: {}, replaceWith() { throw new Error('touched a picture with no fallback'); } };
handler({ target: other }); n++;
console.log(`ok site picture fallback (${n} checks: a failed site picture becomes its group's icon, none shows broken)`);
