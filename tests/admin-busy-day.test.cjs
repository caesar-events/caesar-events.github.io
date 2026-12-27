// The rep's busy day (UX round 62): new since the last visit, folded specs on a phone, closest event first, call back tomorrow.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const grab = re => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// the line on top says how many came in since the last visit, in Hebrew singular and plural
const ctx = { window: { TODAY: '2026-12-13' } }; vm.createContext(ctx);
vm.runInContext([grab(/function freshLine\(n\)\{[^\n]*\}/), grab(/const evKey=[^\n]*;/), grab(/function fold\(b\)\{[^\n]*\}/), grab(/function tomorrow\(b\)\{[^\n]*\}/), 'this.evKey=evKey'].join('\n'), ctx);
assert.equal(ctx.freshLine(1), 'מפרט אחד הגיע מאז הפעם הקודמת שנכנסתם.'); n++;
assert.equal(ctx.freshLine(4), '4 מפרטים הגיעו מאז הפעם הקודמת שנכנסתם.'); n++;
// the seen time lives on the device only, test copy apart, and is only moved forward
ok(/const SEEN_KEY='rep_seen'\+\(TEST_COPY\?'_test':''\)/.test(html), 'device key, separate for the test copy');
ok(/if\(orders\[0\]&&String\(orders\[0\]\.created_at\|\|''\)>seenGet\(\)\)seenSet/.test(html), 'only the newest spec seen, never back');
ok(/if\(SEEN===null\)SEEN=seenGet\(\)/.test(html), 'marks stay until the page reloads, also when the list redraws');
ok(/const fresh=o=>!!SEEN&&/.test(html), 'a first visit marks nothing');
// closest event first: coming events by date, then past ones, then no date
const ks = ['', '2026-12-10', '2026-12-20', '2026-12-14'].sort((a, b) => ctx.evKey(a).localeCompare(ctx.evKey(b)));
assert.deepEqual(ks, ['2026-12-14', '2026-12-20', '2026-12-10', '']); n++;
ok(/<select id="ofs" onchange="defOff\(\);phoneSort\(this\.value\)">/.test(html) && /\$\('dks'\)\.onchange=e=>\{defOff\(\);phoneSort\(e\.target\.value\)\}/.test(html), 'phone and computer sort stay in step');
// folding: the button says what it does and tells a screen reader whether it's open
const cl = new Set(); let label = 'לפתוח את המפרט'; const attrs = {};
const b = { closest: () => ({ classList: { contains: c => cl.has(c), toggle: (c, on) => on ? cl.add(c) : cl.delete(c) } }), setAttribute: (k, v) => { attrs[k] = String(v); }, querySelector: () => ({ set textContent(v) { label = v; } }) };
ctx.fold(b); assert.deepEqual([cl.has('open'), attrs['aria-expanded'], label], [true, 'true', 'לסגור']); n++;
ctx.fold(b); assert.deepEqual([cl.has('open'), attrs['aria-expanded'], label], [false, 'false', 'לפתוח את המפרט']); n++;
ok(/aria-controls="ob-\$\{esc\(o\.id\)\}" onclick="fold\(this\)"/.test(html) && /<div class="obody" id="ob-\$\{esc\(o\.id\)\}">/.test(html));
ok(/@media\(max-width:1099\.98px\)\{\.ord:not\(\.open\) \.obody\{display:none\}\}/.test(html), 'folded on a phone only');
ok(/@media print\{\.ox\{display:none!important\}\.ord \.obody\{display:block!important\}\}/.test(html), 'print shows it whole');
ok(/orders\.length===1\|\|o\.no===HASH\?' open':''/.test(html), 'the spec from the email link, or a lone spec, opens by itself');
// call back tomorrow: tracking only, open specs only, through the same form and save as by hand
const f = { callback_on: { value: '' }, follow_up: { value: '' }, dataset: {}, sent: 0, requestSubmit() { this.sent++; } };
ctx.tomorrow({ closest: () => ({ querySelector: () => f }) });
assert.deepEqual([f.callback_on.value, f.follow_up.value, f.sent, f.dataset.msg, f.dataset.next], ['2026-12-14', 'no_answer', 1, 'נשמר: לא ענו, לחזור מחר.', '1']); n++;
ok(/later=o=>TR&&o\.status!=='paid'&&o\.status!=='cancelled'\?/.test(html), 'only with tracking on, only for open specs');
ok(/else if\(f\.dataset\.st\)toHandled\(a,f\.dataset\.msg\);else if\(f\.dataset\.msg\)say\(f\.dataset\.msg,'ok'\);delete f\.dataset\.msg;delete f\.dataset\.next;delete f\.dataset\.st\}/.test(html)); // a plain autosave shows only "נשמר" beside the fields (UX on #491) // "tomorrow" also moves on to the next spec (admin-rep-next.test.cjs)
console.log(`ok admin busy day (${n} checks)`);
