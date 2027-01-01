// Noam 30.12: after the picture, the customer writes a free sentence and the list changes the way the cards change it
// (the event, its answers and the picture on screen stay; the paid update is one press on "לעדכן את ההדמיה").
// Every guest keeps a chair and a table seat; what can't be read goes to the rep in the customer's own words.
const assert = require('assert'), vm = require('vm'), { run, idle } = require('../tools/chat-harness.js');
let n = 0; const ok = () => n++;
(async () => {
  const page = async (lang, o = {}) => { const c = run('?live=1&chat=script', () => null); c.ctx.openChat(); await idle(c);
    const S = c.ctx.S; Object.assign(S, { made: true, guests: 40, layout: '', lang: lang || 'he', note: '' }, o);
    S.pick = Object.assign({ chair: 'ch-byron', table: 'tb-oak', x: {} }, o.pick || {}); S.add = S.add || {};
    vm.runInContext('TICKET=""', c.ctx); // these checks are the rules alone (no sign-in); the model path is in chat-edit-bank.test.js
    const toasts = []; c.ctx.toast = (m) => toasts.push(m); c.ctx.keep = () => { c.kept = (c.kept || 0) + 1 }; c.ctx.openCat = (g, k) => { c.cat = k };
    c.ctx.setGuests = (d) => { S.guests += d }; c.ctx.setPick = (k, v) => { if (k === 'x') S.pick.x[v] = !S.pick.x[v]; else S.pick[k] = v };
    c.ctx.setLayout = (v) => { S.layout = v }; c.ctx.modelOn = () => ''; c.ctx.isOn = (id) => !!S.pick.x[id]; c.ctx.UID = () => S.lang; c.ctx.stash = () => {};
    c.ask = (t) => { const r = vm.runInContext('askAfter(' + JSON.stringify(t) + ')', c.ctx); const w = vm.runInContext('ASK.say', c.ctx); if (w) toasts.push(w); return r; }; c.toasts = toasts; return c; };
  let c = await page(); let r = c.ask('תוסיפו פטריות חימום');
  assert.equal(c.ctx.S.pick.x.heater, true, 'heaters added'); assert.ok(r.changed && /הוספתי לרשימה: פטריות חימום\./.test(c.toasts[0]) && /לעדכן את ההדמיה/.test(c.toasts[0]), c.toasts[0]); ok();
  c = await page('he', { pick: { x: { bar: true } } }); r = c.ask('בלי הבר');
  assert.equal(c.ctx.S.pick.x.bar, false, 'the bar comes off'); assert.ok(/הורדתי מהרשימה/.test(c.toasts[0]), c.toasts[0]); ok();
  c = await page('he', { layout: 'long' }); r = c.ask('לא אוהב את השולחן הארוך, תחליפו לכמה קטנים');
  assert.equal(c.ctx.S.layout, '', 'one long table off: separate tables'); assert.ok(/שולחן לכל 10 אורחים/.test(c.toasts[0]), c.toasts[0]); ok();
  c = await page(); r = c.ask('כמה שולחנות קטנים');
  assert.equal(c.ctx.S.pick.table, 'tb-round', 'already separate: another shape, still 10 a table'); ok();
  c = await page(); r = c.ask('כיסאות אחרים');
  assert.equal(c.cat, 'chs', '"other chairs" opens the chair models to pick from'); assert.equal(r.changed, false); ok();
  c = await page(); r = c.ask('כיסא נפוליאון שחור');
  assert.equal(c.ctx.S.pick.chair, 'ch-napblk', 'a chair named is swapped'); ok();
  c = await page(); r = c.ask('בלי כיסאות');
  assert.equal(c.ctx.S.pick.chair, 'ch-byron'); assert.ok(/לכל אורח נשאר כיסא/.test(c.toasts[0]), 'every guest keeps a chair'); ok();
  c = await page(); r = c.ask('בעצם יגיעו 60 אורחים');
  assert.equal(c.ctx.S.guests, 60); ok();
  c = await page(); r = c.ask('יגיעו 200 איש');
  assert.equal(c.ctx.S.guests, 40, 'over 100 changes nothing'); assert.ok(/עד 100 אורחים/.test(c.toasts[0]), c.toasts[0]); ok();
  c = await page(); r = c.ask('משהו יותר יפה ומיוחד');
  assert.equal(r.changed, false, 'nothing invented'); assert.ok(c.ctx.S.note.includes('בקשה אחרי ההדמיה: משהו יותר יפה ומיוחד'), 'it goes to the rep'); assert.ok(/העברתי לנציג/.test(c.toasts[0])); assert.ok(!c.ctx.S.edited, 'and the list is not changed'); ok();
  c = await page(); r = c.ask('תוסיפו פטריות חימום ובלי שמשיות, וגם שולחן אחד ארוך');
  assert.deepEqual([c.ctx.S.pick.x.heater, c.ctx.S.pick.x.umb, c.ctx.S.layout], [true, false, 'long'], 'three changes in one sentence'); assert.ok(c.kept >= 1 && c.kept <= 2, 'the change and its reply: at most two redraws'); ok();
  c = await page('he', { layout: 'long' }); r = c.ask('לא אוהב את השולחן הארוך, תחליפו לכמה קטנים ותוסיפו פטריות חימום');
  assert.deepEqual([c.ctx.S.layout, c.ctx.S.pick.table, c.ctx.S.pick.chair, c.ctx.S.pick.x.heater], ['', 'tb-oak', 'ch-byron', true], 'one table change, no chair read from "פטריות", heaters in: ' + c.toasts[0]); ok();
  c = await page('he', { made: false }); assert.equal(c.ask('בלי הבר'), null, 'only once there is a list'); ok();
  for (const [L, t, want] of [['en', 'add heaters', /^Added to the list: heaters\./], ['ru', 'без бара', /^Убрал из списка/], ['ar', 'بدون مظلات', /^أزلت من القائمة/]]) {
    c = await page(L, { pick: { x: { bar: true } } }); c.ask(t); assert.ok(want.test(c.toasts[0]), L + ': ' + c.toasts[0]); ok(); }
  console.log(`chat after the picture: ${n} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
// the engine has the last word: a piece it leaves out of the list is undone and goes to the rep, never "added"
(async () => {
  const { run, idle } = require('../tools/chat-harness.js'), vm = require('vm');
  const c = run('?live=1&chat=script', () => null); c.ctx.openChat(); await idle(c); const S = c.ctx.S;
  Object.assign(S, { made: true, guests: 40, layout: '', lang: 'he', note: '' }); S.pick = { chair: 'ch-byron', table: 'tb-oak', x: {} };
  const t = []; c.ctx.toast = (m) => t.push(m); c.ctx.keep = () => {}; c.ctx.stash = () => {}; c.ctx.UID = () => 'he'; c.ctx.isOn = (k) => !!S.pick.x[k];
  c.ctx.caesarList = () => ({ lines: [{ id: 'umb', qty: 4 }] });
  vm.runInContext('TICKET=""', c.ctx); // no sign-in here: the rules alone, what they can't place goes to the rep
  vm.runInContext('askAfter("תוסיפו פטריות חימום ושמשיות")', c.ctx); t.push(vm.runInContext('ASK.say', c.ctx));
  assert.equal(S.pick.x.heater, undefined, 'heater undone'); assert.equal(S.pick.x.umb, true, 'umbrellas stay');
  assert.ok(/הוספתי לרשימה: שמשיות\./.test(t[0]) && /העברתי לנציג/.test(t[0]) && !/פטריות חימום\./.test(t[0].split('העברתי')[0]), t[0]);
  console.log('chat after the picture: the engine has the last word');
})().catch((e) => { console.error(e); process.exit(1); });
// live walk 31.12: a bar that is on in the picks but not on the list ("תוסיף בר" said "already in the list") is added, and the answer matches the list
(async () => {
  const { run, idle } = require('../tools/chat-harness.js'), vm = require('vm');
  for (const [id, said] of [['bar', 'תוסיף בר משקאות כפרי'], ['heater', 'תוסיפו פטריות חימום']]) {
    const c = run('?live=1&chat=script', () => null); c.ctx.openChat(); await idle(c); const S = c.ctx.S;
    Object.assign(S, { made: true, guests: 40, layout: '', lang: 'he', note: '' }); S.pick = { chair: 'ch-byron', table: 'tb-oak', x: { [id]: true } };
    const t = []; c.ctx.toast = () => {}; c.ctx.keep = () => {}; c.ctx.stash = () => {}; c.ctx.UID = () => 'he'; c.ctx.isOn = (k) => !!S.pick.x[k];
    let lines = [{ id: 'tb-oak', qty: 4 }];
    c.ctx.caesarList = () => ({ lines: S.xWish && S.xWish[id] ? lines.concat([{ id: id + '-1', qty: 1 }]) : lines });
    vm.runInContext('TICKET="";askAfter(' + JSON.stringify(said) + ')', c.ctx); t.push(vm.runInContext('ASK.say', c.ctx));
    assert.ok(!/כבר ברשימה/.test(t[0] || '') && /הוספתי לרשימה/.test(t[0] || ''), id + ': ' + t[0]);
    assert.ok(S.xWish[id], id + ' goes to the engine as asked');
    // already on the list: the answer says so and nothing changes
    lines = [{ id: 'tb-oak', qty: 4 }, { id: id + '-1', qty: 2 }]; t.length = 0;
    vm.runInContext('TICKET="";askAfter(' + JSON.stringify(said) + ')', c.ctx); t.push(vm.runInContext('ASK.say', c.ctx));
    assert.ok(/כבר ברשימה/.test(t[0] || ''), id + ' on the list: ' + t[0]);
  }
  console.log('chat after the picture: a picked piece missing from the list is added');
})().catch((e) => { console.error(e); process.exit(1); });
// chat.js never writes the shared dictionary: langOn() reads "TR has words" as "chat/lang.js has run" (CI 30.12)
{ const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'chat', 'chat.js'), 'utf8');
  assert.ok(!/\bTR\[[^\]]+\]\s*=(?!=)/.test(src), 'chat.js writes into TR, so the language file would never load'); }
