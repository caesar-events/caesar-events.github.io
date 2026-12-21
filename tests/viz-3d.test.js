// Run: node tests/viz-3d.test.js   (no dependencies)
// The 3D view of an item (open3d() in index.html) never leaves an empty box: a device that can't draw 3D (no WebGL)
// gets a plain line and keeps the item's picture; a model that doesn't arrive puts the picture back with a way to try
// again; a phone that runs out of memory for 3D (context lost) gets the plain line; a slow model says it is still coming.
const fs = require('fs'), assert = require('assert/strict');
globalThis.tu = globalThis.tu || ((s) => s); // tu(): the line in the chat's language (tests/viz-lang.test.js); these tests read Hebrew
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const a = html.indexOf('let HAS3D;'), b = html.indexOf('\n}\n', html.indexOf('async function open3d(id){')) + 3;
assert.ok(a > 0 && b > a, 'has3d()/open3d() not found');
const src = html.slice(a, b);
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

function el(tag) {
  const e = { tag, attrs: {}, text: '', connected: true, listeners: {}, classes: new Set(),
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }, removeAttribute(k) { delete this.attrs[k]; },
    get textContent() { return this.text; }, set textContent(v) { this.text = v; },
    get isConnected() { return this.connected; },
    get id() { return this.attrs.id; }, set id(v) { this.attrs.id = v; },
    classList: null, addEventListener(k, f) { (this.listeners[k] = this.listeners[k] || []).push(f); },
    fire(k, ev) { (this.listeners[k] || []).forEach((f) => f(ev)); },
    replaceWith(o) { this.connected = false; env.page.push(o); if (o.attrs && o.attrs.id === 'b3d') env.btn = o; },
  };
  e.classList = { add: (c) => e.classes.add(c), remove: (c) => e.classes.delete(c) };
  return e;
}
let env;
function load({ webgl = true } = {}) {
  const btn = el('button'); btn.attrs.id = 'b3d'; btn.text = 'לראות בתלת־ממד ואצלכם במקום';
  const mv = el('model-viewer'); mv.canActivateAR = false;
  const box = el('div'); let html_ = '<img class="th">';
  Object.defineProperty(box, 'innerHTML', { get: () => html_, set: (v) => { html_ = v; } });
  box.querySelector = (q) => (q === 'model-viewer' && html_.includes('<model-viewer') ? mv : null);
  env = { page: [], timers: [], toasts: [], btn, mv, box, loads: 0 };
  const fake = {
    document: {
      querySelector: (q) => (q === '#sheetBody .big' && box.connected ? box : null),
      createElement: (tag) => (tag === 'canvas' ? { getContext: () => (webgl ? {} : null) } : el(tag)),
    },
    $: (id) => (id === 'b3d' ? env.btn : null),
    M3: { 'tb-oak': 'oak' }, P: { 'tb-oak': { n: 'שולחן אלון' } },
    load3d: async () => { env.loads++; }, esc: (x) => x, thumb: () => '<img class="th">',
    toast: (m) => env.toasts.push(m), DESK: false, location: { href: 'https://x/' }, URL,
    setTimeout: (f, ms) => { env.timers.push({ f, ms }); return env.timers.length; }, clearTimeout: () => {},
  };
  const api = new Function(...Object.keys(fake), 'const tu=s=>s;' + src + '\nreturn {open3d,has3d,M3_NO,M3_SLOW};')(...Object.values(fake));
  return api;
}

(async () => {
  await t('with no WebGL the viewer is never loaded and a plain line replaces the button', async () => {
    const api = load({ webgl: false });
    await api.open3d('tb-oak');
    assert.equal(env.loads, 0, 'the 1 MB viewer is not downloaded');
    assert.equal(env.page.length, 1); assert.equal(env.page[0].text, api.M3_NO); assert.equal(env.page[0].attrs.role, 'status');
    assert.equal(env.box.innerHTML, '<img class="th">', 'the item picture stays');
  });
  await t('with WebGL the model shows, says it is loading, then gives the turning hint on load', async () => {
    const api = load();
    await api.open3d('tb-oak');
    assert.ok(env.box.innerHTML.includes('<model-viewer'));
    const note = env.page[0]; assert.equal(note.text, 'טוענים את התצוגה בתלת־ממד…');
    env.mv.fire('load'); assert.ok(note.text.startsWith('דגם להמחשה בגודל אמיתי'));
  });
  await t('a slow model says it is still coming after 15 seconds, and not once it has loaded', async () => {
    let api = load(); await api.open3d('tb-oak');
    const slow = env.timers.find((x) => x.ms === 15000); slow.f(); assert.equal(env.page[0].text, api.M3_SLOW);
    api = load(); await api.open3d('tb-oak'); env.mv.fire('load');
    env.timers.find((x) => x.ms === 15000).f(); assert.notEqual(env.page[0].text, api.M3_SLOW);
  });
  await t('a model that did not arrive puts the picture back with a try-again button', async () => {
    const api = load(); await api.open3d('tb-oak');
    env.mv.fire('error', { detail: { type: 'loadfailure' } });
    assert.equal(env.box.innerHTML, '<img class="th">'); assert.ok(!env.box.classes.has('m3'));
    const again = env.page[1]; assert.equal(again.attrs.id, 'b3d'); assert.equal(again.text, 'לנסות לטעון שוב');
    assert.equal(again.attrs.onclick, "open3d('tb-oak')");
  });
  await t('a phone that lost 3D memory gets the plain line, and later items are not offered 3D again', async () => {
    const api = load(); await api.open3d('tb-oak');
    env.mv.fire('error', { detail: { type: 'webglcontextlost' } });
    assert.equal(env.page[0].text, api.M3_NO); assert.equal(env.box.innerHTML, '<img class="th">');
    assert.equal(api.has3d(), false);
  });
  await t('an error after the sheet was closed touches nothing', async () => {
    load(); const api = load(); await api.open3d('tb-oak'); env.box.connected = false;
    env.mv.fire('error', { detail: { type: 'loadfailure' } });
    assert.equal(env.page.length, 1, 'no button added to a closed sheet');
  });
  console.log(n + ' tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
