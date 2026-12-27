// PLACE CHECK IN CODE (viz, 27.12 night). The fast model's own place check chose its landmarks and answered "same" for a
// garden with a new brick building, and for a venue redrawn from a drone. This check asks no model: it lays the picture
// over the customer's photo (the emptied photo where there is one) and compares their upper part, where the sky,
// buildings, walls, trees and pergolas stand and no furniture does. Edges are compared, not colours, so a change of light
// matters little. A small shift or zoom is allowed (strict search); if that fails, a wider search allows the raised view
// of a large event (a taller, stretched picture of the same place). Free: no paid call, about 0.1 s of arithmetic after
// two small decodes.
// Night test (caesar/scale-check, 39 pictures): every picture of the same place with the camera kept scored 0.79 to 0.998
// strict; every picture of another place scored 0.32 or less even in the wide search; raised views of the same place
// scored about 0.6 in the wide search.

import { pictureSize } from "./picture.ts";

export const PLACE_W = 128; // the picture's width for the check, in pixels
export const PLACE_TOP = 0.45; // the part of the picture compared, from the top
export const PLACE_PASS = 0.6; // strict search: at or above, the same place
export const PLACE_WIDE_PASS = 0.5; // wide search, tried only when the strict one fails
// Below this in both searches, another place. Between it and the pass marks the check gives NO verdict (the model's answer stands):
// a good picture of a place with few or faint lines (a tent's seams under noise) scored 0.42, and rejecting a good picture costs the
// customer a wait and no picture. The night's pictures of another place scored 0.32 at most, so the margin here is small (0.02).
export const PLACE_FAIL_BELOW = 0.34;
// Too little to compare: the photo's upper part has almost no edges (a plain wall or ceiling, an empty sky). No verdict then.
export const PLACE_MAX_PX = 2600; // longer side above this: not decoded, no verdict
export const PLACE_EDGES_MIN = 1.5; // the mean edge strength of the photo's upper part (0 to 255 grey levels per pixel)

// grey levels of an RGBA bitmap
export function grayOf(rgba: Uint8Array | Uint8ClampedArray, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * rgba[4 * i] + 0.587 * rgba[4 * i + 1] + 0.114 * rgba[4 * i + 2];
  return g;
}

// bilinear resampling of a grey image to dw × dh
export function resample(src: Float32Array, sw: number, sh: number, dw: number, dh: number): Float32Array {
  const out = new Float32Array(dw * dh);
  const kx = sw / dw, ky = sh / dh;
  for (let y = 0; y < dh; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) * ky - 0.5)), y0 = Math.floor(fy), y1 = Math.min(sh - 1, y0 + 1), wy = fy - y0;
    for (let x = 0; x < dw; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) * kx - 0.5)), x0 = Math.floor(fx), x1 = Math.min(sw - 1, x0 + 1), wx = fx - x0;
      const a = src[y0 * sw + x0] * (1 - wx) + src[y0 * sw + x1] * wx, b = src[y1 * sw + x0] * (1 - wx) + src[y1 * sw + x1] * wx;
      out[y * dw + x] = a * (1 - wy) + b * wy;
    }
  }
  return out;
}

// edge strength (central differences)
export function gradOf(a: Float32Array, w: number, h: number): Float32Array {
  const g = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const gx = a[y * w + x + 1] - a[y * w + x - 1], gy = a[(y + 1) * w + x] - a[(y - 1) * w + x];
    g[y * w + x] = Math.hypot(gx, gy);
  }
  return g;
}

// normalised correlation of window A[ya0..ya1, xa0..xa1] of a (width aw) with the same-size window of b (width bw) at offset (ox, oy)
function ncc(a: Float32Array, aw: number, b: Float32Array, bw: number, xa0: number, xa1: number, ya0: number, ya1: number, ox: number, oy: number): number {
  let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
  for (let y = ya0; y < ya1; y++) {
    const ra = y * aw, rb = (y + oy) * bw + ox;
    for (let x = xa0; x < xa1; x++) {
      const p = a[ra + x], q = b[rb + x];
      n++; sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q;
    }
  }
  if (!n) return 0;
  const va = saa - sa * sa / n, vb = sbb - sb * sb / n;
  return va > 0 && vb > 0 ? (sab - sa * sb / n) / Math.sqrt(va * vb) : 0;
}

type Search = { sx: number[]; sy: number[]; dx: number[]; dy: number[]; minRows: number; minCols: number };
const range = (a: number, b: number, s: number) => { const r: number[] = []; for (let v = a; v <= b; v += s) r.push(v); return r; };
export const STRICT: Search = { sx: [0.88, 0.94, 1, 1.06, 1.12], sy: [], dx: range(-8, 8, 2), dy: range(-8, 8, 2), minRows: 0.7, minCols: 0.8 };
export const WIDE: Search = { sx: [0.8, 0.9, 1, 1.1, 1.2, 1.3], sy: [0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.45], dx: range(-12, 12, 3), dy: range(-24, 24, 3), minRows: 0.6, minCols: 0.7 };

// The best match of the picture's upper part (pic: grey, PLACE_W wide) over the photo (grey, any size), within one search.
export function bestMatch(pic: Float32Array, h: number, photo: Float32Array, pw: number, ph: number, s: Search): number {
  const w = PLACE_W, top = Math.floor(h * PLACE_TOP), A = gradOf(pic, w, h);
  let best = -1;
  for (const sx of s.sx) for (const syIn of (s.sy.length ? s.sy : [sx])) {
    const Ws = Math.round(w * sx), Hs = Math.round(h * syIn);
    const B = gradOf(resample(photo, pw, ph, Ws, Hs), Ws, Hs);
    for (const dy of s.dy) for (const dx of s.dx) {
      const y0 = Math.floor((Hs - h) / 2) + dy, x0 = Math.floor((Ws - w) / 2) + dx;
      const ya0 = Math.max(0, -y0), ya1 = Math.min(top, Hs - y0), xa0 = Math.max(0, -x0), xa1 = Math.min(w, Ws - x0);
      if (ya1 - ya0 < top * s.minRows || xa1 - xa0 < w * s.minCols) continue;
      const v = ncc(A, w, B, Ws, xa0, xa1, ya0, ya1, x0, y0);
      if (v > best) best = v;
    }
  }
  return best;
}

// same: true (the same place), false (another place) or null (no verdict: too little to compare, or between the marks)
export type PlaceVerdict = { same: boolean | null; strict: number; wide?: number; edges: number };
// how much there is to compare: the mean edge strength of the photo's upper part
export function edgesOf(photo: Float32Array, pw: number, ph: number): number {
  const G = gradOf(photo, pw, ph), top = Math.floor(ph * PLACE_TOP);
  let s = 0, n = 0;
  for (let y = 1; y < top; y++) for (let x = 1; x < pw - 1; x++) { s += G[y * pw + x]; n++; }
  return n ? s / n : 0;
}
// The verdict from grey images: strict first (camera kept), then wide (a raised or stretched view of the same place).
export function placeVerdict(pic: Float32Array, h: number, photo: Float32Array, pw: number, ph: number, edges = edgesOf(photo, pw, ph)): PlaceVerdict {
  if (edges < PLACE_EDGES_MIN) return { same: null, strict: 0, edges };
  const strict = bestMatch(pic, h, photo, pw, ph, STRICT);
  if (strict >= PLACE_PASS) return { same: true, strict, edges };
  const wide = bestMatch(pic, h, photo, pw, ph, WIDE), top = Math.max(strict, wide);
  return { same: wide >= PLACE_WIDE_PASS ? true : top < PLACE_FAIL_BELOW ? false : null, strict, wide, edges };
}

// Decoding: the picture to PLACE_W wide, the photo to 1.5 × that, both grey. imagescript is the library smaller.ts uses.
type Bitmap = { width: number; height: number; bitmap: Uint8ClampedArray; resize(w: number, h: number): unknown };
export type Decode = (bytes: Uint8Array) => Promise<Bitmap>;
const imagescript: Decode = async (bytes) => {
  const { Image } = await import("https://deno.land/x/imagescript@1.3.0/mod.ts");
  return await Image.decode(bytes) as unknown as Bitmap;
};
const b64bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
// the library's resize picks single pixels, so the image is made 4 times larger first and averaged down in 4 × 4 blocks (smoother edges)
export function boxDown(g: Float32Array, w: number, h: number, k: number): Float32Array {
  const dw = Math.floor(w / k), dh = Math.floor(h / k), out = new Float32Array(dw * dh);
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) {
    let s = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += g[(y * k + j) * w + x * k + i];
    out[y * dw + x] = s / (k * k);
  }
  return out;
}
async function grayAt(b64: string, width: number, decode: Decode) {
  const im = await decode(b64bytes(b64));
  const h = Math.max(8, Math.round(width * im.height / im.width));
  im.resize(width * 4, h * 4);
  return { g: boxDown(grayOf(im.bitmap, width * 4, h * 4), width * 4, h * 4, 4), w: width, h };
}

// The customer's photo is the same for every check of one request (each picture, step 1, its redraw, step 2), so its small grey copy
// is made once and kept: one entry, keyed by the photo's length and its two ends (code review, 27.12 night: decode it once).
let photoCache: { key: string; v: Promise<{ g: Float32Array; w: number; h: number; edges: number }> } | null = null;
const keyOf = (b64: string) => `${b64.length}:${b64.slice(0, 96)}:${b64.slice(-96)}`;
function photoGray(photo: string, decode: Decode) {
  const key = keyOf(photo);
  if (photoCache && photoCache.key === key) return photoCache.v;
  const v = grayAt(photo, Math.round(PLACE_W * 1.5), decode).then((b) => ({ ...b, edges: edgesOf(b.g, b.w, b.h) }));
  v.catch(() => { if (photoCache?.v === v) photoCache = null; }); // a photo that failed is not kept
  photoCache = { key, v };
  return v;
}

// null when the check could not run (an image that can't be decoded, or too slow): then it gives no verdict and blocks nothing.
// A check that runs past the limit is left to finish on its own, and whatever it throws then is caught (code review, 27.12 night).
export async function placeCheck(picture: string, photo: string, decode: Decode = imagescript, limitMs = 6000): Promise<PlaceVerdict | null> {
  // CPU (code review, 27.12 night): decoding is most of the cost, so an image larger than the phone ever sends is not decoded at all
  // (the phone sends at most 1600 px, the emptied photo is 2048 px, a picture about 1200 px; a 12 MP photo took 1.2 s of CPU)
  for (const b of [picture, photo]) { const d = pictureSize(b); if (d && Math.max(d.w, d.h) > PLACE_MAX_PX) { console.log("place check: image too large, no verdict", d.w, d.h); return null; } }
  let timer: number | undefined;
  const run = (async () => {
    const [a, b] = await Promise.all([grayAt(picture, PLACE_W, decode), photoGray(photo, decode)]);
    return placeVerdict(a.g, a.h, b.g, b.w, b.h, b.edges);
  })().catch((e) => { console.error("place check failed", String(e).slice(0, 160)); return null; });
  const late = new Promise<null>((r) => { timer = setTimeout(() => { console.log("place check: past the time limit, no verdict"); r(null); }, limitMs) as unknown as number; });
  try { return await Promise.race([run, late]); } finally { if (timer !== undefined) clearTimeout(timer); }
}
