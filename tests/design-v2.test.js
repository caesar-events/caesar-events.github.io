// Design direction 2 (UI design, 27.12): ui/v2.css holds the new tokens and shared pieces, every name starting with v2-, so screens
// move one at a time; it loads after ui.css; dark mode swaps its tokens in dark.css; every text colour passes WCAG AA.
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const css = R('ui/v2.css') + R('ui/v2-kit.css'), dark = R('ui/dark.css'), app = R('index.html');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const tok = (src, k) => { const m = src.match(new RegExp('--v2-' + k + ':(#[0-9A-Fa-f]{6})')); assert.ok(m, k); return m[1]; };
const L = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const cr = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
// every selector and custom property in v2.css is namespaced, so nothing in the old screens changes until a screen opts in
const sels = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^}]*\})*[^}]*\}/g, '').match(/(^|\})\s*([^{}@]+)\{/g).map(s => s.replace(/^\}?\s*/, '').replace(/\{$/, '').trim());
const stray = sels.filter(s => s !== ':root' && !s.split(',').every(p => /\.v2|\[dir=rtl\] \.v2/.test(p)));
ok(stray.length === 0, 'only .v2… selectors: ' + stray.join(' | '));
ok(app.indexOf('href="ui/v2.css"') > app.indexOf('<link rel="stylesheet" href="ui/ui.css">'), 'loads after ui.css');
// contrast, light and dark: body text 4.5:1, display-size gold 3:1
for (const [src, bgs, name] of [[css, ['paper', 'surface', 'sunk', 'gold-wash'], 'light'], [dark, ['paper', 'surface', 'sunk', 'gold-wash'], 'dark']]) {
  for (const k of ['ink', 'ink-2', 'ink-3', 'gold-ink']) for (const b of bgs) ok(cr(tok(src, k), tok(src, b)) >= 4.5, `${name}: ${k} on ${b}`);
  for (const b of ['paper', 'surface']) ok(cr(tok(src, 'gold-display'), tok(src, b)) >= 3, `${name}: display gold on ${b}`);
  ok(cr(tok(src, 'on-gold'), tok(src, 'gold')) >= 4.5 && cr(tok(src, 'on-gold'), tok(src, 'gold-press')) >= 4.5, `${name}: dark text on gold buttons`);
}
// calm motion that stops when asked; a focus ring everyone can see; logical sides for the four languages
ok(/@media \(prefers-reduced-motion:reduce\)\{\.v2-rise\{animation:none\}/.test(css), 'no motion when asked');
ok(/\.v2 :focus-visible\{[^}]*box-shadow:var\(--v2-ring\)/.test(css), 'a focus ring');
ok(!/(?:margin|padding)-(?:left|right)|[^-]left:|[^-]right:/.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), 'logical sides only');
console.log(`ok design v2 (${n} checks)`);
