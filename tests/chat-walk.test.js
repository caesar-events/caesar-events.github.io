// Run: node tests/chat-walk.test.js. Chat walk 27.12, new customers in four languages: three openings that said something the chat
// then asked again. "seated dinner" is food served at the tables; "بالمسا" (colloquial "in the evening") is the evening;
// "في البيت بالحديقة" (at home, in the garden) is outside, not inside and outside.
const assert = require('node:assert/strict');
const { run, idle } = require('../tools/chat-harness.js');
async function first(t, g = 30) { const h = run('?live=1&chat=script', () => null); h.ctx.S.guests = g; h.ctx.openChat(); await idle(h); await h.ctx.answer(t); await idle(h); return { e: h.ctx.CH.auto, q: (h.ctx.CH.qs[h.ctx.CH.a.length] || [])[2], h } }
(async () => {
  const W = require('../chat/words.js');
  assert.equal(W.foodOf('a wedding in a vineyard, evening, seated dinner'), 'served');
  assert.equal(W.foodOf('a seated lunch for the team'), 'served');
  let r = await first('we are planning a wedding in a vineyard in early autumn, evening, seated dinner', 120);
  assert.notEqual(r.q, 'food', 'seated dinner: the food question is not asked');
  r = await first('حفلة صغيرة في البيت بالحديقة، بالصيف بالمسا', 25);
  assert.notEqual(r.q, 'when', 'summer evening in Arabic: the when question is not asked');
  assert.notEqual(r.q, 'place', 'at home in the garden: the place question is not asked');
  const ev = (await (async () => { const h = r.h; for (let i = 0; i < 8 && h.ctx.CH.qs[h.ctx.CH.a.length]; i++) { const q = h.ctx.CH.qs[h.ctx.CH.a.length]; await h.ctx.answer(q[2] === 'wish' ? 'لا' : (q[1] || [])[0] || 'نعم'); await idle(h) } return h.ctx.S.event })());
  assert.equal(ev.time, 'evening'); assert.equal(ev.setting, 'outdoor');
  r = await first('حفلة في البيت', 25); assert.equal(r.q, 'when', 'just "at home" still asks when');
  console.log('chat-walk: ok');
})().catch(e => { console.error(e); process.exit(1) });
