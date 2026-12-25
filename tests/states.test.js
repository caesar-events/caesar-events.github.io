// Run: node tests/states.test.js. The moments when things go wrong or wait (design round 9): one notice that stays,
// the offline strip, the daily image limit sending without a picture, and the admin empty lists.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), admin = fs.readFileSync(__dirname + '/../admin.html', 'utf8');
const grab = (src, re) => { const m = src.match(re); assert.ok(m, 'missing: ' + re); return m[0]; };
const esc = grab(html, /const esc=t=>.*?;\n/), NI = grab(html, /const NI=\{.*?\};\n/), notice = grab(html, /const notice=.*?;\n/), ANN = grab(html, /const ANN=new Set\(\);/);
const N = new Function(esc + NI + ANN + notice + 'return notice;')();
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };

t('a problem notice is an alert with a title, a sentence and the warm-red tone', () => {
  const h = N('ההדמיה לא נוצרה', 'נסו שוב.', 'prob');
  assert.ok(h.includes('class="notice prob"') && h.includes('role="alert"') && h.includes('<b>ההדמיה לא נוצרה</b>') && h.includes('<p>נסו שוב.</p>'));
});
t('a problem notice that stays is announced once, then redraws quietly', () => {
  assert.ok(N('once', 'b', 'prob').includes('role="alert"')); const again = N('once', 'b', 'prob');
  assert.ok(!again.includes('role=') && again.includes('class="notice prob"'));
  assert.ok(html.includes("ANN.clear();PHOTO_ERR=") && html.includes("VZ.err='';ANN.clear();"), 'a new attempt can be announced again');
});
t('focus lands on the way forward of a newly shown problem notice', () => {
  assert.ok(/function render\(\)\{[^\n]*\.notice\[data-new\] \.na button[^\n]*nb\.focus\(\)/.test(html));
});
t('an information or waiting notice is a status, not an alert', () => {
  assert.ok(N('x', '', '').includes('role="status"')); assert.ok(N('x', '', 'wait').includes('role="status"'));
  assert.ok(!N('x', '', '').includes('<p>'), 'no empty sentence');
});
t('words from the server are escaped', () => {
  assert.ok(N('<b>', '<script>', 'prob').includes('&lt;script&gt;') && !N('<b>', '<script>', 'prob').includes('<script>'));
});
t('an action sits under the sentence', () => { assert.ok(N('t', 'b', 'prob', '<button>ok</button>').includes('<div class="na"><button>ok</button></div>')); });
t('a photo that can\'t be used is told on the photo screen, and a new photo clears it', () => {
  assert.ok(/PHOTO_ERR=\{t:'התמונה לא נפתחה'/.test(html) && /PHOTO_ERR=\{t:'לא מצאנו רצפה פנויה בתמונה'/.test(html));
  assert.ok(/photo:\(\)=>`[^`]*\$\{PHOTO_ERR\?notice\(/.test(html)); assert.ok(html.includes('PHOTO_ERR=null;ANN.clear();if(S.photo)URL.revokeObjectURL'));
  assert.ok(html.includes(`PHOTO_ERR.again?\`<button class="vb vzb go" onclick="$('\${DESK?'fcam':'fgal'}').click()">לנסות תמונה אחרת</button>\``), 'no free floor offers another picture');
  assert.ok(html.includes("plan.reason&&plan.reason.length<=90?plan.reason:"), 'a long sentence from the AI falls back to ours');
});
t('the daily image limit goes on to the spec without a picture, not to try again', () => {
  const s = grab(html, /const lim=VZ\.code===429[\s\S]*?const errAct=.*\n/);
  assert.ok(s.includes(`go('checkout')`) && s.includes(">${tu('להמשיך למפרט')}<") && !s.includes('לשלוח') && s.includes(`lim?tu('נגמרו ההדמיות להיום'):lost?tu('ההדמיה עוד בדרך'):twice?tu('ההדמיה לא נוצרה גם הפעם'):tu('ההדמיה לא נוצרה')`));
  assert.ok(html.includes('VZ.code=r.status;if(r.status===429)'));  const body = s.match(/notice\((?:lim&&VZ\.paused\?tu\(VIZ_PAUSED\[0\]\):)?lim\?tu\('[^']+'\):lost\?tu\('[^']+'\):twice\?tu\('[^']+'\):tu\('[^']+'\),(.*?),lim\?'':'prob','',lim\?'wait':''\)/)[1];
  assert.ok(s.includes("lim?'':'prob','',lim?'wait':''"), 'the daily limit is information, not a problem');
  const vz = { code: 500, err: 'ההדמיה לא נוצרה הפעם. נסו שוב, ואם זה חוזר, אפשר לשלוח את המפרט גם בלי הדמיה.' }, lim = false;
  const F = (...extra) => new Function('VZ', 'lim', 'twice', 'has', 'tu', ...extra, 'return ' + body), I = (x) => x;
  assert.equal(F()(vz, lim, false, true, I).startsWith('נסו שוב'), true, 'the body does not repeat the title');
  assert.ok(!(F()({ err: 'x' }, true, false, true, I) + F()({ err: 'x' }, true, false, false, I)).includes('נגמרו'), 'the limit body does not repeat the title');
  const PAUSED = ['ההדמיות לא זמינות כרגע', 'אפשר להמשיך למפרט בלי הדמיה, והנציג יחזור אליכם כרגיל.'];
  assert.equal(F('VIZ_PAUSED')({ err: 'x', paused: true }, true, false, true, I, PAUSED), PAUSED[1], 'pictures paused (incident playbook): no "try tomorrow"');
  assert.ok(html.includes("VZ.paused=r.status===429&&!!d&&d.error==='paused'") && s.includes('lim&&VZ.paused?tu(VIZ_PAUSED[0])'), 'a paused answer has its own title');
  assert.ok(s.includes("twice=bad&&!lim&&!has&&VZ.code!==422&&VZ.code!=='floor'"), 'twice wording only with no older picture on screen, and never for no free floor');
});
t('no connection is a strip that stays until it\'s back', () => {
  assert.ok(html.includes('id="offbar"') && html.includes(`addEventListener('offline',()=>offbar(false))`) && html.includes('offbar(true);toast('));
});
t('admin empty lists say what will appear there', () => {
  const e = new Function('esc', grab(admin, /const EI=\{.*?\};\n/) + grab(admin, /const empty=.*?;\n/) + 'return empty;')(s => String(s).replace(/</g, '&lt;'));
  const h = e('עוד לא נשלחו מפרטים', 'מפרט חדש יופיע כאן', 'doc'); assert.ok(admin.includes("'מפרט חדש יופיע כאן כשלקוח ישלח אותו מהאפליקציה.'"));
  assert.ok(h.includes('class="empty"') && h.includes('<b>עוד לא נשלחו מפרטים</b>') && h.includes('<svg'));
  assert.ok(e('x', '', 'chart', 1).includes('class="empty in"'));
  assert.ok(!/<small>עוד לא נשלחו מפרטים/.test(admin));
});
console.log(n + ' tests passed');
