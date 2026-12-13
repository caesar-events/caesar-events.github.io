// Resume flow (UX, 13.12.2026): a customer who leaves midway (the phone reloads the tab after an app switch, or the
// tab closes) comes back to where they were, answers included, and is told so. Run: node tests/resume-flow.test.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const cut = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, a); const j = html.indexOf(b, i); assert.ok(j > i, b); return html.slice(i, j); };
let n = 0; const t = (name, f) => { f(); n++; console.log('ok ' + name); };
const store = () => { const m = {}; return { m, getItem: k => k in m ? m[k] : null, setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
const keepSrc = cut('var KEEP=', '\n// UX round 49'), restoreSrc = cut('  try{const o=JSON.parse(SAVED', '\n},0)}');
const RESUMED = (html.match(/const RESUMED='([^']+)'/) || [])[1];
const SNAP = { a: ['בר מצווה'], key: 'k1' };
const stashOf = (S, ss, snap) => new Function('S', 'LIVE', 'sessionStorage', 'saveEv', 'chatSnap', keepSrc + '\nstash();')(S, true, ss, () => {}, () => snap);
const restoreOf = (S, ss) => {
  const log = [];
  new Function('S', 'SAVED', 'sessionStorage', 'go', 'signedUp', 'recover', 'CHAIRS', 'TABLES', 'MING', 'MAXG', 'KEEP', 'toast', 'RESUMED', 'chatLoad', 'openChat', restoreSrc)(
    S, ss.getItem('ks_s'), ss, s => { log.push('go:' + s); S.scr = s; }, () => true, () => {}, ['c1'], ['t1'], 10, 100,
    new Function(keepSrc + '\nreturn KEEP;')(), (m, k) => log.push('toast:' + m), RESUMED, o => log.push('load:' + JSON.stringify(o)), () => log.push('open'));
  return log;
};
const base = scr => ({ scr, user: 'dana@example.com', guests: 40, pick: { chair: 'c1', table: 't1' }, photo: 'blob:x', made: false, advised: false });

t('the line said on return is plain and short', () => assert.equal(RESUMED, 'המשכנו מאיפה שעצרתם.'));
t('a chat left midway is saved with the tab and opens again on the same question', () => {
  const ss = store(); ss.setItem('ks_ph', 'abc'); stashOf(base('guests'), ss, SNAP);
  assert.deepEqual(JSON.parse(ss.getItem('ks_s')).chat, SNAP);
  const log = restoreOf({ scr: 'home', user: 'dana@example.com', photo: null }, ss);
  assert.deepEqual(log, ['go:guests', 'toast:' + RESUMED, 'load:' + JSON.stringify(SNAP), 'open']);
});
t('a reload while the photo is read (scan) comes back to the guests screen, not the home screen', () => {
  const ss = store(); ss.setItem('ks_ph', 'abc'); stashOf({ ...base('scan'), advised: true }, ss, null);
  assert.equal(JSON.parse(ss.getItem('ks_s')).scr, 'guests');
  assert.deepEqual(restoreOf({ scr: 'home', user: 'dana@example.com', photo: null }, ss), ['go:guests', 'toast:' + RESUMED]);
});
t('the code screen comes back without the line (nothing jumped)', () => {
  const ss = store(); ss.setItem('ks_ph', 'abc'); stashOf({ ...base('join'), user: null, verify: 'd@e.co' }, ss, null);
  const S = { scr: 'home', user: null, photo: null };
  const log = new Function('S', 'SAVED', 'sessionStorage', 'go', 'signedUp', 'recover', 'CHAIRS', 'TABLES', 'MING', 'MAXG', 'KEEP', 'toast', 'RESUMED', restoreSrc + ';return 1');
  const got = []; log(S, ss.getItem('ks_s'), ss, s => { got.push('go:' + s); S.scr = s; }, () => false, () => {}, ['c1'], ['t1'], 10, 100, new Function(keepSrc + '\nreturn KEEP;')(), m => got.push('toast'), RESUMED);
  assert.deepEqual(got, ['go:join']);
});
t('a chat left midway is kept for another day too (ks_ev), and loaded when the event is picked up', () => {
  const saveEv = cut('function saveEv(){', '\n'), resume = cut('function resumeEvent(){', '\nfunction newEvent');
  assert.ok(/S\.advised\|\|S\.made\|\|ch\)/.test(saveEv) && saveEv.includes('o.chat=ch'), 'saveEv keeps a started chat');
  assert.ok(resume.includes("if(o.chat&&typeof chatLoad==='function')chatLoad(o.chat)"), 'resumeEvent puts the chat back');
});
console.log(n + ' resume flow tests passed');
