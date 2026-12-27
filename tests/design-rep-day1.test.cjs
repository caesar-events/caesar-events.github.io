// The reps' page on a rep's first day (code's walk 27.12, the coordinator's three decisions; design 27.12):
// 1. one message at a time at the bottom, and none stays over the card's buttons or the call-back date (the new-specs line itself is in
//    admin-new-specs.test.cjs); 2. a status change stays on the card (admin-rep-next.test.cjs); 3. "דיברנו" on a spec still waiting for
//    care also moves it to "חזרו ללקוח", with "ביטול", and "לא ענו" changes no status. The same statuses, nothing new on the server.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const grab = re => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; }, ok = (c, m) => { assert.ok(c, m); n++; };

// 1. the say() line and the tap: another message sends the new-specs line up; a tap clears a plain message, never a problem
const cls = () => { const c = new Set(); return { add: x => c.add(x), remove: x => c.delete(x), toggle: (x, on) => (on ? c.add(x) : c.delete(x)), contains: x => c.has(x) }; };
const msg = { textContent: '', className: '', querySelector: () => null, classList: { contains: c => msg.className.split(' ').includes(c) } }, bar = { classList: cls() };
let down = null; const env = { $: id => (id === 'msg' ? msg : id === 'onew' ? bar : null), setTimeout: () => 1, clearTimeout() {}, document: { addEventListener: (t, f, cap) => { if (t === 'pointerdown' && cap) down = f; } } };
vm.createContext(env);
vm.runInContext(grab(/let sayT=0;const say=[^\n]*\n(?:\/\/[^\n]*\n)*document\.addEventListener\('pointerdown'[^\n]*/).replace('let sayT=0;const say=', 'var sayT=0;var say='), env);
env.say('המצב עודכן.', 'ok'); ok(bar.classList.contains('top'), 'a message at the bottom sends the new-specs line to the top');
ok(typeof down === 'function', 'the page listens for a tap, before anything else gets it');
const at = sel => ({ target: { closest: q => (q === '#onew,#msg' && sel ? {} : null) } });
down(at(true)); eq(msg.textContent, 'המצב עודכן.', 'a tap on the message itself (its button) keeps it');
down(at(false)); eq(msg.textContent, '', 'a tap anywhere else clears a plain message');
env.say('לא נשמר.', 'bad'); down(at(false)); eq(msg.textContent, 'לא נשמר.', 'a problem stays until it times out');
env.say('המצב עודכן.', 'ok'); msg.querySelector = q => (q === '.mback' ? {} : null); down(at(false)); eq(msg.textContent, 'המצב עודכן.', 'a message with its own button (ביטול, למפרט הבא) stays its 8 s, so a tap into the note does not lose it'); msg.querySelector = () => null;
ok(/#orders:has\(#onew:not\(\.top\)\)\{padding-bottom:/.test(html) && /body:has\(#onew:not\(\.top\)\) #msg\{bottom:/.test(html), 'room is kept only while the line floats');
const top = grab(/#onew\.top\{[^}]*\}/), fixed = html.lastIndexOf('#onew{position:fixed');
ok(/position:static/.test(top) && /transform:none/.test(top) && /box-shadow:none/.test(top) && /animation:none/.test(top), 'at the top it is part of the list, not a float');
ok(html.indexOf('#onew.top{') > fixed, 'and comes after the floating look, so it wins');

// 3. "דיברנו" on a waiting spec
const sel = { value: 'new' }, card = { dataset: { oid: 'o1' }, isConnected: true, classList: cls(), querySelector: q => (q === 'header select' ? sel : null) };
card.classList.add('new');
let calls = [], fail = null, said = [], html2 = '', synced = 0;
const ctx = { ST: { new: 'מחכה לטיפול', confirmed: 'חזרו ללקוח' }, sayT: 0, clearTimeout() {}, setTimeout: () => 1, why: () => 'אין חיבור.',
  say: (t, k) => { said.push([t, k]); if (!t) html2 = ''; }, deskSync: () => { synced++; }, $: () => ({ insertAdjacentHTML: (w, h) => { html2 += h; } }),
  call: async (a, b) => { calls.push([a, b]); if (fail) throw fail; return { ok: true }; } };
vm.createContext(ctx);
vm.runInContext(grab(/const withLead=[^\n]*/).replace('const withLead', 'var withLead'), ctx);
vm.runInContext(grab(/let UNDO=null;async function toHandled[\s\S]*?\nfunction tomorrow/).replace(/\nfunction tomorrow$/, '').replace('let UNDO=null;', 'var UNDO=null;'), ctx);
(async () => {
  await ctx.toHandled(card, 'נשמר: דיברו, ממשיכים. אפשר לכתוב הערה.');
  eq(calls, [['order_status', { id: 'o1', status: 'confirmed' }]], 'the status moves to the one that means it is being handled');
  eq([sel.value, card.classList.contains('new'), synced], ['confirmed', false, 1], 'the card, its list row and the counts follow');
  eq(said.at(-1), ['נשמר שדיברתם עם הלקוח. המצב עבר ל"חזרו ללקוח".', 'ok'], 'and says so in one short line');
  ok(/class="mback" onclick="undoHandled\(\)">ביטול<\/button>/.test(html2), 'with "ביטול"');
  calls = []; await ctx.undoHandled();
  eq([calls, sel.value, card.classList.contains('new'), said.at(-1)], [[['order_status', { id: 'o1', status: 'new' }]], 'new', true, ['המצב חזר ל"מחכה לטיפול".', 'ok']], '"ביטול" puts it back');
  ctx.UNDO = card; sel.value = 'paid'; calls = []; await ctx.undoHandled(); eq([calls, sel.value], [[], 'paid'], '"ביטול" leaves a status changed by hand since');
  calls = []; sel.value = 'paid'; said = []; await ctx.toHandled(card, 'נשמר: דיברו, ממשיכים. אפשר לכתוב הערה.');
  eq([calls, said], [[], [['נשמר: דיברו, ממשיכים. אפשר לכתוב הערה.', 'ok']]], 'a spec already past "waiting" keeps its status');
  sel.value = 'new'; fail = Object.assign(new Error('x'), { status: undefined }); said = []; await ctx.toHandled(card, 'x');
  eq([sel.value, said], ['new', [['נשמר שדיברתם עם הלקוח. אין חיבור.', 'bad']]], 'if the status change fails, the call is saved and the status says so');
  // wiring: only "דיברנו", only on a waiting spec, after the call is saved; "לא ענו" sends no status
  ok(/f\.dataset\.msg='נשמר: דיברו, ממשיכים\. אפשר לכתוב הערה\.';if\(a\.querySelector\('header select'\)\?\.value==='new'\)f\.dataset\.st='1';/.test(html), '"דיברנו" asks for it on a waiting spec');
  ok(/else if\(f\.dataset\.st\)toHandled\(a,f\.dataset\.msg\);/.test(html) && /catch\(e\)\{delete f\.dataset\.msg;delete f\.dataset\.next;delete f\.dataset\.st;/.test(html), 'after the save, and not after a failed one');
  ok(!/function tomorrow\(b\)\{[^\n]*dataset\.st/.test(html) && !/function tomorrow\(b\)\{[^\n]*order_status/.test(html), '"לא ענו" changes no status');
  ok(/if \(!\["new", "confirmed", "paid", "cancelled"\]\.includes\(status\)/.test(fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'admin', 'index.ts'), 'utf8')), 'the statuses the server already has');
  console.log(`ok design rep day 1 (${n} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
