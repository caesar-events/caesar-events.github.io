// Run: node tests/ux-inapp.test.js. A customer who opens the link inside WhatsApp's, Instagram's or Facebook's own browser
// (UX walk 25.12): saving the picture there has no share sheet, and a download does nothing or leaves the page, while the
// toast said "it went to your downloads". Now the picture opens full screen with one line: press and hold to save it.
const fs = require('fs'), assert = require('assert/strict');
const html = fs.readFileSync(__dirname + '/../index.html', 'utf8'), lang = fs.readFileSync(__dirname + '/../chat/lang.js', 'utf8');
const i = html.indexOf('async function saveViz()'), j = html.indexOf('function holdSave(){', i);
assert.ok(i > 0 && j > i, 'saveViz and holdSave');
const body = html.slice(i, j);
assert.ok(body.indexOf("if(typeof INAPP==='function'&&INAPP())return holdSave();") < body.indexOf("a.download='keisar-event.jpg'"), 'in an app\'s own browser: no download, the full-screen picture');
assert.ok(body.indexOf('navigator.share(sh)') < body.indexOf('INAPP()'), 'a share sheet, where there is one, still comes first');
assert.ok(body.includes("'warn');if(!(typeof DESK!=='undefined'&&DESK))holdSave()}"), 'a phone that could not save gets the full-screen picture too');
const hs = html.slice(j, html.indexOf('\n', j));
assert.ok(hs.includes('vizOpen()') && hs.includes("tu('לחצו לחיצה ארוכה על ההדמיה ובחרו לשמור אותה.')"));
assert.ok(/#vzv \.zs img\{[^}]*-webkit-touch-callout:default/.test(html), 'the full-screen picture takes a long press (the page itself does not)');
assert.ok(lang.includes("'לחצו לחיצה ארוכה על ההדמיה ובחרו לשמור אותה.':['Press and hold the visualization, then choose to save it.',"), 'en/ru/ar');
// run it: an in-app browser with no share sheet
const run = (ua, share) => {
  let opened = 0, dl = 0, toasted = '';
  const pn = { textContent: 'x' }, vzv = { querySelector: () => pn };
  const env = {
    VZ: { img: 'data:x' }, DESK: false, navigator: share ? { canShare: () => true, share: async () => {} } : {},
    INAPP: () => /Instagram/.test(ua), fetch: async () => ({ blob: async () => ({ type: 'image/jpeg' }) }), File: function () {},
    tu: (s) => s, SHARE_TXT: '', toast: (m) => { toasted = m }, vizOpen: () => { opened++ }, $: (id) => (id === 'vzv' && opened ? vzv : null),
    URL: { createObjectURL: () => 'blob:x' }, document: { createElement: () => ({ click() { dl++ }, remove() {} }), body: { appendChild() {} } },
  };
  const src = html.slice(i, html.indexOf('\n', j) + 1);
  return new Function('env', 'with(env){' + src + ';return saveViz()}')(env).then(() => ({ opened, dl, toasted, pn: pn.textContent }));
};
(async () => {
  const a = await run('Instagram 300', false);
  assert.deepEqual([a.opened, a.dl, a.toasted], [1, 0, ''], 'Instagram: full screen, no download, no false "downloaded" line');
  assert.equal(a.pn, 'לחצו לחיצה ארוכה על ההדמיה ובחרו לשמור אותה.');
  const b = await run('Safari', false);
  assert.deepEqual([b.opened, b.dl], [0, 1], 'a normal browser still downloads');
  const c = await run('Instagram 300', true);
  assert.deepEqual([c.opened, c.dl], [0, 0], 'a share sheet in an app browser is used');
  console.log('ux-inapp: ok');
})().catch((e) => { console.error(e); process.exit(1) });
