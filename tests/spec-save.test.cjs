// Run: node tests/spec-save.test.cjs
// (25.12, Noam's phone) "שמירה כ-PDF או הדפסה" did nothing inside an app's own browser. A press now always gives something:
// the print sheet where it really opens, else the phone's share sheet with the spec as a file, else a line saying what to do.
// The app's side (spec.js download) and the downloaded page's own script (SAVE_JS) are both run here with stand-ins for
// the browser: print missing, print silent, print that works, share missing, share refused.
const assert = require('assert/strict'), vm = require('vm');
const S = require('../spec/spec.js');
const spec = S.fromEngine({ lines: [{ id: 'tb-oak', qty: 5, group: 'tables', name: 'שולחן', origin: 'picked', reason: '42 אורחים ליד שולחנות, עד 10 לשולחן' }] }, { guests: 60 });
Object.assign(spec, { guests: 60, date: '2026-12-31', no: 'K-AB12CD' });
const IPHONE_WA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WhatsApp/24.25.80';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const nav = (o = {}) => { const n = { userAgent: o.ua || SAFARI, shared: [] };
  if (o.share !== false) { n.share = (d) => { n.shared.push(d); return o.refuse ? Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })) : Promise.resolve(); }; n.canShare = (d) => !!(d && d.files && d.files.length); }
  return n; };
let n = 0; const t = async (name, f) => { await f(); n++; console.log('ok', name); };

(async () => {
  await t('inside WhatsApp\'s browser: the share sheet opens straight away with the spec as an .html file, right to left', async () => {
    const nv = nav({ ua: IPHONE_WA }); let opened = false;
    const how = S.download(spec, { nav: nv, ua: IPHONE_WA, win: { open() { opened = true; return null; } } });
    assert.equal(how, 'share'); assert.equal(opened, false, 'no new page: it would not print there');
    assert.equal(nv.shared.length, 1); const f = nv.shared[0].files[0];
    assert.equal(f.name, 'caesar-spec-K-AB12CD.html'); assert.equal(f.type, 'text/html');
    const html = await f.text(); assert.match(html, /<html lang="he" dir="rtl">/); assert.ok(html.includes('שולחן'));
  });
  await t('inside an app\'s browser that can\'t share files: "help", so the app shows the line', async () => {
    assert.equal(S.download(spec, { nav: nav({ ua: IPHONE_WA, share: false }), ua: IPHONE_WA, win: {} }), 'help');
    for (const ua of ['Instagram 300.0', '[FBAN/FBIOS;FBAV/450.0]', 'Mozilla/5.0 (Linux; Android 14; wv) Chrome/120']) assert.ok(S.inApp(ua), ua);
    assert.ok(!S.inApp(SAFARI));
    // (26.12) any app's own WebKit view on an iPhone or iPad (Gmail, Outlook, Telegram): no "Safari/" token, so the share sheet comes at once
    const WK = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
    assert.ok(S.inApp(WK) && S.inApp(WK.replace('iPhone; CPU iPhone OS', 'iPad; CPU OS')), 'an app view on an iPhone or iPad');
    for (const ua of [SAFARI, SAFARI.replace('Version/18.2', 'CriOS/131.0'), SAFARI.replace('Version/18.2', 'FxiOS/133.0'), 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15']) assert.ok(!S.inApp(ua), 'a real browser keeps print: ' + ua);
    const nw = nav({ ua: WK }); assert.equal(S.download(spec, { nav: nw, ua: WK, win: { open() { throw new Error('no new page in an app view'); } } }), 'share'); assert.equal(nw.shared.length, 1);
  });
  await t('the share refused (not just closed): the help line comes after all', async () => {
    let helped = 0; const nv = nav({ ua: IPHONE_WA, refuse: true });
    assert.equal(S.download(spec, { nav: nv, ua: IPHONE_WA, onHelp: () => helped++ }), 'share');
    await new Promise((r) => setTimeout(r, 0)); await new Promise((r) => setTimeout(r, 0)); assert.equal(helped, 1);
  });
  await t('a normal browser: the new page is written and asked to save through its own script', async () => {
    const doc = { written: '', open() {}, write(h) { this.written += h; }, close() {}, images: [] }; let saved = 0;
    const w = { document: doc, focus() {}, czSave() { saved++; }, print() { throw new Error('the page\'s own czSave is used'); } };
    assert.equal(S.download(spec, { nav: nav(), win: { open: () => w } }), 'print');
    await new Promise((r) => setTimeout(r, 350)); assert.equal(saved, 1);
    assert.ok(doc.written.includes('onclick="czSave()"') && doc.written.includes('id="czn"') && doc.written.includes('<script>'));
    assert.ok(!doc.written.includes('onclick="print()"'), 'no bare print() left');
  });

  // the downloaded page's own script, run with a stand-in page
  const page = S.documentHTML(spec);
  const js = page.slice(page.lastIndexOf('<script>') + 8, page.lastIndexOf('</script>'));
  assert.equal(js, S.SAVE_JS);
  function run(o) {
    const els = { czn: { hidden: true }, czs: { hidden: true } }, ls = {};
    const ctx = { navigator: nav(o), setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 20)), File, Promise,
      document: { getElementById: (id) => els[id], documentElement: { outerHTML: '<html dir="rtl"></html>' }, title: 'x', body: { getAttribute: () => 'caesar-spec-K-AB12CD.html' } },
      addEventListener: (k, f) => { ls[k] = f; }, removeEventListener: (k) => { delete ls[k]; }, matchMedia: () => ({ addListener() {} }) };
    if (o.print) ctx.print = () => o.print(ls);
    ctx.window = ctx; vm.runInNewContext(js, ctx);
    return { ctx, els };
  }
  const later = () => new Promise((r) => setTimeout(r, 40));
  await t('page: print that opens its sheet: no line', async () => {
    const { ctx, els } = run({ print: (ls) => ls.beforeprint && ls.beforeprint() });
    assert.equal(ctx.czSave(), 'print'); await later(); assert.equal(els.czn.hidden, true);
  });
  await t('page: print that stays silent (an app\'s browser we don\'t know by name): the line, with a share button where files can be shared', async () => {
    const { ctx, els } = run({ print: () => {} });
    ctx.czSave(); await later(); assert.equal(els.czn.hidden, false); assert.equal(els.czs.hidden, false);
    ctx.czShare(); assert.equal(ctx.navigator.shared.length, 1, 'the share button gives the file');
  });
  await t('page: print silent and no sharing: the line alone', async () => {
    const { ctx, els } = run({ print: () => {}, share: false });
    ctx.czSave(); await later(); assert.equal(els.czn.hidden, false); assert.equal(els.czs.hidden, true);
  });
  await t('page: no print at all: the share sheet at once, or the line', async () => {
    const a = run({}); assert.equal(a.ctx.czSave(), 'share'); assert.equal(a.ctx.navigator.shared.length, 1);
    const b = run({ share: false }); b.ctx.czSave(); assert.equal(b.els.czn.hidden, false);
  });
  await t('the line and the share button are in the page\'s language, and hidden when printed', async () => {
    const en = S.documentHTML({ ...spec, lang: 'en' });
    assert.ok(page.includes(S.PAGE_HELP) && page.includes(S.SHARE_WORDS));
    assert.ok(!page.includes(S.SAVE_HELP), 'the page\'s own line: it has no link and no "להוריד את המפרט" button, so it sends the customer back to the app');
    assert.ok(/@media print\{[\s\S]*button\{display:none\}/.test(page) && /id="czn"[^>]*hidden/.test(page));
    assert.ok(en.includes('id="czn"'));
  });
  { // (25.12) the saved file reads as a company document: letterhead date, a line under the title, the three next steps, in its language
  const sp = { no: 'K-9', guests: 60, dateText: '21.1.2027', eventType: 'יום הולדת', madeAt: '2027-01-10T10:00:00', lines: [] };
  const he = S.documentHTML(sp), en = S.documentHTML({ ...sp, lang: 'en' });
  assert.ok(he.includes('הוכן בתאריך<bdi dir="ltr">10.1.2027</bdi>') && he.includes('<p class="sub" dir="auto">יום הולדת · <bdi>21.1.2027</bdi> · 60 אורחים</p>'));
  assert.equal((he.match(/<ol class="st">(.*?)<\/ol>/) || [, ''])[1].split('<li>').length - 1, 3);
  for (const x of S.DOC_STEPS) assert.ok(he.includes(x));
  // plural forms, the same as chat/lang.js ruG and arG (chat team on #767)
  const vm2 = require('vm'), fs2 = require('fs'), c2 = vm2.createContext({});
  for (const f of ['words', 'questions', 'lang']) vm2.runInContext(fs2.readFileSync(require('path').join(__dirname, '..', 'chat', f + '.js'), 'utf8'), c2);
  const ruG = vm2.runInContext('ruG', c2), arG = vm2.runInContext('arG', c2);
  for (const n of [1, 2, 3, 5, 10, 11, 21, 22, 25, 60, 101, 111, 112, 150]) { assert.equal(S.guestsIn(n, 'ru'), ruG(n), 'ru ' + n); assert.equal(S.guestsIn(n, 'ar'), arG(n), 'ar ' + n); }
  assert.equal(S.guestsIn(1, 'en'), '1 guest'); assert.equal(S.guestsIn(1, 'he'), 'אורח אחד');
  assert.ok(en.includes('60 guests') && /<html lang="en" dir="ltr">/.test(en), 'the guests in the page\'s language (the words go through the app\'s translator: tests/ui-lang.test.js)');
}
console.log('spec save: ' + n + ' tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
