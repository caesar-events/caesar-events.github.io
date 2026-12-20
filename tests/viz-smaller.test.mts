// Run: node --experimental-strip-types tests/viz-smaller.test.mts
// Stored pictures are made smaller after the reply (supabase/functions/visualize/smaller.ts, copied in pano/):
// at most 1600 px (360 views 4096 px), JPEG quality 82 (85), kept only when it saves a sixth, never losing the original.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { smaller, keepSmaller, PICTURE, PANORAMA, EMPTIED, type Img } from '../supabase/functions/visualize/smaller.ts';
let n = 0; const t = async (name: string, f: () => unknown) => { await f(); n++; console.log('ok', name); };
const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
// a stand-in for the image library: records the resize and the quality, and "encodes" to a size we choose
function fake(w: number, h: number, outLen: (q: number) => number, log: any = {}) {
  return async (_b: Uint8Array): Promise<Img> => {
    const im: Img = { width: w, height: h, resize(nw, nh) { log.resize = [nw, nh]; im.width = nw; im.height = nh; return im; },
      async encodeJPEG(q) { log.q = q; return new Uint8Array(outLen(q)); } };
    return im;
  };
}
const MB = new Uint8Array(1_200_000);
const bucket = (fail = false) => { const ups: any[] = []; return { ups, async upload(path: string, body: Uint8Array, o: any) { ups.push({ path, len: body.length, ...o }); return { error: fail ? { message: 'full' } : null }; } }; };

await t('a 2K picture is stored at 1600 px, quality 82, as a JPEG under the same name', async () => {
  const log: any = {}, b = bucket();
  assert.equal(await keepSmaller(b, 'u/x.jpg', MB, PICTURE, fake(2752, 1536, () => 300_000, log)), true);
  assert.deepEqual(log.resize, [1600, 893]); assert.equal(log.q, 82);
  assert.deepEqual(b.ups, [{ path: 'u/x.jpg', len: 300_000, contentType: 'image/jpeg', upsert: true, cacheControl: '3600' }]);
});
await t('a 1K picture keeps its size and is only encoded again', async () => {
  const log: any = {};
  const s = await smaller(MB, PICTURE, fake(1376, 768, () => 250_000, log));
  assert.equal(log.resize, undefined); assert.deepEqual([s!.width, s!.height, s!.bytes.length], [1376, 768, 250_000]);
});
await t('a 360 view keeps up to 4096 px at quality 85', async () => {
  const log: any = {};
  await smaller(MB, PANORAMA, fake(2752, 1376, () => 500_000, log));
  assert.equal(log.resize, undefined); assert.equal(log.q, 85);
});
await t('a copy that saves less than a sixth is not stored: the picture is already small', async () => {
  const b = bucket();
  assert.equal(await keepSmaller(b, 'u/x.jpg', MB, PICTURE, fake(1376, 768, () => 1_050_000)), false);
  assert.equal(b.ups.length, 0);
});
await t('a picture the library cannot read, or a failed store, never throws and leaves the original', async () => {
  const b = bucket();
  assert.equal(await keepSmaller(b, 'u/x.jpg', MB, PICTURE, async () => { throw new Error('bad jpeg'); }), false);
  assert.equal(b.ups.length, 0);
  assert.equal(await keepSmaller(bucket(true), 'u/x.jpg', MB, PICTURE, fake(2000, 1000, () => 200_000)), false);
});
await t('the emptied photo keeps more than an event picture, and less than a 360 view', () => {
  assert.ok(EMPTIED.px > PICTURE.px && EMPTIED.q > PICTURE.q && EMPTIED.px <= PANORAMA.px);
});
await t('the picture and 360 functions carry the same file', () => {
  assert.equal(read('supabase/functions/pano/smaller.ts'), read('supabase/functions/visualize/smaller.ts'));
});
await t('wiring: each picture is stored as it came first, then made smaller after the reply', () => {
  const v = read('supabase/functions/visualize/index.ts'), p = read('supabase/functions/pano/index.ts');
  // emptied photo (14.12): made smaller too, at EMPTIED, only after it is stored and its error checked, never before the reply
  const c0 = v.indexOf('if (b.clear === true) {'), c = v.slice(c0, v.indexOf('// Step 2: set up the event.', c0));
  const k = c.indexOf('later(keepSmaller(db.storage.from("viz"), own(job), bytes, EMPTIED));');
  assert.ok(k > 0 && c.indexOf('if (up.error)') < k && k < c.indexOf('return json({ id: job, cleared: true'));
  assert.ok(!/await keepSmaller/.test(c));
  // unreadable base64 from the model: the picture still goes to the phone, only the store fails
  assert.match(v, /try \{ bytes = Uint8Array\.from\(atob\(out\.image\)/);
  assert.match(v, /if \(!bytes\.length\) throw new Error\("picture bytes unreadable"\);/);
  // event picture: only when the original is stored, never awaited before the reply
  assert.match(v, /const shrunk = after\.then\(\(\) => storedOk \? keepSmaller\(db\.storage\.from\("viz"\), own\(job\), bytes, PICTURE\) : false\);/);
  assert.ok(!/await shrunk/.test(v));
  // 360 view: inside its background step, after the store and the usage log
  const a = p.slice(p.indexOf('const after = (async () => {'));
  assert.ok(a.indexOf('stored = !up.error') < a.indexOf('await settle(ms, true)') && a.indexOf('await settle(ms, true)') < a.indexOf('if (stored) await keepSmaller('));
});
console.log(`${n} smaller stored picture tests passed`);
