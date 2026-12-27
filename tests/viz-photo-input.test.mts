// Run: node --experimental-strip-types tests/viz-photo-input.test.mts
// Odd photos reaching the picture server (viz, 13.12; caesar/viz-photo-input-13-12.md):
// - pictureSize reads the size from JPEG (also behind a large EXIF block, and progressive), PNG and the three WebP kinds
// - a place photo under 320 px on its short side, or longer than 3:1, is refused with 422 "photo too small"
//   before a daily slot is claimed and before Google is called, on a new picture and on the emptying step
// - a normal phone photo, and one whose size can't be read, goes on as before
import assert from 'node:assert/strict';
import { db, resetDb, uuid } from '../tools/fake-supabase.mts';
import { makeTicket } from '../supabase/functions/visualize/ticket.ts';
import { pictureSize, isPicture } from '../supabase/functions/visualize/picture.ts';

const be = (n: number) => [n >> 8 & 255, n & 255];
const jpeg = (w: number, h: number, { exif = 0, sof = 0xc0 } = {}) => {
  const parts: number[] = [0xff, 0xd8, 0xff, 0xe0, ...be(16), ...Buffer.from('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0];
  if (exif) { const len = Math.min(exif, 65533); parts.push(0xff, 0xe1, ...be(len + 2), ...new Array(len).fill(0xff)); } // 0xff filler, the hardest case for a marker scan
  parts.push(0xff, 0xdb, ...be(67), 0, ...new Array(64).fill(1));
  parts.push(0xff, sof, ...be(17), 8, ...be(h), ...be(w), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1);
  parts.push(0xff, 0xda, ...be(12), 3, 1, 0, 2, 0x11, 3, 0x11, 0, 63, 0, ...new Array(600).fill(7), 0xff, 0xd9);
  return Buffer.from(parts).toString('base64');
};
const png = (w: number, h: number) => { const b = Buffer.alloc(40); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b.toString('base64'); };
const webp = (kind: 'VP8 ' | 'VP8L' | 'VP8X', w: number, h: number) => {
  const b = Buffer.alloc(60); b.write('RIFF', 0, 'latin1'); b.writeUInt32LE(52, 4); b.write('WEBP', 8, 'latin1'); b.write(kind, 12, 'latin1');
  if (kind === 'VP8 ') { b.writeUInt8(0x9d, 23); b.writeUInt8(0x01, 24); b.writeUInt8(0x2a, 25); b.writeUInt16LE(w, 26); b.writeUInt16LE(h, 28); }
  if (kind === 'VP8L') { b.writeUInt8(0x2f, 20); b.writeUInt32LE(((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14), 21); }
  if (kind === 'VP8X') { b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3); }
  return b.toString('base64');
};

let n = 0;
const ok = (name: string, f: () => void) => { try { f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };
ok('size from a baseline JPEG', () => assert.deepEqual(pictureSize(jpeg(1600, 1200)), { w: 1600, h: 1200 }));
ok('size from a progressive JPEG behind a 60 KB EXIF block (an iPhone photo saved as JPEG)', () => assert.deepEqual(pictureSize(jpeg(4032, 3024, { exif: 60000, sof: 0xc2 })), { w: 4032, h: 3024 }));
ok('size from PNG and all three WebP kinds', () => {
  assert.deepEqual(pictureSize(png(1170, 2532)), { w: 1170, h: 2532 });
  assert.deepEqual(pictureSize(webp('VP8 ', 1024, 768)), { w: 1024, h: 768 });
  assert.deepEqual(pictureSize(webp('VP8L', 300, 200)), { w: 300, h: 200 });
  assert.deepEqual(pictureSize(webp('VP8X', 5000, 1000)), { w: 5000, h: 1000 });
});
ok('a JPEG whose size comes after the picture data, or nothing readable, gives null (the photo goes on)', () => {
  assert.equal(pictureSize('/9j/' + 'A'.repeat(796)), null);
  assert.equal(pictureSize(Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 4, 0, 0, ...new Array(40).fill(1)]).toString('base64')), null);
  assert.equal(pictureSize('!!!!'), null);
});
ok('the test JPEGs are pictures to the first-bytes check too', () => assert.ok(isPicture(jpeg(10, 10)) && isPicture(png(1, 1)) && isPicture(webp('VP8 ', 1, 1))));

// ---- the handler ----
const KEY = 'test-service-key-for-hmac';
const ENV: Record<string, string> = {};
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
let calls = 0;
const OUT = Buffer.from('engine picture '.repeat(40)).toString('base64');
(globalThis as any).fetch = async (url: string) => {
  const u = String(url);
  if (/gemini-(2\.5-flash|flash-latest|3\.8-flash):generateContent/.test(u)) return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"chairs_at_each_table":[4]}' }] } }] }), { status: 200 });
  if (!u.startsWith('https://generativelanguage.googleapis.com/')) throw new Error('unexpected fetch ' + u);
  calls++;
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: OUT } }] } }] }), { status: 200 });
};
db.serial.visualizations = 0;
const reset = () => { resetDb({ profiles: [], visualizations: [] }); calls = 0; for (const k of Object.keys(ENV)) delete ENV[k]; Object.assign(ENV, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY, GEMINI_API_KEY: 'g-test' }); };
reset();
await import('../supabase/functions/visualize/index.ts');
const send = async (body: unknown) => { const r = await handler!(new Request('https://fake.supabase.co/functions/v1/visualize', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })); await new Promise((res) => setTimeout(res, 0)); return { status: r.status, body: await r.json() }; };
const customer = async () => { const id = uuid(); db.tables.profiles.push({ id, verified: true }); return { id, ticket: await makeTicket(KEY, id) }; };
const REF = { name: 'כיסא', desc: 'תיאור', qty: 4, data: '/9j/' + 'B'.repeat(796), mime: 'image/jpeg' };

const scene = (ticket: string, place: string) => ({ ticket, place, aspect: '4:3', job: uuid(), refs: [REF], items: 'כיסאות' });
const at = async (name: string, f: () => Promise<void>) => { reset(); try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };

await at('a thumbnail-size place photo is refused with 422 before any slot or Google call', async () => {
  const c = await customer();
  const r = await send(scene(c.ticket, jpeg(300, 225)));
  assert.equal(r.status, 422); assert.equal(r.body.error, 'photo too small');
  assert.equal(db.tables.visualizations.length, 0, 'no slot claimed'); assert.equal(calls, 0, 'Google not called');
});
await at('the emptying step refuses it the same way', async () => {
  const c = await customer();
  const r = await send({ ticket: c.ticket, clear: true, job: uuid(), place: jpeg(200, 400), aspect: '1:1' });
  assert.equal(r.status, 422); assert.equal(db.tables.visualizations.length, 0); assert.equal(calls, 0);
});
await at('a strip longer than 3:1 (an uncropped panorama) is refused', async () => {
  const c = await customer();
  const r = await send(scene(c.ticket, jpeg(4000, 1000)));
  assert.equal(r.status, 422); assert.equal(db.tables.visualizations.length, 0);
});
await at('a normal phone photo goes on and makes a picture', async () => {
  const c = await customer();
  const r = await send(scene(c.ticket, jpeg(1600, 1200, { exif: 20000 })));
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.ok(r.body.image); assert.ok(calls >= 1);
});
await at('the phone\'s small 16:9 copy (1024 x 576) is not refused', async () => {
  const c = await customer();
  const r = await send(scene(c.ticket, jpeg(1024, 576)));
  assert.equal(r.status, 200);
});
console.log(`viz-photo-input: ${n} checks passed`);
