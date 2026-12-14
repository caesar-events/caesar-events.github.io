// Run: node tests/floor-phone.test.js   (no dependencies)
// The phone side of the server's floor check (#532, off on the server until FLOOR_CHECK=on): when emptying the photo comes
// back {usable:false}, the phone remembers it for that photo, asks for no picture (none of the day's pictures is used),
// doesn't ask to empty the same photo again, and shows the "another photo / go on without a picture" buttons.
// A server that doesn't say usable:false (the check off, or a usable floor) changes nothing.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };
const sc = html.match(/function startClear\(\)\{[\s\S]*?\n\}\n/)[0];
function env(reply, status = 200) {
  const S = { photo: 'blob:one', clr: '', clrOk: false }, CLR = {}, asked = [];
  const fetch = async (u, o) => { asked.push(JSON.parse(o.body)); return { ok: status < 300, status, json: async () => reply }; };
  const startClear = new Function('S', 'CLR', 'fetch', 'LIVE', 'TICKET', 'VIZ', 'uuid', 'placeOf', 'stash', sc + 'return startClear;')(
    S, CLR, fetch, true, 'tk', '/viz', () => 'job-' + asked.length, async () => ({ place: 'x', aspect: '1:1' }), () => {});
  return { S, CLR, asked, startClear };
}
(async () => {
  await t('no free floor: remembered for that photo, the emptied-photo id is dropped', async () => {
    const e = env({ id: 'j', cleared: false, usable: false });
    e.startClear(); await e.CLR.p;
    assert.equal(e.S.noFloor, 'blob:one'); assert.equal(e.S.clr, ''); assert.equal(e.S.clrOk, false);
  });
  await t('the same photo is not sent to be emptied again; another photo is', async () => {
    const e = env({ cleared: false, usable: false });
    e.startClear(); await e.CLR.p; e.startClear();
    assert.equal(e.asked.length, 1);
    e.S.photo = 'blob:two'; e.startClear(); await e.CLR.p;
    assert.equal(e.asked.length, 2);
  });
  await t('the check off or a usable floor: emptied as before', async () => {
    for (const reply of [{ id: 'j', cleared: true }, { id: 'j', cleared: true, floor: { usable: true } }]) {
      const e = env(reply);
      e.startClear(); await e.CLR.p;
      assert.equal(e.S.clrOk, true); assert.ok(e.S.clr); assert.equal(e.S.noFloor, undefined);
    }
  });
  await t('a refusal (daily limit) drops the id as before and is not taken for "no floor"', async () => {
    const e = env({ error: 'daily limit' }, 429);
    e.startClear(); await e.CLR.p;
    assert.equal(e.S.clr, ''); assert.equal(e.S.noFloor, undefined);
  });
  await t('the picture is not asked for when the photo has no floor, and the buttons are another photo / without a picture', () => {
    const rz = html.match(/async function realistic\(again\)\{[\s\S]*?\n\}\n/)[0];
    const at = rz.indexOf('S.noFloor===S.photo'), body = rz.indexOf('await vizBody(job)'), wait = rz.indexOf('await Promise.race([CLR.p');
    assert.ok(wait > 0 && at > wait && at < body, 'checked after waiting for the emptying, before anything is sent');
    assert.match(rz.slice(at, body), /VZ\.code=FLOOR;VZ\.err=NOFLOOR;[^\n]*return\}/);
    assert.match(html, /const noPic=VZ\.code===422\|\|VZ\.code==='floor',/);
    assert.match(html, /const FLOOR='floor',NOFLOOR_T='[^']+',NOFLOOR_B='[^']+',NOFLOOR_TIP='[^']+',NOFLOOR=NOFLOOR_T\+'\. '\+NOFLOOR_B;/);
    const words = html.match(/NOFLOOR_T='([^']+)',NOFLOOR_B='([^']+)',NOFLOOR_TIP='([^']+)'/).slice(1).join(' ');
    assert.ok(!/צילום|ריהוט/.test(words), 'the glossary: תמונה, ציוד');
    assert.ok(!/נספר|מכסה/.test(words), 'no promise that the try is free: the slot comes back only up to RETURNS_PER_DAY');
    assert.ok(html.includes("bad&&VZ.code==='floor'?notice(NOFLOOR_T,NOFLOOR_B+' '+NOFLOOR_TIP,'','','photo')"), 'calm, in gold, not the error style');
    assert.ok(html.includes("${VZ.code==='floor'?'לבחור תמונה אחרת':'תמונה אחרת'}"), 'UX: the main button says choose another photo')
  });
  console.log(n + ' floor phone tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
