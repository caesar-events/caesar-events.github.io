// Run: node tools/abuse-probe.mjs
// Sends the test copies (api-next, visualize-next, advise-next, pano-next) requests that must be refused BEFORE anything
// costs money or is written: oversized bodies, broken JSON, no or forged sign-up ticket, an address that isn't a test
// address, a server-only event name. No picture or chat model is called, no mail is sent, no row is written.
// The caps themselves (daily, per customer, bursts sent together) are tested on the real function code in
// tests/api-handler.test.mts, tests/visualize-handler.test.mts and tests/advise-handler.test.mts.
// Not probed on purpose: the back office's wrong-code lock (it is shared with the live back office) and anything that
// needs a signed-up test customer (that mails the tester).
const SB = 'https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1/';
const FAKE_JPEG = '/9j/' + 'A'.repeat(2000);
const forged = 'v2.00000000-0000-4000-8000-000000000000.9999999999.' + 'a'.repeat(43);
const checks = [
  ['api-next answers GET', 'api-next', null, (s) => s === 200],
  ['api-next: a 600 KB body is refused', 'api-next', 'x'.repeat(600_000), (s) => s === 413],
  ['api-next: padding over 20 KB outside the seating picture is refused', 'api-next', { action: 'event', name: 'screen_view', session: 'probe', pad: 'x'.repeat(30_000) }, (s) => s === 413],
  ['api-next: broken JSON is refused', 'api-next', '{oops', (s) => s === 400],
  ['api-next: a server-only event name is refused', 'api-next', { action: 'event', name: 'code_sent', session: 'probe' }, (s) => s === 400],
  ['api-next: a code to an address that is not a test address is refused, no mail', 'api-next', { action: 'join', email: 'probe-' + Date.now() + '@example.com', phone: '0500000000', session: 'probe' }, (s, b) => s === 403 && b.error === 'test_only'],
  ['api-next: a spec with a forged ticket is refused', 'api-next', { action: 'order', ticket: forged, order: { guests: 40 } }, (s) => s === 401],
  ['visualize-next: a picture with no ticket is refused', 'visualize-next', { place: FAKE_JPEG, job: crypto.randomUUID() }, (s) => s === 401],
  ['visualize-next: a picture with a forged ticket is refused', 'visualize-next', { ticket: forged, place: FAKE_JPEG, job: crypto.randomUUID() }, (s) => s === 401],
  ['visualize-next: a 15 MB body is refused', 'visualize-next', JSON.stringify({ place: 'A'.repeat(15_000_000) }), (s) => s === 413],
  ['advise-next: sizing with no ticket is refused', 'advise-next', { size: true, place: FAKE_JPEG, guests: 40 }, (s) => s === 401],
  ['advise-next: chat with a forged ticket is refused', 'advise-next', { ticket: forged, chat: true, turns: [] }, (s) => s === 401],
  ['pano-next: a 360 picture with a forged ticket is refused', 'pano-next', { ticket: forged, source: crypto.randomUUID() }, (s) => s === 401 || s === 503],
  ['visualize-next GET says 30 pictures a day per tester', 'visualize-next', null, (s, b) => s === 200 && b.per_person_per_day === 30],
];
let bad = 0;
for (const [what, fn, body, ok] of checks) {
  let s = 0, b = {};
  try {
    const r = await fetch(SB + fn, body === null ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
    s = r.status; b = await r.json().catch(() => ({}));
  } catch (e) { b = { error: String(e).slice(0, 80) }; }
  const pass = ok(s, b);
  if (!pass) bad++;
  console.log((pass ? 'ok   ' : 'FAIL ') + what + ' (' + s + (b.error ? ' ' + b.error : '') + ')');
}
console.log(bad ? bad + ' probe(s) failed' : 'all ' + checks.length + ' probes refused as expected');
process.exitCode = bad ? 1 : 0;
