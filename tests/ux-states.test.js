// Run: node tests/ux-states.test.js   (no dependencies)
// UX 14.12, empty / error / slow states pass (caesar/ux-states-14-12.md):
// - the sign-up and code calls end after 20 seconds instead of leaving the button dead on a weak network
// - a call that timed out says the network is slow, not that there is no connection
// - the main button shows the busy look while the server answers, and gets its look back after
// - a send that takes more than 12 seconds says it is still on its way
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };
const line = (re) => { const m = html.match(re); assert.ok(m, 'not found: ' + re); return m[0]; };
const NET = new Function(line(/const NET_MSG=[^\n]*/) + '\nreturn NET_MSG;')();
const tmo = (AS) => new Function('AbortSignal', line(/const tmo=[^\n]*/) + '\nreturn tmo(5);')(AS);

ok('a timed-out call reads as a slow network', () => {
  assert.match(NET({ name: 'TimeoutError' }), /איטית/);
  assert.match(NET({ name: 'AbortError' }), /איטית/);
  assert.match(NET(new TypeError('Failed to fetch')), /אין חיבור/);
  assert.match(NET(null), /אין חיבור/);
});
ok('no AbortSignal.timeout (iOS 15) just waits, as before', () => {
  assert.equal(tmo({}), undefined);
  assert.equal(tmo({ timeout: (ms) => 'sig' + ms }), 'sig5');
});
ok('join and verify pass a time limit and show the busy button', () => {
  const join = line(/async function join\(\)[\s\S]*?\nconst firstName/);
  assert.ok(join.includes("call('join',Object.assign({email:v,phone:t,lang:UIL()},human?{human}:{}),tmo(20000))")); // the start screen's language goes too: the code mail is in it (26.12)
  assert.ok(join.includes("S.busy=true;jBusy(1,'שולחים קוד למייל…')"));
  assert.equal((join.match(/S\.busy=false;jBusy\(0\)/g) || []).length, 2, 'both ways out give the button back');
  assert.ok(join.includes("toast(NET_MSG(ne),'warn')"));
  const ver = line(/async function verifyCode\(\)[\s\S]*?\n  if\(!r\)[^\n]*/);
  assert.ok(ver.includes(',tmo(20000))') && ver.includes("jBusy(1,'בודקים את הקוד…')") && ver.includes('S.busy=false;jBusy(0)') && ver.includes('NET_MSG(ne)'));
});
ok('jBusy sets and clears aria-busy and a spoken name on the form button', () => {
  const attrs = {}, b = { setAttribute: (k, v) => { attrs[k] = v }, removeAttribute: (k) => { delete attrs[k] } };
  const jb = new Function('document', line(/function jBusy\(on,say\)[^\n]*/) + '\nreturn jBusy;')({ querySelector: () => b });
  jb(1, 'בודקים את הקוד…'); assert.equal(attrs['aria-busy'], 'true'); assert.equal(attrs['aria-label'], 'בודקים את הקוד…', 'a screen reader hears what is happening');
  jb(0); assert.equal(attrs['aria-busy'], undefined); assert.equal(attrs['aria-label'], undefined, 'the button gets its own name back');
  const none = new Function('document', line(/function jBusy\(on,say\)[^\n]*/) + '\nreturn jBusy;')({ querySelector: () => null });
  none(1); // no button on screen: nothing breaks
});
ok('a slow send says it is still on its way, and the note stops when the answer comes', () => {
  const po = line(/async function placeOrder\(\)[\s\S]*?\nasync function|async function placeOrder\(\)[\s\S]*$/);
  assert.ok(po.includes("const slowT=setTimeout(") && po.includes("tu('עוד רגע, המפרט בדרך…')},12000)"));
  assert.ok(po.includes('clearTimeout(slowT);if(r&&r.status===401)'));
});
console.log(n + ' passed');
