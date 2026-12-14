// Every page is drawn light only. A phone's forced dark mode (Chrome's "dark theme for sites" on Android, and Android
// in-app browsers that darken pages) would otherwise guess at the colours: gold text on a darkened card, the logo's black
// letters on near-black. `only light`, given early in the head, tells the browser to leave the page as designed.
// node tests/color-scheme.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const pages = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
let n = 0;
for (const f of pages) {
  const s = fs.readFileSync(path.join(root, f), 'utf8');
  const m = s.match(/<meta name="color-scheme" content="([^"]+)">/);
  assert.ok(m, f + ': has a color-scheme meta tag');
  assert.equal(m[1], 'only light', f + ': the meta says only light');
  const firstStyle = s.search(/<style|<link rel="stylesheet"/);
  assert.ok(firstStyle < 0 || m.index < firstStyle, f + ': the meta comes before the first style sheet, so it counts from the first paint');
  for (const c of s.match(/color-scheme\s*:\s*[^;}"]+/g) || []) assert.ok(/only light/.test(c), f + ': a CSS color-scheme says only light: ' + c);
  n++;
}
assert.ok(n >= 4, 'checked the four pages');
console.log(`color-scheme: ${n} pages light only`);
