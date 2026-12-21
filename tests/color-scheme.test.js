// Light and dark (design 14.12). The customer app (index.html) and the rep desk (admin.html) have a real dark mode:
// the meta says "light dark", each page carries its own dark colours (ui/dark.css, the desk's dark block), and the logo
// swaps to the version with light letters. The two small pages (brief, accessibility) have no dark design yet, so they stay
// "only light", which also stops a phone's forced dark mode from guessing at their colours.
// node tests/color-scheme.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const DARK = ['index.html', 'admin.html'];
const pages = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
let n = 0;
for (const f of pages) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  const m = s.match(/<meta name="color-scheme" content="([^"]+)">/);
  assert.ok(m, f + ': has a color-scheme meta tag');
  const firstStyle = s.search(/<style|<link rel="stylesheet"/);
  assert.ok(firstStyle < 0 || m.index < firstStyle, f + ': the meta comes before the first style sheet, so it counts from the first paint');
  if (DARK.includes(f)) {
    assert.equal(m[1], 'light dark', f + ': the meta says light dark');
    assert.ok(/name="theme-color" content="#[0-9A-Fa-f]{6}" media="\(prefers-color-scheme: dark\)"/.test(s), f + ': a dark theme-color for the phone bar');
    assert.ok(/caesar-logo-dark\.webp/.test(s) || (f === 'index.html' && /ui\/dark\.css/.test(s)), f + ': the logo swaps to light letters in dark');
    for (const c of s.match(/color-scheme\s*:\s*[^;}"]+/g) || []) assert.ok(!/only light/.test(c), f + ': no CSS rule pins this page to light: ' + c);
  } else {
    assert.equal(m[1], 'only light', f + ': the meta says only light');
    for (const c of s.match(/color-scheme\s*:\s*[^;}"]+/g) || []) assert.ok(/only light/.test(c), f + ': a CSS color-scheme says only light: ' + c);
  }
  n++;
}
// the customer app's dark sheet: loaded only on dark phones (light phones don't wait for it), and swaps the logo
const idx = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(/<link rel="stylesheet" href="ui\/dark\.css" media="\(prefers-color-scheme: dark\)">/.test(idx), 'index.html loads ui/dark.css for dark phones only');
const dark = fs.readFileSync(path.join(root, 'ui/dark.css'), 'utf8');
assert.ok(/color-scheme\s*:\s*dark/.test(dark), 'ui/dark.css sets color-scheme: dark');
assert.ok(/img\.logo\{content:url\(\.\.\/assets\/logo\/caesar-logo-dark\.webp\)\}/.test(dark), 'ui/dark.css swaps the logo');
assert.ok(fs.existsSync(path.join(root, 'assets/logo/caesar-logo-dark.webp')), 'the dark logo file is there');
// the desk's dark block is screen only, so a printed spec stays black on white
const adm = fs.readFileSync(path.join(root, 'admin.html'), 'utf8');
assert.ok(/@media screen and \(prefers-color-scheme:dark\)/.test(adm), 'admin.html dark colours are screen only');
assert.ok(n >= 4, 'checked the four pages');
console.log(`color-scheme: ${n} pages (${DARK.length} with dark mode)`);
