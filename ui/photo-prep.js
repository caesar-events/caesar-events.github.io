/* A photo a staff member picks in the back office, made ready to upload (viz 29.12, release 17; admin catalog_photo).
   A phone photo can come as HEIC (iPhone), very large (48 megapixels) or lying on its side with only an EXIF note saying which
   way is up. Here it is decoded with that turn applied, made smaller in steps (no canvas larger than a phone allows), laid on
   white (a PNG with a clear background), and written as a normal JPEG: the long side at most 1600 px, which keeps the short
   side of a photo as long as 3:1 at 400 px or more, and a 160 px thumb. A good phone photo always passes. Only a photo too small,
   too narrow, or one the browser can't open at all gets a plain line back; a dark one gets a warning and still goes.
   The picture model copies the piece from this photo, so the staff are asked for a plain background (LINE). */
(function (root) {
  'use strict';
  const LONG = 1600, THUMB = 160, MIN_SHORT = 400, MAX_RATIO = 3, DARK = 45, Q = 0.88;
  const STEP_MAX = 4096, AREA_MAX = 16_000_000; // iPhone Safari draws nothing on a canvas above about 16.7 million pixels
  const LINE = 'צלמו את הפריט לבד, מקרוב, באור יום ועל רקע חלק.';
  const SAY = {
    small: 'התמונה קטנה מדי. צלמו מקרוב יותר',
    shape: 'התמונה צרה וארוכה מדי. צלמו את הפריט כולו',
    heic: 'הדפדפן הזה לא פותח תמונות HEIC. בחרו את התמונה מהטלפון, או שמרו אותה כ-JPG ונסו שוב',
    unreadable: 'לא הצלחנו לפתוח את התמונה. נסו תמונה אחרת',
    dark: 'התמונה כהה. כדאי לצלם שוב באור',
  };

  // the size a picture of w×h gets when its long side is at most max (never made larger)
  function fit(w, h, max) {
    const k = Math.min(1, max / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }
  // why a photo of this size (turned upright) can't be used, or '' when it can
  function shapeOf(w, h) {
    const s = Math.min(w, h), l = Math.max(w, h);
    if (!(s > 0)) return 'unreadable';
    if (l > MAX_RATIO * s) return 'shape';
    if (Math.min(fit(w, h, LONG).w, fit(w, h, LONG).h) < MIN_SHORT) return 'small';
    return '';
  }
  // the sizes of the steps from w×h down to the target: each step at most halves, and none is above STEP_MAX or AREA_MAX
  function steps(w, h, to) {
    const out = [];
    let cw = w, ch = h;
    const cap = (a, b) => { const k = Math.min(1, STEP_MAX / Math.max(a, b), Math.sqrt(AREA_MAX / (a * b))); return [Math.max(1, Math.floor(a * k)), Math.max(1, Math.floor(b * k))]; };
    [cw, ch] = cap(cw, ch);
    if (cw !== w || ch !== h) out.push({ w: cw, h: ch });
    while (cw > to.w * 2 || ch > to.h * 2) { cw = Math.max(to.w, Math.round(cw / 2)); ch = Math.max(to.h, Math.round(ch / 2)); out.push({ w: cw, h: ch }); }
    if (!out.length || out[out.length - 1].w !== to.w || out[out.length - 1].h !== to.h) out.push({ w: to.w, h: to.h });
    return out;
  }
  // the mean light of an RGBA pixel list, 0 (black) to 255 (white), from every 7th pixel
  function light(data) {
    let sum = 0, n = 0;
    for (let i = 0; i + 3 < data.length; i += 28) { sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; n++; }
    return n ? sum / n : 255;
  }
  const isHeic = (f) => /^image\/hei[cf]/i.test((f && f.type) || '') || /\.hei[cf]$/i.test((f && f.name) || '');

  // the file decoded with its EXIF turn applied: createImageBitmap does it when asked, an <img> does it by default
  async function decode(file, env) {
    const W = env || root;
    if (typeof W.createImageBitmap === 'function') {
      try { const b = await W.createImageBitmap(file, { imageOrientation: 'from-image' }); if (b && b.width > 0) return { src: b, w: b.width, h: b.height }; } catch (e) { /* the <img> next */ }
    }
    const u = W.URL.createObjectURL(file);
    try {
      const im = new W.Image();
      im.src = u;
      await im.decode();
      return { src: im, w: im.naturalWidth, h: im.naturalHeight };
    } finally { setTimeout(() => W.URL.revokeObjectURL(u), 0); }
  }
  const canvas = (W, w, h) => { const c = W.document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const b64 = (c) => new Promise((ok, no) => c.toBlob((bl) => {
    if (!bl) return no(new Error('blob'));
    const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('read')); r.readAsDataURL(bl);
  }, 'image/jpeg', Q));

  // → { photo, thumb (base64 JPEGs), w, h, dark } or throws { code, say } with one of SAY's lines
  async function preparePhoto(file, env) {
    const W = env || root;
    const fail = (code) => { const e = new Error(code); e.code = code; e.say = SAY[code]; return e; };
    let d;
    try { d = await decode(file, W); } catch (e) { throw fail(isHeic(file) ? 'heic' : 'unreadable'); }
    const why = shapeOf(d.w, d.h);
    if (why) throw fail(why);
    const to = fit(d.w, d.h, LONG);
    let src = d.src, last = null;
    for (const s of steps(d.w, d.h, to)) {
      const c = canvas(W, s.w, s.h), x = c.getContext('2d');
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.fillStyle = '#fff'; x.fillRect(0, 0, s.w, s.h); // a clear background turns white, not black
      x.drawImage(src, 0, 0, s.w, s.h);
      if (last) { last.width = 0; last.height = 0; } // let the phone free the step before
      src = last = c;
    }
    if (d.src && typeof d.src.close === 'function') d.src.close();
    const tt = fit(to.w, to.h, THUMB), t = canvas(W, tt.w, tt.h), tx = t.getContext('2d');
    tx.fillStyle = '#fff'; tx.fillRect(0, 0, tt.w, tt.h); tx.drawImage(last, 0, 0, tt.w, tt.h);
    let dark = false;
    try { dark = light(tx.getImageData(0, 0, tt.w, tt.h).data) < DARK; } catch (e) { dark = false; }
    return { photo: await b64(last), thumb: await b64(t), w: to.w, h: to.h, dark, ...(dark ? { warn: SAY.dark } : {}) };
  }

  const api = { preparePhoto, fit, shapeOf, steps, light, isHeic, LINE, SAY, LONG, THUMB, MIN_SHORT, MAX_RATIO, DARK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CaesarPhoto = api;
})(typeof window !== 'undefined' ? window : globalThis);
