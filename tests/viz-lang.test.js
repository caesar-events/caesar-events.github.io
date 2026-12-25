// Run: node tests/viz-lang.test.js — the picture of the event follows the chat's language (14.12).
// 1. The lines kept in Hebrew in code (VZ.err, LOST_MSG, VSTEPS, VSLOW, the 3D lines, ROOM_LINE, the share caption) have
//    English, Russian and Arabic in chat/lang.js, with no Hebrew left, and each is shown through tu().
// 2. The picture's own functions (shot's picture block, pano, vizOpen, saveViz, open3d) say nothing in Hebrew
//    outside tu(): a new line added there without a translation fails here.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('index.html', 'utf8');
const ctx = vm.createContext({});
for (const f of ['words', 'questions', 'lang']) vm.runInContext(fs.readFileSync(`chat/${f}.js`, 'utf8'), ctx, { filename: f });
const TR = vm.runInContext('TR', ctx);
const HE = /[֐-׿]/;
let n = 0;
const ok = (s) => {
  assert.ok(TR[s], 'no translation for: ' + s);
  TR[s].forEach((t, i) => assert.ok(t && !HE.test(t), `${['en', 'ru', 'ar'][i]} for "${s}" is empty or still Hebrew`));
};
// 1. lines kept in Hebrew in code
const STRIP = /^ההדמיה לא (נוצרה|הגיעה) הפעם\. /;
const errs = [...html.matchAll(/VZ\.err=(?:[^';]*:)?'([^']+)'/g)].map((m) => m[1]);
assert.ok(errs.length >= 4, 'found the picture errors: ' + errs.length);
for (const e of errs) { ok(e); ok(e.replace(STRIP, '')); }
const one = (name) => { const m = html.match(new RegExp(`(?:const |,)${name}='([^']+)'`)); assert.ok(m, name); return m[1]; };
const paused = html.match(/const VIZ_PAUSED=(\[[^\]]+\])/);
assert.ok(paused, 'VIZ_PAUSED'); for (const s of vm.runInNewContext(paused[1])) ok(s);
const hint = vm.runInNewContext(html.match(/const M3_HINT=(\([^\n]*?);\n/)[1]); // every phone, computer and in-app browser
for (const ar of [true, false]) for (const desk of [true, false]) for (const inapp of [true, false]) ok(hint(ar, desk, inapp));
for (const k of ['LOST_MSG', 'VSLOW', 'M3_NO', 'M3_SLOW']) { const s = one(k); ok(s); ok(s.replace(STRIP, '')); }
const steps = html.match(/const VSTEPS=(\[[^\n;]+\]);/);
for (const [, s] of vm.runInNewContext(steps[1])) ok(s);
const room = html.match(/const ROOM_LINE=\(\)=>[^?]+\?'([^']+)':'([^']+)'/);
ok(room[1]); ok(room[2]);
const share = vm.runInNewContext(html.match(/const SHARE_TXT=('[^']+')/)[1]);
ok(share);
TR[share].forEach((t) => assert.ok(t.endsWith('\nhttps://caesar-events.github.io/'), 'the link stays in the caption: ' + t));
n++;
for (const use of ['toast(tu(VZ.err)', 'tu(VZ.err.replace(', 'textContent=tu(VSLOW)', '${tu(v)}</span>', 't=tu(v)', 'textContent=tu(M3_NO)', 'textContent=tu(M3_SLOW)', 'text:tu(SHARE_TXT)', 'tu(VIZ_PAUSED[0])', 'tu(VIZ_PAUSED[1])', 'tu(M3_HINT('])
  assert.ok(html.includes(use), 'shown through tu(): ' + use);
assert.equal(html.split('toast(tu(ROOM_LINE()))').length - 1, 2, 'both room toasts');
assert.ok(!/toast\(ROOM_LINE\(\)\)/.test(html), 'no room toast left in Hebrew');
n++;
// 2. no bare Hebrew in the picture's functions
function body(start, end) {
  const a = html.indexOf(start); assert.ok(a >= 0, start);
  const b = html.indexOf(end, a + start.length); assert.ok(b > a, end);
  return html.slice(a, b);
}
const parts = {
  shot: body("if(mode==='toggle'&&VZ.on){", "const layer=mode==='empty'"),
  pano: body('async function pano(){', 'async function realistic('),
  realistic: body('async function realistic(', 'function vizFails('),
  save: body('async function saveViz(', 'function vizOpen('),
  vizOpen: body('function vizOpen(', 'function panoOk('),
  open3d: body('async function open3d(', 'function unitQty('),
  item3d: body('<button id="b3d"', '</button>'),
};
for (const [name, src] of Object.entries(parts)) {
  const left = src
    .replace(/\/\/[^\n]*/g, '') // comments
    .replace(/const VIZ_PAUSED=\[[^\]]*\]/, '') // kept in Hebrew, shown through tu() (checked above)
    .replace(/const STOP_B=[^\n]*\nconst stopSay=[^\n]*/, '') // the same: tu(w[0]), tu(w[1]), tu(AGAIN_B)
    .replace(/NOFLOOR_T='[^']*',NOFLOOR_B='[^']*'/, '') // kept in Hebrew, shown through tu() (tests/floor-phone.test.js)
    .replace(/tu\('[^']*'\)/g, '') // translated lines
    .replace(STRIP.toString().slice(1, -1), '') // the prefix the notice drops
    .replace(/VZ\.err=(?:[^';]*:)?'[^']*'/g, '') // stored in Hebrew, shown through tu()
    .replace(/<button class="vb" style="background:#7a5" onclick="chain\(\)">[^<]*<\/button>/, ''); // a test-only button
  const he = left.match(/[^\n]{0,30}[֐-׿][^\n]{0,30}/);
  assert.ok(!he, `${name}: Hebrew outside tu(): ${he && he[0]}`);
}
n++;
console.log(`viz lang: ${n} checks passed, ${errs.length} picture errors and ${Object.keys(parts).length} picture functions checked`);
