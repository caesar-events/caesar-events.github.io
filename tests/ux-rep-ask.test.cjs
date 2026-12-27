// UX 13.12 (rep audit, caesar/ux-rep-friction-13-12.md): the desk card's "לשאול כשמתקשרים ללקוח" block holds everything to raise
// on the call, as the rep email does: the call-back reason, chat questions, what the phone noticed, over 100 guests and the
// lines that wait for the customer's yes.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const pick = name => { const m = html.match(new RegExp('function ' + name + '\\([^)]*\\)\\{.*\\n')); assert.ok(m, name + ' is in admin.html'); return m[0]; };
const ctx = { esc: t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) };
vm.createContext(ctx); vm.runInContext(html.match(/const nj=.*\n/)[0] + pick('noteParts') + pick('askLines'), ctx);
const lines = [{ name: 'שולחן', q: 3 }, { name: 'פטריית חימום', q: 4, optional: true }, { name: 'מפה', q: 3, optional: true }];
const full = ctx.askLines({ note: 'שאלה מהשיחה: אפשר ביום חמישי?', guests: 120, callback: 'תלונה', lines,
  app: { big: 150, tight: ['שולחן בר'], nofit: ['ספה'], sample: false } });
assert.ok(full.startsWith('<p class="nt ask"><small>לשאול כשמתקשרים ללקוח</small><b>ביקש שנציג יחזור אליו: תלונה</b>'), 'the reason comes first, in bold');
for (const s of ['• "אפשר ביום חמישי?"', '• באירוע יגיעו בערך 150 אורחים. המפרט נבנה ל-120', '• אירוע של 120 אורחים, מעל 100',
  '• לפי התמונה ייתכן שאין מקום ל: שולחן בר.', '• לפי התמונה לא נכנסו לרשימה, כי אין להם מקום: ספה. לשאול אם רוצים', '• המלצה שלנו, לאשר: פטריית חימום × 4, מפה × 3.'])
  assert.ok(full.includes(s), s);
const order = ['ביקש שנציג', 'אפשר ביום', 'בערך 150', 'מעל 100', 'ייתכן שאין', 'אין להם מקום', 'המלצה שלנו'].map(w => full.indexOf(w));
assert.deepEqual([...order].sort((a, b) => a - b), order, 'in the order of the audit');
const sample = ctx.askLines({ note: '', guests: 30, lines: [], app: { big: 0, tight: ['שולחן בר'], nofit: [], sample: true } });
assert.ok(sample.includes('הלקוח לא צילם את המקום שלו') && sample.includes('לפי המקום לדוגמה ייתכן') && !sample.includes('לפי התמונה'));
assert.equal(ctx.askLines({ note: 'רק בקשה רגילה.', guests: 30, lines: [{ name: 'כיסא', q: 30 }] }), '', 'nothing to raise, no block');
assert.ok(ctx.askLines({ note: '', guests: 30, callback: '<b>x</b>', lines: [] }).includes('&lt;b&gt;'), 'escaped');
assert.ok(ctx.askLines({ note: '', guests: 30, lines: [], app: { tight: ['<i>'] } }).includes('&lt;i&gt;'), 'names escaped');
console.log('ok ux-rep-ask');
