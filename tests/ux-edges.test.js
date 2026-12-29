// Run: node tests/ux-edges.test.js   (no dependencies)
// UX 14.12, the edge screens a customer can reach (caesar/ux-edges-14-12.md). Each says calmly what happened and what to do next:
// - coming back after the spec was sent: the home screen says it is with the rep, so it is not sent twice
// - a picture that failed twice: going on without a picture becomes the main button
// - an address on the site that does not exist (an old or cut link): a page in Hebrew that leads back to the app
// - the daily send limit: what they chose is kept
// - the end screen: says when the email did not go out, and that the page can be closed
// - the customer's mail: what to do once the picture link has closed
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };
const line = (re) => { const m = html.match(re); assert.ok(m, 'not found: ' + re); return m[0]; };
const cut = (a, b) => { const s = html.indexOf(a), e = html.indexOf(b, s); assert.ok(s >= 0 && e > s, a); return html.slice(s, e); };
const esc = line(/const esc=.*?;(?=\s)/);

// the sent record, run against a fake localStorage
const sentSrc = [line(/const SENT_DAYS=30;let SENT=null;/), line(/function keepSent\(o\)\{.*/), line(/function dropSent\(\)\{.*/), line(/function loadSent\(now\)\{.*/), line(/const sentLine=.*/)].join('\n');
function mk({ live = true, date = '2027-03-01', now = '2026-12-14' } = {}) {
  const m = {}, ls = { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
  const api = new Function('LIVE', 'S', 'localStorage', 'today', esc + sentSrc + '\nreturn {keepSent,dropSent,loadSent,sentLine,get SENT(){return SENT}};')(live, { date }, ls, () => now);
  return { api, m };
}

ok('a sent spec is kept with its number and the event date only, never the address', () => {
  const { api, m } = mk();
  api.keepSent({ saved: true, no: 'K-1A2B3C', addr: 'הרצל 1, תל אביב' });
  const v = JSON.parse(m.ks_sent);
  assert.deepEqual(Object.keys(v).sort(), ['d', 'no', 't']); assert.equal(v.no, 'K-1A2B3C'); assert.equal(v.d, '2027-03-01');
  assert.ok(!m.ks_sent.includes('הרצל'));
});
ok('nothing is kept in the demo, or for an order the server did not save', () => {
  for (const [o, live] of [[{ saved: true, no: 'D-1234' }, false], [{ saved: false, no: 'D-1234' }, true], [{ saved: true }, true]]) {
    const { api, m } = mk({ live }); api.keepSent(o); assert.ok(!('ks_sent' in m));
  }
});
ok('it is recalled for 30 days, and forgotten once the event date has passed', () => {
  const { api, m } = mk(); api.keepSent({ saved: true, no: 'K-1' });
  const t = JSON.parse(m.ks_sent).t;
  assert.equal(api.loadSent(t + 29 * 864e5).no, 'K-1');
  assert.equal(api.loadSent(t + 31 * 864e5), null); assert.ok(!('ks_sent' in m), 'an old one is removed');
  const p = mk({ date: '2026-12-01' }); p.api.keepSent({ saved: true, no: 'K-2' });
  assert.equal(p.api.loadSent(Date.now()), null, 'the event is over');
});
ok('the line names the request, and a number with markup in it is escaped', () => {
  const { api } = mk();
  assert.equal(api.sentLine({ no: 'K-1A2B3C' }), 'המפרט שלכם (בקשה K-1A2B3C) כבר אצל הנציג.');
  assert.ok(!api.sentLine({ no: '<b>x' }).includes('<b>'));
});

// the home screen with a sent spec
const homeSrc = cut('home:()=>', ',\njoin:'), fn = line(/const firstName=.*?;(?= \/\/)/), route = "const FROM={from:'',place:''};" + line(/const ROUTE=[^]*?\};/);
const home = (sent, back = null) => new Function('S', 'signedUp', 'BACK', 'SENT', 'location', 'evLine', 'sentLine', esc + fn + route + '\nreturn ({' + homeSrc + '}).home;')(
  { name: '' }, () => false, back, sent, { search: '' }, () => 'האירוע שלכם שמור במכשיר הזה.', v => `המפרט שלכם (בקשה ${v.no}) כבר אצל הנציג.`)();
ok('coming back after sending: the home screen says the spec is with the rep and that changes go through the rep', () => {
  const h = home({ no: 'K-9' });
  assert.ok(h.includes('<p class="hi st">המפרט שלכם (בקשה <bdi class="nw">K-9</bdi>) כבר אצל הנציג.</p>'));
  assert.ok(h.includes('>לתכנן אירוע נוסף</button>'), 'the button says it starts another event, not a change to the sent one');
  assert.ok(h.includes('הנציג יחזור אליכם עם הפרטים. רוצים לשנות משהו? ספרו לו כשיחזור, אין צורך לשלוח שוב.'));
  assert.ok(h.includes('onclick="openPrivacy()">פרטיות</button>') && h.includes('href="accessibility.html">נגישות</a>'));
  assert.ok(!h.includes('id="rhi"'), 'no route line in its place');
});
ok('a kept event that is not sent yet comes first', () => {
  const h = home({ no: 'K-9' }, { guests: 40 });
  assert.ok(h.includes('האירוע שלכם שמור במכשיר הזה.') && !h.includes('כבר אצל הנציג') && h.includes('להמשיך באירוע שלכם'));
});
ok('a first visit is unchanged', () => {
  const h = home(null);
  assert.ok(h.includes('>להתחיל מתמונה</button>') && !h.includes('כבר אצל הנציג'));
});
ok('sending keeps it, "לא אתם?" forgets it, and the privacy notice says so', () => {
  assert.ok(html.includes("dropEv();keepSent(S.order);SENT=null;go('done');"));
  assert.ok(line(/function notMe\(\)\{.*/).includes('dropSent();'));
  assert.ok(html.includes("'מספר הבקשה ששלחתם ותאריך האירוע, 30 יום, כדי שמסך הפתיחה יזכיר שהמפרט אצל הנציג.'"));
});

// a picture that failed twice
ok('a second failure in a row that is not the limit, the photo or the connection: going on without a picture is the main button', () => {
  const s = line(/const lim=VZ\.code===429,bad=[^\n]*/);
  assert.ok(s.includes("twice=bad&&!lim&&!has&&VZ.code!==422&&VZ.code!=='floor'&&VZ.err!==LOST_MSG&&(VZ.fails||0)>=2&&navigator.onLine!==false"));
  assert.ok(html.includes(`twice?\`<button class="vb vzb go" onclick="go('checkout')">\${tu('להמשיך בלי הדמיה')}</button><button class="vb alt" onclick="realistic()">\${tu('לנסות שוב')}</button>\``));
  assert.ok(html.includes("twice?tu('ההדמיה לא נוצרה גם הפעם')") && html.includes("twice?tu('ההדמיה רק להמחשה. אפשר לעבור לסיום ההזמנה בלי הדמיה, והנציג יחזור אליכם כרגיל.')"));
});

// the daily send limit
ok('the daily send limit says that what they chose is kept, and when they can send', () => {
  assert.ok(html.includes("r.status===429?'נשלחו היום הרבה מפרטים מהמכשיר הזה. כל מה שבחרתם שמור, ואפשר לשלוח מחר.'"));
});

// the end screen
ok('the end screen says when the email did not go out, points to the download, and says the page can be closed', () => {
  const d = cut('done:()=>', '\n};');
  assert.ok(d.includes("tu('המייל עם המפרט לא יצא הפעם'+(o.delivered?', אבל הנציג קיבל הכול':'')+(o.spec&&window.CaesarSpec?', ואפשר להוריד עותק כאן למטה':'')+'.')"));
  assert.ok(d.includes("+' '+tu('אפשר לסגור את הדף.')"));
  // the lines go through tu() for an English, Russian or Arabic customer (chat/lang.js); here tu leaves the Hebrew
  const cap = (o) => new Function('o', 'VZ', 'window', 'tu', "return " + d.match(/('<b>'\+tu\(o\.delivered\?[^]*?tu\('אפשר לסגור את הדף\.'\))/)[1])(o, {}, { CaesarSpec: {} }, (x) => x);
  assert.equal(cap({ delivered: true, mailed: false, spec: {} }), '<b>המפרט הגיע לנציג של קיסר אירועים.</b> המייל עם המפרט לא יצא הפעם, אבל הנציג קיבל הכול, ואפשר להוריד עותק כאן למטה. אפשר לסגור את הדף.');
  assert.equal(cap({ delivered: false, mailed: false }), '<b>המפרט נשמר אצל קיסר אירועים.</b> המייל עם המפרט לא יצא הפעם. אפשר לסגור את הדף.', 'no claim that the rep has it');
  assert.ok(cap({ delivered: true, mailed: true }).includes('שלחנו אליכם מייל עם המפרט'));
});

// a link that leads nowhere
ok('404.html: Hebrew, calm, one button back to the app, no script, and paths that work at any depth', () => {
  const p = fs.readFileSync(path.join(root, '404.html'), 'utf8');
  assert.ok(p.startsWith('<!DOCTYPE html>') && p.includes('<html lang="he" dir="rtl">'));
  assert.ok(!/<script/i.test(p), 'no script');
  assert.ok(p.includes('<h1>הקישור הזה לא מוביל לשום מקום</h1>') && p.includes('<a class="cta" href="/">לפתוח את האפליקציה</a>'));
  assert.ok(p.includes('אם התחלתם אירוע במכשיר הזה, הוא מחכה במסך הפתיחה, ומפרט ששלחתם כבר אצל הנציג.'));
  for (const [, u] of p.matchAll(/(?:src|href)="([^"]+)"/g)) assert.ok(u.startsWith('/'), 'absolute path: ' + u);
  for (const [, u] of p.matchAll(/url\(([^)]+)\)/g)) assert.ok(u.startsWith('/'), 'absolute font path: ' + u);
  assert.ok(p.includes('<meta name="robots" content="noindex">'));
  for (const f of ['assets/caesar-logo.webp', 'favicon.ico', 'assets/fonts/heebo-hebrew.woff2', 'accessibility.html']) assert.ok(fs.existsSync(path.join(root, f)), f);
});

// the customer's mail
ok('the mail says what to do once the picture link has closed', () => {
  const d = fs.readFileSync(path.join(root, 'supabase/functions/api/deliver.ts'), 'utf8');
  assert.ok(d.includes('(הקישור פתוח 30 ימים. אחרי זה אפשר לבקש את ההדמיה מהנציג).'));
  assert.ok(d.includes('"ההדמיה (הקישור פתוח 30 ימים, ואחרי זה אפשר לבקש אותה מהנציג):"'));
});

console.log(n + ' edge-screen tests passed');
