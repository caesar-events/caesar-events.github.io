// Run: node --experimental-strip-types tests/ticket-keys.test.mts
// Which key signs and checks sign-up tickets (supabase/functions/*/ticketkeys.ts, go-live security checklist item 11):
// the service key until TICKET_SECRET is set; then TICKET_SECRET, plus TICKET_SECRET_PREV ("service" = the service key)
// for a soft switch. A ticket api issues must pass in advise, pano and visualize with the same settings.
import assert from 'node:assert/strict';
import { firstWho, ticketKeys, MIN_TICKET_SECRET } from '../supabase/functions/api/ticketkeys.ts';
import { tickets } from '../supabase/functions/api/ticket.ts';
import { tickets as adviseTickets } from '../supabase/functions/advise/ticket.ts';
import { whoIs as vizWho } from '../supabase/functions/visualize/ticket.ts';
let n = 0;
const t = async (name: string, f: () => unknown) => { try { await f(); } catch (e) { console.error('FAILED:', name); throw e; } n++; };
const SERVICE = 'service-role-key-for-tests', OWN = 'x'.repeat(MIN_TICKET_SECRET), NEXT = 'y'.repeat(40);
const UID = '11111111-2222-3333-4444-555555555555';
const env = (o: Record<string, string>) => (k: string) => o[k];
// what each function does with its settings: api signs with keys().sign, every function checks with keys().check
const issue = (o: Record<string, string>) => tickets(ticketKeys(SERVICE, env(o)).sign).issue(UID);
const checks = (o: Record<string, string>, tk: string) => {
  const c = ticketKeys(SERVICE, env(o)).check;
  return Promise.all([
    firstWho(c, (k) => tickets(k).whoIs(tk)), firstWho(c, (k) => adviseTickets(k).whoIs(tk)), firstWho(c, (k) => vizWho(k, tk)),
  ]);
};

await t('not set, or too short: the service key, as today', async () => {
  assert.deepEqual(ticketKeys(SERVICE, env({})), { sign: SERVICE, check: [SERVICE] });
  assert.deepEqual(ticketKeys(SERVICE, env({ TICKET_SECRET: 'short' })), { sign: SERVICE, check: [SERVICE] });
  const tk = await issue({});
  assert.deepEqual(await checks({}, tk), [UID, UID, UID]);
});
await t('set: new tickets are signed with it and pass in every function', async () => {
  const o = { TICKET_SECRET: OWN }, tk = await issue(o);
  assert.deepEqual(await checks(o, tk), [UID, UID, UID]);
  assert.equal(await tickets(SERVICE).whoIs(tk), null, 'not signed with the service key');
});
await t('switching without TICKET_SECRET_PREV signs everyone out; with "service" old tickets still pass', async () => {
  const old = await issue({});
  assert.deepEqual(await checks({ TICKET_SECRET: OWN }, old), [null, null, null]);
  assert.deepEqual(await checks({ TICKET_SECRET: OWN, TICKET_SECRET_PREV: 'service' }, old), [UID, UID, UID]);
  const oldFormat = await tickets(SERVICE).makeOld(UID);
  assert.deepEqual(await checks({ TICKET_SECRET: OWN, TICKET_SECRET_PREV: 'service' }, oldFormat), [UID, UID, UID], 'pre-launch tickets too (until 1.3.2027)');
});
await t('rotating TICKET_SECRET: the previous one is checked, never used to sign', async () => {
  const before = await issue({ TICKET_SECRET: OWN });
  const o = { TICKET_SECRET: NEXT, TICKET_SECRET_PREV: OWN };
  assert.deepEqual(ticketKeys(SERVICE, env(o)), { sign: NEXT, check: [NEXT, OWN] });
  assert.deepEqual(await checks(o, before), [UID, UID, UID]);
  assert.deepEqual(await checks({ TICKET_SECRET: NEXT }, before), [null, null, null], 'drop PREV to finish the rotation');
  assert.deepEqual(ticketKeys(SERVICE, env({ TICKET_SECRET: OWN, TICKET_SECRET_PREV: OWN })).check, [OWN], 'the same key once');
});
await t('a forged or foreign ticket passes nowhere', async () => {
  const forged = await tickets('someone-else').make(UID);
  assert.deepEqual(await checks({ TICKET_SECRET: OWN, TICKET_SECRET_PREV: 'service' }, forged), [null, null, null]);
  assert.equal(await firstWho(['', OWN], async (k) => (k ? null : UID)), null, 'an empty key is skipped');
});
console.log(`ticket keys: ${n} tests passed`);
