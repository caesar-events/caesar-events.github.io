// Run: node tests/ux-resume-details.test.js   (no dependencies)
// Noam 29.12 "שאני נכנס מחדש האתר לא מבקש מייל וטלפון": going on with a saved event (the big "להמשיך: …" button or the list
// of saved events) shows "הפרטים שלכם" first, like a new event. The event opens only after mail and phone are confirmed, so
// going back from that screen leaves it saved exactly as it was. The same tab's event (live) goes straight back.
const fs = require('fs'), path = require('path'), assert = require('assert/strict'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const J = fs.readFileSync(path.join(__dirname, '..', 'ui', 'join.js'), 'utf8');
const line = (re) => { const m = html.match(re); assert.ok(m, 'found ' + re); return m[0]; };
const src = [/^let RESUME=null;.*$/m, /^function askResume\(r\)\{.*$/m, /^function resumeSaved\(\)\{.*$/m, /^function joinBack\(\)\{.*$/m, /^function afterJoin\(b\)\{.*$/m].map(line).join('\n');
const run = () => {
  const went = [], S = { back: null, scr: 'home' };
  const env = { S, went, BACK: { guests: 80 }, fstep() {}, clearIfFloor() {}, openChat() {}, analyze() {}, skipGeneral() {}, openSkip() {}, CH: { a: [] }, V: {},
    go(s) { went.push(s); if (s !== 'join') env.clear(); S.scr = s; }, resumeEvent(ok) { went.push('resume:' + ok); }, evsResume(i, ok) { went.push('list:' + i + ':' + ok); } };
  const api = new Function('env', 'with(env){' + src + '\nreturn {askResume,resumeSaved,joinBack,afterJoin,get RESUME(){return RESUME},clear(){RESUME=null}}}')(env);
  env.clear = api.clear; return { api, env, went, S };
};
{ // the big button: details first, then the same event
  const { api, went, S } = run();
  api.askResume({ big: 1 }); assert.deepEqual(went, ['join']); assert.equal(S.back, 'start', 'the details screen of the brown button');
  const b = S.back; S.back = null; api.afterJoin(b); assert.deepEqual(went, ['join', 'resume:1'], 'confirmed: on with the saved event, as it was');
  assert.equal(api.RESUME, null);
}
{ // the list of saved events: the same, with the event's place in the list
  const { api, went, S } = run();
  api.askResume({ i: 2 }); const b = S.back; S.back = null; api.afterJoin(b); assert.deepEqual(went, ['join', 'list:2:1']);
}
{ // back from the details screen: the opening screen, the event untouched (still BACK / still in the list)
  const { api, env, went } = run();
  api.askResume({ big: 1 }); api.joinBack(); assert.deepEqual(went, ['join', 'home']); assert.equal(api.RESUME, null); assert.deepEqual(env.BACK, { guests: 80 }, 'the event is still offered');
}
{ // the brown button after that is a new event, never the saved one
  const { api, went, S } = run();
  api.askResume({ big: 1 }); api.joinBack(); S.back = 'start'; api.afterJoin('start'); assert.deepEqual(went, ['join', 'home', 'photo'], 'a new event goes to the photo');
}
// the buttons and the list ask first; the same tab's event does not; the confirm opens it
assert.ok(line(/^function resumeEvent\(ok\)\{.*$/m).startsWith("function resumeEvent(ok){if(!ok&&BACK&&!BACK.live)return askResume({big:1});"), 'the big button asks first, unless it is this tab\'s live event');
assert.ok(line(/^function evsResume\(i,now\)\{.*$/m).startsWith("function evsResume(i,now){if(!now)return askResume({i});"), 'the list asks first, nothing taken out of it yet');
assert.ok(line(/^function go\(s\)\{.*$/m).includes("if(s!=='join')RESUME=null;"), 'leaving the details screen any other way forgets the wait');
assert.ok(html.includes("S.scr==='join'&&!(typeof RESUME==='object'&&RESUME)?'join':''"), 'a reload on that screen lands on the opening screen, where the event is still offered');
// the screen: "הפרטים שלכם", filled in, and it says it goes on with the saved event; all four languages
const draw = (known, resume) => { const ctx = { S: { back: 'start', lang: '', user: known ? 'a@b.co' : null, mail: known ? 'a@b.co' : '', phone: known ? '0501234567' : '' }, LIVE: true, RESUME: resume, esc: (x) => x, backBtn: () => '', joinBackName: () => '', knownMe: () => known, window: {}, JOIN_T: null };
  vm.createContext(ctx); vm.runInContext(J, ctx); return ctx.JOIN_T(); };
let h = draw(true, { big: 1 });
assert.ok(h.includes('>הפרטים שלכם<') && h.includes('value="a@b.co"') && h.includes('value="0501234567"') && h.includes('onclick="join()">להמשיך<'), 'known: filled in, one press');
assert.ok(h.includes('ממשיכים באירוע ששמרתם.') && !h.includes('ממשיכים לתמונה של המקום'), 'says it goes on with the saved event');
h = draw(false, { big: 1 });
assert.ok(h.includes('>רגע לפני שממשיכים<') && h.includes('מייל וטלפון, ומיד ממשיכים באירוע ששמרתם.'), 'signed out: a sign-up that goes on with the event');
h = draw(true, null); assert.ok(h.includes('ממשיכים לתמונה של המקום.'), 'a new event as before');
const lang = fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8');
for (const k of ['כדי שהנציג יחזור אליכם למייל ולטלפון הנכונים. אם הכול נכון, ממשיכים באירוע ששמרתם.', 'מייל וטלפון, ומיד ממשיכים באירוע ששמרתם.', 'מייל וטלפון, ומיד ממשיכים לתמונה של המקום.', 'מייל וטלפון, ומיד ממשיכים.'])
  assert.ok(new RegExp("'" + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "':\\['[^']+','[^']+','[^']+'\\]").test(lang), 'en, ru, ar: ' + k);
// no line says the details are asked only once any more (every entry asks)
for (const f of [html, J, lang]) assert.ok(!f.includes('פעם אחת, ומיד') && !f.includes("'מייל וטלפון, פעם אחת.'") && !f.includes('כדי שלא תצטרכו להירשם שוב'), 'no "once" and no "not sign up again"');
assert.ok(!/sign up again|регистрироваться снова|التسجيل مرة أخرى/.test(lang), 'not in the translations either');
console.log('ok 29.12: a saved event asks for mail and phone first, and nothing is lost');
