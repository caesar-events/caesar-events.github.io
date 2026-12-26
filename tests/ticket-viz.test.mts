// Run: node --experimental-strip-types tests/ticket-viz.test.mts  — the sign-up ticket as visualize and pano check it (spec: caesar/ticket.md).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { whoIs, makeTicket, same, OLD_TICKETS_UNTIL } from '../supabase/functions/visualize/ticket.ts';
let n = 0; const t = async (name: string, f: () => void | Promise<void>) => { await f(); n++; console.log('ok', name); };
const KEY = 'test-service-key', UID = '0b8f2c1e-3d4a-4b5c-8d6e-7f8091a2b3c4', now = Date.parse('2026-12-11T15:00:00Z');
const sig = (text: string) => createHmac('sha256', KEY).update(text).digest('hex').slice(0, 40);
const v2 = (exp: number) => `v2.${UID}.${exp}.${sig('user2:' + UID + ':' + exp)}`;
const sec = (ms: number) => Math.floor(ms / 1000);

await t('visualize and pano carry the very same ticket.ts', () =>
  assert.equal(readFileSync('supabase/functions/visualize/ticket.ts', 'utf8'), readFileSync('supabase/functions/pano/ticket.ts', 'utf8')));
await t('both functions check the ticket only through ticket.ts', () => {
  for (const f of ['visualize', 'pano']) {
    const s = readFileSync(`supabase/functions/${f}/index.ts`, 'utf8');
    assert.ok(s.includes('import { whoIs as checkTicket } from "./ticket.ts";') && s.includes('firstWho(ticketKeys(SERVICE, (k) => Deno.env.get(k)).check, (k) => checkTicket(k, t))'), f); // the key: ticketkeys.ts (service key until TICKET_SECRET is set)
    assert.ok(!/encode\("user:"/.test(s), `${f} still signs the old way itself`);
  }
});
await t('a fresh v2 ticket is accepted, and one we make matches the spec byte for byte', async () => {
  const mine = await makeTicket(KEY, UID, now);
  assert.equal(mine, v2(sec(now) + 90 * 86400));
  assert.equal(await whoIs(KEY, mine, now), UID);
  assert.equal(await whoIs(KEY, mine, now + 89 * 86400_000), UID);
});
await t('a v2 ticket past its expiry is refused', async () => {
  assert.equal(await whoIs(KEY, v2(sec(now) - 1), now), null);
  assert.equal(await whoIs(KEY, await makeTicket(KEY, UID, now), now + 91 * 86400_000), null);
});
await t('a v2 ticket 200 days ahead is refused (we never make one)', async () =>
  assert.equal(await whoIs(KEY, v2(sec(now) + 200 * 86400), now), null));
await t('one changed character of the signature is refused', async () => {
  const good = v2(sec(now) + 86400);
  for (let i = good.length - 40; i < good.length; i++) {
    const bad = good.slice(0, i) + (good[i] === 'a' ? 'b' : 'a') + good.slice(i + 1);
    assert.equal(await whoIs(KEY, bad, now), null, `position ${i}`);
  }
});
await t('another key, or the old signature in a v2 ticket, is refused', async () => {
  const exp = sec(now) + 86400;
  assert.equal(await whoIs('other-key', v2(exp), now), null);
  assert.equal(await whoIs(KEY, `v2.${UID}.${exp}.${sig('user:' + UID)}`, now), null);
  assert.equal(await whoIs('', v2(exp), now), null);
});
await t('the old format works until 1.3.2027 and not after', async () => {
  const old = `${UID}.${sig('user:' + UID)}`;
  assert.equal(await whoIs(KEY, old, now), UID);
  assert.equal(await whoIs(KEY, old, OLD_TICKETS_UNTIL - 1), UID);
  assert.equal(await whoIs(KEY, old, OLD_TICKETS_UNTIL), null);
  assert.equal(await whoIs(KEY, `${UID}.${sig('user:' + UID).replace(/^./, c => c === 'a' ? 'b' : 'a')}`, now), null);
});
await t('a wrong shape is refused', async () => {
  const exp = sec(now) + 86400;
  for (const bad of [`v2.not-a-uuid.${exp}.${sig('user2:not-a-uuid:' + exp)}`, `v2.${UID.toUpperCase()}.${exp}.${sig('user2:' + UID.toUpperCase() + ':' + exp)}`,
    `v2.${UID}.${exp}x.${sig('x')}`, `v2.${UID}.12345.${sig('user2:' + UID + ':12345')}`, `v2.${UID}.${exp}.${sig('user2:' + UID + ':' + exp).toUpperCase()}`,
    `v3.${UID}.${exp}.${sig('user2:' + UID + ':' + exp)}`, `${UID}`, '', 'x'.repeat(200), `${'0'.repeat(36)}.${sig('user:' + '0'.repeat(36))}`])
    assert.equal(await whoIs(KEY, bad, now), null, bad.slice(0, 60));
  for (const bad of [null, undefined, 42, {}, ['a']]) assert.equal(await whoIs(KEY, bad, now), null);
});
await t('same() compares whole strings only', () => {
  assert.ok(same('abc', 'abc')); assert.ok(!same('abc', 'abd')); assert.ok(!same('abc', 'ab')); assert.ok(!same('', 'a'));
  assert.ok(!same(undefined as any, 'a'));
});
console.log(`${n} ticket tests passed`);
