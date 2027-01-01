// Live 1.1 (Noam, iPhone): pressing "add" made the screen jump, because a change puts the picture's note and update button
// above the list and keep() only restored scrollTop. keep() now holds the pressed button where it was on the screen.
const assert = require('assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = (re) => { const m = html.match(re); assert.ok(m, 'found ' + re); return m[0]; };
const shiftSrc = src(/const keepShift=[^;]*;/), keepSrc = src(/function keep\(\)\{const el=\$\('scr'\)[^\n]*?el\.scrollTop\+=d\}\}/);
let n = 0;
// a screen whose render() inserts `grow` px above the list; the pressed button is rebuilt (a new node) at its old top + grow - scroll
function walk({ focused, grow, tapAge = 100 }) {
  const el = { scrollTop: 300, classList: { remove() {} }, contains: (x) => !!x && x.inEl, querySelectorAll: () => nodes };
  let nodes = [], extra = 0;
  const mk = (top) => ({ inEl: true, isConnected: true, top, id: 'b', tagName: 'BUTTON', parentElement: null, getAttribute: () => '', getBoundingClientRect() { return { top: this.top - (el.scrollTop - 300) }; } });
  const pressed = mk(500); nodes = [pressed];
  const doc = { activeElement: focused ? pressed : null };
  const render = () => { extra = grow; pressed.isConnected = false; const b = mk(500 + grow); nodes = [b]; if (focused) doc.activeElement = b; };
  const focusKey = (e) => e.id + '|' + e.tagName;
  const f = new Function('$', 'document', 'render', 'focusKey', 'refocus', 'FOC', 'KEEP_TAP', 'KEEP_AT', 'Date',
    shiftSrc + keepSrc + '; keep(); return 0;');
  f(() => el, doc, render, focusKey, () => {}, 'button', focused ? null : pressed, 1000, { now: () => 1000 + tapAge });
  return { el, nodes, extra };
}
let r = walk({ focused: false, grow: 120 });
assert.equal(r.el.scrollTop, 420, 'a tapped button (no focus, as on iOS) stays under the finger: scrolled by the 120 px added above'); n++;
r = walk({ focused: true, grow: 80 });
assert.equal(r.el.scrollTop, 380, 'a focused button stays where it was'); n++;
r = walk({ focused: false, grow: 0 });
assert.equal(r.el.scrollTop, 300, 'nothing added above: the screen does not move'); n++;
r = walk({ focused: false, grow: 120, tapAge: 9000 });
assert.equal(r.el.scrollTop, 300, 'an old tap is no anchor (a redraw from elsewhere keeps the scroll as before)'); n++;
assert.ok(html.includes("document.addEventListener('pointerdown'"), 'the last tap is remembered'); n++;
console.log(`keep place: ${n} checks passed`);
