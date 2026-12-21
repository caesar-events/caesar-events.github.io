// The rep's Sunday morning (ux-rep-efficiency.md items 1, 2, 4, 5): search, "urgent", the opening view and counts that follow the work.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'admin.html'), 'utf8');
const grab = re => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; }, eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };
const ctx = { DK: { fail: {}, q: '', tr: false, f: 'all' }, window: { TODAY: '2026-12-13' } };
vm.createContext(ctx);
vm.runInContext([grab(/const digits=[^\n]*;/), grab(/function repKey\(o\)\{[^\n]*\}/), grab(/function repMatch\(key,q\)\{[^\n]*\}/), grab(/const urgentOf=[^\n]*;/),
  grab(/function urgentText\(n,tr\)\{[^\n]*\}/), grab(/function defLine\(n\)\{[^\n]*\}/), grab(/function searchNone\(\)\{[^\n]*\}/),
  grab(/function deskInfo\(a\)\{[\s\S]*?hit:repMatch\(a\.dataset\.q\|\|'',DK\.q\)\}\}/), grab(/function filt\(\)\{[\s\S]*?e\.hidden=n>0\|\|none\}/), 'this.urgentOf=urgentOf'].join('\n'), ctx);
// 1. search: name, any part of the phone (050 or +972 alike), the request number with or without its K-
const key = ctx.repKey({ no: 'K-3F2A1B', name: 'דנה לוי', phone: '+972-50-123-4567' });
const m = q => ctx.repMatch(key, q);
eq([m('דנה'), m('  לוי '), m('4567'), m('050-1234567'), m('0501234567'), m('972501234567'), m('k-3f2a'), m('3F2A1B'), m('')], [true, true, true, true, true, true, true, true, true]);
eq([m('יוסי'), m('9999'), m('K-0000')], [false, false, false], 'no false hits');
eq(ctx.repMatch(ctx.repKey({ no: 'K-AAAAAA', name: '', phone: '' }), 'דנה'), false, 'a spec with no name or phone matches only its number');
// 2. urgent: waiting for a quote, event in 0-7 days, nobody talked to them yet (with tracking); words with and without tracking
eq([ctx.urgentOf('new', 0, '', true), ctx.urgentOf('new', 7, '', true), ctx.urgentOf('new', 8, '', true), ctx.urgentOf('new', -1, '', true), ctx.urgentOf('confirmed', 2, '', true), ctx.urgentOf('new', 2, 'in_talk', true), ctx.urgentOf('new', 2, 'no_answer', true), ctx.urgentOf('new', 2, 'in_talk', false)],
  [true, true, false, false, false, false, false, true]);
eq([ctx.urgentText(3, true), ctx.urgentText(3, false), ctx.urgentText(0, true), ctx.urgentText(1, false), ctx.urgentText(2, false)],
  ['האירוע בעוד 3 ימים ועוד לא דיברו', 'האירוע בעוד 3 ימים ועוד מחכה להצעת מחיר', 'האירוע היום ועוד לא דיברו', 'האירוע מחר ועוד מחכה להצעת מחיר', 'האירוע בעוד יומיים ועוד מחכה להצעת מחיר']);
// 4. the opening line, singular and plural
eq([ctx.defLine(1), ctx.defLine(12)], ['מוצג מפרט אחד שמחכה להצעת מחיר.', 'מוצגים 12 מפרטים שמחכים להצעת מחיר, האירוע הקרוב ראשון.']);
// the phone list: "urgent" filters, a typed search looks through every spec whatever the filter, and says so when nothing matches
const card = (s, ev, o = {}) => ({ hidden: false, dataset: { ev, oid: o.id || ev + s, due: '', h: '', fu: o.fu || '', q: ctx.repKey(o) },
  querySelector: q => q === 'header select' ? { value: s } : null });
const cards = [card('new', '2026-12-15', { name: 'דנה', phone: '0501111111', no: 'K-AAAAAA' }), card('new', '2026-12-16', { name: 'רון', fu: 'in_talk', no: 'K-BBBBBB' }),
  card('confirmed', '2026-12-14', { name: 'מיכל', phone: '0522222222', no: 'K-CCCCCC' }), card('new', '2027-01-30', { name: 'דנה כהן', no: 'K-DDDDDD' })];
const sel = { value: '' }, empty = { hidden: true }, none = { hidden: true };
Object.assign(ctx, { document: { querySelectorAll: q => q.includes('osn') ? [none] : cards }, $: id => id === 'ofl' ? sel : id === 'ofe' ? empty : null });
const shown = (v, q = '', tr = true) => { ctx.DK.q = q; ctx.DK.tr = tr; sel.value = v; ctx.filt(); return cards.map(c => !c.hidden); };
eq(shown('urgent'), [true, false, false, false], 'with tracking: talked-to and far-off specs are not urgent');
eq(shown('urgent', '', false), [true, true, false, false], 'without tracking the follow-up is not looked at');
eq(shown('urgent', 'מיכל'), [false, false, true, false], 'a search ignores the filter');
eq(shown('new', 'דנה'), [true, false, false, true]);
eq([empty.hidden, none.hidden], [true, true]);
eq(shown('', '0599'), [false, false, false, false]); eq([none.hidden, empty.hidden], [false, true], 'no match: the search line, not the filter line');
shown('', '');
// counts, wiring and words in the page
ok(/const QF=\[\['urgent','דחוף'\],\['all','הכל'\],/.test(html), 'urgent is the first quick filter');
ok(/c=\{all:as\.length,urgent:0,[^}]*\};\n  for\(const a of as\)\{const i=deskInfo\(a\);if\(i\.urgent\)c\.urgent\+\+;/.test(html), 'and counts like the others');
ok(/<option value="urgent" data-f="urgent" data-l="רק מה שדחוף">רק מה שדחוף<\/option>/.test(html), 'the phone select has it, with its count');
ok(/const ok=DK\.q\.trim\(\)\?i\.hit:\(DK\.f==='all'\|\|\(DK\.f==='urgent'&&i\.urgent\)/.test(html), 'the computer list filters the same way');
ok(/<input id="dkq" type="search" placeholder="חיפוש לפי שם, טלפון או מספר בקשה"/.test(html) && /<label class="osq">חיפוש<input id="osq" type="search" placeholder="שם, טלפון או מספר בקשה"/.test(html) && /<input id="dkq" type="search"/.test(html) && /<input id="osq" type="search"/.test(html), 'a search box on the computer list and on the phone');
ok(/function repSearch\(v\)\{DK\.q=String\(v\|\|''\);for\(const id of\['osq','dkq'\]\)/.test(html), 'the two boxes stay in step');
ok((html.match(/<div class="osn empty in" role="status" hidden><b>לא מצאנו מפרט כזה<\/b><p>אפשר לחפש לפי שם, טלפון או מספר בקשה\. מהטלפון מספיקות 4 הספרות האחרונות\.<\/p><button type="button" class="q sm" onclick="clearSearch\(\)">לנקות את החיפוש<\/button><\/div>/g) || []).length === 2, "UX's no-result words (final, ux-rep-desk-states-13-12.md)");
ok(/const EMPTY=\{urgent:\['אין מפרטים דחופים','כל האירועים בשבוע הקרוב בטיפול\.'\],new:\['אין מפרטים שמחכים להצעת מחיר','על כל המפרטים כבר טיפלתם\.'\],due:\['אין למי לחזור היום'\],week:\['אין אירועים בשבוע הקרוב'\],fail:\['כל המיילים לנציג נשלחו'\],other:\['אין מפרטים שמתאימים לבחירה'\]\};/.test(html) && /role="status">טוענים…<\/span>/.test(html), "UX's empty-filter and loading words");
ok(/data-q="\$\{esc\(repKey\(o\)\)\}"/.test(html) && /data-fu="\$\{esc\(\(o\.track\|\|\{\}\)\.follow_up\|\|''\)\}"/.test(html) && /<span class="uslot"><\/span>/.test(html), 'each card carries its search key, follow-up and a place for the tag');
ok(/a\.dataset\.fu=t\.follow_up\|\|'';/.test(html), 'saving a follow-up updates the urgent rule, and deskSync recounts');
ok(/if\(!DK\.init\)\{DK\.init=true;const nNew=orders\.filter\(o=>o\.status==='new'\)\.length;if\(nNew&&!\(HASH&&orders\.some\(o=>o\.no===HASH\)\)\)\{DK\.f='new';DK\.sort='event';DK\.def=nNew\}\}else DK\.def=0;/.test(html),
  'first opening only: what waits for a quote, closest event first, unless a spec link opened the page');
ok((html.match(/onclick="showAll\(\)">להציג הכל<\/button>/g) || []).length === 2, 'one tap back to everything');
ok(/sec\.addEventListener\('change',e=>\{if\(e\.target\.matches\('\.ord header select'\)\)setTimeout\(\(\)=>deskSync/.test(html), 'a status change recounts at once (item 5)');
console.log(`ok admin rep desk: search, urgent, opening view (${n} checks)`);
