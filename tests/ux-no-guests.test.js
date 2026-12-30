// UX 27.12 night (coordinator's call): the guests screen goes. Photo → conversation (the count asked there, chat #959) →
// summary → sign-up → picture. The 'guests' screen stays as the conversation's own page, and the general list asks the count in a sheet.
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const lang = fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok ' + name); };
const line = re => { const m = html.match(re); assert.ok(m, 'missing: ' + re); return m[0]; };
const cut = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, 'missing: ' + a); const j = html.indexOf(b, i + a.length); assert.ok(j > i, 'no end: ' + b); return html.slice(i, j); };

ok('the conversation page is the guests screen, and the chat asks the count', () => {
  assert.ok(html.includes('S.guestsAsk=true;'));
  assert.ok(html.includes('guests:()=>qsPage(),'), 'the old screen is gone (git has it), so the first load is lighter');
});

ok('the conversation opens by itself on its page, and only then', () => {
  const qs = line(/function qsOpen\(\)\{.*\n/);
  const run = (st, opts = {}) => {
    let opened = 0; const timers = [];
    const env = { QS_SKIP: !!opts.skip };
    const f = new Function('S', 'chatOpen', 'openChat', 'setTimeout', 'env', 'let QS_SKIP=env.QS_SKIP;' + qs + 'qsOpen();timers.forEach(t=>t());return {QS_SKIP};'.replace('timers', 'env.timers'));
    env.timers = timers;
    const r = f(st, () => !!opts.open, () => opened++, fn => timers.push(fn), env);
    return { opened, r };
  };
  assert.equal(run({ scr: 'guests' }).opened, 1, 'on arrival');
  assert.equal(run({ scr: 'guests', advised: true }).opened, 0, 'not once the questions were answered');
  assert.equal(run({ scr: 'guests', made: true }).opened, 0, 'not when coming back from a list already made, like the general list (walk 27.12 night)');
  assert.equal(run({ scr: 'scan', busy: true }).opened, 0, 'not on the way to the picture');
  assert.equal(run({ scr: 'guests' }, { open: true }).opened, 0, 'not twice');
  const k = run({ scr: 'guests' }, { skip: true }); assert.equal(k.opened, 0, 'not over a kept chat being opened'); assert.equal(k.r.QS_SKIP, false, 'and only once');
  assert.ok(html.includes("if(s==='guests'&&s!==was)qsOpen()}"), 'go() calls it on arrival');
  assert.ok(html.includes("if(S.scr==='guests'&&o.chat){QS_SKIP=true;chatBack(o.chat,1)}"), 'a reload with a chat midway opens that chat, not a fresh one');
});

ok('the chat\'s picture button goes through the one sign-up check', () => {
  assert.ok(html.includes('function chatDone(){analyze()}'));
  assert.ok(html.includes("if(typeof needJoin==='function'&&needJoin('event'))return;"));
});

ok('the general list still has a count: a short sheet with the same steps and quick numbers', () => {
  const page = cut('function qsPage(){', '\nfunction openSkip');
  assert.equal((page.match(/onclick="stopSeen\(\);openSkip\(\)"/g) || []).length, 1, 'from the page, before the questions (30.12: not after them, where it dropped the answers)');
  assert.ok(page.includes("onclick=\"go('photo')\">תמונה אחרת</button>"), 'another photo stays');
  const sheet = cut('function openSkip(){', '\nfunction skipStep');
  assert.ok(sheet.includes("guestChips('skipStep')") && !sheet.includes('openBig()') && sheet.includes("needJoin('analyze')||skipGeneral()"));
  const step = line(/function skipStep\(d\)\{.*\n/), mark = line(/function skipMark\(\)\{.*\n/);
  const S = { guests: 30, big: 150 }; let stashed = 0;
  const f = new Function('S', 'clampG', 'MING', 'MAXG', '$', 'document', 'stash', step + mark + 'return skipStep;');
  const sk = f(S, x => Math.max(10, Math.min(100, x)), 10, 100, () => null, { querySelectorAll: () => [] }, () => stashed++);
  sk(-5); assert.equal(S.guests, 25); assert.equal(S.big, 0, 'fewer than 100: no longer a big event'); sk(-50); assert.equal(S.guests, 10, 'never under the least'); assert.equal(stashed, 2);
});

ok('every new line has English, Russian and Arabic', () => {
  for (const k of ['ספרו לנו על האירוע', 'כמה אורחים בערך?', 'רשימה כללית לפי מספר האורחים, בלי שאלות.', 'לראות רשימה כללית', 'ביטול']) {
    assert.ok(new RegExp("'" + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "':\\['[^']+','[^']+','[^']+'\\]").test(lang), 'en, ru, ar: ' + k);
    assert.ok(html.includes(k), 'on a screen: ' + k);
  }
});
ok('back from the sign-up after "רשימה כללית" opens the count again, not a fresh chat', () => {
  const jb = line(/function joinBack\(\)\{.*\n/);
  const run = (st, back) => {
    const env = { calls: [], QS_SKIP: false };
    const f = new Function('S', 'go', 'openChat', 'openSkip', 'V', 'CH', 'env', 'let QS_SKIP=false;' + jb + 'S.back=' + JSON.stringify(back) + ';joinBack();env.QS_SKIP=QS_SKIP;');
    f(st, s => env.calls.push('go:' + s), () => env.calls.push('chat'), () => env.calls.push('skip'), {}, { a: ['x'] }, env);
    return env;
  };
  const a = run({}, 'analyze'); assert.deepEqual(a.calls, ['go:guests', 'skip']); assert.equal(a.QS_SKIP, true, 'the page does not open the chat over the sheet');
  assert.deepEqual(run({}, 'event').calls, ['go:guests', 'chat'], 'after the questions: the summary again');
  assert.deepEqual(run({ advised: true }, 'analyze').calls, ['go:guests'], 'after the questions, the general list from the summary page goes back to that page');
});

ok('the chat can offer the skip itself: chatSkip() closes the chat and opens the count', () => {
  assert.ok(html.includes('function chatSkip(){stopSeen();closeSheet();openSkip()}'));
});

ok('the sign-up screen loads after the first screen: ui/join.js, asked for on the first step past home', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'ui', 'join.js'), 'utf8');
  assert.ok(html.includes("join:()=>JOIN_T?JOIN_T():(joinLoad(),"), 'the screen waits for its file, and asks for it if a reload lands on it');
  assert.ok(html.includes("function go(s){if(S.busy&&s!=='scan')return;if(s!=='home'&&!JOIN_T)joinLoad();"), 'loaded once the customer leaves home');
  assert.ok(html.includes("el.src='ui/join.js'") && !html.includes('<script src="ui/join.js"'), 'not in the first load');
  assert.ok(/^JOIN_T=\(\)=>S\.verify\?`<div class="v2 jn">/m.test(js) && js.includes("if(typeof S==='object'&&S.scr==='join'&&typeof render==='function')render();"), 'it draws the screen when it arrives on it');
});

console.log(`ux-no-guests: ${n} tests passed`);
