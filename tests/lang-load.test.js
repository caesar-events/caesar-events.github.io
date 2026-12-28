// Run: node tests/lang-load.test.js — chat/lang.js (the English, Russian and Arabic lines) loads only when needed (14.12).
// 1. A Hebrew chat on a Hebrew phone never loads it.
// 2. A phone in another language, or a customer who writes in another language, loads it once, then the chat redraws.
// 3. A lost connection leaves the chat in Hebrew and the next drawing tries again.
// 4. Once loaded, the real lines replace the stand-ins: questions.js alone translates nothing, questions.js + lang.js does.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const chat = fs.readFileSync('chat/chat.js', 'utf8');
const a = chat.indexOf('let langLoading='), b = chat.indexOf('\n', chat.indexOf('const langNeed='));
assert.ok(a > 0 && b > a, 'loadLang not found in chat.js');
const block = chat.slice(a, b);
function page(phone, said) {
  const added = [], draws = [], timers = [];
  const ctx = { TR: {}, navigator: { language: phone }, chatLang: () => said, chatOpen: () => true, drawChat: () => draws.push(1), setTimeout: (f, ms) => timers.push({ f, ms }),
    document: { createElement: () => ({ remove() { this.removed = true; } }), body: { appendChild: (el) => added.push(el) } } };
  vm.createContext(ctx); vm.runInContext('var TR=this.TR;' + block + '\n;this.langNeed=langNeed;this.langOn=langOn;this.setTR=(o)=>{TR=o};', ctx);
  const finish = (ok = true) => { const el = added.at(-1); if (ok) { ctx.setTR({ x: ['x', 'x', 'x'] }); el.onload(); const sn = added.at(-1); if (sn !== el) assert.equal(sn.src, 'chat/site-names.js', 'the site names load right after lang.js (28.12)'); } else el.onerror(); };
  return { ctx, added, draws, finish, timers };
}
const tick = () => new Promise((r) => setImmediate(r));
(async () => {
  let n = 0;
  { const p = page('he-IL', 'he'); p.ctx.langNeed(); p.ctx.langNeed(); assert.equal(p.added.length, 0, 'a Hebrew chat loads lang.js'); n++; }
  { const p = page('iw', 'he'); p.ctx.langNeed(); assert.equal(p.added.length, 0, 'old Hebrew code iw loads lang.js'); n++; }
  { const p = page('en-US', 'he'); p.ctx.langNeed(); p.ctx.langNeed(); assert.equal(p.added.length, 0, 'a phone in English with a Hebrew chat: not with the first question');
    assert.equal(p.timers.length, 1, 'one later load, not one per drawing'); assert.ok(p.timers[0].ms >= 3000, 'a few seconds after the chat opens');
    p.timers[0].f(); p.ctx.langNeed(); assert.equal(p.added.length, 1, 'one load at a time');
    assert.equal(p.added[0].src, 'chat/lang.js'); p.finish(); await tick(); assert.equal(p.draws.length, 1, 'redraws once lang.js is there, without waiting for the site names');
    assert.ok(p.ctx.langOn(), 'the words are on as soon as lang.js runs'); p.added[1].onload(); assert.equal(p.draws.length, 2, 'the site names landing draw the chat again, so no piece name stays in Hebrew (28.12)');
    p.ctx.langNeed(); assert.equal(p.added.length, 2, 'never loads twice (lang.js, then the site names)'); n++; }
  { const p = page('he-IL', 'ru'); p.ctx.langNeed(); assert.equal(p.added.length, 1, 'a customer writing Russian loads it'); n++; }
  { const p = page('ar', 'ar'); p.ctx.langNeed(); p.finish(false); await tick(); assert.equal(p.draws.length, 0);
    assert.ok(p.added[0].removed, 'the failed tag is removed'); p.ctx.langNeed(); assert.equal(p.added.length, 2, 'the next drawing tries again'); n++; }
  { const ctx = vm.createContext({}); const load = (f) => vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
    load('chat/words.js'); load('chat/questions.js');
    assert.equal(vm.runInContext("trWhole('עדכנתי ל-21 אורחים.','ru')", ctx), '', 'questions.js alone translates nothing');
    load('chat/lang.js');
    assert.equal(vm.runInContext("trWhole('עדכנתי ל-21 אורחים.','ru')", ctx), 'Обновил: 21 гость.', 'lang.js fills TR and trLine');
    assert.ok(vm.runInContext('Object.keys(TR).length', ctx) > 100); n++; }
  console.log(`lang load: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
