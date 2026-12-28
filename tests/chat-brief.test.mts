// What the rep learns from the chat (rep brief, 13.12): a short Hebrew brief, the customer's own words only where they
// matter and marked with their language, and the whole chat one tap away. No model is asked; these are fixed word lists.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chatBrief, cleanChat, langOf, briefLines, quoteText, OUTSIDE_WORDS, CHAT_LINK_WORDS, MAX_TURNS } from '../supabase/functions/api/chatbrief.ts';
import { repEmail, repText, crmPayload, briefFor, chatLink, BRIEF_WORDS, QUOTE_WORDS } from '../supabase/functions/api/deliver.ts';
import { chatOf, BRIEF_HEADS, extrasOf } from '../supabase/functions/admin/extras.ts';
let n = 0; const t = (name: string, f: () => void) => { try { f(); n++; } catch (e) { console.error('FAIL', name); throw e; } };
const T = (a: string, q = 'משהו נוסף?') => ({ q, a, free: true });

t('a bare "במה" in a list is a stage, "במה מדובר" is not; "קוקטייל" alone is a standing reception, not alcohol (spec 28.12 night)', () => {
  assert.ok(chatBrief([T('בר מצווה ל-300 איש עם בר, במה, רחבת ריקודים ופינת ישיבה')]).outside.includes('אוהל, במה או חופה'));
  assert.ok(!chatBrief([T('במה מדובר? במהלך הערב נרקוד')]).outside.includes('אוהל, במה או חופה'));
  assert.ok(!chatBrief([T('קבלת פנים לעומדים על הגג, קוקטייל')]).outside.includes('ברמן ואלכוהול'));
  assert.ok(chatBrief([T('ערב קוקטיילים עם ברמן')]).outside.includes('ברמן ואלכוהול'));
});
t('worries and things outside the catalog come out as Hebrew topic names, in any of the four languages', () => {
  const he = chatBrief([T('אנחנו חוששים שירד גשם, ויש מדרגות בכניסה'), T('יהיה גם דיג׳יי ונביא פרחים')]);
  assert.deepEqual(he.worries, ['מזג האוויר', 'נגישות ומדרגות']);
  assert.deepEqual(he.outside, ['מוזיקה והגברה', 'פרחים, נרות ועיצוב']);
  assert.deepEqual(chatBrief([T("We're worried it might rain, and we'll have a DJ")]).worries, ['מזג האוויר']);
  assert.deepEqual(chatBrief([T('Боимся, что будет дождь. Будет фотограф')]).outside, ['צלם']);
  assert.deepEqual(chatBrief([T('נרצה בר משקאות כפרי וכוסות יין')]).outside, [], 'the catalog has drinks bars and wine glasses');
  assert.deepEqual(chatBrief([T('نخاف من المطر، وسيكون هناك مصور')]).worries, ['מזג האוויר']);
});
t('a weak topic (space, parking, noise, timing) counts only next to a worry word', () => {
  assert.deepEqual(chatBrief([T('המקום קטן ונעים')]).worries, []);
  assert.deepEqual(chatBrief([T('אני חוששת שהמקום קטן מדי')]).worries, ['המקום צפוף']);
  assert.deepEqual(chatBrief([T('I am not sure, what if they are late?')]).worries, ['זמנים']);
  assert.deepEqual(chatBrief([T('אני קצת לחוץ מכל זה')]).worries, ['חשש כללי, לשאול במה']);
});
t('ordinary words are not worries: no problem, a style "in the spirit of", dear guests, a stage of the evening, cold drinks', () => {
  const plain = ['אין בעיה, נמשיך', 'No problem at all', 'Без проблем', 'لا مشكلة', 'ברוח כפרית ובוהו', 'במהלך הערב נעשה טקס', 'במה מדובר בעצם?', 'משקה קר מהמקור',
    'Дорогие гости будут рады', 'Сцена не нужна, нужны столы', 'cold drinks by the pool', 'холодильник есть', 'жареное мясо на гриле', 'לאורחים יקרים שלנו'];
  for (const p of plain) assert.deepEqual(chatBrief([T(p)]).worries, [], p);
  assert.deepEqual(chatBrief([T('במהלך הערב נעשה טקס')]).outside, [], 'במהלך is not a stage');
  assert.deepEqual(chatBrief([T('נצטרך במה קטנה לנאומים')]).outside, ['אוהל, במה או חופה']);
  // outside-catalog map (13.12): catering, a dance floor, cleaning, security and insurance are leads for the rep too
  assert.deepEqual(chatBrief([T('יש לנו קייטרינג, צריך רחבת ריקודים וגם מישהו לניקיון אחרי')]).outside, ['קייטרינג', 'רחבת ריקודים', 'ניקיון']);
  assert.deepEqual(chatBrief([T('Do you have insurance? We need security guards')]).outside, ['אבטחה', 'ביטוח']);
  assert.deepEqual(chatBrief([T('Сохраните, пожалуйста, и пинуй')]).outside, [], 'сохран is not охрана');
  assert.deepEqual(chatBrief([T('פינוי הציוד בערב')]).outside, [], 'taking the gear back is Caesar\'s own');
});
t('only typed words are read and quoted, at most three, short, each once, never a question the rep already reads', () => {
  const ready = chatBrief([{ q: 'האירוע בחוץ או בפנים?', a: 'בחוץ, בחצר או בגינה' }, { q: 'x', a: 'גשם' }]);
  assert.deepEqual(ready, { worries: [], outside: [], quotes: [] }, 'a ready answer says nothing new');
  const many = chatBrief([T('חוששים מגשם'), T('יהיה דיג׳יי'), T('נביא עוגה'), T('צלם יגיע'), T('חוששים מגשם')]);
  assert.equal(many.quotes.length, 3);
  const long = chatBrief([T('חוששים מגשם ' + 'מאוד '.repeat(60))]);
  assert.ok(long.quotes[0].text.length <= 140 && long.quotes[0].text.endsWith('…'));
  const asked = chatBrief([T('יש לכם אוהל למקרה של גשם?')], '', ['יש לכם אוהל למקרה של גשם?']);
  assert.deepEqual(asked.quotes, [], 'the question is already under "to answer"');
  assert.deepEqual(asked.worries, ['מזג האוויר'], 'but the rep still reads the worry');
  const wish = chatBrief([], 'נביא גם בלונים');
  assert.deepEqual(wish.outside, ['פרחים, נרות ועיצוב']); assert.deepEqual(wish.quotes, [], 'the request box is shown whole elsewhere');
});
t('a quote carries the language it was written in', () => {
  assert.equal(langOf('We will bring a DJ'), 'en'); assert.equal(langOf('Будет фотограф'), 'ru'); assert.equal(langOf('سيكون هناك مصور'), 'ar'); assert.equal(langOf('יהיה צלם'), ''); assert.equal(langOf('123'), '');
  assert.equal(quoteText({ text: 'We will bring a DJ', lang: 'en' }), '"We will bring a DJ" (במקור באנגלית)');
  assert.equal(quoteText({ text: 'יהיה צלם', lang: '' }), '"יהיה צלם"');
});
t('the chat is cleaned: plain text, short, 40 turns at most, no direction marks, no markup', () => {
  const c = cleanChat([{ q: 'מתי?', a: '<b>‮בקיץ</b>\n', free: 1 }, { q: 'x', a: '' }, 'nope', null, ...Array(60).fill({ q: 'q', a: 'a' })]);
  assert.equal(c.length, MAX_TURNS - 3, 'the 40 cap counts the raw list, then empty and broken turns are dropped');
  assert.deepEqual(c[0], { q: 'מתי?', a: 'b בקיץ /b', free: true });
  assert.equal(cleanChat([{ q: 'q', a: 'call me at +972 50-123-4567 or dana@example.com, 120 guests on 15.8.2027' }])[0].a, 'call me at [מספר] or [מייל], 120 guests on 15.8.2027', 'no phone or email on the event row');
  assert.equal(cleanChat([{ q: 'q', a: 'טלפון 0501234567' }])[0].a, 'טלפון [מספר]');
  assert.deepEqual(cleanChat('x'), []); assert.deepEqual(cleanChat([{ q: 'q', a: 'a', free: 'yes' }]), [{ q: 'q', a: 'a' }]);
});
t('none of the "not in the catalog" topics is a catalog product', () => {
  const cat = JSON.parse(readFileSync(new URL('../engine/catalog.json', import.meta.url), 'utf8')).items as Record<string, { name: string }>;
  const names = Object.values(cat).map((x) => x.name).join(' | ');
  for (const w of OUTSIDE_WORDS) for (const part of w.split(/,\s*|\s+או\s+|\s+ו(?=[א-ת])/)) assert.ok(!names.includes(part.trim()), `${w} (${part}) is in the catalog: ${names}`);
  for (const x of Object.values(cat)) assert.deepEqual(chatBrief([T('נרצה גם ' + x.name)]).outside, [], `${x.name} is a catalog product, not something Caesar lacks`);
});

const spec: any = { orderId: '11111111-2222-3333-4444-555555555555', no: 'K-111111', guests: 30, date: '2026-12-24', address: 'הרצל 1', area: 'sharon', areaName: 'השרון', style: '', layout: '', note: '',
  lines: [{ id: 'tb-oval', name: 'שולחן', q: 4, reason: '', origin: 'picked' }], customer: { email: 'cust@example.com', phone: '0501234567' } };
const chat = [{ q: 'האירוע בחוץ או בפנים?', a: 'בחוץ, בחצר או בגינה' }, T("We're worried about rain. We'll bring our own DJ"), T('<img src=x onerror=alert(1)> חוששים')];
t('the rep mail: a short Hebrew brief, the quotes marked, and a link to the whole chat on the rep page', () => {
  const s = { ...spec, chat }, m = repEmail(s, '').html, tx = repText(s, '');
  for (const x of [m, tx]) { assert.ok(x.includes(BRIEF_WORDS) && x.includes('חששות שעלו בשיחה: מזג האוויר') && x.includes('הוזכר בשיחה ולא נמצא בקטלוג: מוזיקה והגברה') && x.includes(QUOTE_WORDS)); assert.ok(x.includes('(במקור באנגלית)')); }
  assert.ok(m.includes(`href="${chatLink(s)}"`) && chatLink(s).endsWith('#K-111111-chat') && m.includes(CHAT_LINK_WORDS(3)));
  assert.ok(m.includes('dir="auto" lang="en"'), 'the English quote reads left to right inside the Hebrew mail');
  assert.ok(!/<img/.test(m), 'the customer\'s markup is text');
  assert.ok(!m.includes('בחוץ, בחצר או בגינה'), 'the transcript is not dumped into the mail');
  assert.ok(tx.includes(`${CHAT_LINK_WORDS(3)}: ${chatLink(s)}`));
});
t('no chat, no brief: the mail stays as it was', () => {
  const m = repEmail(spec, '').html;
  assert.ok(!m.includes(BRIEF_WORDS)); assert.ok(!repText(spec, '').includes(BRIEF_WORDS));
  assert.equal(crmPayload(spec).event.chat, null);
});
t('the CRM gets the brief and the whole chat, the customer\'s words marked as theirs', () => {
  const c = crmPayload({ ...spec, chat }) as any;
  assert.deepEqual(c.event.chat.worries, ['מזג האוויר', 'חשש כללי, לשאול במה']); assert.deepEqual(c.event.chat.outside, ['מוזיקה והגברה']);
  assert.equal(c.event.chat.turns.length, 3); assert.deepEqual(c.event.chat.turns[1], { q: 'משהו נוסף?', a: chat[1].a, typed: true }); assert.equal(c.event.chat.turns[0].typed, false);
  assert.ok(c.customer_typed.includes('event.chat.quotes') && c.customer_typed.includes('event.chat.turns'));
});
t('the rep page reads what the api saved: the same brief lines, the quotes, the chat, all as plain text', () => {
  const b = briefFor(cleanChat(chat), '');
  const e = chatOf({ chat: cleanChat(chat), brief: b });
  assert.deepEqual(e.brief, briefLines(b), 'the same sentences as the mail');
  assert.deepEqual(BRIEF_HEADS, { tables: 'ביקשו בשיחה שולחן נפרד', worries: 'חששות שעלו בשיחה', outside: 'הוזכר בשיחה ולא נמצא בקטלוג' });
  assert.equal(e.chat.length, 3); assert.equal(e.chat[1].typed, true); assert.equal(e.chat[0].typed, false);
  assert.deepEqual(e.quotes.map((q) => q.lang), b.quotes.map((q) => q.lang));
  const bad = chatOf({ chat: [{ q: '<b>', a: '‮x<script>', free: 1 }, ...Array(80).fill({ q: 'q', a: 'a' })], brief: { worries: ['<i>x</i>', 5, ...Array(20).fill('y')], outside: 'no', quotes: [{ text: '<b>q</b>', lang: 'constructor' }, 7] } });
  assert.equal(bad.chat.length, 40); assert.ok(!/[<>‮]/.test(JSON.stringify(bad)));
  assert.equal(bad.quotes.length, 1); assert.equal(bad.quotes[0].lang, '');
  assert.ok(bad.brief.length === 1 && bad.brief[0].split(',').length <= 8);
  assert.deepEqual(extrasOf({}, '').chat, []);
});
t('the rep page: the brief under what the chat said, the whole chat behind one tap, and the mail\'s link opens it', () => {
  const h = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
  assert.ok(h.includes('${briefBlock(o)}') && h.includes('function briefBlock(o)'));
  assert.ok(h.includes('/^#(K-[0-9A-F]{6})(-chat)?$/.exec(location.hash)'), 'only a spec number, and -chat, are taken from the address');
  assert.ok(h.includes('id="chat-${esc(o.no)}"') && h.includes("HASH_CHAT&&o.no===HASH?' open':''") && h.includes("$('chat-'+HASH)"));
  assert.ok(h.includes('<bdi dir="auto">${esc(t.a)}</bdi>'), 'each answer keeps its own direction');
  assert.ok(h.includes('במילים של הלקוח, כמו שכתב:') && h.includes('מה סיפרו בשיחה'));
});
console.log(`chat brief: ${n} tests passed`);
