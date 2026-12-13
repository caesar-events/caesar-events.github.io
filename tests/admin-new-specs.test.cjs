// New specs without a reload (UX round 63): at most once a minute, only while the specs tab and the browser tab are open,
// it only says so (the rep taps to see), and it stops asking quietly when the server doesn't know orders_new.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const m = html.match(/let NEWEST='',NEW_AT=0,NEW_OFF=false,NEW_T=0;\n[\s\S]*?\nasync function loadOrders/);
assert.ok(m, 'the check is in admin.html');
const code = m[0].replace(/\nasync function loadOrders$/, '') + '\nthis.set=(k,v)=>{eval(k+"=v")};this.get=k=>eval(k);';
let answer = { orders: [] }, calls = [], bar = null, now = 1e9;
const orders = { hidden: false, prepend: e => { bar = e; } };
const ctx = { CODE: 'x', document: { hidden: false, createElement: () => ({ setAttribute() {}, innerHTML: '' }) }, Date: { now: () => now },
  $: id => id === 'orders' ? orders : id === 'onew' ? bar : null, call: async (a, b) => { calls.push([a, b]); if (answer instanceof Error) throw answer; return answer; } };
vm.createContext(ctx); vm.runInContext(code, ctx);
(async () => {
  ctx.set('NEWEST', '2026-12-13T10:00:00Z');
  await ctx.newCheck(); assert.deepEqual(calls, [['orders_new', { after: '2026-12-13T10:00:00Z' }]]); assert.equal(bar, null, 'nothing new, nothing shown');
  await ctx.newCheck(); assert.equal(calls.length, 1, 'not again within the minute');
  now += 60e3; ctx.document.hidden = true; await ctx.newCheck(); assert.equal(calls.length, 1, 'not while the browser tab is hidden');
  ctx.document.hidden = false; orders.hidden = true; await ctx.newCheck(); assert.equal(calls.length, 1, 'not on another tab of the page');
  orders.hidden = false; answer = { orders: [{ id: 'a' }, { id: 'b' }] }; await ctx.newCheck();
  assert.ok(bar && /הגיעו 2 מפרטים חדשים\./.test(bar.innerHTML) && /להציג/.test(bar.innerHTML), 'says how many, and offers to show them');
  now += 60e3; answer = { orders: [{ id: 'a' }] }; await ctx.newCheck(); assert.ok(/הגיע מפרט חדש\./.test(bar.innerHTML));
  now += 60e3; answer = Object.assign(new Error('x'), { status: undefined }); await ctx.newCheck(); assert.equal(ctx.get('NEW_OFF'), false, 'no network: keeps asking');
  now += 60e3; answer = Object.assign(new Error('x'), { status: 400 }); await ctx.newCheck(); assert.equal(ctx.get('NEW_OFF'), true, 'an old server: stops');
  now += 60e3; await ctx.newCheck(); assert.equal(calls.length, 5, 'and asks no more');
  assert.ok(/NEWEST=String\(\(orders\[0\]\|\|\{\}\)\.created_at\|\|NEWEST\);NEW_AT=Date\.now\(\);newWatch\(\);/.test(html), 'each full load moves the mark and waits a minute');
  assert.ok(/#onew\{display:none!important\}/.test(html), 'not on paper');
  console.log('ok admin new specs check (11 checks)');
})().catch(e => { console.error(e); process.exit(1); });
