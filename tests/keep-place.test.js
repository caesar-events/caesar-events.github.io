// Live 1.1 (Noam, iPhone): pressing "add" made the screen jump, because a change puts the picture's note and update button
// above the list and keep() only restored scrollTop. keep() now holds the pressed button where it was on the screen.
const assert = require('assert'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = (re) => { const m = html.match(re); assert.ok(m, 'found ' + re); return m[0]; };
const shiftSrc = src(/const keepShift=[^;]*;/), headSrc = src(/const keepHead=[^\n]*/), keepSrc = src(/function keep\(\)\{const el=\$\('scr'\)[^\n]*?el\.scrollTop\+=d\}\}/);
let n = 0;
// a screen whose render() inserts `grow` px above the list; the pressed button is rebuilt (a new node) at its old top + grow - scroll
function walk({ focused, grow, tapAge = 100, gone = false }) {
  const el = { scrollTop: 300, classList: { remove() {} }, contains: (x) => !!x && x.inEl, querySelectorAll: (q) => (q === 'h2,h3' ? heads : nodes) };
  let nodes = [], heads = [], extra = 0;
  // the heading of the pressed button's row, above it in the page (compareDocumentPosition 4: the button follows it)
  const head = (top) => ({ inEl: true, tagName: 'H3', textContent: 'עיצוב ואווירה', top, compareDocumentPosition: () => 4, getBoundingClientRect() { return { top: this.top - (el.scrollTop - 300) }; } });
  const mk = (top) => ({ inEl: true, isConnected: true, top, id: 'b', tagName: 'BUTTON', parentElement: null, getAttribute: () => '', getBoundingClientRect() { return { top: this.top - (el.scrollTop - 300) }; } });
  const pressed = mk(500); nodes = [pressed]; heads = [head(420)];
  const doc = { activeElement: focused ? pressed : null };
  const render = () => { extra = grow; pressed.isConnected = false; heads = [head(420 + grow)]; if (gone) { const o = mk(500 + grow); o.id = 'other'; nodes = [o]; if (focused) doc.activeElement = null; return; } const b = mk(500 + grow); nodes = [b]; if (focused) doc.activeElement = b; };
  const focusKey = (e) => e.id + '|' + e.tagName;
  const f = new Function('$', 'document', 'render', 'focusKey', 'refocus', 'FOC', 'KEEP_TAP', 'KEEP_AT', 'Date',
    shiftSrc + headSrc + ';' + keepSrc + '; keep(); return 0;');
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
r = walk({ focused: false, grow: 274, gone: true });
assert.equal(r.el.scrollTop, 574, 'a + under "להוסיף עוד" that turns into the count: its row heading holds the place (the piece added a row above)'); n++;
assert.ok(html.includes("document.addEventListener('pointerdown'"), 'the last tap is remembered'); n++;
console.log(`keep place: ${n} checks passed`);
