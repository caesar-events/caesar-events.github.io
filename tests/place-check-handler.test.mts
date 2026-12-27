// Run: node --experimental-strip-types tests/place-check-handler.test.mts
// The place-check function (supabase/functions/place-check/index.ts, viz 27.12 night): only a caller with the service key gets
// an answer, a bad request is refused, an image it can't read gives no verdict (never a failure), and it answers with the
// verdict's fields only. The comparison itself is tested in viz-placecheck.test.mts.
import assert from 'node:assert/strict';
import '../tools/fake-supabase.mts';

const KEY = 'test-service-key';
const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: KEY };
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
await import('../supabase/functions/place-check/index.ts');

let n = 0; const t = async (name: string, f: () => unknown) => { await f(); n++; console.log('ok', name); };
const post = (body: unknown, key?: string) => handler(new Request('https://fake.supabase.co/functions/v1/place-check', { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: typeof body === 'string' ? body : JSON.stringify(body) }));

await t('no key, a wrong key or a GET: not found', async () => {
  assert.equal((await post({ picture: 'AA', photo: 'AA' })).status, 404);
  assert.equal((await post({ picture: 'AA', photo: 'AA' }, 'wrong-key-wrong')).status, 404);
  assert.equal((await post({ picture: 'AA', photo: 'AA' }, KEY.slice(0, -1) + 'x')).status, 404);
  assert.equal((await handler(new Request('https://fake.supabase.co/functions/v1/place-check'))).status, 404);
});
await t('a bad body is refused', async () => {
  assert.equal((await post('not json', KEY)).status, 400);
  assert.equal((await post({ picture: 'AA' }, KEY)).status, 400);
  assert.equal((await post({ picture: 5, photo: 'AA' }, KEY)).status, 400);
});
await t('images it cannot read: no verdict, never a failure', async () => {
  const r = await post({ picture: 'AAAA', photo: 'AAAA' }, KEY);
  assert.equal(r.status, 200); const d = await r.json();
  assert.equal(d.same, null); assert.deepEqual(Object.keys(d).sort(), ['same', 'why']);
});
console.log(`place check handler: ${n} tests passed`);
