// Run: node tests/pic-cache.test.js   (no dependencies)
// Pictures are not downloaded again when they are already on the device (14.12):
// - the customer's phone keeps the pictures it was shown in Cache Storage (picSave/picGet in index.html): a reload of the
//   page and opening the 360 again come from there; "לא אתם?" and a new event empty it (picDrop); the last 4 only
// - the rep desk keeps the first signed address of each file (sameUrls in admin.html) while it has more than 10 minutes left,
//   so a refresh of the list shows the pictures from the browser's cache instead of a new address each time
// - stored pictures are uploaded with a 30-day Cache-Control (PIC_CACHE), as long as the e-mail link to them lives
const fs = require('fs'), assert = require('assert/strict');
const root = __dirname + '/..', html = fs.readFileSync(root + '/index.html', 'utf8'), admin = fs.readFileSync(root + '/admin.html', 'utf8');
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };
const cut = (src, re) => { const m = src.match(re); assert.ok(m, 'not found: ' + re); return m[0]; };

function store() {
  const all = new Map();
  const cache = { put: async (k, r) => { all.delete(k); all.set(k, r.clone()); }, match: async (k) => all.get(k)?.clone(), keys: async () => [...all.keys()], delete: async (k) => all.delete(k) };
  return { all, caches: { open: async () => cache, delete: async () => { all.clear(); return true; } } };
}
class FileReader { readAsDataURL(b) { b.arrayBuffer().then((a) => { this.result = `data:${b.type};base64,` + Buffer.from(a).toString('base64'); this.onload(); }); } }
// the page's own check that a picture is plainly an image (picURL/picOk), for the code cut out below
const pagePics = new Function(html.match(/^const PIC_RE=.*$/m)[0] + ';return {picURL,picOk};')();
const picSrc = cut(html, /const PICS='ks-pics';\n[\s\S]*?\nfunction picDrop\(\)\{[^\n]*\n/);
const pics = (caches) => new Function('caches', 'fetch', 'FileReader', 'Response', picSrc + 'return {picSave,picGet,picDrop};')(caches, fetch, FileReader, Response);

(async () => {
  await t('a picture kept on the phone comes back the same, and only the last 4 are kept', async () => {
    const s = store(), p = pics(s.caches), img = 'data:image/jpeg;base64,' + Buffer.from('picture-1').toString('base64');
    await p.picSave('v1', img);
    assert.equal(await p.picGet('v1'), img);
    assert.equal(await p.picGet('v2'), '', 'one never kept: empty, so it is asked from the server');
    for (const id of ['v2', 'v3', 'v4', 'v5']) await p.picSave(id, img);
    assert.equal(s.all.size, 4); assert.equal(await p.picGet('v1'), '', 'the oldest goes');
    p.picDrop(); await new Promise((z) => setImmediate(z)); assert.equal(s.all.size, 0);
  });
  await t('without Cache Storage nothing breaks and nothing is found', async () => {
    const p = new Function('fetch', 'FileReader', 'Response', 'const caches=undefined;' + picSrc + 'return {picSave,picGet,picDrop};')(fetch, FileReader, Response);
    await p.picSave('v1', 'data:image/jpeg;base64,AAAA'); assert.equal(await p.picGet('v1'), ''); p.picDrop();
  });
  await t('a reload shows a kept picture without asking the server; one not kept is asked as before', async () => {
    const src = cut(html, /async function recover\(id,key,tries,how\)\{[\s\S]*?\n\}\n/);
    const run = async (kept) => {
      const env = { VZ: {}, S: { scr: 'checkout' }, ANN: { clear() {} }, LIVE: true, asked: 0, saved: [], keep() {}, stash() {}, vizFails() {}, LOST_MSG: 'x',
        ...pagePics, picGet: async (id) => (kept && id === 'v1' ? 'data:image/jpeg;base64,KEPT' : ''), picSave: async (id, s) => env.saved.push(id),
        pullViz: async () => { env.asked++; return { r: { ok: true, status: 200 }, d: { image: 'NEW', mime: 'image/jpeg' } }; }, setTimeout };
      await new Function(...Object.keys(env), src + 'return recover;')(...Object.values(env))('v1', 'k', 1);
      return env;
    };
    const a = await run(true); assert.equal(a.asked, 0); assert.equal(a.VZ.img, 'data:image/jpeg;base64,KEPT'); assert.equal(a.VZ.id, 'v1'); assert.equal(a.S.vid, 'v1');
    const b = await run(false); assert.equal(b.asked, 1); assert.equal(b.VZ.img, 'data:image/jpeg;base64,NEW'); assert.deepEqual(b.saved, ['v1'], 'and it is kept for next time');
  });
  await t('every picture that arrives is kept, and the 360 opens from the phone when it was opened before', () => {
    assert.ok(html.includes('S.vid=VZ.id;S.vidKey=key;picSave(VZ.id,VZ.img);'), 'a new picture is kept');
    const pano = cut(html, /async function pano\(\)\{[\s\S]*?\n  clearTimeout\(slow\);PN\.busy=false;\n\}\n/);
    assert.ok(pano.indexOf("picGet('pano-'+id)") > 0 && pano.indexOf("picGet('pano-'+id)") < pano.indexOf('fetch(PANO'), 'the store is looked at before the server');
    assert.ok(pano.includes("picSave('pano-'+PN.id,PN.img)"), 'a 360 that arrives is kept');
  });
  await t('"לא אתם?" and a new event empty the phone\'s pictures', () => {
    assert.match(html, /function dropTicket\(\)\{TICKET='';picDrop\(\);/);
    assert.match(html, /function dropEv\(\)\{BACK=null;picDrop\(\);/);
  });
  await t('the rep desk uses the same signed address for the same file while it has more than 10 minutes left', () => {
    const src = cut(admin, /function sameUrls\(orders\)\{[\s\S]*?catch\(e\)\{\}\}\n/);
    const kept = {}; const sessionStorage = { getItem: (k) => kept[k] || null, setItem: (k, v) => { kept[k] = v; } };
    const same = new Function('sessionStorage', src + 'return sameUrls;')(sessionStorage);
    const now = Math.floor(Date.now() / 1000), file = 'https://x.supabase.co/storage/v1/object/sign/viz/u/a.jpg';
    const url = (exp, iat) => `${file}?token=h.${Buffer.from(JSON.stringify({ url: 'viz/u/a.jpg', iat, exp })).toString('base64url')}.s`;
    const a = [{ picture: url(now + 3600, 1), plan: '', thumb: null }]; same(a);
    const b = [{ picture: url(now + 3600, 2), place_photo: url(now + 3600, 2).replace('a.jpg', 'b.jpg') }]; same(b);
    assert.equal(b[0].picture, a[0].picture, 'a refresh keeps the address, so the browser has it');
    assert.equal(b[0].place_photo, url(now + 3600, 2).replace('a.jpg', 'b.jpg'), 'another file keeps its own');
    kept.ks_urls = JSON.stringify({ [file]: ['old', now + 300] });
    const c = [{ picture: url(now + 3600, 3) }]; same(c); assert.equal(c[0].picture, url(now + 3600, 3), 'under 10 minutes left: the new address');
    assert.ok(!JSON.parse(kept.ks_urls)[file][0].includes('old'));
    assert.ok(admin.includes("const res=await call('orders'),{orders}=res;sameUrls(orders);"), 'used on every load of the list');
  });
  await t('stored pictures are uploaded with a 30-day Cache-Control', () => {
    for (const f of ['visualize/index.ts', 'pano/index.ts', 'visualize/smaller.ts', 'pano/smaller.ts', 'api/index.ts']) {
      const s = fs.readFileSync(root + '/supabase/functions/' + f, 'utf8'), ups = s.match(/\.upload\([^;]*?\}\)/g) || [];
      assert.ok(ups.length, f); for (const u of ups) if (!/storage\.from\("(products|brief)"\)/.test(u)) assert.ok(u.includes('cacheControl: PIC_CACHE'), f + ': ' + u.slice(0, 80));
      assert.ok(/PIC_CACHE = "3600"/.test(s) || /import \{[^}]*PIC_CACHE[^}]*\} from "\.\/smaller\.ts"/.test(s), f);
    }
  });
  console.log(`${n} picture cache tests passed`);
})().catch((e) => { console.error(e); process.exit(1); });
