// The back-office card puts what the rep has to answer on top: the questions the customer asked in the chat,
// quoted, and a guest count they wrote below the minimum. The request block then shows only the customer's own wish.
// Same reading of the note as the rep mail (noteParts in supabase/functions/api/deliver.ts).
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const pick = name => { const m = html.match(new RegExp('function ' + name + '\\([^)]*\\)\\{.*\\n')); assert.ok(m, name + ' is in admin.html'); return m[0]; };
const ctx = { esc: t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) };
vm.createContext(ctx); vm.runInContext(pick('noteParts') + pick('askLines') + pick('wishBlock'), ctx);
const note = 'שולחן אבירים במרכז. שאלה מהשיחה: כמה עולה המשלוח? שאלה מהשיחה: אפשר להביא ביום שישי? מספר האורחים שנכתב בשיחה: 8';
assert.deepEqual(JSON.parse(JSON.stringify(ctx.noteParts(note))), { wish: 'שולחן אבירים במרכז', asks: ['כמה עולה המשלוח?', 'אפשר להביא ביום שישי?'], few: 8, over: false });
// the same answer as the rep mail's reading
const mail = fs.readFileSync(path.join(__dirname, '..', 'supabase/functions/api/deliver.ts'), 'utf8');
if (mail.includes('export function noteParts')) assert.ok(mail.includes('/\\s*(?=שאלה מהשיחה:|מספר האורחים שנכתב בשיחה:|יותר מ-100 אורחים)/'), 'same split as the rep mail');
const a = ctx.askLines({ note, guests: 10 });
assert.ok(a.startsWith('<p class="nt ask"><small>לשאול כשמתקשרים ללקוח</small>'));
assert.ok(a.includes('• "כמה עולה המשלוח?"<br>• "אפשר להביא ביום שישי?"') && a.includes('בשיחה נכתב שיגיעו 8 אורחים. המפרט בנוי ל-10.'));
// free text: a typed count at or above the list's guests is not shown as our line; a question is escaped
assert.ok(!ctx.askLines({ note: 'מספר האורחים שנכתב בשיחה: 500', guests: 10 }).includes('500'));
assert.equal(ctx.askLines({ note: 'מספר האורחים שנכתב בשיחה: 10', guests: 10 }), '');
assert.ok(ctx.askLines({ note: 'שאלה מהשיחה: <b>מחיר</b>?', guests: 10 }).includes('&lt;b&gt;מחיר&lt;/b&gt;?'));
// no questions: no answer block; the card uses the wish, not the raw note
assert.equal(ctx.askLines({ note: 'רק בקשה רגילה.', guests: 10 }), '');
assert.equal(ctx.askLines({ note: '', guests: 10 }), '');
assert.ok(html.includes('${askLines(o)}') && html.includes('${wishBlock(o)}') && !html.includes('</small>${esc(o.note)}'));
assert.equal(ctx.wishBlock({ note }), '<p class="nt"><small>בקשת הלקוח, במילים שלו</small>שולחן אבירים במרכז</p>');
assert.equal(ctx.wishBlock({ note: 'שאלה מהשיחה: יש אוהלים?' }), '');
assert.ok(ctx.wishBlock({ note: '<img src=x>' }).includes('&lt;img'));
assert.ok(html.indexOf('${askLines(o)}') < html.indexOf('מה סיפרו בשיחה</small>'), 'the answer block comes right under the event line');
console.log('ok admin answer line (questions on top, wish below)');
