// One name per thing (docs/ux-glossary.md). Fails when an old or banned word is back in what customers, reps or the
// chat model read: the app, the rep page, the spec page, the emails, the chat and its prompt.
// To fix a failure: use the word the message names. If the word is right where it stands (a parser that has to
// understand what customers type, say), add the file to that rule's skip list with a comment saying why.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const FILES = ['index.html', 'admin.html', 'accessibility.html', 'spec/spec.js', 'spec/order-send.js', 'chat/chat.js',
  'chat/questions.js', 'supabase/functions/api/deliver.ts', 'supabase/functions/api/lines.ts', 'supabase/functions/api/mail.ts',
  'supabase/functions/advise/index.ts', 'supabase/functions/brief/index.ts', 'chat/words.js', 'supabase/functions/api/index.ts',
  'supabase/functions/admin/extras.ts', 'supabase/functions/admin/index.ts', 'supabase/functions/admin/track.ts',
  'supabase/functions/admin/forget.ts', 'supabase/functions/admin/import.ts'];
// chat.js and words.js read what customers type, so they must still understand the words customers use
const PARSERS = ['chat/chat.js', 'chat/words.js'];
const RULES = [
  { bad: /צוות סידור/, use: 'צוות הקמה', why: 'one term for the setup crew (13.12)' },
  { bad: /ריהוט/, use: 'ציוד', why: 'the items are "ציוד"' },
  { bad: /צילום/, use: 'תמונה', why: 'the customer\'s picture is "תמונה" (the verb "לצלם" is fine)' },
  { bad: /החלל/, use: 'המקום', why: 'the yard or hall is "המקום"' },
  { bad: /אזור האירוע/, use: 'המקום', why: 'the yard or hall is "המקום"' },
  { bad: /מספר הזמנה|אסמכתא/, use: 'מספר בקשה', why: 'nothing is ordered yet when the spec is sent' },
  { bad: /רנדר|סימולציה/, use: 'הדמיה', why: 'the picture the AI makes is "הדמיה"' },
  { bad: /סוכן|איש מכירות|אנשי מכירות/, use: 'נציג', why: 'Caesar\'s person is "נציג"' },
  { bad: /משתתפים|מוזמנים/, use: 'אורחים', why: 'the people at the event are "אורחים"', skip: PARSERS },
  { bad: /הצעה, לאשר/, use: 'המלצה, לאשר', why: '"הצעה" clashes with "הצעת מחיר"' },
  { bad: /כלים ותאורה/, use: '(פרחים, נרות ותאורה)', why: 'tableware is a catalog group, so it is equipment' },
  { bad: /צוות (?:הרכבה|התקנה|סבלים)/, use: 'צוות הקמה', why: 'one term for the setup crew (13.12)' },
  { bad: /(?:מקום|אולם|חצר) (?:ה)?דוגמה/, use: 'במקום לדוגמה', why: 'one name for the sample venue' },
  { bad: /דוגמא(?!ות)/, use: 'דוגמה', why: 'spelling' },
  // tone (docs/ux-glossary.md, "טון"): plain spoken Hebrew, no office or legal words, no blame, no promises
  { bad: /(?<![א-ת])(?:אנא|הנכם|הינכם|הינו|הינה|בזאת|לעיל|הנ"ל|כמו כן)(?![א-ת])|(?<![א-ת])נא ל(?=[א-ת])/, use: 'מילים פשוטות', why: 'tone: no office or legal Hebrew', skip: PARSERS },
  { bad: /(?<![א-ת])ללא(?![א-ת])/, use: 'בלי', why: 'tone: the spoken word', skip: PARSERS },
  { bad: /לקוח(?:ה)? יקר|משתמש יקר/, use: 'פנייה בלי תואר', why: 'tone: no form-letter openings' },
  { bad: /(?<![א-ת])(?:אופס|שגיאה|אירעה|בעיה טכנית|תקלה טכנית)/, use: 'מה קרה ומה לעשות', why: 'tone: an error says what happened and what to do next', skip: PARSERS },
  { bad: /(?<![א-ת])בטא(?![א-ת])/, use: 'עדיין בניסוי', why: 'tone: no product jargon' },
  { bad: /מחיר(?:ה)? (?:ה)?סופי|(?<!לא )מובטח|(?<![א-ת])(?:ב)?חינם/, use: 'הנציג שולח הצעת מחיר', why: 'no promise Caesar has not made (ceo-questions 10, 23)' },
];
// Every word the rules ask for is in the glossary, so the two never drift apart
const GLOSSARY = fs.readFileSync(path.join(ROOT, 'docs', 'ux-glossary.md'), 'utf8');
for (const r of RULES) if (!GLOSSARY.includes(r.use.replace(/[()]/g, ''))) {
  console.error(`terms: "${r.use}" is a rule here but not in docs/ux-glossary.md`); process.exit(1);
}
// Hits already sent to the team that owns the file: [file, the words on that line, who fixes it]. They pass for now,
// and the note at the end lists them. A new hit on another line still fails. Take a line out once its fix has
// merged (the test says when a line here no longer matches anything).
const KNOWN = [
  ['chat/chat.js', 'מתאים לכם ריהוט', 'chat: the opening line'],
  ['supabase/functions/api/deliver.ts', 'בדקה את הריהוט', 'spec: the sample-venue rep line'],
  ['supabase/functions/api/deliver.ts', 'לפי הצילום', 'spec: the rep summary'],
  ['supabase/functions/api/deliver.ts', 'הצעה, לאשר', 'spec #366'],
  ['supabase/functions/api/deliver.ts', 'כלים ותאורה', 'spec #366'],
  ['spec/spec.js', 'כלים ותאורה', 'spec: the spec page picture note'],
];
const isKnown = (f, rule, text) => KNOWN.find(([kf, words]) => kf === f && text.includes(words) && rule.bad.test(words));
// a "// " comment explains code and is not shown to anyone ("https://" has no space after the slashes)
const code = line => line.replace(/(^|\s)\/\/ .*$/, '');
const bad = [], known = new Set(), used = new Set();
for (const f of FILES) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
    const text = code(line);
    for (const r of RULES) {
      if ((r.skip || []).includes(f)) continue;
      const m = text.match(r.bad);
      if (!m) continue;
      const k = isKnown(f, r, text);
      if (k) { known.add(`${f}: "${m[0]}" (${k[2]})`); used.add(k); continue; }
      bad.push(`${f}:${i + 1}: "${m[0]}" should be "${r.use}" (${r.why}): …${text.slice(Math.max(0, m.index - 30), m.index + 40).trim()}…`);
    }
  });
}
if (bad.length) {
  console.error(`Old or banned words (docs/ux-glossary.md):\n${bad.join('\n')}`);
  process.exit(1);
}
const stale = KNOWN.filter(k => !used.has(k));
for (const k of known) console.log('waiting on its team: ' + k);
for (const [f, b, who] of stale) console.log(`fixed, take it out of KNOWN: ${f} "${b}" (${who})`);
console.log(`ok terms (${known.size} waiting on their teams)`);
