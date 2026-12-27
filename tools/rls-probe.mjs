// Run: node tools/rls-probe.mjs   (in GitHub CI: the sandbox can't reach supabase.co)
// Proves what the public key can and can't do in the database the app shares with the old site. It uses the same
// publishable key that index.html carries, so it sees exactly what anyone on the internet sees.
// - every table without a public reading rule refuses to be read, or gives back nothing
// - every table refuses an insert, a change and a delete. These write tries can't change a row even if a rule were
//   wrong: the insert sends an empty list and the change and delete pick a key no row has
// - the back office's database functions refuse the public key; the private picture buckets list nothing
// - the product list shows active products only
// Not called on purpose: brief_patch and brief_keep, which write when they run (they are refused by the same grant
// check as admin_stats, which is called).
const SB = 'https://kizbawgcjjyhyvwvudgg.supabase.co';
const KEY = 'sb_publishable_194S1a54eAtumboQ1UBBrA_k11UDLzD'; // public, the same as in index.html
const H = { apikey: KEY, 'content-type': 'application/json' };
const NONE = { uuid: '00000000-0000-0000-0000-000000000000', bigint: '-1', text: '__rls_probe_no_such_row__' };
// table, its key column and type, and what a public read may give: 'refused' (no grant) or 'empty' (grant, no rows)
const TABLES = [
  ['admins', 'user_id', 'uuid', 'empty'], ['orders', 'id', 'uuid', 'empty'], ['profiles', 'id', 'uuid', 'empty'],
  ['events', 'id', 'bigint', 'refused'], ['brief', 'key_hash', 'text', 'refused'], ['brief_log', 'id', 'bigint', 'refused'],
  ['email_codes', 'email', 'text', 'refused'], ['spec_deliveries', 'id', 'bigint', 'refused'], ['visualizations', 'id', 'bigint', 'refused'],
  ['products', 'id', 'text', 'products'],
  ['order_followups', 'order_id', 'uuid', 'refused', 'later'], // made at go-live (runbook step 5b): until then the table isn't there (404)
  ['deletion_log', 'id', 'bigint', 'refused', 'later'], // made at go-live, before the admin function that writes it (BACKUP.md)
  ['spec_resends', 'order_id', 'uuid', 'refused', 'later'], // the send-again claim (20261214_spec_resends.sql), made on Noam's yes
];
const denied = (s) => s === 401 || s === 403;
async function call(method, path, body) {
  try {
    const r = await fetch(SB + path, { method, headers: H, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* not JSON */ }
    return { s: r.status, j };
  } catch (e) { return { s: 0, j: { error: String(e).slice(0, 80) } }; }
}
const checks = [];
// Tables whose key is an identity column: a change that sets the key is turned down for that reason (428C9) before
// permissions are looked at, so the change sets a plain time column on no row instead.
const SET = { events: 'at', brief_log: 'at', spec_deliveries: 'at', visualizations: 'at', deletion_log: 'at' }; // deletion_log too (26.12: its refused change read 428C9, the identity rule, not the permission)
for (const [t, k, type, read, later] of TABLES) {
  const gone = (ok) => (r) => ok(r) || (!!later && r.s === 404);
  const none = `${k}=eq.${encodeURIComponent(NONE[type])}`;
  checks.push([`${t}: a public read ${read === 'refused' ? 'is refused' : read === 'empty' ? 'gives nothing back' : 'shows active products only'}`,
    read === 'products' ? () => call('GET', `/rest/v1/products?select=id&active=eq.false&limit=5`) : () => call('GET', `/rest/v1/${t}?select=*&limit=1`),
    gone((r) => read === 'refused' ? denied(r.s) : r.s === 200 && Array.isArray(r.j) && r.j.length === 0)]);
  checks.push([`${t}: a public insert is refused`, () => call('POST', `/rest/v1/${t}`, []), gone((r) => denied(r.s))]);
  checks.push([`${t}: a public change is refused`, () => call('PATCH', `/rest/v1/${t}?${none}`, SET[t] ? { [SET[t]]: '2000-01-01T00:00:00Z' } : { [k]: NONE[type] }), gone((r) => denied(r.s))]);
  checks.push([`${t}: a public delete is refused`, () => call('DELETE', `/rest/v1/${t}?${none}`), gone((r) => denied(r.s))]);
}
checks.push(['products: the public list still loads', () => call('GET', '/rest/v1/products?select=id&limit=1'), (r) => r.s === 200 && Array.isArray(r.j) && r.j.length === 1]);
// The price column is closed to the public key by 20261224_products_no_public_price.sql, run on launch day after the
// site step (the old site still reads it). Until then this line reports "not yet" and is not counted as a failure.
checks.push(['products: the price column is refused (after 20261224 runs)', () => call('GET', '/rest/v1/products?select=price_ils&limit=1'), (r) => denied(r.s) || (r.s === 200 && Array.isArray(r.j) && r.j.length > 0 && 'price_ils' in r.j[0] && (console.log('     not yet: 20261224_products_no_public_price.sql has not run'), true))]);
checks.push(['admin_stats refuses the public key', () => call('POST', '/rest/v1/rpc/admin_stats', { days: 1 }), (r) => denied(r.s) || r.s === 404]);
checks.push(['admin_costs refuses the public key', () => call('POST', '/rest/v1/rpc/admin_costs', { days: 1, image_ils: 0, chat_ils: 0 }), (r) => denied(r.s) || r.s === 404]);
for (const b of ['viz', 'brief']) {
  checks.push([`storage ${b}: the public key lists nothing`, () => call('POST', `/storage/v1/object/list/${b}`, { prefix: '', limit: 5 }), (r) => (r.s === 200 && Array.isArray(r.j) && r.j.length === 0) || r.s === 400 || denied(r.s) || r.s === 404]);
  checks.push([`storage ${b}: no public address`, () => call('GET', `/storage/v1/object/public/${b}/__rls_probe__.jpg`), (r) => r.s !== 200]);
}
let bad = 0;
for (const [what, run, ok] of checks) {
  const r = await run();
  const pass = ok(r);
  if (!pass) bad++;
  console.log((pass ? 'ok   ' : 'FAIL ') + what + ' (' + r.s + (r.j && !Array.isArray(r.j) && (r.j.code || r.j.error) ? ' ' + (r.j.code || r.j.error) : Array.isArray(r.j) ? ' rows ' + r.j.length : '') + ')');
}
// Sign-up through Supabase's own sign-in service: neither the old site nor the app uses it (the app makes its customers
// with the server key), so an open sign-up only lets strangers make empty accounts and have confirmation mails sent.
// Shown here, not counted, until it is switched off on the live project (go-live runbook, step 0).
const st = await call('GET', '/auth/v1/settings');
if (st.s === 200 && st.j) console.log('note public sign-up is ' + (st.j.disable_signup ? 'off' : 'ON (switch off: runbook step 0)') + '; mail sign-in ' + (st.j.external?.email ? 'on' : 'off'));
console.log(bad ? bad + ' database check(s) failed' : 'all ' + checks.length + ' database checks held');
process.exitCode = bad ? 1 : 0;
