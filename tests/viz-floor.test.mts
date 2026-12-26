// Run: node --experimental-strip-types tests/viz-floor.test.mts
// The server-side floor check (supabase/functions/visualize/floor.ts, known-issues #42): live with FLOOR_CHECK=on, the test copy unless FLOOR_CHECK_NEXT=off; reads the
// model's answer strictly (only a plain false means "no floor", only numbers go back to the phone); any doubt gives null,
// so the photo is emptied as before. The model is answered here, no paid calls. The handler wiring is in visualize-handler.test.mts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkFloor, FLOOR_ASK, FLOOR_MODELS, floorOn, M2_GUEST, readFloor, tooSmall } from '../supabase/functions/visualize/floor.ts';

let n = 0;
const t = async (name: string, f: () => unknown) => { try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; console.log('ok', name); };
const quiet = async <T>(f: () => Promise<T>) => { const e = console.error, l = console.log; console.error = console.log = () => {}; try { return await f(); } finally { console.error = e; console.log = l; } };
const PLACE = { mime: 'image/jpeg', data: '/9j/' + 'A'.repeat(100) };
const answer = (v: unknown, status = 200) => (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof v === 'string' ? v : JSON.stringify(v) }] } }] }), { status })) as unknown as typeof fetch;
const GOOD = { usable: true, horizon: 55, floor: { farLeft: [0, 60], farRight: [78, 60], nearRight: [100, 100], nearLeft: [0, 100] }, farWidthM: 20, brightness: 1, shadow: 'right', place: 'רחבה' };

await t('on in both copies unless its own secret says "off" (Noam\'s yes for live, 26.12)', () => {
  const only = (name: string, v: string) => (k: string) => (k === name ? v : undefined);
  assert.equal(floorOn(() => undefined), true, 'live with no FLOOR_CHECK: on'); assert.equal(floorOn(() => undefined, true), true);
  for (const v of ['', 'on', 'ON', ' on ', 'true', '1', 'yes']) { assert.equal(floorOn(only('FLOOR_CHECK', v)), true, v); assert.equal(floorOn(only('FLOOR_CHECK_NEXT', v), true), true, v); }
  for (const v of ['off', 'OFF', ' off ']) { assert.equal(floorOn(only('FLOOR_CHECK', v)), false, v); assert.equal(floorOn(only('FLOOR_CHECK_NEXT', v), true), false, v); }
  // each reads only its own name
  assert.equal(floorOn(only('FLOOR_CHECK', 'off'), true), true); assert.equal(floorOn(only('FLOOR_CHECK_NEXT', 'off')), true);
});
await t('the question and the space per guest are the same on the phone (viz/photo-ask.js, index.html)', () => {
  const m = readFileSync('viz/photo-ask.js', 'utf8').match(/export default `([\s\S]*?)`;/);
  assert.ok(m); assert.equal(FLOOR_ASK, m![1]);
  assert.equal(Number(readFileSync('index.html', 'utf8').match(/const M2_GUEST=([\d.]+);/)![1]), M2_GUEST);
});
await t('only a plain false is "no floor"', () => {
  assert.deepEqual(readFloor({ usable: false, reason: 'רק קיר' }), { usable: false, why: 'floor', size: 0 });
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
  assert.ok(seen.url.endsWith('/' + FLOOR_MODELS[0][0] + ':generateContent'));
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
  assert.deepEqual(await quiet(() => checkFloor(PLACE, 'k', answer({ usable: false, reason: 'תקריב של שולחן' }))), { usable: false, why: 'floor', size: 0 });
});
await t('why a photo does not fit an event: only the exact words asked for stop it, people before place before floor', () => {
  const why = (v: object) => { const p = readFloor({ ...GOOD, ...v }); return p && !p.usable ? p.why : ''; };
  assert.equal(why({ people: 'close' }), 'people'); assert.equal(why({ people: 'close', eventPlace: false, usable: false }), 'people');
  assert.equal(why({ eventPlace: false, usable: false }), 'place'); assert.equal(why({ usable: false }), 'floor');
  for (const v of [{}, { people: 'some' }, { people: 'none' }, { people: true }, { eventPlace: 'false' }, { eventPlace: null }, { eventPlace: true }]) assert.equal(why(v), '', JSON.stringify(v));
});
await t('too small only when it is clearly so: a known size, a real count, and less than standing room for each guest', () => {
  assert.equal(tooSmall(15, 60), true); assert.equal(tooSmall(15, 12), false);
  assert.equal(tooSmall(30, 40), false, 'a living room for 40'); assert.equal(tooSmall(42, 60), false); assert.equal(tooSmall(41, 60), true);
  for (const g of [undefined, null, 'x', 0, -5, 1e9]) assert.equal(tooSmall(15, g), false, String(g));
  assert.equal(tooSmall(0, 100), false, 'not known');
  for (const [v, size] of [[15.4, 15], ['15', 0], [-3, 0], [null, 0], [Infinity, 0], [0.2, 1]] as [unknown, number][]) assert.equal(readFloor({ ...GOOD, sizeM2: v })!.size, size, String(v));
});
await t('a retired model name (404) is followed by the next one; a busy or empty-credit answer is not', async () => {
  const run = async (first: number) => { const urls: string[] = []; const f = (async (u: string) => { urls.push(u); return urls.length === 1 ? new Response('{}', { status: first }) : answer(GOOD)(); }) as unknown as typeof fetch; return { p: await quiet(() => checkFloor(PLACE, 'k', f)), urls }; };
  const a = await run(404); assert.equal(a.p?.usable, true); assert.equal(a.urls.length, 2); assert.ok(a.urls[1].includes(FLOOR_MODELS[1][0]));
  for (const s of [429, 402, 503]) { const b = await run(s); assert.equal(b.p, null); assert.equal(b.urls.length, 1); }
  assert.ok(!FLOOR_MODELS.some(([m]) => m === 'gemini-2.5-flash'), 'retired 1.12.2026');
});
console.log(n + ' photo check tests passed');
