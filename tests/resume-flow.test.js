// Resume flow (UX, 13.12.2026): a customer who leaves midway (the phone reloads the tab after an app switch, or the
// tab closes) comes back to where they were, answers included, and is told so. Run: node tests/resume-flow.test.js
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const cut = (a, b) => { const i = html.indexOf(a); assert.ok(i >= 0, a); const j = html.indexOf(b, i); assert.ok(j > i, b); return html.slice(i, j); };
let n = 0; const t = (name, f) => { f(); n++; console.log('ok ' + name); };
const store = () => { const m = {}; return { m, getItem: k => k in m ? m[k] : null, setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; };
const keepSrc = cut('var KEEP=', '\n// UX round 49');
// UX 28.12: the restore itself moved into restoreTab(), which the start runs on a reload, a step back or a return within
// 20 minutes; here it always runs (tabReload is checked on its own below)
const restoreSrc = 'let BACK=null,SENT=null;const loadEv=()=>null,loadSent=()=>null,evsLoad=()=>[],render=()=>{},tabReload=()=>true;\n'
  + cut('function restoreTab(o,ph){', '\nif(LIVE){document') + '\n' + cut('  try{const o=JSON.parse(SAVED', '\n},0)}');
const RESUMED = (html.match(/const RESUMED='([^']+)'/) || [])[1];
const SNAP = { a: ['בר מצווה'], key: 'k1' };
const stashOf = (S, ss, snap) => new Function('S', 'LIVE', 'sessionStorage', 'saveEv', 'chatSnap', keepSrc + '\nstash();')(S, true, ss, () => {}, () => snap);
const restoreOf = (S, ss) => {
  const log = [];
  new Function('S', 'SAVED', 'sessionStorage', 'go', 'signedUp', 'recover', 'CHAIRS', 'TABLES', 'MING', 'MAXG', 'KEEP', 'toast', 'RESUMED', 'chatBack', restoreSrc)(
    S, ss.getItem('ks_s'), ss, s => { log.push('go:' + s); S.scr = s; }, () => true, () => {}, ['c1'], ['t1'], 10, 100,
    new Function(keepSrc + '\nreturn KEEP;')(), (m, k) => log.push('toast:' + m), RESUMED, (o, open) => log.push('back:' + JSON.stringify(o) + ':' + open));
  return log;
};
const base = scr => ({ scr, user: 'dana@example.com', guests: 40, pick: { chair: 'c1', table: 't1' }, photo: 'blob:x', made: false, advised: false });

t('the line said on return is plain and short', () => assert.equal(RESUMED, 'המשכנו מאיפה שעצרתם.'));
t('a chat left midway is saved with the tab and opens again on the same question', () => {
  const ss = store(); ss.setItem('ks_ph', 'abc'); stashOf(base('guests'), ss, SNAP);
  assert.deepEqual(JSON.parse(ss.getItem('ks_s')).chat, SNAP);
  const log = restoreOf({ scr: 'home', user: 'dana@example.com', photo: null }, ss);
  assert.deepEqual(log, ['go:guests', 'back:' + JSON.stringify(SNAP) + ':1'], 'the chat says "ממשיכים מאיפה שעצרנו" itself, so no toast (UX 14.12)');
});
t('a reload while the photo is read (scan) comes back to the guests screen, not the home screen', () => {
  const ss = store(); ss.setItem('ks_ph', 'abc'); stashOf({ ...base('scan'), advised: true }, ss, null);
  assert.equal(JSON.parse(ss.getItem('ks_s')).scr, 'guests');
  assert.deepEqual(restoreOf({ scr: 'home', user: 'dana@example.com', photo: null }, ss), ['go:guests', 'toast:' + RESUMED]);
});
t('a reload on the spec page comes back to the spec, address, date and note kept (UX path walk 24.12)', () => {
  const ss = store(); ss.setItem('ks_ph', 'abc');
  stashOf({ ...base('checkout'), made: true, vid: 'v1', vidKey: 'k', addr: 'הרצל 5, חדרה', date: '2027-06-10', note: 'שולחן ארוך' }, ss, null);
  assert.equal(JSON.parse(ss.getItem('ks_s')).scr, 'checkout');
  const S = { scr: 'home', user: 'dana@example.com', photo: null };
  assert.deepEqual(restoreOf(S, ss), ['go:checkout', 'toast:' + RESUMED]);
  assert.deepEqual([S.addr, S.date, S.note], ['הרצל 5, חדרה', '2027-06-10', 'שולחן ארוך']);
});
t('the picture is picked up again on the spec page too, for the list screen behind it', () => {
  const ss = store(); ss.setItem('ks_ph', 'abc'); stashOf({ ...base('checkout'), made: true, vid: 'v1', vidKey: 'k' }, ss, null);
  const got = [], S = { scr: 'home', user: 'dana@example.com' };
  new Function('S', 'SAVED', 'sessionStorage', 'go', 'signedUp', 'recover', 'CHAIRS', 'TABLES', 'MING', 'MAXG', 'KEEP', 'toast', 'RESUMED', 'chatBack', restoreSrc)(
    S, ss.getItem('ks_s'), ss, s => { S.scr = s; }, () => true, (id, key, n) => got.push(id + ':' + n),
    ['c1'], ['t1'], 10, 100, new Function(keepSrc + '\nreturn KEEP;')(), () => {}, RESUMED, () => {});
  assert.deepEqual(got, ['v1:1']);
});
t('a spec page without a list (nothing made yet) still comes back to the guests screen', () => {
  const ss = store(); ss.setItem('ks_ph', 'abc'); stashOf(base('checkout'), ss, null);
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
  const saveEv = cut('function saveEv(){', '\n'), resume = cut('function resumeEvent(ok){', '\nfunction newEvent');
  assert.ok(/S\.advised\|\|S\.made\|\|ch\)/.test(saveEv) && saveEv.includes('o.chat=ch'), 'saveEv keeps a started chat');
  assert.ok(resume.includes('CHAT_PEND=o.chat||null'), 'resumeEvent keeps the chat until the picture is back');
  const goSrc = cut('function go(s){', '\n');
  assert.ok(goSrc.includes("if(s==='guests'&&CHAT_PEND){const c=CHAT_PEND;CHAT_PEND=null;QS_SKIP=true;setTimeout(()=>chatBack(c,1),0)}"), 'the conversation page loads it and opens it on the same question (the guests screen opened it on a tap)');
  assert.ok(cut('function resetAll(){', '\n').includes('clearEvent()') && cut('function clearEvent(){', '\n').includes('CHAT_PEND=null'), '"מהתחלה" drops it');
});
{ // chatBack waits for chat.js, opens only a snapshot that fits, and never opens on the screen they already left
  const src = cut('function chatBack(', '\n');
  const run = async (scr, fits, open) => { const log = []; const S = { scr };
    new Function('S', 'loadChat', 'chatLoad', 'openChat', src + '\nchatBack({a:[1]},' + open + ');')(S, () => Promise.resolve(log.push('load')), () => { log.push('fit'); return fits; }, () => log.push('open'));
    await new Promise(r => setTimeout(r, 5)); return log; };
  (async () => {
    assert.deepEqual(await run('guests', true, 1), ['load', 'fit', 'open']);
    assert.deepEqual(await run('guests', false, 1), ['load', 'fit'], 'a snapshot that does not fit (another picture kind) is not opened');
    assert.deepEqual(await run('guests', true, 0), ['load', 'fit'], 'from another day: loaded, opened only by their tap');
    assert.deepEqual(await run('photo', true, 1), ['load'], 'they moved on before chat.js loaded');
    console.log('ok chatBack');
  })().catch(e => { console.error(e); process.exit(1); });
}
t('a reload, a step back or a return within 20 minutes goes on in place; a later return lands on the opening screen (UX 28.12)', () => {
  const src = cut('const RETURN_MS', '\nfunction restoreTab');
  const run = (type, ago) => new Function('performance', 'Date', src + '\nreturn tabReload({at:1e9-' + ago + '})')(
    { getEntriesByType: () => [{ type }] }, { now: () => 1e9 });
  assert.equal(run('reload', 5 * 36e5), true, 'a reload goes on in place, however long ago');
  assert.equal(run('back_forward', 5 * 36e5), true);
  assert.equal(run('navigate', 5 * 60000), true, 'back from the camera or the mail app: in place');
  assert.equal(run('navigate', 30 * 60000), false, 'coming back later: the opening screen');
  const back = cut('  try{const o=JSON.parse(SAVED', '\n},0)}');
  assert.ok(back.includes('if(!tabReload(o)){BACK=Object.assign({},o,{tab:o,pic:true})}else restoreTab(o,ph)'), 'the opening screen offers this tab\'s event, photo kept');
  assert.ok(cut('function resumeEvent(ok){', '\n').includes('if(o.tab){'), '"להמשיך באירוע שלכם" goes back to the same screen');
});
console.log(n + ' resume flow tests passed');
