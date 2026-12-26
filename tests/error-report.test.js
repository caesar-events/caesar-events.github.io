// Checks the screens' light error reporting (index.html, docs/monitoring.md) in a sandbox: only on the hosted app, at most
// 5 a visit and each once, emails and long numbers blanked, our functions' 5xx, timeouts and failures reported (not while
// offline, not other sites), the test server's reports filed apart, and fetch still answers as before.
const fs = require('fs'), vm = require('vm'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const m = html.match(/<script>\/\* light error reporting[^]*?<\/script>/);
assert.ok(m, 'the reporter is in index.html');
const code = m[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
assert.ok(html.indexOf(m[0]) < html.indexOf('<script src="engine/engine.js">'), 'it loads before the app scripts, so their errors are caught');

function run(host, search, online = true) {
  const sent = [], listeners = {}, answers = [];
  const realFetch = (u, o) => { if (String(u).endsWith('/api') || String(u).endsWith('/api-next')) { if (o && /client_error/.test(o.body)) { sent.push(JSON.parse(o.body)); return Promise.resolve({ status: 200 }); } }
    const a = answers.shift() || { status: 200 }; return a.throw ? Promise.reject(a.throw) : Promise.resolve({ status: a.status }); };
  const win = { location: { hostname: host, search }, navigator: { onLine: online }, addEventListener: (k, f) => { listeners[k] = f; } };
  win.fetch = realFetch; win.window = win;
  vm.createContext(win); vm.runInContext(code, win);
  return { win, sent, listeners, answers, wrapped: win.fetch !== realFetch };
}
const FN = 'https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1/';
const tick = () => new Promise((r) => setImmediate(r));

(async () => {
  // not hosted: nothing is wrapped or sent
  { const r = run('example.com', ''); assert.equal(r.wrapped, false); assert.equal(r.listeners.error, undefined); }
  // hosted
  const r = run('caesar-events.github.io', '');
  assert.ok(r.wrapped);
  r.listeners.error({ message: 'x is not defined for a@b.co 0521234567', filename: 'https://caesar-events.github.io/index.html?v=1', lineno: 12 });
  r.listeners.error({ message: 'x is not defined for a@b.co 0521234567', filename: 'https://caesar-events.github.io/index.html?v=1', lineno: 12 });
  await tick();
  assert.equal(r.sent.length, 1, 'the same error once');
  const e = r.sent[0];
  assert.equal(e.action, 'event'); assert.equal(e.name, 'client_error');
  assert.equal(e.props.k, 'js'); assert.equal(e.props.m, 'x is not defined for @ #', 'no email or phone number'); assert.equal(e.props.w, '/index.html:12');
  // our function answering 502: reported with the function and the action; the answer is passed on unchanged
  r.answers.push({ status: 502 });
  const a = await r.win.fetch(FN + 'advise-next', { method: 'POST', body: '{"action":"chat","x":1}' });
  assert.equal(a.status, 502);
  await tick();
  assert.deepEqual([r.sent[1].props.k, r.sent[1].props.m, r.sent[1].props.w], ['server', 'advise-next 502', 'chat']);
  // a timeout is reported and still thrown
  const to = Object.assign(new Error('t'), { name: 'TimeoutError' });
  r.answers.push({ throw: to });
  await assert.rejects(r.win.fetch(FN + 'visualize', { method: 'POST' }), (x) => x === to);
  await tick();
  assert.equal(r.sent[2].props.k, 'timeout'); assert.equal(r.sent[2].props.m, 'visualize');
  // a cancel (AbortError) and another site are not reported; the product list is
  r.answers.push({ throw: Object.assign(new Error('a'), { name: 'AbortError' }) });
  await assert.rejects(r.win.fetch(FN + 'api', {}));
  r.answers.push({ status: 500 }); await r.win.fetch('https://raw.githubusercontent.com/x');
  r.answers.push({ status: 503 }); await r.win.fetch('https://kizbawgcjjyhyvwvudgg.supabase.co/rest/v1/products?select=id');
  await tick();
  assert.equal(r.sent.length, 4); assert.equal(r.sent[3].props.m, 'rest products 503');
  // a promise nobody caught
  r.listeners.unhandledrejection({ reason: Object.assign(new Error('boom'), { stack: 'Error: boom\n    at go (index.html:99:1)' }) });
  r.listeners.unhandledrejection({ reason: Object.assign(new Error('x'), { name: 'AbortError' }) });
  await tick();
  assert.equal(r.sent.length, 5); assert.equal(r.sent[4].props.k, 'promise');
  // at most 5 a visit
  r.listeners.error({ message: 'another', filename: '', lineno: 1 });
  await tick();
  assert.equal(r.sent.length, 5, 'no more than 5');
  // offline: a failed call is not our failure
  { const o = run('caesar-events.github.io', '', false); o.answers.push({ throw: new TypeError('Failed to fetch') });
    await assert.rejects(o.win.fetch(FN + 'api', {})); await tick(); assert.equal(o.sent.length, 0); }
  // the test server: reports go to api-next under their own name
  { const t = run('raw.githack.com', '?live=1&api=api-next'); t.listeners.error({ message: 'oops', filename: '', lineno: 0 }); await tick();
    assert.equal(t.sent.length, 1); assert.equal(t.sent[0].name, 'client_error_next'); }
  console.log('error reporting: hosted only, 5 a visit, no customer data, 5xx/timeouts/failures');
})().catch((e) => { console.error(e); process.exit(1); });
