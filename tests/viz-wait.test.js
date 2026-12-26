// Run: node tests/viz-wait.test.js   (no dependencies)
// While the picture is made (vstep()/vstepRun() in index.html): the line under "מכינים את ההדמיה" follows the clock through
// four stages and stays on the last one for a slow picture; it never says the picture is ready; one timer at a time,
// and the timer stops by itself when the picture comes or the waiting box is gone.
const fs = require('fs'), assert = require('assert/strict');
globalThis.tu = globalThis.tu || ((s) => s); // tu(): the line in the chat's language (tests/viz-lang.test.js); these tests read Hebrew
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const m = html.match(/const VSLOW=[^\n]*\nconst VSTEPS=[^\n]*\nlet VST=0;\nfunction vstep\(\)\{[^\n]*\nfunction vstepRun\(\)\{[^\n]*\n/); assert.ok(m, 'vstep() not found');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

function load(t0, now) {
  const timers = [], el = { textContent: '', hidden: true, removeAttribute(a) { if (a === 'aria-hidden') el.hidden = false; }, classList: { remove() {}, add() { el.anim = (el.anim || 0) + 1; } }, offsetWidth: 1 };
  const env = {
    VZ: { busy: true, t0 }, slowNet: () => env.slow, slow: false, Date: { now: () => env.clock }, clock: now,
    document: { querySelector: () => (env.gone ? null : el) },
    setInterval: (f) => { timers.push(f); return timers.length; }, clearInterval: (id) => { timers[id - 1] = null; },
  };
  const api = new Function(...Object.keys(env), 'const e=arguments[arguments.length-1];' + m[0].replace(/Date\.now\(\)/g, 'e.clock') + '\nreturn {vstep, vstepRun, VSTEPS, VSLOW, get VST(){return VST}};')(...Object.values(env), env);
  return { api, env, timers, el };
}

t('the line moves through the five stages with the time', () => {
  const at = (sec) => load(1000, 1000 + sec * 1000).api.vstep();
  assert.equal(at(0), 'קוראים את התמונה של המקום');
  assert.equal(at(6), 'מציבים שולחנות וכיסאות');
  assert.equal(at(13), 'מציבים שולחנות וכיסאות', 'two steps: tables and chairs take the first part');
  assert.equal(at(16), 'מוסיפים את הציוד מהרשימה');
  assert.equal(at(21), 'מוסיפים את הציוד מהרשימה');
  assert.equal(at(26), 'מלטשים את התמונה');
  assert.equal(at(39), 'מלטשים את התמונה');
  assert.equal(at(41), 'בודקים שהמקום נשאר כמו בתמונה שלכם', 'the server compares the picture with the photo (#764)');
  assert.equal(at(89), 'בודקים שהמקום נשאר כמו בתמונה שלכם', 'a slow picture stays on the last stage');
});
t('past 90 seconds (120 on a slow network) the line says honestly that it is taking longer', () => {
  const at = (sec, slow = false) => { const r = load(1000, 1000 + sec * 1000); r.env.slow = slow; return r.api.vstep(); };
  const { api } = load(0, 0);
  assert.equal(at(90), api.VSLOW); assert.equal(at(160), api.VSLOW);
  assert.equal(at(100, true), 'בודקים שהמקום נשאר כמו בתמונה שלכם', 'a slow network was told up to two minutes');
  assert.equal(at(120, true), api.VSLOW);
  assert.ok(/פחות מדקה/.test(html) && /עד שתי דקות/.test(html), 'the note under it promises less than a minute, two on a slow network');
  assert.ok(!/עוד רגע|דקה|שניות/.test(api.VSLOW), 'no promise of when');
  assert.ok(/animation:vfill 60s cubic-bezier\(\.2,\.6,\.35,1\)/.test(html), 'the bar keeps moving through a 40-second picture instead of standing at the end from 26 s');
});
t('the slow notice is read out by a screen reader; the stage names are not', () => {
  const r = load(1000, 1000); r.api.vstepRun();
  r.env.clock = 1000 + 21000; r.timers[0](); assert.equal(r.el.hidden, true);
  r.env.clock = 1000 + 91000; r.timers[0](); assert.equal(r.el.textContent, r.api.VSLOW); assert.equal(r.el.hidden, false);
});
t('no stage says the picture is ready', () => {
  const { api } = load(0, 0);
  for (const [, w] of [...api.VSTEPS, [0, api.VSLOW]]) assert.ok(!/מוכנ|הסתיים|נגמר/.test(w), w);
});
t('one timer at a time; it updates the line, then stops when the picture comes', () => {
  const r = load(1000, 1000);
  r.api.vstepRun(); r.api.vstepRun(); assert.equal(r.timers.length, 1, 'a second render does not start a second timer');
  r.env.clock = 1000 + 7000; r.timers[0](); assert.equal(r.el.textContent, 'מציבים שולחנות וכיסאות'); assert.equal(r.el.anim, 1);
  r.timers[0](); assert.equal(r.el.anim, 1, 'the same stage does not flash again');
  r.env.VZ.busy = false; r.timers[0](); assert.equal(r.timers[0], null); assert.equal(r.api.VST, 0);
});
t('the timer stops when the waiting box is gone, and the next render starts it again', () => {
  const r = load(0, 0); r.api.vstepRun(); r.env.gone = true; r.timers[0]();
  assert.equal(r.api.VST, 0); r.api.vstepRun(); assert.equal(r.timers.length, 2);
});
t('the line has its own small style block and is still under reduced motion', () => {
  const css = html.match(/\/\* viz-view: loading \*\/[\s\S]*?\/\* \/viz-view: loading \*\//); assert.ok(css);
  assert.ok(/prefers-reduced-motion:reduce\)\{\.vwait \.vst\.nx\{animation:none\}/.test(css[0]));
});
console.log(n + ' tests passed');
