// Small pictures beside the lines of the downloaded spec (coordinator, 27.12; release 11, #984 rebuilt): every picture is a small
// copy (the app's own, or the site list's 160 px WebP for a site piece and for an engine piece whose only picture is the big one on
// Caesar's site), so the file stays light on a phone; a list with no pictures reads as before; the print sheet waits for them a
// short while and, if any hasn't come, prints the list with none of them.
const assert = require('assert');
const S = require('../spec/spec.js');
const CAT = 'https://caesarevents.com/wp-content/uploads/2025/09/%D7%A7%D7%99%D7%A1%D7%A8-2022-6964-scaled-1.jpg'; // the bin's big catalog picture
const lines = [
  { id: 'tb-oak', name: 'שולחן עץ אלון ענק', q: 5, origin: 'picked', group: 'tables', img: 'assets/products/f-oak-sun.webp' },
  { id: 'bin', name: 'פח אשפה דקורטיבי מעץ', q: 12, origin: 'auto', group: 'service', img: CAT },
  { id: 'fan', name: 'מאוורר', q: 12, origin: 'auto', group: 'comfort' },
];
// no web address to build on: no relative picture, and the big catalog picture is never loaded instead
let doc = S.documentHTML({ guests: 60, lines });
assert.ok(!doc.includes('assets/products/') && !doc.includes(CAT) && !doc.includes('class="ph"'), 'no picture without a web address, no big picture ever');
// on the site: the app's own small copy, as an absolute address
global.location = { href: 'https://caesar-events.github.io/index.html?x=1' };
doc = S.documentHTML({ guests: 60, lines });
assert.ok(doc.includes('src="https://caesar-events.github.io/assets/products/t/f-oak-sun.webp"'), 'the small copy, absolute');
assert.ok(/src="https:\/\/caesar-events\.github\.io\/assets\/products\/site\/t\/\d+\.webp"/.test(doc) && !doc.includes(CAT), 'the bin: the site list\'s small copy, not the big picture');
assert.ok(doc.includes('<th colspan="3">') && doc.includes('<td class="ph"></td>'), 'a picture column, empty where a line has none (no box drawn)');
assert.ok(doc.includes('img.th{width:44px;height:44px') && !/td\.ph\{[^}]*(background|border)/.test(doc), 'an empty cell has no box of its own');
assert.strictEqual(S.thumbSrc('assets/products/site/1609.jpg'), 'https://caesar-events.github.io/assets/products/site/t/1609.webp', 'a site piece: its small copy');
assert.strictEqual(S.thumbSrc('https://caesarevents.com/wp-content/uploads/2025/08/not-listed-scaled.jpg'), '', 'a big picture with no small copy: none');
for (const bad of ['https://example.com/a.jpg', 'https://caesarevents.com.evil.io/a.jpg', 'javascript:alert(1)', 'http://caesarevents.com/a.jpg', 'https://caesarevents.com/a".jpg', 'https://caesarevents.com/a b.jpg', 'assets/../admin.html', 'data:image/png;base64,AAAA', ''])
  assert.strictEqual(S.thumbSrc(bad), '', 'refused: ' + bad);
// a list with no pictures at all reads exactly as before
const bare = S.documentHTML({ guests: 60, lines: lines.map(({ img, ...l }) => l) });
assert.ok(!bare.includes('class="ph"') && !bare.includes('img class="th"') && bare.includes('<th colspan="2">'), 'no picture column');
// the saved page's own button drops pictures that never came before it prints
assert.ok(S.SAVE_JS.includes("querySelectorAll('img.th')") && S.SAVE_JS.includes("classList.add('nth')"));
assert.ok(doc.includes('.nth td.ph{display:none}'), 'nth hides the whole picture column');
// the print sheet: waits for the small pictures at most THUMB_WAIT, then prints without them if any is missing
const run = (th) => new Promise((done) => {
  const added = [];
  const w = { focus() {}, czSave() { done({ added, at: Date.now() - t0 }); },
    document: { open() {}, write() {}, close() {}, body: { classList: { add: (c) => added.push(c) } },
      images: [{ className: '', complete: true, naturalWidth: 640, addEventListener() {} }, th] } };
  const t0 = Date.now();
  assert.strictEqual(S.download({ guests: 60, lines }, { win: { open: () => w }, nav: {}, ua: 'Mozilla/5.0 (Macintosh) AppleWebKit Safari/605' }), 'print');
});
(async () => {
  const slow = await run({ className: 'th', complete: false, naturalWidth: 0, addEventListener() {} });
  assert.deepStrictEqual(slow.added, ['nth'], 'a picture that never came: printed without the pictures');
  assert.ok(slow.at >= S.THUMB_WAIT && slow.at < S.THUMB_WAIT + 1500, 'it waited THUMB_WAIT, no longer');
  const fast = await run({ className: 'th', complete: true, naturalWidth: 120, addEventListener() {} });
  assert.deepStrictEqual(fast.added, [], 'every picture came: printed with them');
  assert.ok(fast.at < 1000, 'and without waiting');
  const broken = await run({ className: 'th', complete: true, naturalWidth: 0, addEventListener() {} });
  assert.deepStrictEqual(broken.added, ['nth'], 'a picture that failed: printed without the pictures');
  delete global.location;
  console.log('ok   tests/spec-doc-thumbs.test.cjs: small pictures in the downloaded spec, and a list without them when they are slow');
})().catch((e) => { console.error(e); process.exit(1); });
