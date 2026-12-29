// Guards from the pre-launch security review (code team, Dec 11 2026): node tests/security-guards.test.js
// 1. No function keys its per-caller caps on the first x-forwarded-for entry, which the client chooses.
// 2. The app can't post, through api's "event" action, the names advise counts for its whole-app daily cap.
// 3. advise counts only rows it wrote itself (source "v:").
const fs = require('fs'), path = require('path'), assert = require('assert');
const F = path.join(__dirname, '..', 'supabase', 'functions');
const read = (p) => fs.readFileSync(path.join(F, p), 'utf8');
let n = 0;
for (const d of fs.readdirSync(F)) {
  const p = path.join(d, 'index.ts');
  if (!fs.existsSync(path.join(F, p))) continue;
  assert.ok(!/x-forwarded-for"\)\s*\|\|\s*""\)\.split\(","\)\[0\]/.test(read(p)), p + ' trusts the first x-forwarded-for entry');
  n++;
}
const counted = (read('advise/limit.ts').match(/COUNTED = \[([^\]]*)\]/) || [])[1];
assert.ok(counted, 'COUNTED not found in advise/limit.ts');
const server = (read('api/index.ts').match(/SERVER_EVENTS = new Set\(\[([^\]]*)\]/) || [])[1] || '';
for (const name of counted.match(/"(\w+)"/g).map((s) => s.slice(1, -1)))
  for (const x of [name, name + '_next']) assert.ok(server.includes('"' + x + '"'), 'api lets the app post "' + x + '", which advise counts');
assert.ok(/\.in\("name", q\.names\)\.like\("source", "v:%"\)/.test(read('advise/index.ts')), 'advise counts rows it did not write');
// 4. Test copies (*-next) count under their own names, so test runs never use up the live daily totals.
const api = read('api/index.ts');
assert.ok(/const N = \(name: string\) => \(isNext \? name \+ "_next" : name\)/.test(api), 'api has no test-name switch');
for (const x of ['join', 'order', 'code_sent']) {
  assert.ok(!new RegExp('name: "' + x + '"').test(api), 'api writes "' + x + '" without N()');
  assert.ok(server.includes('"' + x + '_next"'), 'api lets the app post "' + x + '_next"');
}
assert.ok(/\.eq\("name", N\("code_sent"\)\)/.test(api) && /\.eq\("name", N\("order"\)\)/.test(api), 'api counts or reads live names on the test server');
assert.ok(/namesFor/.test(read('advise/index.ts')) && /advise-next/.test(read('advise/limit.ts')), 'advise-next counts under live names');
for (const f of ['visualize/index.ts', 'pano/index.ts']) {
  const src = read(f);
  assert.ok(/const who = \(NEXT \? "next:" : ""\) \+ "user:" \+ uid;/.test(src), f + ': test rows not marked');
  assert.ok(/\.like\("who", "next:%"\)/.test(src) && /\.not\("who", "like", "next:%"\)/.test(src), f + ': whole-app total mixes test and live rows');
}

// 5. The back office's shared lock (30 wrong codes an hour from everyone) can't lock out staff who have a long code,
//    and a short code still gets no way past it (review item 10).
{
  const g = /async function adminOk[\s\S]*?\n}\n/.exec(api)?.[0] || '';
  assert.ok(/const ADMIN_STRONG = (2[4-9]|[3-9]\d)\b/.test(api), 'api: ADMIN_STRONG must be 24 or more');
  assert.ok(/>= ADMIN_FAILS_ALL\) \{\s*if \(isManager && code\.length >= ADMIN_STRONG\) return null;\s*if \(isStaff\) return STAFF_OK\.has\(action\) \? null : json\(\{ error: "role" \}, 403\);[^\n]*\s*return await locked\(\);/.test(g) && /isStaff = !isManager && staff\.length >= ADMIN_STRONG && staff !== code/.test(g), 'api: shared admin lock lets only a long right code through');
  const perCaller = g.indexOf('- own >= 8) return await locked()');
  assert.ok(perCaller > 0 && perCaller < g.indexOf('>= ADMIN_FAILS_ALL'), 'api: the per-caller lock comes before the shared one');
}
// 6. Each fix above is wired into the request handler, not only into its helper (a helper with its own tests is no
//    guard if the handler stops calling it). Found by undoing each fix in turn and running every test (Dec 11 2026).
{
  // #48: every function that reads a caller address takes the platform's header first, never a client-chosen entry
  for (const d of fs.readdirSync(F)) {
    const p = path.join(d, 'index.ts');
    if (!fs.existsSync(path.join(F, p))) continue;
    const src = read(p);
    if (!/x-forwarded-for/.test(src)) continue;
    assert.ok(/req\.headers\.get\("cf-connecting-ip"\) \|\| req\.headers\.get\("x-real-ip"\) \|\|/.test(src), p + ': caller address must come from cf-connecting-ip / x-real-ip first');
    assert.ok(!/x-forwarded-for"\)[^;\n]*(\[0\]|\.shift\(\))/.test(src), p + ': takes the first (client-written) x-forwarded-for entry');
  }
  // #48: api's open "event" action refuses the server's own names
  assert.ok(/if \([^\n]*\|\| SERVER_EVENTS\.has\(name\) \|\|[^\n]*\) return json\(\{ error: "event" \}, 400\);/.test(api), 'api: the event action no longer refuses SERVER_EVENTS');
  // #52: in engine mode the rep's lines come from the server's own engine run on the cleaned input
  assert.ok(/if \(o\.engine === 1\) \{[\s\S]{0,900}?const c = checkLines\(ENGINE, (?:dropHidden\()?cleanInput\(o\.engine_input, guests(?:, date)?\)(?:, cat\.appHide(?:, dropped)?\))?, asked\);[\s\S]{0,200}?lines = c\.lines; removed = c\.removed; assumptions = c\.assumptions; checked = c\.checked;/.test(api), 'api: engine-mode lines are not the server\'s own engine run');
  assert.ok(/const eventType = kindName\(ev\.kind_name\), holiday = holidayName\(ev\.holiday_name\);/.test(api), 'api: event kind or holiday reaches the rep as free text');
  // #55: the all-orders daily cap stands, counts every customer's orders, and refuses with 429
  assert.ok(/const ORDERS_ALL_DAY = \d+, ORDERS_ALL_DAY_NEXT = \d+;/.test(api), 'api: all-orders caps missing');
  assert.ok(/const day = \(\) => db\.from\("orders"\)\.select\("id", \{ count: "exact", head: true \}\)\.gte\("created_at", dayAgo\);/.test(api) && /if \(every\.error \|\| tests\.error \|\| ownCount >= \(isNext \? ORDERS_ALL_DAY_NEXT : ORDERS_ALL_DAY\)\) \{[^}]*return json\(\{ error: "limit" \}, 429\);/.test(api), 'api: the all-orders daily cap is gone or no longer counts everyone');
  // #55: per-address caps key on one mailbox, and the phone sent with the code wins over the one in the join request
  const mails = api.match(/hmac\("mail:" \+ [^)]*\)/g) || [];
  assert.ok(mails.length && mails.every((m) => /hmac\("mail:" \+ mailbox\(/.test(m)), 'api: a per-address cap keys on the raw address: ' + mails.join(', '));
  assert.ok(/const phone = phoneAfterCode\(text\(b\.phone, 20\), found\.data\?\.\[0\]\?\.phone, row!\.phone\);/.test(api), 'api: verify no longer picks the phone with phoneAfterCode');
  // #57: the phone's own notes reach the rep only as ids worded on the server, on a new order and on a resend
  assert.ok(/const app = cleanAppNotes\(o\.app_notes, guests, ENGINE\.catalog\);/.test(api), 'api: new orders take app notes without cleanAppNotes');
  assert.ok(/app: appNames\(cleanAppNotes\(pr\.app, r\.guests, ENGINE\.catalog\)\)/.test(api), 'api: resends take app notes without cleanAppNotes');
}
console.log(`ok security guards (${n} functions checked)`);
