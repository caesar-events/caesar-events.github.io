// Run: node --experimental-strip-types tests/viz-floor.test.mts
// The server-side floor check (supabase/functions/visualize/floor.ts, known-issues #42): off unless FLOOR_CHECK=on; reads the
// model's answer strictly (only a plain false means "no floor", only numbers go back to the phone); any doubt gives null,
// so the photo is emptied as before. The model is answered here, no paid calls. The handler wiring is in visualize-handler.test.mts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkFloor, FLOOR_ASK, floorOn, readFloor } from '../supabase/functions/visualize/floor.ts';

let n = 0;
const t = async (name: string, f: () => unknown) => { try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; console.log('ok', name); };
const quiet = async <T>(f: () => Promise<T>) => { const e = console.error, l = console.log; console.error = console.log = () => {}; try { return await f(); } finally { console.error = e; console.log = l; } };
const PLACE = { mime: 'image/jpeg', data: '/9j/' + 'A'.repeat(100) };
const answer = (v: unknown, status = 200) => (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof v === 'string' ? v : JSON.stringify(v) }] } }] }), { status })) as unknown as typeof fetch;
const GOOD = { usable: true, horizon: 55, floor: { farLeft: [0, 60], farRight: [78, 60], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 20, brightness: 1, shadow: 'right', place: 'רחבה' };

await t('off unless the secret says "on"', () => {
  assert.equal(floorOn(() => undefined), false);
  for (const v of ['', 'off', 'true', '1', 'yes']) assert.equal(floorOn(() => v), false, v);
  for (const v of ['on', 'ON', ' on ']) assert.equal(floorOn(() => v), true, v);
  // the test copy reads only FLOOR_CHECK_NEXT, live only FLOOR_CHECK
  const only = (name: string) => (k: string) => (k === name ? 'on' : undefined);
  assert.equal(floorOn(only('FLOOR_CHECK'), true), false); assert.equal(floorOn(only('FLOOR_CHECK_NEXT'), true), true);
  assert.equal(floorOn(only('FLOOR_CHECK_NEXT')), false); assert.equal(floorOn(only('FLOOR_CHECK'), false), true);
});
await t('the question is the same one the phone asks (index.html ASK)', () => {
  const m = readFileSync('index.html', 'utf8').match(/const ASK=`([\s\S]*?)`;/);
  assert.ok(m); assert.equal(FLOOR_ASK, m![1]);
});
await t('only a plain false is "no floor"', () => {
  assert.deepEqual(readFloor({ usable: false, reason: 'רק קיר' }), { usable: false, reason: 'רק קיר' });
  for (const v of [null, 'x', {}, { usable: 'false' }, { usable: 0 }, { usable: true }, { usable: true, floor: { farLeft: [0, 1] } }]) assert.equal(readFloor(v), null, JSON.stringify(v));
});
await t('a usable reading keeps only numbers (clamped) and a known shadow word; the model\'s words never go back', () => {
  const p = readFloor({ ...GOOD, floor: { farLeft: [-5, 60], farRight: [140, 60], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 900, brightness: 3, shadow: '<b>x</b>' })!;
  assert.equal(p.usable, true);
  if (!p.usable) return;
  assert.deepEqual(p.floor.farLeft, [0, 60]); assert.deepEqual(p.floor.farRight, [100, 60]);
  assert.equal(p.farWidthM, 40); assert.equal(p.brightness, 1); assert.equal(p.shadow, 'none');
  assert.ok(!('place' in p) && !('reason' in p));
});
await t('one call to the fast model, with the photo and the question, JSON only', async () => {
  let seen: any;
  const f = (async (url: string, init: any) => { seen = { url, init, body: JSON.parse(init.body) }; return answer(GOOD)(); }) as unknown as typeof fetch;
  const p = await quiet(() => checkFloor(PLACE, 'k', f));
  assert.equal(p?.usable, true);
  assert.match(seen.url, /gemini-2\.5-flash:generateContent$/);
  assert.equal(seen.init.headers['x-goog-api-key'], 'k');
  assert.equal(seen.body.contents[0].parts[0].text, FLOOR_ASK);
  assert.deepEqual(seen.body.contents[0].parts[1], { inline_data: { mime_type: 'image/jpeg', data: PLACE.data } });
  assert.equal(seen.body.generationConfig.responseMimeType, 'application/json');
  assert.equal(seen.body.generationConfig.maxOutputTokens, 8192, 'the output is capped (abuse-cost-14-12)');
});
await t('any doubt gives null (the photo is emptied as before): an error, odd text, a thrown fetch, a timeout', async () => {
  assert.equal(await quiet(() => checkFloor(PLACE, 'k', answer(GOOD, 503))), null);
  assert.equal(await quiet(() => checkFloor(PLACE, 'k', answer('not json'))), null);
  assert.equal(await quiet(() => checkFloor(PLACE, 'k', (async () => { throw new Error('net'); }) as unknown as typeof fetch)), null);
  const slow = ((_: string, init: any) => new Promise((_ok, no) => init.signal.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { name: 'AbortError' }))))) as unknown as typeof fetch;
  const t0 = Date.now();
  assert.equal(await quiet(() => checkFloor(PLACE, 'k', slow, 50)), null);
  assert.ok(Date.now() - t0 < 2000);
});
await t('"no floor" from the model comes back as no floor', async () => {
  assert.deepEqual(await quiet(() => checkFloor(PLACE, 'k', answer({ usable: false, reason: 'תקריב של שולחן' }))), { usable: false, reason: 'תקריב של שולחן' });
});
console.log(n + ' floor check tests passed');
