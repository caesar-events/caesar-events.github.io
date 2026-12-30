// Run: node tests/ux-r10-clean-event.test.js
// Code's finding 28.12 16:05: one event's leftovers carried into the next. "אירוע חדש", "מהתחלה" and continuing a saved
// event now all go through clearEvent(), which puts every per-event key back to its start (EV_FRESH), and only then are the
// saved event's own answers put back. The walk here: event A with hand counts, own extras and wishes; a new event B; back to
// A; back to B; with what goes into the order (counts, extras, wishes, photo, picture, moves, id) checked each time.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
const cut = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, a); const j = html.indexOf(b, i); assert.ok(j > i, b); return html.slice(i, j); };
const evSrc = cut('var CHAT_PEND=null;', '\nfunction stashPhoto(){');
const clrSrc = cut('const EV_FRESH=', "\nfunction go(s){");
const store = () => ({ m: {}, getItem(k) { return k in this.m ? this.m[k] : null; }, setItem(k, v) { this.m[k] = String(v); }, removeItem(k) { delete this.m[k]; } });
const S = { lang: '', scr: 'home', guests: 30, pick: { chair: 'c1', table: 't1' }, user: { id: 'u1' }, phone: '050' };
const VZ = { on: true, img: '', id: '', key: '', sig: '', err: '', code: 0, fails: 0 };
const went = [], ids = ['id-1', 'id-2', 'id-3', 'id-4'];
const env = {
  S, VZ, CH: { a: [], fin: false, key: '' }, LIVE: true, localStorage: store(), sessionStorage: store(), URL: { revokeObjectURL() {} },
  go: s => { went.push(s); S.scr = s }, render() {}, CHAIRS: ['c1', 'c2'], TABLES: ['t1'], clampG: n => Math.min(200, Math.max(10, n)),
  fresh: () => ({ chair: 'c1', table: 't1' }), today: () => '2027-01-10', esc: x => String(x), signedUp: () => true, tu: x => x, UID: () => 'he',
  uuid: () => ids.shift(), picDrop() {}, restoreTab() { throw new Error('no tab here') }, tabReload: () => false, chatSnap: () => null,
  useSample() { S.photo = null; S.sample = true; went.push('sample') }, startFlow() { env.go('photo') }, goOnSaved() { env.go('photo') }, /* 29.12: going on with a saved event skips the sign-up when signed in */ /* release 11: the start goes through sign-up; signed in here, so straight to the photo */ document: { querySelectorAll: () => [] },
};
const api = new Function('env', 'with(env){' + evSrc + '\n' + clrSrc + '\nreturn {evLive,saveEv,newEvent,resetAll,clearEvent,evsResume,evsLoad,resumeEvent,evCur,get BACK(){return BACK},set BACK(v){BACK=v}}}')(env);
// event A: answers, hand counts (− / +), own extras, wishes, a real photo and a picture, moves; then it is saved
Object.assign(S, { evId: 'A', advised: true, guests: 50, event: { kind: 'birthday' }, style: 'לבן', hq: { 'c1': 50, 'heater': 6 }, xMine: { lounge: 1 },
  xWish: { bar: 2 }, photo: 'blob:A', plan: { w: 9 }, mv: { t1: [1, 2] }, made: true, clrOk: true, clr: 'clr-A', guideOn: true, capG: 40 });
VZ.img = 'data:A'; VZ.id = 'vA';
api.saveEv();
const home = () => { api.BACK = api.evLive('result'); }; // what go('home') does: the event on screen is offered on the opening screen
// a new event B: nothing of A's
home(); api.newEvent();
const clean = (who) => {
  for (const k of ['hq', 'xMine', 'xWish', 'mv']) assert.deepEqual(S[k], {}, who + ': no ' + k + ' from the other event');
  assert.equal(S.photo, null, who + ': no photo'); assert.equal(S.plan, null, who + ': no plan'); assert.equal(VZ.img, '', who + ': no picture');
  assert.equal(S.made, false, who + ': no picture made'); assert.equal(S.clrOk, false, who + ': no photo check'); assert.equal(S.guideOn, false);
  assert.equal(S.sample, false, who + ': no sample place'); assert.equal(S.advised, false); assert.equal(S.event, null); assert.equal(S.style, '');
};
clean('new event B');
assert.equal(S.evId, '', 'B has no id until it is sent'); assert.equal(went.at(-1), 'photo');
assert.equal(S.user.id, 'u1', 'the customer stays signed in'); assert.equal(S.phone, '050');
const saved = api.evsLoad(); assert.equal(saved.length, 1, 'A is in the list'); assert.equal(saved[0].o.evId, 'A');
// B on the sample place, with its own counts, then saved
Object.assign(S, { advised: true, guests: 20, event: { kind: 'company' }, hq: { 'c1': 20 }, xWish: { pouf: 4 }, sample: true });
api.saveEv(); home();
// back to A: A's answers, A's id, none of B's counts or wishes, and the photo asked for again
api.evsResume(0, 1);
assert.equal(S.evId, 'A', 'A keeps its own id'); assert.equal(S.guests, 50); assert.deepEqual(S.event, { kind: 'birthday' });
assert.deepEqual(S.hq, { 'c1': 50, 'heater': 6 }, 'A\'s own hand counts, none of B\'s'); assert.deepEqual(S.xMine, { lounge: 1 }, 'A\'s own extras');
assert.ok(!('pouf' in S.xWish), 'B\'s wish is gone'); assert.equal(S.sample, false, 'A was on a real photo'); assert.equal(S.photo, null); assert.equal(VZ.img, '');
assert.equal(went.at(-1), 'photo', 'A asks for its photo again');
const inList = api.evsLoad(); assert.equal(inList.length, 1, 'B was put aside'); assert.equal(inList[0].o.sample, true, 'B kept its sample place');
// back to B: B's answers, the sample place, B's wishes, and a new id of its own since it was never sent
Object.assign(S, { hq: { 'c1': 99 }, xMine: { lounge: 3 } }); home();
api.evsResume(0, 1);
assert.equal(S.guests, 20); assert.deepEqual(S.event, { kind: 'company' }); assert.deepEqual(S.xWish, { pouf: 4 }, 'B\'s own wish is back');
assert.deepEqual(S.hq, { 'c1': 20 }, 'B\'s own hand counts, none of A\'s'); assert.deepEqual(S.xMine, {}, 'no extras from A');
assert.equal(went.at(-1), 'sample', 'the sample place goes on, no photo step');
assert.ok(S.evId && S.evId !== 'A', 'B gets an id of its own, never A\'s');
// "מהתחלה" clears the same way
Object.assign(S, { hq: { x: 1 }, xMine: { y: 1 }, xWish: { z: 1 }, sample: true, mv: { t: 1 } }); api.resetAll(); clean('start over');
// a reload in the middle of an event keeps its hand counts and own extras too (the tab's KEEP), not only a saved event
{
  const keep = eval(html.match(/var KEEP=(\[[^\]]*\])/)[1]), evKeep = eval(html.match(/EV_KEEP=(\[[^\]]*\])/)[1]);
  for (const k of ['hq', 'xMine']) { assert.ok(keep.includes(k), 'a reload keeps ' + k); assert.ok(evKeep.includes(k), 'a saved event keeps ' + k); }
  const ss = store(), A = { hq: { c1: 50 }, xMine: { lounge: 1 }, guests: 50 }, B = { guests: 30 };
  const o = {}; for (const k of keep) o[k] = A[k]; ss.setItem('ks_s', JSON.stringify(o)); // what stash() writes
  const back = JSON.parse(ss.getItem('ks_s')); for (const k of keep) if (k in back) B[k] = back[k]; // what restoreTab() reads
  assert.deepEqual(B.hq, { c1: 50 }, 'the − / + counts come back after a reload'); assert.deepEqual(B.xMine, { lounge: 1 });
  assert.ok(html.includes('for(const k of KEEP)o[k]=S[k];sessionStorage.setItem(\'ks_s\'') && html.includes('for(const k of KEEP)if(k in o)S[k]=o[k];S.guests=Math.min(MAXG'), 'stash and restoreTab go by KEEP');
}
// one function, used by all three
assert.ok(html.includes("function resetAll(){dropEv();clearEvent();go('home')}"));
assert.ok(html.includes('evsPark();clearEvent();BACK=v.o;resumeEvent(1)'));
assert.ok(html.includes('clearEvent();for(const k of EV_KEEP)if(k in o)S[k]=o[k];S.evId=o.evId||uuid();'));
console.log('ok ux-r10-clean-event');
