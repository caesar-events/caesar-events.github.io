// Run: node --experimental-strip-types tests/wa-lang.test.mts
// (26.12, coordinator's decision, chat's words) the rep's WhatsApp opening for a customer who used the app in English, Russian or
// Arabic: the Hebrew line, then one line in the customer's language. The rep mail (api deliver.ts) and the desk (admin.html)
// carry the same lines; Hebrew customers get the Hebrew line alone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { WA_LANG, waHello } from '../supabase/functions/api/deliver.ts';
import { chatLang } from '../supabase/functions/admin/extras.ts';

let n = 0; const t = (name: string, fn: () => void) => { try { fn(); n++; } catch (e) { console.error('FAIL: ' + name); throw e; } };
const he = 'שלום דנה, כאן קיסר אירועים, לגבי המפרט ששלחתם (בקשה K-ABC123).';
const s = (lang?: string) => ({ no: 'K-ABC123', customer: { name: 'דנה', email: 'a@b.co', phone: '0501234567' }, eventType: '', holiday: '', details: lang ? { lang } : undefined } as any);

t('the rep mail: Hebrew alone for Hebrew, the customer\'s line under it otherwise', () => {
  assert.equal(waHello(s()), he);
  assert.equal(waHello(s('he')), he);
  for (const L of ['en', 'ru', 'ar'] as const) assert.equal(waHello(s(L)), he + '\n' + WA_LANG[L]);
  assert.equal(waHello(s('fr')), he, 'an unknown language adds nothing');
});
t('the lines: one line each, no link, no price, no digits', () => {
  for (const v of Object.values(WA_LANG)) { assert.ok(!/[\n\r]|https?:|www\.|₪|\$|\d/.test(v), v); assert.ok(v.length < 160); }
  assert.ok(WA_LANG.en.startsWith('Hi, this is Caesar Events') && WA_LANG.ru.includes('Caesar Events') && WA_LANG.ar.includes('قيصر للمناسبات'));
});
t('the desk has the same three lines and adds them the same way', () => {
  const html = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  const m = html.match(/const WA_LANG=(\{[^\n]*\});/); assert.ok(m);
  assert.deepEqual(JSON.parse(JSON.stringify(vm.runInNewContext('(' + m![1] + ')'))), { ...WA_LANG });
  assert.ok(html.includes("(בקשה ${o.no}).`+(Object.hasOwn(WA_LANG,o.lang)?'\\n'+WA_LANG[o.lang]:''))};"), 'waTo adds the line under the Hebrew');
});
t('the desk gets the chat language as a code from the order event', () => {
  assert.deepEqual([chatLang({ lang: 'ru' }), chatLang({ lang: 'en' }), chatLang({ lang: 'ar' }), chatLang({ lang: 'he' }), chatLang({ lang: '<x>' }), chatLang(null), chatLang('ru')], ['ru', 'en', 'ar', '', '', '', '']);
});
console.log(`wa-lang: ${n} checks passed`);
