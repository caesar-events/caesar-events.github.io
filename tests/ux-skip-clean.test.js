// Run: node tests/ux-skip-clean.test.js   (no dependencies)
// UX night 27-28.12, Noam on the live site: 20 guests "בלי אפיון" came out as 2 tables and "16 יושבים", because the answers of an
// earlier chat (bar mitzvah, mixed seating), kept in the tab or on the phone, went into the "general list".
// - "לדלג ולראות רשימה כללית" (and the same step after sign-up) runs skipGeneral(): the chat's answers go, then analyze()
// - after a chat the guests screen says the fit comes from the chat and offers a list without those answers
// - the chat's own way on to the picture (chatGoOn) still calls analyze() and keeps what was just answered
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert/strict');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const chat = fs.readFileSync(path.join(__dirname, '..', 'chat', 'chat.js'), 'utf8');
const lang = fs.readFileSync(path.join(__dirname, '..', 'chat', 'lang.js'), 'utf8');
const E = require(path.join(__dirname, '..', 'engine', 'engine.js'));
// (29.12) these checks pin the CEO's seat share, which now only sizes the bar tables and lounge corners on top of a seat for
// every guest (rules seat_all, Noam). They run with seat_all off; tests/seat-all.test.js checks the rule that is on.
E.use(Object.assign({}, require('../engine/rules.json'), { seat_all: false }), require('../engine/catalog.json'));
const same = (a, b, msg) => assert.equal(JSON.stringify(a), JSON.stringify(b), msg); // objects made inside vm are from another realm
let n = 0; const ok = (name, f) => { f(); n++; console.log('ok', name); };

const m = html.match(/function skipGeneral\(\)\{[\s\S]*?stash\(\);analyze\(\)\}/); assert.ok(m, 'skipGeneral() not found');
const kept = () => ({ busy: false, guests: 20, date: '2027-11-04', dateChat: true, dateTried: true, event: { kind: 'mitzvah', seating: 'mixed' }, advised: true,
  advice: 'בחרנו לכם', note: 'שולחן אבירים', style: 'בוהו', layout: 'long', xWish: { sofam: true }, xMine: { sofam: true }, edited: true, clothMine: true,
  pick: { table: 'tb-knight', chair: 'ch-gold', x: {} }, add: { cloth: true, dish: true, crew: false }, col: { cloth: 'black' } });
const run = (S) => { const calls = []; const CH = { a: ['בר מצווה', 'חלק יושבים'], fin: true, done: null, key: 'photo|x' };
  const c = vm.createContext({ S, CH, CHAT_PEND: { v: 1 }, fresh: () => ({ table: 'tb-oak', chair: 'ch-byron', x: {} }), stash: () => calls.push('stash'), analyze: () => calls.push('analyze') });
  vm.runInContext(m[0] + ';skipGeneral()', c); return { calls, CH, pend: c.CHAT_PEND }; };

ok('a skip forgets the chat: event, fit, request, style, layout, chat date, picks', () => {
  const S = kept(), r = run(S);
  assert.equal(S.event, null); assert.equal(S.advised, false); assert.equal(S.advice, ''); assert.equal(S.note, ''); assert.equal(S.style, ''); assert.equal(S.layout, '');
  same(S.xWish, {}); assert.equal(S.date, ''); assert.equal(S.dateChat, false); assert.equal(S.dateTried, false);
  same(S.pick, { table: 'tb-oak', chair: 'ch-byron', x: {} }); assert.equal(S.add.cloth, false); assert.equal(S.add.dish, true, 'tableware the customer added stays'); assert.equal(S.col.cloth, 'white');
  assert.equal(S.guests, 20, 'the guest count stays'); same(r.CH.a, []); assert.equal(r.CH.fin, false); assert.equal(r.pend, null);
  same(r.calls, ['stash', 'analyze'], 'kept for a reload, then the list');
});
ok('a date the customer chose themselves stays', () => { const S = Object.assign(kept(), { dateChat: false }); run(S); assert.equal(S.date, '2027-11-04'); });
ok('20 guests: the kept mixed answers gave 16 seated; the clean general list seats all 20', () => {
  const qtyOf = (o, k) => (o.lines.find((l) => l.id === k) || { qty: 0 }).qty;
  const mixed = E.compute({ guests: 20, event: { kind: 'mitzvah', seating: 'mixed', layout: 'rows', style: '' }, table: 'tb-oak', chair: 'ch-byron' });
  const clean = E.compute({ guests: 20, event: { layout: 'rows', style: '' }, table: 'tb-oak', chair: 'ch-byron' });
  assert.equal(mixed.seated, 16, 'the bug as Noam saw it');
  assert.equal(clean.seated, 20); assert.equal(qtyOf(clean, 'tb-oak'), 2); assert.equal(qtyOf(clean, 'ch-byron'), 21);
});
ok('every way to a general list goes through skipGeneral(); the chat goes on with analyze()', () => {
  assert.ok(html.includes(`onclick="stopSeen();openSkip()">לדלג ולראות רשימה כללית</button>`) && html.includes(`onclick="closeSheet();needJoin('analyze')||skipGeneral()">לראות רשימה כללית</button>`), 'the skip link opens the count, and its button goes to the list');
  assert.ok(html.includes("if(b==='chat')openChat();else if(b==='event'){if(typeof CH==='object')CH.done=null;analyze()}else skipGeneral()}"), 'the skip after sign-up; the chat\'s answers go on to analyze()');
  assert.ok(!html.includes("needJoin('analyze')||analyze()"), 'no skip straight to analyze()');
  assert.ok(/function chatGoOn\(\)\{[^\n]*analyze\(\)/.test(chat), 'the end of a chat keeps its answers');
});
// (30.12, Noam's 60-guest order lost its chat answers through that link) after a chat the guests screen no longer offers a list without them
ok('after a chat, the guests screen says the fit is from the chat and offers no list without it, in every language', () => {
  assert.ok(html.includes('<b>הותאם לכם לפי השיחה:</b>'));
  assert.ok(!html.includes(`onclick="stopSeen();openSkip()">רשימה כללית, בלי התשובות מהשיחה</button>`));
  for (const s of ['הותאם לכם לפי השיחה:', 'להראות לי את האירוע', 'להתאים מחדש'])
    assert.ok(new RegExp(`'${s.replace(/[.,:]/g, (c) => '\\' + c)}':\\['[^']+','[^']+','[^']+'\\]`).test(lang), 'en, ru, ar: ' + s);
});
ok('(30.12) a guest change counts the dining tables and chairs again, and the general list starts with no hand counts', () => {
  assert.ok(/function setGuests\(d\)\{[^\n]*seatRecount\(\)/.test(html), 'setGuests calls seatRecount');
  assert.ok(/function seatRecount\(\)\{[^\n]*S\.hq\[k\]>0&&\(TABLES\.includes\(k\)\|\|CHAIRS\.includes\(k\)/.test(html), 'only counts above 0 of tables and chairs');
  assert.ok(/function skipGeneral\(\)[\s\S]{0,400}pick:fresh\(\),hq:\{\}/.test(html), 'skipGeneral clears the hand counts');
});
console.log(n + ' passed');
