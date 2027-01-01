// Run: node tests/viz-key.test.js   (no dependencies, no network, nothing paid)
// The picture on screen counts as the picture of the list only while vizKey() is the same as when it was asked for
// (vizShown). Otherwise it is marked "ההדמיה מלפני השינוי" and is not sent with the spec (picNote). viz 25.12:
// - every change that the picture draws makes a new key: another model ("דגם אחר"), an extra taken out, tableware taken out
//   while the rules had it on, the guests, a site table or chair, the colours, the layout, and a date in the other season
//   (fans or heaters come and go);
// - a site add-on is listed in the spec but not drawn (siteOut: pictured:false), so adding one keeps the picture;
// - the key of a picture is taken from the choices its request was built from, so a change made while the request was
//   being prepared doesn't leave a picture of the new list marked old, and a change made after it marks the picture old.
const fs = require('fs'), assert = require('assert/strict');
const root = __dirname + '/../';
const html = fs.readFileSync(root + 'index.html', 'utf8'), cat = fs.readFileSync(root + 'ui/catalog.js', 'utf8');
const rules = JSON.parse(fs.readFileSync(root + 'engine/rules.json', 'utf8'));
const grab = (re, what) => { const m = html.match(re); assert.ok(m, what + ' not found'); return m[0]; };
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

const keySrc = grab(/const vzSn=[^\n]*\n/, 'vzSn and vizKey');
const keyOf = (S, date = '', VZ = {}) => new Function('S', 'engDate', 'VZ', keySrc + '\nreturn vizKey();')(S, () => date, VZ);
const base = () => ({ photo: 'blob:x', guests: 80, layout: 'rows', pick: { table: 'round', chair: 'tiffany', x: { bar: true } },
  add: { cloth: true, dish: false }, col: { cloth: 0 }, mv: {}, dishOff: false });
const changed = (f, d0 = '', d1 = d0) => { const a = base(), b = base(); f(b); return keyOf(a, d0) !== keyOf(b, d1); };

(async () => {
  await t('each change the picture draws gives a new key', async () => {
    assert.ok(changed((s) => { s.pick.chair = 'napoleon'; }), 'another chair model');
    assert.ok(changed((s) => { s.pick.table = 'long'; }), 'another table model');
    assert.ok(changed((s) => { s.pick.x.bar = false; }), 'an extra taken out');
    assert.ok(changed((s) => { s.guests = 120; }), 'the guests');
    assert.ok(changed((s) => { s.pick.tbs = 'site-1203'; }), 'a site table model');
    assert.ok(changed((s) => { s.add.cloth = false; }), 'the cloths');
    assert.ok(changed((s) => { s.col.cloth = 2; }), 'a colour');
    assert.ok(changed((s) => { s.layout = 'bar'; }), 'the layout');
  });
  await t('tableware taken out while the rules had it on gives a new key', async () => {
    // setAdd('dish') then sets dishOff and leaves add.dish false as it was, so the old key missed it
    assert.ok(changed((s) => { s.dishOff = true; }));
  });
  await t('a site add-on, which is not drawn, keeps the key', async () => {
    assert.ok(!changed((s) => { s.add['site-77'] = true; s.add['site-901'] = true; }));
    assert.ok(!changed((s) => { s.add['c-1a2b3c4d'] = 2; }), 'a piece the staff added (29.12) too');
  });
  await t('while the server can draw the customer\'s own site pieces (site_on in every reply, 1.1; SITE_DRAW), adding one gives a new key, the first one too', async () => {
    const on = { siteOn: true }, a = base(), b = base(); b.add['site-77'] = true;
    assert.notEqual(keyOf(a, '', on), keyOf(b, '', on));
    const c = base(); c.add['c-1a2b3c4d'] = 2;
    assert.notEqual(keyOf(a, '', on), keyOf(c, '', on));
    assert.equal(keyOf(a, '', on), keyOf(base(), '', on), 'and nothing else changes');
    assert.ok(/origin:'picked',pictured:false/.test(cat), 'siteOut still lists site add-ons as not drawn; if they are drawn now, vizKey must count them');
  });
  await t('a date in the same season keeps the key, one in the other season gives a new key', async () => {
    assert.ok(!changed(() => {}, '2027-07-01', '2027-08-20'), 'July and August');
    assert.ok(!changed(() => {}, '2027-01-10', '2027-12-30'), 'January and December');
    assert.ok(changed(() => {}, '2027-07-01', '2027-12-30'), 'July and December');
    assert.ok(changed(() => {}, '', '2027-12-30'), 'no date, then a date');
  });
  await t('the season in the key is the engine\'s season for every month', async () => {
    const sn = new Function('engDate', keySrc + '\nreturn vzSn;');
    const summer = rules.season_by_month.summer;
    assert.equal(Object.keys(rules.season_by_month).length, 2, 'two seasons in engine/rules.json; vzSn knows only summer and winter');
    for (let m = 1; m <= 12; m++) {
      const d = `2027-${String(m).padStart(2, '0')}-15`;
      assert.equal(!!sn(() => d)(), summer.includes(m), 'month ' + m);
    }
  });

  // realistic() with a made-up server, as in tests/viz-once.test.js, and a key that follows the choices
  const src = grab(/^const PIC_RE=.*$/m, 'PIC_RE') + '\n' + grab(/const LOST_MSG=[^\n]*\n/, 'LOST_MSG') + grab(/const VIZ_PAUSED=[^\n]*\n/, 'VIZ_PAUSED')
    + grab(/async function realistic\(again\)\{[\s\S]*?\n\}\n/, 'realistic()') + grab(/function vizFails\(\)\{[^\n]*\n/, 'vizFails()')
    + grab(/async function recover\(id,key,tries,how\)\{[\s\S]*?\n\}\n/, 'recover()');
  const PIC = 'data:image/jpeg;base64,' + 'A'.repeat(400);
  function page({ duringBody, duringPost } = {}) {
    const e = { choice: 'list1', S: { scr: 'result', job: '', lost: '', pick: {}, guests: 40, layout: 'rows' }, VZ: { busy: false, img: '', key: '', id: '', fails: 0 } };
    const vizKey = () => e.choice;
    const env = {
      S: e.S, VZ: e.VZ, LIVE: true, photoStop: () => '', stopSay: () => ['', ''], startClear() {}, VIZ: 'https://fake/visualize-next', ANN: { clear() {} }, CLR: {}, FLOOR: 'floor', NOFLOOR: '', NOFLOOR_T: '', NOFLOOR_B: '',
      keep() {}, stash() {}, vizKey, vizShown: () => !!e.VZ.img && e.VZ.key === vizKey(), vizDemo: () => false, demoViz() {},
      plan: () => ({}), pictured: () => ({}), uuid: () => 'job1',
      vizBody: async (job) => { if (duringBody) duringBody(e); return { job, list: e.choice }; },
      fetch: async (_u, init) => { e.sent = JSON.parse(init.body).list; if (duringPost) duringPost(e);
        return { ok: true, status: 200, json: async () => ({ id: 'job1', image: PIC.split(',')[1], mime: 'image/jpeg' }) }; },
      pullViz: async () => ({ r: { ok: false, status: 404 }, d: {} }), reJoin() {}, toast() {}, tu: (x) => x,
      picGet: async () => '', picSave() {}, picDrop() {}, setTimeout: (f) => setImmediate(f), AbortSignal: {},
    };
    Object.assign(e, new Function(...Object.keys(env), src + '\nreturn {realistic, vizShown};')(...Object.values(env)));
    return e;
  }
  await t('a change made while the request is prepared: the picture is of the new list and shows as current', async () => {
    const p = page({ duringBody: (e) => { e.choice = 'list2'; } });
    await p.realistic();
    assert.equal(p.sent, 'list2', 'the request carries the list as it stood when it was built');
    assert.equal(p.VZ.key, 'list2'); assert.ok(p.vizShown(), 'not marked as the picture from before the change');
  });
  await t('a change made after the request went out: the picture shows as from before the change', async () => {
    const p = page({ duringPost: (e) => { e.choice = 'list2'; } });
    await p.realistic();
    assert.equal(p.sent, 'list1'); assert.equal(p.VZ.key, 'list1');
    assert.ok(!p.vizShown(), 'marked old, so it is not sent with the spec until it is made again');
  });
  console.log(`all ${n} picture-key tests passed`);
})().catch((e) => { console.error(e); process.exit(1); });
