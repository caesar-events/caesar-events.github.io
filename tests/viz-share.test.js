// Run: node tests/viz-share.test.js   (no dependencies)
// Sharing the picture (saveViz() in index.html): the phone's share sheet gets the picture as a file with a short caption
// and the app's address; a phone that cannot take words with a file still gets the picture; with no share sheet it downloads;
// a cancelled share says nothing. The picture is never sent as a link.
const fs = require('fs'), assert = require('assert/strict');
globalThis.tu = globalThis.tu || ((s) => s); // tu(): the line in the chat's language (tests/viz-lang.test.js); these tests read Hebrew
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8');
const m = html.match(/const SHARE_TXT=[^\n]*\nasync function saveViz\(\)\{[\s\S]*?\n\}\n/); assert.ok(m, 'saveViz() not found');
const src = m[0];
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

async function run(nav, desk = false) {
  const seen = { shared: null, downloads: 0, said: [] };
  const env = {
    VZ: { img: 'data:image/jpeg;base64,AAAA' },
    fetch: async () => ({ blob: async () => ({ type: 'image/jpeg' }) }),
    File: function (parts, name, o) { this.name = name; this.type = o.type; },
    navigator: nav(seen), URL: { createObjectURL: () => 'blob:x' },
    document: { createElement: () => ({ click() { seen.downloads++; }, remove() {} }), body: { appendChild() {} } },
    toast: (s) => seen.said.push(s), tu: (s) => s, DESK: desk,
  };
  await new Function(...Object.keys(env), src + '\nreturn saveViz;')(...Object.values(env))();
  return seen;
}

(async () => {
  await t('the share sheet gets the picture with the caption and the app address', async () => {
    const s = await run((seen) => ({ canShare: () => true, share: async (d) => { seen.shared = d; } }));
    assert.equal(s.shared.files.length, 1); assert.equal(s.shared.files[0].name, 'keisar-event.jpg');
    assert.equal(s.shared.text, 'ככה ייראה האירוע שלנו, עם הציוד של קיסר אירועים\nhttps://caesar-events.github.io/');
    assert.ok(!('url' in s.shared), 'no link to the picture'); assert.equal(s.downloads, 0);
  });
  await t('a phone that takes a file but not words with it still shares the picture', async () => {
    const s = await run((seen) => ({ canShare: (d) => !d.text, share: async (d) => { seen.shared = d; } }));
    assert.equal(s.shared.files.length, 1); assert.equal(s.shared.text, undefined);
  });
  await t('with no share sheet the picture downloads and says where it went', async () => {
    const s = await run(() => ({}));
    assert.equal(s.downloads, 1); assert.deepEqual(s.said, ['ההדמיה ירדה לטלפון, לתיקיית ההורדות.']);
    const d = await run(() => ({}), true);
    assert.deepEqual(d.said, ['ההדמיה ירדה למחשב, לתיקיית ההורדות.']);
  });
  await t('a share that went through says nothing more', async () => {
    const s = await run((seen) => ({ canShare: () => true, share: async (d) => { seen.shared = d; } }));
    assert.deepEqual(s.said, []);
  });
  await t('a cancelled share says nothing', async () => {
    const s = await run(() => ({ canShare: () => true, share: async () => { const e = new Error('x'); e.name = 'AbortError'; throw e; } }));
    assert.deepEqual(s.said, []);
  });
  await t('the caption carries only the app address, nothing of the customer', async () => {
    const txt = src.match(/const SHARE_TXT='([^']*)'/)[1];
    assert.equal((txt.match(/https?:\/\//g) || []).length, 1); assert.ok(!/\$\{|\+/.test(txt));
  });
  console.log(n + ' tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
