// Design 13.12: the result moment, when the event picture arrives. It must stay smooth on a mid-range phone
// (only opacity and transform move), play once (only on .fresh), and stand still when the phone asks for less motion.
const fs = require('fs'), path = require('path'), assert = require('assert');
const css = fs.readFileSync(path.join(__dirname, '..', 'ui', 'ui.css'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const start = css.lastIndexOf('/*', css.indexOf('===== The result moment')), end = css.indexOf('===== The event picture: compare');
ok(start > 0 && end > start, 'the result-moment block is in the stylesheet, before the compare block');
const block = css.slice(start, end).replace(/\/\*[\s\S]*?\*\//g, '');
// every keyframe the reveal uses moves only opacity and transform
for (const k of ['vz-in', 'vz-light']) {
  const m = css.match(new RegExp('@keyframes ' + k + '\\{((?:[^{}]*\\{[^}]*\\})*)\\}'));
  ok(m, k + ' keyframes exist');
  const props = [...m[1].matchAll(/([a-z-]+)\s*:/g)].map(x => x[1]);
  ok(props.length && props.every(p => p === 'opacity' || p === 'transform'), k + ' moves only opacity and transform');
}
ok(/@keyframes enter\{from\{opacity:0;transform:translateY\(10px\)\}\}/.test(html), 'the shared enter keyframes still move only opacity and transform');
// nothing in the block animates a filter, a shadow or a size
ok(!/(filter|box-shadow|width|height|top|left)\s*[^;{}]*\b(transition|animation)/.test(block) && !/transition:[^;}]*(filter|box-shadow|width|height)/.test(block), 'no costly property is animated');
// the animations run only on the render where the picture is new
const anim = [...block.matchAll(/([^{}]+)\{[^}]*animation:(?!none)[^}]*\}/g)].map(x => x[1].trim()).filter(s => !s.startsWith('@') && !s.startsWith('to') && !/^\d/.test(s));
ok(anim.length >= 4 && anim.every(s => s.split(',').every(p => p.includes('.fresh'))), 'every reveal animation is scoped to .fresh');
ok(/fresh=VZ\.fresh;VZ\.fresh=0/.test(html), 'the app clears fresh after one render, so a redraw never replays it');
// reduced motion stops all of it
const rm = block.slice(block.indexOf('@media (prefers-reduced-motion:reduce)'));
ok(/\.shot\.vz\.fresh img:not\(\.vph\)/.test(rm) && /\.stick:has\(\.shot\.vz\.fresh\)~\*\{animation:none\}/.test(rm), 'reduce motion stops the picture and the rise');
ok(/\.shot\.vz\.fresh::before\{display:none\}/.test(rm), 'reduce motion removes the light');
ok(/@media \(prefers-reduced-motion:reduce\)\{\.shot\.vz \.vph,\.vcmp button\{transition:none\}\}/.test(css), 'reduce motion stops the compare fade');
// the compare stays two states (viz's rule: the photo never lies exactly under the picture), not a drag slider
const cmpUI = (html.match(/cmpUI=[^;]*;/) || [''])[0];
ok(/<div class="vcmp"[^`]*<button[^`]*onclick="cmp\(1\)"[^`]*onclick="cmp\(0\)"/.test(cmpUI) && !/<input/.test(cmpUI), 'compare is two buttons, no slider');
console.log(`ok result look (${n} checks)`);
