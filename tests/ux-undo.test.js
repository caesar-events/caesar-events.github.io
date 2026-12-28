// Run: node tests/ux-undo.test.js. Taking a piece off the list (UX sprint 25.12): the notice says what came off and
// carries one button, "להחזיר", for 5 seconds; pressing it puts the piece back. A chair or table swap is not a removal.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), css = fs.readFileSync(__dirname + '/../ui/ui.css', 'utf8');
const lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
const cut = (a) => { const i = html.indexOf(a); assert.ok(i > 0, a); let d = 0, k = html.indexOf('{', i); for (; k < html.length; k++) { if (html[k] === '{') d++; else if (html[k] === '}' && !--d) break } return html.slice(i, k + 1) };
const src = cut('function choose(id){') + '\n' + cut('function undoToast(id,back,nm){');
const run = (ids) => {
  const on = { bar: true, heat: false }, log = [], t = { dataset: {}, parts: [], append(...p) { this.parts.push(...p) } };
  const env = {
    CAT: {}, closeSheet() {}, CHAIRS: ['ch'], TABLES: ['tb'], EXTRAS: ['bar'], modelOn: () => false, S: { pick: {} },
    isOn: (id) => !!on[id], setPick: (k, id) => { on[id] = !on[id]; log.push('x:' + id) }, setAdd: (id) => { on[id] = !on[id]; log.push('a:' + id) },
    justRow() {}, uiNm: (id) => ({ bar: 'בר משקאות' })[id] || '', pn: (id) => id, tu: (s) => s,
    toast: (m) => { t.msg = m; t.parts = [] }, hideToast: () => { t.hidden = 1 }, $: () => t, toastT: 0, setTimeout: (f, ms) => { t.ms = ms; return 1 }, clearTimeout() {},
    document: { createElement: () => ({}) },
  };
  const choose = new Function('env', 'with(env){' + src + ';return choose}')(env);
  ids.forEach((i) => choose(i));
  return { on, log, t };
};
let r = run(['bar']);
assert.equal(r.on.bar, false, 'the bar came off');
assert.equal(r.t.msg, 'הסרנו מהרשימה: בר משקאות', 'the notice names the piece');
assert.equal(r.t.dataset.k, 'undo'); assert.equal(r.t.ms, 8000, 'eight seconds to put it back');
const b = r.t.parts.find((p) => typeof p === 'object');
assert.equal(b.textContent, 'להחזיר');
// focus or a finger on the button holds the notice; leaving it gives three more seconds (accessibility pass 25.12)
assert.equal(typeof b.onfocus, 'function'); assert.equal(b.onfocus, b.onpointerenter); b.onblur(); assert.equal(r.t.ms, 3000, 'three seconds after leaving the button');
b.onclick(); assert.equal(r.on.bar, true, 'pressing it puts the bar back'); assert.equal(r.t.hidden, 1);
r = run(['heat']);
assert.equal(r.on.heat, true); assert.equal(r.t.msg, undefined, 'adding a piece shows no undo notice');
r = run(['ch']);
assert.equal(r.t.msg, undefined, 'a chair choice shows no undo notice');
assert.ok(/\.toast\[data-k=undo\]\{pointer-events:auto\}/.test(css), 'the button in the notice can be pressed');
assert.ok(lang.includes("'הסרנו מהרשימה:':['Removed from the list:',") && lang.includes("'להחזיר':['Put back',"), 'en/ru/ar');
console.log('ux-undo: ok');
