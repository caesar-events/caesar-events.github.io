// The rep page reads a rough date and opens WhatsApp the same way as the rep mail (UX 13.12, follow-ups of PR #462):
// - the app's "עוד לא סגרנו יום" sentence (index.html SOFT_NOTE) leaves the customer's words block and shows as "(משוער)" by the date
// - the WhatsApp buttons open with the same first line as the rep mail (deliver.ts waHello), the customer's name on one line, at most 40 characters
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const idx = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const pick = name => { const m = html.match(new RegExp('function ' + name + '\\([^)]*\\)\\{.*\\n')); assert.ok(m, name + ' is in admin.html'); return m[0]; };
const line = re => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };
const ctx = { esc: t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) };
vm.createContext(ctx);
vm.runInContext(line(/const SOFT_RE=.*\n/).replace(/^const /, 'var ') + pick('noteParts') + pick('wishBlock') + pick('askLines')
  + line(/const WA_LANG=\{[^\n]*\};/).replace(/^const /, 'var ') + '\n'
  + line(/wa=p=>\{[^}]*\};/).replace(/^/, 'var ') + '\nvar ' + line(/const waTo=o=>.*?\};/).replace(/^const /, ''), ctx);

// the sentence is the one index.html writes
const soft = /const SOFT_NOTE='([^']+)'/.exec(idx);
assert.ok(soft, 'SOFT_NOTE is in index.html');
const note = soft[1] + ' שולחן ארוך באמצע. שאלה מהשיחה: יש גם אוהל?';
assert.equal(ctx.softOf({ note }), true);
assert.equal(ctx.softTag({ note }), ' (משוער)');
assert.equal(ctx.softTag({ note: 'שולחן ארוך באמצע.' }), '');
assert.equal(ctx.softTag({ note: 'שולחן ארוך. ' + soft[1] }), '', 'only when the note starts with it');
assert.equal(ctx.softTag({}), '');
assert.equal(ctx.wishBlock({ note }), '<p class="nt"><small>בקשת הלקוח, במילים שלו</small>שולחן ארוך באמצע</p>');
assert.equal(ctx.wishBlock({ note: soft[1] }), '', 'the sentence alone: no words block');
assert.ok(ctx.askLines({ note, guests: 20 }).includes('• "יש גם אוהל?"'));
// release 9: the date reads "בערך" (or "התאריך עוד פתוח") on the card, its fold line and the desk list row, as in the mails
assert.ok(html.includes('<b>${esc(whenOf(o,day))}</b>'));
assert.equal((html.match(/\$\{esc\(whenOf\(o,dShort\)\)\}/g) || []).length, 2);
// the server reads the same sentence
const mail = fs.readFileSync(path.join(__dirname, '..', 'supabase/functions/api/deliver.ts'), 'utf8');
if (mail.includes('SOFT_RE')) assert.ok(mail.includes('/^\\s*התאריך משוער, עוד לא סגרנו יום\\.?\\s*/'), 'same sentence as the rep mail');

// WhatsApp opens with a first line the rep can change before sending
const w = ctx.waTo({ phone: '050-123 4567', name: 'דנה  כהן', kind: 'יום הולדת', no: 'K-4F2A91' });
assert.ok(w.startsWith('https://wa.me/972501234567?text='));
assert.equal(decodeURIComponent(w.split('?text=')[1]), 'שלום דנה כהן, כאן קיסר אירועים, לגבי המפרט ששלחתם ליום הולדת (בקשה K-4F2A91).');
assert.equal(decodeURIComponent(ctx.waTo({ phone: '0501234567', no: 'K-000001' }).split('?text=')[1]), 'שלום, כאן קיסר אירועים, לגבי המפרט ששלחתם (בקשה K-000001).');
assert.equal(decodeURIComponent(ctx.waTo({ phone: '0501234567', kind: 'מסיבה', holiday: 'חנוכה', no: 'K-000002' }).split('?text=')[1]), 'שלום, כאן קיסר אירועים, לגבי המפרט ששלחתם למסיבה חנוכה (בקשה K-000002).');
assert.equal(ctx.waTo({ phone: '', no: 'K-1' }), '');
// a name with markup or line breaks stays text: encoded in the link, escaped in the attribute, 40 characters at most
const bad = ctx.waTo({ phone: '0501234567', name: '"><img src=x onerror=alert(1)>\n' + 'א'.repeat(60), no: 'K-000003' });
assert.ok(!/["<>\s]/.test(bad), 'nothing raw in the link');
assert.equal(decodeURIComponent(bad.split('?text=')[1]).split(',')[0].length, 'שלום '.length + 40);
assert.equal((html.match(/<a href="\$\{esc\(waTo\(o\)\)\}"/g) || []).length, 2, 'both WhatsApp buttons use it');
assert.ok(!html.includes('<a href="${wa(o.phone)}"'));
console.log('admin rep soft date + WhatsApp: ok');
