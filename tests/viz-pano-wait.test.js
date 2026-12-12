// Run: node tests/viz-pano-wait.test.js   (no dependencies)
// The panorama wait (pano() in index.html): the waiting box is read out (role=status); past 45 seconds it says honestly that it
// is taking longer; the request is dropped after two minutes (where the phone supports it), and then the customer is told it is
// still being made and can be opened again (the server keeps it, so opening it again uses no new picture of the day).
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const src = html.match(/async function pano\(\)\{[\s\S]*?\n  clearTimeout\(slow\);PN\.busy=false;\n\}\n/); assert.ok(src, 'pano() not found');
const VSLOW = html.match(/const VSLOW='([^']+)'/)[1];
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

function load(fetchImpl, { timeout = true } = {}) {
  const box = { innerHTML: '', small: { textContent: '' }, querySelector: (q) => (q === '.pw small' && /class="pw"/.test(box.innerHTML) ? box.small : null), setAttribute() {}, remove() { env.open = null; } };
  const env = {
    open: null, toasts: [], timers: [], cleared: 0, sent: null,
    PN: { id: '', img: '', busy: false }, VZ: { id: 'v1' }, TICKET: 't', PANO: 'https://x/pano', VSLOW,
    document: { createElement: () => box, body: { appendChild: (o) => { env.open = o; } } },
    $: (id) => (id === 'pano' ? env.open : null), panoClose: () => { env.open = null; }, dlg() {},
    toast: (m) => env.toasts.push(m), stash() {}, reJoin() {}, S: { scr: 'result' },
    setTimeout: (f, ms) => { env.timers.push({ f, ms }); return env.timers.length; }, clearTimeout: () => { env.cleared++; },
    AbortSignal: timeout ? { timeout: (ms) => ({ ms }) } : {},
    fetch: (u, o) => { env.sent = o; return fetchImpl(); }, getComputedStyle: () => ({ direction: 'rtl' }),
  };
  const pano = new Function(...Object.keys(env), src[0] + '\nreturn pano;')(...Object.values(env));
  return { env, box, run: () => pano() };
}
const ok = () => Promise.resolve({ ok: true, status: 200, json: async () => ({ image: 'AAAA', mime: 'image/jpeg' }) });

(async () => {
  await t('the waiting box is a status, so a screen reader hears it', async () => {
    let release; const r = load(() => new Promise((res) => { release = res; }));
    const p = r.run();
    assert.ok(/<div class="pw" role="status">/.test(r.box.innerHTML));
    release({ ok: true, status: 200, json: async () => ({ image: 'AAAA', mime: 'image/jpeg' }) }); await p;
  });
  await t('past 45 seconds the box says it is taking longer, with no promise of when', async () => {
    let release; const r = load(() => new Promise((res) => { release = res; }));
    const p = r.run();
    const slow = r.env.timers.find((x) => x.ms === 45000); assert.ok(slow, 'a 45 s timer');
    slow.f(); assert.equal(r.box.small.textContent, VSLOW);
    release({ ok: false, status: 500, json: async () => ({}) }); await p;
    assert.ok(r.env.cleared >= 1, 'the timer is cleared when the answer comes');
  });
  await t('the request is dropped after two minutes where the phone supports it, and works without it (older iPhones)', async () => {
    const a = load(ok); await a.run(); assert.deepEqual(a.env.sent.signal, { ms: 120000 });
    const b = load(ok, { timeout: false }); await b.run(); assert.equal(b.env.sent.signal, undefined); assert.equal(b.env.PN.img, 'data:image/jpeg;base64,AAAA');
  });
  await t('a dropped wait says it is still being made and can be opened again; a lost connection says so', async () => {
    const a = load(() => Promise.reject(Object.assign(new Error('t'), { name: 'TimeoutError' }))); await a.run();
    assert.equal(a.env.toasts[0], 'המבט מסביב עדיין בהכנה. אפשר לפתוח אותו שוב בעוד רגע.'); assert.equal(a.env.PN.busy, false); assert.equal(a.env.open, null);
    const b = load(() => Promise.reject(new TypeError('Failed to fetch'))); await b.run();
    assert.equal(b.env.toasts[0], 'אין חיבור לאינטרנט כרגע. בדקו את הרשת ונסו שוב.');
  });
  console.log(n + ' tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
