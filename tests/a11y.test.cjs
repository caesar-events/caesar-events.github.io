// Screen-reader checks for the spec screen: real headings, quiet ✓/✕ marks, an old message that leaves,
// and a send button that works with a plain tap (VoiceOver), still with a second tap so a stray tap sends nothing.
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const spec = fs.readFileSync(path.join(root, 'spec/spec.js'), 'utf8');
let n = 0; const t = (name, fn) => { fn(); n++; };

t('section titles are headings', () => {
  for (const w of ['לאן ומתי', 'מה כלול', 'מה לא כלול']) assert.ok(html.includes(`<h3 class="lbl"`) && new RegExp(`<h3 class="lbl"[^>]*><span>(?:${w}|\\$\\{tu\\('${w}'\\)\\})</span></h3>`).test(html), w);
  for (const w of ['מה שבחרתם', 'מה שהוספנו בשבילכם']) assert.ok(spec.includes(`<h3 class="lbl"><span>\${T('${w}')}</span></h3>`), w); // through T: the screens follow the chat's language
  assert.ok(!/<div class="lbl"><span>(לאן ומתי|מה כלול|מה לא כלול)</.test(html));
  assert.ok(/<ul class="inc" aria-labelledby="inc-yes">/.test(html) && /<ul class="inc no" aria-labelledby="inc-no">/.test(html));
});

t('the ✓ and ✕ marks are hidden from screen readers', () => {
  assert.ok(html.includes('content:"✓"/"";') && html.includes('content:"✕"/"";'));
});

t('the drawn icons on product rows and cards are hidden from screen readers (design round 20 audit)', () => {
  assert.ok(!/<span class="gl">/.test(html) && !/<span class="gl">/.test(spec), 'every span.gl carries aria-hidden');
  // the drawn icons (a piece's own drawing, twice, and the empty slot on engine lines) and the group icon for a piece with no picture
  assert.equal((html.match(/<span class="gl" aria-hidden="true">/g) || []).length, 3);
  assert.equal((html.match(/<span class="gl ph" aria-hidden="true">/g) || []).length, 1);
  assert.ok(spec.includes('<span class="gl" aria-hidden="true"></span>'));
});

// pull a function out of the page by name, up to its matching closing brace
const grab = (name) => { const i = html.indexOf(`function ${name}(`); assert.ok(i >= 0, name); let d = 0;
  for (let j = html.indexOf('{', i); j < html.length; j++) { if (html[j] === '{') d++; else if (html[j] === '}' && !--d) return html.slice(i, j + 1); } };

function page() {
  const el = (id) => ({ id, textContent: '', dataset: {}, attrs: {}, cls: new Set(),
    classList: { add(c) { this.o.cls.add(c) }, remove(c) { this.o.cls.delete(c) }, contains(c) { return this.o.cls.has(c) } },
    setAttribute(k, v) { this.attrs[k] = v }, parentElement: null });
  const els = { toast: el('toast'), knob: el('knob') }; for (const e of Object.values(els)) e.classList.o = e;
  const lab = el('lab'); lab.textContent = 'החליקו כדי לשלוח לנציג';
  els.knob.parentElement = { querySelector: () => lab };
  const timers = []; let now = 1000, sent = 0;
  const ctx = { S: { scr: 'checkout', busy: false }, $: (id) => els[id], Date: { now: () => now },
    setTimeout: (f, ms) => { timers.push({ f, at: now + ms }); return timers.length }, clearTimeout: () => {},
    placeOrder: () => { sent++ }, swLast: 0, sendArm: 0, toastT: 0, toastC: 0 };
  vm.createContext(ctx);
  vm.runInContext(`var tu=s=>s,swLast=0,sendArm=0,toastT,toastC;${grab('toast')}${grab('hideToast')}${grab('sendTap')}`, ctx);
  const tick = (ms) => { now += ms; for (const x of timers.splice(0)) if (x.at <= now) x.f(); else timers.push(x); };
  return { ctx, els, lab, tick, sent: () => sent };
}

t('a tap asks for a second tap, and the second tap sends', () => {
  const p = page();
  p.ctx.sendTap({ detail: 1 });
  assert.equal(p.sent(), 0);
  assert.equal(p.lab.textContent, 'הקישו שוב כדי לשלוח');
  assert.match(p.els.knob.attrs['aria-label'], /הקשה שנייה/);
  p.tick(2000); p.ctx.sendTap({ detail: 1 });
  assert.equal(p.sent(), 1);
});

t('a single tap that is not followed up sends nothing and the button goes back', () => {
  const p = page();
  p.ctx.sendTap({ detail: 1 }); p.tick(6200);
  assert.equal(p.lab.textContent, 'החליקו כדי לשלוח לנציג');
  assert.equal(p.els.knob.attrs['aria-label'], 'לשלוח לנציג');
  p.ctx.sendTap({ detail: 1 }); assert.equal(p.sent(), 0);
});

t('the keyboard sends at once; a drag that already ended is not a tap', () => {
  const p = page(); p.ctx.sendTap({ detail: 0 }); assert.equal(p.sent(), 1);
  const q = page(); vm.runInContext('swLast=120', q.ctx); q.ctx.sendTap({ detail: 1 }); assert.equal(q.sent(), 0);
  assert.equal(q.lab.textContent, 'החליקו כדי לשלוח לנציג');
  const r = page(); r.ctx.S.scr = 'join'; r.ctx.sendTap({ detail: 0 }); assert.equal(r.sent(), 0);
});

t('a hidden message leaves the status area', () => {
  const p = page();
  p.ctx.toast('כתבו מייל, כדי שנוכל לשלוח לכם את המפרט');
  assert.ok(p.els.toast.textContent);
  p.ctx.hideToast(); p.tick(300);
  assert.equal(p.els.toast.textContent, '');
  p.ctx.toast('כתבו מייל, כדי שנוכל לשלוח לכם את המפרט'); p.tick(10000); p.tick(300);
  assert.equal(p.els.toast.textContent, '', 'it also leaves when it times out');
});

t('the email and phone fields clear their own message, and the knob uses sendTap', () => {
  assert.ok(/id==='em'&&\/מייל\//.test(html) && /id==='ph'&&\/טלפון\//.test(html));
  assert.ok(html.includes('onclick="sendTap(event)"') && !html.includes('if(event.detail===0)placeOrder()'));
});

console.log(`${n} accessibility tests passed`);
