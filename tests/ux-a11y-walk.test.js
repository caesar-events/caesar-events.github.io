// Run: node tests/ux-a11y-walk.test.js. The accessibility walk of 13.12 (caesar/ux-a11y-walk-13-12.md):
// sign-up errors stay under the fields and point at their field, the short-screen rule hides no fine print
// but the old dark hero's, and each colour group names its item.
const fs = require('fs'), assert = require('assert/strict');
const html = (fs.readFileSync(__dirname + '/../index.html', 'utf8') + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */);
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const line = re => { const m = html.match(re); assert.ok(m, 'missing in index.html: ' + re); return m[0]; };

const el = () => ({ a: {}, text: '', focused: false, setAttribute(k, v) { this.a[k] = String(v); }, removeAttribute(k) { delete this.a[k]; }, getAttribute(k) { return k in this.a ? this.a[k] : null; }, focus() { this.focused = true; }, set textContent(v) { this.text = v; }, get textContent() { return this.text; } });
function page() {
  const d = { em: el(), ph: el(), jerr: el() }, toasts = [];
  const src = line(/function joinErr\(.*\n/) + line(/function joinOk\(.*\n/);
  const f = new Function('$', 'toast', src + 'return {joinErr,joinOk};')(k => d[k] || null, m => toasts.push(m));
  return { d, toasts, ...f };
}

t('a missing email shows under the fields, marks the email field and moves focus there', () => {
  const p = page(); p.joinErr('em', 'כתבו מייל, כדי שנוכל לשלוח לכם את המפרט.');
  assert.equal(p.d.jerr.text, 'כתבו מייל, כדי שנוכל לשלוח לכם את המפרט.');
  assert.equal(p.d.em.a['aria-invalid'], 'true'); assert.equal(p.d.em.a['aria-describedby'], 'jerr'); assert.ok(p.d.em.focused);
  assert.equal(p.toasts.length, 0, 'no toast that vanishes');
});
t('a phone error moves the mark from the email field to the phone field', () => {
  const p = page(); p.joinErr('em', 'x'); p.joinErr('ph', 'y');
  assert.equal(p.d.em.getAttribute('aria-invalid'), null); assert.equal(p.d.ph.a['aria-invalid'], 'true'); assert.equal(p.d.jerr.text, 'y');
});
t('typing in the marked field clears the error; typing in another field leaves it', () => {
  const p = page(); p.joinErr('ph', 'y'); p.joinOk(p.d.em); assert.equal(p.d.jerr.text, 'y');
  p.joinOk(p.d.ph); assert.equal(p.d.jerr.text, ''); assert.equal(p.d.ph.getAttribute('aria-invalid'), null);
});
t('every sign-up field error goes through joinErr, not a toast', () => {
  const j = line(/async function join\(\)\{[\s\S]*?S\.busy=true;/);
  for (const m of ['כתבו מייל', 'כתבו טלפון', 'המייל לא נראה שלם', 'מספר הטלפון לא נראה שלם']) assert.ok(new RegExp("joinErr\\('(em|ph)','" + m).test(j), m);
  assert.ok(/<\/div><p class="v2-err jerr" id="jerr" role="alert"><\/p>/.test(html));
  assert.equal((html.match(/oninput="joinOk\(this\)[;"]/g) || []).length, 2); // the field also keeps what was typed (UX 28.12)
});
t('on a short screen only the old dark hero hides its fine print; the home line with privacy and accessibility stays', () => {
  assert.ok(html.includes('@container (max-height:640px){.hero.dark .fine{display:none}'));
  assert.ok(!/@container \(max-height:640px\)\{\.fine\{display:none\}/.test(html));
  assert.ok(!html.includes('.hero.dark.plain .fine{display:none}'));
  assert.ok(html.includes('.hero.dark.plain .fine{display:block}'));
});
t('each colour group says which item it colours', () => {
  assert.ok(line(/const swatches=.*\n/).includes('aria-label="${tu(\'צבע\')}: ${esc(uiNm(id)||(P[id]||{}).n||\'\')}"'));
});
console.log(n + ' tests passed');
