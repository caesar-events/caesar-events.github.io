// Run: node --experimental-strip-types tests/month-ru-ar.test.mts
// Spec 28.12 (with the chat's #994): a month the customer types in Russian or Arabic reaches the spec, in either Arabic
// month system ("يونيو" or "حزيران", joined to "ب", with or without a hamza); the app itself says Arabic months in one
// system, the local one, on the chat's lines and in the customer's mail.
import assert from 'node:assert/strict';
import fs from 'node:fs'; import vm from 'node:vm';
import { dateIn } from '../supabase/functions/api/mail-lang.ts';
const ctx = vm.createContext({ window: {}, console });
for (const f of ['chat/words.js', 'chat/lang.js']) vm.runInContext(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), ctx, { filename: f });
const month = (t: string) => vm.runInContext(`monthIn(glossed(${JSON.stringify(t)}))`, ctx);
const date = (t: string) => vm.runInContext(`dateIn(${JSON.stringify(t)},new Date("2026-12-28T10:00:00Z"))`, ctx);
let n = 0; const t = (name: string, f: () => void) => { f(); n++; };
const M: [string, number][] = [['в декабре', 12], ['в начале ноября', 11], ['в конце августа', 8], ['в мае', 5], ['мама и папа', 0], ['маленький', 0],
  ['في ديسمبر', 12], ['في كانون الأول', 12], ['في كانون الاول', 12], ['بحزيران', 6], ['بشهر حزيران', 6], ['في يونيه', 6], ['بآب', 8], ['في اغسطس', 8],
  ['في إبريل', 4], ['في اذار', 3], ['في تشرين الاول', 10], ['بنوفمبر', 11], ['في ايلول', 9], ['مع أبي', 0], ['الشهر الجاي', 0]];
for (const [s, w] of M) t(`"${s}" is month ${w}`, () => assert.equal(month(s), w, s));
for (const [s, w] of [['15 حزيران', '2027-06-15'], ['5 يونيو', '2027-06-05'], ['في 20 تشرين الثاني', '2027-11-20'], ['3 آب 2027', '2027-08-03'], ['15 июня', '2027-06-15']] as const)
  t(`"${s}" is ${w}`, () => assert.equal(date(s), w, s));
t('the chat says Arabic months in the local system', () => { const MT = vm.runInContext('MON_TR[2]', ctx); assert.equal(MT[5], 'حزيران'); assert.equal(MT[10], 'تشرين الثاني'); assert.ok(!/يونيو|نوفمبر/.test(MT.join(' '))); });
t('the chat\'s Arabic examples use the local names', () => { const src = fs.readFileSync(new URL('../chat/lang.js', import.meta.url), 'utf8'); assert.ok(src.includes('مثلًا 15 آب.') && src.includes('مثلًا: عرس في آب،')); });
t('the Arabic mail date uses the local month and Latin digits', () => { const d = dateIn('2027-06-15', 'ar' as any); assert.ok(d.includes('حزيران') && d.includes('15') && d.includes('2027') && !/يونيو|[٠-٩]/.test(d), d); });
console.log(`month-ru-ar: ${n} checks passed`);
