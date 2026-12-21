// The logo versions (design 14.12): every file the pages, the manifest and dark mode point to exists, and the icons
// have the sizes phones expect. The files are made by tools/logo/make-logos.py; see assets/logo/README.md.
// node tests/logo-variants.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p));
let n = 0;
function pngSize(p) {
  const b = read(p);
  assert.equal(b.toString('latin1', 1, 4), 'PNG', p + ': is a PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
const logo = 'assets/logo/';
for (const f of ['caesar-logo-light.png', 'caesar-logo-light.webp', 'caesar-logo-dark.png', 'caesar-logo-dark.webp',
  'caesar-logo-mono-black.png', 'caesar-logo-mono-white.png', 'caesar-emblem.png', 'caesar-emblem-mono-black.png',
  'caesar-emblem-mono-white.png', 'source/wordmark.png', 'source/emblem-on-white.png', 'README.md']) {
  assert.ok(fs.existsSync(path.join(root, logo, f)), logo + f + ': exists'); n++;
}
for (const f of ['caesar-logo-light.png', 'caesar-logo-dark.png', 'caesar-logo-mono-black.png', 'caesar-logo-mono-white.png']) {
  assert.deepEqual(pngSize(logo + f), pngSize('assets/caesar-logo.png'), f + ': same size as the logo the pages load'); n++;
}
for (const [p, s] of [['apple-touch-icon.png', 180], ['assets/icons/icon-192.png', 192], ['assets/icons/icon-512.png', 512],
  ['assets/icons/icon-maskable-512.png', 512], ['assets/icons/favicon-32.png', 32]]) {
  assert.deepEqual(pngSize(p), [s, s], p + ': ' + s + ' square'); n++;
}
const ico = read('favicon.ico');
const sizes = [];
for (let i = 0; i < ico.readUInt16LE(4); i++) sizes.push(ico[6 + i * 16] || 256);
for (const s of [16, 32, 48]) { assert.ok(sizes.includes(s), 'favicon.ico has ' + s + 'px'); n++; }
const man = JSON.parse(read('manifest.webmanifest'));
for (const i of man.icons) { assert.ok(fs.existsSync(path.join(root, i.src)), 'manifest icon ' + i.src + ' exists'); n++; }
assert.ok(man.icons.some((i) => i.purpose === 'maskable'), 'the manifest has a maskable icon'); n++;
for (const f of ['ui/dark.css', 'admin.html']) {
  const m = read(f).toString().match(/caesar-logo-dark\.webp/);
  assert.ok(m, f + ': dark mode uses the dark logo'); n++;
}
const prev = read('tools/preview/logos.html').toString();
for (const f of fs.readdirSync(path.join(root, logo)).filter((x) => /\.(png|webp)$/.test(x))) {
  const stem = f.replace(/\.(png|webp)$/, '');
  assert.ok(prev.includes(stem + '.'), 'the logos preview shows ' + stem); n++;
}
console.log('logo variants: ' + n + ' checks passed');
