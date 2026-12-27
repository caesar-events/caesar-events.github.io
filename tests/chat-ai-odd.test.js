// Run: node tests/chat-ai-odd.test.js. Night 27.12 (coordinator): the smart chat has not been seen live, so the client must stand an
// odd answer from the server even though the server checks the model's words first (supabase/functions/advise). A question whose
// buttons arrive as one string used to throw (".map is not a function") and stop the chat. Now buttons that are not strings are
// dropped, at most 4 are kept, each cut to 40 characters, the question is cut to 240, and markup in it is shown as text.
// Slow, down, cut, offline and the day's limit are covered in chat-fallback.test.js and chat-ai-retry.test.js.
// A stub stands in for the server (tools/chat-harness.js): no server and no model is called.
const assert = require('node:assert/strict');
const { run, idle } = require('../tools/chat-harness.js');
const FIXED = ['יום הולדת לבן שלי', 'בקיץ, בערב', 'בחוץ, בגינה', 'מזנון'];
const DONE = { done: true, chair: 'ch-byron', table: 'tb-oak', extras: [], cloth: false, layout: 'rows', style: '', wish: '', profile: {}, reason: 'r' };
async function first(odd) {
  let t = 0; const h = run('?live=1&chat=ai&chatfn=advise-next', b => { if (b.size) return null; if (!b.chat) return { chair: 'ch-nap', table: 'tb-round', extras: [], cloth: true, reason: 'fb', profile: {} }; t++; return t === 1 ? odd : DONE });
  h.ctx.S.guests = 40; h.ctx.openChat(); await idle(h); for (const a of FIXED) { await h.ctx.answer(a); await idle(h) }
  return h;
}
const plainQ = h => JSON.parse(JSON.stringify(h.ctx.CH.qs[h.ctx.CH.a.length]));
(async () => {
  let h = await first({ ok: true, ask: 'כמה מהאורחים ילדים?', options: 'כן' });
  assert.deepEqual(plainQ(h), ['כמה מהאורחים ילדים?', [], 'ai'], 'buttons as one string: none kept, and the chat goes on');
  h = await first({ ok: true, ask: 'כמה מהאורחים ילדים?', options: [1, null, {}, ' רובם ', 'מעט', 'חצי', 'אין', 'קצת'] });
  assert.deepEqual(plainQ(h)[1], ['רובם', 'מעט', 'חצי', 'אין'], 'only strings, trimmed, at most 4');
  h = await first({ ok: true, ask: 'א'.repeat(1000) + '?', options: ['כן', 'ב'.repeat(90)] });
  assert.equal(plainQ(h)[0].length, 240, 'a long question is cut'); assert.equal(plainQ(h)[1][1].length, 40, 'a long button is cut');
  h = await first({ ok: true, ask: '<img src=x onerror=alert(1)> כמה ילדים?', options: ['רובם', 'מעט'] });
  assert.ok(!/<img src=x/.test(h.els.chat.innerHTML) && /&lt;img/.test(h.els.chat.innerHTML), 'markup in the question is shown as text');
  // the customer can still answer, and the chat finishes with the answers given
  await h.ctx.answer('רובם'); await idle(h);
  assert.deepEqual(JSON.parse(JSON.stringify(h.ctx.CH.a.slice(0, 5))), [...FIXED, 'רובם'], 'every answer is kept');
  console.log('chat-ai-odd: ok');
})().catch(e => { console.error(e); process.exit(1) });
