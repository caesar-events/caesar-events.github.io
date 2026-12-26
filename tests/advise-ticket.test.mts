// Run: node --experimental-strip-types tests/advise-ticket.test.mts — the chat function's sign-up ticket check
// (supabase/functions/advise/ticket.ts; the format is in caesar/ticket.md).
import assert from 'node:assert/strict';
import { tickets, OLD_TICKETS_UNTIL } from '../supabase/functions/advise/ticket.ts';
let n = 0; const t = async (name: string, f: () => Promise<void>) => { await f(); n++; console.log('ok', name); };
const T = tickets('test-service-key'), other = tickets('another-key');
const uid = '3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9a0b3e';
const now = Date.parse('2026-12-11T12:00:00Z'), day = 86400_000;
const flip = (s: string) => s.slice(0, -1) + (s.endsWith('0') ? '1' : '0');

await t('a fresh v2 ticket is accepted', async () => {
  assert.equal(await T.whoIs(await T.make(uid, now), now), uid);
  assert.equal(await T.whoIs(await T.make(uid, now), now + 89 * day), uid);
});
await t('a v2 ticket past its expiry is refused', async () => {
  const tk = await T.make(uid, now);
  assert.equal(await T.whoIs(tk, now + 90 * day), null);
  assert.equal(await T.whoIs(await T.make(uid, now - 100 * day), now), null);
});
await t('a v2 ticket 200 days ahead is refused', async () => {
  assert.equal(await T.whoIs(await T.make(uid, now, 200), now), null);
  assert.equal(await T.whoIs(await T.make(uid, now, 92), now), null);
});
await t('a v2 ticket with one character of sig changed is refused', async () => {
  assert.equal(await T.whoIs(flip(await T.make(uid, now)), now), null);
});
await t('a v2 ticket signed with another key is refused', async () => {
  assert.equal(await T.whoIs(await other.make(uid, now), now), null);
});
await t('a v2 ticket with its exp changed is refused', async () => {
  const [v, u, e, s] = (await T.make(uid, now)).split('.');
  assert.equal(await T.whoIs([v, u, String(Number(e) - 86400), s].join('.'), now), null);
});
await t('an old ticket works before 1.3.2027 and not after', async () => {
  const old = await T.makeOld(uid);
  assert.equal(await T.whoIs(old, now), uid);
  assert.equal(await T.whoIs(old, OLD_TICKETS_UNTIL - 1000), uid);
  assert.equal(await T.whoIs(old, OLD_TICKETS_UNTIL), null);
  assert.equal(await T.whoIs(flip(old), now), null);
});
await t('an old signature is never accepted inside a v2 ticket', async () => {
  const sig = (await T.makeOld(uid)).split('.')[1];
  const exp = Math.floor(now / 1000) + 10 * 86400;
  assert.equal(await T.whoIs(`v2.${uid}.${exp}.${sig}`, now), null);
});
await t('a v2 ticket with a wrong uid shape is refused', async () => {
  const good = (await T.make(uid, now)).split('.');
  for (const bad of ['not-a-uuid', uid.toUpperCase(), uid.replace(/-/g, ''), uid + '0', '---------------------------------x--'])
    assert.equal(await T.whoIs(['v2', bad, good[2], good[3]].join('.'), now), null, bad);
});
await t('anything else is refused', async () => {
  for (const x of [undefined, null, 42, {}, '', 'v2', 'v2.a.b.c', 'v3.' + uid + '.1797000000.' + 'a'.repeat(40), 'x'.repeat(121), uid])
    assert.equal(await T.whoIs(x, now), null, String(x));
});
console.log(`${n} ticket tests passed`);
