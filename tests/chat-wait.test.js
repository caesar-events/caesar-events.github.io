// Run: node tests/chat-wait.test.js. Night 27.12: the page waited 8 s for a chat turn while the server gave each of its two models
// 9 s, so when the first model hung the page had already moved on and the second model never helped. Now the server gives each
// model CHAT_MS (4 s) and the page waits AI_WAIT (11 s): both models fit, with room for the photo and the network, and the customer
// never waits more than about 12 s for the next line (after that the fixed question takes over, chat-fallback.test.js).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const page = fs.readFileSync('chat/chat.js', 'utf8'), server = fs.readFileSync('supabase/functions/advise/index.ts', 'utf8');
const wait = +(/const AI_WAIT=(\d+)/.exec(page) || [])[1], per = +(/const CHAT_MS = (\d+)/.exec(server) || [])[1];
assert.ok(wait && per, 'both waits are set');
assert.ok(server.includes('ask(key, FAST().slice(0, 2), parts, 0.4, CHAT_MS)'), 'the chat turn uses CHAT_MS for its two models');
assert.ok(2 * per + 2000 <= wait, `two models (${per} ms each) and 2 s for the photo and network fit in the page's wait (${wait} ms)`);
assert.ok(wait <= 12000, 'the customer waits at most about 12 s');
assert.ok(per >= 3000, 'live turns took 2.2 s at most (27.12), so a model keeps room to answer');
console.log('chat-wait: ok');
