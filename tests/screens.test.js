// Run: node tests/screens.test.js. What each screen shows: the page's own functions (stepbar, shot, the photo
// screen, the offline strip), cut out of index.html and run against a small fake page, so a change that shows
// or hides the wrong thing fails here. Background: a change once left the step bar showing on the home screen
// (a "//" comment swallowed the line that hides it), and only a person caught it.
const fs = require('fs'), assert = require('assert/strict');
globalThis.tu = globalThis.tu || ((s) => s); // tu(): the line in the chat's language (tests/viz-lang.test.js); these tests read Hebrew
globalThis.picGet = globalThis.picGet || (async () => ''); globalThis.picSave = globalThis.picSave || (async () => {}); globalThis.picDrop = globalThis.picDrop || (() => {}); // the phone's picture store (Cache Storage), empty here
const html = (fs.readFileSync(__dirname + '/../index.html', 'utf8') + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
// the source from `start` up to (not including) the first `end` after it
const cut = (start, end) => { const i = html.indexOf(start); assert.ok(i >= 0, 'missing in index.html: ' + start); const j = html.indexOf(end, i + start.length); assert.ok(j > i, 'no end after ' + start + ': ' + end); return html.slice(i, j); };
const line = re => { const m = html.match(re); assert.ok(m, 'missing in index.html: ' + re); return m[0]; };
const esc = line(/const esc=t=>.*?;\n/), NI = line(/const NI=\{.*?\};\n/), noticeSrc = line(/const notice=.*?;\n/);

// ---- the step bar -------------------------------------------------------------------------------------------
const bar = () => ({ hidden: true, attrs: {}, setAttribute(k, v) { this.attrs[k] = String(v); }, children: [0, 1, 2, 3, 4].map(() => ({ on: false, classList: { toggle(c, v) { this.el.on = !!v; } } })) });
const stepbarSrc = cut('const STEPS=', '\nconst GLYPH=');
function stepper(extra = {}) {
  const b = bar(); b.children.forEach(c => { c.classList.el = c; });
  const S = { scr: 'home', back: '', advised: false };
  const run = new Function('S', '$', 'chatOpen', 'const tu=s=>s;' + stepbarSrc + '\nreturn stepbar;')(S, () => b, extra.chatOpen || (() => false));
  return { b, S, go(scr, o = {}) { Object.assign(S, { scr }, o); run(); return b; } };
}
const lit = b => b.children.filter(c => c.on).length;

t('the page starts with the step bar hidden', () => {
  assert.ok(/<div class="stepbar" id="stepbar"[^>]*\shidden>/.test(html));
});
t('render() and every screen change run stepbar()', () => {
  assert.ok(/function render\(\)\{[\s\S]*?stepbar\(\)\}/.test(cut('function render(){', '\nconst STEPS=')));
});
t('the step bar is hidden on the home screen and shows the step on each question screen', () => {
  const s = stepper();
  assert.equal(s.go('home').hidden, true, 'home');
  for (const [scr, k] of [['photo', 1], ['guests', 2], ['join', 3], ['scan', 3], ['result', 4], ['checkout', 5], ['done', 5]]) {
    const b = s.go(scr); assert.equal(b.hidden, false, scr + ' shows the bar');
    assert.equal(b.attrs['aria-valuenow'], String(k), scr); assert.equal(b.attrs['aria-label'], 'שלב ' + k + ' מתוך 5', scr); assert.equal(lit(b), k, scr + ': ' + k + ' segments lit');
  }
});
t('going back to the home screen hides the step bar again', () => {
  const s = stepper(); s.go('photo'); s.go('result'); assert.equal(s.go('home').hidden, true, 'home after the result');
  s.go('guests'); assert.equal(s.go('home').hidden, true, 'home after the guests');
});
// ---- UX round 42: sign-up says what comes right after it ----
t('sign-up says where the customer goes next: the picture, the list, or sending', () => {
  const m = html.match(/<p class="v2-lede">\$\{([^\n]*?)\}\$\{LIVE/); assert.ok(m, 'the sign-up line');
  const say = back => new Function('S', 'return ' + m[1])({ back });
  assert.ok(say('event').includes('התשובות שלכם שמורות.') && say('event').includes('מכינים את ההדמיה'), 'after the last question');
  assert.ok(say('analyze').includes('רואים את הרשימה ואת ההדמיה.'), 'from the general list');
  assert.equal(say('photo'), 'מייל וטלפון, ומיד ממשיכים.', 'any other way in');
  assert.ok(say('checkout').startsWith('כדי לשלוח את המפרט'), 'just before sending');
});
// ---- UX round 44: missing tablecloths say they can be added ----
t('the not-included list says tablecloths can be added on the screen before', () => {
  const co = cut('checkout:()=>', '\ndone:()=>');
  assert.ok(co.includes("missing.includes('מפות')?`<span><b>${uiCap(uiAnd(missing.map(tu)))}.</b> <button class=\"lnk inl\" onclick=\"ckAdd('cloth')\">${tu('להוסיף מפות')}</button></span>`:uiCap(uiAnd(missing.map(tu)))"));
});
// ---- UX round 45: an empty date field recalls the season said in the chat ----
t('an empty date field recalls the season from the chat and asks for the day', () => {
  const src = line(/const dateHint=.*;\n/);
  const cs = fs.readFileSync(__dirname + '/../chat/chat.js', 'utf8'), qs = fs.readFileSync(__dirname + '/../chat/questions.js', 'utf8'), ws = fs.readFileSync(__dirname + '/../chat/words.js', 'utf8');
  const pick = (txt, re) => { const m = txt.match(re); assert.ok(m, 'missing ' + re); return m[0]; };
  const real = pick(qs, /const EVW=.*;\n/) + pick(ws, /const midWord=.*;\n/) + pick(cs, /function eventFacts\(e\)\{.*\n/);
  const hint = (ev, withChat = true) => new Function('S', (withChat ? real : '') + src + 'return dateHint();')({ event: ev });
  assert.equal(hint({ season: 'winter', time: 'evening' }), 'בשיחה אמרתם שהאירוע בחורף. בחרו את היום, כדי שהנציג יבדוק שהציוד פנוי.');
  assert.equal(hint({ season: 'mid', kind_text: 'מסיבה', answers: [{ a: 'בסתיו, בערב' }] }), 'בשיחה אמרתם שהאירוע בסתיו. בחרו את היום, כדי שהנציג יבדוק שהציוד פנוי.');
  assert.equal(hint({ time: 'evening' }), '', 'no season, no line');
  assert.equal(hint(null), '', 'no chat answers');
  assert.equal(hint({ season: 'winter' }, false), '', 'the chat code never loaded');
  const co = cut('checkout:()=>', '\ndone:()=>');
  assert.ok(co.includes(":!S.date&&dateHint()?'<small class=\"hint\" id=\"dhint\">'+tuh(dateHint())+'</small>':''}"), 'shown only while the date is empty (tuh: in the chat\'s language, or marked Hebrew)');
});
// ---- UX round 46: a photo reading that runs long says so under the steps ----
t('a long photo reading shows a calm line under the steps, and it goes once the reading is done', () => {
  const src = cut('const SCAN_SLOW=', '\n// The furniture pictures');
  const timers = []; let id = 0; const T = { set(f, ms) { timers.push({ f, ms, id: ++id }); return id; }, clear(i) { const k = timers.findIndex(x => x.id === i); if (k >= 0) timers.splice(k, 1); } };
  const els = {}, prog = { isConnected: true, insertAdjacentHTML(where, h) { assert.equal(where, 'afterend'); const m = h.match(/id="([^"]+)"/); els[m[1]] = { h, remove() { delete els[m[1]]; } }; } };
  els.prog = prog; let done;
  const plan = new Promise(r => { done = r; });
  const S = { photo: 'x', busy: false, advised: true, guests: 30, hinted: true };
  const analyze = new Function('S', 'VZ', 'go', 'document', 'matchMedia', 'photoPlan', '$', 'setTimeout', 'clearTimeout', 'ANN', 'warmShot', 'clampG', 'realistic', 'toast', 'render', 'overRoom', 'ROOM_LINE',
    'const tu=s=>s;' + src + '\nreturn{analyze,SCAN_SLOW};')(S, { on: false }, () => {}, { querySelectorAll: () => [] }, () => ({ matches: false }), () => plan, k => els[k], T.set, T.clear, { clear() {} }, () => {}, g => g, () => {}, () => {}, () => {}, () => false, () => '');
  const run = analyze.analyze();
  const slow = timers.find(x => x.ms === 6000); assert.ok(slow, 'a 6-second timer starts with the first step');
  assert.equal(els.scanslow, undefined, 'nothing shows before it fires');
  slow.f(); assert.ok(els.scanslow && els.scanslow.h.includes(analyze.SCAN_SLOW) && els.scanslow.h.includes('role="status"'), 'the line shows, read out by screen readers');
  slow.f(); assert.equal(Object.keys(els).filter(k => k === 'scanslow').length, 1, 'never twice');
  done({ usable: true, cap: 40 }); timers.filter(x => x.ms === 750).forEach(x => x.f());
  return Promise.resolve().then(() => new Promise(r => setImmediate(r))).then(() => {
    assert.equal(els.scanslow, undefined, 'the line goes once the reading is done');
    assert.ok(!timers.some(x => x.ms === 6000), 'and the timer is cleared');
  }).then(() => { while (timers.length) timers.shift().f(); return run; });
});
// ---- UX round 47: the send bar says the spec is on its way ----
t('while the spec is on its way the send bar says so and the knob stays at the end; a failure puts it back', () => {
  const src = cut('function sendState(on){', '\nasync function placeOrder(){');
  const attrs = {}, props = {}, lab = { textContent: 'החליקו כדי לשלוח לנציג' };
  const bar = { style: { setProperty(k, v) { props[k] = v; } }, getBoundingClientRect: () => ({ width: 340 }), querySelector: q => (q === '.lab' ? lab : null) };
  const knob = { offsetWidth: 56, style: {}, parentElement: bar, setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; } };
  const sendState = new Function('$', 'tu', src + '\nreturn sendState;')(k => (k === 'knob' ? knob : null), s => s);
  sendState(1);
  assert.equal(lab.textContent, 'שולחים לנציג…'); assert.equal(attrs['aria-busy'], 'true'); assert.equal(attrs['aria-label'], 'שולחים לנציג');
  assert.equal(knob.style.transform, 'translateX(-276px)', 'the knob sits at the end of the track'); assert.equal(props['--p'], 1);
  sendState(0);
  assert.equal(lab.textContent, 'החליקו כדי לשלוח לנציג'); assert.equal(attrs['aria-busy'], undefined); assert.equal(attrs['aria-label'], 'לשלוח לנציג');
  assert.equal(knob.style.transform, ''); assert.equal(props['--p'], 0);
  // left to right (English and Russian after the chat, design 14.12): the knob starts on the left and ends on the right
  const ltrState = new Function('$', 'getComputedStyle', 'tu', src + '\nreturn sendState;')(k => (k === 'knob' ? knob : null), () => ({ direction: 'ltr' }), s => s);
  ltrState(1); assert.equal(knob.style.transform, 'translateX(276px)', 'in a left-to-right screen the knob ends on the right'); ltrState(0);
  assert.doesNotThrow(() => new Function('$', 'tu', src + '\nreturn sendState;')(() => null, s => s)(1), 'no send bar on screen: nothing to do');
  const po = cut('async function placeOrder(){', '\nrender();checkTicket();');
  assert.equal((po.match(/S\.busy=true;sendState\(1\);/g) || []).length, 2, 'both waits (the picture, the send) show it');
  assert.ok(po.includes('S.order=null;sendState(0);return !r||!r.status?SEND_FAIL('), 'a failed send puts the bar back');
  // design 13.12: a failed send is not a field mistake, so it is a notice by the send bar, never the address field's error line (#334 paints that field red)
  assert.ok(html.includes('<div id="senderr"></div>') && html.indexOf('<div id="senderr"></div>') < html.indexOf('<div class="bar"><div class="swipe"'), 'the send notice sits above the send bar');
  assert.ok(/function SEND_FAIL\(b,h\)\{[^\n]*notice\(tu\('המפרט עוד לא נשלח'\),tu\(b\),'prob'\)/.test(html), 'it is a problem notice with its own title (a send with no answer has its own, tests/ux-send-lost.test.js)');
  assert.ok(po.includes("const se=$('senderr');if(se)se.innerHTML=''"), 'a new try clears it');
  assert.ok(html.includes("const k=$('knob');if(k&&!S.busy){k.style.transform=''"), 'letting go of the knob does not pull it back while sending');
});
// ---- UX round 48: a photo that takes a while to open says so ----
t('a photo that takes over 0.6 s to open says it is opening; a quick one or a failed one leaves no such line', () => {
  const src = cut('async function pickFile(inp){', '\nasync function analyze(){');
  const mk = (decode) => {
    const timers = [], log = [], S = { scr: 'photo' };
    const fn = new Function('S', 'LIVE', 'decodePhoto', 'document', 'trimBars', 'floorTop', 'toast', 'hideToast', 'ANN', 'keep', 'URL', 'stashPhoto', 'clearIfFloor', 'go', 'setTimeout', 'clearTimeout', 'photoLight', 'isHeic',
      'let PHOTO_ERR=null;' + cut('const PHOTO_MIN=', '\n') + src.replace(/^const SCAN_SLOW=.*$/m, '') + '\nreturn pickFile;')(S, false, decode,
      { createElement: () => ({ getContext: () => ({ drawImage() {} }), toBlob: r => r('blob') }) }, null, () => 0,
      m => log.push('toast:' + m), () => log.push('hide'), { clear() {} }, () => log.push('keep'), { createObjectURL: () => 'u', revokeObjectURL() {} }, () => {}, () => {}, s => log.push('go:' + s),
      (f, ms) => { timers.push({ f, ms }); return timers.length; }, i => { if (timers[i - 1]) timers[i - 1].f = null; }, () => null, () => false);
    return { fn, timers, log, S };
  };
  // slow: the timer fires while the photo is still decoding
  let ok; const slow = mk(() => new Promise(r => { ok = r; }));
  const p1 = slow.fn({ files: ['f'], value: 'x' });
  const t1 = slow.timers.find(x => x.ms === 600); assert.ok(t1, 'a 0.6 s timer starts'); t1.f();
  assert.deepEqual(slow.log, ['toast:פותחים את התמונה…']);
  ok({ width: 1000, height: 1000, src: {}, done() {} });
  // quick: decoded before the timer, which is cleared; failed: the opening line is hidden before the error shows
  const quick = mk(async () => ({ width: 1000, height: 1000, src: {}, done() {} }));
  const bad = mk(async () => { throw new Error('no'); });
  const p2 = quick.fn({ files: ['f'], value: 'x' }), p3 = bad.fn({ files: ['f'], value: 'x' });
  return Promise.all([p1, p2, p3]).then(() => {
    assert.ok(slow.log.includes('go:guests'), 'the slow photo still goes on');
    assert.equal(quick.timers[0].f, null, 'the quick photo clears the timer'); assert.ok(!quick.log.some(x => x.startsWith('toast')), 'and shows nothing');
    assert.equal(bad.timers[0].f, null); assert.deepEqual(bad.log, ['hide', 'keep'], 'a failed photo hides the line, then shows its error');
  });
});
// ---- UX round 49: a reload on the code screen (the customer went to copy the code from mail) keeps them there ----
{
  const keepSrc = cut('var KEEP=', '\n// UX round 49'), restoreSrc = 'let BACK=null,SENT=null;const loadEv=()=>null,loadSent=()=>null,evsLoad=()=>[],render=()=>{},tabReload=()=>true;\n'
    + cut('function restoreTab(o,ph){', '\nif(LIVE){document') + '\n' + cut('  try{const o=JSON.parse(SAVED', '\n},0)}'); // a reload goes on in place (UX 28.12)
  const store = () => { const m = {}; return { m, getItem: k => k in m ? m[k] : null, setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
  const stashOf = (S, ss) => new Function('S', 'LIVE', 'sessionStorage', 'saveEv', keepSrc + '\nstash();')(S, true, ss, () => {});
  const restoreOf = (S, ss, signed) => { const went = []; new Function('S', 'SAVED', 'sessionStorage', 'go', 'signedUp', 'recover', 'CHAIRS', 'TABLES', 'MING', 'MAXG', 'KEEP', restoreSrc)(S, ss.getItem('ks_s'), ss, s => { went.push(s); S.scr = s; }, () => signed, () => {}, ['c1'], ['t1'], 10, 100, new Function(keepSrc + '\nreturn KEEP;')()); return went; };
  const before = () => ({ scr: 'join', verify: 'dana@example.com', mail: 'dana@example.com', phone: '050-1234567', name: 'דנה', back: 'chat', guests: 40, pick: { chair: 'c1', table: 't1' }, photo: 'blob:x', made: false });
  t('a reload on the code screen comes back to the code screen with the email, phone and where it was going', () => {
    const ss = store(); ss.setItem('ks_ph', 'abc'); stashOf(before(), ss);
    const o = JSON.parse(ss.getItem('ks_s')); assert.equal(o.scr, 'join', 'the code screen is remembered');
    const S = { scr: 'home', user: null, photo: null };
    assert.deepEqual(restoreOf(S, ss, false), ['join']);
    assert.equal(S.verify, 'dana@example.com'); assert.equal(S.phone, '050-1234567'); assert.equal(S.name, 'דנה'); assert.equal(S.back, 'chat'); assert.equal(S.guests, 40);
    assert.equal(S.photo, 'data:image/jpeg;base64,abc', 'the photo comes back too');
  });
  t('a reload on the sign-up screen after the customer already signed up goes to the guests screen', () => {
    const ss = store(); ss.setItem('ks_ph', 'abc'); stashOf(before(), ss);
    assert.deepEqual(restoreOf({ scr: 'home', user: 'dana@example.com', photo: null }, ss, true), ['guests']);
  });
  t('"another email or a new code" keeps the email typed before', () => {
    assert.ok(cut('async function join(){', '\n').includes('S.mail=v;'), 'join() remembers the typed email');
    assert.ok(cut('<label class="v2-fld" for="em">', '</label>').includes('value="${esc(S.mail||\'\')}"'), 'the email box shows it again (only what was typed in this visit)');
    const S = { user: 'a@b.co', mail: 'a@b.co', verify: 'a@b.co', phone: '050', name: 'דנה' };
    new Function('S', 'dropTicket', 'dropEv', 'dropSent', 'stash', 'go', line(/function notMe\(\)\{.*\n/) + '\nnotMe();')(S, () => { S.user = null; }, () => {}, () => {}, () => {}, () => {});
    assert.equal(S.user || S.mail || '', '', '"לא אתם?" leaves the email box empty for the next person'); assert.equal(S.verify, null);
  });
}

// ---- UX round 50: the camera closes with no photo: once, a line names the gallery and the sample place ----
{
  const src = line(/function camCancel\(\)\{.*\n/);
  const run = (S, DESK) => { const said = []; const f = new Function('S', 'DESK', 'toast', src + '\nreturn camCancel;')(S, DESK, m => said.push(m)); return { f, said }; };
  t('a camera closed with no photo names the gallery and the sample place, once', () => {
    const S = { scr: 'photo' }, r = run(S, false); r.f(); r.f();
    assert.equal(r.said.length, 1, 'said once'); assert.ok(/גלריה/.test(r.said[0]) && /לדוגמה/.test(r.said[0]), r.said[0]);
  });
  t('a computer, or another screen, gets no line', () => {
    const a = run({ scr: 'photo' }, true); a.f(); assert.deepEqual(a.said, []);
    const b = run({ scr: 'guests' }, false); b.f(); assert.deepEqual(b.said, []);
  });
  t('the camera button calls it when the camera closes with no photo', () => {
    assert.ok(/<input id="fcam"[^>]*oncancel="camCancel\(\)"/.test(html));
  });
}
// ---- UX round 51: one voice: the app speaks to the customer in the plural, and buttons start with a verb in the infinitive ----
t('no customer copy speaks to one person ("ראה אצלך", "צור הדמיה"), and no toast is missing its full stop', () => {
  const chat = fs.readFileSync(__dirname + '/../chat/chat.js', 'utf8'), all = html + chat;
  const one = /(?:^|[\s>'"`(])(ראה|צור|לחץ|בחר|הקש|גרור|שלח|סובב|צלם)\s|אצלך|שלך(?![֐-׿])/g;
  const hits = [...all.matchAll(one)].map(m => all.slice(Math.max(0, m.index - 20), m.index + 25));
  assert.deepEqual(hits, [], 'speaks to one person: ' + hits.join(' | '));
  const bare = [...all.matchAll(/toast\('([^']*[֐-׿][^']*)'(?:,'warn')?\)/g)].map(m => m[1]).filter(m => !/[.?…]\s*$/.test(m));
  assert.deepEqual(bare, [], 'toast with no full stop');
});

// ---- UX round 52: the event (not the photo) waits on this phone for 7 days ----
{
  const evSrc = cut('const EV_DAYS=', '\nfunction stashPhoto(){');
  const mk = (S, live = true, signed = true) => {
    const store = () => ({ m: {}, getItem(k) { return k in this.m ? this.m[k] : null; }, setItem(k, v) { this.m[k] = String(v); }, removeItem(k) { delete this.m[k]; } });
    const ls = store(), ss = store(), went = [], me = { on: signed };
    const api = new Function('S', 'LIVE', 'localStorage', 'go', 'render', 'CHAIRS', 'TABLES', 'clampG', 'fresh', 'today', 'esc', 'signedUp', 'sessionStorage',
      'const resetAll=()=>{BACK=null;go("reset")},clearEvent=()=>{},uuid=()=>"id-new",startFlow=()=>go("photo"),goOnSaved=()=>go("photo"),askResume=r=>{go("details");r.big?resumeEvent(1):evsResume(r.i,1)};\n' + evSrc + '\nreturn {saveEv,dropEv,loadEv,resumeEvent,newEvent,evsResume,evsRemove,evsLoad,evLine,get BACK(){return BACK},set BACK(v){BACK=v}};')(
      S, live, ls, x => went.push(x), () => went.push('render'), ['c1', 'c2'], ['t1'], n => Math.min(100, Math.max(10, n)), () => ({ chair: 'c1', table: 't1' }), () => '2027-01-10', x => String(x), () => me.on, ss);
    return { api, ls, ss, went, me };
  };
  const ev = () => ({ advised: true, made: true, guests: 40, date: '2027-03-20', style: 'עסקי נקי', pick: { chair: 'c2', table: 't1' }, event: { kind: 'company' }, add: { cloth: true },
    addr: 'הרצל 1, חיפה', phone: '050', name: 'דנה', mail: 'a@b.co', photo: 'blob:x', job: 'j1', vid: 'v1' });
  t('the event is kept on the phone without the photo, the address or the contact details', () => {
    const { api, ls } = mk(ev()); api.saveEv(); const v = JSON.parse(ls.m.ks_ev);
    assert.equal(v.o.guests, 40); assert.equal(v.o.style, 'עסקי נקי'); assert.deepEqual(v.o.add, { cloth: true });
    for (const k of ['addr', 'phone', 'name', 'mail', 'photo', 'job', 'vid', 'made']) assert.ok(!(k in v.o), 'not kept: ' + k);
  });
  t('nothing is kept in the demo, before the event has answers, or once it was sent', () => {
    let r = mk(ev(), false); r.api.saveEv(); assert.ok(!r.ls.m.ks_ev, 'demo');
    r = mk({ guests: 30 }); r.api.saveEv(); assert.ok(!r.ls.m.ks_ev, 'no answers yet');
    r = mk({ ...ev(), order: { no: 1 } }); r.api.saveEv(); assert.ok(!r.ls.m.ks_ev, 'sent');
  });
  t('a kept event comes back for 7 days, and after that it is forgotten', () => {
    const { api, ls } = mk(ev()); api.saveEv(); const t0 = JSON.parse(ls.m.ks_ev).t;
    assert.equal(api.loadEv(t0 + 6.9 * 864e5).guests, 40);
    assert.equal(api.loadEv(t0 + 7.1 * 864e5), null); assert.ok(!ls.m.ks_ev, 'removed from the phone');
  });
  t('"continue the event" puts the answers back and asks for the photo; a passed date is dropped', () => {
    const S = { guests: 30, pick: { chair: 'c1', table: 't1' } }, { api, went } = mk(S);
    api.BACK = { ...ev(), date: '2027-01-01', addr: undefined }; api.resumeEvent();
    assert.deepEqual(went, ['details', 'photo'], 'mail and phone first (Noam 29.12), then the photo'); assert.equal(S.guests, 40); assert.equal(S.advised, true); assert.deepEqual(S.pick, { chair: 'c2', table: 't1' });
    assert.equal(S.date, '', 'the date passed since'); assert.equal(api.BACK, null);
  });
  t('"start a new event" puts the kept event aside on this phone and starts clean (UX 28.12: "ולא לשנות את הקיים")', () => {
    const { api, ls, went } = mk(ev()); api.saveEv(); api.BACK = api.loadEv(Date.now()); api.newEvent();
    assert.ok(!ls.m.ks_ev, 'no longer the event in progress'); assert.equal(api.BACK, null);
    const kept = JSON.parse(ls.m.ks_evs); assert.equal(kept.length, 1); assert.equal(kept[0].o.guests, 40); assert.equal(kept[0].o.style, 'עסקי נקי');
    for (const k of ['addr', 'phone', 'mail', 'photo', 'job', 'vid']) assert.ok(!(k in kept[0].o), 'not kept: ' + k);
    assert.deepEqual(went, ['reset', 'photo'], 'the new event starts on the photo');
  });
  t('the back arrow to the opening screen in the middle of an event offers that event, same screen and photo kept (UX 28.12)', () => {
    const S = { ...ev(), scr: 'result' }, r = mk(S);
    const v = new Function('S', 'LIVE', 'EV_KEEP', 'evOf', line(/function evLive\(from\)\{.*\}/) + '\nreturn evLive("result");')(S, true, ['guests', 'advised'], o => ({ guests: o.guests, advised: o.advised }));
    assert.deepEqual(v, { guests: 40, advised: true, live: 'result', pic: true });
    r.api.BACK = v; r.api.resumeEvent(); assert.deepEqual(r.went, ['result'], 'back to the list, nothing reset');
    assert.equal(new Function('S', 'LIVE', 'evOf', line(/function evLive\(from\)\{.*\}/) + '\nreturn evLive("guests");')({ guests: 30 }, true, o => o), null, 'nothing started: the usual opening screen');
    assert.ok(cut('function go(s){', '\n').includes("if(s==='home'&&S.scr&&S.scr!=='home'&&!BACK&&typeof evLive==='function')BACK=evLive("));
  });
  t('a saved event comes back with one tap, and the one in progress is put aside in its place; three at most', () => {
    const S = { guests: 30, pick: { chair: 'c1', table: 't1' } }, r = mk(S);
    r.ls.m.ks_evs = JSON.stringify([{ t: Date.now(), o: { guests: 80, advised: true, pick: { chair: 'c2', table: 't1' } } }]);
    r.api.BACK = { guests: 50, advised: true }; r.api.evsResume(0);
    assert.equal(S.guests, 80); assert.deepEqual(r.went, ['details', 'photo'], 'mail and phone first, then the photo');
    const kept = JSON.parse(r.ls.m.ks_evs); assert.deepEqual(kept.map(v => v.o.guests), [50], 'the other one waits in the list');
    r.ls.m.ks_evs = JSON.stringify([1, 2, 3, 4].map(g => ({ t: Date.now(), o: { guests: g, advised: true } }))); assert.equal(r.api.evsLoad().length, 3);
    r.ls.m.ks_evs = JSON.stringify([{ t: Date.now() - 8 * 864e5, o: { guests: 9, advised: true } }]); assert.equal(r.api.evsLoad().length, 0, 'gone after 7 days');
    r.api.evsRemove(0); r.me.on = false; assert.equal(r.api.evsLoad().length, 0, 'before sign-up the list is in this tab only');
    assert.ok(line(/function notMe\(\)\{.*\n/).includes("typeof evsDrop==='function'&&evsDrop();"), '"לא אתם?" forgets the list too');
  });
  t('the home screen offers the kept event in plain words, with a way to start a new one', () => {
    const { api } = mk({});
    assert.equal(api.evLine({ guests: 40, date: '2027-03-20' }), 'האירוע שלכם ל־40 אורחים, ב־20.3 שמור במכשיר הזה.');
    assert.equal(api.evLine({ guests: 40, date: '2026-12-01' }), 'האירוע שלכם ל־40 אורחים שמור במכשיר הזה.', 'a passed date is not shown');
    const home = cut('home:()=>', ',\njoin:');
    assert.ok(home.includes('onclick="resumeEvent()">${typeof resumeLabel===\'function\'?resumeLabel():\'להמשיך באירוע שלכם\'}</button>') && home.includes('onclick="newEvent()">להתחיל אירוע חדש</button>'));
    assert.ok(home.includes("${BACK.pic?'':'התמונה לא נשמרת במכשיר, אז נבקש אותה שוב. '}"), 'the photo line only when the photo is not kept (another day)');
  });
  t('after "לא אתם?" (no sign-up any more) the event is not written back, until the next person signs up', () => {
    let r = mk({ ...ev(), meOff: true }, true, false); r.api.saveEv(); assert.ok(!r.ls.m.ks_ev, 'nothing kept after "לא אתם?" until a sign-up');
    r = mk(ev(), true, false); r.api.saveEv(); assert.ok(r.ss.m.ks_ev && !r.ls.m.ks_ev, 'a visitor who answered the questions before sign-up keeps the event too, in this tab only (UX 27.12 night; code: a shared phone)');
    const S = ev(); r = mk(S); r.api.saveEv(); assert.ok(r.ls.m.ks_ev);
    let signed = true; const ls = r.ls;
    const api = new Function('S', 'LIVE', 'localStorage', 'go', 'render', 'CHAIRS', 'TABLES', 'clampG', 'fresh', 'today', 'esc', 'signedUp', 'sessionStorage', 'stashPhoto',
      evSrc + '\n' + cut('var KEEP=', '\n// UX round 49') + '\nfunction dropTicket(){signedUp.off()}\n' + line(/function notMe\(\)\{.*\n/) + '\nreturn {notMe};')(
      S, true, ls, () => {}, () => {}, ['c1', 'c2'], ['t1'], n => n, () => ({}), () => '2027-01-10', x => String(x), Object.assign(() => signed, { off() { signed = false; } }), { setItem() {}, getItem() { return null; }, removeItem() {} }, () => {});
    S.scr = 'checkout'; api.notMe();
    assert.ok(!ls.m.ks_ev, 'the real stash() after notMe() keeps nothing');
  });
  t('before sign-up the event stays in this tab (a refresh or a trip to the mail app keeps it); at sign-up it moves to the phone for 7 days', () => {
    const r = mk(ev(), true, false); r.api.saveEv();
    assert.ok(r.ss.m.ks_ev && !r.ls.m.ks_ev, 'tab only');
    assert.equal(r.api.loadEv(JSON.parse(r.ss.m.ks_ev).t + 1000).guests, 40, 'read back from the tab after a refresh');
    r.me.on = true; r.api.saveEv();
    assert.ok(r.ls.m.ks_ev && !r.ss.m.ks_ev, 'signed up: on the phone, and no copy left in the tab');
    r.api.dropEv(); assert.ok(!r.ls.m.ks_ev && !r.ss.m.ks_ev, 'forgotten from both');
  });
  t('while the code is on its way, the event is also on the phone for one hour; the code makes it seven days, and going back to the details or the hour passing clears it', () => {
    const S = ev(), r = mk(S, true, false); S.verify = 'a@b.co'; r.api.saveEv();
    const h = JSON.parse(r.ls.m.ks_ev); assert.equal(h.h, 1, 'on the phone, marked for one hour'); assert.ok(r.ss.m.ks_ev && !JSON.parse(r.ss.m.ks_ev).h, 'and in the tab as before');
    delete r.ss.m.ks_ev; // the in-app browser dropped the tab while the customer was in the mail app
    assert.equal(r.api.loadEv(h.t + 50 * 6e4).guests, 40, 'back within the hour: the event is offered');
    assert.equal(r.api.loadEv(h.t + 61 * 6e4), null); assert.ok(!r.ls.m.ks_ev, 'after the hour it is gone from the phone');
    S.verify = 'a@b.co'; r.api.saveEv(); S.verify = null; r.api.saveEv(); assert.ok(!r.ls.m.ks_ev && r.ss.m.ks_ev, '"לתקן את המייל": back to the tab only');
    S.verify = 'a@b.co'; r.api.saveEv(); r.me.on = true; S.verify = null; r.api.saveEv(); assert.ok(!JSON.parse(r.ls.m.ks_ev).h && !r.ss.m.ks_ev, 'code verified: the usual seven days');
    S.verify = 'a@b.co'; r.me.on = false; r.api.saveEv(); r.api.dropEv(); assert.ok(!r.ls.m.ks_ev && !r.ss.m.ks_ev, '"לא אתם?" (dropEv) clears both');
  });
  t('a signed-up returning customer gets one greeting line that also names the kept event, and "פרטיות" stays', () => {
    const fn = line(/const firstName=.*?;(?= \/\/)/), home = cut('home:()=>', ',\njoin:'), route = "const FROM={from:'',place:''};" + line(/const ROUTE=[^]*?\};/);
    const draw = (name, signed, back) => new Function('S', 'signedUp', 'BACK', 'SENT', 'evLine', 'esc', 'tu', fn + '\nreturn ({' + home + '}).home;')({ name }, () => signed, back, null, () => 'האירוע שלכם ל־40 אורחים שמור במכשיר הזה.', x => String(x), x => x)();
    const both = draw('דנה כהן', true, { guests: 40 });
    assert.equal(both.split(/class="hi[ "]/).length - 1, 1, 'one greeting line');
    assert.ok(both.includes('<p class="hi st">שמחים לראות אתכם שוב, <bdi>דנה</bdi>. האירוע שלכם ל־40 אורחים שמור במכשיר הזה.</p>'));
    assert.ok(draw('', false, { guests: 40 }).includes('<p class="hi st">האירוע שלכם ל־40 אורחים שמור במכשיר הזה.</p>'));
    assert.ok(both.includes('onclick="openPrivacy()">פרטיות</button>'), 'the privacy link is on the resume screen too');
    assert.ok(html.includes("'פרטי האירוע והתשובות בשיחה, 7 ימים, כדי שתוכלו לחזור לאירוע ביום אחר. בלי הכתובת.") && html.includes("'התמונה נשמרת רק עד שסוגרים את הלשונית, ולא נשמרת עם האירוע ל-7 ימים.'"), 'the notice says what the phone keeps and for how long');
  });
  t('the kept event is forgotten when it is sent, on "start over", and on "not you?", and offered only on the home screen', () => {
    assert.ok(cut('function resetAll(){', '\n').startsWith('function resetAll(){dropEv();'));
    assert.ok(line(/function notMe\(\)\{.*\n/).includes('dropEv();'));
    assert.ok(html.includes("dropEv();keepSent(S.order);SENT=null;go('done');"));
    assert.ok(html.includes("if(S.scr==='home'&&(BACK||(BACK=loadEv(Date.now()))||(SENT=loadSent(Date.now()))||evsLoad().length))render();"), 'a kept event comes first; only without one does the home screen recall a sent spec');
    assert.ok(html.includes('והתשובות בשיחה, 7 ימים,'), 'the privacy notice says so');
  });
}

// ---- UX round 53: "מה לא כלול" takes the customer to the piece in the list, and the demo sign-up doesn't contradict itself ----
{
  t('"להוסיף צוות הקמה" and "להוסיף מפות" add the piece and stay on the spec (UX picky pass 26.12)', () => {
    const co = cut('checkout:()=>', '\ndone:()=>');
    assert.ok(co.includes(`<button class="lnk inl" onclick="ckAdd('crew')">\${tu('להוסיף צוות הקמה')}</button>`), 'crew');
    assert.ok(co.includes(`onclick="ckAdd('cloth')">\${tu('להוסיף מפות')}</button>`), 'tablecloths');
    assert.ok(!/במסך הקודם/.test(html), 'no "the screen before"');
    assert.ok(!/function toItem\(/.test(html), 'the old jump to the list is gone (UX picky pass 26.12); what the buttons do now is in tests/ux-picky-pass.test.js');
  });
  t('the demo sign-up no longer says "nothing is saved" next to "the photo and the guest count are kept"', () => {
    assert.ok(!html.includes('ושום דבר לא נשמר') && html.includes('דמו: אין כאן הרשמה אמיתית, והפרטים לא נשלחים לשום מקום.'));
  });
  t('a table that comes with its own cloth does not list "מפות" as not included (its link would find no row)', () => {
    assert.ok(html.includes("missing=[!A.cloth&&!inSpec('textile')&&!(P[S.pick.table]||{}).cl&&'מפות',"));
    assert.ok(html.includes("ADDS.filter(id=>!(id==='cloth'&&P[p.table].cl)&&"), 'the list still hides the cloth row for that table');
  });
  t('on a computer, the live pitch next to the card says something the card does not (it repeated "האירוע שלכם, מתמונה אחת.")', () => {
    assert.ok(html.includes('<h1 class="live-only">רואים את הציוד של קיסר אצלכם, <em>עוד לפני שמזמינים.</em></h1>'));
    assert.ok(!html.includes('ואירוע שלם בציוד של קיסר'));
  });
}

// ---- UX round 39: a missing date says why the rep needs it ----
t('a missing event date says why it is needed', () => {
  assert.ok(html.includes("return fail(S.dateSoft?'בחרו יום משוער. הנציג יידע שהתאריך עוד לא סגור.':'חסר תאריך לאירוע. עוד לא סגרתם יום? בחרו יום משוער ולחצו על ״עוד לא סגרנו יום״.','date');"));
});
t('right above the send bar, the order screen says sending costs nothing and commits to nothing', () => {
  const co = cut('checkout:()=>', '\ndone:()=>');
  assert.ok(co.includes("השליחה בלי התחייבות.')}${LIVE?` ${tu('המפרט, הכתובת וההדמיה נשמרים אצל קיסר אירועים.')} <button class=\"lnk inl\" onclick=\"openPrivacy()\">${tu('פרטיות')}</button>${UID()!=='he'?` ${tu('ההודעה המלאה על הפרטיות כתובה בעברית.')}`:''}`:''}</p>\n <div class=\"bar\">"), 'the privacy line, in the chat\'s language, says the full notice is in Hebrew');
});
t('a screen with no step (privacy, unknown) hides the step bar', () => {
  const s = stepper(); s.go('photo'); assert.equal(s.go('nowhere').hidden, true);
});
t('sign-up just before sending counts as the last step', () => {
  const s = stepper(); const b = s.go('join', { back: 'checkout' }); assert.equal(b.hidden, false); assert.equal(b.attrs['aria-valuenow'], '5'); assert.equal(lit(b), 5);
});
t('the step never goes back while the customer answers the questions', () => {
  // sign-up is step 3; the event questions (the chat over the guests screen, or after it) must not drop back to 2
  const s = stepper({ chatOpen: () => true }); s.go('join'); const b = s.go('guests');
  assert.equal(b.hidden, false); assert.ok(+b.attrs['aria-valuenow'] >= 2, 'the guests screen shows a step');
});

// ---- the result screen's picture (shot('toggle') with a picture engine connected) ------------------------------
const shotSrc = cut('function shot(mode){', '\n// Find where the floor ends');
const baseImgSrc = line(/const baseImg=\(\)=>.*;\n/), panoOkSrc = line(/function panoOk\(\)\{.*\n/);
const vstepSrc = line(/const VSLOW=.*\n/) + line(/const VSTEPS=.*\n/) + line(/function vstep\(\)\{.*\n/) + line(/const LOST_MSG=.*\n/);
function result(o = {}) {
  const VZ = Object.assign({ on: true, img: '', key: '', busy: false, err: '', code: 0, id: '', fresh: 0 }, o.VZ);
  const env = { VZ, S: Object.assign({ photo: '', move: false, before: false }, o.S), PN: { busy: false, ...(o.PN || {}) }, LIVE: o.LIVE !== false, pano: o.pano !== false, CHAIN: false, CMP: o.CMP || 0, key: o.key ?? 'now', plan: o.plan || null };
  const f = new Function('env', esc + NI + 'const ANN=new Set(),tu=s=>s;' + noticeSrc +
    'let {VZ,S,PN,LIVE,CHAIN,CMP}=env;const PANO_ON=env.pano;const vizKey=()=>env.key,vizShown=()=>VZ.img&&VZ.key===vizKey(),vizDemo=()=>!LIVE&&VZ.on,slowNet=()=>false,seatPlan=()=>env.plan,sprites=()=>"",fitCss=()=>"",vstepRun=()=>{env.ran=(env.ran||0)+1};' +
    vstepSrc + baseImgSrc + panoOkSrc + shotSrc + '\nconst h=shot("toggle");env.CMP=CMP;return h;');
  const h = f(env); return { h, env };
}
const has = (h, s) => h.includes(s), btn = (h, label) => new RegExp('<button[^>]*>(?:<svg[\\s\\S]*?</svg>)?' + label + '</button>').test(h);
const PIC = { img: 'blob:x', key: 'now', id: 'v1' };

t('before a picture: the photo waits in the picture frame with one button to make the picture', () => {
  const { h } = result();
  assert.ok(has(h, '<div class="shot vz"><img src="assets/venue.jpg"'), 'the sample photo in the frame');
  assert.ok(btn(h, 'ליצור הדמיה לאירוע')); assert.ok(!has(h, 'vcmp') && !has(h, 'vpano') && !has(h, 'vwait'), 'no compare, no 360, no wait');
  assert.ok(has(result({ S: { photo: 'blob:me' } }).h, '<img src="blob:me" alt="התמונה שצילמתם של המקום">'), "the customer's own photo when there is one");
});
t('while the picture is being made, a line says what this stage is about, quiet for screen readers', () => {
  const r = result({ VZ: { busy: true, t0: Date.now(), ph: 'prep' } }); // the photo is still being made ready on the phone (design 29.12: the line follows the real step)
  assert.ok(has(r.h, '<span class="vst" aria-hidden="true">קוראים את התמונה של המקום</span>')); assert.equal(r.env.ran, 1, 'and its timer starts');
});
t('while the picture is being made: a waiting status, no button to make another, and no seating plan (25.12, Noam)', () => {
  const { h } = result({ VZ: { busy: true, t0: Date.now() } });
  assert.ok(has(h, 'class="vwait" role="status"') && has(h, 'מכינים את ההדמיה'));
  assert.ok(!btn(h, 'ליצור הדמיה לאירוע') && !has(h, 'vpano') && !has(h, 'vcmp') && !has(h, 'vizOpen'), 'nothing opens full screen while the picture is being made');
  assert.ok(!has(result({ VZ: { busy: true }, plan: {} }).h, 'תרשים הושבה'), 'no seating plan while waiting');
});
t('a finished picture: the picture, compare with the photo, save, another picture, and 360', () => {
  const { h } = result({ VZ: PIC });
  assert.ok(has(h, '<img src="blob:x" alt="הדמיה של המקום ערוך לאירוע עם הציוד שנבחר" onclick="vizOpen()">') && has(h, 'הדמיה להמחשה'), 'a tap on the picture opens it full screen');
  assert.ok(btn(h, 'הגדלה') && has(h, 'class="vzm" onclick="vizOpen()"'), 'and so does הגדלה');
  assert.ok(has(h, 'class="vcmp" role="group"') && has(h, '<img class="vph" src="assets/venue.jpg" alt="תמונה לדוגמה">'), 'compare with the sample photo');
  assert.equal((h.match(/<div class="vcmp"[^]*?<\/div>/)[0].match(/<button/g) || []).length, 2, 'two states, not a slider');
  assert.ok(has(h, 'aria-pressed="true" onclick="cmp(0)">ההדמיה'), 'the picture is the one shown first');
  assert.ok(btn(h, 'לשמור או לשתף') && btn(h, 'הדמיה נוספת'));
  assert.ok(has(h, 'class="vpano"') && has(h, 'מבט מסביב 360°'), '360 after a saved picture');
  assert.ok(has(result({ VZ: PIC, S: { photo: 'blob:me' } }).h, 'alt="התמונה שלכם"'), 'compare names the customer\'s own photo');
});
t('the demo sample picture: marked as a sample, with what it is, and no other take or 360', () => {
  const { h } = result({ VZ: { img: 'assets/demo-viz.jpg', key: 'now', id: '' }, LIVE: false });
  assert.ok(has(h, '<span class="vtag">הדמיה לדוגמה</span>') && has(h, 'בדמו ההדמיה מוכנה מראש ולא משתנה לפי הבחירות'));
  assert.ok(btn(h, 'לשמור או לשתף') && !btn(h, 'הדמיה נוספת') && !has(h, 'vpano'));
  assert.ok(!has(result({ VZ: PIC }).h, 'הדמיה לדוגמה') && !has(result({ VZ: PIC }).h, 'בדמו ההדמיה מוכנה מראש'), 'never on the live app');
});
t('360 shows only for a picture the live server stored', () => {
  assert.ok(!has(result({ VZ: { ...PIC, id: '' } }).h, 'vpano'), 'no stored picture id');
  assert.ok(!has(result({ VZ: PIC, LIVE: false }).h, 'vpano'), 'the demo');
  assert.ok(!has(result({ VZ: { ...PIC, busy: true } }).h, 'vpano'), 'not while another picture is being made');
  assert.ok(!has(result({ VZ: { ...PIC, key: 'old' } }).h, 'vpano'), 'not for a picture from before a change');
  assert.ok(has(result({ VZ: PIC, PN: { busy: true } }).h, '<button class="vpano" onclick="pano()">'), 'while a 360 view is being made the button stays live: a tap opens the waiting layer again');
});
t('the 360 view is off for now (Noam 21.12: a real 360 or none): no 360 button on a finished picture', () => {
  assert.ok(html.includes('const PANO_ON=false;'), 'the switch is off in the page');
  const { h } = result({ VZ: PIC, pano: false });
  assert.ok(!has(h, 'vpano') && !has(h, 'מבט מסביב'), 'no 360 button');
  assert.ok(btn(h, 'לשמור או לשתף') && btn(h, 'הדמיה נוספת') && has(h, 'onclick="vizOpen()"'), 'the rest of the finished picture stays: save, another one, full screen');
});
t('a picture from before a change says so and offers to update it, without compare or 360', () => {
  const { h } = result({ VZ: { ...PIC, key: 'old' } });
  assert.ok(has(h, 'ההדמיה מלפני השינוי') && btn(h, 'לעדכן את ההדמיה') && !has(h, 'vcmp'));
  // UX 28.12 (Noam took an outdated picture for the new one): the picture is dimmed and its one update button sits on it
  assert.ok(has(h, 'class="shot vz stale"') && has(h, '<div class="vold"><p>ההדמיה עוד לא כוללת את השינוי</p><button class="vb vzb go" onclick="updatePicture({from:\'button\'})">לעדכן את ההדמיה</button></div>'));
  assert.equal(h.split('>לעדכן את ההדמיה</button>').length - 1, 1, 'one update button, on the picture');
  assert.ok(!has(result({ VZ: PIC }).h, 'stale'), 'a current picture is not dimmed');
});
t('compare: the photo view adds the cmp class; a freshly arrived picture fades in and shows the picture', () => {
  assert.ok(has(result({ VZ: PIC, CMP: 1 }).h, 'class="shot vz cmp"'));
  const r = result({ VZ: { ...PIC, fresh: 1 }, CMP: 1 });
  assert.ok(has(r.h, 'class="shot vz fresh"') && !has(r.h, ' cmp"'), 'fresh, back on the picture'); assert.equal(r.env.CMP, 0);
  assert.ok(!has(result({ VZ: PIC }).h, 'fresh'), 'only once');
});
t('a picture that failed: a problem notice and "try again"', () => {
  const { h } = result({ VZ: { err: 'ההדמיה לא נוצרה הפעם. נסו שוב.', code: 500 } });
  assert.ok(has(h, 'class="notice prob"') && has(h, '<b>ההדמיה לא נוצרה</b>') && has(h, '<p>נסו שוב.</p>'));
  assert.ok(btn(h, 'לנסות שוב') && !btn(h, 'לסיום ההזמנה') && !btn(h, 'ליצור הדמיה לאירוע'));
});
t('a second failure in a row: try again, or go on without a picture', () => {
  const one = result({ VZ: { err: 'ההדמיה לא נוצרה הפעם. נסו שוב.', code: 500, fails: 1 } }).h;
  assert.ok(btn(one, 'לנסות שוב') && !btn(one, 'להמשיך בלי הדמיה'), 'after one failure only "try again"');
  const two = result({ VZ: { err: 'ההדמיה לא נוצרה הפעם. נסו שוב.', code: 500, fails: 2 } }).h;
  // UX edge screens 14.12: the second failure says so plainly, and going on without a picture becomes the main button
  assert.ok(has(two, `<button class="vb vzb go" onclick="go('checkout')">להמשיך בלי הדמיה</button><button class="vb alt" onclick="realistic()">לנסות שוב</button>`));
  assert.ok(has(two, '<b>ההדמיה לא נוצרה גם הפעם</b>') && has(two, 'ההדמיה רק להמחשה. אפשר לעבור לסיום ההזמנה בלי הדמיה, והנציג יחזור אליכם כרגיל.'));
});
t('the phone stopped waiting and the server may still finish: its own title, the same body, "try again" looks first (UX 20.12)', () => {
  const LOST = /const LOST_MSG='([^']+)'/.exec(html)[1];
  for (const fails of [1, 2, 3]) {
    const { h } = result({ VZ: { err: LOST, code: 0, fails } });
    assert.ok(has(h, '<b>ההדמיה עוד בדרך</b>') && has(h, '<p>' + LOST + '</p>') && !has(h, 'ההדמיה לא נוצרה'), 'fails ' + fails);
    assert.ok(btn(h, 'לנסות שוב') && !has(h, 'ההדמיה רק להמחשה'), 'never the "failed twice" screen');
  }
});
t('a photo the server can\'t use: another photo or go on without a picture, never "try again"', () => {
  const { h } = result({ VZ: { err: 'אי אפשר להכין הדמיה מהתמונה הזו. אם רואים בה אנשים, פנים או שלטים, נסו תמונה אחרת של המקום.', code: 422 }, plan: {} });
  assert.ok(has(h, `<button class="vb vzb go" onclick="go('photo')">תמונה אחרת</button>`) && btn(h, 'להמשיך בלי הדמיה'));
  assert.ok(!btn(h, 'לנסות שוב') && !btn(h, 'תרשים הושבה'), 'no retry that fails the same way, and two buttons only');
});
t('a photo the server can\'t use while an older picture is still shown: the same way forward, no update button and no 360', () => {
  const { h } = result({ VZ: { ...PIC, key: 'old', err: 'אי אפשר להכין הדמיה מהתמונה הזו. נסו תמונה אחרת של המקום.', code: 422 } });
  assert.ok(has(h, `<button class="vb vzb go" onclick="go('photo')">תמונה אחרת</button>`) && btn(h, 'להמשיך בלי הדמיה'));
  assert.ok(!btn(h, 'לעדכן את ההדמיה') && !btn(h, 'לנסות שוב') && !has(h, 'vpano'));
});
t('the daily picture limit: go on to the spec, no "try again", no 360', () => {
  const err = 'נגמרו ההדמיות להיום. אפשר לעבור לסיום ההזמנה בלי הדמיה, או לנסות שוב מחר.';
  for (const VZ of [{ err, code: 429 }, { ...PIC, err, code: 429 }]) {
    const { h } = result({ VZ });
    assert.ok(has(h, '<b>נגמרו ההדמיות להיום</b>') && has(h, `<button class="vb vzb go" onclick="go('checkout')">לסיום ההזמנה</button>`), VZ.img ? 'with an earlier picture' : 'with no picture');
    assert.ok(!btn(h, 'לנסות שוב') && !has(h, 'vpano'));
  }
});

// ---- the photo screen and the offline strip ------------------------------------------------------------------
const photoSrc = cut('photo:()=>`', ',\nguests:()=>').replace(/^photo:/, '');
const photoScreen = (err, desk = false, live = false) => new Function('PHOTO_ERR', 'DESK', 'LIVE', esc + NI + 'const ANN=new Set(),signedUp=()=>false;' + noticeSrc + html.match(/^function backBtn\(.*$/m)[0] + '\n' + 'return (' + photoSrc + ')();')(err, desk, live);
t('the photo screen: camera, gallery and sample; a photo that can\'t be used shows its problem and another try', () => {
  const ok = photoScreen(null); assert.ok(has(ok, 'לפתוח מצלמה') && has(ok, 'מהגלריה') && has(ok, 'מקום לדוגמה') && !has(ok, 'notice'));
  const bad = photoScreen({ t: 'לא מצאנו רצפה פנויה בתמונה', b: 'נסו לצלם מהפינה.', again: true });
  assert.ok(has(bad, 'class="notice prob" role="alert"') && has(bad, '<b>לא מצאנו רצפה פנויה בתמונה</b>') && btn(bad, 'לנסות תמונה אחרת'));
  assert.ok(!btn(photoScreen({ t: 'התמונה לא נפתחה', b: 'x' }), 'לנסות תמונה אחרת'), 'another try only where it helps');
});
t('the photo screen says when the photo leaves the phone (UX round 64)', () => {
  assert.ok(has(photoScreen(null, false, true), 'התמונה נשארת רק במכשיר הזה עד שתמסרו מייל וטלפון.'));
  assert.ok(has(photoScreen(null), 'בדמו התמונה לא יוצאת מהמכשיר הזה.'));
  assert.ok(has(photoScreen(null), '<div class="ptip"><img src="assets/venue-thumb.webp"') && has(photoScreen(null), 'כל השטח, מרחוק ומהפינה, בלי אנשים.'), 'a small example of a good photo before the camera opens (UX 25.12)');
});
t('on a computer with no camera the photo screen says pick a photo, with one button and no second gallery link', () => {
  const d = photoScreen(null, true);
  assert.ok(has(d, '<b>לבחור תמונה</b>') && has(d, 'בחרו תמונה של המקום') && !has(d, 'לפתוח מצלמה') && !has(d, 'מהגלריה') && has(d, 'מקום לדוגמה'));
  const bad = photoScreen({ t: 'לא מצאנו רצפה פנויה בתמונה', b: 'x', again: true }, true);
  assert.ok(has(bad, `$('fcam').click()`), 'another try opens the one picker that is on the page');
  assert.ok(has(photoScreen({ t: 'לא מצאנו רצפה פנויה בתמונה', b: 'x', again: true }), `$('fgal').click()`), 'the phone keeps the gallery for another try');
});
t('the offline strip shows while the connection is gone and hides when it is back', () => {
  const b = { hidden: true, lastChild: { textContent: '' } }, offbar = new Function('$', 'tu', 'setTimeout', line(/const offbar=on=>\{.*?\};/) + 'return offbar;')(() => b, (s) => 'T:' + s, (f) => f()); // the words go in a moment after the strip shows, so a screen reader hears them
  offbar(false); assert.equal(b.hidden, false); assert.equal(b.lastChild.textContent, 'T:אין חיבור כרגע. כל מה שבחרתם שמור, ונמשיך כשהחיבור יחזור.', 'the strip speaks the screens\' language'); offbar(true); assert.equal(b.hidden, true);
  assert.ok(/<div[^>]*id="offbar"[^>]*hidden/.test(html), 'hidden when the page opens');
});
// ---- fans, heaters and bins on the list screen (UX round 24): on/off like an umbrella --------------------------
const engSrc = cut('const ENG_X=', '\nconst ITEM_PRICES');
function engList(o = {}) {
  const S = { pick: { x: Object.assign({}, o.x) }, advice: '' }, lines = o.lines || [];
  const CaesarEngine = { catalog: { fan: { name: 'מאוורר', img: 'https://caesarevents.com/f.jpg' }, heater: { name: 'פטריית חימום', img: 'https://caesarevents.com/h.png' }, bin: { name: 'פח אשפה דקורטיבי מעץ', img: '' } } };
  const env = { S, ENG_OK: o.ok !== false, engOut: () => ({ lines: lines.filter(l => S.pick.x[l.id] !== false) }), unitQty: (id, q) => q + ' יחידות', closeSheet() {}, describe: () => '', keep() { env.kept++; }, kept: 0, just: [], justRow(id) { env.just.push(id); } };
  env.engQ = id => { const l = env.engOut().lines.find(l => l.id === id); return l ? l.qty : 0; };
  const f = new Function('env', 'CaesarEngine', esc + 'const CaesarSpec={forCustomer:r=>r},window={CaesarEngine,CaesarSpec};const {S,ENG_OK,engOut,engQ,unitQty,closeSheet,describe,keep,justRow}=env;const tu=s=>s,uiLn=()=>\'\',uiAct=(v,n)=>v+\' \'+n,tuh=s=>esc(s),heNm=()=>\'\',heL=()=>\'\';' + engSrc + '\nreturn {ENG_X,engShow,engToggle,engRow};');
  return Object.assign(f(env, CaesarEngine), { S, env });
}
const FAN = { id: 'fan', qty: 3, origin: 'auto', reason: 'מאוורר לכל 10 אורחים' };
t('a fan the engine added shows on the list, on, with "הוספנו" and a button to take it off', () => {
  const e = engList({ lines: [FAN] }); assert.ok(e.engShow('fan')); const h = e.engRow('fan');
  assert.ok(has(h, 'class="it on"') && has(h, '<b>מאוורר</b>') && has(h, 'הוספנו') && has(h, 'aria-label="להסיר מאוורר"') && has(h, '✓'), h);
  assert.ok(has(h, '3 יחידות') && has(h, 'מאוורר לכל 10 אורחים') && has(h, 'src="https://caesarevents.com/f.jpg"'));
  assert.ok(!e.engShow('heater') && !e.engShow('bin'), 'what the engine does not list stays off the screen');
});
t('taking a fan off sends it to the engine as "off", and the row stays so it can be put back', () => {
  const e = engList({ lines: [FAN] }); e.engToggle('fan');
  assert.equal(e.S.pick.x.fan, false); assert.equal(e.env.kept, 1); assert.deepEqual(e.env.just, ['fan'], 'the changed row is marked for its animation');
  assert.ok(has(e.engRow('fan'), 'data-id="fan"'), 'the row carries its id');
  assert.ok(e.engShow('fan'), 'still on the screen'); const h = e.engRow('fan');
  assert.ok(has(h, 'class="it"') && has(h, 'aria-label="להוסיף מאוורר"') && has(h, '+') && has(h, 'הוצאתם מהרשימה') && !has(h, 'הוספנו'), h);
});
t('putting a fan back hands it to the engine again, with the engine\'s own number', () => {
  const e = engList({ lines: [FAN], x: { fan: false } }); e.engToggle('fan');
  assert.ok(!('fan' in e.S.pick.x), 'no "want": the engine adds it by its own rule, not as one more piece'); assert.ok(has(e.engRow('fan'), '3 יחידות'));
});
t('a picked heater shows without "הוספנו", and nothing shows before the engine is ready', () => {
  const e = engList({ lines: [{ id: 'heater', qty: 1, origin: 'picked', reason: 'בחרתם' }] }); const h = e.engRow('heater');
  assert.ok(has(h, 'class="it on"') && !has(h, 'הוספנו') && !has(h, 'יחידות'), h);
  assert.ok(!engList({ ok: false, lines: [FAN] }).engShow('fan'));
});
t('the list screen puts fans, heaters and bins with the add-ons, and the "עוד N פריטים" line does not count them twice', () => {
  assert.ok(has(html, "...ENG_X.filter(engShow)") && has(html, "ENG_X.includes(id)?engRow(id):row(id)"));
  assert.ok(has(cut('function specCount(){', '\nfunction downloadSpec'), 'for(const id of ENG_X)if(engQ(id)>0)shown.add(id);'));
});

t('the drinks bar card does not say "one serving station" next to a count of 3 (UX round 26)', () => {
  const d = line(/Object\.defineProperties\(P\.bar,.*?\n/);
  assert.ok(!has(d, 'עמדת הגשה אחת') && has(d, 'עמדת הגשה'), d);
});

// ---- hooks for the design team (UX round 35): error toasts, the changed row, pictures that finished loading ----
t('error toasts carry "warn" so they look different from "done"; a warn toast does not follow the customer to the next screen', () => {
  const chat = fs.readFileSync(__dirname + '/../chat/chat.js', 'utf8'), all = html + chat;
  for (const m of ['אין חיבור לאינטרנט כרגע', 'הקוד שקיבלתם במייל הוא 6 ספרות', 'המייל לא נראה שלם', 'מספר הטלפון לא נראה שלם', 'כתבו מייל, כדי', 'כתבו טלפון, כדי', 'המקום הזה תפוס', 'התצוגה בתלת־ממד לא נטענה', 'המצלמה לא נפתחה', 'לא הצלחנו לשמור את ההדמיה', 'החיבור איטי', 'נגמרו ההדמיות להיום', 'כתבו מספר אורחים, בין']) {
    let i = all.indexOf(m); assert.ok(i > 0, m);
    while (i > 0) { const call = all.slice(all.lastIndexOf('toast(', i), all.indexOf(';', i)); assert.ok(call.includes(",'warn')"), 'warn on: ' + call.slice(0, 120)); i = all.indexOf(m, i + 1); }
  }
  assert.ok(has(html, "toast(tu(VZ.err),'warn')"));
  assert.equal(html.split("toast(tu(PHOTO_ERR.t)+'. '+tu(PHOTO_ERR.b),'warn')").length - 1, 2, 'a photo that did not open (and the iPhone-format one) is a warn toast in its two translated parts (viz 24.12)');
  for (const m of ['חזרנו לסידור המקורי', 'החיבור חזר, אפשר להמשיך.', 'עדכנו ל-']) { const i = html.indexOf(m); assert.ok(!html.slice(i, html.indexOf(';', i)).includes("'warn'"), 'not an error: ' + m); }
  assert.ok(has(cut('function go(s){', '\n'), "!['on','off'].includes($('toast').dataset.k)"), 'go() hides a warn toast');
});
t('a + or ✓ tap marks the changed row with .just for one animation, and every list row carries data-id', () => {
  assert.ok(has(cut('function choose(id){', '\n}\n'), 'justRow(id);'));
  const f = new Function('document', 'setTimeout', cut('function justRow(id){', '\n') + '\nreturn justRow;');
  const cls = new Set(), ls = {}, row = { classList: { add: c => cls.add(c), remove: c => cls.delete(c) }, addEventListener: (k, fn) => { ls[k] = fn; } };
  let asked = ''; const justRow = f({ querySelector: q => { asked = q; return row; } }, () => {});
  justRow('umb'); assert.equal(asked, '.it[data-id="umb"]'); assert.ok(cls.has('just')); ls.animationend(); assert.ok(!cls.has('just'), 'removed when the animation ends');
  f({ querySelector: () => null }, () => {})('x');
  assert.ok(has(html, `<div class="it\${sel?' on':''}" data-id="\${id}"><button class="itm"`));
});
t('a product picture in the list gets .ld once it loads or fails, from one listener set before the first draw', () => {
  const i = html.indexOf("document.addEventListener('load',ld,true)"), r = html.indexOf('render();');
  assert.ok(i > 0 && i < html.indexOf('function render(){') && has(html, "document.addEventListener('error',ld,true)"));
  const src = html.slice(html.lastIndexOf('if(typeof document', i), html.indexOf('}', html.indexOf("'error',ld,true)")) + 1);
  const h = {}; new Function('document', src)({ addEventListener: (k, fn) => { h[k] = fn; } });
  const img = (inList) => { const c = new Set(); return { tagName: 'IMG', closest: () => inList ? {} : null, classList: { add: x => c.add(x) }, c }; };
  const a = img(true), b = img(false); h.load({ target: a }); h.error({ target: b }); assert.ok(a.c.has('ld') && !b.c.has('ld'));
});
t('a redraw marks a picture that loaded before with .ld at once, so the list does not blink on every tap', () => {
  const i = html.indexOf("document.addEventListener('load',ld,true)");
  const src = html.slice(html.lastIndexOf('if(typeof document', i), html.indexOf('}', html.indexOf("'error',ld,true)")) + 1);
  const h = {}; const LD = new Function('document', src + '\nreturn LD;')({ addEventListener: (k, fn) => { h[k] = fn; } });
  const c = new Set(); h.load({ target: { tagName: 'IMG', src: 'https://x/a.webp', closest: () => ({}), classList: { add: x => c.add(x) } } });
  assert.ok(LD.has('https://x/a.webp'), 'a loaded picture is remembered');
  assert.ok(has(cut('function render(){', '\nfunction '), "querySelectorAll('.itm img,.row img').forEach(i=>{if(LD.has(i.src))i.classList.add('ld')})"), 'render() marks it again right after drawing');
});

// ---- the phone's back button (UX round 33) -----------------------------------------------------------------
// Back once left the site from any screen, losing the photo and the answers. Now it steps back one screen, closes an open sheet first,
// and only on the home screen lets the browser leave.
const backSrc = cut('const BACK_TO=', '\nfunction render(){');
function backer(scr, o = {}) {
  const log = [], hist = { state: null, pushes: 0, pushState(st) { this.state = st; this.pushes++; } };
  const S = { scr, busy: !!o.busy }, sheet = { open: !!o.sheet };
  const lay = o.layer ? { id: o.layer, remove() { log.push('remove ' + this.id); lay.gone = true; } } : null;
  const $ = id => id === 'sheet' ? { classList: { contains: c => c === 'open' && sheet.open } } : lay && !lay.gone && id === lay.id ? lay : null;
  const CH = { done: o.done || null, busy: !!o.chatBusy };
  const f = new Function('S', '$', 'history', 'CH', 'chatOpen', 'chatGoOn', 'closeSheet', 'joinBack', 'go', 'addEventListener',
    backSrc.replace(/^const BACK_TO=/, 'var BACK_TO=') + '\nreturn {stepBack, backGuard};');
  const api = f(S, $, hist, CH, () => sheet.open, () => log.push('goOn'), () => { sheet.open = false; log.push('close'); }, () => log.push('joinBack'), s => { S.scr = s; log.push('go ' + s); }, () => {});
  return { S, hist, log, back() { hist.state = null; api.stepBack(); return log; } };
}
t('back steps one screen back and keeps the guard entry, except into the home screen', () => {
  let b = backer('guests'); assert.deepEqual(b.back(), ['go photo']); assert.equal(b.hist.pushes, 1);
  b = backer('result'); assert.deepEqual(b.back(), ['go guests']);
  b = backer('checkout'); assert.deepEqual(b.back(), ['go result']);
  b = backer('photo'); assert.deepEqual(b.back(), ['go home']); assert.equal(b.hist.pushes, 0, 'into home: no guard, so the next back leaves');
});
t('back closes an open sheet first, and a finished chat goes on to the event', () => {
  let b = backer('guests', { sheet: true }); assert.deepEqual(b.back(), ['close']); assert.equal(b.S.scr, 'guests');
  b = backer('guests', { sheet: true, done: ['x'] }); assert.deepEqual(b.back(), ['goOn']);
  b = backer('guests', { sheet: true, chatBusy: true }); assert.deepEqual(b.back(), [], 'a chat still thinking is not cut off');
});
t('back on sign-up uses its own way back; the scan and home stay put; the sent screen starts over on home', () => {
  assert.deepEqual(backer('join').back(), ['joinBack']);
  { const b = backer('scan'); assert.deepEqual(b.back(), []); assert.equal(b.hist.pushes, 1, 'scan keeps the guard'); }
  { const b = backer('done'); assert.deepEqual(b.back(), ['go home']); assert.equal(b.hist.pushes, 0, 'sent: no guard, so the next back leaves instead of trapping the customer'); }
  assert.deepEqual(backer('done', { sheet: true }).back(), ['close'], 'an open sheet on the sent screen (FAQ) closes first');
  const h = backer('home'); assert.deepEqual(h.back(), []); assert.equal(h.hist.pushes, 0);
  assert.deepEqual(backer('result', { busy: true }).back(), []);
});
t('back closes a full-screen layer (picture, 360 view) first and stays on the same screen', () => {
  for (const id of ['vzv', 'pano']) { const b = backer('result', { layer: id, sheet: true }); assert.deepEqual(b.back(), ['remove ' + id], id); assert.equal(b.S.scr, 'result', id); assert.equal(b.hist.pushes, 1, id + ' keeps the guard'); }
  assert.ok(/lay\.id==='vzv'&&typeof vizClose==='function'\)vizClose\(\);else if\(lay\.id==='pano'&&typeof panoClose==='function'\)panoClose\(\)/.test(backSrc), 'uses the viz close functions when they exist');
});
t('every screen change past home puts the guard in place, and the photo and guests screens have a visible way back', () => {
  assert.ok(/function go\(s\)\{[^\n]*if\(s!=='home'\)backGuard\(\)/.test(html));
  assert.ok(cut('photo:()=>', '\nguests:()=>').includes("${backBtn('חזרה למסך הפתיחה',\"go('home')\")}"), 'the photo screen goes back with the round button at the top (UX rule 26.12)');
  assert.equal((cut('function qsPage(){', '\nfunction openSkip').match(/onclick="go\('photo'\)">תמונה אחרת</g) || []).length, 2, 'the conversation page, before and after the chat');
});

t('the list screen send bar says what the number counts: "11 פריטים ברשימה", with the full purpose for a screen reader', () => {
  const r = cut('result:()=>', '\ncheckout:()=>');
  assert.ok(!/<span class="t">לשליחה לנציג</.test(r));
  // Noam 28.12: the bar's main label is "לסיום ההזמנה"; the count sits small under it and is read after it
  assert.ok(/k===1\?'פריט ברשימה':'פריטים ברשימה'/.test(r) && r.includes("const c=(UID()==='ar'&&k===2?'':k+' ')+w;") && r.includes(`aria-label="\${tu('לסיום ההזמנה')}\${UID()==='ar'?'،':','} \${c}"`));
});

// ---- UX round 36: a returning customer is greeted by first name ------------------------------------------------
t('the home screen greets a signed-up customer by first name, and only a real-looking name', () => {
  const fn = line(/const firstName=.*?;(?= \/\/)/), home = cut('home:()=>', ',\njoin:'), route = "const FROM={from:'',place:''};" + line(/const ROUTE=[^]*?\};/);
  const mk = (name, signed) => new Function('S', 'signedUp', 'BACK', 'SENT', 'location', 'tu', esc + fn + route + '\nreturn ({' + home + '}).home;')({ name }, () => signed, null, null, { search: '' }, x => x)();
  assert.ok(mk('דנה כהן', true).includes('<p class="hi">שמחים לראות אתכם שוב, <bdi>דנה</bdi>.</p>'), 'first name only');
  assert.ok(!mk('דנה', false).includes('שמחים לראות'), 'not before sign-up');
  assert.ok(!mk('a@b.co', true).includes('שמחים לראות') && !mk('', true).includes('שמחים לראות'), 'no greeting without a real name');
  assert.ok(/<h2>\$\{tu\(firstName\(\)\?`תודה \$\{esc\(firstName\(\)\)\}, המפרט נשלח`:'המפרט נשלח'\)\}<\/h2>/.test(html), 'the end screen thanks them by name');
});
// ---- UX round 37: the demo's end screen doesn't claim a request number, and says once that nothing was sent ----
t('end screen: a real order shows its number; the demo says once that nothing was sent', () => {
  const done = cut('done:()=>', '\n};');
  assert.ok(done.includes("${o.saved?tu('בקשה '+esc(o.no)):tu('דמו: ככה נראה המסך אחרי השליחה. המפרט לא נשלח לאף אחד.')}"), 'number only for a saved order');
  assert.ok(done.includes('${o.saved?`<p class="cap"'), 'the rep line shows only for a saved order');
  assert.equal(done.split('לא נשלח לאף אחד').length, 2, 'the demo says it once');
});
t('the 3D button shows it is loading with aria-busy, not disabled, and ignores a second tap', () => {
  const f = cut('async function open3d(id){', '\n}\n');
  assert.ok(/btn\.getAttribute\('aria-busy'\)==='true'\)return;btn\.setAttribute\('aria-busy','true'\)/.test(f) && /catch\(e\)\{btn\.removeAttribute\('aria-busy'\)/.test(f) && !/btn\.disabled/.test(f));
});
// ---- UX round 38: the home screen is in the page itself, so a slow connection never shows an empty screen ----
t('the page carries the home screen as plain HTML, the same as the one render() draws', () => {
  const fn = line(/const firstName=.*?;(?= \/\/)/), home = cut('home:()=>', ',\njoin:'), route = "const FROM={from:'',place:''};" + line(/const ROUTE=[^]*?\};/);
  const drawn = new Function('S', 'signedUp', 'BACK', 'SENT', 'location', esc + fn + route + '\nreturn ({' + home + '}).home;')({ name: '' }, () => false, null, null, { search: '' })();
  const m = html.match(/<main class="scr" id="scr"><!--[^]*?-->([^]*?)<\/main>/);
  assert.ok(m, 'the main screen has the home screen in it');
  assert.equal(m[1], drawn, 'the plain HTML matches what render() draws; change both together');
  assert.ok(html.includes('<div class="phone home">'), 'the frame starts in its home look, as render() sets it');
});
t('a tap on the plain home screen before the scripts are in is kept, shown, and carried out once the app is ready', () => {
  const src = html.match(/<\/main>\n    <script>([^<]*)<\/script>/)[1];
  const b = { a: {}, setAttribute(k, v) { this.a[k] = v }, textContent: 'בואו נתחיל' };
  const r = new Function('document', src + '\nstartFlow();return {EARLY,b:arguments[0].b};')({ querySelector: q => q === '#scr .cta' ? b : null, b });
  assert.equal(r.EARLY, 'start', 'the tap is kept (release 11: the brown button starts with sign-up)');
  assert.equal(b.a['aria-busy'], 'true', 'the button says it is busy');
  assert.equal(b.textContent, 'רגע, טוענים…', 'and shows it is loading');
  assert.ok(html.includes("render();checkTicket();if(S.scr==='home'){if(EARLY==='start'||EARLY==='photo')startFlow();else if(EARLY==='privacy')openPrivacy()}"), 'the app goes on from the tap');
});
t('the warm-up state is declared before the boot code can call go() (an early tap on a slow phone)', () => {
  const d = html.indexOf('const warm=[];let warmed=false;'), boot = html.indexOf('\nrender();checkTicket();');
  assert.ok(d > 0 && boot > 0, 'both are in index.html');
  assert.ok(d < boot, 'warm and warmed are declared above the boot render, or go() before it throws');
});

// ---- the engine's date (13.12): the order's date, else one typed in the chat, but never one the customer said was wrong ----
t('engDate skips a chat date the customer called wrong (date_off)', () => {
  const src = line(/const engDate=.*?;\n/);
  const engDate = (S) => new Function('S', 'window', 'CaesarSpec', 'today', src + 'return engDate();')(S, { CaesarSpec: 1 }, { dateFromAnswers: a => a.length ? '2030-12-20' : '' }, () => '2026-12-13');
  const ans = [{ q: 'סוג', a: 'בר מצווה ב-20 בדצמבר 2030' }];
  assert.equal(engDate({ date: '', event: { answers: ans } }), '2030-12-20', 'a date in the answers is read');
  assert.equal(engDate({ date: '', event: { answers: ans, date_off: true } }), '', 'not one the customer said was wrong: the list follows their season word');
  assert.equal(engDate({ date: '2031-07-03', event: { answers: ans, date_off: true } }), '2031-07-03', 'the order screen\'s date still counts');
});

// ---- which optional extras the list offers for the event (rules.json extra_fit) ----------------------------
{
  const rules = JSON.parse(fs.readFileSync(__dirname + '/../engine/rules.json', 'utf8'));
  const src = cut('const eventFits=', '\nconst qtyOf=');
  const fitsFor = (event, o = {}) => new Function('S', 'window', 'CaesarEngine', 'plan', src + '\nreturn eventFits;')({ event, note: o.note || '' }, { CaesarEngine: { rules } }, { rules }, () => o.place ? { place: o.place } : null);
  const ans = a => [{ q: 'איפה?', a }];
  t('a pool lounger is not offered at a bar mitzvah, a brit, a memorial or a shiva, even outdoors by a pool (UX review 13.12)', () => {
    assert.equal(fitsFor({ kind: 'mitzvah', setting: 'outdoor', answers: ans('בחצר ליד הבריכה') })('bed'), false);
    assert.equal(fitsFor({ kind: 'brit', setting: 'outdoor', answers: ans('בריכה') })('bed'), false);
    for (const kind_text of ['אזכרה', 'ערב שבעה', 'יום השנה לפטירת סבא', 'memorial']) assert.equal(fitsFor({ kind: 'other', kind_text, setting: 'outdoor', answers: ans('בחצר עם בריכה') })('bed'), false, kind_text);
    assert.equal(fitsFor({ kind: 'other', kind_text: 'מסיבת בריכה', setting: 'outdoor', answers: ans('בחצר עם בריכה') })('bed'), true, 'a pool party still gets it');
  });
  t('a pool lounger shows outdoors by a pool the customer named or the photo shows, and not without one', () => {
    assert.equal(fitsFor({ kind: 'birthday', setting: 'outdoor', answers: ans('בגינה ליד הבריכה') })('bed'), true);
    assert.equal(fitsFor({ kind: 'company', setting: 'both' }, { place: 'חצר עם בריכה' })('bed'), true, 'the photo shows a pool');
    assert.equal(fitsFor({ kind: 'birthday', setting: 'outdoor', answers: ans('בגינה') })('bed'), false, 'no pool');
    assert.equal(fitsFor({ kind: 'birthday', setting: 'outdoor' }, { place: 'מדשאה רחבה מול גדר חיה' })('bed'), false, 'the sample venue has no pool');
    assert.equal(fitsFor({ kind: 'birthday', setting: 'indoor', answers: ans('בריכה מקורה') })('bed'), false, 'indoors');
    assert.equal(fitsFor({ kind: 'birthday', setting: '', answers: ans('בריכה') })('bed'), false, 'setting not known: kept off');
  });
  t('a sun umbrella is not offered indoors, but shows outdoors and when the setting is not known', () => {
    assert.equal(fitsFor({ kind: 'family', setting: 'indoor' })('umb'), false);
    for (const setting of ['outdoor', 'both', '', undefined]) assert.equal(fitsFor({ kind: 'family', setting })('umb'), true, String(setting));
  });
  t('every other extra is offered for every event, and a piece the customer or the engine chose always stays in the list', () => {
    for (const id of ['sofa', 'bar', 'hibar', 'sofam', 'arm', 'coffee', 'pouf', 'counter', 'cloth', 'dish', 'crew']) assert.equal(fitsFor({ kind: 'mitzvah', setting: 'indoor' })(id), true, id);
    assert.ok(html.includes("ADDS.filter(id=>!(id==='cloth'&&P[p.table].cl)&&!twin(id)&&(eventFits(id)||isOn(id)))"));
  });
  t('a wedding canopy\'s pieces show only at a wedding or an "other" event, and the Torah ark not at a birthday (UX 28.12)', () => {
    const site = JSON.parse(fs.readFileSync(__dirname + '/../engine/site-catalog.json', 'utf8')).items;
    const P = Object.fromEntries(site.filter((i) => i.skip_kinds).map((i) => [i.id, { sk: i.skip_kinds }]));
    const fitsP = (event) => new Function('S', 'window', 'CaesarEngine', 'plan', 'P', src + '\nreturn eventFits;')({ event }, { CaesarEngine: { rules } }, { rules }, () => null, P);
    assert.deepEqual(Object.keys(P).sort(), ['site-1662', 'site-1740', 'site-3033', 'site-3265', 'site-3473', 'site-4807']);
    for (const id of ['site-4807', 'site-3033', 'site-1740']) {
      for (const kind of ['birthday', 'company', 'brit', 'mitzvah', 'henna']) assert.equal(fitsP({ kind, setting: 'outdoor' })(id), false, id + ' at ' + kind);
      for (const kind of ['wedding', 'other']) assert.equal(fitsP({ kind })(id), true, id + ' at ' + kind);
      assert.equal(fitsP({})(id), true, id + ' before the kind is known');
    }
    for (const id of ['site-3473', 'site-3265', 'site-1662']) {
      for (const kind of ['birthday', 'company', 'wedding', 'henna', 'toast']) assert.equal(fitsP({ kind })(id), false, id + ' at ' + kind);
      for (const kind of ['mitzvah', 'brit', 'holiday', 'family', 'other']) assert.equal(fitsP({ kind })(id), true, id + ' at ' + kind);
    }
    assert.equal(fitsP({ kind: 'birthday' })('site-999'), true, 'any other site piece shows');
    assert.ok(/sk:i\.skip_kinds\.filter/.test(fs.readFileSync(__dirname + '/../ui/catalog.js', 'utf8')), 'the screen keeps skip_kinds from the site list');
  });
  t('a site piece that is the same as an engine piece in the list is left out, unless the customer picked it (UX 28.12, the wooden bin twice)', () => {
    const src = cut('const addIds=', '\nconst ITEM_PRICES=');
    const run = (shown, on = []) => new Function('S', 'P', 'ADDS', 'ENG_X', 'engShow', 'eventFits', 'isOn', src + '\nreturn addIds();')(
      { pick: { table: 't1' } }, { t1: {}, 'site-3267': { a: ['bin'] }, 'site-2941': { a: ['fan'] }, 'site-999': {}, cloth: {} },
      ['site-3267', 'site-2941', 'site-999', 'cloth'], ['fan', 'heater', 'bin'], id => shown.includes(id), () => true, id => on.includes(id));
    assert.deepEqual(run(['bin']), ['site-2941', 'site-999', 'bin', 'cloth'], 'the bin shows once, as the engine piece');
    assert.deepEqual(run([]), ['site-3267', 'site-2941', 'site-999', 'cloth'], 'with no engine bin, the site bin can still be added');
    assert.deepEqual(run(['bin'], ['site-3267']), ['site-3267', 'site-2941', 'site-999', 'bin', 'cloth'], 'a site bin the customer picked stays');
  });
  t('before the rules load, nothing is hidden', () => {
    const f = new Function('S', 'window', 'CaesarEngine', 'plan', src + '\nreturn eventFits;')({ event: { kind: 'mitzvah', setting: 'indoor' } }, {}, undefined, () => null);
    assert.equal(f('bed'), true); assert.equal(f('umb'), true);
  });
}

console.log(n + ' tests passed');
// ---- UX 28.12: a saved event is named by its kind, guests and date, in the screen's language ----
{
  const src = cut('const evSaid=', '\nconst evsHtml=');
  const name = (o, L) => new Function('today', 'UID', 'tu', 'ruN', src + '\nreturn evShort;')(() => '2027-01-10', () => L, x => ({ 'יום הולדת': 'Birthday', 'אירוע': 'Event' })[x] && L !== 'he' ? ({ 'יום הולדת': 'Birthday', 'אירוע': 'Event' })[x] : x, (n, a, b, c) => { const r = n % 100, d = n % 10; return r > 10 && r < 20 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c; })(o);
  t('a saved event reads "יום הולדת · 40 אורחים · 20.3", and a bare one still has a name', () => {
    assert.equal(name({ guests: 40, date: '2027-03-20', event: { kind: 'birthday' } }, 'he'), 'יום הולדת · 40 אורחים · 20.3');
    assert.equal(name({ guests: 40, date: '2026-12-01', event: { kind: 'birthday' } }, 'en'), 'Birthday · 40 guests', 'a passed date is left out');
    assert.equal(name({ guests: 21 }, 'ru'), '21 гость');
    assert.equal(name({}, 'he'), 'אירוע');
    const chat = { qs: [['ספרו לי', [], 'kind'], ['כמה אורחים?', [], 'guests']], a: ['אירוע חברה'] };
    assert.equal(name({ guests: 30, chat }, 'he'), 'אירוע חברה', 'a chat left midway: its kind, and no guest count before it was answered');
    assert.equal(name({ guests: 40, chat: { ...chat, a: ['יום הולדת', '40'] } }, 'he'), 'יום הולדת · 40 אורחים');
  });
}
// ---- UX 28.12 (coordinator): a way out on the list screen too, a sent event never comes back, each event its own id ----
{
  t('"אירוע חדש" on the list screen keeps this event; deleting it is the quiet choice; the demo still says it goes', () => {
    const ask = cut('function askReset(){', '\n  typeof uiSweep');
    assert.ok(ask.includes('<button class="btn" onclick="closeSheet();startNew()">כן, אירוע חדש</button>') && ask.includes('האירוע הזה יחכה לכם במסך הפתיחה.') && ask.includes('onclick="closeSheet();resetAll()">למחוק את האירוע הזה</button>'));
    assert.ok(ask.includes('האירוע שבניתם יימחק.'), 'demo');
    assert.ok(html.includes("onclick=\"askReset()\">${tu(LIVE?'אירוע חדש':'מהתחלה')}</button>"));
    assert.ok(line(/function startNew\(\)\{.*\n/).includes('BACK=typeof evLive===\'function\'?evLive('), 'put aside through the same path as the opening screen');
    for (const k of ['להתחיל אירוע חדש?', 'האירוע הזה יחכה לכם במסך הפתיחה.', 'כן, אירוע חדש', 'למחוק את האירוע הזה']) assert.ok(fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8').includes("'" + k + "':["), 'translated: ' + k);
  });
  t('after sending, the tab forgets the screen, so a return within the 20 minutes still lands on the opening screen', () => {
    assert.ok(html.includes("  try{sessionStorage.removeItem('ks_s')}catch(e){} // a sent event never comes back on return") && html.indexOf("try{sessionStorage.removeItem('ks_s')}catch(e){} // a sent event") < html.indexOf("dropEv();keepSent(S.order);SENT=null;go('done');"));
  });
  t('each event has its own id, kept with it, cleared for a new one, and sent with the order key', () => {
    assert.ok(/var KEEP=\[[^\]]*'evId'/.test(html) && /EV_KEEP=\['evId'/.test(html));
    assert.ok(html.includes("function resetAll(){dropEv();clearEvent();go('home')}") && html.includes("dark:false,evId:'',planFail:false"), 'a new event starts with no id');
    assert.ok(html.includes('{ev:S.evId||(S.evId=CaesarOrder.uuid()),onRetry:'));
  });
}
