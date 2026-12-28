// Run: node tests/chat-mind-after-summary.test.js — changes of mind typed after the summary (coordinator 28.12): each of the 30
// ends in the right change, a clear question or the rep line, and a reply never says "עדכנתי" when nothing changed
// ("זה כבר כך באירוע" / "זה כבר רשום" instead). Plus UX's two finds of 28.12: a season changed from the summary
// drops the first sentence's month, and going back from the sign-up keeps the request in the log and goes straight on.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const h = require('../tools/chat-harness.js');
const list = require('./chat-mind-30.json');
const prof = (c) => { const e = JSON.parse(JSON.stringify(vm.runInContext('eventProfile()', c.ctx))); return { d: c.ctx.S.date || '', g: c.ctx.S.guests, k: e.kind || '', s: e.season || '', t: e.time || '', p: e.setting || '', f: e.food || '' }; };
const bub = (c) => [...c.els.chat.innerHTML.matchAll(/<p class="cb( me)?[^"]*">(.*?)<\/p>/g)].map((m) => (m[1] ? 'ME ' : '') + m[2].replace(/<[^>]+>/g, '').replace(/^(?:קיסר|אתם):\s*/, ''));
async function toSummary(first) {
  const c = h.run('?live=1&chat=script', () => null);
  c.ctx.CaesarEngine = { rules: {}, compute: (i) => ({ seated_guests: i.guests }) };
  Object.assign(c.ctx.S, { guests: 30, guestsAsk: true });
  c.ctx.openChat(); await h.idle(c); await c.ctx.answer(first); await h.idle(c);
  for (let i = 0; i < 6; i++) { const q = c.ctx.CH.qs[c.ctx.CH.a.length]; if (!q || q[2] === 'wish') break; await c.ctx.answer('לא יודע'); await h.idle(c); }
  return c;
}
(async () => {
  let n = 0; const bad = [];
  for (const [t, w] of list) {
    const c = await toSummary('חתונה בגינה באוגוסט בערב, 80 איש, מזנון'), p0 = prof(c), n0 = bub(c).length;
    await c.ctx.answer(t); await h.idle(c);
    const p1 = prof(c), said = bub(c).slice(n0).join(' / '), changed = Object.keys(p1).filter((k) => p1[k] !== p0[k]);
    const claims = /עדכנתי/.test(said), already = /כבר רשום|כבר כך/.test(said);
    if (claims && !changed.length) bad.push(`${t}: says it changed, nothing did`);
    if (w.out === 'change') {
      for (const [k, v] of Object.entries(w)) if (k !== 'out' && (k === 'd' ? p1.d.slice(5) : p1[k]) !== v) bad.push(`${t}: ${k} ${p1[k] || '-'} (want ${v})`);
      for (const k of changed) if (!(k in w)) bad.push(`${t}: also changed ${k}`);
      if (!claims && !(already && Object.entries(w).every(([k, v]) => k === 'out' || (k === 'd' ? p0.d.slice(5) : p0[k]) === v))) bad.push(`${t}: no word of the change`);
    } else if (!changed.length && !/לנציג|[?？]/.test(said.split(' / ').slice(1).join(' / '))) bad.push(`${t}: neither a question nor the rep`);
    n++;
  }
  assert.deepEqual(bad, [], bad.join('\n'));
  // UX 1: "חורף, בערב" from the summary's date line wins over "בספטמבר" in the first sentence, with no question
  { const c = await toSummary('אירוע חברה ל-80 איש בספטמבר בצהריים, מזנון, עם פינת ישיבה');
    vm.runInContext("chatEdit('when')", c.ctx); await h.idle(c); await c.ctx.answer('חורף, בערב'); await h.idle(c);
    assert.equal(c.ctx.CH.qs[c.ctx.CH.a.length][2], 'wish', 'straight back to the summary');
    const rows = vm.runInContext('sumRows(x=>x,x=>x)', c.ctx);
    assert.ok(/data-k="when" aria-label="(?:מתי: )?חורף, בערב\./.test(rows), 'the date line reads the new season: ' + (rows.match(/data-k="when" aria-label="[^"]*/) || [''])[0]);
    assert.equal(vm.runInContext("monthOfEvent(['בספטמבר בצהריים','חורף, בערב'],'winter')", c.ctx), 0, 'and no September for the spec');
    n++; }
  // UX 1 in four languages, and a month typed after the summary: the newest month that fits the season, or none
  for (const [L, first, dk] of [['en', 'company party for 80 people in september at noon, buffet', "don't know"], ['ru', 'корпоратив на 80 человек в сентябре днём, фуршет', 'не знаю'], ['ar', 'حفلة شركة ل 80 شخص في أيلول ظهرا، بوفيه', 'لا أعرف']]) {
    const c = h.run('?live=1&chat=script', () => null); c.ctx.CaesarEngine = { rules: {}, compute: (i) => ({ seated_guests: i.guests }) };
    Object.assign(c.ctx.S, { lang: L, guests: 30, guestsAsk: true }); c.ctx.openChat(); await h.idle(c); await c.ctx.answer(first); await h.idle(c);
    for (let i = 0; i < 6; i++) { const q = c.ctx.CH.qs[c.ctx.CH.a.length]; if (!q || q[2] === 'wish') break; await c.ctx.answer(dk); await h.idle(c); }
    vm.runInContext("chatEdit('when')", c.ctx); await h.idle(c); await c.ctx.answer('חורף, בערב'); await h.idle(c);
    assert.equal(c.ctx.CH.qs[c.ctx.CH.a.length][2], 'wish', L + ': no question');
    assert.ok(/data-k="when" aria-label="(?:מתי: )?חורף, בערב\./.test(vm.runInContext('sumRows(x=>x,x=>x)', c.ctx)), L + ': the date line reads winter');
    n++; }
  for (const [t, m] of [['תזיז לדצמבר', 12], ['בעצם ביולי', 7], ['בעצם בחורף', 0]]) {
    const c = await toSummary('חתונה בגינה באוגוסט בערב, 80 איש, מזנון'); await c.ctx.answer(t); await h.idle(c);
    assert.equal(vm.runInContext('monthOfEvent((S.event.answers||[]).map(x=>x&&x.a),S.event.season)', c.ctx), m, t + ': the month the spec says back'); n++; }
  // "лаунж-зона" (no д) is the lounge, asked for or taken off
  { const c = h.run('', () => null), q = (e) => JSON.parse(JSON.stringify(vm.runInContext(e, c.ctx)));
    assert.deepEqual(q("wishedOf('хотим лаунж-зону')"), ['sofa', 'arm', 'coffee']); assert.deepEqual(q("offOf('без лаунж-зоны')"), ['sofa', 'arm', 'coffee', 'sofam']); n++; }
  // UX 3: back from the sign-up, the request stays in the log; the button goes straight on; a new request gets only its own reply
  for (const [more, want] of [['להראות לי את האירוע', null], ['ורוצים גם בר', 'בר: נכנס לרשימה.']]) {
    const c = await toSummary('אירוע חברה ל-80 איש בספטמבר בצהריים, מזנון, עם פינת ישיבה');
    await c.ctx.answer('בלי פינת ישיבה'); await h.idle(c);
    try { vm.runInContext('chatGoOn()', c.ctx); } catch (e) {} await h.idle(c);
    c.ctx.S.advised = true; c.ctx.openChat(); await h.idle(c);
    const back = bub(c);
    assert.ok(back.includes('ME בלי פינת ישיבה') && back.some((b) => /פינת הישיבה כבר לא ברשימה/.test(b)), 'the request and its reply are still there: ' + back.join(' | '));
    await c.ctx.answer(more); await h.idle(c);
    const after = bub(c);
    assert.ok(!after.includes('ME להראות לי את האירוע'), 'the button is never drawn as the customer\'s words');
    assert.equal(after.filter((b) => /פינת הישיבה כבר לא ברשימה/.test(b)).length, 1, 'said once, not again');
    if (!want) assert.equal(c.ctx.CH.done, null, 'nothing new: straight on');
    else assert.deepEqual(JSON.parse(JSON.stringify(c.ctx.CH.done)), [want], 'only the new part');
    assert.equal(c.ctx.S.pick.x.sofa, false, 'the lounge stays off');
    n++; }
  // the last word wins (UX's bar walk, 28.12): a later request on the same piece replaces the earlier one in the reply and the rep's note
  for (const [w1, w2, note, reply, bar] of [['בעצם 2 ברים', 'בעצם בלי בר', 'בעצם בלי בר', 'בלי בר: הבר כבר לא ברשימה. אפשר להחזיר אותו ברשימה.', false],
    ['בלי פופים', 'בעצם רוצים פופים', 'בעצם רוצים פופים', 'רוצים פופים: נכנס לרשימה.', undefined]]) {
    const c = await toSummary('חתונה בגינה באוגוסט בערב, 60 איש, מזנון');
    await c.ctx.answer(w1); await h.idle(c); try { vm.runInContext('chatGoOn()', c.ctx); } catch (e) {} await h.idle(c);
    c.ctx.S.advised = true; c.ctx.openChat(); await h.idle(c); await c.ctx.answer(w2); await h.idle(c);
    assert.equal(c.ctx.S.note, note, 'the rep reads only the last word: ' + c.ctx.S.note);
    assert.deepEqual(JSON.parse(JSON.stringify(c.ctx.CH.done)), [reply], 'and the reply is about it alone');
    assert.equal(c.ctx.S.pick.x.bar, bar);
    assert.ok(!('bar' in c.ctx.S.xWish) || bar !== false, 'no bar wish left');
    n++; }
  // "Ещё зона отдыха", "وكمان ركن جلوس", "also a lounge corner": "also", so the label starts at the piece and no quantity goes to the rep
  for (const w of ['Ещё зона отдыха с диваном', 'وكمان ركن جلوس', 'also a lounge corner']) {
    const { got } = await h.drive(['also', 'script', 40, '', 'день рождения летом вечером на улице, фуршет', { wish: w }]);
    assert.ok(got.replies.some((r) => /^(?:зона отдыха с диваном|ركن جلوس|a lounge corner): נכנס לרשימה\.$/.test(r)), w + ': ' + got.replies.join(' / ')); n++; }
  console.log(`changes of mind after the summary: ${n} checks passed`);
})().catch((e) => { console.error(e.message); process.exit(1); });
