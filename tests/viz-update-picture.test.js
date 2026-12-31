// Run: node tests/viz-update-picture.test.js — release 18 (Noam's notes, 30.12; caesar/day-30-12/update-picture.md).
// 1. A change to the same tables is an EDIT of the picture on screen, also after the chat (analyze() used to drop the picture).
// 2. Another table model, number of tables, guest count, arrangement or photo makes a new picture.
// 3. The edit is told what changed; the count of edits and the way back to the previous picture live on the phone.
// 4. The short request keeps separate tables apart and sends the heaters and fans the list has.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync('index.html', 'utf8');
let n = 0;
const t = (name, f) => { try { f(); n++; } catch (e) { console.error('FAILED:', name); throw e; } };
const fn = (name) => { const i = html.indexOf('const ' + name + '='); assert.ok(i > 0, name); return html.slice(i, html.indexOf('\n', i)); };

t('the edit-or-new rule: same photo, guests, arrangement, table model and number of tables', () => {
  const src = fn('VZ_UPD') + '\n' + fn('vzSig') + '\n' + fn('vzUpd') + '\n' + fn('vzLeft') + '\nreturn{vzSig,vzUpd,vzLeft}';
  const S = { photo: '', guests: 40, layout: '', pick: { table: 'tb-oak' } }, VZ = { img: 'x', id: 'p1' };
  let tables = 4;
  const f = new Function('S', 'VZ', 'nTables', src)(S, VZ, () => tables);
  VZ.sig = f.vzSig();
  assert.equal(f.vzUpd(), true, 'nothing about the tables changed: an edit');
  S.pick.table = 'tb-oval'; assert.equal(f.vzUpd(), false, 'another table model: a new picture'); S.pick.table = 'tb-oak';
  tables = 5; assert.equal(f.vzUpd(), false, 'another number of tables: a new picture'); tables = 4;
  S.guests = 60; assert.equal(f.vzUpd(), false, 'another guest count'); S.guests = 40;
  S.layout = 'long'; assert.equal(f.vzUpd(), false, 'one long table on or off'); S.layout = '';
  assert.equal(f.vzUpd(), true);
  VZ.n = 4; assert.equal(f.vzLeft(), 1); VZ.n = 5; assert.equal(f.vzLeft(), 0);
});
t('the chat path keeps the picture for an edit, and the picture request carries what changed', () => {
  assert.ok(html.includes("S.busy=true;if(!(typeof vzUpd==='function'&&vzUpd())){VZ.img='';VZ.id='';VZ.undo=null}go('scan');"));
  assert.ok(html.includes("if(!again&&VZ.img&&VZ.id&&VZ.sig===sig){const ch=R18?vzChanges():'';if(R18&&VZ.snap&&!ch){VZ.key=key;S.vidKey=key;VZ.busy=false;stash();return keep()}body.prev=VZ.id;if(ch)body.changes=ch}"), 'nothing drawn changed: no paid update (live walk 31.12)');
  assert.ok(html.includes("if(!again&&!VZ.img&&S.vid&&S.vidKey===vizKey()){await recover(S.vid,S.vidKey,1,'back');if(VZ.busy||vizShown())return}"), 'a saved picture of the same choices comes back before a new one is made');
  assert.ok(html.includes("if(!again&&R18&&vzUpd()&&!vzLeft())return keep();"), 'all edits used: nothing is sent');
  assert.ok(html.includes("if(r.status===429&&d&&d.error==='updates'){VZ.n=5;"), 'the server\'s count wins');
  assert.ok(/onclick="updatePicture\(\{from:'button'\}\)"/.test(html), 'the button goes through the one function');
  assert.ok(html.includes('async function updatePicture(o)') && html.includes('function vizUndo()'));
  assert.ok(html.includes("VZ.undo=body.prev?{img:VZ.img,id:VZ.id,sig:VZ.sig,snap:VZ.snap,n:VZ.n||0}:null;"), 'only an edit can be taken back');
  assert.ok(html.includes("if(body.prev)VZ.err='העדכון לא הצליח הפעם. ההדמיה הקודמת נשארת, ואפשר לנסות שוב.'"), 'a failed edit says the previous picture stays');
});
t('what changed: added, removed and counts, by the order\'s names', () => {
  const i = html.indexOf('function vzChanges(){'), src = html.slice(i, html.indexOf('\n  return out.join', i)) + "\n  return out.join('; ').slice(0,400)}\nreturn vzChanges";
  const VZ = { snap: { c: { 'ch-nap': 42, 'tb-oak': 4, bar: 2 }, col: { cloth: 'white' }, dish: true } };
  const now = { 'ch-byron': 42, 'tb-oak': 4, bar: 1, heater: 8 };
  const f = new Function('VZ', 'vzPieces', 'vzName', 'S', 'COLORS', 'dishOn', src)(VZ, () => now, (k) => 'n-' + k, { col: { cloth: 'sand' }, add: { cloth: true } }, { sand: ['חול'] }, () => true);
  const s = f();
  for (const x of ['removed every n-ch-nap', 'added 42 x n-ch-byron', 'n-bar: 1 instead of 2', 'added 8 x n-heater', 'tablecloth colour now חול']) assert.ok(s.includes(x), x + ' in ' + s);
  assert.ok(!s.includes('tb-oak'), 'what did not change is not named');
});
t('the short request: heaters and fans with their photo on Caesar\'s site, and separate tables kept apart', () => {
  assert.ok(html.includes("for(const[k,q,im]of eng)refs.push({name:engCat(k).name||k,desc:'',qty:q,url:im});"));
  assert.ok(html.includes("/^https:\\/\\/(?:www\\.)?caesarevents\\.com\\//.test(im)"), 'only photos the server may fetch');
  assert.ok(html.includes('+items+engTx,style:'));
  const V = require('../viz/viz.js');
  const sep = V.shortText({ guests: 40, tables: 4, chairs: 42, table: 'tb-oak', layout: '' });
  assert.match(sep, /never pushed to one side, never joined into one long table\. /);
  assert.doesNotMatch(V.shortText({ guests: 40, tables: 4, chairs: 42, table: 'tb-oak', layout: 'long' }), /never joined into one long table/, 'a long table still joins');
});
t('the picture draws one chair per guest at the tables; the list keeps its spare chairs', () => {
  assert.ok(html.includes("c=ar?ar.c:{...c0,...(c0[p.chair]>S.guests?{[p.chair]:S.guests}:{})}"));
});
t('vizChanged lists the ids whose count changed since the picture', () => {
  const f = new Function('VZ', 'vzPieces', fn('vizChanged') + '\nreturn vizChanged')({ img: 'x', snap: { c: { 'ch-nap': 42, 'tb-oak': 4 } } }, () => ({ 'ch-byron': 42, 'tb-oak': 4 }));
  assert.deepEqual(f().sort(), ['ch-byron', 'ch-nap']);
  assert.deepEqual(new Function('VZ', 'vzPieces', fn('vizChanged') + '\nreturn vizChanged')({ img: '' }, () => ({}))(), []);
});
t('a chair from Caesar\'s site with its photo in the repo counts as a change to the picture (live walk 18d, 31.12)', () => {
  const i = html.indexOf('function vzChanges(){'), ch = html.slice(i, html.indexOf('\n  return out.join', i)) + "\n  return out.join('; ').slice(0,400)}";
  const src = fn('vzSiteChair') + '\n' + fn('vzPieces') + '\n' + fn('vzName') + '\n' + ch + '\nreturn{vzSiteChair,vzPieces,vzChanges}';
  const P = { 'ch-nap': { n: 'כיסא נפוליאון לבן', img: 'assets/products/ch-nap.png' }, 'site-2195': { n: 'כיסא ביירון מושב שחור', img: 'assets/products/site/2195.jpg' } };
  const S = { pick: { chair: 'ch-nap', chs: '' }, col: {}, add: {} }, VZ = {};
  const f = new Function('S', 'VZ', 'P', 'pictured', 'modelOn', 'nameOf', 'engCat', 'ENG_OK', 'engQ', 'COLORS', 'dishOn', src)(S, VZ, P, () => ({ 'ch-nap': 32, 'tb-oval': 3 }), (k) => S.pick[k] || '', (k) => P[k].n, () => ({}), false, () => 0, {}, () => true);
  VZ.snap = { c: f.vzPieces(), col: {}, dish: true };
  assert.equal(f.vzChanges(), '', 'nothing changed yet');
  S.pick.chs = 'site-2195';
  assert.deepEqual(f.vzSiteChair(), { id: 'site-2195', name: 'כיסא ביירון מושב שחור', img: 'assets/products/site/2195.jpg' }, 'a repo photo is enough');
  assert.match(f.vzChanges(), /כיסא ביירון מושב שחור/, 'the update is sent, not skipped as free');
  VZ.siteChair = false; assert.equal(f.vzChanges(), '', 'with SITE_CHAIR off nothing drawn changes');
});

t('a site chair whose photo did not go with the picture is tried again; the note says "similar" only for a stand-in (31.12)', () => {
  const i = html.indexOf('function vzChanges(){'), ch = html.slice(i, html.indexOf('\n  return out.join', i)) + "\n  return out.join('; ').slice(0,400)}";
  const src = fn('vzSiteChair') + '\n' + fn('vzPieces') + '\n' + fn('vzName') + '\n' + fn('vzMdlDrawn') + '\n' + ch + '\nreturn{vzPieces,vzChanges,vzMdlDrawn}';
  const P = { 'ch-nap': { n: 'כיסא נפוליאון לבן', img: 'assets/products/ch-nap.png' }, 'site-2195': { n: 'כיסא ביירון מושב שחור', img: 'assets/products/site/2195.jpg' }, 'site-2192': { n: 'כיסא זהב דוכס קטיפה אדום', img: '' } };
  const S = { pick: { chair: 'ch-nap', chs: 'site-2195' }, col: {}, add: {} }, VZ = {};
  const f = new Function('S', 'VZ', 'P', 'pictured', 'modelOn', 'nameOf', 'engCat', 'ENG_OK', 'engQ', 'COLORS', 'dishOn', src)(S, VZ, P, () => ({ 'ch-nap': 32, 'tb-oval': 3 }), (k) => S.pick[k] || '', (k) => P[k].n, () => ({}), false, () => 0, {}, () => true);
  VZ.scDrawn = ''; VZ.snap = { c: f.vzPieces(true), col: {}, dish: true };
  assert.match(f.vzChanges(), /כיסא ביירון/, 'the photo did not go: the next press sends the update, not a free return');
  VZ.scDrawn = 'site-2195'; VZ.snap = { c: f.vzPieces(true), col: {}, dish: true };
  assert.equal(f.vzChanges(), '', 'the photo went: nothing drawn changed');
  assert.equal(f.vzMdlDrawn('chs', 'site-2195'), true, 'a site chair with a photo is drawn as itself');
  assert.equal(f.vzMdlDrawn('chs', 'site-2192'), false, 'no photo: a stand-in');
  assert.equal(f.vzMdlDrawn('tbs', 'site-1'), false, 'tables are stand-ins');
  VZ.siteChair = false; assert.equal(f.vzMdlDrawn('chs', 'site-2195'), false, 'SITE_CHAIR off');
  assert.ok(html.includes("VZ.scAsk=ph?sc.id:'';if(ph)refs.splice(") && html.includes("VZ.scDrawn=VZ.scAsk||'';VZ.snap=R18?vzSnap():null;") && html.includes("VZ.scAsk='';const body=await vizBody(job)"), 'the request says whether it carried the site chair');
});

console.log(`viz update picture: ${n} checks passed`);

// coordinator 31.12: a chair model from Caesar's site goes with its own photo, the app chair beside it as the fallback the server may keep
{ const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  require('assert').ok(/refs\.splice\(ci,1,\{name:sc\.name,[^}]*\.\.\.ph,site_chair:true\},\{\.\.\.refs\[ci\],fallback:true\}\)/.test(src), 'site chair sent with the app chair as fallback');
  require('assert').ok(/if\(typeof d\.site_chair==='boolean'\)VZ\.siteChair=d\.site_chair;/.test(src), 'the server says whether the site chair is drawn'); }
