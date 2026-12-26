// Run: node --experimental-strip-types tests/code-mail-lang.test.mts
// The sign-up code mail in the language the customer picked on the start screen (UX words, 26.12): subject, header and
// the three lines; English and Russian left to right, Arabic right to left; Hebrew when no language or an unknown one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { codeEmail, CODE_MINUTES } from '../supabase/functions/api/verify.ts';

let n = 0;
const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.error('FAILED:', name); throw e; } };
const HE = /[\u0590-\u05FF]/;
const words = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');

t('the counts are written for 10 minutes (Russian минут and Arabic دقائق fit 10 only)', () => assert.equal(CODE_MINUTES, 10));
t('Hebrew stays as it was, and is the fallback', () => {
  const he = codeEmail('012345');
  assert.equal(he.subject, '012345 הוא הקוד שלכם לקיסר אירועים');
  for (const l of [undefined, null, '', 'fr', 'he', 'EN']) assert.deepEqual(codeEmail('012345', l as any), he, String(l));
  assert.match(he.html, /<html lang="he" dir="rtl">/);
});
for (const [L, subj, dir, head] of [
  ['en', '012345 is your Caesar Events code', 'ltr', 'Caesar Events'],
  ['ru', '012345: ваш код для Caesar Events', 'ltr', 'Caesar Events'],
  ['ar', '012345 هو رمزكم لقيصر للمناسبات', 'rtl', 'قيصر للمناسبات'],
] as const) t(`${L}: the subject leads with the code, the mail reads in ${L}, ${dir}`, () => {
  const m = codeEmail('012345', L);
  assert.equal(m.subject, subj);
  assert.match(m.html, new RegExp(`<html lang="${L}" dir="${dir}">`));
  assert.ok(m.html.includes(head));
  assert.ok(!HE.test(words(m.html)), 'no Hebrew word in the ' + L + ' mail');
  assert.ok(!HE.test(m.text) && !HE.test(m.subject));
  assert.ok(m.html.includes('<span dir="ltr">012345</span>'), 'the code itself always left to right');
  assert.ok(m.text.includes('012345') && m.text.split('\n\n').length === 3, 'plain text: the same three lines');
  assert.ok(m.html.includes(String(CODE_MINUTES)));
  if (dir === 'ltr') assert.ok(!/direction:rtl/.test(m.html), 'no right-to-left style left');
});
t('the app sends the start screen\'s language with join', () => {
  const html = readFileSync('index.html', 'utf8');
  assert.ok(html.includes("call('join',Object.assign({email:v,phone:t,lang:UIL()}"));
  assert.match(readFileSync('supabase/functions/api/index.ts', 'utf8'), /codeEmail\(code, text\(b\.lang, 4\)\)/);
});
console.log(`${n} code mail language checks passed`);
