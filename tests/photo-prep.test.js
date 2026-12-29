// Run: node tests/photo-prep.test.js   (no dependencies, no browser: the canvas and the decoders are stand-ins)
// ui/photo-prep.js, the back office's item photo before upload (viz 29.12): a phone photo of any common size, turned upright from
// its EXIF note, becomes a JPEG with the long side at most 1600 px and a 160 px thumb; no step's canvas is larger than a phone
// draws; a clear background turns white; HEIC that the browser can't open, a tiny photo and a strip get one plain line each;
// a dark photo goes with a warning.
const assert = require('assert/strict');
const P = require('../ui/photo-prep.js');
let n = 0; const t = async (name, f) => { await f(); n++; };

// a stand-in browser: createImageBitmap reports the size after the EXIF turn (what the real one does with imageOrientation from-image)
function browser(o = {}) {
  const made = [], drawn = [];
  const W = {
    createImageBitmap: o.noBitmap ? undefined : async (file, opt) => {
      if (o.bitmapFails) throw new Error('decode');
      assert.equal(opt.imageOrientation, 'from-image', 'the EXIF turn is applied');
      const turned = file.turn === 6 || file.turn === 8;
      return { width: turned ? file.h : file.w, height: turned ? file.w : file.h, close() { this.closed = true; } };
    },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} },
    Image: function () { this.decode = async () => { if (o.imgFails) throw new Error('img'); this.naturalWidth = o.imgW || 1200; this.naturalHeight = o.imgH || 900; }; },
    document: { createElement: (k) => {
      assert.equal(k, 'canvas');
      const c = { width: 0, height: 0, ops: [], getContext: () => ({
        set fillStyle(v) { c.ops.push('fill ' + v); }, fillRect() { c.ops.push('rect'); },
        drawImage(src, x, y, w, h) { drawn.push([c.width, c.height]); c.ops.push('draw'); },
        getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(o.light ?? 200) }),
      }), toBlob(cb, type, q) { assert.equal(type, 'image/jpeg'); cb({ size: 1 }); } };
      made.push(c); return c;
    } },
  };
  global.FileReader = function () { this.readAsDataURL = () => { this.result = 'data:image/jpeg;base64,QUJD'; this.onload(); }; };
  return { W, made, drawn };
}
const file = (w, h, o = {}) => ({ w, h, type: 'image/jpeg', name: 'IMG.JPG', ...o });

(async () => {
  await t('the sizes: the long side at most 1600, never larger; a strip and a tiny photo are named', async () => {
    assert.deepEqual(P.fit(4032, 3024, 1600), { w: 1600, h: 1200 });
    assert.deepEqual(P.fit(800, 600, 1600), { w: 800, h: 600 });
    assert.equal(P.shapeOf(4032, 3024), ''); assert.equal(P.shapeOf(3024, 4032), ''); assert.equal(P.shapeOf(1920, 1080), '');
    assert.equal(P.shapeOf(4800, 1600), '', '3:1 still goes, its short side 533 after');
    assert.equal(P.shapeOf(5000, 1600), 'shape');
    assert.equal(P.shapeOf(390, 300), 'small'); assert.equal(P.shapeOf(400, 400), '');
    assert.equal(P.shapeOf(0, 0), 'unreadable');
  });
  await t('every phone size goes through, upright, as a 1600 px JPEG and a 160 px thumb, with no canvas larger than a phone draws', async () => {
    for (const [w, h, turn] of [[4032, 3024, 6], [3024, 4032, 1], [8064, 6048, 6], [8064, 6048, 1], [5712, 4284, 8], [1920, 1080, 1], [1200, 900, 1], [12000, 9000, 1]]) {
      const b = browser();
      const r = await P.preparePhoto(file(w, h, { turn }), b.W);
      const up = turn === 6 || turn === 8 ? [h, w] : [w, h];
      const want = P.fit(up[0], up[1], 1600);
      assert.deepEqual([r.w, r.h], [want.w, want.h], `${w}x${h} turn ${turn}`);
      assert.ok(Math.max(r.w, r.h) <= 1600);
      if ((w * h) > 3e6) assert.equal(Math.max(r.w, r.h), 1600);
      for (const [cw, ch] of b.drawn) assert.ok(cw <= 4096 && ch <= 4096 && cw * ch <= 16_000_000, `step ${cw}x${ch}`);
      const thumb = b.made[b.made.length - 1];
      assert.equal(Math.max(thumb.width, thumb.height), 160);
      for (const c of b.made.filter((c) => c.ops.includes('draw'))) assert.equal(c.ops[0], 'fill #fff', 'white goes under every step');
      assert.equal(r.photo, 'QUJD'); assert.equal(r.thumb, 'QUJD'); assert.equal(r.dark, false);
    }
  });
  await t('each step at most halves (a smooth picture, not a jagged one)', async () => {
    const s = P.steps(8064, 6048, P.fit(8064, 6048, 1600));
    let prev = [4096, Math.floor(6048 * 4096 / 8064)];
    assert.deepEqual([s[0].w, s[0].h], prev, 'the first step fits the canvas limit');
    for (const x of s.slice(1)) { assert.ok(x.w * 2 >= prev[0] - 1 && x.h * 2 >= prev[1] - 1, JSON.stringify(s)); prev = [x.w, x.h]; }
    assert.deepEqual(s[s.length - 1], { w: 1600, h: 1200 });
  });
  await t('with no createImageBitmap, or when it fails, the <img> decodes it (it turns it upright by itself)', async () => {
    for (const o of [{ noBitmap: true }, { bitmapFails: true }]) {
      const r = await P.preparePhoto(file(4032, 3024), browser({ ...o, imgW: 3024, imgH: 4032 }).W);
      assert.deepEqual([r.w, r.h], [1200, 1600]);
    }
  });
  await t('a file the browser can\'t open: HEIC gets its own line, anything else a general one', async () => {
    const bad = browser({ bitmapFails: true, imgFails: true }).W;
    for (const f of [file(0, 0, { type: 'image/heic', name: 'IMG_1.HEIC' }), file(0, 0, { type: '', name: 'IMG_2.heic' }), file(0, 0, { type: 'image/heif' })]) {
      await assert.rejects(P.preparePhoto(f, bad), (e) => e.code === 'heic' && e.say === P.SAY.heic);
    }
    await assert.rejects(P.preparePhoto(file(0, 0, { type: 'image/jpeg' }), bad), (e) => e.code === 'unreadable');
  });
  await t('a HEIC the browser opens (iPhone Safari) goes like any photo', async () => {
    const r = await P.preparePhoto(file(4032, 3024, { type: 'image/heic', name: 'IMG_3.HEIC', turn: 6 }), browser().W);
    assert.deepEqual([r.w, r.h], [1200, 1600]);
  });
  await t('a tiny photo or a strip gets its line; a dark one goes with a warning', async () => {
    await assert.rejects(P.preparePhoto(file(320, 240), browser().W), (e) => e.code === 'small' && e.say === P.SAY.small);
    await assert.rejects(P.preparePhoto(file(6000, 1500), browser().W), (e) => e.code === 'shape');
    const r = await P.preparePhoto(file(4032, 3024), browser({ light: 20 }).W);
    assert.equal(r.dark, true); assert.equal(r.warn, P.SAY.dark); assert.equal(r.photo, 'QUJD');
    assert.equal(P.light(new Uint8ClampedArray(400).fill(255)), 255); assert.ok(P.light(new Uint8ClampedArray(400).fill(30)) < P.DARK);
  });
  await t('the staff line and every message are plain Hebrew, one line each, with no tags', async () => {
    for (const s of [P.LINE, ...Object.values(P.SAY)]) { assert.ok(/[\u0590-\u05ff]/.test(s) && !/[<>\n]/.test(s) && s.length < 140, s); }
  });
  console.log('photo-prep: ' + n + ' passed');
})().catch((e) => { console.error(e); process.exit(1); });
