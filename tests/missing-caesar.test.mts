// Run: node --experimental-strip-types tests/missing-caesar.test.mts
// (24.12) What Caesar hasn't sent yet (the reply time, the office phone and hours, a rep address for replies) is left
// out of every surface: no stand-in text, no empty slot, no broken link and no promise Caesar didn't make. Pins it while
// CONTACT is empty in deliver.ts and index.html; when Caesar answers, the lines appear with the real words.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { CONTACT, customerEmail, customerText, repEmail, repText } from '../supabase/functions/api/deliver.ts';
const S = createRequire(import.meta.url)('../spec/spec.js');
const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
assert.deepEqual(CONTACT, { reply: '', phone: '', hours: '' }, 'still waiting on Caesar (CEO questions 21, 22)');
assert.match(html, /const CONTACT=\{reply:'',phone:'',hours:''\};/);
const lines = [{ id: 'tb-oval', name: 'שולחן', q: 4, reason: 'שולחן לכל 8', origin: 'picked', group: 'tables' }, { id: 'site-685', name: 'שולחן עץ שחור', q: 1, reason: 'הלקוח ביקש', origin: 'picked', group: 'tables', size: '200/80 ס״מ' }];
const base: any = { orderId: '[REDACTED-PAN]', no: 'K-111111', createdAt: '2026-12-24T10:00:00Z', guests: 30, date: '2026-12-31', address: 'הרצל 1, חדרה', area: 'sharon', areaName: 'השרון', style: '', layout: '', note: '', lines, viz: '', customer: { email: 'c@example.com', phone: '0501234567', verified: true } };
const body = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script>[\s\S]*?<\/script>/g, ''); // the page's own save script (spec-save.test.cjs) is code, not words
const BAD: [RegExp, string][] = [
  [/undefined|NaN|\[object/, 'stand-in text'], [/href=""|href="tel:"|href="mailto:"|src=""/, 'a broken link'],
  [/(?<![A-Za-z0-9_])\(\s*\)|\s·\s*·|<br>\s*<br>|,\s*\.|:\s*\.|\s{2,}\./, 'an empty slot'],
  [/תוך \d|בתוך|\d+ שעות|יום עסקים|within \d|\d+ hours|business day/i, 'a promise of a time'],
  [/TODO|XXX|placeholder|לורם|05X|000-0000|למשרד:\s*[.(]|call the office:\s*\./i, 'a placeholder'],
];
const check = (name: string, t: string) => { for (const [re, what] of BAD) assert.ok(!re.test(t), `${name}: ${what}: ${(t.match(re) || [''])[0]}`); };
for (const L of ['he', 'en', 'ru', 'ar']) for (const reply of [false, true]) {
  const s = { ...base, details: { lang: L } }, c = customerEmail(s, '', reply);
  check(`customer mail ${L}`, body(c.html)); check(`customer text ${L}`, c.text); check(`customer subject ${L}`, c.subject);
  assert.ok(!/להתקשר למשרד|call the office/i.test(c.text), L + ': no office line without a number');
}
const r = repEmail(base, '', Date.parse('2026-12-24T10:00:00Z'));
check('rep mail', body(r.html)); check('rep text', repText(base, '', Date.parse('2026-12-24T10:00:00Z'))); check('rep subject', r.subject);
const sp = S.fromEngine({ lines }, { guests: 30 });
check('spec page', S.listHTML(sp, (l: any) => S.rowHTML(l, '', ''))); check('download', body(S.documentHTML({ ...sp, guests: 30, date: '2026-12-31' })));
// the sent screen and the FAQ show the reply time and the office line only when CONTACT has them
for (const k of ['CONTACT.reply?', 'CONTACT.phone?']) assert.ok(html.split(k).length >= 3, 'index.html guards ' + k);
console.log('missing from Caesar: every surface leaves it out cleanly');
