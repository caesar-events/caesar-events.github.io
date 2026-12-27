// Run: node tests/floor-at-pick.test.js   (no dependencies)
// The free floor reading starts when a photo is picked (after sign-up), and the paid emptying of the photo
// starts only when that reading does not say "no floor here". The scan screen reuses the same reading.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };
const cut = (a, b) => { const s = html.indexOf(a), e = html.indexOf(b, s); assert.ok(s >= 0 && e > s, a); return html.slice(s, e); };
const src = cut('function photoPlan(){', '\nfunction startClear(){');
const tick = () => new Promise(r => setImmediate(r));
function mk({ live = true, ticket = 't', reading } = {}) {
  const S = { photo: 'blob:a' }, log = { ask: 0, clear: 0 };
  let answer; const pending = new Promise(r => { answer = r; });
  const askPlan = () => { log.ask++; return reading === 'wait' ? pending : reading === 'throws' ? Promise.reject(new Error('sampler')) : Promise.resolve(reading === undefined ? null : reading); };
  const api = new Function('S', 'LIVE', 'TICKET', 'askPlan', 'startClear', src + '\nreturn{photoPlan,clearIfFloor};')(S, live, ticket, askPlan, () => log.clear++);
  return Object.assign(api, { S, log, answer });
}
(async () => {
  await t('a photo with floor: one reading, then the emptying starts', async () => {
    const a = mk({ reading: { usable: true } }); a.clearIfFloor(); await tick();
    assert.deepEqual(a.log, { ask: 1, clear: 1 });
  });
  await t('"no floor here": the paid emptying never starts', async () => {
    const a = mk({ reading: { usable: false, reason: 'אין רצפה' } }); a.clearIfFloor(); await tick();
    assert.deepEqual(a.log, { ask: 1, clear: 0 });
  });
  await t('a slow or failed reading (null) starts the emptying as before', async () => {
    const a = mk({ reading: null }); a.clearIfFloor(); await tick();
    assert.equal(a.log.clear, 1);
  });
  await t('a reading that throws (the sampler fails) counts as no reading: the emptying still starts, nothing unhandled', async () => {
    const a = mk({ reading: 'throws' }); a.clearIfFloor(); await tick(); await tick();
    assert.equal(a.log.clear, 1); assert.equal(await a.photoPlan(), null);
  });
  await t('before sign-up (or in the demo) the photo stays on the phone: no reading, no emptying', async () => {
    for (const a of [mk({ ticket: '' }), mk({ live: false })]) { a.clearIfFloor(); await tick(); assert.deepEqual(a.log, { ask: 0, clear: 0 }); }
  });
  await t('the scan screen reuses the reading started at pick, so it is asked once', async () => {
    const a = mk({ reading: 'wait' }); a.clearIfFloor(); const p = a.photoPlan();
    a.answer({ usable: true }); assert.deepEqual(await p, { usable: true }); await tick();
    assert.deepEqual(a.log, { ask: 1, clear: 1 });
  });
  await t('a reading for an older photo never starts the emptying of a newer one', async () => {
    const a = mk({ reading: 'wait' }); a.clearIfFloor(); a.S.photo = 'blob:b';
    a.answer({ usable: true }); await tick();
    assert.equal(a.log.clear, 0);
    a.photoPlan(); assert.equal(a.log.ask, 2, 'the new photo gets its own reading');
  });
  await t('pickFile and the return from sign-up use the floor check; a new photo forgets the old emptied one', () => {
    const pick = cut('async function pickFile(inp){', '\nconst SCAN_SLOW=');
    assert.ok(/S\.clr='';S\.clrOk=false;stashPhoto\(\);clearIfFloor\(\);go\('guests'\)/.test(pick));
    assert.ok(!/startClear\(\)/.test(pick));
    assert.ok(/function afterJoin\(b\)\{[^}]*fstep\('join'\);S\.meOff=false;if\(b==='chat'\|\|b==='analyze'\|\|b==='event'\)\{go\('guests'\);clearIfFloor\(\);/.test(html));
    assert.ok(/await Promise\.all\(\[S\.photo\?photoPlan\(\):null,wait\(d\)\]\)/.test(html));
  });
  console.log(`${n} floor-at-pick tests passed`);
})().catch(e => { console.error(e); process.exit(1); });
