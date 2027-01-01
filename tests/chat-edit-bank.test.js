// The bank of sentences under the picture (tests/chat-edit-bank.json), through the page's askAfter: the rules for real,
// the server stubbed with the checked answer it should give (the real model is NOT proved here; see advise-edit.test.mts).
// Every sentence gets a line on screen (never silence); the list ends as the bank says; steering and prices never reach the
// server or the rep; what the rules read never costs a model call.
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path'), { run, idle } = require('../tools/chat-harness.js');
const B = JSON.parse(fs.readFileSync(path.join(__dirname, 'chat-edit-bank.json'), 'utf8')), CAT = require('../engine/catalog.json').items, SITE = require('../engine/site-catalog.json').items, MAIN = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/CHAIRS=(\[[^\]]*\])/)[1].replace(/'/g, '"'));
function model(d) { // the same short form as advise-edit.test.mts
  const o = { ok: true, edits: [], choices: [], ask: '', say: '', off: false }; const q = d.indexOf('?'); if (q >= 0) { o.ask = d.slice(q + 1); d = d.slice(0, q); }
  for (const w of d.split(' ').filter(Boolean)) { let m;
    if (w === 'off') o.off = true;
    else if ((m = /^\+(.+?)(?:\*(\d+))?$/.exec(w))) o.edits.push(m[2] ? { op: 'add', id: m[1], qty: +m[2] } : { op: 'add', id: m[1] });
    else if ((m = /^-(.+)$/.exec(w))) o.edits.push({ op: 'remove', id: m[1] });
    else if ((m = /^=(.+)\*(\d+)$/.exec(w))) o.edits.push({ op: 'qty', id: m[1], qty: +m[2] });
    else if ((m = /^(chair|table):(.+)$/.exec(w))) o.edits.push({ op: 'swap', kind: m[1], id: m[2] });
    else if ((m = /^seat:(.+)$/.exec(w))) o.edits.push({ op: 'seating', to: m[1] });
    else if ((m = /^g:(\d+)$/.exec(w))) o.edits.push({ op: 'guests', n: +m[1] });
    else if ((m = /^lounge:(\d+)$/.exec(w))) o.edits.push({ op: 'lounge', n: +m[1] });
    else if ((m = /^choices:(.+)$/.exec(w))) o.choices = m[1].split(','); }
  return o; }
let n = 0, rules = 0, models = 0; const fails = [];
(async () => {
  for (const [L, t, m, want, tag] of B.bank) {
    let calls = 0, sent = null; const ans = tag === 'X' ? model('') : model(want || m);
    if (tag === 'X') ans.edits = [];
    const c = run('?live=1&chat=script', () => null); c.ctx.openChat(); await idle(c); const S = c.ctx.S;
    const st = JSON.parse(JSON.stringify(B.start)); if (/seat:separate/.test(want || m)) st.layout = 'long'; const back = /seat:tables/.test(want || m);
    Object.assign(S, { made: true, guests: st.guests, layout: st.layout, lang: L, note: '', hq: {}, xWish: {}, xMine: {}, lounge: 1, seating: back ? 'lounge' : '', add: {} }); for (const e of model(want || m).edits) if (e.op === 'remove' && /^site-/.test(e.id)) S.add[e.id] = 1; S.pick = { chair: st.chair, table: st.table, x: st.x };
    Object.assign(c.ctx, { toast: () => {}, keep: () => {}, stash: () => {}, openCat: () => {}, UID: () => L, isOn: (k) => !!S.pick.x[k], modelOn: () => '',
      setGuests: (d) => { S.guests += d }, setPick: (k, v) => { if (k === 'x') S.pick.x[v] = !S.pick.x[v]; else S.pick[k] = v }, setLayout: (v) => { S.layout = v },
      fetch: async (u, o) => { calls++; sent = JSON.parse(o.body); return { ok: true, json: async () => ans } } });
    vm.runInContext('fetch=this.fetch', c.ctx); for (const [id, v] of Object.entries(CAT)) { if (!c.ctx.P[id]) c.ctx.P[id] = { n: v.name }; else if (/^ch-/.test(id)) c.ctx.P[id].n = v.name; } /* the chair names as the page has them */ for (const id of MAIN) if (!c.ctx.CHAIRS.includes(id)) c.ctx.CHAIRS.push(id); for (const p of SITE) c.ctx.P[p.id] = { n: p.name }; c.ctx.catLoad = async () => {}; // the page's whole catalog
    const who = `${L} "${t}"`;
    try {
      const r = await vm.runInContext('askAfter(' + JSON.stringify(t) + ')', c.ctx), say = vm.runInContext('ASK.say', c.ctx);
      assert.ok(say && say.length > 3, who + ': a line on screen');
      if (tag === 'P' || tag === 'S') { assert.equal(calls, 0, who + ': no model call'); assert.equal(S.note, '', who + ': nothing to the rep'); assert.ok(vm.runInContext(`aftSay('${tag === 'P' ? 'price' : 'steer'}')`, c.ctx) === say, who + ': ' + say); }
      else if (tag === 'R') { assert.equal(calls, 0, who + ': the rules read it, no model call'); assert.equal((r.rep || []).length, 0, who + ': nothing left for the rep'); rules++; }
      else if (tag !== 'X') { assert.equal(calls, 1, who + ': one model call'); assert.equal(sent.text, t, who + ': the whole sentence'); assert.equal(sent.edit, true); assert.ok(!('price' in sent), who); models++; }
      if (tag !== 'P' && tag !== 'S' && tag !== 'X') for (const e of ans.edits) {
        const site = /^site-/.test(e.id || '');
        if (site && !tag) assert.ok((sent.site || []).some((x) => x.id === e.id), who + ': the page matched ' + e.id + ' from the words');
        if (e.op === 'add' && !site) assert.equal(S.pick.x[e.id], true, who + ': ' + e.id + ' on');
        if (e.op === 'add' && site) assert.equal(S.add[e.id], e.qty || 1, who + ': ' + e.id + ' in the list');
        if (e.op === 'remove') assert.ok(site ? !S.add[e.id] : S.pick.x[e.id] === false, who + ': ' + e.id + ' off');
        if ((e.op === 'qty' || e.qty) && !site) assert.equal(S.hq[e.id], e.qty, who + ': ' + e.id + ' count');
        if (e.op === 'qty' && site) assert.equal(S.add[e.id], e.qty, who + ': ' + e.id + ' count');
        if (e.op === 'lounge') assert.equal(S.lounge, e.n, who + ': lounge corners');
        if (e.op === 'swap') assert.ok(S.pick[e.kind] === e.id || S.pick[e.kind === 'chair' ? 'chs' : 'tbs'] === e.id, who + ': ' + e.kind);
        if (e.op === 'guests') assert.equal(S.guests, Math.min(100, e.n), who + ': guests');
        if (e.op === 'seating' && e.to === 'long') assert.equal(S.layout, 'long', who);
        if (e.op === 'seating' && e.to === 'separate' && tag !== 'R') assert.equal(S.layout, '', who);
        if (e.op === 'seating' && e.to === 'tables') assert.equal(S.seating, '', who + ': back to a table seat for every guest');
        if (e.op === 'seating' && e.to === 'lounge') { assert.equal(S.seating, 'lounge', who + ': no guest tables'); assert.ok(/8/.test(say), who + ': says how many lounge corners seat 40: ' + say); }
      }
      if (ans.ask && !tag) assert.equal(say.trim(), ans.ask.trim(), who + ': the question');
      if (ans.choices.length && !tag) assert.deepEqual(vm.runInContext('ASK.choices', c.ctx), ans.choices, who + ': the other models to tap');
      if (ans.off && !tag) assert.equal(say, vm.runInContext(`aftSay('steer')`, c.ctx), who + ': off topic'), assert.equal(S.note, '', who + ': nothing to the rep');
      if (r && r.changed && !tag) assert.ok(vm.runInContext('!!ASK.undo', c.ctx), who + ': one undo');
      n++;
    } catch (e) { fails.push(e.message.split('\n')[0]); }
  }
  // the undo puts back the list as it was, and the server failing still says something and keeps what the rules read
  { const c = run('?live=1&chat=script', () => null); c.ctx.openChat(); await idle(c); const S = c.ctx.S;
    Object.assign(S, { made: true, guests: 40, layout: '', lang: 'he', note: '', hq: {} }); S.pick = { chair: 'ch-byron', table: 'tb-oak', x: { bar: true } };
    Object.assign(c.ctx, { toast: () => {}, keep: () => {}, stash: () => {}, UID: () => 'he', isOn: (k) => !!S.pick.x[k], modelOn: () => '', setPick: (k, v) => { S.pick[k] = v }, setLayout: (v) => { S.layout = v }, setGuests: (d) => { S.guests += d } });
    c.ctx.fetch = async () => ({ ok: true, json: async () => model('chair:ch-napblk -bar') }); vm.runInContext('fetch=this.fetch', c.ctx);
    await vm.runInContext('askAfter("לא אוהב, תחליף לשחורים ותוריד את הבר")', c.ctx);
    assert.equal(S.pick.chair, 'ch-napblk'); vm.runInContext('askUndo()', c.ctx); assert.equal(S.pick.chair, 'ch-byron', 'undo: the chair'); assert.equal(S.pick.x.bar, true, 'undo: the bar');
    assert.ok(/החזרתי את הרשימה/.test(vm.runInContext('ASK.say', c.ctx))); n++;
    c.ctx.fetch = async () => ({ ok: false, status: 502, json: async () => ({}) }); vm.runInContext('fetch=this.fetch', c.ctx);
    await vm.runInContext('askAfter("תוסיפו פטריות חימום ומשהו מיוחד")', c.ctx);
    assert.equal(S.pick.x.heater, true, 'the model failed: what the rules read stays'); assert.ok(/לא הצלחתי לקרוא/.test(vm.runInContext('ASK.say', c.ctx)), 'and it says so');
    assert.ok(S.note.includes('משהו מיוחד'), 'the rest goes to the rep'); n++; }
  if (fails.length) { console.error(fails.join('\n')); console.error(`${fails.length} of ${B.bank.length} sentences failed`); process.exit(1); }
  console.log(`chat edit bank: ${n} checks, ${B.bank.length} sentences (${rules} by the rules alone, ${models} by the model stubbed); the real model is not proved here`);
})().catch((e) => { console.error(e); process.exit(1); });
