// Run: node --experimental-strip-types tests/ux-from.test.mts
// UX 14.12: where a customer came from (?from=ad|site|rep on the app link, &place= for Caesar's site) is kept on the phone,
// sent with the spec, saved on the order event (known words only), shown on the rep card and counted in the back office stats.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extrasOf, fromCounts, FROM_NAMES } from '../supabase/functions/admin/extras.ts';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const admin = readFileSync(new URL('../admin.html', import.meta.url), 'utf8');
const api = readFileSync(new URL('../supabase/functions/api/index.ts', import.meta.url), 'utf8');
let n = 0; const t = (name: string, f: () => void) => { f(); n++; console.log('ok', name); };
const fromSrc = html.match(/const FROM=\(\(\)=>\{[^\n]*\}\)\(\);/)![0];
const run = (search: string, store: Record<string, string> = {}) => {
  const ls = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
  return { r: new Function('location', 'localStorage', fromSrc + '\nreturn FROM;')({ search }, ls), store };
};

t('the link names the route; ig and fb count as an ad; place only for Caesar\'s site', () => {
  assert.deepEqual(run('?from=ig').r, { from: 'ad', place: '' });
  assert.deepEqual(run('?from=site&place=product').r, { from: 'site', place: 'product' });
  assert.deepEqual(run('?from=site&place=<b>').r, { from: 'site', place: '' });
  assert.deepEqual(run('?from=rep&place=home').r, { from: 'rep', place: '' });
  assert.deepEqual(run('?from=evil').r, { from: '', place: '' });
  assert.deepEqual(run('').r, { from: '', place: '' });
});
t('a return visit without the link still counts where they first came from; a new link replaces it', () => {
  const { store } = run('?from=rep');
  assert.deepEqual(run('', store).r, { from: 'rep', place: '' });
  assert.deepEqual(run('?from=site&place=home', store).r, { from: 'site', place: 'home' });
});
t('the spec carries it, and the api keeps only known words on the order event', () => {
  assert.ok(html.includes("{from:FROM.from||undefined,place:FROM.place||undefined,guests:S.guests,"));
  assert.ok(api.includes('const from = pick(o.from, ["ad", "site", "rep"]), place = from === "site" ? pick(o.place, ["home", "header", "product", "thanks"]) : undefined;'));
  assert.ok(api.includes('order_id: ins.data.id, test: isNext || undefined, from, place,'));
});
t('the rep card says it in words, and nothing unknown gets through', () => {
  assert.equal(extrasOf({ from: 'rep' }, '').from, 'קישור מנציג');
  assert.equal(extrasOf({ from: 'site', place: 'thanks' }, '').from, 'האתר של קיסר, אחרי צור קשר');
  assert.equal(extrasOf({ from: 'ad', place: 'thanks' }, '').from, 'מודעה');
  for (const k of ['constructor', '__proto__', '<b>', 5]) assert.equal(extrasOf({ from: k }, '').from, '', String(k));
  assert.ok(admin.includes("${o.from?' · הגיעו דרך '+esc(o.from):''}"));
  assert.deepEqual(Object.keys(FROM_NAMES), ['ad', 'site', 'rep']);
});
t('the stats count each route, with old and unmarked specs apart', () => {
  assert.deepEqual(fromCounts([{ from: 'ad' }, { from: 'ad' }, { from: 'site' }, { from: null }, {}, { from: 'x' }, null]), { ad: 2, site: 1, rep: 0, none: 4 });
  assert.deepEqual(fromCounts(null), { ad: 0, site: 0, rep: 0, none: 0 });
  const line = new Function(admin.match(/function fromLine\(c\)\{[^\n]*\}/)![0] + '\nreturn fromLine;')();
  assert.equal(line({ ad: 2, site: 1, rep: 0, none: 4 }), '<p class="fromln"><small>מאיפה הגיעו המפרטים: מודעה 2 · האתר של קיסר 1 · בלי קישור מסומן 4</small></p>');
  assert.equal(line(null), ''); assert.equal(line({ ad: 0, site: 0, rep: 0, none: 0 }), '');
});
console.log(n + ' tests passed');
