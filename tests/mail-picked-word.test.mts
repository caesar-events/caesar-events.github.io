// The customer's mail in English, Russian or Arabic (spec, night 27.12): a piece the customer picked says so in their
// language ("Вы выбрали"), not in Hebrew ("בחרתם"); the rep's copy keeps the engine's "הלקוח ביקש". In a left-to-right
// mail the Hebrew size and reason lines lean left with the rest of the row (design, #913), not against the count.
import assert from 'node:assert/strict';
import { customerEmail, repEmail } from '../supabase/functions/api/deliver.ts';
const spec: any = { no: 'K-ABC123', guests: 40, customer: { name: 'Dana', email: 'd@example.com', phone: '0501234567' },
  details: { date: '2027-03-04', area: 'center', address: 'Herzl 1, Hadera', style: 'כפרי', lang: 'ru' },
  lines: [{ id: 'site-1', name: 'שולחן אינדונזי TULUM', q: 3, unit: 'יחידות', group: 'lounge', origin: 'picked', reason: 'הלקוח ביקש', size: 'קוטר 80 ס״מ' },
    { id: 'chair', name: 'כיסא ביירון מושב שמנת', q: 42, unit: 'יחידות', group: 'seating', origin: 'auto', reason: 'כיסא לכל אורח, ועוד 5% רזרבה' }] };
let n = 0;
for (const [lang, word] of [['en', 'You chose this'], ['ru', 'Вы выбрали'], ['ar', 'اخترتم هذا']]) {
  const c = customerEmail({ ...spec, details: { ...spec.details, lang } }, '', true);
  assert.ok(c.text.includes(word) && c.html.includes(word), lang + ': the word in the mail\'s language');
  assert.ok(!c.text.includes('בחרתם') && !c.html.includes('בחרתם'), lang + ': no Hebrew "בחרתם"');
  assert.ok(c.text.includes('כיסא לכל אורח'), lang + ': the engine\'s own reasons stay as written');
  if (lang !== 'ar') assert.ok(/dir='rtl' style="[^"]*text-align:left/.test(c.html), lang + ': Hebrew lines lean left in a left-to-right mail');
  else assert.ok(/dir='rtl' style="[^"]*text-align:right/.test(c.html), 'ar: right, as the mail reads');
  n++;
}
const he = customerEmail(spec.details ? { ...spec, details: { ...spec.details, lang: undefined } } : spec, '', true);
assert.ok(he.text.includes('בחרתם'), 'Hebrew: as before');
const rep = repEmail({ ...spec, details: { ...spec.details, lang: 'ru' } }, '', Date.parse('2027-01-10'));
assert.ok(rep.text.includes('הלקוח ביקש') && !rep.text.includes('Вы выбрали'), 'the rep reads the engine\'s words, in Hebrew');
// a reason that is the name of an Object property (the older order path keeps the phone's own text) is just text (code, 27.12)
for (const r of ['constructor', 'toString', '__proto__']) {
  const c = customerEmail({ ...spec, lines: [{ ...spec.lines[0], reason: r }] }, '', true);
  assert.ok(c.text.includes(r) && c.html.includes(r), r + ' shown as written');
}
console.log(`mail-picked-word: ${n} languages checked`);
