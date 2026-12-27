// The tablecloth's picture on the spec and done screens (27.12): the catalog photo for the engine's cotton cloth is a stack of
// cloths in every colour, so a customer who picked white saw a rainbow. The line now takes the app's own picture of the cloth in
// the chosen colour from the event screen (ctx.screen img), and every colour on the picker has its small picture.
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), S = require('../spec/spec.js');
const RAINBOW = 'https://caesarevents.com/wp-content/uploads/2025/09/DSC_7593-scaled-1.jpg';
const eng = [{ id: 'tablecloth', name: 'מפת כותנה', qty: 5, unit: null, group: 'textile', img: RAINBOW, origin: 'auto' },
  { id: 'bin', name: 'פח אשפה דקורטיבי מעץ', qty: 12, group: 'service', img: 'https://caesarevents.com/x.jpg', origin: 'auto' }];
const screen = (col) => (id) => (id === 'cloth' ? { name: 'מפה לשולחן', color: col, img: 'assets/products/t/f-oval-c' + (col && col !== 'white' ? '-' + col : '') + '-sun.webp' } : null);
let ls = S.annotate(eng, { guests: 60, screen: screen('white') });
const cloth = ls.find((l) => l.id === 'tablecloth');
assert.strictEqual(cloth.img, 'assets/products/t/f-oval-c-sun.webp', 'white: the app\'s white cloth, not the catalog stack');
assert.strictEqual(cloth.name, 'מפה לשולחן');
assert.strictEqual(ls.find((l) => l.id === 'bin').img, 'https://caesarevents.com/x.jpg', 'other lines keep their own picture');
assert.strictEqual(S.annotate(eng, { guests: 60, screen: screen('blue') }).find((l) => l.id === 'tablecloth').img, 'assets/products/t/f-oval-c-blue-sun.webp', 'a colour: its own picture');
assert.strictEqual(S.annotate(eng, { guests: 60, screen: () => ({ name: 'מפה' }) }).find((l) => l.id === 'tablecloth').img, RAINBOW, 'no screen picture: the line keeps the catalog one');
// every colour on the picker has a small picture, under the size the other small pictures keep
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const colors = Object.keys(Function('return ' + html.match(/const COLORS=(\{[^;]*\});/)[1])());
assert.ok(colors.length >= 5 && colors.includes('white'));
for (const c of colors) {
  const f = path.join(R, 'assets/products/t', 'f-oval-c' + (c === 'white' ? '' : '-' + c) + '-sun.webp');
  assert.ok(fs.existsSync(f), 'small cloth picture for ' + c);
  assert.ok(fs.statSync(f).size < 20 * 1024, 'small cloth picture stays small: ' + c);
}
// the app hands the spec its picture (specNow's screen)
assert.ok(/screen:id=>P\[id\]\?\{name:P\[id\]\.n,color:hasCol\(id\)\?S\.col\[id\]:'',img:P\[id\]\.q\?tsrc\(P\[id\]\.q\+tint\(id\)\):''\}/.test(html), 'specNow passes the cloth picture');
console.log('ok   tests/spec-cloth-picture.test.cjs: the cloth shows in its own colour');
