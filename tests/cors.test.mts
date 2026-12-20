// Run: node --experimental-strip-types tests/cors.test.mts
// Which websites may call the functions from a browser (supabase/functions/*/cors.ts, go-live security checklist item 2):
// open to all until CORS_ORIGINS is set, then only the listed origins; the test copies stay open; calls with no Origin work.
import assert from 'node:assert/strict';
const ENV: Record<string, string> = {};
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] } };
const { corsOrigin, withCors } = await import('../supabase/functions/api/cors.ts');
let n = 0;
const t = async (name: string, f: () => unknown) => { try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };
const req = (path: string, origin?: string, method = 'POST') => new Request('https://x.supabase.co/functions/v1/' + path, { method, headers: origin ? { origin } : {} });
const LIST = 'https://caesar-events.github.io, https://caesarevents.co.il/';
const base = (r: Request) => new Response('{}', { status: r.method === 'OPTIONS' ? 200 : 201, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' } });

await t('not set: any site, as today', () => {
  assert.equal(corsOrigin(req('api', 'https://evil.example'), undefined), '*');
  assert.equal(corsOrigin(req('api', 'https://evil.example'), ' , '), '*');
});
await t('set: only the listed origins (spaces and a trailing slash in the setting are fine)', () => {
  assert.equal(corsOrigin(req('api', 'https://caesar-events.github.io'), LIST), 'https://caesar-events.github.io');
  assert.equal(corsOrigin(req('admin', 'https://caesarevents.co.il'), LIST), 'https://caesarevents.co.il');
  assert.equal(corsOrigin(req('api', 'https://evil.example'), LIST), null);
  assert.equal(corsOrigin(req('api', 'https://caesar-events.github.io.evil.example'), LIST), null, 'no prefix match');
  assert.equal(corsOrigin(req('api', 'null'), LIST), null);
  assert.equal(corsOrigin(req('api'), LIST), null, 'no Origin: no header, which only matters to browsers');
});
await t('the test copies stay open for the phone-test link', () => {
  assert.equal(corsOrigin(req('api-next', 'https://raw.githack.com'), LIST), '*');
  assert.equal(corsOrigin(req('visualize-next', 'https://raw.githack.com'), LIST), '*');
});
await t('the wrapper: unchanged when open; with the setting, the caller\'s origin or none, status and body kept', async () => {
  delete ENV.CORS_ORIGINS;
  const h = withCors(base);
  let r = await h(req('api', 'https://evil.example'));
  assert.equal(r.headers.get('access-control-allow-origin'), '*'); assert.equal(r.status, 201);
  ENV.CORS_ORIGINS = LIST;
  r = await h(req('api', 'https://caesar-events.github.io'));
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://caesar-events.github.io');
  assert.match(r.headers.get('vary') || '', /Origin/); assert.equal(r.status, 201); assert.equal(await r.text(), '{}');
  assert.equal(r.headers.get('content-type'), 'application/json');
  r = await h(req('api', 'https://evil.example', 'OPTIONS'));
  assert.equal(r.headers.get('access-control-allow-origin'), null, 'the browser\'s check before the call fails');
  r = await h(req('api'));
  assert.equal(r.status, 201, 'the monitor and curl still get their answer');
  delete ENV.CORS_ORIGINS;
});
await t('every function is wrapped, and brief too', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['admin', 'advise', 'api', 'brief', 'pano', 'visualize'])
    assert.ok(readFileSync(`supabase/functions/${f}/index.ts`, 'utf8').includes('Deno.serve(withCors(async (req: Request) => {'), f);
});
console.log(`cors: ${n} tests passed`);
