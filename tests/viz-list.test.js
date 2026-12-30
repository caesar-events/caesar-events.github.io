// Run: node tests/viz-list.test.js   (no dependencies)
// The line under a finished picture that leads to the equipment list (vizListLine()/toList() in index.html):
// it shows only for a finished picture that matches what is chosen now, counts like the send bar, says "פריט אחד" for one,
// and its tap scrolls the list's first heading just below a pinned picture and moves focus there.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const m = html.match(/function vizListLine\(\)\{[\s\S]*?\nfunction toList\(\)\{[\s\S]*?\} \/\/ keyboard[^\n]*\n/); assert.ok(m, 'vizListLine() not found');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

function load(o = {}) {
  const seen = { scrolled: null, focus: null };
  const head = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, focus(opt) { seen.focus = opt; }, getBoundingClientRect: () => ({ top: 900 }) };
  const stick = { offsetHeight: 310 };
  const sc = { scrollTop: 100, getBoundingClientRect: () => ({ top: 60 }), scrollTo(a) { seen.scrolled = a; },
    querySelector: (q) => (q === 'h3.cat' ? (o.noHead ? null : head) : q === '.stick' ? stick : null) };
  const env = {
    VZ: Object.assign({ on: true, busy: false }, o.VZ), vizShown: () => o.shown !== false,
    specCount: () => ({ all: o.all ?? 12 }), lines: () => new Array(o.lines ?? 5),
    $: () => sc, getComputedStyle: () => ({ position: o.pos || 'sticky' }), matchMedia: () => ({ matches: !!o.still }),
  };
  const api = new Function(...Object.keys(env), m[0] + '\nreturn {vizListLine, toList};')(...Object.values(env));
  return { api, seen, head };
}

t('a finished picture gets the line with the count the send bar shows', () => {
  const h = load().api.vizListLine();
  assert.ok(h.startsWith('<button class="vlist" onclick="toList()">מה בהדמיה: <b>12 פריטים</b>'));
  assert.ok(h.includes('aria-hidden="true"'), 'the chevron is hidden from screen readers');
  assert.ok(load({ all: 0, lines: 4 }).api.vizListLine().includes('<b>4 פריטים</b>'), 'the app\'s own list when the engine has none');
  assert.ok(load({ all: 1 }).api.vizListLine().includes('<b>פריט אחד</b>'));
});
t('no line while the picture is made, for a picture from before a change, without a picture engine, or with nothing chosen', () => {
  assert.equal(load({ VZ: { busy: true } }).api.vizListLine(), '');
  assert.equal(load({ shown: false }).api.vizListLine(), '');
  assert.equal(load({ VZ: { on: false } }).api.vizListLine(), '');
  assert.equal(load({ all: 0, lines: 0 }).api.vizListLine(), '');
});
t('the tap brings the list\'s first heading just below the pinned picture and moves focus there', () => {
  const r = load(); r.api.toList();
  assert.equal(r.seen.scrolled.top, 900 - 60 + 100 - 300 - 8); assert.equal(r.seen.scrolled.behavior, 'smooth');
  assert.equal(r.head.attrs.tabindex, '-1'); assert.deepEqual(r.seen.focus, { preventScroll: true });
});
t('a picture that scrolls away (not pinned) is not subtracted; reduced motion jumps', () => {
  const r = load({ pos: 'static', still: true }); r.api.toList();
  assert.equal(r.seen.scrolled.top, 900 - 60 + 100 - 8); assert.equal(r.seen.scrolled.behavior, 'auto');
});
t('no list heading: nothing happens', () => {
  const r = load({ noHead: true }); r.api.toList(); assert.equal(r.seen.scrolled, null);
});
t('the result screen puts the line right under the picture', () => {
  // the picture block may hold the "להזיז" hint for a computer (design, next release); the line still follows the block directly
  assert.ok(/<div class="stick">\$\{shot\('toggle'\)\}(\$\{mvHint\?`<p class="vnote v2-hintd">\$\{mvHint\}<\/p>`:''\})?(\$\{askLine\(\)\})?<\/div>\$\{vMiniBtn\(\)\}\$\{vizListLine\(\)\}/.test(html));
});
console.log(n + ' tests passed');
