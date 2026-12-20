// Run: node --experimental-strip-types tests/deliver-lang.test.mts — the customer's mail in the chat's language (14.12).
// 1. Hebrew, or no language, gives the mail as before; the rep's mail stays Hebrew whatever the chat's language.
// 2. English, Russian and Arabic: every fixed word is translated, the date is in that language, and the one line says names stay Hebrew.
// 3. English and Russian read left to right (dir, lang, align and physical sides flipped); Arabic stays right to left.
// 4. The flip touches layout only: the customer's words, links and the Hebrew item names keep theirs.
// 5. Names, reasons, the tableware set and removed items read as on the customer's screens (chat/lang.js, copied by
//    tools/sync-lang.mjs), with the Hebrew name small under each; a real engine list leaves no Hebrew but the customer's own.
import assert from 'node:assert/strict';
import { customerEmail, repEmail, repText } from '../supabase/functions/api/deliver.ts';
import { MAIL_WORD_KEYS, mailWords, mailDir, qtyIn, dateIn, trIn, nameIn } from '../supabase/functions/api/mail-lang.ts';
import { custReason } from '../supabase/functions/api/deliver.ts';
import { langCopy } from '../tools/sync-lang.mjs';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const HE = /[֐-׿]/;
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log('ok', name); };
const base: any = { orderId: '11111111-2222-3333-4444-555555555555', no: 'K-222222', guests: 40, date: '2026-12-24', address: 'הרצל 1, חדרה', area: 'sharon', areaName: 'השרון', style: 'יווני', layout: '',
  note: 'בלי פרחים, all that is left', lines: [{ id: 'tb-oval', name: 'שולחן אובלי', q: 5, reason: 'שולחן לכל 8', origin: 'picked' }, { id: 'buffet', name: 'מזנון', q: 1, reason: 'מזנון לכל 40', origin: 'auto', optional: true, room: true }],
  removed: [{ id: 'umb', name: 'שמשייה' }], customer: { email: 'c@example.com', phone: '0501234567', name: 'Dana' } };
const at = (lang?: string) => ({ ...base, details: lang ? { lang } : undefined });

t('Hebrew and no language give the same mail; the rep copy is Hebrew for every language', () => {
  const a = customerEmail(at(), 'cid:viz'), b = customerEmail(at('he'), 'cid:viz');
  assert.equal(a.html, b.html); assert.equal(a.subject, b.subject); assert.equal(a.text, b.text);
  assert.match(a.html, /<html lang="he" dir="rtl">/); assert.ok(a.subject.startsWith('קיבלנו את המפרט'));
  for (const L of ['en', 'ru', 'ar']) {
    const r = repEmail(at(L), 'cid:viz');
    assert.match(r.html, /<html lang="he" dir="rtl">/, `${L}: rep mail stays Hebrew`);
    assert.ok(HE.test(r.subject) && HE.test(repText(at(L), 'cid:viz').split('\n')[0]), `${L}: rep subject and text stay Hebrew`);
  }
});

t('every fixed word has three translations with no Hebrew left', () => {
  for (const L of ['en', 'ru', 'ar'] as const) for (const k of MAIL_WORD_KEYS) { const v = mailWords(L)(k); assert.ok(v && v !== k && !HE.test(v), `${L}: ${k} → ${v}`); }
  assert.equal(qtyIn('5 יחידות', 'en'), '5 units'); assert.equal(qtyIn('5 יחידות', 'ru'), '5 штук'); assert.equal(qtyIn('22 סטים', 'ru'), '22 набора');
  assert.equal(qtyIn('3 פינות', 'en'), '3 פינות', 'an unknown unit stays Hebrew');
  assert.equal(qtyIn('2 סטים', 'ar'), 'طقمان', 'Arabic two: the dual'); assert.equal(qtyIn('5 סטים', 'ar'), '5 أطقم'); assert.equal(qtyIn('12 סטים', 'ar'), '12 طقمًا'); assert.equal(qtyIn('100 סטים', 'ar'), '100 طقم'); assert.equal(qtyIn('2 יחידות', 'ar'), 'قطعتان');
  assert.equal(dateIn('2026-12-24', 'en'), 'Thursday, 24 December 2026'); assert.equal(dateIn('2026-12-24', 'en', true), 'Thursday, 24 December 2026 (approximate)');
  for (const L of ['en', 'ru', 'ar']) { assert.equal(dateIn('2026-99-99', L), '2026-99-99', L + ': a date that does not exist is shown as it came, not thrown on'); assert.equal(dateIn('2026-02-31', L), '2026-02-31', L + ': 31 February does not roll over to March'); }
});

for (const L of ['en', 'ru', 'ar'] as const) t(`${L}: subject, words, date, the names line, and the direction`, () => {
  const m = customerEmail(at(L), 'cid:viz', true);
  assert.ok(!HE.test(m.subject) && m.subject.includes('K-222222'), `${L} subject: ${m.subject}`);
  assert.match(m.html, new RegExp(`<html lang="${L}" dir="${L === 'ar' ? 'rtl' : 'ltr'}">`));
  // what stays Hebrew: names, reasons, the removed name, the address, the area, the style and the note; nothing else
  const kept = ['שולחן אובלי', 'מזנון', 'שולחן לכל 8', 'מזנון לכל 40', 'שמשייה', 'הרצל 1, חדרה', 'השרון', 'יווני', 'בלי פרחים'].sort((a, b) => b.length - a.length);
  let rest = m.html.replace(/<style>[\s\S]*?<\/style>/g, ''); for (const k of kept) rest = rest.split(k).join('');
  assert.deepEqual(rest.match(/[֐-׿]+/g) || [], [], `${L}: Hebrew outside names and the customer's words`);
  let txt = m.text; for (const k of kept) txt = txt.split(k).join('');
  assert.deepEqual(txt.match(/[֐-׿]+/g) || [], [], `${L}: Hebrew in the text part`);
  assert.ok(m.html.includes(mailWords(L)('חלק מהשמות או מההסברים ברשימה כתובים בעברית. הנציג יעבור איתכם על הרשימה.')), `${L}: made-up reasons have no translation, so the names line shows`);
  assert.ok(m.html.includes(`<b dir="auto">${nameIn('tb-oval', 'שולחן אובלי', L)}</b>`) && m.html.includes(`<div lang='he' dir='rtl' style="color:#6B6863;font-size:12px">שולחן אובלי</div>`), `${L}: the name in the language, the Hebrew name under it`);
  assert.ok(m.html.includes(nameIn('umb', 'שמשייה', L)), `${L}: the removed item by its translated name`);
  assert.ok(m.html.includes(dateIn('2026-12-24', L)), `${L}: the date in the language`);
  assert.ok(m.html.includes('Dana'), `${L}: the name`);
  if (L !== 'ar') {
    assert.ok(!/ dir="rtl"/.test(m.html) && !/direction:rtl/.test(m.html), `${L}: no right-to-left layout left`);
    assert.ok(m.html.includes("<div lang='he' dir='rtl' style=\"color:#6B6863;font-size:12px\">שולחן אובלי</div>"), `${L}: a Hebrew name keeps its direction`);
    assert.ok(m.html.includes('all that is left'), `${L}: the customer's words are not flipped`);
  } else assert.ok(!/ dir="ltr"/.test(m.html.replace(/<span dir="ltr"[^>]*>/g, '').replace(/<span dir="ltr"/g, '')), 'ar: stays right to left');
});

t('the flip swaps layout sides only', () => {
  const h = mailDir('<html lang="he" dir="rtl"><style>[style*="border-right:1px"]{a}</style><td align="right" style="padding:3px 0 3px 14px;text-align:right;margin-right:4px">left right</td><a href="https://x/right">r</a>', 'en');
  assert.equal(h, '<html lang="en" dir="ltr"><style>[style*="border-left:1px"]{a}</style><td align="left" style="padding:3px 14px 3px 0;text-align:left;margin-left:4px">left right</td><a href="https://x/right">r</a>');
  assert.equal(mailDir('<p style="text-align:right">x</p>', 'he'), '<p style="text-align:right">x</p>');
});

// A real list, from the engine the api runs: what the customer reads is all in their language, but for their own words
const E = require('../supabase/functions/api/engine/engine.js');
E.use(require('../supabase/functions/api/engine/rules.json'), require('../supabase/functions/api/engine/catalog.json'));
const engineSpec = (ev: any, guests: number) => {
  const o = E.compute({ guests, event: ev, remove: ['umb'] });
  return { ...base, guests, style: '', address: '', areaName: '', area: '', note: '', lines: o.lines.map((l: any) => ({ id: l.id, name: l.name, q: l.qty, unit: l.unit, group: l.group, reason: l.reason, origin: l.origin === 'picked' ? 'picked' : 'auto', optional: !!l.optional })),
    removed: (o.removed || []).map((r: any) => ({ id: r.id, name: r.name, reason: r.reason || '' })) };
};
const EVENTS: [any, number][] = [[{ kind: 'birthday', layout: 'rows', seating: 'mixed', food: 'buffet', season: 'summer', time: 'day', setting: 'outdoor' }, 41], [{ kind: 'birthday', layout: 'bar', food: 'buffet', season: 'summer', time: 'day', setting: 'outdoor' }, 41],
  [{ kind: 'wedding', layout: 'rows', food: 'served', season: 'winter', time: 'evening', setting: 'outdoor' }, 90],
  [{ kind: 'family', layout: 'long', food: 'light', season: 'mid', time: 'evening', setting: 'indoor' }, 21]];
for (const L of ['en', 'ru', 'ar'] as const) t(`${L}: an engine list reads in the language: names, reasons, the tableware set, nothing Hebrew but the Hebrew names under them`, () => {
  for (const [ev, g] of EVENTS) {
    const sp = { ...engineSpec(ev, g), details: { lang: L } }, m = customerEmail(sp, 'cid:viz', true);
    const he = m.html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<div lang='he' dir='rtl' style="color:#6B6863;font-size:12px">[^<]*<\/div>/g, '');
    assert.deepEqual(he.match(/[֐-׿]+/g) || [], [], `${L} ${ev.kind}: Hebrew left in the mail`);
    assert.ok(!m.html.includes(mailWords(L)('חלק מהשמות או מההסברים ברשימה כתובים בעברית. הנציג יעבור איתכם על הרשימה.')), `${L} ${ev.kind}: everything translated, so no names line`);
    const txt = m.text.replace(/ \([^()]*[֐-׿][^()]*\):/g, ':');
    assert.deepEqual(txt.match(/[֐-׿]+/g) || [], [], `${L} ${ev.kind}: Hebrew left in the text part`);
  }
});

t('the customer reads the reason their spec screen gave (spec/spec.js forCustomer), Hebrew mail included', () => {
  const S = require('../spec/spec.js'), seen = new Set<string>();
  for (const [ev, g] of EVENTS) for (const l of engineSpec(ev, g).lines) if (l.reason) seen.add(l.reason);
  for (const r of [...seen, 'הלקוח ביקש', 'פינת ישיבה לכל 20 אורחים שלא ליד שולחן (1)', 'מזנון לכל 10 אורחים, לבקשת הלקוח']) assert.equal(custReason(r), S.forCustomer(r), r);
  const he = customerEmail({ ...engineSpec(EVENTS[0][0], EVENTS[0][1]) }, 'cid:viz', true);
  assert.ok(he.html.includes('שלא יושבים ליד שולחן (אצלכם') && !he.html.includes('שלא ליד שולחן ('), 'the Hebrew mail counts the standing guests for them, as the screen does');
});

t('every reason the engine writes for a customer line has English, Russian and Arabic (one guest included)', () => {
  const R = require('../supabase/functions/api/engine/rules.json'), miss = new Set<string>();
  for (const kind of Object.keys(R.kind_profile)) for (const g of [12, 33, 61, 100]) for (const c of [{ food: 'buffet', season: 'summer', time: 'day', setting: 'outdoor' }, { food: 'served', season: 'winter', time: 'evening', setting: 'both' }, { food: 'light', season: 'mid', time: 'evening', setting: 'indoor' }, {}])
    for (const layout of ['rows', 'long', 'bar']) for (const style of ['', 'כפרי', 'בוהו', 'מודרני']) for (const seating of ['', 'mixed', 'standing']) {
      const sp: any = engineSpec({ kind, layout, style, seating, ...c }, g);
      for (const l of sp.lines) if (l.reason && l.group !== 'tableware') for (const L of ['en', 'ru', 'ar'] as const) if (!trIn(custReason(l.reason), L)) miss.add(L + ': ' + custReason(l.reason));
    }
  for (const L of ['en', 'ru', 'ar'] as const) assert.ok(trIn(custReason('שולחן בר לכל 10 אורחים שלא ליד שולחן (1)'), L), L + ': one standing guest');
  assert.deepEqual([...miss], []);
});

t('the api carries the current chat/lang.js (run sh tools/sync-engine.sh after changing it)', () => {
  assert.equal(readFileSync('supabase/functions/api/engine/lang.js', 'utf8'), langCopy(readFileSync('chat/lang.js', 'utf8')), 'supabase/functions/api/engine/lang.js is out of date: run sh tools/sync-engine.sh');
  for (const id of Object.keys(require('../engine/catalog.json').items)) for (const L of ['en', 'ru', 'ar'] as const) assert.ok(nameIn(id, '', L), `${L}: catalog ${id} has a name`);
});
console.log(`deliver lang: ${n} tests passed`);
