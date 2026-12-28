// The order key: one key per spec, the same key on every retry, a new key for a changed order, retries only when no answer came back.
// Run: node tests/order-send.test.js
const assert = require('assert'), path = require('path');
const O = require(path.join(__dirname, '..', 'spec', 'order-send.js'));
const mem = () => { const m = {}; return { getItem: k => k in m ? m[k] : null, setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; }, m }; };
// a mock server: unique on order_key, a repeat returns the same order with duplicate:true and sends no second email
function server(plan) {
  const orders = {}, seen = []; let n = 0, mails = 0;
  const post = (body, signal) => { seen.push(body.order_key); const step = plan[n++] || 'ok';
    if (step === 'net') return Promise.reject(new TypeError('Failed to fetch'));
    const answer = () => { const dup = body.order_key in orders; if (!dup) { orders[body.order_key] = 'D-' + (1000 + Object.keys(orders).length); mails++; }
      return { ok: true, status: 200, d: { ok: true, order_id: orders[body.order_key], duplicate: dup } }; };
    if (step === 'hang') return new Promise((_, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    if (step === 'lost') { answer(); return Promise.reject(new TypeError('Failed to fetch')); } // the server saved it, the answer never arrived
    if (step === 'e500') return Promise.resolve({ ok: false, status: 500, d: {} });
    if (step === 'e409') return Promise.resolve({ ok: false, status: 409, d: { error: 'order_key' } });
    return Promise.resolve(answer()); };
  return { post, seen, orders, get mails() { return mails; } };
}
const order = { guests: 50, address: 'הרצל 1, חיפה', lines: [{ id: 'tb-oak', q: 4 }] };
const ok = (name, f) => f().then(() => console.log('ok', name));
(async () => {
  await ok('a plain send makes one order and clears the key', async () => {
    const st = mem(), s = server(['ok']); const r = await O.send(s.post, order, { store: st });
    assert(r.ok && r.d.order_id === 'D-1000' && r.d.duplicate === false && r.tries === 1); assert.strictEqual(st.getItem(O.STORE), null); assert.strictEqual(s.mails, 1); });
  await ok('the seating picture drawn again on a second tap keeps the same key', async () => {
    const st = mem(); const k1 = O.keyFor({ ...order, plan_png: 'AAAA' }, st), k2 = O.keyFor({ ...order, plan_png: 'BBBB' }, st);
    assert.strictEqual(k1, k2); assert.notStrictEqual(O.keyFor({ ...order, guests: 51 }, st), k1); });
  await ok('a network error is retried with the same key', async () => {
    const st = mem(), s = server(['net', 'ok']); const r = await O.send(s.post, order, { store: st });
    assert(r.ok && r.tries === 2); assert.strictEqual(s.seen[0], s.seen[1]); assert.strictEqual(s.mails, 1); });
  await ok('a hung request times out and the retry keeps the key', async () => {
    const st = mem(), s = server(['hang', 'ok']); const r = await O.send(s.post, order, { store: st, timeout: 20 });
    assert(r.ok && r.tries === 2 && s.seen[0] === s.seen[1]); });
  await ok('an answer lost after the server saved it gives back the same order, one email', async () => {
    const st = mem(), s = server(['lost', 'ok']); const r = await O.send(s.post, order, { store: st });
    assert(r.ok && r.d.duplicate === true && r.d.order_id === 'D-1000'); assert.strictEqual(Object.keys(s.orders).length, 1); assert.strictEqual(s.mails, 1); });
  await ok('at most 2 retries, and the key stays for the next tap', async () => {
    const st = mem(), s = server(['net', 'net', 'net', 'ok']); const r = await O.send(s.post, order, { store: st });
    assert(!r.ok && r.status === 0 && r.tries === 3 && s.seen.length === 3); assert(st.getItem(O.STORE));
    const r2 = await O.send(s.post, order, { store: st }); assert(r2.ok && s.seen[3] === s.seen[0]); assert.strictEqual(s.mails, 1); });
  await ok('a server error is final: no retry', async () => {
    const st = mem(), s = server(['e500', 'ok']); const r = await O.send(s.post, order, { store: st });
    assert(!r.ok && r.status === 500 && r.tries === 1 && s.seen.length === 1); assert(st.getItem(O.STORE)); });
  await ok('a changed order gets a new key', async () => {
    const st = mem(); const k1 = O.keyFor(order, st), k1b = O.keyFor(order, st), k2 = O.keyFor({ ...order, guests: 60 }, st);
    assert.strictEqual(k1, k1b); assert.notStrictEqual(k1, k2); assert(/^[0-9a-f-]{36}$/.test(k1)); });
  await ok('the key survives a reload (same storage, same order)', async () => {
    const st = mem(), s = server(['net', 'net', 'net']); await O.send(s.post, order, { store: st });
    const again = server(['ok']); await O.send(again.post, order, { store: st }); assert.strictEqual(again.seen[0], s.seen[0]); });
  await ok('a key that belongs to someone else: one new key, sent once', async () => {
    const st = mem(), s = server(['e409', 'ok']); const r = await O.send(s.post, order, { store: st });
    assert(r.ok && s.seen.length === 2 && s.seen[0] !== s.seen[1] && r.order_key === s.seen[1]); assert(!st.getItem(O.STORE));
    const s2 = server(['e409', 'e409', 'ok']); const r2 = await O.send(s2.post, order, { store: mem() });
    assert(!r2.ok && r2.status === 409 && s2.seen.length === 2); });
  await ok('two events on one phone: the first, sent with its answer lost, keeps its own key after the second is sent (UX 28.12)', async () => {
    const st = mem(), s = server(['lost', 'net', 'net', 'ok', 'ok']), e2 = { ...order, guests: 80, address: 'הגפן 3, חדרה' };
    const r1 = await O.send(s.post, order, { store: st, wait: () => Promise.resolve() }); assert(!r1.ok && r1.status === 0);
    const r2 = await O.send(s.post, e2, { store: st }); assert(r2.ok && r2.d.duplicate === false && r2.order_key !== r1.order_key);
    const r3 = await O.send(s.post, order, { store: st }); assert(r3.ok && r3.d.duplicate === true && r3.order_key === r1.order_key, 'the first event is not sent a second time');
    assert.strictEqual(Object.keys(s.orders).length, 2); assert.strictEqual(s.mails, 2); assert.strictEqual(st.getItem(O.STORE), null); });
  await ok('an old single key in the store is still found', async () => {
    const st = mem(); st.setItem(O.STORE, JSON.stringify({ k: 'old-key', g: O.sig(order) })); assert.strictEqual(O.keyFor(order, st), 'old-key'); });
  await ok('two events with the same content are two orders; the same event sent again is one (event id, UX 28.12)', async () => {
    const st = mem(), s = server(['lost', 'net', 'net', 'ok', 'ok']);
    const a1 = await O.send(s.post, order, { store: st, ev: 'ev-A', wait: () => Promise.resolve() }); assert(!a1.ok);
    const b = await O.send(s.post, order, { store: st, ev: 'ev-B' }); assert(b.ok && b.d.duplicate === false && b.order_key !== a1.order_key, 'two dinners for 20: a second order');
    const a2 = await O.send(s.post, order, { store: st, ev: 'ev-A' }); assert(a2.ok && a2.d.duplicate === true && a2.order_key === a1.order_key, 'event A again: the same order');
    assert.strictEqual(Object.keys(s.orders).length, 2); assert.strictEqual(s.mails, 2); assert.strictEqual(st.getItem(O.STORE), null);
    assert.notStrictEqual(O.keyFor(order, mem(), 'x'), O.keyFor(order, mem(), 'x'), 'a fresh store, a fresh key'); assert(/^[0-9a-f-]{36}$/.test(O.uuid())); });
  console.log('order-send: 13 tests passed');
})().catch(e => { console.error(e); process.exit(1); });
