// UX 14.12: the customer funnel. One event per visit per step, with the route (from=) only; the admin counts each step by route
// and the stats tab shows a drop-off line per step.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FUNNEL_ROUTES, FUNNEL_SIDE, FUNNEL_STEPS, funnelCounts, funnelEvent } from '../supabase/functions/admin/funnel.ts';
let n = 0; const t = async (name: string, f: () => void | Promise<void>) => { try { await f(); n++; } catch (e) { console.error('FAIL', name); throw e; } };
const html = readFileSync('index.html', 'utf8'), admin = readFileSync('admin.html', 'utf8');
const api = readFileSync('supabase/functions/api/index.ts', 'utf8'), adm = readFileSync('supabase/functions/admin/index.ts', 'utf8');
const line = (src: string, start: string) => { const l = src.split('\n').find((x) => x.trimStart().startsWith(start)); assert.ok(l, start); return l!; };

// the client's fstep, run with a fake session store and call()
function client(from: string | undefined, live = true) {
  const sent: { name: string; props: unknown }[] = [], m: Record<string, string> = {};
  const ss = { getItem: (k: string) => (k in m ? m[k] : null), setItem: (k: string, v: string) => { m[k] = String(v); } };
  const src = line(html, 'const FUNNEL=') + '\n' + line(html, 'function fstep(') + '\nreturn fstep;';
  const fstep = new Function('LIVE', 'FROM', 'sessionStorage', 'call', src)(live, { from }, ss, (a: string, b: { name: string; props: unknown }) => { assert.equal(a, 'event'); sent.push(b); return Promise.resolve(); });
  return { fstep, sent };
}

await t('each step is sent once per visit, with the route and nothing else', () => {
  const c = client('ad');
  c.fstep('open'); c.fstep('photo'); c.fstep('open'); c.fstep('photo'); c.fstep('list');
  assert.deepEqual(c.sent, [{ name: 'funnel_open', props: { from: 'ad' } }, { name: 'funnel_photo', props: { from: 'ad' } }, { name: 'funnel_list', props: { from: 'ad' } }]);
});
await t('no route on the link sends empty props; the demo sends nothing; unknown steps send nothing', () => {
  const c = client(undefined); c.fstep('sent'); c.fstep(''); c.fstep('checkout');
  assert.deepEqual(c.sent, [{ name: 'funnel_sent', props: {} }]);
  const d = client('site', false); d.fstep('open'); assert.equal(d.sent.length, 0);
});
await t('the app sends each step where the customer reaches it', () => {
  assert.match(html, /function openChat\(\.\.\.a\)\{typeof fstep==='function'&&fstep\('qs'\)/);
  assert.match(html, /if\(name==='chat_done'\)typeof fstep==='function'&&fstep\('qs_done'\)/);
  assert.match(html, /function needJoin\(next\)\{if\(signedUp\(\)\)\{typeof fstep==='function'&&fstep\('join'\)/, 'a customer already signed up counts as past sign-up');
  assert.match(html, /function afterJoin\(b\)\{typeof fstep==='function'&&fstep\('join'\)/);
  assert.ok(html.includes("fstep(s==='guests'?'photo':s==='result'?'list':s==='done'?'sent':'')"), 'go() marks photo, list and sent');
  assert.ok(html.includes("typeof fstep==='function'&&fstep('open')"), 'opening the app counts');
  const steps = JSON.parse(line(html, 'const FUNNEL=').replace(/^const FUNNEL=/, '').replace(/;$/, '').replace(/'/g, '"'));
  assert.deepEqual([...steps].sort(), [...FUNNEL_STEPS, ...FUNNEL_SIDE].sort(), 'the app and the admin know the same steps');
});
await t('the test site keeps its funnel apart', () => {
  assert.ok(api.includes('const stored = funnel ? N(name) : name;') && api.includes('name: stored'));
  // funnel rows keep no account (data minimisation): no whoIs call, user_id null
  assert.ok(api.includes('user_id: funnel ? null : await whoIs(b.ticket)'), 'funnel steps are stored without the user id');
  assert.equal(funnelEvent('open', true), 'funnel_open_next'); assert.equal(funnelEvent('open', false), 'funnel_open');
});
await t('the admin counts every step by route, and leaves the funnel out if any count fails', async () => {
  const asked: string[] = [];
  const f = await funnelCounts(async (ev, r) => { asked.push(ev + ':' + r); return ev.startsWith('funnel_open') ? 10 : 2; }, true);
  assert.equal(asked.length, (FUNNEL_STEPS.length + FUNNEL_SIDE.length) * FUNNEL_ROUTES.length);
  assert.ok(asked.every((a) => /_next:/.test(a)));
  assert.deepEqual(f!.open, { ad: 10, site: 10, rep: 10, none: 10 }); assert.equal(f!.sent.rep, 2);
  assert.equal(await funnelCounts(async (ev) => (ev === 'funnel_list' ? null : 1), false), null);
  assert.ok(adm.includes('select("id", { count: "exact", head: true }).eq("name", ev).gte("at", since)') && adm.includes('q.is("props->>from", null)'), 'head counts, no rows read');
  assert.ok(adm.includes('by_from: funnel'));
});
await t('the stats tab shows a drop-off line per step, split by route, and the old bars until counts start', () => {
  const fh = new Function(line(admin, 'const FSTEPS=') + line(admin, 'function funnelHtml') + ';return funnelHtml')();
  assert.equal(fh(null), ''); assert.equal(fh({ open: { ad: 0, site: 0, rep: 0, none: 0 } }), '');
  const z = { ad: 0, site: 0, rep: 0, none: 0 };
  const c = { open: { ...z, ad: 100, site: 50 }, join: { ...z, ad: 60, site: 40 }, photo: { ...z, ad: 40, site: 30 }, list: { ...z, ad: 30, site: 20 }, sent: { ...z, ad: 10, site: 8 }, qs: { ...z, ad: 20 }, qs_done: { ...z, ad: 15 } };
  const h = fh(c);
  assert.ok(h.includes('<span>בחרו תמונה של המקום</span>') && h.includes('<em>100</em>'));
  assert.ok(h.includes('33% מאלה שהגיעו לשלב הקודם לא המשיכו'), '150 → 100');
  assert.ok(h.includes('<span class="fr">מודעה 60 (40% נשרו)</span><span class="fr">האתר 40 (20% נשרו)</span>'), 'split by route, each route kept whole');
  assert.ok(!h.includes('נציג 0'), 'a route nobody came from stays out');
  assert.ok(h.includes('20 התחילו את השאלות, 15 סיימו אותן'));
  assert.ok(h.indexOf('נרשמו או כבר היו רשומים') < h.indexOf('בחרו תמונה של המקום'), 'sign-up comes before the photo, as customers walk since release 11');
  assert.deepEqual([...FUNNEL_STEPS], ['open', 'join', 'photo', 'list', 'sent']);
  const one = fh({ ...c, open: { ...z, ad: 100 }, join: { ...z, ad: 60 } });
  assert.ok(!one.includes('מודעה 60'), 'with one route there is nothing to split');
  assert.ok(admin.includes('${funnelHtml(s.by_from)||(top?`<h3 class="sh3">איפה נושרים בדרך</h3>'));
});
console.log(`${n} tests passed`);
