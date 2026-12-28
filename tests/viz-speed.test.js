// Phone speed of the event picture: what goes up to /visualize, and what loads while the scan runs.
// Run: node tests/viz-speed.test.js
const fs = require('fs'), path = require('path'), assert = require('assert');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const fn = (name) => { const a = html.indexOf(name); assert.ok(a >= 0, name + ' missing'); return html.slice(a, html.indexOf('\n', a)); };
let n = 0; const t = (name, f) => { f(); n++; };

t('the paste-up no longer goes to the picture server (it never read it)', () => {
  assert.ok(!/composite\s*:/.test(html), 'composite is still sent');
  assert.ok(!/pasteUp\(/.test(html), 'pasteUp is still called');
});
t('both request builders send the small place when the server has the emptied photo', () => {
  const uses = html.match(/await placeOf\(([^)]*)\)/g) || [];
  assert.strictEqual(uses.filter((u) => u === 'await placeOf(S.photo&&S.clrOk)').length, 2, uses.join(' | '));
  // the base is named whenever an emptying was started, also before its answer came (a reload in between): the server
  // uses it if it is stored, else the photo, which stays full size until the emptied photo is known to be there
  assert.strictEqual((html.match(/base:S\.photo&&S\.clr\?S\.clr:undefined/g) || []).length, 2, 'base condition changed: keep it in step with placeOf');
});
t('a picture made on the emptied photo marks it as there, so the next request sends the small place', () => {
  assert.ok(html.includes('if(d.on_emptied&&body.base&&body.base===S.clr)S.clrOk=true}'), 'S.clrOk is set from the answer');
  assert.ok(/KEEP=\[[^\]]*'clr','clrOk'/.test(html), 'both survive a reload');
  assert.ok(/if\(S\.clr===id\)\{if\(d\.usable===false\)\{S\.clr='';S\.read=\{why:d\.why\|\|'floor',size:d\.size\|\|0\};stopDraw\(\)\}else if\(r\.ok&&d\.empty\)\{S\.clr='';[^]*?\}\}else if\(r\.ok\)\{S\.clrOk=true;[^]*?\}else S\.clr='';stash\(\)\}/.test(html), 'a final no from the server drops the emptied-photo id');
});
t('the place is 1024 px at 0.8 when small, 1600 px at 0.9 otherwise, and made once per photo', () => {
  const a = html.indexOf('async function placeNow(small)'), now = html.slice(a, html.indexOf('function placeOf(small)'));
  assert.ok(now.includes('(small?1024:1600)') && now.includes("toDataURL('image/jpeg',small?.8:.9)"), now.slice(0, 120));
  const b = html.indexOf('function placeOf(small)'), of = html.slice(b, html.indexOf('\n// Step one', b) > 0 ? html.indexOf('\n// Step one', b) : b + 400);
  assert.ok(of.includes('PLACE.u!==u') && of.includes('PLACE.m[k]||'), of);
});
t('the result pictures are fetched while the scan steps run, after the style is applied', () => {
  const a = html.indexOf('async function analyze()'), body = html.slice(a, html.indexOf('\nfunction ', a));
  const w = body.indexOf('warmShot()'), st = body.indexOf('applyStyle()'), steps = body.indexOf("mark(1,'on')");
  assert.ok(st > 0 && w > st && w < steps, 'order: applyStyle, warmShot, then the scan steps');
  assert.strictEqual(body.split('applyStyle()').length - 1, 1, 'applyStyle runs once');
});
t('warmShot asks for each picture the sketch draws once', () => {
  const src = fn('function warmShot()');
  const warm = [], made = [];
  global.Image = function () { made.push(this); };
  const sprites = () => '<img src="f-oak-c-sun.webp"><img class="sh" src="f-oak-c-sun.webp"><img src="f-byron-q-far.webp">';
  new Function('sprites', 'warm', src + ';warmShot()')(sprites, warm);
  assert.deepStrictEqual(made.map((m) => m.src), ['f-oak-c-sun.webp', 'f-byron-q-far.webp']);
  assert.strictEqual(warm.length, 2);
});
t('the wait line says a slow network can take up to a minute and a half', () => {
  const src = fn('const slowNet=');
  const slow = (c) => new Function('navigator', src + ';return slowNet()')({ connection: c });
  assert.strictEqual(slow({ effectiveType: '3g' }), true);
  assert.strictEqual(slow({ saveData: true, effectiveType: '4g' }), true);
  assert.strictEqual(slow({ effectiveType: '4g', downlink: 1.4 }), true);
  assert.strictEqual(slow({ effectiveType: '4g', downlink: 10 }), false);
  assert.strictEqual(slow(undefined), false);
  assert.ok(html.includes("slowNet()?tu('ברשת איטית זה יכול לקחת עד שתי דקות. בינתיים אפשר לעבור לסיום ההזמנה.')"));
});

// ---- the picture back: a small copy for the screen (server keeps the full one)
const pullSrc = (() => { const a = html.indexOf('async function pullViz(id)'); return html.slice(a, html.indexOf('\nfunction uuid()', a)); })();
const runPull = async (pv, answers) => {
  const sent = [];
  const fetch = async (u, o) => { const b = JSON.parse(o.body); sent.push(b); const a = answers.shift(); if (a === 'net') throw new Error('net');
    return { ok: a.status === 200, status: a.status, json: async () => a.d }; };
  const out = await new Function('fetch', 'VIZ', 'TICKET', 'VZ', pullSrc + ';return pullViz("id1")')(fetch, 'x', 't', { pv });
  return { out, sent };
};
const at = [];
const ta = (name, f) => at.push([name, f]);
ta('with the server copy on, the small copy is asked first and used', async () => {
  const { out, sent } = await runPull(true, [{ status: 200, d: { image: 'SMALL', mime: 'image/jpeg' } }]);
  assert.strictEqual(out.d.image, 'SMALL'); assert.deepStrictEqual(sent.map((b) => b.size), ['preview']);
});
ta('a failed copy falls back to the full picture', async () => {
  const { out, sent } = await runPull(true, [{ status: 500, d: { error: 'preview failed' } }, { status: 200, d: { image: 'FULL' } }]);
  assert.strictEqual(out.d.image, 'FULL'); assert.deepStrictEqual(sent.map((b) => b.size), ['preview', undefined]);
});
ta('not there yet (404) or no connection: no second request', async () => {
  let x = await runPull(true, [{ status: 404, d: {} }]); assert.strictEqual(x.out.r.status, 404); assert.strictEqual(x.sent.length, 1);
  x = await runPull(true, ['net']); assert.strictEqual(x.out.r, null); assert.strictEqual(x.sent.length, 1);
});
ta('without the server copy, the full picture as before', async () => {
  const { out, sent } = await runPull(false, [{ status: 200, d: { image: 'FULL' } }]);
  assert.strictEqual(out.d.image, 'FULL'); assert.deepStrictEqual(sent.map((b) => b.size), [undefined]);
});
ta('the event request asks for the copy only when the server offers it, and a stored reply is followed up', async () => {
  assert.ok(html.includes("VZ.pv=!!d&&!!d.preview"));
  assert.ok(html.includes('if(VZ.pv)body.preview=true;'));
  assert.ok(/if\(r\.ok&&!d\.image&&d\.stored&&d\.id===job\)\{const g=await pullViz\(job\)/.test(html));
  assert.ok(/const\{r,d\}=await pullViz\(id\);/.test(html), 'recover uses pullViz');
});
const srv = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'visualize', 'index.ts'), 'utf8');
ta('the test server: GET says preview, the copy is 1024 px q80 in its own request, the full picture stays stored', async () => {
  assert.ok(srv.includes('return json({ preview: "1024 q80",'));
  assert.ok(srv.includes('const PREVIEW_PX = 1024, PREVIEW_Q = 80;'));
  assert.ok(srv.includes('if (b.size === "preview")') && srv.includes('uid + "/" + id + ".p.jpg"'));
  const rep = srv.slice(srv.indexOf('if (b.preview === true)'));
  assert.ok(rep.indexOf('await after;') < rep.indexOf('if (storedOk)'), 'stored before the reply');
  assert.ok(/if \(storedOk\) \{[\s\S]*?return json\(\{ id: job, stored: true,/.test(rep), 'reply without the picture only when stored');
  assert.ok(!/^import .*imagescript/m.test(srv), 'imagescript must load only for a preview');
});
(async () => { for (const [name, f] of at) { try { await f(); n++; } catch (e) { console.error('FAIL', name); throw e; } } console.log(`${n} speed tests passed`); })().catch((e) => { console.error(e); process.exit(1); });
