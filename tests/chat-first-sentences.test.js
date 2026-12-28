// Run: node tests/chat-first-sentences.test.js — 190 first sentences: 100 in Hebrew and 90 in English, Russian and Arabic, typed the way people type
// (typos, no punctuation, numbers in words, Hebrew mixed in): the summary reads each field the sentence gives, and asks none of them
// again (coordinator 28.12). The Hebrew 100 of 28.12 night are in /mnt/project-files/caesar/night-28-12/chat.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const h = require('../tools/chat-harness.js');
const list = require('./chat-first-90.json').concat(require('./chat-first-100-he.json')); // and the Hebrew 100 of 28.12 night: the April henna is winter by the 13.12 rule (a month decides the season), and over 100 is S.big
const DONT = { he: 'לא יודע', en: "don't know", ru: 'не знаю', ar: 'لا أعرف' }, FQ = { k: 'kind', g: 'guests', s: 'when', t: 'when', p: 'place', f: 'food' };
(async () => {
  const bad = [];
  for (const [t, w] of list) {
    const c = h.run('?live=1&chat=script', () => null);
    c.ctx.CaesarEngine = { rules: {}, compute: (i) => ({ seated_guests: i.guests }) };
    Object.assign(c.ctx.S, { lang: w.lang, guests: 30, guestsAsk: true });
    c.ctx.openChat(); await h.idle(c); await c.ctx.answer(t); await h.idle(c);
    const asks = [];
    for (let i = 0; i < 8; i++) { const q = c.ctx.CH.qs[c.ctx.CH.a.length]; if (!q || q[2] === 'wish') break; asks.push(q[2]); await c.ctx.answer(DONT[w.lang]); await h.idle(c); }
    const e = JSON.parse(JSON.stringify(vm.runInContext('eventProfile()', c.ctx)));
    const got = { k: e.kind || '', g: c.ctx.S.big || c.ctx.S.guests, s: e.season || '', t: e.time || '', p: e.setting || '', f: e.food || '' };
    for (const [f, v] of Object.entries(w)) if (f !== 'lang' && got[f] !== v) bad.push(`${t}: ${f} ${got[f] || '-'} (want ${v})`);
    const said = new Set(Object.keys(w).filter((f) => f !== 'lang' && f !== 's' && f !== 't').map((f) => FQ[f]));
    if (w.s && w.t) said.add('when');
    for (const a of asks) if (said.has(a)) bad.push(`${t}: asked ${a} again`);
  }
  assert.deepEqual(bad, [], bad.join('\n'));
  console.log(`first sentences in four languages: ${list.length} read right`);
})().catch((e) => { console.error(e.message); process.exit(1); });
