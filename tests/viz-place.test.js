// Run: node tests/viz-place.test.js   (no dependencies, no network, nothing paid)
// viz 25.12, from Noam's phone test: a selfie in a small office came back as a large hall full of tables. The picture server now
// checks each new picture against the customer's photo (tests/visualize-handler.test.mts). Here, the phone's side:
// - the server's "place" answer (no picture of the real place could be made) shows Noam's words, calmly, with the way to
//   take another photo, and counts as no failure that another try would fix;
// - a picture that holds only part of the order (few_seats) shows one calm line under it, and only under that picture;
// - that line is translated into English, Russian and Arabic (the photo check's words: tests/floor-phone.test.js).
const fs = require('fs'), vm = require('vm'), assert = require('assert/strict');
const root = __dirname + '/../';
const html = fs.readFileSync(root + 'index.html', 'utf8');
const grab = (re, what) => { const m = html.match(re); assert.ok(m, what + ' not found'); return m[0]; };
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

const msgs = grab(/const FEW_LINE=[^\n]*\n/, 'FEW_LINE') + grab(/const M2_GUEST=[^\n]*\nconst readOf=[^\n]*\nconst photoStop=[^\n]*\n/, 'photoStop()');
const src = msgs + grab(/^const PIC_RE=.*$/m, 'PIC_RE') + '\n' + grab(/const LOST_MSG=[^\n]*\n/, 'LOST_MSG') + grab(/const VIZ_PAUSED=[^\n]*\n/, 'VIZ_PAUSED')
  + grab(/^const FLOOR='floor'[^\n]*\nconst STOP_B=[^\n]*\nconst stopSay=[^\n]*\nconst stopPic=[^\n]*\n/m, 'FLOOR, stopSay(), stopPic()')
  + grab(/async function realistic\(again\)\{[\s\S]*?\n\}\n/, 'realistic()') + grab(/function vizFails\(\)\{[^\n]*\n/, 'vizFails()');
const PIC = 'data:image/jpeg;base64,' + 'A'.repeat(400);
function page(answer) {
  const e = { S: { scr: 'result', job: '', lost: '', pick: {}, guests: 60, layout: 'rows' }, VZ: { busy: false, img: '', key: '', id: '', fails: 0 }, toasts: [] };
  const env = {
    S: e.S, VZ: e.VZ, LIVE: true, DESK: false, VIZ: 'https://fake/visualize-next', ANN: { clear() {} }, CLR: {},
    keep() {}, stash() {}, vizKey: () => 'K', vizShown: () => !!e.VZ.img && e.VZ.key === 'K', vizDemo: () => false, demoViz() {},
    plan: () => ({}), pictured: () => ({}), uuid: () => 'job1', vizBody: async (job) => ({ job }),
    fetch: async () => ({ ok: answer.status < 300, status: answer.status, json: async () => answer.body }),
    pullViz: async () => ({ r: { ok: false, status: 404 }, d: {} }), reJoin() {}, toast: (m) => e.toasts.push(m), tu: (x) => x,
    picGet: async () => '', picSave() {}, picDrop() {}, setTimeout: (f) => setImmediate(f), AbortSignal: {},
  };
  Object.assign(e, new Function(...Object.keys(env), src + '\nreturn {realistic, stopSay, FEW_LINE};')(...Object.values(env)));
  return e;
}

(async () => {
  await t("the server's 'place' answer: UX's words for another place, try again first, and 'not counted' only when the server gave it back", async () => {
    for (const back of [true, false]) {
      const p = page({ status: 422, body: { error: 'place', tries: 2, back } });
      await p.realistic();
      assert.equal(p.VZ.code, 'floor'); assert.equal(p.VZ.stop, 'other'); assert.equal(p.VZ.img, '', 'no picture of another place is shown');
      const [T, B] = p.stopSay('other'); assert.equal(p.VZ.err, T + '. ' + B);
      assert.equal(T, 'לא הצלחנו לצייר את המקום שלכם כמו שהוא'); assert.ok(!/קטן/.test(T + B), 'nothing about size: the venue may be big and fine');
      assert.match(B, /אפשר לנסות שוב/);
      assert.equal(/לא נספרת/.test(B), back, back ? 'given back: the try is not counted' : 'past the day\'s returns: no promise that it is not counted');
      assert.equal(p.VZ.fails, 0);
    }
    assert.ok(html.includes("bad&&VZ.code==='floor'?(w=>notice(tu(w[0]),tuAll(w[1]+(VZ.stop==='other'?'':keptLine())),'','','photo'))(stopSay(VZ.stop||photoStop()))"), "shown as a calm notice, like the no-floor one; UX's body already says the list goes on, so no kept line is added (and the whole body stays one translated text)");
    assert.ok(/noPic&&VZ\.stop==='other'\?`<button class="vb vzb go" onclick="realistic\(\)">\$\{tu\('לנסות שוב'\)\}<\/button><button class="vb alt" onclick="go\('photo'\)">\$\{tu\('תמונה אחרת'\)\}<\/button><button class="lnk" onclick="go\('checkout'\)">/.test(html), "the buttons in UX's order: try again, another photo, then go on without as a link");
    assert.ok(html.includes("VZ.code===FLOOR&&VZ.stop!=='other'&&VZ.stop"), "the rep's note is not told the photo shows no place: it may be fine");
  });
  await t('another 422 keeps its own message', async () => {
    const p = page({ status: 422, body: { error: 'blocked' } });
    await p.realistic();
    assert.equal(p.VZ.code, 422); assert.match(p.VZ.err, /אי אפשר להכין הדמיה מהתמונה הזו/);
  });
  await t('a picture with only part of the order: one calm line under that picture only', async () => {
    let p = page({ status: 200, body: { id: 'job1', image: PIC.split(',')[1], mime: 'image/jpeg', few_seats: true } });
    await p.realistic();
    assert.equal(p.S.vfew, 'job1'); assert.equal(p.VZ.id, 'job1');
    p = page({ status: 200, body: { id: 'job2', image: PIC.split(',')[1], mime: 'image/jpeg' } });
    p.S.vfew = 'job1'; await p.realistic();
    assert.equal(p.S.vfew, '', 'a full picture clears the line');
    assert.ok(html.includes(`:S.vfew&&S.vfew===VZ.id?'<p class="vnote">'+tu(FEW_LINE)+'</p>':''}`), 'the line is drawn under the picture it belongs to');
    assert.ok(/var KEEP=\[[^\]]*'vfew'/.test(html), 'kept over a reload, with the picture');
  });
  await t('a picture with only the tables and chairs (partial): its own calm line, in place of the others', async () => {
    let p = page({ status: 200, body: { id: 'job3', image: PIC.split(',')[1], mime: 'image/jpeg', partial: true } });
    await p.realistic();
    assert.equal(p.S.vpart, 'job3');
    p = page({ status: 200, body: { id: 'job4', image: PIC.split(',')[1], mime: 'image/jpeg', partial: 'yes' } });
    p.S.vpart = 'job3'; await p.realistic();
    assert.equal(p.S.vpart, '', 'only partial:true counts, and a full picture clears the line');
    assert.ok(/const PART_LINE='בהדמיה הזו מופיעים רק השולחנות והכיסאות\. שאר הציוד נמצא במפרט שלכם\.'/.test(html), "code's words (night 27.12)");
    assert.ok(html.includes(`\${S.vpart&&S.vpart===VZ.id?'<p class="vnote">'+tu(PART_LINE)+'</p>':S.vfew`), 'drawn under that picture, before the few-seats line, which it replaces');
    assert.ok(html.includes(`!(S.vpart&&S.vpart===VZ.id)&&typeof roomNeed`), 'and the room line does not stack under it');
    assert.ok(/var KEEP=\[[^\]]*'vpart'/.test(html), 'kept over a reload, with the picture');
    const lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
    assert.ok(lang.includes("'בהדמיה הזו מופיעים רק השולחנות והכיסאות. שאר הציוד נמצא במפרט שלכם.':['This picture shows only the tables and chairs."), 'translated');
  });
  await t('the line under the picture is translated', async () => {
    const ctx = vm.createContext({});
    for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(root + 'chat/' + f + '.js', 'utf8'), ctx);
    const TR = vm.runInContext('TR', ctx), p = page({ status: 500, body: {} });
    for (const s of [p.FEW_LINE]) {
      assert.ok(Array.isArray(TR[s]) && TR[s].length === 3 && TR[s].every((x) => x && !/[֐-׿]/.test(x)), 'translated: ' + s);
    }
  });
  console.log(`all ${n} place tests passed`);
})().catch((e) => { console.error(e); process.exit(1); });
