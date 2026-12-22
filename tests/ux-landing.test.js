// Run: node tests/ux-landing.test.js   (no dependencies)
// UX 13.12, the first screen a cold visitor sees (caesar/entry-point-proposal.md, caesar/ux-ads-copy-13-12.md):
// - one line above the promise says where they came from: an ad (or any other link), Caesar's website, or a rep's WhatsApp link
// - the plain HTML (shown before the app loads) and render() say the same words for each route
// - three short steps, "בלי התחייבות" (no price words, Noam 22.12), and one button that says what happens first
// - it reads in about 5 seconds: no more than 30 words above the privacy links
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };
const line = (re) => { const m = html.match(re); assert.ok(m, 'not found: ' + re); return m[0]; };
const routeSrc = line(/const FROM=[^\n]*/) + '\n' + line(/const ROUTE=[^]*?\};/);
const route = (search, stored) => new Function('location', 'localStorage', routeSrc + '\nreturn {ROUTE,ROUTE_HI,ROUTE_FINE};')({ search }, (m => ({ getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }))(stored ? { ks_from: stored } : {}));
const fresh = s => s + '|' + (Date.now() - 864e5), stale = s => s + '|' + (Date.now() - 91 * 864e5);

ok('the from= link picks the route, and anything else reads as an ad', () => {
  const r = s => route(s).ROUTE;
  assert.equal(r(''), 'ad'); assert.equal(r('?from=ig'), 'ad'); assert.equal(r('?from=fb&utm=x'), 'ad');
  assert.equal(r('?from=site&place=home'), 'site'); assert.equal(r('?from=SITE'), 'site');
  assert.equal(r('?from=rep'), 'rep'); assert.equal(r('?from=wa'), 'rep'); assert.equal(r('?from=whatsapp'), 'rep');
  // a second visit with no from= reads the route kept from the first one (FROM), so the line agrees with what the rep sees
  assert.equal(route('', fresh('site:home')).ROUTE, 'site'); assert.equal(route('', fresh('rep')).ROUTE, 'rep');
  // the kept route lasts 90 days from the last link that named it (coordinator 14.12); older, or kept with no date, it is dropped
  assert.equal(route('', stale('rep')).ROUTE, 'ad'); assert.equal(route('', 'rep').ROUTE, 'ad');
});

ok('every route says "בלי התחייבות", and the rep route says why the list helps', () => {
  const { ROUTE_HI, ROUTE_FINE } = route('');
  for (const k of ['ad', 'site', 'rep']) { assert.ok(ROUTE_HI[k].endsWith('.'), k); assert.ok(ROUTE_FINE[k].includes('בלי התחייבות')&&!/עלות|מחיר/.test(ROUTE_FINE[k]), k); }
  assert.ok(ROUTE_FINE.rep.includes('הנציג מקבל רשימה מסודרת'));
});

ok('the plain HTML swaps to the same words render() uses, before the app is in', () => {
  const src = line(/<script>\/\* the plain home screen speaks to where[^]*?<\/script>/).replace(/^<script>|<\/script>$/g, '');
  const { ROUTE_HI, ROUTE_FINE } = route('');
  for (const [q, k] of [['?from=site', 'site'], ['?from=rep', 'rep'], ['', 'ad']]) {
    const h = { textContent: ROUTE_HI.ad }, f = { firstChild: { nodeValue: ROUTE_FINE.ad + ' ' } };
    new Function('location', 'document', src)({ search: q }, { getElementById: id => id === 'rhi' ? h : null, querySelector: s => s === '#scr .fine' ? f : null });
    assert.equal(h.textContent, ROUTE_HI[k], 'pill ' + k); assert.equal(f.firstChild.nodeValue, ROUTE_FINE[k] + ' ', 'fine line ' + k);
  }
  for (const [q, st, k] of [['', fresh('rep'), 'rep'], ['', fresh('site:home'), 'site'], ['?from=ig', fresh('rep'), 'ad'], ['', stale('rep'), 'ad'], ['', 'rep', 'ad']]) {
    const h = { textContent: ROUTE_HI.ad }, f = { firstChild: { nodeValue: ROUTE_FINE.ad + ' ' } };
    new Function('location', 'document', 'localStorage', src)({ search: q }, { getElementById: id => id === 'rhi' ? h : null, querySelector: s => s === '#scr .fine' ? f : null }, { getItem: () => st });
    assert.equal(h.textContent, ROUTE_HI[k], 'second visit pill ' + q + ' ' + st);
  }
  assert.ok(html.includes('<p class="hi" id="rhi">' + ROUTE_HI.ad + '</p><h1>'), 'the plain HTML starts with the ad line');
});

ok('the first-visit home screen: three steps, one button that says the first step, and a 5-second read', () => {
  const m = html.match(/<main class="scr" id="scr"><!--[^]*?-->([^]*?)<\/main>/)[1];
  assert.equal((m.match(/<li>/g) || []).length, 3, 'three steps');
  assert.equal((m.match(/class="btn cta"/g) || []).length, 1, 'one button');
  assert.ok(m.includes(">להתחיל מתמונה</button>"), 'the button says what happens first');
  assert.ok(!m.includes('בואו נתחיל'), 'no button that says nothing');
  const read = m.split('<button class="lnk')[0].replace(/<img[^>]*alt="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ');
  const words = read.split(/\s+/).filter(w => /[֐-׿]/.test(w));
  assert.ok(words.length <= 30, 'about 5 seconds to read: ' + words.length + ' words');
  for (const li of m.match(/<li>[^<]*<\/li>/g)) assert.ok(li.replace(/<[^>]+>/g, '').split(' ').length <= 5, 'short step: ' + li);
});
console.log(n + ' tests passed');
