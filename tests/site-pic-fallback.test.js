// A picture of a piece from Caesar's site that fails to load (not copied yet, or a file that didn't arrive) never shows
// as a broken image: its <img> carries data-fb="", and index.html's error handler swaps it for the plain tile (span.gl).
// With no picture at all the row already shows its group's icon. Engine team, 24.12. Run: node tests/site-pic-fallback.test.js
const assert = require('assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0;
// 1. both places that draw a site piece's own picture (the list row and the add-on tile) ask for the fallback
for (const src of ['${esc(x.img)}', '${esc(P[id].img)}']) {
  const i = html.indexOf(`<img src="${src}"`); assert.ok(i > 0, src);
  assert.ok(html.slice(i, html.indexOf('>', i)).includes('data-fb=""'), 'no fallback on ' + src); n++;
}
// 2. no picture: the group's icon, not an empty <img>
assert.ok(/P\[id\]\.img\?`<img[^`]*`:P\[id\]\.q\?`<img[^`]*`:GLYPH\[id\]\?`<span class="gl"[^`]*`:lgGl\(lgOf\(id\)\)/.test(html), 'no picture: the group icon'); n++;
// 3. the handler: an empty data-fb turns the failed <img> into a plain tile, once
const m = html.match(/document\.addEventListener\('error',(e=>\{const im=e\.target;if\(!im\|\|im\.tagName!=='IMG'\|\|!\('fb' in im\.dataset\)\)return;[\s\S]*?\}),true\);/);
assert.ok(m, 'error handler'); const handler = eval(m[1]);
const document = { createElement: (t) => ({ tag: t, className: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }) };
const im = { tagName: 'IMG', dataset: { fb: '' }, src: 'assets/products/site/site-1.jpg', replaceWith(x) { this.with = x; } };
handler({ target: im });
assert.strictEqual(im.with && im.with.className, 'gl'); assert.strictEqual(im.with.attrs['aria-hidden'], 'true'); assert.ok(!('fb' in im.dataset)); n++;
const other = { tagName: 'IMG', dataset: {}, replaceWith() { throw new Error('touched a picture with no fallback'); } };
handler({ target: other }); n++;
console.log(`ok site picture fallback (${n} checks: a failed site picture becomes a plain tile, none shows broken)`);
