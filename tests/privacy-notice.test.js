// The privacy notice (openPrivacy in index.html) promises how long things are kept. Its numbers must match what the code
// really does, and only the parts Caesar must give stay as [..] slots for them to fill.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const html = (fs.readFileSync(path.join(root, 'index.html'), 'utf8') + '\n' + require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'join.js'), 'utf8') /* the sign-up screen moved to ui/join.js (UX 28.12) */);
const a = html.indexOf('function openPrivacy(){'), b = html.indexOf('\n  $(\'sheet\').classList.add(\'open\')}', a);
if (a < 0 || b < 0) throw new Error('openPrivacy not found');
const body = html.slice(a, b);
const fail = (m) => { throw new Error('privacy notice: ' + m); };

const slots = [...body.matchAll(/\[[א-ת][^\]\['`]*\]/g)].map(m => m[0]);
// launch 26.12 (UX): no [..] slot and no invented detail goes live. What Caesar still has to give is said in plain words.
if (slots.length) fail(`no [..] slot may go live, found: ${slots.join(' | ')}`);
if (!/const PRIVACY_DRAFT=false;/.test(html)) fail('the draft banner is off for the launch');
for (const w of ['כתובת החברה תתווסף כאן בקרוב.', 'מייל לפניות יתווסף כאן בקרוב.', 'עד אז הם נשמרים עד שתבקשו למחוק אותם.', 'האפליקציה לא שולחת לכם פרסום.'])
  if (!body.includes(w)) fail('the notice should say: ' + w);
// 27.12 Noam gave the registered name and number (his message in the project): exactly as he wrote them, in every language.
// The address and a privacy email are still to come, so no other number or address is written in.
const COMPANY = 'קיסר אחזקות - השכרה לאירועים בע"מ', COMPANY_NO = '516545639';
if (!body.includes(`${COMPANY}, ח.פ. ${COMPANY_NO}.`)) fail('the "who we are" part names the company and its number');
// UX 28.12: the notice in English, Russian and Arabic (chat/lang.js), the Hebrew text under it as the binding one
const vm = require('vm'), lctx = {}; vm.createContext(lctx);
vm.runInContext(fs.readFileSync(path.join(root, 'chat', 'lang.js'), 'utf8') + ';this.PRIVACY_TR=PRIVACY_TR', lctx);
const PTR = JSON.parse(JSON.stringify(lctx.PRIVACY_TR));
for (const L of ['en', 'ru', 'ar']) { const who = PTR[L].s[0][1]; if (!who.includes('\u2068' + COMPANY + '\u2069') || !who.includes(COMPANY_NO)) fail(`the ${L} notice names the company and its number, the name kept in Hebrew`); }
if (/\d{9}|@[a-z]/i.test(body.split(COMPANY_NO).join('').replace(/Supabase|Google|Resend|Cloudflare/g, ''))) fail('no other number or address is written in until Caesar gives it');

const sweep = fs.readFileSync(path.join(root, 'supabase/functions/admin/sweep.ts'), 'utf8');
const m = sweep.match(/ORPHAN_DAYS = (\d+), SENT_DAYS = (\d+)/);
if (!m) fail('sweep.ts periods not found');
if (!body.includes(`מפרט שלא נשלח נמחקים אחרי ${m[1]} יום`)) fail(`unsent pictures should say ${m[1]} days`);
if (+m[2] !== 365 || !body.includes('מפרט שנשלח נמחקים אחרי 12 חודשים')) fail('sent pictures should say 12 months (365 days in sweep.ts)');

const api = fs.readFileSync(path.join(root, 'supabase/functions/api/index.ts'), 'utf8');
if (!/createSignedUrl\(p, 60 \* 60 \* 24 \* 30\)/.test(api) || !body.includes('הקישור להדמיה שבמייל פועל 30 יום')) fail('the mail picture link should say 30 days, as api signs it');

const sql = fs.readFileSync(path.join(root, 'supabase/migrations/20261213_retention.sql'), 'utf8');
if (!/email_codes where sent_at < now\(\) - interval '1 day'/.test(sql) || !body.includes('קוד ההרשמה נמחק אחרי יום')) fail('sign-up code period should match the retention sql (1 day)');
if (!/events e\s+where e\.at < now\(\) - interval '13 months'/.test(sql) || !body.includes('אחרי 13 חודשים')) fail('usage period should match the retention sql (13 months)');

if (!/function notMe\(\)\{dropTicket\(\)/.test(html) || !/function dropTicket\(\)\{[^}]*removeItem\('ks_me'\)/.test(html)) fail('"לא אתם?" must clear what the phone keeps, as the notice says');
if (!body.includes('לא אתם? החלפת פרטים')) fail('the notice should name the "לא אתם?" button');
// privacy data map 13.12: the IP is never stored (rate limits keep only a keyed hash of it), and a rep's WhatsApp chat stays in WhatsApp
if (!body.includes('את כתובת ה-IP שלכם אנחנו לא שומרים')) fail('the notice should say the IP is not stored');
if (!/"c:" \+ \(await hmac\("ip:" \+ clientIp\(req\)\)\)/.test(api)) fail('api must keep only a keyed hash of the IP, as the notice says');
if (!body.includes('השיחה נשמרת גם בוואטסאפ')) fail('the notice should name WhatsApp, which the rep page opens');
console.log('ok privacy notice (no slots, periods match the code)');

// UX round 64: each step that hands something over says so in a line, with the privacy link, and matches what the code does
{
  const need = (s, m) => { if (!html.includes(s)) fail(m); };
  need("${LIVE?(signedUp()?'התמונה עוברת לקיסר אירועים רק כדי להכין לכם את ההדמיה ואת המפרט.':'התמונה נשארת רק במכשיר הזה עד שתמסרו מייל וטלפון.'):'בדמו התמונה לא יוצאת מהמכשיר הזה.'} <button class=\"lnk inl\" onclick=\"openPrivacy()\">פרטיות</button>", 'the photo screen says the photo stays on the phone until sign-up');
  if (!/function startClear\(\)\{\n  if\(!LIVE\|\|!S\.photo\|\|!TICKET\|\|photoStop\(\)\)return;/.test(html)) fail('the photo must not leave the phone before sign-up (startClear needs a ticket), as the photo screen says');
  need('מכאן התמונה, המייל והטלפון עוברים לקיסר אירועים, כדי להכין לכם הדמיה ולחזור אליכם עם הפרטים. המייל והטלפון נשמרים גם במכשיר הזה', 'sign-up says what it hands over and what the phone keeps');
  need("${tu('המפרט, הכתובת וההדמיה נשמרים אצל קיסר אירועים.')} <button class=\"lnk inl\" onclick=\"openPrivacy()\">${tu('פרטיות')}</button>", 'the spec says what sending keeps');
  if (/const EV_KEEP=\[[^\]]*'addr'/.test(html)) fail('the notice says the address is not kept on the phone');
  console.log('ok privacy lines on photo, sign-up and spec');
}

// Privacy pass 14.12 (code team): what the app collects after the 13-14.12 merges is named in the notice, and the
// EN/RU/AR summary for chat customers carries the same periods.
{
  const has = (s, m) => { if (!body.includes(s)) fail(m); };
  has('באיזו שפה כתבתם בשיחה', 'the notice should say the chat language goes to the rep');
  if (!/lang: langText\(s\.details\)/.test(fs.readFileSync(path.join(root, 'supabase/functions/api/deliver.ts'), 'utf8'))) fail('deliver.ts no longer tells the rep the chat language: update the notice');
  has('ומאיפה הגעתם לאפליקציה', 'the notice should say where the customer came from (from=) is kept');
  if (!/'ad':\/\^\(site\|web\)\$\/\.test\(r\)\?'site':\/\^\(rep\|wa\|whatsapp\)\$\/\.test\(r\)\?'rep':''/.test(html)) fail('from= must stay one of ad, site or rep, as the notice says');
  has('מה שהנציג רושם על הפנייה שלכם', 'the notice should name the rep follow-up notes');
  has('את התמונה של המקום אחרי שהאפליקציה הוציאה ממנה', 'the notice should say reps see the emptied place photo');
  if (!/window\.HumanCheck&&HumanCheck\.on\(\)\?\['Cloudflare,/.test(body)) fail('Cloudflare must be named exactly when the human check is on');
  const dl = fs.readFileSync(path.join(root, 'supabase/migrations/20261214_deletion_log.sql'), 'utf8');
  if (/\b(email|phone|name)\b\s+text/.test(dl)) fail('deletion_log must hold no name, email or phone, as the notice says');
  has('אחרי מחיקה נשאר אצלנו רק רישום שהפרטים נמחקו ומתי', 'the notice should say a deletion record is kept');
  const bk = fs.readFileSync(path.join(root, '.github/workflows/backup.yml'), 'utf8');
  if (!/retention-days: 30\b/.test(bk) || !body.includes('גיבוי מוצפן של המאגר נשמר עד 30 יום')) fail('the backup period should say 30 days, as backup.yml keeps it');
  has('אחרי הפעם האחרונה שהשתמשתם באפליקציה', 'the keeping period starts from last use or the event, as admin/expire.ts counts it');
  // the full notice in each language: the same parts and lines as the Hebrew, the same periods, no [..] slot, every line through esc()
  const heSecs = [...body.matchAll(/\$\{sec\('([^']+)',(\[[\s\S]*?\]|'[^']*')\)\}/g)];
  if (heSecs.length !== 8) fail('eight Hebrew parts, found ' + heSecs.length);
  for (const L of ['en', 'ru', 'ar']) {
    const P = PTR[L];
    if (P.s.length !== heSecs.length) fail(`the ${L} notice has ${P.s.length} parts, the Hebrew ${heSecs.length}`);
    P.s.forEach(([, x], i) => { const n = Array.isArray(x) ? x.length : 0; const he = heSecs[i][2].startsWith('[') ? (heSecs[i][2].match(/'[^']*'(?=[,\]])/g) || []).length : 0; if (n !== he) fail(`${L} part ${i + 1}: ${n} lines, the Hebrew ${he}`); });
    const all = JSON.stringify(P);
    for (const w of ['30', '12', '13', '7', '90', '516545639', 'Supabase', 'Google', 'Resend', L === 'ar' ? 'واتساب' : 'WhatsApp']) if (!all.includes(w)) fail(`the ${L} notice should say ${w}`);
    if (/\[[^\]]*\]/.test(P.s.map(([t, x]) => [t].concat(x).join(' ')).join(' '))) fail(`the ${L} notice should have no [..] slot`);
    if (!P.bind || !P.he || !P.cf.startsWith('Cloudflare')) fail(`the ${L} notice says the Hebrew text binds, and names Cloudflare for the human check`);
  }
  const op = html.slice(a, b);
  if (!op.includes("l==='CF'?(window.HumanCheck&&HumanCheck.on()?P.cf:''):l")) fail('Cloudflare is named in every language exactly when the human check is on');
  if (!op.includes('<details class="prv-he">') || !/\$\{he\}<\/details>/.test(op)) fail('the Hebrew notice stays under a translation');
  if (!op.includes('${esc(l)}') || !op.includes('${esc(x)}') || !op.includes('${esc(P.bind)}')) fail('the translated lines go through esc()');
  console.log('ok privacy pass 14.12 + UX 28.12 (chat language, route, rep notes, Cloudflare, deletion record, backup, notice in 3 languages)');
}
