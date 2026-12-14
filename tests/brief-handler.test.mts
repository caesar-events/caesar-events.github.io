// Run: node --experimental-strip-types tests/brief-handler.test.mts
// The questionnaire function (supabase/functions/brief/index.ts) in Node against the in-memory database (tools/fake-supabase.mts).
// Checks the doors before any work is done: a body bigger than one file is refused before it is parsed (by its
// declared length and by what actually arrived), broken JSON and a missing or unknown key are refused, and the right
// key still reads its answers.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { db, resetDb } from '../tools/fake-supabase.mts';

const ENV: Record<string, string> = { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k' };
let handler: (req: Request) => Promise<Response>;
(globalThis as any).Deno = { env: { get: (k: string) => ENV[k] }, serve: (h: any) => { handler = h; } };
const KEY = 'a-secret-brief-key-of-thirty-chars';
resetDb({ brief: [{ key_hash: createHash('sha256').update(KEY).digest('hex'), answers: { q1: 'כן' }, files: [], done: false }] });
await import('../supabase/functions/brief/index.ts');

const post = async (body: string, headers: Record<string, string> = {}) => {
  const r = await handler(new Request('https://fake.supabase.co/functions/v1/brief', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body }));
  return { status: r.status, body: await r.json() };
};
let n = 0;
const t = async (name: string, f: () => Promise<void>) => { try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };

await t('a body that says it is bigger than one file is refused before it is read', async () => {
  const r = await post(JSON.stringify({ k: KEY }), { 'content-length': '12000001' });
  assert.deepEqual([r.status, r.body.error], [413, 'too big']);
});
await t('a body that is bigger than one file is refused before it is parsed', async () => {
  const r = await post('{"k":"' + KEY + '","pad":"' + 'x'.repeat(12_000_000) + '"}');
  assert.deepEqual([r.status, r.body.error], [413, 'too big']);
});
await t('broken JSON and a missing or unknown key are refused', async () => {
  assert.equal((await post('{not json')).status, 400);
  assert.equal((await post(JSON.stringify({}))).status, 403);
  assert.equal((await post(JSON.stringify({ k: 'x'.repeat(30) }))).status, 403);
});
await t('the right key reads its answers', async () => {
  const r = await post(JSON.stringify({ k: KEY }));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.answers.q1, 'כן');
});
assert.ok(db.tables.brief.length === 1);
console.log(`brief handler: ${n} checks passed`);
