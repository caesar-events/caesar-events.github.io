// UX 14.12: the rep's day on a phone, from the mail to the desk list.
// - the mail's link lands with the spec's header in view (not under the sticky tabs)
// - "דיברנו" logs a good call in one tap and opens the note
// - a missing CRM is no red message on every open; a missing mail service or rep address still warns
// - the phone's password manager can keep the admin code (no 24 characters by hand on every mail link)
// - the mail says right under the call buttons where to log what was agreed
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const deliver = fs.readFileSync(path.join(__dirname, '..', 'supabase/functions/api/deliver.ts'), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(/\.ord,\.chl\{scroll-margin-top:calc\(var\(--ob,0px\) \+ 76px\)\}/.test(html), 'the card and its chat land below the sticky tabs');

ok(html.includes('<span class="qk"><button type="button" class="pr tm" onclick="talked(this)" aria-label="דיברנו, לרשום הערה">דיברנו</button><button type="button" class="pr tm" onclick="tomorrow(this)">לא ענו, לנסות מחר</button></span>'), 'both quick buttons, side by side in one wrapper');
ok(html.includes('.ct .qk{display:flex;flex:1 1 100%;gap:8px}.ct .qk .tm{flex:1 1 0;padding-inline:4px;white-space:nowrap;margin-top:-4px}'), 'the two quick buttons always share their own row, in the top row and in the footer');
{
  const src = html.match(/^function talked\(b\)\{[^\n]*\}$/m)[0];
  const mk = (open, cb) => {
    const note = { scrolled: 0, focused: 0, scrollIntoView() { this.scrolled++; }, focus() { this.focused++; } };
    const f = { follow_up: { value: '' }, callback_on: { value: cb }, rep_note: note, dataset: {}, sent: 0, requestSubmit() { this.sent++; } };
    const cls = new Set(open ? ['open'] : []);
    const a = { classList: { contains: c => cls.has(c) }, querySelector: q => (q === 'form.tr' ? f : q === '.ox' ? { ox: 1 } : null) };
    return { a, f, note, cls, b: { closest: () => a } };
  };
  const folded = [];
  const ctx = { window: { TODAY: '2026-12-14' }, fold: x => folded.push(x) }; vm.createContext(ctx); vm.runInContext(src, ctx);
  let t = mk(false, '2026-12-14'); ctx.talked(t.b);
  ok(t.f.follow_up.value === 'in_talk' && t.f.sent === 1, 'saved as "דיברו, ממשיכים"');
  ok(t.f.callback_on.value === '', 'a call-back due today is cleared once they talked');
  ok(folded.length === 1 && t.note.scrolled === 1 && t.note.focused === 1, 'a folded spec opens and the note gets the cursor');
  ok(/אפשר לכתוב הערה/.test(t.f.dataset.msg) && !t.f.dataset.next, 'says so, and stays on this spec (no jump to the next one)');
  t = mk(true, '2026-12-20'); ctx.talked(t.b);
  ok(t.f.callback_on.value === '2026-12-20' && folded.length === 1, 'a call-back set for later stays; an open spec is not folded');
}

ok(!html.includes("!d.setup.crm&&'ה-CRM'") && html.includes("const miss=[!d.setup.mail&&'שירות המייל',!d.setup.rep&&'כתובת הנציג'].filter(Boolean)"), 'only the mail service and the rep address warn');

// coordinator's product call 14.12: the rep desk may run on a shared office computer, so the browser is not asked to save the code
ok(html.includes('<input id="code" name="admin-code" type="password" autocomplete="off"'), 'the code field does not invite the browser to save it');
ok(!/autocomplete="(username|current-password)"/.test(html), 'no user-name field to pair the code with');

ok(deliver.includes('אחרי השיחה: <a href="${esc(adminPage(s.test) + "#" + s.no)}">לרשום מה סוכם בעמוד הניהול</a>'), 'the mail: where to log, right under the call buttons');
// 25.12 phone-width check: the call buttons float right, so the line under them must clear them with no negative margin,
// or its first line sits beside the buttons and wraps short ("לרשום מה" / "סוכם בעמוד הניהול")
ok(/<p style="clear:both;margin:0 0 18px;font-size:14px">אחרי השיחה: /.test(deliver) && !/margin:-\d+px[^"]*">אחרי השיחה/.test(deliver), 'the after-call line starts below the call buttons, full width');
ok(deliver.includes('"לרשום שיחה בעמוד הניהול", false)') && !deliver.includes('לסמן בעמוד הניהול שנשלחה'), 'the bottom button says it is for a call or a quote');
console.log(`ux rep phone: ${n} tests passed`);
