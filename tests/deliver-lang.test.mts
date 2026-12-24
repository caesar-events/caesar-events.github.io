// Run: node --experimental-strip-types tests/deliver-lang.test.mts — the customer's mail in the chat's language (14.12).
// 1. Hebrew, or no language, gives the mail as before; the rep's mail stays Hebrew whatever the chat's language.
// 2. English, Russian and Arabic: every fixed word is translated, the date is in that language, and the one line says names stay Hebrew.
// 3. English and Russian read left to right (dir, lang, align and physical sides flipped); Arabic stays right to left.
// 4. The flip touches layout only: the customer's words, links and the Hebrew item names keep theirs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { customerEmail, customerText, repEmail, repText, CONTACT, TEST_TAG, GROUP_HEADS, whiteName, crmPayload, unitNb, SITE_MORE_NOTE } from '../supabase/functions/api/deliver.ts';
import { MAIL_WORD_KEYS, mailWords, mailDir, qtyIn, dateIn, styleIn } from '../supabase/functions/api/mail-lang.ts';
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
  assert.ok(m.html.includes(mailWords(L)('שמות הפריטים וחלק מההסברים לידם כתובים בעברית. הנציג יעבור איתכם על הרשימה.')), `${L}: the names line`);
  assert.ok(m.html.includes(dateIn('2026-12-24', L)), `${L}: the date in the language`);
  assert.ok(m.html.includes('Dana'), `${L}: the name`);
  if (L !== 'ar') {
    assert.ok(!/ dir="rtl"/.test(m.html) && !/direction:rtl/.test(m.html), `${L}: no right-to-left layout left`);
    assert.ok(m.html.includes("<b dir='rtl'>שולחן אובלי</b>"), `${L}: a Hebrew name keeps its direction`);
    assert.ok(m.html.includes('all that is left'), `${L}: the customer's words are not flipped`);
  } else assert.ok(!/ dir="ltr"/.test(m.html.replace(/<span dir="ltr"[^>]*>/g, '').replace(/<span dir="ltr"/g, '')), 'ar: stays right to left');
});

t('no Hebrew left in any branch of the customer mail (en/ru/ar): picture by link or attached, reply, office line, rough date, over 100, sample, test', () => {
  const kept = ['שולחן אובלי', 'מזנון', 'שולחן לכל 8', 'מזנון לכל 40', 'שמשייה', 'הרצל 1, חדרה', 'השרון', 'יווני', 'בלי פרחים'].sort((a, b) => b.length - a.length);
  const left = (x: string) => { let r = x.replace(/<style>[\s\S]*?<\/style>/g, ''); for (const k of kept) r = r.split(k).join(''); return r.match(/[֐-׿]+/g) || []; };
  const soft = 'התאריך משוער, עוד לא סגרנו יום.';
  for (const L of ['en', 'ru', 'ar'] as const) for (const pic of ['', 'cid:viz', 'https://example.com/v.jpg']) for (const reply of [false, true]) for (const filled of [false, true]) for (const extra of [{}, { test: true }, { app: { big: 150, sample: true } }, { note: soft + ' ' + base.note }]) {
    if (filled) Object.assign(CONTACT, { reply: 'תוך יום עסקים', phone: '03-1234567', hours: "א'-ה' 9:00-17:00" });
    try {
      const s = { ...at(L), ...extra }, m = customerEmail(s, pic, reply), what = `${L} pic=${pic || 'none'} reply=${reply} office=${filled} ${JSON.stringify(extra).slice(0, 40)}`;
      assert.deepEqual(left(m.html), [], what + ' (html)');
      assert.deepEqual(left(m.text), [], what + ' (text)');
      assert.ok(!/[֐-׿]/.test(m.subject.replace(TEST_TAG, '')), what + ' (subject; the test server\'s own tag aside)');
    } finally { Object.assign(CONTACT, { reply: '', phone: '', hours: '' }); }
  }
});

t('the flip swaps layout sides only', () => {
  const h = mailDir('<html lang="he" dir="rtl"><style>[style*="border-right:1px"]{a}</style><td align="right" style="padding:3px 0 3px 14px;text-align:right;margin-right:4px">left right</td><a href="https://x/right">r</a>', 'en');
  assert.equal(h, '<html lang="en" dir="ltr"><style>[style*="border-left:1px"]{a}</style><td align="left" style="padding:3px 14px 3px 0;text-align:left;margin-left:4px">left right</td><a href="https://x/right">r</a>');
  assert.equal(mailDir('<p style="text-align:right">x</p>', 'he'), '<p style="text-align:right">x</p>');
});
t('"the price doesn\'t include carrying" shows only when no setup crew is on the list (UX 20.12), in every language', () => {
  const crew = (lang?: string) => ({ ...at(lang), lines: [...base.lines, { id: 'crew', name: 'צוות הקמה', q: 1, reason: '', origin: 'picked' }] });
  const NO = { he: 'סבלות לא כלולה', en: "Carrying isn't included", ru: 'Перенос не входит', ar: 'الحمل غير مشمول' } as Record<string, string>;
  for (const L of ['he', 'en', 'ru', 'ar']) {
    const lang = L === 'he' ? undefined : L;
    assert.ok(customerEmail(at(lang), 'cid:viz').html.includes(NO[L]) && customerText(at(lang), 'cid:viz').includes(NO[L]), `${L}: without crew the line is there`);
    const m = customerEmail(crew(lang), 'cid:viz');
    assert.ok(!m.html.includes(NO[L]) && !customerText(crew(lang), 'cid:viz').includes(NO[L]), `${L}: with crew it is gone`);
    if (L !== 'he') assert.ok(!/קיבלתם את המייל הזה/.test(m.html), `${L}: the shorter footer is translated too`);
  }
});

t('the style in the customer\'s language, as on the screens and the spec page; an unknown style and a Hebrew mail stay as written (21.12)', () => {
  const W = { en: 'White', ru: 'Белый', ar: 'أبيض' } as Record<string, string>; // the white set, once "יווני" (Noam 21.12)
  for (const L of ['en', 'ru', 'ar']) {
    const sp = { ...at(L), style: 'יווני' };
    const h = customerEmail(sp, 'cid:viz').html, x = customerText(sp, 'cid:viz');
    assert.ok(h.includes(W[L]) && x.includes(W[L]), `${L}: the style's name`);
    assert.ok(!/>יווני</.test(h) && !x.includes('יווני'), `${L}: no Hebrew style name left`);
    assert.equal(styleIn('סגנון משלי', L as 'en'), 'סגנון משלי', `${L}: a style the app doesn't know`);
  }
  { const h = customerEmail({ ...at(undefined), style: 'יווני' }, 'cid:viz').html; assert.ok(h.includes('לבן') && !h.includes('יווני'), 'he: an older order\'s "יווני" reads "לבן" (Noam 21.12)'); }
  // the app's name for the Greek style since 21.12 (index.html P.greek.n)
  for (const [L, w] of [['en', 'White'], ['ru', 'Белый'], ['ar', 'أبيض']]) assert.ok(customerEmail({ ...at(L), style: 'לבן' }, 'cid:viz').html.includes(`>${w}<`), L + ': לבן');
  assert.ok(readFileSync(new URL('../index.html', import.meta.url), 'utf8').includes("greek:{n:'לבן'"), 'the app still calls the style לבן');
  // the same words as the app's screens (chat/lang.js TR), so the mail and the app never name the style twice
  const src = readFileSync(new URL('../chat/lang.js', import.meta.url), 'utf8');
  for (const st of ['בוהו שיק', 'כפרי', 'קלאסי', 'עסקי נקי', 'מודרני']) {
    const m = src.match(new RegExp(`'${st}':\\[('[^']*'),('[^']*'),('[^']*')\\]`));
    assert.ok(m, 'chat/lang.js has ' + st);
    ['en', 'ru', 'ar'].forEach((L, i) => assert.equal(styleIn(st, L as 'en'), m![i + 1].slice(1, -1), `${st} ${L}`));
  }
});
t('"the price doesn\'t include carrying" says what it means, in the spec page\'s words (21.12)', () => {
  const W = { en: 'the equipment is unloaded next to the truck', ru: 'оборудование выгружается у грузовика', ar: 'تُفرَّغ المعدات بجانب الشاحنة' } as Record<string, string>;
  for (const L of ['en', 'ru', 'ar']) assert.ok(customerEmail(at(L), 'cid:viz').html.includes(W[L]) && customerText(at(L), 'cid:viz').includes(W[L]), L);
});

t('a long list gets a heading each time the group changes, in the mail\'s language; a short list has none (22.12)', () => {
  const g = ['tables', 'seating', 'bar', 'buffet', 'lighting', 'stage'];
  const many = { ...base, lines: Array.from({ length: 12 }, (_, i) => ({ id: 'x' + i, name: 'פריט ' + i, q: 1, reason: '', origin: 'auto', group: g[Math.floor(i / 2)] })) };
  const he = customerEmail(many, 'cid:viz').html, rep = repEmail(many, 'cid:viz').html, en = customerEmail({ ...many, details: { lang: 'en' } }, 'cid:viz').html;
  for (const h of ['שולחנות', 'ישיבה', 'בר', 'מזנונים']) assert.ok(he.includes(`>${h}</td>`) && rep.includes(`>${h}</td>`), h);
  assert.equal(he.split('>ציוד נוסף</td>').length - 1, 1, 'the groups the contract doesn\'t name share one heading');
  for (const h of ['Tables', 'Seating', 'Bar', 'Buffets', 'More equipment']) assert.ok(en.includes(`>${h}</td>`), 'en: ' + h);
  assert.ok(!customerEmail(base, 'cid:viz').html.includes('>שולחנות</td>'), 'a short list stays one row per item');
  // shuffled, the long list still has each heading once, in the groups' order
  const shuffled = { ...many, lines: [...many.lines].reverse() };
  const order = (customerEmail(shuffled, 'cid:viz').html.match(/>(שולחנות|ישיבה|בר|מזנונים|ציוד נוסף)<\/td>/g) || []).map((x) => x.slice(1, -5));
  assert.deepStrictEqual(order, ['שולחנות', 'ישיבה', 'בר', 'מזנונים', 'ציוד נוסף'], 'one heading per group: ' + order.join(','));
  // the same words as the downloaded spec
  const src = readFileSync(new URL('../spec/spec.js', import.meta.url), 'utf8');
  for (const [k, v] of Object.entries(GROUP_HEADS)) assert.ok(src.includes(`${k}: '${v}'`), 'spec.js names ' + k + ' ' + v);
  assert.ok(src.includes("MORE_GROUP = 'ציוד נוסף'"));
});

t('the site catalog\'s groups (decor, kitchen, custom) get their own heading in every language, in the contract\'s order (22.12)', () => {
  const lines = readFileSync(new URL('../supabase/functions/api/lines.ts', import.meta.url), 'utf8');
  const G = JSON.parse((lines.match(/export const GROUPS = (\[[^\]]*\])/) || [])[1] || '[]');
  assert.deepStrictEqual(Object.keys(GROUP_HEADS), G, 'GROUP_HEADS follows lines.ts GROUPS');
  const g = ['custom', 'kitchen', 'decor', 'tables', 'lighting'];
  const many = { ...base, lines: Array.from({ length: 10 }, (_, i) => ({ id: 'x' + i, name: 'פריט ' + i, q: 1, reason: '', origin: 'auto', group: g[i % 5] })) };
  const order = (customerEmail(many, 'cid:viz').html.match(/>(שולחנות|עיצוב ואווירה|ציוד מטבח|מבנים וחזיתות|ציוד נוסף)<\/td>/g) || []).map((x) => x.slice(1, -5));
  assert.deepStrictEqual(order, ['שולחנות', 'עיצוב ואווירה', 'ציוד מטבח', 'מבנים וחזיתות', 'ציוד נוסף']);
  const W: Record<string, string[]> = { en: ['Decor', 'Kitchen equipment', 'Structures and facades'], ru: ['Декор', 'Кухонное оборудование', 'Конструкции и фасады'], ar: ['الديكور', 'معدات المطبخ', 'هياكل وواجهات'] };
  for (const L of ['en', 'ru', 'ar']) { const h = customerEmail({ ...many, details: { lang: L } }, 'cid:viz').html; for (const w of W[L]) assert.ok(h.includes(`>${w}</td>`), L + ': ' + w); }
  const rep = repEmail(many, 'cid:viz').html;
  for (const h of ['עיצוב ואווירה', 'ציוד מטבח', 'מבנים וחזיתות']) assert.ok(rep.includes(`>${h}</td>`), 'rep: ' + h);
});

t('reply time and office phone: Hebrew mail gets both; other languages get the office number without the Hebrew time or hours', () => {
  Object.assign(CONTACT, { reply: 'תוך יום עסקים', phone: '03-1234567', hours: "א'-ה' 9:00-17:00" });
  try {
    const he = customerEmail(at(), 'cid:viz');
    assert.ok(he.html.includes('תוך יום עסקים') && he.html.includes('href="tel:031234567"') && he.text.includes("9:00-17:00"));
    for (const [L, w] of [['en', 'You can also call the office:'], ['ru', 'Можно также позвонить в офис:'], ['ar', 'يمكنكم أيضًا الاتصال بالمكتب:']]) {
      const m = customerEmail(at(L), 'cid:viz');
      assert.ok(m.html.includes(w) && m.text.includes(w + ' 03-1234567.'), `${L}: office line`);
      assert.ok(m.html.includes('href="tel:031234567"'), `${L}: the number is a link`);
      assert.ok(!m.html.includes('תוך יום עסקים') && !m.html.includes('9:00-17:00') && !m.text.includes('9:00-17:00'), `${L}: no Hebrew time or hours`);
    }
  } finally { Object.assign(CONTACT, { reply: '', phone: '', hours: '' }); }
  assert.ok(!customerEmail(at('en'), 'cid:viz').html.includes('office'), 'empty CONTACT: no office line');
});

t('layout in another language: Hebrew address, style and removed items keep their direction; one unit is translated; Arabic comma', () => {
  const one = { ...base, lines: [...base.lines, { id: 'sofa', name: 'ספה', q: 1, unit: 'יחידה', reason: '', origin: 'auto' }] };
  for (const L of ['en', 'ru', 'ar']) {
    const m = customerEmail({ ...one, details: { lang: L } }, 'cid:viz');
    assert.ok(m.html.includes("<span dir='auto'>הרצל 1, חדרה (השרון)</span>"), `${L}: address`);
    assert.ok(m.html.includes(`<span dir='auto'>${styleIn('יווני', L as 'en')}</span>`) && m.html.includes("<span dir='auto'>שמשייה</span>"), `${L}: style (translated since 21.12) and removed`);
    assert.ok(!/>1 יחידה</.test(m.html) && !m.text.includes('1 יחידה'), `${L}: one unit in the mail's language`);
  }
  assert.ok(customerEmail(at('ar'), 'cid:viz').html.includes('</b>، '), 'Arabic comma'); assert.ok(customerEmail(at('en'), 'cid:viz').html.includes('</b>, '));
  assert.ok(!customerEmail(at(), 'cid:viz').html.includes("dir='auto'>הרצל"), 'Hebrew mail unchanged');
});

t('"במקום ציוד יווני תרשום תמיד ציוד לבן" (Noam 21.12): no mail says "יווני", in the names, reasons or removed items, in any language (22.12)', () => {
  assert.equal(whiteName('בר משקאות יווני'), 'בר משקאות לבן'); assert.equal(whiteName('שמשיה יוונית'), 'שמשיה לבנה');
  assert.equal(whiteName('כיסאות יווניים, מפות יווניות'), 'כיסאות לבנים, מפות לבנות'); assert.equal(whiteName('יוונייה'), 'יוונייה', 'only whole words');
  const g = { ...base, lines: [{ id: 'bar-greek', name: 'בר משקאות יווני', q: 1, reason: 'בר יווני לכל 100 אורחים', origin: 'auto' }, { id: 'umb', name: 'שמשיה יוונית', q: 2, reason: '', origin: 'picked' }, ...base.lines],
    removed: [{ id: 'buffet-greek', name: 'מזנון יווני', reason: '' }] };
  for (const L of ['he', 'en', 'ru', 'ar']) {
    const m = { ...g, details: { lang: L } };
    for (const [what, s] of [['customer', customerEmail(m, 'cid:viz').html], ['customer text', customerText(m, 'cid:viz')], ['rep', repEmail(m, 'cid:viz').html], ['rep text', repText(m, 'cid:viz')]] as [string, string][]) {
      assert.ok(!/יווני/.test(s), `${L} ${what}: says יווני`);
      assert.ok(s.includes('בר משקאות לבן') && s.includes('שמשיה לבנה') && s.includes('מזנון לבן'), `${L} ${what}: white names`);
    }
  }
  const crm = JSON.stringify(crmPayload({ ...g, style: 'יווני · שולחן אחד ארוך' } as any));
  assert.ok(!/יווני/.test(crm) && crm.includes('"style":"לבן · שולחן אחד ארוך"') && crm.includes('"id":"bar-greek"'), 'CRM: white names and style, ids kept');
});

t('a long order of real site items: the text mail reads by group too, and a size keeps its unit (spec walk 22.12)', () => {
  const site = JSON.parse(readFileSync(new URL('../engine/site-catalog.json', import.meta.url), 'utf8')).items as { id: string; name: string; group: string }[];
  const by: Record<string, typeof site> = {}; for (const x of site) (by[x.group] ||= []).push(x);
  const ls = Object.values(by).flatMap((a) => a.slice(0, 3)).reverse().map((x, i) => ({ id: x.id, name: x.name, q: i % 3 + 1, reason: '', origin: 'picked', group: x.group }));
  assert.ok(ls.length >= 30);
  const m = { ...base, lines: ls };
  const heads = (t: string, list: string[]) => t.split('\n').filter((x) => list.includes(x));
  const all = Object.values(GROUP_HEADS);
  assert.deepStrictEqual(heads(repText(m, 'cid:viz'), all), all, 'rep text: every group once, in order');
  assert.deepStrictEqual(heads(customerText(m, 'cid:viz'), all), all, 'customer text: every group once, in order');
  const en = customerText({ ...m, details: { lang: 'en' } }, 'cid:viz');
  for (const h of ['Tables', 'Kitchen equipment', 'Structures and facades']) assert.ok(en.split('\n').includes(h), 'en text: ' + h);
  assert.ok(!/^(שולחנות|ישיבה)$/m.test(customerText(base, 'cid:viz')), 'a short list has no headings in the text mail');
  assert.equal(unitNb('שולחן לואי עגול שחור (בר/בית קפה) קוטר 75ס"מ'), 'שולחן לואי עגול שחור (בר/בית קפה) קוטר 75\u00a0ס"מ');
  assert.equal(unitNb('40×40 ס״מ, 2 מ׳'), '40×40\u00a0ס״מ, 2\u00a0מ׳');
  assert.equal(unitNb('שולחן 120 מנות'), 'שולחן 120 מנות', 'a word that only starts like a unit stays');
  const one = { ...base, lines: [{ id: 'x', name: 'שולחן קוטר 75ס"מ', q: 1, reason: '', origin: 'picked' }] };
  assert.ok(repEmail(one, 'cid:viz').html.includes('75\u00a0ס&quot;מ') && repText(one, 'cid:viz').includes('75\u00a0ס"מ'), 'the mails keep the size with its unit');
});

t('a piece from Caesar\'s site shows its size under its name in both mails and every language, and the CRM keeps it (23.12)', () => {
  const site = { id: 'site-1512', name: 'שולחן לואי עגול שחור', q: 4, reason: '', origin: 'picked', group: 'tables', size: 'קוטר 75ס"מ, גובה 110' };
  const m = { ...base, lines: [site, ...base.lines] };
  for (const L of ['he', 'en', 'ru', 'ar']) {
    const mm = { ...m, details: { lang: L } };
    assert.ok(customerEmail(mm, 'cid:viz').html.includes('קוטר 75\u00a0ס&quot;מ, גובה 110</div>'), L + ' html');
    assert.ok(customerText(mm, 'cid:viz').includes('\n  קוטר 75\u00a0ס"מ, גובה 110'), L + ' text');
  }
  assert.ok(repEmail(m, 'cid:viz').html.includes('קוטר 75\u00a0ס&quot;מ, גובה 110</div>') && repText(m, 'cid:viz').includes('  קוטר 75\u00a0ס"מ, גובה 110'), 'rep');
  const crm = crmPayload(m as any).lines;
  assert.equal(crm[0].size, 'קוטר 75 ס"מ, גובה 110'); assert.equal(crm[1].size, null, 'an app piece has no size');
  assert.ok(!repEmail(base, 'cid:viz').html.includes('undefined'), 'no size, no line');
});

t('a tableware piece from Caesar\'s site keeps its own line in the customer mail, not inside the place-setting set (23.12)', () => {
  const ls = [{ id: 'plate', name: 'צלחת', q: 40, reason: '', origin: 'auto', group: 'tableware' }, { id: 'fork', name: 'מזלג', q: 40, reason: '', origin: 'auto', group: 'tableware' },
    { id: 'site-3001', name: 'סיר שחור עם ידיות מוזהבות', q: 2, reason: '', origin: 'picked', group: 'tableware', size: 'קוטר 30 ס״מ' }];
  for (const L of ['he', 'en']) {
    const t = customerText({ ...base, lines: ls, details: { lang: L } }, 'cid:viz');
    assert.ok(/- סיר שחור עם ידיות מוזהבות: /.test(t) && t.includes('  קוטר 30\u00a0ס״מ'), L + ': the pot on its own line with its size');
    assert.ok(!/סיר שחור[^\n]* 2, |, סיר שחור/.test(t), L + ': not listed inside the set');
  }
  assert.ok(repText({ ...base, lines: ls }, 'cid:viz').includes('- צלחת: 40'), 'the rep still sees every piece');
});

t('site pieces past the 60 a request takes: the rep reads how many, the customer reads that the rep will go over the rest (23.12)', () => {
  const m = { ...base, app: { more: 12 } };
  assert.ok(repText(m, 'cid:viz').includes('הלקוח בחר עוד 12 פריטים מהאתר שלא נכנסו למפרט') && repEmail(m, 'cid:viz').html.includes('עוד 12 פריטים מהאתר'), 'rep');
  assert.ok(JSON.stringify(crmPayload(m as any).app_notes).includes('עוד 12 פריטים'), 'CRM app notes');
  assert.ok(customerEmail(m, 'cid:viz').html.includes(SITE_MORE_NOTE) && customerText(m, 'cid:viz').includes(SITE_MORE_NOTE), 'customer he');
  for (const [L, w] of [['en', 'one request takes up to 60 pieces from the site'], ['ru', 'до 60 предметов с сайта'], ['ar', 'حتى 60 قطعة من الموقع']]) {
    const mm = { ...m, details: { lang: L } };
    assert.ok(customerEmail(mm, 'cid:viz').html.includes(w) && customerText(mm, 'cid:viz').includes(w), L);
  }
  assert.ok(!customerEmail(base, 'cid:viz').html.includes('60 פריטים') && !repText(base, 'cid:viz').includes('שלא נכנסו למפרט'), 'none past 60, no line');
});

t('a size the site\'s name already holds whole gets no second line in the mails; a fuller size keeps it (24.12)', () => {
  const ls = [{ id: 'site-1', name: 'מבנה דיספליי אובלי 120/160', q: 1, reason: '', origin: 'picked', group: 'custom', size: '120/160' },
    { id: 'site-3', name: 'שולחן (200/60) במבחר גבהים', q: 1, reason: '', origin: 'picked', group: 'tables', size: '200/60 ס״מ, גובה 30–110' }];
  const t = repText({ ...base, lines: ls }, 'cid:viz'), h = customerEmail({ ...base, lines: ls }, 'cid:viz').html;
  assert.ok(!t.includes('\n  120/160') && !h.includes('>120/160</div>'), 'no repeat');
  assert.ok(t.includes('\n  200/60\u00a0ס״מ') && h.includes('200/60\u00a0ס״מ, גובה 30–110</div>'), 'fuller size kept');
});

console.log(`deliver lang: ${n} tests passed`);
