// Small product pictures (page speed, 13.12): every product the app shows as a thumbnail has a small copy in
// assets/products/t/, so no list asks for a missing file; and the small copies stay small.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let n = 0;
const keys = [...new Set([...html.matchAll(/q:'([a-z-]+)'/g)].map((m) => m[1]))];
assert.ok(keys.length > 20, 'found the product keys');
for (const k of keys) {
  const f = path.join(root, 'assets/products/t', `f-${k}-sun.webp`);
  assert.ok(fs.existsSync(f), 'missing small picture for ' + k + ': make it from the full one at 330x240 (see caesar/perf-13-12.md)');
  assert.ok(fs.statSync(f).size < 20 * 1024, 'small picture over 20 KB: ' + k);
  n++;
}
// thumbnails come from tsrc(), never from the full-size src(), in the list, the spec rows and the sent page
for (const at of ['const thumb=', 'const ckRow=']) {
  const line = html.slice(html.indexOf(at), html.indexOf('\n', html.indexOf(at) + at.length + 400));
  assert.ok(/tsrc\(/.test(line) && !/<img src="\$\{src\(/.test(line), at + ' uses the small pictures');
}
assert.ok(fs.statSync(path.join(root, 'assets/venue-thumb.webp')).size < 8 * 1024, 'the sample venue button has its own tiny picture');
assert.ok(!/class="sample-thumb" src="assets\/venue\.jpg"/.test(html), 'the 32px sample button does not download the full venue photo');
console.log(`ok   tests/thumbs.test.js: ${n} small pictures in place`);
