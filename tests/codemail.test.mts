// Run: node --experimental-strip-types tests/codemail.test.mts
// The sign-up code mail (supabase/functions/api/codemail.ts): who is to blame for each answer, and one retry only when
// the mail service is busy. Nothing leaves this machine: fetch is answered here.
import assert from 'node:assert/strict';
import { sendCodeMail } from '../supabase/functions/api/codemail.ts';

const run = async (answers: (number | [number, string] | 'throw')[], key = 're_x') => {
  const calls: string[] = [];
  const fetch = (async (_u: string, init: any) => {
    calls.push(init.headers['Idempotency-Key']);
    const a = answers.shift();
    if (a === 'throw' || a === undefined) throw Object.assign(new Error('x'), { name: 'TimeoutError' });
    const [st, name] = Array.isArray(a) ? a : [a, 'validation_error'];
    return new Response(JSON.stringify(st === 200 ? { id: 'm' } : { name, message: 'dana@example.com is bad' }), { status: st });
  }) as typeof globalThis.fetch;
  const r = await sendCodeMail({ fetch, sleep: async () => {} }, key, { to: ['dana@example.com'] }, 'code/7');
  return { r, calls };
};
let n = 0;
const is = async (answers: Parameters<typeof run>[0], want: string, tries: number, key?: string) => {
  const { r, calls } = await run(answers, key);
  assert.equal(r.ok ? 'ok' : r.why, want, JSON.stringify(answers));
  assert.equal(calls.length, tries, 'tries for ' + JSON.stringify(answers));
  assert.ok(calls.every((c) => c === 'code/7'), 'one idempotency key on every try');
  if (!r.ok) assert.ok(!r.detail.includes('@'), 'the detail never repeats the address');
  n++;
};
await is([200], 'ok', 1);
await is([[422, 'validation_error']], 'address', 1);
await is([[429, 'daily_quota_exceeded']], 'quota', 1);
await is([[429, 'monthly_quota_exceeded']], 'quota', 1);
await is([[403, 'validation_error']], 'key', 1);
await is([[401, 'missing_api_key']], 'key', 1);
await is([], 'key', 0, '');
await is([[409, 'concurrent_idempotent_requests']], 'busy', 1);
await is([500, 200], 'ok', 2);
await is([[429, 'rate_limit_exceeded'], 200], 'ok', 2);
await is([500, 502], 'busy', 2);
await is(['throw', 200], 'ok', 2);
await is(['throw', 'throw'], 'busy', 2);
await is([503, [422, 'validation_error']], 'address', 2);
console.log(`codemail: ${n} cases`);
