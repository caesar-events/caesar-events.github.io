// UX rep-friction cut 4 (ux-rep-friction-13-12.md): writing down the call takes one step. No save button: each field saves when it
// changes, "לא ענו, לחזור" fills tomorrow when no call-back date is set, the note also saves a moment after typing stops,
// and a change during a save is sent right after it with the fields as they are then.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const grab = re => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };
let n = 0; const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; }, ok = (c, m) => { assert.ok(c, m); n++; };
const timers = [];
const ctx = { window: { TODAY: '2026-12-31' }, setTimeout: (fn, ms) => { timers.push([fn, ms]); return timers.length; }, clearTimeout: id => { if (timers[id - 1]) timers[id - 1][0] = null; } };
vm.createContext(ctx);
vm.runInContext(grab(/const nextDay=[^\n]*\n[\s\S]*?\nfunction trackEdit\([^\n]*/), ctx);
const form = () => { const sv = { textContent: 'נשמר' }; return { callback_on: { value: '' }, sent: 0, sv, requestSubmit() { this.sent++; }, querySelector: q => (q === '.tsv' ? sv : null) }; };
// "didn't answer" with no date: tomorrow, across the year's end; with a date already set the rep's date stays
let f = form();
ctx.autoTrack(f, { target: { name: 'follow_up', value: 'no_answer' } });
eq([f.callback_on.value, f.sent], ['2027-01-01', 1]);
f = form(); f.callback_on.value = '2027-01-05';
ctx.autoTrack(f, { target: { name: 'follow_up', value: 'no_answer' } });
eq([f.callback_on.value, f.sent], ['2027-01-05', 1]);
f = form(); ctx.autoTrack(f, { target: { name: 'follow_up', value: 'in_talk' } }); eq([f.callback_on.value, f.sent], ['', 1], 'talked: no date filled');
// the date saves once it's a whole date; a year still being typed (0002) waits; clearing it saves
f = form(); ctx.autoTrack(f, { target: { name: 'callback_on', value: '0002-12-14' } }); eq(f.sent, 0);
ctx.autoTrack(f, { target: { name: 'callback_on', value: '2026-12-20' } }); eq(f.sent, 1);
ctx.autoTrack(f, { target: { name: 'callback_on', value: '' } }); eq(f.sent, 2);
// name and note save on change (leaving the field); a change with no field name (the form itself) sends nothing
f = form(); ctx.autoTrack(f, { target: { name: 'handler', value: 'דנה' } }); ctx.autoTrack(f, { target: { name: 'rep_note', value: 'x' } }); ctx.autoTrack(f, { target: {} }); eq(f.sent, 2);
// typing clears "נשמר"; typing the note saves 2 seconds after the last key, and leaving the field cancels that wait
f = form(); timers.length = 0;
ctx.trackEdit(f, { target: { name: 'handler' } }); eq([f.sv.textContent, timers.length], ['', 0], 'typing a name waits for leaving the field');
ctx.trackEdit(f, { target: { name: 'rep_note' } }); ctx.trackEdit(f, { target: { name: 'rep_note' } });
eq([timers.length, timers[0][0], timers[1][1]], [2, null, 2000], 'each key restarts the wait');
ctx.autoTrack(f, { target: { name: 'rep_note', value: 'x' } }); eq([f.sent, timers[1][0]], [1, null], 'leaving the note saves once, not twice');
// wiring: the form saves on change and on typing, no save button is left, the saved sign is a status line
ok(/<form class="tr" onsubmit="saveTrack\(event,'\$\{o\.id\}'\)" onchange="autoTrack\(this,event\)" oninput="trackEdit\(this,event\)"/.test(html));
const tf = grab(/function trackForm\(o\)[\s\S]*?<\/form>`\}/);
ok(!/<button/.test(tf), 'no save button in the tracking form');
ok(/<small class="tsv" role="status"><\/small>/.test(tf));
// a save while another is on its way waits and goes after it; success says "נשמר", failure "לא נשמר"
ok(/async function saveTrack\(ev,id\)\{ev\.preventDefault\(\);const f=ev\.target;if\(f\._busy\)\{f\._again=1;return\}f\._busy=1;/.test(html));
ok(/f\._busy=0;if\(f\._again\)\{f\._again=0;f\.requestSubmit\(\)\}\}/.test(html));
ok(/if\(sv\)sv\.textContent='נשמר';deskSync\(a\);/.test(html) && /if\(sv\)sv\.textContent='לא נשמר'\}/.test(html));
ok(/else if\(f\.dataset\.msg\)say\(f\.dataset\.msg,'ok'\)/.test(html), 'an autosave pops no message; only "tomorrow" (which moves on) and failures do');
console.log(`ok admin track autosave (${n} checks)`);
