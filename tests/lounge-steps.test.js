// Noam 1.1 ("תוסיף עוד פינות לאונג׳" changed nothing): the lounge corner is one set with − and + in the list. The page sends
// input.lounge (engine contract `lounge: n`, #1156); − and + on any piece of the set change the number of sets, 0 to 20, and the
// picture's key changes, so the update is offered. An event whose customer never touched it keeps today's key and engine input.
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const E = require(path.join(R, 'engine', 'engine.js'));
E.use(JSON.parse(fs.readFileSync(path.join(R, 'engine', 'rules.json'), 'utf8')), JSON.parse(fs.readFileSync(path.join(R, 'engine', 'catalog.json'), 'utf8')));
let n = 0;
const grab = (re) => { const m = html.match(re); assert.ok(m, String(re)); return m[0]; };
const setSrc = grab(/const loungeSet=\(\)=>\{[^\n]*\};/), qtySrc = grab(/function loungeQty\(id,d\)\{[^\n]*\}/);
const input = { guests: 40, event: { kind: 'birthday', seating: 'mixed', time: 'evening', setting: 'outdoor', food: 'buffet' } };
const S = { pick: {} }; let kept = 0;
const engOut = () => E.compute(Object.assign({}, input, Number.isInteger(S.lounge) ? { lounge: S.lounge } : {}));
const page = new Function('S', 'engOut', 'keep', setSrc + qtySrc + ';return {loungeSet, loungeQty};')(S, engOut, () => kept++);
const o0 = engOut(), set = page.loungeSet();
assert.ok(set.length >= 2 && set.every((id) => o0.lounge_set.includes(id)), 'the engine names the set: ' + set); n++;
const start = o0.lounge_sets;
page.loungeQty(set[0], +1); assert.equal(S.lounge, start + 1, '+ adds one set'); assert.equal(engOut().lounge_sets, start + 1, 'and the engine lists it'); assert.equal(kept, 1); n++;
page.loungeQty(set[1], +1); assert.equal(S.lounge, start + 2, '+ on another piece of the set counts the same sets'); n++;
const q = (id) => (engOut().lines.find((l) => l.id === id) || { qty: 0 }).qty;
assert.ok(set.every((id) => q(id) >= start + 2 || !engOut().lines.some((l) => l.id === id)), 'each piece of the set follows the count'); n++;
S.lounge = 20; page.loungeQty(set[0], +1); assert.equal(S.lounge, 20, 'at most 20'); n++;
S.lounge = 1; page.loungeQty(set[0], -1); assert.equal(S.lounge, 0); assert.equal(engOut().lounge_sets, 0, '0 takes the corner off'); n++;
assert.ok(/lounge:S\.lounge\}:\{\}\)/.test(html), 'the engine input carries the count only once the customer set it (chat #1157)'); n++;
assert.ok(/vzSn\(\),\.\.\.\(S\.seating\|\|Number\.isInteger\(S\.lounge\)\?\[S\.seating\|\|'',S\.lounge\]:\[\]\)\]/.test(html), 'the picture key counts it, and stays as today until it is set (chat #1157)'); n++;
assert.ok(html.includes("ls=loungeSet().includes(id),qf=mk?'modelQty':sq?'siteQty':ls?'loungeQty':'handQty';"), 'the list card of a set piece uses the set count'); n++;
// code 1.1: a new event starts with no lounge count (and no lounge-only wish); a saved event keeps both (KEEP, EV_KEEP)
const fresh = html.match(/EV_FRESH=\(\)=>\(\{[^\n]*/)[0];
assert.ok(/lounge:undefined/.test(fresh) && /seating:''/.test(fresh), '"להתחיל אירוע חדש" clears the count (chat #1157)'); n++;
for (const k of ['KEEP', 'EV_KEEP']) { const l = html.match(new RegExp('\\b' + k + '=\\[[^\\]]*\\]'))[0]; assert.ok(l.includes("'lounge'") && l.includes("'seating'"), k + ' keeps the count on a refresh and a saved event'); n++; }
console.log(`lounge steps: ${n} checks passed`);
