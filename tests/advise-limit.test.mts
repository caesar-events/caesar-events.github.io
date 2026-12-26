// Run: node --experimental-strip-types tests/advise-limit.test.mts — the chat function's daily limits (supabase/functions/advise/limit.ts).
import assert from 'node:assert/strict';
import { limiter, namesFor, same, TURNS_PER_DAY, ALL_PER_DAY, type EventStore } from '../supabase/functions/advise/limit.ts';
let n = 0; const t = async (name: string, f: () => void | Promise<void>) => { await f(); n++; console.log('ok', name); };
const tick = () => new Promise((r) => setTimeout(r, Math.random() * 3)); // a database answers after a short, uneven wait

// An events table in memory, with the same steps the real one takes (each call waits a little, like the network).
function table(rows: { id: number; user_id: string; name: string; at: string; props: Record<string, unknown> }[] = []) {
  let next = rows.length + 1;
  const store: EventStore = {
    insert: async (row) => { await tick(); const id = next++; rows.push({ id, user_id: row.user_id, name: row.name, at: new Date().toISOString(), props: row.props }); return id; },
    remove: async (id) => { await tick(); const i = rows.findIndex((r) => r.id === id); if (i >= 0) rows.splice(i, 1); },
    update: async (id, props) => { await tick(); const r = rows.find((r) => r.id === id); if (r) r.props = props; },
    count: async (q) => { await tick(); return rows.filter((r) => q.names.includes(r.name) && r.at >= q.since && r.id <= q.upTo && (!q.user_id || r.user_id === q.user_id)).length; },
  };
  return { rows, store };
}
const fill = (k: number, name: string, user = 'u1') => Array.from({ length: k }, (_, i) => ({ id: i + 1, user_id: user, name, at: new Date().toISOString(), props: {} }));
const who = (user_id = 'u1') => ({ session: 's', user_id, source: 'v:1' });
const LIVE = namesFor('/advise'), TEST = namesFor('/advise-next');

await t('the test function logs under its own names; the live one under the plain names', () => {
  assert.equal(LIVE('chat_turn'), 'chat_turn'); assert.equal(TEST('chat_turn'), 'chat_turn_next');
  assert.equal(TEST('size'), 'size_next'); assert.equal(TEST('advise'), 'advise_next');
  assert.equal(namesFor('/functions/v1/advise-next')('size'), 'size_next');
  assert.equal(namesFor('/advise-nexty')('size'), 'size');
});

await t('20 calls side by side with 5 turns left: exactly 5 pass, and no refused call leaves a row', async () => {
  const { rows, store } = table(fill(TURNS_PER_DAY - 5, 'chat_turn'));
  const L = limiter(store, who(), LIVE);
  const got = await Promise.all(Array.from({ length: 20 }, () => L.claim('chat_turn')));
  const passed = got.filter((c) => c.ok).length;
  assert.equal(passed, 5, 'exactly the 5 left pass');
  assert.equal(rows.filter((r) => r.name === 'chat_turn').length, TURNS_PER_DAY - 5 + passed, 'only the calls that passed keep a row');
  assert.ok(got.filter((c) => !c.ok).every((c) => !c.ok && c.status === 429));
});

await t('the whole app stops at the daily total, whoever asks', async () => {
  const { store } = table([...fill(ALL_PER_DAY - 2, 'size', 'other')]);
  const got = await Promise.all(['a', 'b', 'c', 'd', 'e', 'f'].map((u) => limiter(store, who(u), LIVE).claim('chat_turn')));
  assert.equal(got.filter((c) => c.ok).length, 2, 'exactly the 2 left in the day');
  const L = limiter(store, who('z'), LIVE);
  assert.deepEqual(await L.claim('advise'), { ok: false, status: 429 });
});

await t('test runs never count toward the live total', async () => {
  const { store } = table(fill(ALL_PER_DAY + 50, 'chat_turn_next', 'tester'));
  assert.equal((await limiter(store, who('customer'), LIVE).claim('chat_turn')).ok, true, 'a real customer still gets the chat');
  const { store: s2 } = table(fill(ALL_PER_DAY, 'chat_turn', 'customers'));
  assert.equal((await limiter(s2, who('tester'), TEST).claim('chat_turn')).ok, true, 'and live use does not block the tests');
});

await t('a failed or repeated model call keeps its row: each call counts', async () => {
  const { rows, store } = table();
  const L = limiter(store, who(), LIVE);
  for (let i = 0; i < 3; i++) { const c = await L.claim('chat_turn'); assert.ok(c.ok); if (c.ok) await L.settle(c.id, { failed: true }); }
  assert.equal(rows.length, 3); assert.ok(rows.every((r) => r.props.failed === true));
});

await t('one person at the limit is refused, another is not', async () => {
  const { store } = table(fill(30, 'size', 'u1'));
  assert.deepEqual(await limiter(store, who('u1'), LIVE).claim('size'), { ok: false, status: 429 });
  assert.equal((await limiter(store, who('u2'), LIVE).claim('size')).ok, true);
});

await t('a database error refuses with 503, not a free pass', async () => {
  const { store } = table();
  const broken: EventStore = { ...store, count: async () => null };
  assert.deepEqual(await limiter(broken, who(), LIVE).claim('chat_turn'), { ok: false, status: 503 });
  const noInsert: EventStore = { ...store, insert: async () => null };
  assert.deepEqual(await limiter(noInsert, who(), LIVE).claim('chat_turn'), { ok: false, status: 503 });
});

await t('ticket signatures compare in constant time and exactly', () => {
  assert.equal(same('abc', 'abc'), true); assert.equal(same('abc', 'abd'), false); assert.equal(same('abc', 'ab'), false);
  assert.equal(same(undefined as unknown as string, 'a'), false);
});

await t('allCap 0 pauses: refused with paused before any row; a lower cap holds; a higher one never raises ALL_PER_DAY', async () => {
  const t0 = table();
  const p = await limiter(t0.store, who(), LIVE, undefined, 0).claim('size');
  assert.deepEqual(p, { ok: false, status: 429, paused: true }); assert.equal(t0.rows.length, 0);
  const t1 = table(fill(3, 'size', 'other'));
  const low = await limiter(t1.store, who(), LIVE, undefined, 3).claim('size');
  assert.equal(low.ok, false); assert.equal(t1.rows.length, 3, 'the refused row is removed');
  const t2 = table(fill(ALL_PER_DAY, 'size', 'other'));
  const high = await limiter(t2.store, who(), LIVE, undefined, ALL_PER_DAY * 10).claim('size');
  assert.equal(high.ok, false, 'the code limit still holds');
});

console.log(`advise limits: ${n} tests passed`);
