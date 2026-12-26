// Run: node tests/pano-states.test.js   (no dependencies)
// The 360 view (pano() in index.html) against each answer the picture server (supabase/functions/pano) can give:
// a picture opens the view; the daily limit, a picture that is gone and a failure each say what happened in one line;
// an old sign-up goes back to verifying the email; a server error page that is not JSON is not called a lost connection.
const fs = require('fs'), assert = require('assert/strict');
globalThis.tu = globalThis.tu || ((s) => s); // tu(): the line in the chat's language (tests/viz-lang.test.js); these tests read Hebrew
globalThis.picGet = globalThis.picGet || (async () => ''); globalThis.picSave = globalThis.picSave || (async () => {}); globalThis.picDrop = globalThis.picDrop || (() => {}); // the phone's picture store (Cache Storage), empty here
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
Object.assign(globalThis, new Function(html.match(/^const PIC_RE=.*$/m)[0] + ';return {picURL,picOk};')()); // the page's own picture check
const m = html.match(/async function pano\(\)\{[\s\S]*?\n\}\n/); assert.ok(m, 'pano() not found');
const src = m[0];
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

function run(answer, scr = 'design') {
  const said = [], seen = { joined: null, stashed: 0, shown: false, closed: 0 };
  const el = { id: '', innerHTML: '', setAttribute() {}, remove() { seen.closed++; }, querySelector: () => ({ querySelector: () => ({}), scrollWidth: 0, clientWidth: 0, addEventListener() {} }) };
  const env = {
    PN: { busy: false, id: '', img: '' }, VZ: { id: '11111111-1111-1111-1111-111111111111' }, TICKET: 't', PANO: 'x', S: { scr },
    keep: () => { seen.kept = (seen.kept || 0) + 1; },
    $: (id) => (id === 'pano' && seen.open ? el : null),
    document: { createElement: () => { seen.open = true; return el; }, body: { appendChild() {} } },
    getComputedStyle: () => ({ direction: 'rtl' }),
    addEventListener() {}, removeEventListener() {}, requestAnimationFrame: (f) => f(), // turning the phone keeps the same spot in view
    panoClose: () => { seen.open = false; seen.closed++; }, dlg() {},
    toast: (s) => said.push(s), stash: () => seen.stashed++, reJoin: (back) => { seen.joined = back; },
    fetch: async () => (answer === 'offline' ? Promise.reject(new Error('net')) : answer),
  };
  const f = new Function(...Object.keys(env), src + '\nreturn pano;')(...Object.values(env));
  return f().then(() => ({ said, seen, PN: env.PN, VZ: env.VZ, el }));
}
const res = (status, body) => ({ ok: status < 300, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body) });

(async () => {
  await t('a picture opens the 360 view', async () => {
    const r = await run(res(200, { image: 'AAAA', mime: 'image/jpeg' }));
    assert.deepEqual(r.said, []); assert.ok(r.el.innerHTML.includes('data:image/jpeg;base64,AAAA')); assert.equal(r.PN.busy, false);
  });
  await t('the daily limit says so', async () => {
    const r = await run(res(429, { error: 'daily limit' }));
    assert.deepEqual(r.said, ['המבט מסביב נספר כהדמיה, וההדמיות של היום נגמרו. ההדמיה שיש לכם נשארת, ואפשר לנסות שוב מחר.']); assert.equal(r.PN.busy, false);
    assert.equal(r.VZ.code, 429, 'the result screen will show the limit state when they come back to it');
  });
  await t('the daily limit on the result screen shows the same calm state as the main picture, with no toast', async () => {
    const r = await run(res(429, { error: 'daily limit' }), 'result');
    assert.deepEqual(r.said, []); assert.equal(r.VZ.code, 429); assert.ok(r.VZ.err); assert.equal(r.seen.kept, 1); assert.equal(r.PN.busy, false);
  });
  await t('in the limit state the 360 and "הדמיה נוספת" buttons are not drawn, and the way forward is the spec', () => {
    const shot = html.match(/function shot\(mode\)\{[\s\S]*?\n\}\n/)[0];
    assert.ok(shot.includes("${bad&&(lim||noPic)?errAct:act}${bad&&(lim||noPic)?'':panoB}"), 'limit swaps the actions for errAct and drops the 360');
    assert.ok(/lim\?`<button class="vb vzb go" onclick="go\('checkout'\)">\$\{tu\('להמשיך למפרט'\)\}<\/button>`/.test(shot));
    assert.ok(shot.includes('ההדמיה שיש לכם נשארת'), 'with a picture on screen the notice does not say "בלי הדמיה"');
  });
  await t('an old sign-up goes back to verifying the email, with nothing lost', async () => {
    const r = await run(res(401, { error: 'join first' }));
    assert.equal(r.seen.joined, 'design'); assert.ok(r.seen.stashed > 0); assert.deepEqual(r.said, []); assert.equal(r.PN.busy, false);
  });
  await t('a picture that is gone does not say "try again"', async () => {
    const r = await run(res(404, { error: 'no picture' }));
    assert.equal(r.said.length, 1); assert.ok(!r.said[0].includes('נסו שוב')); assert.ok(r.said[0].includes('הדמיה נוספת'));
  });
  await t('a failure says to try again', async () => {
    for (const s of [500, 502, 503]) assert.deepEqual((await run(res(s, { error: 'provider failed' }))).said, ['המבט מסביב לא נוצר הפעם. נסו שוב.']);
  });
  await t('a gateway error page that is not JSON is a failure, not a lost connection', async () => {
    const r = await run(res(502, '<html>Bad gateway</html>'));
    assert.deepEqual(r.said, ['המבט מסביב לא נוצר הפעם. נסו שוב.']); assert.equal(r.PN.busy, false);
  });
  await t('a picture that fails the image check is a failure: nothing shown, nothing kept', async () => {
    const r = await run(res(200, { image: 'AA"><img src=x onerror=alert(1)>', mime: 'image/png' }));
    assert.deepEqual(r.said, ['המבט מסביב לא נוצר הפעם. נסו שוב.']); assert.equal(r.PN.img, ''); assert.ok(!r.el.innerHTML.includes('onerror'));
  });
  await t('no connection says so', async () => {
    assert.deepEqual((await run('offline')).said, ['אין חיבור לאינטרנט כרגע. בדקו את הרשת ונסו שוב.']);
  });
  console.log(n, 'pano tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
