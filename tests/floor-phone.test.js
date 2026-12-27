// Run: node tests/floor-phone.test.js   (no dependencies)
// The phone's side of the photo check (viz/README.md "Photo check"; Noam 25.12: a selfie in a small office came back as a hall that
// doesn't exist). The server's clear step answers {usable:false, why, size} for a selfie, a photo with no place or no floor in it, or a
// place too small for the guests. Then no picture is asked for, and the customer is asked for another photo in words that fit the
// reason. The size follows the guest count. No reading, or a good one, changes nothing. The readings here are made up: no paid calls.
const fs = require('fs'), vm = require('vm'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const cut = (a, b) => { const s = html.indexOf(a), e = html.indexOf(b, s); assert.ok(s >= 0 && e > s, a); return html.slice(s, e); };
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };
const src = 'let PHOTO_ERR=null;const groomText=()=>"";' + cut('const M2_GUEST=', 'const noFloorG=') + cut('function startClear(){', '\n// Everything the picture engine') + '\n' + cut("const FLOOR='floor'", '\nfunction vizFails(')
  + '\n' + cut('async function analyze(){', '\n// The furniture pictures') + '\n' + cut('const appNotes=', '\nfunction bumpGuests');
function app({ reply = {}, status = 200, S: s, desk = false, sheet = false, plan = null } = {}) {
  const S = { photo: 'blob:one', scr: 'guests', guests: 60, big: 0, read: null, clr: '', clrOk: false, advised: false, pick: { x: {} }, ...s }, CLR = {}, log = { asked: [], went: [], real: 0, gstop: '' };
  const box = { set innerHTML(v) { log.gstop = v; }, set textContent(v) {} };
  const env = { S, CLR, VZ: { on: true, img: '', id: '' }, LIVE: true, TICKET: 'tk', VIZ: '/viz', DESK: desk, uuid: () => 'job-' + log.asked.length, stash() {}, tu: (x) => x,
    fetch: async (u, o) => { log.asked.push(JSON.parse(o.body)); return { ok: status < 300, status, json: async () => (typeof reply === 'function' ? reply(log.asked.length) : reply) }; },
    placeOf: async () => ({ place: 'x', aspect: '1:1' }), notice: (a, b, tone, act) => `[${tone}]${a}|${b}|${act}`,
    $: (id) => (id === 'sheet' ? { classList: { contains: () => sheet } } : id === 'gstop' || id === 'groom' ? box : null),
    document: { querySelectorAll: () => [] }, matchMedia: () => ({ matches: true }), setTimeout: (f) => setImmediate(f), clearTimeout() {}, go: (x) => { S.scr = x; log.went.push(x); },
    photoPlan: async () => plan, ANN: { clear() {} }, applyStyle() {}, warmShot() {}, clampG: (g) => g, realistic: () => { log.real++; }, overRoom: () => false, toast() {}, render() {},
    fitIds: () => [], roomIds: () => [], siteOver: () => 0, SCAN_SLOW: '' };
  const f = new Function(...Object.keys(env), src + '\nreturn{startClear,photoStop,stopSay,stopPic,VZ,stopBox,stopSeen,stopGoOn,analyze,appNotes,err:()=>PHOTO_ERR};')(...Object.values(env));
  return { ...f, S, CLR, log };
}
const SMALL = { cleared: false, usable: false, why: 'small', size: 15 }, SELFIE = { cleared: false, usable: false, why: 'people', size: 0 };
const DO = 'צלמו שוב רק את האזור של האירוע, בלי אנשים ובלי סלפי, מרחוק ככל האפשר.', AREA = 'צלמו שוב את כל השטח, מרחוק ומהפינה, בלי אנשים.';
(async () => {
  await t("Noam's photo (a small office, 60 guests): the words he asked for, with the count, and nothing emptied", async () => {
    const a = app({ reply: SMALL }); a.startClear(); await a.CLR.p;
    assert.equal(a.log.asked[0].guests, 60, 'the count goes with the photo'); assert.equal(a.S.clr, ''); assert.equal(a.S.clrOk, false);
    assert.equal(a.photoStop(), 'small'); assert.deepEqual(a.stopSay('small'), ['המקום נראה קטן ל־60 אורחים', AREA]);
  });
  await t('each reason has its own title; a computer is asked to choose a photo, not to take one; 150 guests read as 150', async () => {
    const a = app(); const titles = ['small', 'people', 'place', 'floor'].map((w) => a.stopSay(w)[0]);
    assert.equal(new Set(titles).size, 4); assert.equal(a.stopSay('people')[1], DO); assert.equal(a.stopSay('place')[1], 'צלמו את המקום של האירוע עצמו, כמו חצר, גינה או אולם, מרחוק ככל האפשר.', 'no place: what to photograph instead (UX 26.12)');
    assert.equal(a.stopSay('floor')[1], 'צלמו שוב כשהטלפון מוטה מעט למטה, כך שהרצפה ממלאת את החצי התחתון של התמונה. אפשר גם להמשיך בלי הדמיה, והרשימה לא משתנה.', 'no floor: how to hold the phone');
    assert.equal(app({ desk: true }).stopSay('place')[1], 'בחרו תמונה של המקום של האירוע עצמו, כמו חצר, גינה או אולם, שצולמה מרחוק.'); assert.equal(app({ desk: true }).stopSay('floor')[1], 'בחרו תמונה שרואים בה יותר מהרצפה, כך שהיא ממלאת את החצי התחתון של התמונה. אפשר גם להמשיך בלי הדמיה, והרשימה לא משתנה.');
    assert.ok(!/סלפי/.test(a.stopSay('place')[1]), 'a photo of no place is not told about selfies');
    for (const w of ['people', 'small']) assert.match(app({ desk: true }).stopSay(w)[1], /^בחרו תמונה/);
    assert.equal(app({ S: { guests: 100, big: 150 } }).stopSay('small')[0], 'המקום נראה קטן ל־150 אורחים');
    for (const w of ['small', 'people', 'place', 'floor']) assert.ok(!/ריהוט|נספר|מכסה|₪|מחיר/.test(a.stopSay(w).join(' ')), w);
  });
  await t('an older server that says only usable:false reads as no floor', async () => {
    const a = app({ reply: { cleared: false, usable: false } }); a.startClear(); await a.CLR.p; assert.equal(a.photoStop(), 'floor');
  });
  await t('the same unfit photo is not sent again; with fewer guests a small place is', async () => {
    const a = app({ reply: SELFIE }); a.startClear(); await a.CLR.p; a.startClear(); assert.equal(a.log.asked.length, 1);
    const b = app({ reply: (i) => (i === 1 ? SMALL : { cleared: true, floor: { usable: true, size: 15 } }) }); b.startClear(); await b.CLR.p; b.startClear(); assert.equal(b.log.asked.length, 1);
    b.S.guests = 12; assert.equal(b.photoStop(), ''); b.startClear(); await b.CLR.p;
    assert.equal(b.log.asked.length, 2); assert.equal(b.S.clrOk, true); assert.equal(b.photoStop(), '');
  });
  await t('an already clear floor: no emptied photo to wait for, the picture goes on the photo itself', async () => {
    const a = app({ S: { guests: 20 }, reply: { cleared: false, empty: true, floor: { usable: true, size: 30 } } }); a.startClear(); await a.CLR.p;
    assert.equal(a.S.clr, ''); assert.equal(a.S.clrOk, false); assert.equal(a.photoStop(), '');
    await a.analyze(); assert.equal(a.log.went.at(-1), 'result');
    a.S.guests = 80; assert.equal(a.photoStop(), 'small', 'the size reading still counts');
  });
  await t('a good photo whose size is known is checked again when the guest count goes up', async () => {
    const a = app({ S: { guests: 20 }, reply: { cleared: true, floor: { usable: true, size: 30 } } }); a.startClear(); await a.CLR.p;
    assert.equal(a.S.clrOk, true); assert.equal(a.photoStop(), ''); a.S.guests = 40; assert.equal(a.photoStop(), ''); a.S.guests = 80; assert.equal(a.photoStop(), 'small');
  });
  await t('no reading, the check off, a refusal or the sample place: nothing is stopped', async () => {
    for (const [reply, status] of [[{ cleared: true }, 200], [{ error: 'daily limit' }, 429], [{ cleared: true, floor: { usable: true, size: 0 } }, 200]]) {
      const a = app({ reply, status }); a.startClear(); await a.CLR.p; assert.equal(a.photoStop(), '', JSON.stringify(reply)); assert.equal(a.stopBox(), '');
      await a.analyze(); assert.equal(a.log.went.at(-1), 'result');
    }
    assert.equal(app({ S: { photo: null, read: { why: 'people', size: 0 } } }).photoStop(), '');
  });
  await t('a reading made on the phone itself counts the same', () => {
    const a = app({ S: { planP: { ph: 'blob:one', v: { usable: false, why: 'people', size: 0 } } } }); assert.equal(a.photoStop(), 'people');
    a.S.photo = 'blob:two'; assert.equal(a.photoStop(), '', 'not for another photo');
  });
  await t('after the questions: asked for another photo before any list or picture, with the answers kept, and calm', async () => {
    const a = app({ S: { read: { why: 'small', size: 15 }, advised: true } }); await a.analyze();
    assert.deepEqual(a.log.went, ['scan', 'photo']); assert.equal(a.log.real, 0);
    assert.deepEqual(a.err(), { t: 'המקום נראה קטן ל־60 אורחים', b: AREA + ' התשובות שלכם שמורות.', stop: 1 });
    a.stopGoOn(); await new Promise((r) => setTimeout(r, 60)); assert.equal(a.log.went.at(-1), 'result', '"continue without a visualization" goes on to the list');
    assert.equal(a.err(), null); assert.deepEqual(a.appNotes([]), { big: undefined, photo: 'small' }, 'and the rep hears why there is no picture');
  });
  await t('on the guests screen the box shows with one button; whoever went on from it is not sent back', async () => {
    const a = app({ reply: SMALL }); a.startClear(); await a.CLR.p;
    assert.ok(a.log.gstop.startsWith('[]המקום נראה קטן ל־60 אורחים|' + AREA)); assert.ok(a.log.gstop.includes('onclick="go(\'photo\')">לצלם שוב</button>'));
    a.stopSeen(); await a.analyze(); assert.equal(a.log.went.at(-1), 'result');
    a.S.guests = 12; assert.equal(a.stopBox(), '', 'the box follows the count');
    const g = cut('guests:()=>QS_PAGE?qsPage():`', '\nscan:()=>'); assert.ok(cut('function qsPage(){', '\nfunction openSkip').includes('<div id="gstop" aria-live="polite">${stopBox()}</div>'), 'the conversation page shows the photo warning too'); assert.equal(g.split('stopSeen();').length - 1, 4, 'every way on from the screen (UX 28.12: plus the list without the chat answers)'); assert.ok(g.includes('<div id="gstop" aria-live="polite">${stopBox()}</div>'));
  });
  await t('the picture is not asked for: checked after the emptying was waited for, before anything is sent', () => {
    const rz = html.match(/async function realistic\(again\)\{[\s\S]*?\n\}\n/)[0];
    const at = rz.indexOf('const st=photoStop();if(st)'), body = rz.indexOf('await vizBody(job)'), wait = rz.indexOf('await Promise.race([CLR.p');
    assert.ok(wait > 0 && at > wait && at < body); assert.match(rz.slice(at, body), /stopPic\(st\);[^\n]*return\}/);
    assert.match(html, /const noPic=VZ\.code===422\|\|VZ\.code==='floor',/);
    assert.ok(html.includes("(w=>notice(tu(w[0]),tuAll(w[1]+(VZ.stop==='other'?'':keptLine())),'','','photo'))(stopSay(VZ.stop||photoStop()))"), 'calm, in gold, in the chat language');
    assert.ok(html.includes("${VZ.code==='floor'?tu(AGAIN_B):tu('תמונה אחרת')}"));
  });
  await t('a refusal from the server uses the same words and stays until the count or the photo changes, and the rep hears it', () => {
    const a = app(); a.stopPic('small', 1); assert.equal(a.VZ.code, 'floor'); assert.equal(a.VZ.stop, 'small'); assert.equal(a.VZ.err, 'המקום נראה קטן ל־60 אורחים. ' + AREA);
    assert.equal(a.VZ.stopG, 60); assert.deepEqual(a.appNotes([]), { big: undefined, photo: 'small' });
    a.stopPic('people'); assert.equal(a.VZ.stop, '', 'a reading follows photoStop()');
    assert.ok(html.includes("if(VZ.code==='floor'&&!(VZ.stop&&VZ.stopG===S.guests)&&!photoStop()){VZ.code=0;VZ.err=''}"));
  });
  await t('the photo screen: the camera is the main button, and going on without a picture stands beside it', () => {
    const p = cut('photo:()=>`', '\nguests:()=>'); assert.ok(p.includes("PHOTO_ERR.stop?`<button class=\"btn\" onclick=\"$('fcam').click()\">${AGAIN_B}</button><button class=\"lnk\" onclick=\"stopGoOn()\">להמשיך בלי הדמיה</button>`"));
  });
  await t('a new photo, the sample place and a new event forget the reading; a reload keeps it', () => {
    assert.equal((html.match(/S\.read=null;S\.sample=false/g) || []).length, 2); assert.ok(html.includes('S.photo=S.read=null;S.sample=true')); assert.ok(html.includes('photo:null,read:null,blob:null'));
    assert.match(html, /KEEP=\[[^\]]*'read'/);
  });
  await t('every line reads in English, Russian and Arabic, the guest count included', () => {
    const ctx = vm.createContext({}); for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(__dirname + `/../chat/${f}.js`, 'utf8'), ctx, { filename: f });
    for (const g of [10, 11, 21, 60, 150]) for (const L of ['en', 'ru', 'ar']) { const x = vm.runInContext(`uiLine('המקום נראה קטן ל־${g} אורחים','${L}')`, ctx); assert.ok(x && x.includes(String(g)) && !/[\u0590-\u05FF]/.test(x), L + g + x); }
    assert.equal(vm.runInContext("uiLine('המקום נראה קטן ל־60 אורחים','en')", ctx), 'The place looks small for 60 guests');
  });
  console.log(n + ' photo check (phone) tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
