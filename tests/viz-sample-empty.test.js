// Run: node tests/viz-sample-empty.test.js   (no dependencies, no network, nothing paid)
// viz 26.12: the sample venue never goes through the emptying step (it needs the customer's own photo), so the venue's own long
// tables under the pergola stayed in the picture and took the place of ordered ones (40 guests: 3 round tables drawn of 4).
// The sample's picture is now set up on an emptied copy made once, assets/venue-empty.jpg. Here: that copy is sent when it
// loads, the photo itself while the copy is missing, a customer's own photo is never swapped, and the screen keeps the photo.
const fs = require('fs'), assert = require('assert/strict');
const root = __dirname + '/../';
const html = fs.readFileSync(root + 'index.html', 'utf8');
const grab = (re, what) => { const m = html.match(re); assert.ok(m, what + ' not found'); return m[0]; };
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

const src = grab(/const SAMPLE_EMPTY='assets\/venue-empty\.jpg';\n/, 'SAMPLE_EMPTY') + grab(/async function loadImg\(u\)\{[^\n]*\n/, 'loadImg()')
  + grab(/async function placeNow\(small\)\{[^\n]*\n[^\n]*\n/, 'placeNow()');
function page(S, missing) {
  const loaded = [];
  class Image { constructor() { this.naturalWidth = 1152; this.naturalHeight = 1546; } decode() { return missing.includes(this.src) ? Promise.reject(new Error('404')) : (loaded.push(this.src), Promise.resolve()); } }
  const document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage(im) { loaded.drawn = im.src; } }), toDataURL: () => 'data:image/jpeg;base64,PLACE' }) };
  const trimBars = (im, w, h) => ({ x: 0, y: 0, w, h });
  const f = new Function('S', 'Image', 'document', 'trimBars', src + '\nreturn {placeNow, SAMPLE_EMPTY};')(S, Image, document, trimBars);
  return { ...f, loaded };
}

(async () => {
  await t('the sample venue sends its emptied copy once the file is there', async () => {
    const p = page({ photo: null }, []);
    const r = await p.placeNow(false);
    assert.equal(p.loaded.drawn, 'assets/venue-empty.jpg'); assert.equal(r.place, 'PLACE'); assert.equal(r.aspect, '3:4');
  });
  await t('while the emptied copy is missing, the sample photo itself goes, as before', async () => {
    const p = page({ photo: null }, ['assets/venue-empty.jpg']);
    await p.placeNow(true);
    assert.equal(p.loaded.drawn, 'assets/venue.jpg');
  });
  await t("a customer's own photo is never swapped for the sample's copy", async () => {
    const p = page({ photo: 'blob:own' }, []);
    await p.placeNow(false);
    assert.equal(p.loaded.drawn, 'blob:own'); assert.ok(!p.loaded.includes('assets/venue-empty.jpg'));
  });
  await t('the screen keeps showing the sample photo itself, and the emptied copy is only what the picture is drawn on', async () => {
    assert.ok(html.includes("const baseImg=()=>S.photo?`<img src=\"${S.photo}\""), 'the photo screen');
    assert.ok(/baseImg=\(\)=>S\.photo\?[^\n]*`<img src="assets\/venue\.jpg"/.test(html));
    assert.ok(html.includes(`<img class="vph" src="\${S.photo||'assets/venue.jpg'}"`), 'the before and after slider compares with the photo');
    assert.equal((html.match(/venue-empty\.jpg/g) || []).length, 1, 'the copy is named in one place only');
  });
  console.log(`viz sample empty: ${n} tests passed`);
})().catch((e) => { console.error(e); process.exit(1); });
