// Run: node tests/viz-dialogs.test.js   (no dependencies)
// The 360 view (#pano) and the seating diagram (#planv) are full-screen layers. From a keyboard or a screen reader they work
// like the picture viewer: focus lands on the ✕, Tab stays inside, Esc closes (and does not also close a sheet beneath),
// and closing puts focus back on the button that opened the layer. The picture area can take focus, so arrows scroll it.
const fs = require('fs'), assert = require('assert/strict');
globalThis.tu = globalThis.tu || ((s) => s); // tu(): the line in the chat's language (tests/viz-lang.test.js); these tests read Hebrew
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const grab = (re, what) => { const m = html.match(re); assert.ok(m, what + ' not found'); return m[0]; };
const src = grab(/function dlg\(o,close\)\{[\s\S]*?\n  const x=o\.querySelector\('\.px'\);if\(x&&x\.focus\)x\.focus\(\)\}\n/, 'dlg()')
  + grab(/function dlgBack\(o\)\{.*\n/, 'dlgBack()') + grab(/function panoClose\(\)\{.*\n/, 'panoClose()')
  + grab(/function planOpen\(\)\{[\s\S]*?\nfunction planClose\(\)\{.*\n/, 'planOpen()/planClose()');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

function world() {
  const doc = { activeElement: null, layers: {} };
  const btn = (name) => { const b = { name, isConnected: true, focus() { doc.activeElement = b; } }; return b; };
  const layer = () => {
    const o = { attrs: {}, html: '', setAttribute(k, v) { o.attrs[k] = v; }, remove() { delete doc.layers[o.id]; },
      set innerHTML(h) { o.html = h; o.px = btn('x'); o.area = /tabindex="0"/.test(h) ? btn('area') : null; }, get innerHTML() { return o.html; },
      querySelector: (q) => (q === '.px' ? o.px : null), querySelectorAll: () => [o.px, o.area].filter(Boolean) };
    return o;
  };
  const env = {
    document: Object.assign(doc, { createElement: layer, body: { appendChild: (o) => { doc.layers[o.id] = o; } } }),
    $: (id) => doc.layers[id] || null, seatPlan: () => ({ svg: '<svg></svg>' }),
  };
  const api = new Function(...Object.keys(env), 'const tu=s=>s;' + src + '\nreturn {dlg,panoClose,planOpen,planClose};')(...Object.values(env));
  return { doc, btn, layer, api };
}
const key = (o, k, shift) => { let stopped = false; o.onkeydown({ key: k, shiftKey: !!shift, preventDefault() {}, stopPropagation() { stopped = true; } }); return stopped; };

t('the seating diagram: focus on its ✕, Tab moves between ✕ and the diagram, Esc closes and gives focus back', () => {
  const w = world(), opener = w.btn('plan'); opener.focus();
  w.api.planOpen(); const o = w.doc.layers.planv;
  assert.equal(o.attrs.role, 'dialog'); assert.equal(o.attrs['aria-modal'], 'true'); assert.equal(w.doc.activeElement, o.px);
  key(o, 'Tab'); assert.equal(w.doc.activeElement, o.area); key(o, 'Tab'); assert.equal(w.doc.activeElement, o.px);
  key(o, 'Tab', true); assert.equal(w.doc.activeElement, o.area);
  assert.equal(key(o, 'Escape'), true, 'Esc stops here, so a sheet beneath stays open'); assert.equal(w.doc.layers.planv, undefined); assert.equal(w.doc.activeElement, opener);
});
t('the seating diagram: a tap on ✕ or on the dark edge closes it and gives focus back', () => {
  const w = world(), opener = w.btn('plan'); opener.focus();
  w.api.planOpen(); const o = w.doc.layers.planv;
  o.onclick({ target: o }); assert.equal(w.doc.layers.planv, undefined); assert.equal(w.doc.activeElement, opener);
});
t('the 360 view: the opener is kept when the waiting box turns into the picture, and closing returns to it', () => {
  const w = world(), opener = w.btn('pano'); opener.focus();
  const o = w.layer(); o.id = 'pano'; o.innerHTML = '<button class="px">✕</button><div class="pw" role="status"></div>'; w.doc.layers.pano = o;
  w.api.dlg(o, w.api.panoClose); assert.equal(w.doc.activeElement, o.px);
  o.innerHTML = '<button class="px">✕</button><div class="ps" tabindex="0"><img></div>'; w.api.dlg(o, w.api.panoClose);
  assert.equal(w.doc.activeElement, o.px, 'focus on the new ✕'); key(o, 'Tab'); assert.equal(w.doc.activeElement, o.area, 'the picture can take focus, so arrows scroll it');
  key(o, 'Escape'); assert.equal(w.doc.layers.pano, undefined); assert.equal(w.doc.activeElement, opener);
});
t('a button that is gone by the time the layer closes is left alone', () => {
  const w = world(), opener = w.btn('pano'); opener.focus();
  w.api.planOpen(); opener.isConnected = false; const was = w.doc.activeElement;
  w.api.planClose(); assert.equal(w.doc.activeElement, was);
});
t('the 360 view and the diagram both use the shared helper in index.html', () => {
  assert.equal((html.match(/dlg\(o,panoClose\)/g) || []).length, 2, 'on the waiting box and on the picture');
  assert.ok(/<div class="ps" tabindex="0">/.test(html) && /<div class="pv" tabindex="0">/.test(html));
});
console.log(n + ' tests passed');
