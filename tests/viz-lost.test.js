// Run: node tests/viz-lost.test.js   (no dependencies)
// A picture that didn't arrive in time (index.html recover()): the phone was locked or in another app while it was made, so
// the waiting ran out. The server has usually made and stored it, so it isn't composed again (another picture of the day):
// its name is kept (S.lost), it is looked for again without a word when the page is seen again or the connection returns,
// and first thing when the customer asks to try again.
const fs = require('fs'), assert = require('assert/strict');
globalThis.picGet = globalThis.picGet || (async () => ''); globalThis.picSave = globalThis.picSave || (async () => {}); globalThis.picDrop = globalThis.picDrop || (() => {}); // the phone's picture store (Cache Storage), empty here
Object.assign(globalThis, new Function(require('fs').readFileSync(__dirname + '/../index.html', 'utf8').match(/^const PIC_RE=.*$/m)[0] + ';return {picURL,picOk};')()); // the page's own picture check
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const grab = (re, what) => { const m = html.match(re); assert.ok(m, what + ' not found'); return m[0]; };
const src = grab(/const LOST_MSG=[^\n]*\n/, 'LOST_MSG') + grab(/async function recover\(id,key,tries,how\)\{[\s\S]*?\n\}\n/, 'recover()') + grab(/function lostCheck\(\)\{[^\n]*\n/, 'lostCheck()');
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

// answers: what each look at the server gets ('wait' = 404 not there yet, 'pic' = the picture)
function env({ answers = [], key = 'K', S = {}, VZ = {} } = {}) {
  const e = { S: { scr: 'result', job: 'j1', vid: '', lost: '', ...S }, VZ: { busy: false, img: '', key: '', fails: 0, ...VZ }, asked: [], fails: 0 };
  const pullViz = async (id) => { e.asked.push(id); const a = answers.shift() || 'wait'; return a === 'pic' ? { r: { ok: true, status: 200 }, d: { image: 'IMG', mime: 'image/jpeg' } } : { r: { ok: false, status: 404 }, d: {} }; };
  const f = new Function('S', 'VZ', 'LIVE', 'ANN', 'keep', 'stash', 'pullViz', 'vizFails', 'vizKey', 'vizShown', 'setTimeout',
    src + '\nreturn {recover, lostCheck, LOST_MSG};');
  Object.assign(e, f(e.S, e.VZ, true, { clear() {} }, () => {}, () => {}, pullViz, () => { e.fails++; }, () => key,
    () => !!e.VZ.img && e.VZ.key === key, (r) => r()));
  return e;
}

(async () => {
  await t('the waiting runs out: the name is kept and the notice says the next try looks for it first', async () => {
    const e = env();
    await e.recover('j1', 'K', 22);
    assert.equal(e.asked.length, 22);
    assert.deepEqual(e.S.lost, { id: 'j1', key: 'K' });
    assert.equal(e.VZ.err, e.LOST_MSG); assert.match(e.LOST_MSG, /נבדוק קודם אם היא כבר מוכנה/);
    assert.equal(e.S.job, ''); assert.equal(e.fails, 1, 'one failure counted');
  });
  await t('a picture that arrives clears the kept name', async () => {
    const e = env({ answers: ['wait', 'pic'], S: { lost: { id: 'j0', key: 'K' } } });
    await e.recover('j1', 'K', 22);
    assert.equal(e.VZ.img, 'data:image/jpeg;base64,IMG'); assert.equal(e.S.lost, ''); assert.equal(e.VZ.err, '');
  });
  await t('back on the page: a quiet look with its own wording, and the picture is shown', async () => {
    const e = env({ answers: ['pic'], S: { job: '', lost: { id: 'j1', key: 'K' } } });
    const p = e.lostCheck(), backSeen = e.VZ.back; await p; // set before the first look, so the waiting box shows it
    assert.equal(backSeen, true, '"בודקים אם ההדמיה כבר מוכנה…" while it looks');
    assert.deepEqual(e.asked, ['j1']); assert.equal(e.VZ.img, 'data:image/jpeg;base64,IMG'); assert.equal(e.S.lost, '');
    assert.equal(e.VZ.back, false);
  });
  await t('a quiet look that finds nothing yet keeps the name and the notice, and counts no failure', async () => {
    const e = env({ S: { job: '', lost: { id: 'j1', key: 'K' } }, VZ: { err: 'x', fails: 1 } });
    await e.lostCheck();
    assert.equal(e.asked.length, 2, 'two looks, four seconds apart');
    assert.deepEqual(e.S.lost, { id: 'j1', key: 'K' }); assert.equal(e.VZ.err, e.LOST_MSG); assert.equal(e.fails, 0);
  });
  await t('nothing is looked for when the choices changed, while a picture is coming, or when one is on screen', async () => {
    for (const o of [{ key: 'OTHER' }, { VZ: { busy: true } }, { VZ: { img: 'data:x', key: 'K' } }, { S: { lost: '' } }]) {
      const e = env({ S: { job: '', lost: { id: 'j1', key: 'K' }, ...(o.S || {}) }, ...o });
      await e.lostCheck(); assert.equal(e.asked.length, 0, JSON.stringify(o));
    }
  });
  await t('"לנסות שוב" looks for the kept picture before composing a new one, and a new one drops the name', async () => {
    const rz = grab(/async function realistic\(again\)\{[\s\S]*?\n\}\n/, 'realistic()');
    const look = rz.indexOf("await recover(l.id,l.key,2,'retry')"), send = rz.indexOf('await fetch(VIZ');
    assert.ok(look > 0 && look < send, 'it looks first');
    assert.ok(/if\(!again&&l&&l\.id&&l\.key===vizKey\(\)\)/.test(rz), 'only for the same choices, and not for another take');
    assert.ok(/if\(VZ\.busy\|\|vizShown\(\)\)return\}/.test(rz), 'a found picture ends it there');
    assert.ok(rz.includes("S.job=job;S.jobKey=key;S.lost='';"), 'composing a new picture forgets the old name');
  });
  await t('the page coming back, the connection returning and a reload all look again', async () => {
    assert.ok(/visibilitychange',\(\)=>\{if\(document\.visibilityState==='hidden'\)stash\(\);else lostCheck\(\)\}/.test(html));
    assert.ok(/addEventListener\('online',\(\)=>\{[^\n]*lostCheck\(\)\}\)/.test(html));
    assert.ok(html.includes('else if(o.vid)recover(o.vid,o.vidKey,1);else lostCheck()'));
    assert.ok(/var KEEP=\[[^\]]*'lost'[,\]]/.test(html), 'the name survives a reload of the tab');
    assert.ok(html.includes("${VZ.back?`<b>${tu('בודקים אם ההדמיה כבר מוכנה…')}</b><small>${tu('זה לוקח כמה שניות.')}</small>`:`<b>${tu('מכינים את ההדמיה')}</b>"), 'a quiet look: its own line, no making steps or making time');
    assert.ok(!html.includes('חזרתם.'), 'not "you are back": the same box shows on online and after a reload');
  });
  console.log(n + ' tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
