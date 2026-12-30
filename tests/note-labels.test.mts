// Run: node --experimental-strip-types tests/note-labels.test.mts
// Spec 28.12: what the customer asked in the chat that the app could not do itself goes to the rep in the order's note,
// with the app's own labels around it ("שאלה מהשיחה:", the count typed below the minimum, "יותר מ-100 אורחים", the
// rough-date sentence). The customer's words show once and as their own; the labels never reach the customer, and
// "יותר מ-100 אורחים" is no longer printed as if the customer wrote it.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { repEmail, customerEmail, customerText, repSummary, noteParts } from '../supabase/functions/api/deliver.ts';
const require = createRequire(import.meta.url);
const S = require('../spec/spec.js');
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log('ok', name); };
const note = 'התאריך משוער, עוד לא סגרנו יום. שולחן לעוגה ליד הבריכה. שאלה מהשיחה: אפשר לשלם באשראי? יותר מ-100 אורחים';
const spec: any = { orderId: '11111111-2222-3333-4444-555555555555', no: 'K-222222', guests: 100, date: '2027-06-15', address: 'הרצל 1, תל אביב', area: 'center', areaName: 'גוש דן', style: '', layout: '', note, lines: [{ id: 'tb-oak', name: 'שולחן', q: 10, reason: 'שולחן לכל 10', origin: 'picked' }], customer: { email: 'c@example.com', phone: '0501234567' } };
t('the note splits into the customer\'s words, the question and the over-100 pick', () => {
  const p = noteParts(note.replace(/^התאריך משוער, עוד לא סגרנו יום\.\s*/, ''));
  assert.equal(p.wish, 'שולחן לעוגה ליד הבריכה'); assert.deepEqual(p.asks, ['אפשר לשלם באשראי?']); assert.equal(p.over, true);
});
t('the rep reads the pick as the app\'s line, not as the customer\'s words', () => {
  const s = repSummary(spec);
  assert.equal(s.wish, 'שולחן לעוגה ליד הבריכה');
  assert.ok(s.asks.some((a) => a.includes('יותר מ-100 אורחים') && a.includes('המפרט בנוי ל-100')), s.asks.join(' | '));
  for (const k of ['html', 'text'] as const) {
    const r = repEmail(spec, '')[k];
    assert.equal(r.split('שולחן לעוגה ליד הבריכה').length - 1, 1, k + ': the request once');
    assert.equal(r.split('אפשר לשלם באשראי?').length - 1, 1, k + ': the question once');
  }
});
for (const lang of ['he', 'en', 'ru', 'ar']) t(`${lang}: the customer's mail keeps their words once and none of the app's labels`, () => {
  const s = { ...spec, details: lang === 'he' ? undefined : { lang } };
  for (const m of [customerEmail(s, '').html, customerText(s, '')]) {
    assert.equal(m.split('שולחן לעוגה ליד הבריכה').length - 1, 1, 'the request once');
    for (const w of ['שאלה מהשיחה', 'יותר מ-100 אורחים', 'מספר האורחים שנכתב בשיחה']) assert.ok(!m.includes(w), w);
  }
});
for (const lang of ['he', 'en', 'ru', 'ar']) t(`${lang}: the downloaded file keeps their words once and none of the app's labels`, () => {
  const tr: Record<string, string[]> = { 'בערך': ['about', 'примерно', 'حوالي'], 'התאריך משוער, עוד לא סגרנו יום.': ['The date is a rough one; you haven\'t fixed a day yet.', 'Дата примерная, день ещё не выбран.', 'التاريخ تقريبي، لم تحددوا يومًا بعد.'] };
  const i = ({ en: 0, ru: 1, ar: 2 } as any)[lang];
  S.setLang(lang === 'he' ? null : (x: string) => (tr[x] ? tr[x][i] : x));
  const h = S.documentHTML({ lang, no: 'K-222222', lines: [{ id: 'tb-oak', name: 'שולחן', qty: 10, group: 'tables' }], guests: 100, dateText: '15.6.2027', note });
  S.setLang(null);
  assert.equal(h.split('שולחן לעוגה ליד הבריכה').length - 1, 1, 'the request once');
  assert.equal(h.split('אפשר לשלם באשראי?').length - 1, 1, 'the question once');
  for (const w of ['שאלה מהשיחה', 'יותר מ-100 אורחים', 'מספר האורחים שנכתב בשיחה']) assert.ok(!h.includes(w), w);
  const about: Record<string, string> = { he: 'בערך', en: 'about', ru: 'примерно', ar: 'حوالي' };
  assert.ok(h.includes(`${about[lang]} 15.6.2027`) && !h.includes('התאריך משוער'), 'the rough date reads "בערך 15.6.2027", in the language (release 9)');
});
t('the file heads the customer\'s words as the mails do: "הבקשה המיוחדת שלכם", in all four languages (UX 29.12)', () => {
  const h = S.documentHTML({ lang: 'he', no: 'K-222222', lines: [{ id: 'tb-oak', name: 'שולחן', qty: 10, group: 'tables' }], guests: 100, dateText: '15.6.2027', note });
  assert.ok(h.includes('<h2>הבקשה המיוחדת שלכם</h2>') && !h.includes('<h2>הבקשה שלכם</h2>'));
  const page = readFileSync(new URL('../chat/lang.js', import.meta.url), 'utf8'), mail = readFileSync(new URL('../supabase/functions/api/mail-lang.ts', import.meta.url), 'utf8');
  const pick = (src: string, re: RegExp) => JSON.parse((re.exec(src) || [])[1].replace(/'/g, '"'));
  assert.deepEqual(pick(page, /'הבקשה המיוחדת שלכם':(\[[^\]]*\])/), pick(mail, /"הבקשה המיוחדת שלכם": (\[[^\]]*\])/), 'the file and the mails say it the same way');
});
t('a note that is only the app\'s labels leaves no request section in the file', () => {
  assert.equal(S.noteShown('מספר האורחים שנכתב בשיחה: 6'), ''); assert.equal(S.noteShown('יותר מ-100 אורחים'), '');
  assert.equal(S.noteShown('שאלה מהשיחה: כמה זה עולה?'), 'כמה זה עולה?');
});
console.log(`note-labels: ${n} checks passed`);
