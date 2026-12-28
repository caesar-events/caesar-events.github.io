// Run: node --experimental-strip-types tests/when-release9.test.mts
// Release 9: the chat asks an approximate date (or "עוד לא יודעים") and then בוקר, צהריים or ערב. Everything the spec team
// owns says it the same way: "בערך 12.6.2027, בצהריים", a fixed day with its weekday, or "התאריך עוד פתוח" as something the
// rep asks. The rep mail, the customer mail in four languages, the CRM file, the downloaded file and the rep desk.
import assert from 'node:assert/strict';
import fs from 'node:fs'; import vm from 'node:vm'; import { createRequire } from 'node:module';
import { repEmail, customerEmail, customerText, repSummary, crmPayload, dateLabel } from '../supabase/functions/api/deliver.ts';
import { whenIn } from '../supabase/functions/api/mail-lang.ts';
const require = createRequire(import.meta.url); const S = require('../spec/spec.js');
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log('ok', name); };
const base: any = { orderId: 'x', no: 'K-9', guests: 40, date: '2027-06-12', address: 'הרצל 1, חדרה', area: 'sharon', areaName: 'השרון וקיסריה', style: '', layout: '', note: '', lines: [{ id: 'bar', name: 'בר', q: 1, reason: 'r', origin: 'auto' }], customer: { email: 'c@example.com', phone: '0501234567' } };
const about = { ...base, note: 'התאריך משוער, עוד לא סגרנו יום. בלי פרחים', details: { time: 'day' } }, open = { ...base, note: 'התאריך עוד פתוח. בלי פרחים', details: { time: 'evening' } }, fixed = { ...base, details: { time: 'evening' } };
t('the rep: approximate, fixed and open', () => {
  assert.equal(dateLabel(about), 'בערך 12.6.2027, בצהריים'); assert.equal(dateLabel(fixed), 'שבת 12.6.2027, בערב'); assert.equal(dateLabel(open), 'התאריך עוד פתוח');
  for (const s of [about, open, fixed]) { const r = repEmail(s, ''); assert.ok(r.subject.includes(dateLabel(s)) && r.text.includes(dateLabel(s)), r.subject); assert.ok(!r.text.includes('שעות היום') && !r.text.includes('(משוער)')); }
});
t('an open date is the rep\'s first thing to ask, with no countdown from the day that only fills the column', () => {
  assert.ok(repSummary(open).asks[0].startsWith('התאריך עוד פתוח: לשאול את הלקוח'));
  const r = repEmail(open, '', Date.parse('2026-12-28T10:00:00Z')); assert.ok(!/בעוד \d+ ימים/.test(r.text)); assert.equal(crmPayload(open).event.date_open, true);
});
t('the customer\'s words never carry the date sentence', () => { for (const s of [about, open]) { const c = customerText(s, ''); assert.ok(c.includes('> בלי פרחים') && !c.includes('> התאריך')); } });
for (const [L, a, o, noon] of [['en', 'about 12 June 2027', 'The date is still open', 'at noon'], ['ru', 'примерно 12 июня 2027', 'Дата ещё не выбрана', 'днём'], ['ar', 'حوالي 12 حزيران 2027', 'التاريخ لم يُحدَّد بعد', 'ظهرًا']] as const)
  t(`${L}: the customer mail`, () => {
    assert.ok(whenIn('2027-06-12', L, { soft: true, time: 'day' }).startsWith(a) && whenIn('2027-06-12', L, { soft: true, time: 'day' }).endsWith(noon));
    const c = customerEmail({ ...about, details: { ...about.details, lang: L } }, ''); assert.ok(c.html.includes(a) && c.subject.includes(a.split(' ')[0]), c.subject);
    assert.ok(customerText({ ...open, details: { ...open.details, lang: L } }, '').includes(o));
  });
t('the Hebrew customer mail', () => { const c = customerEmail(about, ''); assert.ok(c.subject.includes('בערך ב-12.6.2027') && c.text.includes('תאריך: בערך 12.6.2027, בצהריים')); assert.ok(!customerEmail(open, '').subject.includes('12.6.2027')); });
t('the downloaded file, four languages', () => {
  const ctx = vm.createContext({ window: {} }); vm.runInContext(fs.readFileSync(new URL('../chat/lang.js', import.meta.url), 'utf8'), ctx); const TR = vm.runInContext('TR', ctx);
  const strip = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const W: Record<string, string[]> = { he: ['בערך 12.6.2027, בצהריים', 'התאריך עוד פתוח'], en: ['about 12.6.2027, at noon', 'The date is still open'], ru: ['примерно 12.6.2027, днём', 'Дата ещё не выбрана'], ar: ['حوالي 12.6.2027، ظهرًا', 'التاريخ لم يُحدَّد بعد'] };
  for (const lang of ['he', 'en', 'ru', 'ar']) { const i = ({ en: 0, ru: 1, ar: 2 } as any)[lang]; S.setLang(lang === 'he' ? null : (x: string) => (TR[x] ? TR[x][i] : x));
    const doc = (note: string) => strip(S.documentHTML({ lang, no: 'K-9', lines: [{ id: 'bar', name: 'בר', qty: 1, group: 'bar' }], guests: 40, dateText: '12.6.2027', time: 'day', note }));
    assert.ok(doc('התאריך משוער, עוד לא סגרנו יום.').includes(W[lang][0]), lang); const o = doc('התאריך עוד פתוח.'); assert.ok(o.includes(W[lang][1]) && !o.includes('12.6.2027'), lang); S.setLang(null); }
});
t('the rep desk', () => {
  const html = fs.readFileSync(new URL('../admin.html', import.meta.url), 'utf8'); const src = html.match(/const SOFT_RE=[^\n]*\n[^\n]*\nconst OPEN_RE=[^\n]*/)![0];
  const c = vm.createContext({}); vm.runInContext(src + ';this.whenOf=whenOf;', c); const d = (x: string) => x.split('-').reverse().map(Number).join('.');
  assert.equal(c.whenOf({ note: 'התאריך משוער, עוד לא סגרנו יום.', event_date: '2027-06-12' }, d), 'בערך 12.6.2027'); assert.equal(c.whenOf({ note: 'התאריך עוד פתוח.', event_date: '2027-06-12' }, d), 'התאריך עוד פתוח');
  assert.ok(html.includes("if(typeof openOf==='function'&&openOf(o))a.push('• התאריך עוד פתוח: לשאול את הלקוח"));
});
t('the order screen sends the open-date sentence and the spec gets the flags', () => { const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'); assert.ok(h.includes("const soft=S.dateOpen||S.event&&S.event.date_open?OPEN_NOTE:S.dateSoft||S.dateChat&&S.date?SOFT_NOTE:''") && h.includes("dateOpen:!!(S.dateOpen||S.event&&S.event.date_open),") && h.includes("function softDate(v){S.dateSoft=v;if(!v){S.dateOpen=false;if(S.event)delete S.event.date_open}")); });
console.log(`when-release9: ${n} checks passed`);
// #1017: a count the customer set on a card reaches the rep as theirs, on top, beside our own number; the customer keeps "כמו שקבעתם"
import { oddLines } from '../supabase/functions/api/deliver.ts';
{ const hs: any = { ...base, lines: [{ id: 'bin', name: 'פח אשפה', q: 3, reason: '3 כמו שקבעתם (לפי החישוב שלנו: 8)', origin: 'picked' }, { id: 'bar-white', name: 'בר לבן', q: 1, reason: '1 כמו שקבעתם', origin: 'picked' }] };
  const odd = oddLines(hs); assert.ok(odd.includes('הלקוח קבע כמות בעצמו: פח אשפה 3 (לפי החישוב שלנו: 8).'), odd.join(' | '));
  const r = repEmail(hs, '').text; assert.ok(r.includes('הלקוח קבע 3 (לפי החישוב שלנו: 8)') && r.includes('הלקוח קבע 1') && !r.includes('כמו שקבעתם'));
  assert.ok(customerText(hs, '').includes('3 כמו שקבעתם (לפי החישוב שלנו: 8)')); console.log('ok a hand-set count reads as the customer\'s for the rep'); }
