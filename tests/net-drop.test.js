// Run: node tests/net-drop.test.js
// Noam's phone test, 26.12: the network was gone for about 87 seconds right after the code (coming back from the mail app).
// Every step a customer passes now waits for the network and asks once more by itself, and none can send twice:
// - sending the spec: a retry waits for the network (up to 90 s) instead of three tries a millisecond apart; one order key
// - asking for the code: one more try after the network is back; "wait" (a code went out a minute ago) opens the code screen
// - typing the code: one more try after the network is back, and a plain line when that try finds the code already used
const assert = require('assert'), fs = require('fs'), path = require('path');
const O = require(path.join(__dirname, '..', 'spec', 'order-send.js'));
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0; const tests = [];
const t = (name, f) => tests.push([name, f]);

// a window with a network switch: 'online' fires when it comes back
function net(on) {
  const ls = new Set();
  global.addEventListener = (k, f) => { if (k === 'online') ls.add(f); };
  global.removeEventListener = (k, f) => { if (k === 'online') ls.delete(f); };
  const nav = { onLine: on };
  return { nav, back() { nav.onLine = true; for (const f of [...ls]) f(); }, get waiting() { return ls.size; } };
}

t('with no network, a retry waits for it to come back, then goes', async () => {
  const w = net(false), t0 = Date.now(); let done = false;
  const p = O.netWait(w.nav).then(() => { done = true; });
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(done, false, 'still waiting while offline'); assert.equal(w.waiting, 1);
  w.back(); await p;
  assert.ok(Date.now() - t0 < 2000); assert.equal(w.waiting, 0, 'the listener is gone');
});
t('the wait never runs past its limit', async () => {
  const w = net(false), t0 = Date.now();
  await O.netWait(w.nav, 300);
  assert.ok(Date.now() - t0 < 1500); assert.equal(w.waiting, 0);
  assert.equal(O.WAIT_MAX, 90000);
});
t('the spec: a drop on the first try waits, the second try goes with the same key, and the order is made once', async () => {
  const keys = []; let made = 0, waited = 0;
  const post = (b) => { keys.push(b.order_key); if (keys.length === 1) return Promise.reject(new TypeError('Failed to fetch')); made++; return Promise.resolve({ ok: true, status: 200, d: { order_id: 'D-1' } }); };
  const mem = {}; const store = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } };
  const r = await O.send(post, { guests: 40 }, { store, wait: async () => { waited++; } });
  assert.ok(r.ok); assert.equal(made, 1); assert.equal(waited, 1);
  assert.equal(keys[0], keys[1], 'one order key on both tries');
});
t('the spec: an answer from the server is final, nothing waits', async () => {
  let waited = 0;
  const r = await O.send(() => Promise.resolve({ ok: false, status: 500, d: {} }), { guests: 40 }, { store: { getItem: () => null, setItem() {}, removeItem() {} }, wait: async () => { waited++; } });
  assert.equal(r.status, 500); assert.equal(waited, 0);
});
t('the page: asking for the code tries once more after the network is back, and "wait" opens the code screen', () => {
  const join = html.match(/async function join\(\)[\s\S]*?\nconst firstName/)[0];
  assert.ok(join.includes("if(!r&&!H){jBusy(1,'אין חיבור לאינטרנט כרגע. ננסה שוב כשהוא יחזור…');await netWait();try{r=await ask()}catch(e){ne=e}}"), 'one more try, never with a used human-check token');
  assert.ok(/if\(r\.ok&&r\.d\.verify\|\|r\.d&&r\.d\.error==='wait'\)\{[^}]*S\.verify=v;keep\(\);/.test(join), 'a code sent a minute ago: its screen opens');
  assert.ok(!join.includes("'שלחנו קוד לפני רגע. בדקו את המייל, או נסו שוב בעוד דקה.'"), 'no longer a dead end');
});
t('the page: typing the code tries once more, and says why when the code was already used before the drop', () => {
  const v = html.match(/async function verifyCode\(\)[\s\S]*?\n\}/)[0];
  assert.ok(v.includes("if(!r){lost=true;jBusy(1,'אין חיבור לאינטרנט כרגע. ננסה שוב כשהוא יחזור…');await netWait();try{r=await ask()}catch(e){ne=e}}"));
  assert.ok(v.includes("lost&&r.status===400?'ייתכן שהקוד כבר נקלט רגע לפני שהחיבור נפל"));
  assert.ok(html.includes("const netWait=ms=>CaesarOrder.netWait(navigator,ms);"), "the page uses the one wait helper in spec/order-send.js");
});
t('a send waits for the network at most 90 s in all, across its tries', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'spec', 'order-send.js'), 'utf8');
  assert.ok(src.includes('until = Date.now() + WAIT_MAX'));
  assert.ok(src.includes('Math.max(0, until - Date.now())'));
});
t('the page: one verify id per sent code, kept across a reload, sent with every try (code team #861)', () => {
  assert.ok(html.includes("if(r.ok||!S.verifyId||S.verify!==v)S.verifyId=uuid().replace(/-/g,'');S.verify=v;keep();"), 'a new code: a new id; the same code (wait): the same id');
  assert.ok(html.includes("verify_id:S.verifyId||undefined"));
  assert.ok(/var KEEP=\['back','verify','verifyId',/.test(html));
  assert.ok(/^[A-Za-z0-9_-]{16,64}$/.test('6f1c2d3e-4a5b-4c6d-8e7f-901234567890'.replace(/-/g, '')), 'a UUID without dashes fits the server rule');
});
t('every new line is in the four languages', () => {
  const lang = fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8');
  for (const k of ['אין חיבור לאינטרנט כרגע. ננסה שוב כשהוא יחזור…', 'שלחנו לכם קוד לפני רגע. הוא במייל, הקלידו אותו כאן.', 'ייתכן שהקוד כבר נקלט רגע לפני שהחיבור נפל, ולכן הוא לא עובד שוב. בקשו קוד חדש בכפתור ״מייל אחר או קוד חדש״.'])
    assert.ok(lang.includes("'" + k + "':["), k);
});

(async () => { for (const [name, f] of tests) { try { await f(); n++; } catch (e) { console.error('FAILED:', name); throw e; } } console.log(`net-drop: ${n} checks passed`); })().catch((e) => { console.error(e); process.exit(1); });
