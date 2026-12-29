// Run: node --experimental-strip-types --no-warnings tests/catalog-live.test.mts
// (29.12, release 17) The server's read of the back office's catalog file (supabase/functions/api/catalog-live.ts): base alone with
// no file, a broken one or a slow one; base plus the staff's changes otherwise, cached for a minute and read once for requests that
// come together; and the same list the page builds from the cleaned overlay the api hands it (code's condition 7).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { liveCatalog, CATALOG_SRC as C } from '../supabase/functions/api/catalog-live.ts';
const SITE = JSON.parse(fs.readFileSync('supabase/functions/api/engine/site.json', 'utf8'));
const FULL = JSON.parse(fs.readFileSync('engine/site-catalog.json', 'utf8')).items;
const ids = Object.keys(SITE), ch = FULL.find((i: any) => i.group === 'seating' && i.model).id, tb = FULL.find((i: any) => i.group === 'tables').id;
const pic = 'catalog/img/0a1b2c3d-1111-4222-8333-444455556666.webp';
const OV = { v: 4, hide: [ch, 'site-0000000'], edit: { [tb]: { name: 'שולחן בשם חדש', price: 9 } }, add: [{ id: 'c-0a1b2c3d', name: 'פינת קפה', group: 'service', img: pic, price_ils: 1 }, { id: 'c-1b2c3d4e', name: 'שרפרף', group: 'seating', img: pic }] };
let n = 0; const t = async (name: string, f: () => Promise<void> | void) => { await f(); n++; console.log('ok ' + name); };
let clock = 1_000_000; const now = () => clock;
await t('no file, a broken one, or a slow one: the base as it is', async () => {
  for (const read of [async () => null, async () => '{', async () => '"x"', async () => { throw new Error('down'); }, () => new Promise<string>(() => {})]) {
    const c = await liveCatalog(SITE, read as () => Promise<string | null>, { ms: 20, now }).get();
    assert.equal(c.v, 0); assert.equal(c.site, SITE); assert.equal(c.overlay, null);
  }
});
await t('a file: hidden, renamed and added pieces, each checked; prices never come in', async () => {
  const c = await liveCatalog(SITE, async () => JSON.stringify(OV), { now }).get();
  assert.equal(c.v, 4);
  assert.ok(!(ch in c.site), 'hidden'); assert.equal((c.site as any)[tb].n, 'שולחן בשם חדש');
  assert.ok('c-1b2c3d4e' in c.site && !('c-0a1b2c3d' in c.site), 'an added piece with a price field is refused');
  assert.equal(Object.keys(c.site).length, ids.length - 1 + 1);
  assert.ok(!/price/i.test(JSON.stringify(c)), 'no price anywhere in what the server holds or serves');
  assert.deepEqual(c.overlay!.hide, [ch]);
});
await t('read once a minute, once for requests that come together, and again after a save', async () => {
  let reads = 0; const L = liveCatalog(SITE, async () => { reads++; return JSON.stringify(OV); }, { now, ttl: 60_000 });
  await Promise.all([L.get(), L.get(), L.get()]); assert.equal(reads, 1);
  clock += 59_000; await L.get(); assert.equal(reads, 1);
  clock += 2_000; await L.get(); assert.equal(reads, 2);
  L.drop(); await L.get(); assert.equal(reads, 3);
});
await t('the page builds the same list from the cleaned overlay the api serves it', async () => {
  const c = await liveCatalog(SITE, async () => JSON.stringify(OV), { now }).get();
  const page = C.slim(C.merge(FULL, JSON.parse(JSON.stringify(c.overlay))).items);
  assert.equal(JSON.stringify(page), JSON.stringify(c.site));
});
await t('release 17: the app\'s own pieces come back named by the staff, the ones they took down listed, the rest as in the repo', async () => {
  const CAT = JSON.parse(fs.readFileSync(new URL('../engine/catalog.json', import.meta.url), 'utf8'));
  const RULES = JSON.parse(fs.readFileSync(new URL('../engine/rules.json', import.meta.url), 'utf8'));
  const opt = { now, app: CAT.items, appGuard: C.guard(RULES, CAT) };
  const c = await liveCatalog(SITE, async () => JSON.stringify({ v: 9, app: { counter: { name: 'קאונטר חדש', hide: true }, 'tb-oak': { hide: true } } }), opt).get();
  assert.equal(c.app!.counter.name, 'קאונטר חדש'); assert.deepEqual(c.appHide, ['counter'], 'the default table is never taken down');
  assert.deepEqual(c.overlay!.app, { counter: { name: 'קאונטר חדש', hide: true } });
  const none = await liveCatalog(SITE, async () => null, opt).get();
  assert.equal(none.app, undefined, 'no file: the repo catalog');
});
console.log(n + ' catalog-live tests passed');
