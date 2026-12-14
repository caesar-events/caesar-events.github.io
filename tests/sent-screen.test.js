// The sent screen answers "what now?": who comes back to the customer and how, that it is not an order yet, how to change
// something, and a short FAQ sheet. Nothing about timing or Caesar's phone is promised until Caesar fills CONTACT.
const fs = require('fs'), path = require('path'), vm = require('vm');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const fail = (m) => { throw new Error('sent screen: ' + m); };
const a = html.indexOf('const CONTACT='), b = html.indexOf("\n  $('sheet').classList.add('open')}", html.indexOf('function openFaq(){'));
if (a < 0 || b < 0) fail('CONTACT or openFaq not found');
const code = html.slice(a, b) + "\n  $('sheet').classList.add('open')}";
if (!/const CONTACT=\{reply:'',phone:'',hours:''\}/.test(code)) fail('CONTACT must stay empty until Caesar answers');
const run = (contact) => {
  const el = { innerHTML: '', classList: { add() {} } };
  const ctx = { $: () => el, tu: (s) => s, esc: (s) => String(s).replace(/[<>&"]/g, '') };
  vm.runInNewContext(code.replace(/const CONTACT=\{[^}]*\};/, 'var CONTACT=' + JSON.stringify(contact) + ';') + '\nopenFaq();', ctx);
  return el.innerHTML;
};
const empty = run({ reply: '', phone: '', hours: '' });
['מתי יחזרו אליי?', 'זו כבר הזמנה?', 'כמה זה עולה?', 'אפשר לשנות את המפרט?', 'מה כלול במחיר?', 'ההדמיה מחייבת?', 'לא קיבלתי מייל', 'openPrivacy()', '<h4>שאלות נפוצות</h4>']
  .forEach((w) => { if (!empty.includes(w)) fail('the FAQ is missing ' + w); });
if (empty.includes('איך מגיעים לקיסר') || empty.includes('תוך')) fail('with CONTACT empty the FAQ promises a time or a phone');
const full = run({ reply: 'תוך יום עסקים', phone: '03-0000000', hours: 'א-ה 9-17' });
if (!full.includes('חוזר אליכם תוך יום עסקים') || !full.includes('03-0000000') || !full.includes('א-ה 9-17')) fail('a filled CONTACT does not show');
const done = html.slice(html.indexOf('done:()=>'), html.indexOf("resetAll()\">${tu('אירוע חדש')}</button></div>`}"));
['onclick="openFaq()">${tu(\'שאלות נפוצות\')}<', 'רוצים לשנות משהו? ספרו לנציג כשיחזור אליכם', 'כדאי לבדוק בדואר הזבל', 'ורק אז ההזמנה נסגרת']
  .forEach((w) => { if (!done.includes(w)) fail('the sent screen is missing ' + w); });
if (done.includes("את ההדמיה ואת המפרט'")) fail('the sent screen says the picture was mailed without checking there is one');
// the rough-date sentence goes before the customer's note, and the server keeps 300 characters: the box leaves room for it
const ml = +(html.match(/<textarea id="note"[^>]*maxlength="(\d+)"/) || [])[1], soft = (html.match(/const SOFT_NOTE='([^']*)'/) || [])[1];
if (!ml || !soft || ml + soft.length + 1 > 300) fail('the note box plus the rough-date sentence can pass the 300 characters the server keeps');
// the chat can preset S.note up to 300 characters, past the box's maxlength: noteOut must still keep the sentence and stay within 300
{ const src = (html.match(/const NOTE_MAX=\d+;\nconst noteOut=[^\n]*/) || [])[0];
  if (!src) fail('noteOut with NOTE_MAX not found');
  else { const run = new Function('S', 'SOFT_NOTE', src + '; return noteOut();');
    const long = 'א'.repeat(299) + 'ת';
    const out = run({ dateSoft: true, note: long }, soft), plain = run({ dateSoft: false, note: long }, soft);
    if (out.length > 300 || !out.startsWith(soft)) fail('a long chat note pushes the rough-date sentence past 300: ' + out.length);
    if (plain !== long) fail('without the rough date the note should go whole: ' + plain.length);
    if (run({ dateSoft: true, note: '' }, soft) !== soft) fail('a rough date with no note should send only the sentence'); } }
console.log('ok sent screen (FAQ, change line, empty CONTACT promises nothing)');
