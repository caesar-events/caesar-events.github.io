// Run: node --experimental-strip-types tests/five-orders-fixes.test.mts
// Five whole orders, offline (spec 28.12, tools/e2e/five-orders): every item, count, date and request agreed in the list, the
// picture plan, the saved file and both mails, with no price anywhere. What the run found, kept fixed here:
// - the rep mail quoted the customer's request twice (as a chat quote and in its own box), when the request was typed as the last answer
// - the English, Russian and Arabic customer mails called the visualization a "picture" ("Изображение", "الصورة"), unlike the app
// - the area stayed in Hebrew in those mails ("(צפון / דרום)"), and the Arabic tags were joined with a Latin comma
import assert from 'node:assert/strict';
import { chatBrief } from '../supabase/functions/api/chatbrief.ts';
import { customerEmail, customerText, repEmail } from '../supabase/functions/api/deliver.ts';
import { mailWords } from '../supabase/functions/api/mail-lang.ts';
import { checkLines, cleanInput } from '../supabase/functions/api/lines.ts';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log('ok', name); };
t('the request typed as the last answer is not quoted again', () => {
  const turns = [{ q: 'איזה אירוע?', a: 'חתונה של 250 אורחים', free: 1 }, { q: 'משהו נוסף?', a: 'בלי פרחים על השולחנות', free: 1 }] as any;
  const b = chatBrief(turns, 'בלי פרחים על השולחנות');
  assert.equal(b.quotes.length, 0, JSON.stringify(b.quotes)); assert.ok(b.outside.length > 0, 'still named in the summary');
});
const spec: any = { orderId: '11111111-2222-3333-4444-555555555555', no: 'K-333333', guests: 40, date: '2027-06-15', address: 'شارع الجبل 12، حيفا', area: 'far', areaName: 'צפון / דרום', style: 'לבן', layout: '', note: 'בלי פרחים על השולחנות',
  lines: [{ id: 'bar-white', name: 'בר משקאות לבן', q: 2, reason: 'בר משקאות לכל 20 אורחים', origin: 'auto', optional: true }], customer: { email: 'c@example.com', phone: '0501234567' },
  chat: [{ q: 'משהו נוסף?', a: 'בלי פרחים על השולחנות', free: 1 }] };
t('the rep mail shows the request once', () => { for (const k of ['html', 'text'] as const) assert.equal(repEmail(spec, '')[k].split('בלי פרחים על השולחנות').length - 1, 1, k); });
for (const [L, area, no] of [['en', 'North / South', /\bpicture\b/i], ['ru', 'Север / Юг', /Изображени/], ['ar', 'الشمال / الجنوب', /الصورة(?! التوضيحية)/]] as const)
  t(`${L}: the area in the mail's language, and the visualization by the app's word`, () => {
    const s = { ...spec, details: { lang: L } }, h = customerEmail(s, 'cid:viz').html, x = customerText(s, 'cid:viz');
    for (const m of [h, x]) { assert.ok(m.includes(area), area); assert.ok(!m.includes('צפון / דרום'), 'no Hebrew area'); assert.ok(!no.test(m.replace(/<[^>]+>/g, ' ')), String(no)); }
  });
t('Arabic tags are joined with an Arabic comma', () => assert.ok(customerText({ ...spec, details: { lang: 'ar' } }, '').includes('(أضفناه، بانتظار موافقتكم)')));
t('the mail words for the visualization', () => { assert.equal(mailWords('ar')('ההדמיה:'), 'الصورة التوضيحية:'); assert.equal(mailWords('ru')('לפתוח את ההדמיה'), 'Открыть визуализацию'); assert.equal(mailWords('en')('הדמיה של האירוע'), 'A visualization of the event'); });
t('the rules file\'s standing notes stay off the order (the rep mail, the desk, the CRM)', () => {
  const E = require('../supabase/functions/api/engine/engine.js'); E.use(require('../supabase/functions/api/engine/rules.json'), require('../supabase/functions/api/engine/catalog.json'));
  const pending: string[] = E.rules.pending; assert.ok(pending.length > 0, 'the rules file still has its standing notes');
  const c: any = checkLines(E, cleanInput({ guests: 30, event: { kind: 'family', time: 'day', setting: 'outdoor', food: 'buffet', layout: 'rows' }, table: 'tb-oval', chair: 'ch-nap', off: [], want: [], mine: [] }, 30)!, []);
  assert.ok(c.checked && !c.assumptions.some((a: string) => pending.includes(a)), JSON.stringify(c.assumptions));
  const m = repEmail({ ...spec, assumptions: c.assumptions, details: undefined }, ''); assert.ok(!/המנכ/.test(m.html + m.text));
});
console.log(`five-orders fixes: ${n} checks passed`);
