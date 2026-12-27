// New specs without a reload (UX round 63): at most once a minute (every 5 after half an hour with nothing new), only while the
// specs tab and the browser tab are open, never two calls at once; it only says so (the rep taps to see). Any non-ok answer stops it
// for good, and a wrong code or too many tries say to reload; only a network error keeps it asking. The server part is code's #352/#357.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const m = html.match(/let NEWEST='',NEW_AT=0,NEW_OFF=false,NEW_T=0,NEW_BUSY=false,NEW_QUIET=0;\n[\s\S]*?\nasync function loadOrders/);
assert.ok(m, 'the check is in admin.html');
const code = m[0].replace(/\nasync function loadOrders$/, '') + '\nthis.set=(k,v)=>{eval(k+"=v")};this.get=k=>eval(k);';
let answer = { orders: [] }, calls = [], bar = null, now = 1e9, hold = null, n = 0, timers = [];
const msg = { textContent: '' }, cls = () => { const c = new Set(); return { add: x => c.add(x), toggle: (x, on) => (on ? c.add(x) : c.delete(x)), contains: x => c.has(x) }; };
const ok = (c, msg) => { assert.ok(c, msg); n++; };
const orders = { hidden: false, prepend: e => { bar = e; } };
const ctx = { CODE: 'x', location: { reload() {} }, document: { hidden: false, createElement: () => ({ setAttribute() {}, innerHTML: '', classList: cls() }) }, Date: { now: () => now },
  setTimeout: (f, t) => (timers.push([f, t]), timers.length), clearTimeout() {},
  Array, $: id => id === 'orders' ? orders : id === 'onew' ? bar : id === 'msg' ? msg : null,
  call: async (a, b) => { calls.push([a, b]); if (hold) await hold; if (answer instanceof Error) throw answer; return answer; } };
vm.createContext(ctx); vm.runInContext(code, ctx);
const err = s => Object.assign(new Error('x'), { status: s });
(async () => {
  ctx.set('NEWEST', '2026-12-13T10:00:00Z'); ctx.set('NEW_QUIET', now);
  await ctx.newCheck(); ok(calls.length === 1 && calls[0][0] === 'orders_new' && calls[0][1].after === '2026-12-13T10:00:00Z', 'asks after the newest loaded');
  ok(bar === null, 'nothing new, nothing shown');
  await ctx.newCheck(); ok(calls.length === 1, 'not again within the minute');
  now += 60e3; ctx.document.hidden = true; await ctx.newCheck(); ok(calls.length === 1, 'not while the browser tab is hidden');
  ctx.document.hidden = false; orders.hidden = true; await ctx.newCheck(); ok(calls.length === 1, 'not on another tab of the page');
  orders.hidden = false;
  let go; hold = new Promise(r => { go = r; }); const p = ctx.newCheck(); await ctx.newCheck(); ok(calls.length === 2, 'never two calls at once');
  now += 120e3; go(); await p; hold = null; await ctx.newCheck(); ok(calls.length === 2, 'the wait counts from when the slow call ended');
  now += 60e3; answer = { orders: [{ id: 'a' }, { id: 'b' }] }; await ctx.newCheck();
  ok(bar && /הגיעו 2 מפרטים חדשים\./.test(bar.innerHTML) && /להציג/.test(bar.innerHTML), 'says how many, and offers to show them');
  // design 27.12 (rep first-day walk 1): it floats at the bottom for 8 seconds at most, then rests at the top of the list
  ok(!bar.classList.contains('top') && timers.at(-1)[1] === 8000, 'floats first, for 8 seconds');
  timers.at(-1)[0](); ok(bar.classList.contains('top'), 'then rests at the top, where it covers nothing');
  now += 60e3; answer = { orders: [{ id: 'a' }] }; msg.textContent = 'המצב עודכן.'; await ctx.newCheck(); ok(/הגיע מפרט חדש\./.test(bar.innerHTML), 'one new');
  ok(bar.classList.contains('top'), 'with another message at the bottom it goes straight to the top: one at a time'); msg.textContent = '';
  now += 60e3; answer = { count: 3, newest: 'x' }; const before = bar.innerHTML; await ctx.newCheck(); ok(bar.innerHTML === before, 'an older answer without orders shows nothing new');
  // half an hour with nothing new: every 5 minutes
  answer = { orders: [] }; now += 31 * 60e3; await ctx.newCheck(); const c = calls.length;
  now += 60e3; await ctx.newCheck(); ok(calls.length === c, 'quiet for half an hour: not every minute');
  now += 240e3; await ctx.newCheck(); ok(calls.length === c + 1, 'every 5 minutes');
  now += 300e3; answer = err(undefined); await ctx.newCheck(); ok(ctx.get('NEW_OFF') === false, 'no network: keeps asking');
  for (const s of [401, 429]) {
    ctx.set('NEW_OFF', false); bar = null; now += 300e3; answer = err(s); await ctx.newCheck();
    ok(ctx.get('NEW_OFF') === true && bar && /לטעון מחדש/.test(bar.innerHTML), s + ': stops for good and says to reload');
  }
  ctx.set('NEW_OFF', false); bar = null; now += 300e3; answer = err(400); await ctx.newCheck();
  ok(ctx.get('NEW_OFF') === true && bar === null, 'an old server: stops quietly');
  const k = calls.length; now += 300e3; answer = { orders: [{ id: 'z' }] }; await ctx.newCheck(); ok(calls.length === k, 'and asks no more');
  ok(/NEWEST=String\(\(orders\[0\]\|\|\{\}\)\.created_at\|\|NEWEST\);NEW_AT=NEW_QUIET=Date\.now\(\);newWatch\(\);/.test(html), 'each full load moves the mark and waits a minute');
  ok(/#onew\{display:none!important\}/.test(html), 'not on paper');
  console.log(`ok admin new specs check (${n} checks)`);
})().catch(e => { console.error(e); process.exit(1); });
