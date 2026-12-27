// Run: node tests/floor-guests.test.js   (no dependencies)
// The guests screen (UX's follow-up to #518): the floor reading that starts at photo pick is often there before the list,
// so a count over what the photo holds shows the decided line under the count. Same rule as on the list: the count is never cut,
// nothing is blocked, and with no reading (before sign-up, a failed or slow reading, the picture of the event) there is no line.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };
const cut = (a, b) => { const s = html.indexOf(a), e = html.indexOf(b, s); assert.ok(s >= 0 && e > s, a); return html.slice(s, e); };
const rooms = cut('const room=', '\nconst clampG=');
const pp = cut('function photoPlan(){', '\nfunction clearIfFloor(){');
const LINE = 'לא בטוח שנכנס במקום שצילמתם. הנציג יבדוק איתכם.';
const NOF = /const NOFLOOR_G='([^']+)'/.exec(html)[1];
const tick = () => new Promise(r => setImmediate(r));
function mk({ guests = 80, reading, scr = 'guests', viz = false, tu } = {}) {
  const S = { photo: 'blob:a', plan: null, made: false, guests, scr, sample: false }, VZ = { on: viz }, log = { keep: 0, ask: 0 };
  let answer; const pending = new Promise(r => { answer = r; });
  const askPlan = () => { log.ask++; return reading === 'wait' ? pending : Promise.resolve(reading === undefined ? null : reading); };
  const f = new Function('S', 'VZ', 'MAXG', 'TIGHT', 'askPlan', 'keep', 'tu', 'const plan=()=>S.photo?S.plan:null;\n' + rooms + '\n' + pp +
    '\nreturn{room,overRoom,roomEarly,overRoomG,noFloorG,groomText,photoPlan};');
  return Object.assign(f(S, VZ, 100, false, askPlan, () => log.keep++, tu), { S, VZ, log, answer });
}
(async () => {
  await t('a reading that holds fewer than the count: the line stands under the count, before the list was made', async () => {
    const a = mk({ guests: 80, reading: { usable: true, cap: 48 } }); await a.photoPlan();
    assert.equal(a.overRoom(), false, 'the list-side rule still waits for the list');
    assert.equal(a.roomEarly(), 48); assert.equal(a.groomText(), LINE);
    a.S.guests = 48; assert.equal(a.groomText(), '', 'at the space or under it, no line');
    assert.equal(a.S.guests, 48, 'the count is the customer\'s own: never cut');
  });
  await t('no reading, a failed one, or the picture of the event: no line', async () => {
    for (const r of [undefined, null, { usable: true }]) { const a = mk({ reading: r }); await a.photoPlan(); assert.equal(a.groomText(), '', JSON.stringify(r)); }
    const v = mk({ reading: { usable: true, cap: 10 }, viz: true }); await v.photoPlan(); assert.equal(v.groomText(), '');
    const b = mk({ reading: { usable: true, cap: 10 } }); assert.equal(b.groomText(), '', 'nothing asked yet (before sign-up the photo stays on the phone)');
  });
  await t('a reading for an older photo says nothing about the new one', async () => {
    const a = mk({ reading: { usable: true, cap: 10 } }); await a.photoPlan(); a.S.photo = 'blob:b';
    assert.equal(a.groomText(), '');
  });
  await t('the reading arriving while the customer is on the guests screen redraws it once when the line is due', async () => {
    const a = mk({ reading: 'wait', guests: 80 }); a.photoPlan(); a.answer({ usable: true, cap: 48 }); await tick();
    assert.equal(a.log.keep, 1);
    const b = mk({ reading: 'wait', guests: 20 }); b.photoPlan(); b.answer({ usable: true, cap: 48 }); await tick();
    assert.equal(b.log.keep, 0, 'under the space: nothing to redraw');
    const c = mk({ reading: 'wait', scr: 'chat' }); c.photoPlan(); c.answer({ usable: true, cap: 10 }); await tick();
    assert.equal(c.log.keep, 0, 'on another screen: the line is drawn when the guests screen is');
    assert.equal(a.log.ask + b.log.ask + c.log.ask, 3, 'still one reading per photo');
  });
  await t('once the list is made, the same space as the list (room) decides', async () => {
    const a = mk({ reading: { usable: true, cap: 48 } }); await a.photoPlan(); a.S.plan = { usable: true, cap: 30 }; a.S.made = true; a.S.guests = 40;
    assert.equal(a.roomEarly(), 30); assert.equal(a.overRoom(), true); assert.equal(a.groomText(), LINE);
  });
  await t("in the chat's language when tu is there", async () => {
    const a = mk({ reading: { usable: true, cap: 10 }, tu: (s) => (s === LINE ? 'Not sure it fits' : s) }); await a.photoPlan();
    assert.equal(a.groomText(), 'Not sure it fits');
  });
  await t('"no floor" in the picked photo (early reading or the server\'s clear step): the decided no-floor line, whatever the count', async () => {
    const a = mk({ guests: 12, reading: { usable: false, reason: 'x' } }); await a.photoPlan();
    assert.equal(a.noFloorG(), true); assert.equal(a.groomText(), NOF);
    const b = mk({ guests: 12, reading: null }); await b.photoPlan(); b.S.read = { why: 'floor', size: 0 }; assert.equal(b.groomText(), NOF);
    b.S.photo = 'blob:b'; b.S.read = null; assert.equal(b.groomText(), '', 'a new photo starts clean');
    const c = mk({ reading: { usable: false }, viz: true }); await c.photoPlan(); assert.equal(c.groomText(), '', 'not for the picture of the event');
    const d = mk({ reading: 'wait', guests: 12 }); d.photoPlan(); d.answer({ usable: false }); await tick(); assert.equal(d.log.keep, 1, 'arriving on the guests screen redraws it');
    const e = mk({ reading: { usable: false }, tu: (s) => (s === NOF ? 'No free floor' : s) }); await e.photoPlan(); assert.equal(e.groomText(), 'No free floor');
  });
  await t('the server\'s clear step saying "no floor" updates the line in place on the guests screen', () => {
    assert.ok(html.includes("stopDraw()}else if(r.ok&&d.empty){S.clr='';if(d.floor&&d.floor.size){S.read={why:'',size:d.floor.size};stopDraw()}}else if(r.ok)") && html.includes("if($('groom'))$('groom').textContent=groomText()"));
  });
  await t('the screen: the line under the count, the slider keeps it current, and no second toast on this screen', () => {
    const g = cut("guests:()=>QS_PAGE?qsPage():`", '\nscan:()=>');
    assert.ok(g.includes('<p class="gsub" id="gsub">${gsubText()}</p>\n <p class="groom" id="groom" aria-live="polite">${esc(groomText())}</p>'));
    assert.ok(g.includes("$('groom').textContent=groomText()"));
    assert.ok(/if\(!was&&overRoom\(\)&&S\.scr!=='guests'\)toast\(/.test(html));
    assert.ok(/\.groom:empty\{display:none\}/.test(html));
  });
  await t('a customer told "carry on and the rep checks" is not sent back to the photo when the list is made; with the live picture on, the bounce stays', () => {
    const scan = cut('const[plan]=await Promise.all([S.photo?photoPlan():null', 'S.plan=plan&&plan.cap?plan:null');
    assert.ok(scan.includes('const st=VZ.on&&photoStop();if(st&&readOf().seen!==st){'), 'only with the live picture on, and not for whoever read it and went on');
    const a = mk({ reading: { usable: false } }); return a.photoPlan().then(() => {
      assert.equal(a.noFloorG(), true);
      const v = mk({ reading: { usable: false }, viz: true }); return v.photoPlan().then(() => assert.equal(v.noFloorG(), false, 'live picture: the floor is needed, so the old bounce'));
    });
  });
  await t('the no-floor line has its translations (the guests screen follows the chat language)', () => {
    const vm = require('vm'), ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8'), ctx);
    const tr = vm.runInContext('TR', ctx)[NOF]; assert.ok(tr && tr.length === 3 && tr.every((x) => x && !/[\u0590-\u05FF]/.test(x)));
  });
  console.log(`${n} floor-guests tests passed`);
})().catch(e => { console.error(e); process.exit(1); });
