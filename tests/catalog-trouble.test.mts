// Run: node --experimental-strip-types --no-warnings tests/catalog-trouble.test.mts
// (29.12, release 17, coordinator) The staff file under trouble: missing, broken, half-written, the wrong shape, too big, slow or
// failing, on the first read and after a good one. Whatever happens the customer gets a full list: the repo's 972 pieces, or the last
// list that was read well (so a piece the staff took down doesn't come back for a minute). Each trouble but "no file" leaves a warning
// in the log. The page (ui/catalog.js siteFill) does the same when the api's answer fails or is late. Two staff saving at once is the
// back office's version check (spec's catalog/v/<n>.json, upsert off → 409 "stale"), tested in tests/admin-catalog.test.mts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { liveCatalog, catalogRead, CATALOG_SRC as C } from '../supabase/functions/api/catalog-live.ts';
const SITE = JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json', 'utf8'));
const FULL = JSON.parse(fs.readFileSync('engine/site-catalog.json', 'utf8')).items;
const ids = Object.keys(SITE), hid = ids[3];
const GOOD = JSON.stringify({ v: 7, hide: [hid], edit: { [ids[5]]: { name: 'שם מהצוות' } }, add: [] });
let n = 0; const t = async (name: string, f: () => Promise<void> | void) => { await f(); n++; console.log('ok ' + name); };
let clock = 1_000_000; const now = () => clock;
const warns: string[] = []; const warn0 = console.warn; console.warn = (...a: unknown[]) => { warns.push(a.map(String).join(' ')); };
const TROUBLE: [string, () => Promise<string | null>][] = [
  ['broken', async () => '{"v": 8, "hide": ['],
  ['half-written', async () => GOOD.slice(0, Math.floor(GOOD.length / 2))],
  ['the wrong shape', async () => '[1,2,3]'],
  ['a string', async () => '"live"'],
  ['too big', async () => '{"v":9,"pad":"' + 'x'.repeat(2_100_000) + '"}'],
  ['failing', async () => { throw new Error('storage 500'); }],
  ['slow', () => new Promise<string>(() => {})],
];

await t('first read, any trouble: the full repo list, and a warning for each but "no file"', async () => {
  for (const [what, read] of TROUBLE) {
    warns.length = 0;
    const c = await liveCatalog(SITE, read, { ms: 20, now }).get();
    assert.equal(c.v, 0, what); assert.equal(Object.keys(c.site).length, ids.length, what + ': every piece'); assert.equal(c.overlay, null, what);
    assert.ok(warns.length >= 1, what + ' leaves a warning');
  }
  warns.length = 0;
  const none = await liveCatalog(SITE, async () => null, { ms: 20, now }).get();
  assert.equal(Object.keys(none.site).length, ids.length); assert.equal(warns.length, 0, 'no file is the normal case: quiet');
});
await t('after a good read, trouble keeps the last good list a minute at a time; no file at all goes back to the repo list', async () => {
  for (const [what, bad] of TROUBLE) {
    let read: () => Promise<string | null> = async () => GOOD;
    const L = liveCatalog(SITE, () => read(), { ms: 20, ttl: 60_000, now });
    const a = await L.get(); assert.equal(a.v, 7); assert.ok(!(hid in a.site));
    read = bad; clock += 61_000;
    const b = await L.get();
    assert.equal(b.v, 7, what); assert.ok(!(hid in b.site), what + ': the hidden piece stays hidden'); assert.equal((b.site as any)[ids[5]].n, 'שם מהצוות');
    assert.equal(Object.keys(b.site).length, ids.length - 1);
    read = async () => GOOD; clock += 61_000; assert.equal((await L.get()).v, 7, 'and the next good read is taken');
  }
  let read: () => Promise<string | null> = async () => GOOD;
  const L = liveCatalog(SITE, () => read(), { ms: 20, ttl: 60_000, now });
  await L.get(); read = async () => null; L.drop();
  const back = await L.get(); assert.equal(back.v, 0); assert.ok(hid in back.site, 'the staff went back to the repo list');
});
await t('pieces in the file that fail their check are left out one by one; the rest of the file still counts', async () => {
  const c = await liveCatalog(SITE, async () => JSON.stringify({ v: 3, hide: [hid, 'nope', 5], edit: { nope: {}, [ids[5]]: { name: '' } }, add: 'x' }), { now }).get();
  assert.equal(c.v, 3); assert.ok(!(hid in c.site)); assert.equal((c.site as any)[ids[5]].n, SITE[ids[5]].n, 'an empty name is refused, the old one stays');
  assert.equal(Object.keys(c.site).length, ids.length - 1);
});
await t('storage itself: no file is "no file"; a 500, a timeout or any other storage error is trouble, and keeps the last good list', async () => {
  const file = (txt: string) => async () => ({ data: { text: async () => txt }, error: null });
  const err = (e: unknown) => async () => ({ data: null, error: e });
  assert.equal(await catalogRead(file(GOOD), 'catalog/live.json'), GOOD);
  for (const nf of [{ message: 'Object not found', statusCode: '404' }, { message: 'not_found' }, { status: 404, message: '' }]) assert.equal(await catalogRead(err(nf), 'x'), null);
  for (const bad of [{ message: 'Internal Server Error', statusCode: '500' }, { message: 'fetch failed' }, { message: 'timeout', status: 504 }]) await assert.rejects(catalogRead(err(bad), 'x'), /storage:/);
  let dl: () => Promise<any> = file(GOOD);
  const L = liveCatalog(SITE, () => catalogRead(() => dl(), 'catalog/live.json'), { ms: 50, ttl: 60_000, now });
  assert.equal((await L.get()).v, 7);
  dl = err({ message: 'Internal Server Error', statusCode: '500' }); clock += 61_000;
  const b = await L.get(); assert.equal(b.v, 7, 'a 500 after a good read keeps it'); assert.ok(!(hid in b.site), 'the taken-down piece stays down');
  dl = err({ message: 'Object not found', statusCode: '404' }); clock += 61_000;
  assert.ok(hid in (await L.get()).site, 'the file is gone: the repo list');
});
console.warn = warn0;

await t('the page: when the api fails, is late or answers nonsense, the list is the full repo list', async () => {
  const U = fs.readFileSync('ui/catalog.js', 'utf8');
  const pick = (re: RegExp) => { const m = re.exec(U); assert.ok(m, String(re)); return m[0]; };
  const code = [pick(/^const siteNm=[^\n]*/m), pick(/^const siteTidy=[^\n]*/m), pick(/^const siteView=(?:[^\n]*\n){1,12}?  return null\};/m), pick(/^const sImg=[^\n]*/m),
    pick(/^function siteFill\(\)\{[^\n]*\n(?:[^\n]*\n){1,12}?[^\n]*keep\(\)\}\)\}/m)].join('\n');
  const run = async (call: (a: string, b: unknown, s: AbortSignal) => Promise<unknown>) => {
    const P: Record<string, any> = {};
    const ctx: any = { P, S: { scr: 'photo', add: {}, pick: {} }, LIVE: true, call, window: { CaesarCatalog: C }, engCat: () => ({}), keep: () => {},
      fetch: async () => ({ ok: true, json: async () => ({ items: FULL }) }) };
    vm.createContext(ctx);
    vm.runInContext('var ADDS=[],SITE_TB=[],SITE_CH=[],CAT_GONE=[],SITE_RN=new Set();\n' + code + '\nglobalThis.go=siteFill;', ctx);
    await ctx.go();
    return Object.keys(P).filter((k) => /^site-/.test(k)).length;
  };
  const plain = await run(async () => ({ ok: true, d: { ok: true, v: 0, overlay: null } }));
  assert.ok(plain > 800, 'today\'s list: ' + plain);
  const shown = FULL.map((i: any) => i.id).find((id: string) => true);
  const one = await run(async () => ({ ok: true, d: { ok: true, v: 2, overlay: { v: 2, hide: [shown], edit: {}, add: [] } } }));
  assert.ok(one <= plain, 'the harness reads a real overlay (a hidden piece is not added back)');
  for (const [what, call] of [
    ['fails', async () => { throw new Error('offline'); }],
    ['answers an error', async () => ({ ok: false, status: 500, d: { error: 'server' } })],
    ['answers nonsense', async () => ({ ok: true, d: { ok: true, overlay: 'x' } })],
    ['is late', (_a: string, _b: unknown, s: AbortSignal) => new Promise((_ok, bad) => s.addEventListener('abort', () => bad(new Error('aborted'))))],
  ] as [string, any][]) assert.equal(await run(call), plain, 'the api ' + what);
});
console.log(n + ' catalog-trouble tests passed');
