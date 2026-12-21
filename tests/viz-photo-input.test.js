// Run: node tests/viz-photo-input.test.js   (no dependencies)
// Odd phone photos, on the phone side (viz, 13.12; caesar/viz-photo-input-13-12.md). A photo that can't make a good
// picture is stopped before the paid emptying step (clearIfFloor, which then starts startClear) runs, with a kind line on the photo screen:
// - too few pixels (a thumbnail, a forwarded copy): under 480 px on the short side
// - so dark the place can't be seen; a dark room with a lit window still passes
// - an iPhone HEIC file the browser can't open gets its own line with a way forward
// A good photo still goes on, and the picture keeps the way the phone was held (EXIF rotation).
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const cut = (start, end) => { const i = html.indexOf(start); assert.ok(i >= 0, 'missing: ' + start); const j = html.indexOf(end, i + start.length); assert.ok(j > i); return html.slice(i, j); };
let n = 0; const tests = []; const t = (name, f) => tests.push([name, f]);
const helpers = cut('const PHOTO_MIN=', '\n// UX round 50');
const H = new Function('document', helpers + '\nreturn {photoProblem,photoLight,isHeic,PHOTO_MIN};');

// a fake canvas whose pixels are all one grey, or grey with a bright patch (a window)
const canvasDoc = (grey, bright = 0) => ({ createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {}, getImageData: (x, y, w, h) => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const v = i < bright * w * h ? 250 : grey; d.set([v, v, v, 255], i * 4); } return { data: d }; } }) }) });

t('size rule: under 480 px on the short side is too small; 480 and up passes', () => {
  const { photoProblem } = H(null);
  assert.equal(photoProblem(640, 479, null).t, 'התמונה קטנה מדי');
  assert.equal(photoProblem(300, 2000, null).t, 'התמונה קטנה מדי');
  assert.equal(photoProblem(640, 480, null), null);
  assert.equal(photoProblem(4032, 3024, null), null);
});
t('light rule: an almost black photo is too dark; a dim one, or a dark one with a lit window, passes', () => {
  const H1 = (grey, bright) => { const h = H(canvasDoc(grey, bright)); return h.photoProblem(1600, 1200, h.photoLight({}, 0, 0, 1600, 1200)); };
  assert.equal(H1(10).t, 'התמונה חשוכה מדי');
  assert.equal(H1(40), null, 'dim but visible');
  assert.equal(H1(8, 0.1), null, 'a lit window keeps it');
  assert.equal(H(null).photoProblem(1600, 1200, null), null, 'no light reading: not refused');
});
t('every refusal line is kind, says what to do, and offers another photo', () => {
  const { photoProblem } = H(canvasDoc(5));
  for (const p of [photoProblem(100, 100, null), photoProblem(1600, 1200, { mean: 5, hi: 9 })]) {
    assert.equal(p.again, 1); assert.match(p.b, /אפשר לצלם שוב/); assert.doesNotMatch(p.t + p.b, /שגיאה|נכשל|לא תקין/);
  }
});
t('HEIC is recognised by type or by name', () => {
  const { isHeic } = H(null);
  assert.ok(isHeic({ type: 'image/heic', name: 'x' })); assert.ok(isHeic({ type: '', name: 'IMG_0001.HEIC' })); assert.ok(isHeic({ type: 'image/heif-sequence' }));
  assert.ok(!isHeic({ type: 'image/jpeg', name: 'a.jpg' }));
});
t('the fallback decoder keeps the way the phone was held', () => {
  assert.match(cut('async function decodePhoto(f){', '\n// Finds solid'), /createImageBitmap\(f,\{imageOrientation:'from-image'\}\)/);
});

// ---- pickFile with a fake page ----
const pickSrc = cut('async function pickFile(inp){', '\nasync function analyze(){');
function run({ live = true, w = 1600, h = 1200, grey = 120, decodeFails = false, file = { type: 'image/jpeg', name: 'a.jpg' } } = {}) {
  const log = [], S = { scr: 'photo' }, doc = canvasDoc(grey);
  const doc2 = { createElement: () => ({ ...doc.createElement(), toBlob: (r) => r('blob') }) };
  const h_ = H(doc2);
  const g = { PHOTO_ERR: null };
  const fn = new Function('S', 'LIVE', 'decodePhoto', 'document', 'trimBars', 'floorTop', 'toast', 'hideToast', 'ANN', 'keep', 'URL', 'stashPhoto', 'clearIfFloor', 'go', 'setTimeout', 'clearTimeout', 'photoProblem', 'photoLight', 'isHeic', 'G',
    'let PHOTO_ERR=null;' + pickSrc.replace(/^const SCAN_SLOW=.*$/m, '') + '\nreturn async (i)=>{await pickFile(i);G.PHOTO_ERR=PHOTO_ERR};')(
    S, live, async () => { if (decodeFails) throw new Error('no'); return { width: w, height: h, src: {}, done() { log.push('done'); } }; }, doc2,
    (src, W, H2) => ({ x: 0, y: 0, w: W, h: H2 }), () => 0, (m) => log.push('toast:' + m), () => {}, { clear() {} }, () => log.push('keep'),
    { createObjectURL: () => 'u', revokeObjectURL() {} }, () => {}, () => log.push('startClear'), (s) => log.push('go:' + s), () => 1, () => {},
    h_.photoProblem, h_.photoLight, h_.isHeic, g);
  return fn({ files: [file], value: 'x' }).then(() => ({ log, err: g.PHOTO_ERR, S }));
}
t('a good photo goes on and the emptying step starts', async () => {
  for (const live of [true, false]) { const r = await run({ live }); assert.ok(r.log.includes('startClear') && r.log.includes('go:guests')); assert.equal(r.err, null); }
});
t('a thumbnail never reaches the paid step: it stays on the photo screen with the size line', async () => {
  for (const live of [true, false]) {
    const r = await run({ live, w: 400, h: 300 });
    assert.ok(!r.log.includes('startClear'), 'no paid step'); assert.ok(!r.log.some((x) => x.startsWith('go:')));
    assert.equal(r.err.t, 'התמונה קטנה מדי'); assert.ok(r.log.includes('done'), 'the opened photo is let go'); assert.ok(r.log.includes('keep'));
  }
});
t('a black photo never reaches the paid step: the dark line shows', async () => {
  const r = await run({ grey: 6 });
  assert.ok(!r.log.includes('startClear')); assert.equal(r.err.t, 'התמונה חשוכה מדי');
});
t('a HEIC the browser cannot open gets its own line; any other file that will not open keeps the old one', async () => {
  const a = await run({ decodeFails: true, file: { type: 'image/heic', name: 'IMG_1.HEIC' } });
  assert.equal(a.err.t, 'התמונה לא נפתחה בדפדפן הזה'); assert.match(a.err.b, /לצלם מסך של התמונה ולבחור את תמונת המסך/); assert.ok(!a.log.includes('startClear'));
  const b = await run({ decodeFails: true });
  assert.equal(b.err.t, 'התמונה לא נפתחה'); assert.ok(!b.log.includes('startClear'));
});
t('a 422 "photo too small" from the server gets the size line, not the faces-and-signs line', () => {
  assert.ok(html.includes("if(d&&d.error==='photo too small')VZ.err='התמונה קטנה מדי להדמיה. נסו תמונה אחרת של המקום, ברורה יותר.'"));
});

(async () => { for (const [name, f] of tests) { try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; console.log('ok', name); } console.log(n + ' tests passed'); })().catch((e) => { console.error(e); process.exit(1); });
