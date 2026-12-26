import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appIds, appOf, callbackOf, detailsText, extrasOf } from '../supabase/functions/admin/extras.ts';
import { detailsText as mailDetails, callbackText } from '../supabase/functions/api/deliver.ts';
let n = 0; const t = (name: string, f: () => void) => { f(); n++; };
const d = { season: 'summer', time: 'evening', setting: 'outdoor', food: 'buffet', seating: 'mixed' };
t('the back office words the chat answers like the rep email', () => {
  assert.equal(detailsText(d), mailDetails(d));
  for (const food of ['buffet', 'served', 'light', 'none']) assert.equal(detailsText({ food }), mailDetails({ food }));
});
t('unknown codes and markup do not get through', () => {
  assert.equal(detailsText({ season: '<b>x</b>', food: 'pizza' }), '');
  const e = extrasOf({ kind: 'יום הולדת<script>', holiday: 5, details: d }, 'דנה');
  assert.ok(!e.kind.includes('<'));
  assert.equal(e.holiday, '');
  assert.equal(e.name, 'דנה');
  assert.deepEqual(extrasOf(null, undefined), { kind: '', kind_said: '', holiday: '', details: '', lang: '', name: '', from: '', callback: '', app: null, brief: [], quotes: [], chat: [] });
});
t('the admin page shows the event type, name, chat answers, weekday and the to-confirm mark', () => {
  const h = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  for (const s of ['o.kind', 'o.name', 'o.details', 'מה סיפרו בשיחה', 'l.optional', 'המלצה, לאשר עם הלקוח', 'DAYS[w]']) assert.ok(h.includes(s), s);
  const a = readFileSync(new URL('../supabase/functions/admin/index.ts', import.meta.url), 'utf8');
  assert.ok(a.includes('extrasOf(') && a.includes('"props->>order_id"'));
});
t('the back office line adds the chat language (13.12)', () => {
  assert.equal(detailsText({ season: 'summer', lang: 'en', callback: ['human'] }), 'קיץ · השיחה באנגלית', 'the call-back reason has its own line at the top of the card (UX rep audit 13.12)');
  assert.equal(detailsText({ season: 'summer', lang: 'xx', callback: ['<b>'] }), 'קיץ');
  assert.equal(detailsText({ season: 'summer' }), mailDetails({ season: 'summer' }));
});
t('the back office line says when the smart chat fell back (chat fallback 13.12)', () => {
  for (const id of ['slow', 'cap', 'down', 'offline', 'cut']) assert.equal(detailsText({ season: 'summer', fallback: id }), "קיץ · הצ'אט החכם לא ענה", id);
  for (const k of ['nope', 'constructor', '__proto__']) assert.equal(detailsText({ season: 'summer', fallback: k }), 'קיץ', k);
});
t('keys like "constructor" give no word in the back office (code review 13.12)', () => {
  for (const k of ['constructor', '__proto__', 'toString', 'valueOf']) {
    const o = { season: k, time: k, setting: k, food: k, seating: k, lang: k, callback: [k], fallback: k };
    assert.equal(detailsText(o), '', k);
    assert.ok(!/native code|function/.test(extrasOf({ details: o }, k).details), k);
  }
});
t('a link from the rep email opens that spec after the code', () => {
  const h = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  assert.ok(h.includes("/^#(K-[0-9A-F]{6})(-chat)?$/.exec(location.hash)"), 'only a spec number (and -chat, the whole chat) is taken from the address');
  assert.ok(h.includes('id="o-${esc(o.no)}"') && h.includes("$('o-'+HASH)"));
});
t('the desk names the call-back reason in the rep email\'s words (UX rep audit 13.12)', () => {
  assert.equal(callbackOf({ callback: ['complaint', 'cancel', 'complaint'] }), 'תלונה, ביטול או החזר כספי');
  for (const k of ['human', 'upset', 'complaint', 'order', 'cancel']) assert.ok(callbackText({ callback: [k] } as any).includes(callbackOf({ callback: [k] })), k);
  assert.equal(callbackOf({ callback: ['<b>', 'constructor', 5] }), '');
  assert.equal(callbackOf(null), '');
});
t('the desk reads the phone\'s notes the api saved on the order event, with catalog names (UX rep audit 13.12)', () => {
  const props = { app: { big: 140, tight: ['hibar', 'bad id!'], nofit: ['sofa'], sample: true } };
  assert.deepEqual(appIds(props), ['hibar', 'sofa']);
  const names: Record<string, string> = { hibar: 'שולחן בר', sofa: 'ספה <b>' };
  assert.deepEqual(appOf(props, (i) => names[i]), { big: 140, tight: ['שולחן בר'], nofit: ['ספה  b'], sample: true, more: 0 });
  assert.deepEqual(appOf({ app: { tight: ['x1'] } }), { big: 0, tight: ['x1'], nofit: [], sample: false, more: 0 }, 'an unknown id shows as the id');
  assert.deepEqual(appOf({ app: { more: 14 } }), { big: 0, tight: [], nofit: [], sample: false, more: 14 }, 'site pieces past the 60 reach the desk, as the rep mail (25.12)');
  assert.equal(appOf({ app: { more: 5000 } }), null, 'a count past 1000 is dropped, as lines.ts');
  assert.equal(appOf({ app: { sample: true } }), null, 'sample alone is not a note');
  assert.equal(appOf({}), null);
  assert.equal(appOf({ app: { big: 99999 } }), null);
  assert.equal(extrasOf({ details: { callback: ['upset'] }, app: { nofit: ['sofa'] } }, '', (i) => names[i] || '').callback, 'הלקוח כתב בכעס');
  const a = readFileSync(new URL('../supabase/functions/admin/index.ts', import.meta.url), 'utf8');
  assert.ok(a.includes('flatMap(appIds)') && a.includes('from("products").select("id,name").in("id", flagged)'), 'the orders action looks the names up once');
});
console.log(`${n} tests passed`);
