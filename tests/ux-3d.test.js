// Run: node tests/ux-3d.test.js   (no dependencies)
// UX 13.12, walk of the 3D item view and "see it in your place" (caesar/ux-3d-ar-13-12.md):
// - the line under the model never tells someone on a phone to "open the page on a phone"
// - inside an app's own browser it names Safari or Chrome, where the camera view works
// - a device that can't draw 3D is not offered the 3D button at all
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };
const line = (re) => { const m = html.match(re); assert.ok(m, 'not found: ' + re); return m[0]; };
const hint = new Function(line(/const M3_HINT=[^\n]*/) + '\nreturn M3_HINT;')();
const inapp = (ua) => new Function('navigator', line(/const INAPP=[^\n]*/) + '\nreturn INAPP();')({ userAgent: ua });

ok('a phone with the camera view is told how to place the item', () => {
  assert.match(hint(true, false, false), /לחצו על הכפתור כדי להניח אותו על הרצפה דרך המצלמה/);
});
ok('a computer is sent to a phone', () => {
  assert.match(hint(false, true, false), /פתחו את הדף בטלפון/);
});
ok('a phone without the camera view is told so, and never "open on a phone"', () => {
  const t = hint(false, false, false);
  assert.match(t, /במכשיר הזה אי אפשר להניח אותו דרך המצלמה/); assert.doesNotMatch(t, /בטלפון/);
});
ok('inside an app browser it names Safari or Chrome', () => {
  const t = hint(false, false, true);
  assert.match(t, /בספארי או בכרום/); assert.doesNotMatch(t, /בטלפון/);
});
ok('app browsers are recognised, ordinary browsers are not', () => {
  assert.equal(inapp('Mozilla/5.0 (iPhone) Instagram 300.0'), true);
  assert.equal(inapp('Mozilla/5.0 (Linux; Android 14) [FBAN/EMA;FBAV/400]'), true);
  assert.equal(inapp('Mozilla/5.0 (iPhone) Version/17.0 Mobile Safari/604.1'), false);
  assert.equal(inapp('Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile Safari/537.36'), false);
});
ok('the 3D button shows only where 3D can be drawn', () => {
  assert.match(html, /\$\{M3\[id\]&&has3d\(\)\?`<button id="b3d"/);
});
ok('a refused camera says how to allow it and that the model still turns', () => {
  assert.match(html, /אם לא אישרתם גישה למצלמה, אפשר לאשר אותה בהגדרות הדפדפן ולנסות שוב/);
});
ok('the 360 limit message says the pictures for today are used up and the picture stays', () => {
  assert.match(html, /אי אפשר ליצור מבט מסביב היום, כי ההדמיות של היום נגמרו\. ההדמיה שיש לכם נשארת/);
});
console.log(n + ' tests passed');
