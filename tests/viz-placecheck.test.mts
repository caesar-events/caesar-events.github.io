// The place check in code (supabase/functions/visualize/placecheck.ts, viz 27.12 night). Synthetic scenes only, no photos:
// a "place" with a skyline and posts, the same place with furniture in the lower half, shifted or zoomed a little, seen from
// higher up, and another place. The night's real pictures were scored with the same code (caesar/scale-check/place-check.md).
import assert from 'node:assert/strict';
import { PLACE_W, placeVerdict, placeCheck, boxDown, grayOf, bestMatch, STRICT, WIDE } from '../supabase/functions/visualize/placecheck.ts';

let n = 0; const t = async (name: string, f: () => unknown) => { await f(); n++; console.log('ok', name); };
// a scene: sky, a skyline of buildings with windows, posts and a horizon, then the floor; seed changes the buildings
function scene(w: number, h: number, seed: number, o: { dx?: number; dy?: number; zoom?: number; furniture?: boolean; stretch?: number } = {}) {
  const g = new Float32Array(w * h); let r = seed * 9301 + 49297;
  const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; };
  const blds: [number, number, number][] = []; for (let i = 0; i < 9; i++) blds.push([rnd(), rnd() * 0.12 + 0.05, rnd() * 0.3 + 0.15]);
  const z = o.zoom || 1, sy = o.stretch || 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = ((x - w / 2) / z + w / 2) / w - (o.dx || 0) / w, v = (((y - h / 2) / z + h / 2) / h - (o.dy || 0) / h) / sy;
    let c = 200 - v * 60; // sky
    for (const [bx, bw, bh] of blds) if (u > bx && u < bx + bw && v > 0.55 - bh && v < 0.55) c = 90 + ((Math.floor(u * 80) + Math.floor(v * 60)) % 2) * 40;
    if (v >= 0.55) c = 120 + 10 * Math.sin(u * 40);
    if (o.furniture && v > 0.62 && (Math.floor(u * 12) + Math.floor(v * 10)) % 3 === 0) c = 250;
    g[y * w + x] = c;
  }
  return g;
}
const W = PLACE_W, H = 170, PW = 192, PH = 255;
const photo = scene(PW, PH, 1);

await t('the same place with furniture in the lower half passes the strict search', () => {
  const v = placeVerdict(scene(W, H, 1, { furniture: true }), H, photo, PW, PH);
  assert.equal(v.same, true); assert.ok(v.strict >= 0.6, String(v.strict)); assert.equal(v.wide, undefined, 'no wide search needed');
});
await t('a small shift and a little zoom still pass', () => {
  assert.equal(placeVerdict(scene(W, H, 1, { dx: 4, dy: -3, furniture: true }), H, photo, PW, PH).same, true);
  assert.equal(placeVerdict(scene(W, H, 1, { zoom: 1.06, furniture: true }), H, photo, PW, PH).same, true);
});
await t('another place fails, in both searches', () => {
  const v = placeVerdict(scene(W, H, 7, { furniture: true }), H, photo, PW, PH);
  assert.equal(v.same, false); assert.ok(v.wide !== undefined && v.wide < 0.5, String(v.wide));
});
await t('a taller view of the same place (a raised camera) passes, and the wide search scores it at least as well as the strict one', () => {
  const pic = scene(W, H, 1, { stretch: 0.75, dy: 24, furniture: true });
  assert.equal(placeVerdict(pic, H, photo, PW, PH).same, true);
  assert.ok(bestMatch(pic, H, photo, PW, PH, WIDE) >= bestMatch(pic, H, photo, PW, PH, STRICT));
});
await t('boxDown averages blocks and grayOf weighs the colours', () => {
  assert.deepEqual([...boxDown(Float32Array.from([1, 3, 5, 7, 1, 3, 5, 7]), 4, 2, 2)], [2, 6]);
  assert.equal(Math.round(grayOf(Uint8Array.from([255, 0, 0, 255]), 1, 1)[0]), 76);
});
await t('an image that cannot be decoded gives no verdict and blocks nothing', async () => {
  assert.equal(await placeCheck('AAAA', 'AAAA', async () => { throw new Error('bad image'); }), null);
});
await t('a decode slower than the limit gives no verdict', async () => {
  const slow = () => new Promise<any>((r) => setTimeout(() => r({ width: 4, height: 4, bitmap: new Uint8ClampedArray(64), resize() {} }), 200));
  assert.equal(await placeCheck('AAAA', 'AAAA', slow, 50), null);
});
console.log(`viz placecheck: ${n} tests passed`);
