// Run: node tests/lazy-chat.test.js — the chat loads after the first screen (index.html, "The chat ... loads after").
// 1. index.html's first screen does not load chat/questions.js or chat/chat.js; words.js stays (the style names use it).
// 2. The stand-ins for openChat and setLayout wait for the chat, then run the real ones with the same arguments.
// 3. A lost connection shows a message, and a retry finishes the load without running a file twice.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
const tags = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
assert.ok(!tags.includes('chat/chat.js') && !tags.includes('chat/questions.js'), 'the chat is back on the first screen');
assert.ok(tags.includes('chat/words.js'), 'words.js must stay: styleKeyOf runs on the first screen');
const a = html.indexOf('const CHAT_FILES='), b = html.indexOf('function setLayout(...a)');
assert.ok(a > 0 && b > a, 'loader not found');
const block = html.slice(a, html.indexOf('\n', b));
assert.ok(/addEventListener\('load',\(\)=>setTimeout\(\(\)=>loadChat\(\)/.test(html), 'the chat no longer loads after the page');

// a tiny document: each script element "loads" when the test says so
function page() {
  const added = [], toasts = [], ran = [];
  const ctx = { toast: (m) => toasts.push(m), window: null, setTimeout,
    document: { createElement: () => ({ remove() { this.removed = true; } }), body: { appendChild: (el) => added.push(el) } } };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(block + ';this.loadChat=loadChat;', ctx);
  const finish = (ok = true) => { const el = added.at(-1); if (ok) { ran.push(el.src); if (el.src === 'chat/chat.js') { ctx.openChat = (...x) => ctx.calls.push(['openChat', ...x]); ctx.setLayout = (...x) => ctx.calls.push(['setLayout', ...x]); } el.onload(); } else el.onerror(); };
  ctx.calls = [];
  return { ctx, added, toasts, ran, finish };
}
const tick = () => new Promise((r) => setImmediate(r));
(async () => {
  let n = 0;
  { const p = page(); p.ctx.openChat(); p.ctx.setLayout('bar');
    assert.equal(p.added.length, 1, 'one load at a time, however many taps');
    p.finish(); assert.equal(p.added.at(-1).src, 'chat/chat.js', 'questions.js first, then chat.js'); p.finish(); await tick();
    assert.deepEqual(p.ctx.calls, [['openChat'], ['setLayout', 'bar']], 'the taps run once the chat is there'); n++; }
  { const p = page(); p.ctx.openChat(); p.finish(); p.finish(false); await tick();
    assert.equal(p.toasts.length, 1, 'a lost connection says so'); assert.deepEqual(p.ctx.calls, []);
    p.ctx.openChat(); assert.equal(p.added.at(-1).src, 'chat/chat.js', 'the retry starts where it stopped'); p.finish(); await tick();
    assert.deepEqual(p.ran, ['chat/questions.js', 'chat/chat.js'], 'no file runs twice'); assert.deepEqual(p.ctx.calls, [['openChat']]); n++; }
  { const p = page(); const pr = p.ctx.loadChat(); p.finish(); p.finish(); await pr; p.ctx.openChat(1);
    await tick(); assert.deepEqual(p.ctx.calls, [['openChat', 1]], 'after the load the real function is called directly'); assert.equal(p.added.length, 2); n++; }
  console.log(`lazy chat: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
