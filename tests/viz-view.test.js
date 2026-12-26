// Run: node tests/viz-view.test.js   (no dependencies)
// The picture full screen (vizOpen() in index.html): it opens the picture, or their own photo while the comparison shows it;
// nothing opens while a picture is being made; a double tap zooms in and back out; zoom stays between 1x and 4x;
// ✕ and Esc close it and give focus back to the הגדלה button; the picture's address is set as a property, never written into HTML.
const fs = require('fs'), assert = require('assert/strict');
globalThis.tu = globalThis.tu || ((s) => s); // tu(): the line in the chat's language (tests/viz-lang.test.js); these tests read Hebrew
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const m = html.match(/const VV=\{[\s\S]*?\nfunction vizOpen\(\)\{[\s\S]*?\n\}\n/); assert.ok(m, 'vizOpen() not found');
const src = m[0];
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

function el(tag) {
  const e = { tag, style: {}, attrs: {}, kids: {}, listeners: {}, classes: new Set(), scrollLeft: 0, scrollTop: 0, offsetLeft: 0, offsetTop: 0,
    get offsetWidth() { return parseInt(this.style.width) || 0; }, get offsetHeight() { return Math.round((parseInt(this.style.width) || 0) / 1.5); },
    naturalWidth: 1500, naturalHeight: 1000, focused: 0,
    setAttribute(k, v) { this.attrs[k] = v; }, focus() { this.focused++; G.focus = this; },
    remove() { this.removed = true; G.open = null; },
    addEventListener(k, f) { this.listeners[k] = f; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 400, height: 800 }),
    classList: { toggle(c, on) { on ? e.classes.add(c) : e.classes.delete(c); } },
    querySelector(s) { return this.kids[s] || (this.kids[s] = el(s)); } };
  return e;
}
let G;
function load(state) {
  G = { open: null, focus: null, resize: 0 };
  const zoomBtn = el('.vzm');
  const env = Object.assign({
    VZ: { img: 'data:image/jpeg;base64,AAAA', busy: false }, CMP: 0, S: { photo: '' },
    $: (id) => (id === 'vzv' ? G.open : null),
    document: { createElement: (tg) => { const o = el(tg); o.kids['.zs'] = el('.zs'); o.kids['.zs'].kids.img = el('img'); return o; },
      body: { appendChild(o) { G.open = o; } }, querySelector: () => zoomBtn, get activeElement() { return G.focus; } },
    addEventListener: (k) => { if (k === 'resize') G.resize++; }, removeEventListener: (k) => { if (k === 'resize') G.resize--; },
    requestAnimationFrame: () => { G.raf = (G.raf || 0) + 1; return G.raf; }, cancelAnimationFrame: () => { G.rafOff = (G.rafOff || 0) + 1; },
    setInterval: () => { G.ticks = (G.ticks || 0) + 1; return 7; }, clearInterval: (id) => { if (id === 7) G.ticks--; },
  }, state);
  const api = new Function(...Object.keys(env), 'const tu=s=>s;' + src + '\nreturn {vizOpen, vizClose, VV};')(...Object.values(env));
  return { api, zoomBtn };
}
const img = () => G.open.kids['.zs'].kids.img, sc = () => G.open.kids['.zs'];

t('the picture opens full screen, as a dialog with a close button that takes focus', () => {
  const { api } = load({});
  api.vizOpen();
  assert.ok(G.open); assert.equal(G.open.id, 'vzv'); assert.equal(G.open.attrs.role, 'dialog'); assert.equal(G.open.attrs['aria-modal'], 'true');
  assert.equal(img().src, 'data:image/jpeg;base64,AAAA'); assert.equal(G.open.kids['.px'].focused, 1);
  assert.ok(!G.open.innerHTML.includes('data:image'), 'the address never goes through innerHTML');
  assert.ok(G.open.innerHTML.includes('aria-label="סגירה"'));
});
t('while the comparison shows their photo, the photo opens', () => {
  load({ CMP: 1, S: { photo: 'blob:mine' } }).api.vizOpen();
  assert.equal(img().src, 'blob:mine'); assert.equal(img().alt, 'התמונה שצילמתם של המקום');
  load({ CMP: 1, S: { photo: '' } }).api.vizOpen();
  assert.equal(img().src, 'assets/venue.jpg'); assert.equal(img().alt, 'רחבה מרוצפת עם פרגולה לבנה מול הים');
});
t('nothing opens while a picture is being made, or with no picture', () => {
  load({ VZ: { img: 'x', busy: true } }).api.vizOpen(); assert.equal(G.open, null);
  load({ VZ: { img: '', busy: false } }).api.vizOpen(); assert.equal(G.open, null);
});
t('it fits the screen when the picture loads, then a double tap zooms in and a second double tap back out', () => {
  const { api } = load({}); api.vizOpen(); img().onload();
  assert.equal(img().style.width, '400px', 'a wide picture fills the width');
  const tap = (x, y) => sc().onclick({ clientX: x, clientY: y });
  tap(100, 100); assert.equal(api.VV.z, 1, 'one tap does nothing');
  tap(100, 100); assert.equal(api.VV.z, 2.5); assert.equal(img().style.width, '1000px'); assert.ok(G.open.classes.has('zin'));
  assert.ok(sc().scrollLeft > 0 && sc().scrollTop > 0, 'the tapped spot stays under the finger');
  tap(100, 100); tap(100, 100); assert.equal(api.VV.z, 1); assert.ok(!G.open.classes.has('zin'));
});
t('two fingers zoom, between 1x and 4x', () => {
  const { api } = load({}); api.vizOpen(); img().onload();
  const touches = (d) => [{ clientX: 200 - d / 2, clientY: 400 }, { clientX: 200 + d / 2, clientY: 400 }];
  let stopped = 0;
  sc().listeners.touchstart({ touches: touches(100) });
  sc().listeners.touchmove({ touches: touches(200), preventDefault: () => stopped++ });
  assert.equal(api.VV.z, 2); assert.equal(stopped, 1, 'the page itself does not zoom');
  sc().listeners.touchmove({ touches: touches(2000), preventDefault() {} }); assert.equal(api.VV.z, 4);
  sc().listeners.touchmove({ touches: touches(10), preventDefault() {} }); assert.equal(api.VV.z, 1);
  sc().listeners.touchend({ touches: [] }); assert.equal(api.VV.p, null);
});
t('✕ and Esc close it, stop listening for resize, and give focus back to הגדלה', () => {
  let r = load({}); r.api.vizOpen(); assert.equal(G.resize, 1);
  G.open.kids['.px'].onclick(); assert.equal(G.open, null); assert.equal(G.resize, 0); assert.equal(r.zoomBtn.focused, 1);
  r = load({}); r.api.vizOpen();
  let prevented = 0, stopped = 0; G.open.onkeydown({ key: 'Escape', preventDefault: () => prevented++, stopPropagation: () => stopped++ });
  assert.equal(G.open, null); assert.equal(prevented, 1); assert.equal(stopped, 1, 'Esc stops here, so a sheet beneath stays open');
});
t('Tab stays inside while it is open: between the close button and the picture, which takes focus so the arrows move a zoomed picture', () => {
  load({}).api.vizOpen(); const x = G.open.kids['.px'], z = sc(); let p = 0;
  assert.equal(G.focus, x); assert.ok(/<div class="zs" tabindex="0">/.test(G.open.innerHTML));
  G.open.onkeydown({ key: 'Tab', preventDefault: () => p++ }); assert.equal(p, 1); assert.equal(G.focus, z);
  G.open.onkeydown({ key: 'Tab', shiftKey: true, preventDefault: () => p++ }); assert.equal(p, 2); assert.equal(G.focus, x);
});
t('the full-screen styles sit in the viz-view block', () => {
  const css = html.match(/\/\* viz-view:[\s\S]*?\/\* \/viz-view \*\//); assert.ok(css, 'viz-view block');
  assert.ok(css[0].includes('#vzv{') && css[0].includes('.vzm{'));
});
t('a turn is caught without a resize event: a frame watch and a timer run while it is open, and stop when it closes', () => {
  const { api } = load(); api.vizOpen();
  assert.ok(G.raf >= 1, 'a frame watch starts'); assert.equal(G.ticks, 1, 'one timer');
  api.vizOpen(); assert.equal(G.ticks, 1, 'opening again while open starts no second timer');
  api.vizClose(); assert.equal(G.ticks, 0, 'closing stops the timer'); assert.ok(G.rafOff >= 1, 'and the frame watch');
});
console.log(n + ' tests passed');
