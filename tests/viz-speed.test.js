// Phone speed of the event picture: what goes up to /visualize, and what loads while the scan runs.
// Run: node tests/viz-speed.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const fn = (name) => { const a = html.indexOf(name); assert.ok(a >= 0, name + ' missing'); return html.slice(a, html.indexOf('\n', a)); };
let n = 0; const t = (name, f) => { f(); n++; };

t('the paste-up no longer goes to the picture server (it never read it)', () => {
  assert.ok(!/composite\s*:/.test(html), 'composite is still sent');
  assert.ok(!/pasteUp\(/.test(html), 'pasteUp is still called');
});
t('both request builders send the small place when the server has the emptied photo', () => {
  const uses = html.match(/await placeOf\(([^)]*)\)/g) || [];
  assert.strictEqual(uses.filter((u) => u === 'await placeOf(S.photo&&S.clrOk)').length, 2, uses.join(' | '));
  assert.ok(/base:S\.photo&&S\.clrOk\?S\.clr:undefined/.test(html), 'base condition changed: keep it in step with placeOf');
});
t('the place is 1024 px at 0.8 when small, 1600 px at 0.9 otherwise, and made once per photo', () => {
  const a = html.indexOf('async function placeNow(small)'), now = html.slice(a, html.indexOf('function placeOf(small)'));
  assert.ok(now.includes('(small?1024:1600)') && now.includes("toDataURL('image/jpeg',small?.8:.9)"), now.slice(0, 120));
  const b = html.indexOf('function placeOf(small)'), of = html.slice(b, html.indexOf('\n// Step one', b) > 0 ? html.indexOf('\n// Step one', b) : b + 400);
  assert.ok(of.includes('PLACE.u!==u') && of.includes('PLACE.m[k]||'), of);
});
t('the result pictures are fetched while the scan steps run, after the style is applied', () => {
  const a = html.indexOf('async function analyze()'), body = html.slice(a, html.indexOf('\nfunction ', a));
  const w = body.indexOf('warmShot()'), st = body.indexOf('applyStyle()'), steps = body.indexOf("mark(1,'on')");
  assert.ok(st > 0 && w > st && w < steps, 'order: applyStyle, warmShot, then the scan steps');
  assert.strictEqual(body.split('applyStyle()').length - 1, 1, 'applyStyle runs once');
});
t('warmShot asks for each picture the sketch draws once', () => {
  const src = fn('function warmShot()');
  const warm = [], made = [];
  global.Image = function () { made.push(this); };
  const sprites = () => '<img src="f-oak-c-sun.webp"><img class="sh" src="f-oak-c-sun.webp"><img src="f-byron-q-far.webp">';
  new Function('sprites', 'warm', src + ';warmShot()')(sprites, warm);
  assert.deepStrictEqual(made.map((m) => m.src), ['f-oak-c-sun.webp', 'f-byron-q-far.webp']);
  assert.strictEqual(warm.length, 2);
});
t('the wait line says a slow network can take up to a minute and a half', () => {
  const src = fn('const slowNet=');
  const slow = (c) => new Function('navigator', src + ';return slowNet()')({ connection: c });
  assert.strictEqual(slow({ effectiveType: '3g' }), true);
  assert.strictEqual(slow({ saveData: true, effectiveType: '4g' }), true);
  assert.strictEqual(slow({ effectiveType: '4g', downlink: 1.4 }), true);
  assert.strictEqual(slow({ effectiveType: '4g', downlink: 10 }), false);
  assert.strictEqual(slow(undefined), false);
  assert.ok(html.includes("slowNet()?'ברשת איטית זה יכול לקחת עד דקה וחצי'"));
});
console.log(`${n} speed tests passed`);
