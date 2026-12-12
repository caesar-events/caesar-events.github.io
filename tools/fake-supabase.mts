// A fake Supabase for running the edge functions (supabase/functions/*/index.ts) in Node, used by the handler tests
// (tests/api-handler.test.mts, tests/visualize-handler.test.mts). Importing this file:
//   - swaps the jsr: imports for an empty module and a fake createClient(), so index.ts loads in Node;
//   - sets globalThis.__fakeSupabase to an in-memory database, storage and auth.admin with only what the functions use.
// The test reads and changes the data through `db` (db.tables.<name> is an array of rows) and calls resetDb() between checks.
// It lives in tools/ and not in tests/, because tools/test.sh runs every file in tests/ as a test.
import { register } from 'node:module';

// ---- swap the Deno-only imports for a fake Supabase client ----
const fakeClient = `export function createClient(){return globalThis.__fakeSupabase()}`;
const hooks = `
export async function resolve(spec, ctx, next) {
  if (spec === 'jsr:@supabase/functions-js/edge-runtime.d.ts') return { url: 'data:text/javascript,export{}', shortCircuit: true };
  if (spec.startsWith('jsr:@supabase/supabase-js')) return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(fakeClient)}), shortCircuit: true };
  return next(spec, ctx);
}`;
register('data:text/javascript,' + encodeURIComponent(hooks));

// ---- the in-memory database ----
export type Row = Record<string, any>;
export const db = {
  tables: {} as Record<string, Row[]>,
  users: [] as Row[],
  files: new Map<string, Uint8Array>(),
  failOn: {} as { table?: string; op?: string },
  keys: {} as Record<string, string>, // the unique column per table for insert/upsert (default id)
  serial: {} as Record<string, number>, // tables whose id is a growing number, like a bigint identity column: the last id given
};
// the next id of a serial table (for rows a test puts in by hand)
export const nextId = (table: string) => (db.serial[table] = (db.serial[table] || 0) + 1);
export function resetDb(tables: Record<string, Row[]> = {}) {
  db.tables = tables; db.users = []; db.files = new Map(); db.failOn = {};
  for (const k of Object.keys(db.serial)) db.serial[k] = 0;
}
export const uuid = () => crypto.randomUUID();
const field = (r: Row, k: string) => { const m = k.match(/^(\w+)->>(\w+)$/); return m ? (r[m[1]]?.[m[2]] == null ? undefined : String(r[m[1]][m[2]])) : r[k]; };
const likeRe = (p: string, flags = '') => new RegExp('^' + p.replace(/\\([\\%_])|([%_])|([.*+?^${}()|[\]])/g, (_, esc, w, sp) => esc ? '\\' + esc : w === '%' ? '.*' : w === '_' ? '.' : '\\' + sp) + '$', flags + 's');

function query(table: string) {
  const st: any = { op: 'select', filters: [] as ((r: Row) => boolean)[], limit: Infinity, order: null, count: false, head: false, single: '', ret: false, payload: null };
  const t = () => (db.tables[table] ||= []);
  const where = (f: (r: Row) => boolean) => { st.filters.push(f); return b; };
  const run = () => {
    if (db.failOn.table === table && (!db.failOn.op || db.failOn.op === st.op)) return { data: null, error: { message: 'boom' }, count: null };
    const now = new Date().toISOString();
    const match = (r: Row) => st.filters.every((f: any) => f(r));
    let rows: Row[] = [];
    if (st.op === 'insert' || st.op === 'upsert') {
      for (const p of [].concat(st.payload)) {
        const key = db.keys[table] || 'id';
        const had = t().find((r) => p[key] !== undefined && r[key] === p[key]);
        if (had && st.op === 'insert') return { data: null, error: { code: '23505', message: 'duplicate key' } };
        if (had) { Object.assign(had, p); rows.push(had); continue; }
        const r = { id: table in db.serial ? nextId(table) : uuid(), at: now, created_at: now, ...p };
        t().push(r); rows.push(r);
      }
    } else if (st.op === 'update') { rows = t().filter(match); for (const r of rows) Object.assign(r, st.payload); }
    else if (st.op === 'delete') { rows = t().filter(match); db.tables[table] = t().filter((r) => !match(r)); }
    else rows = t().filter(match);
    if (st.order) rows = [...rows].sort((a, c) => (a[st.order.col] < c[st.order.col] ? -1 : 1) * (st.order.asc ? 1 : -1));
    const all = rows.length;
    rows = rows.slice(0, Math.min(st.limit, 1000)); // like Supabase, at most 1000 rows come back
    const count = st.count ? (st.head ? all : rows.length) : null;
    const data = st.head ? null : rows.map((r) => ({ ...r }));
    if (st.single) {
      if (!data?.length) return st.single === 'maybe' ? { data: null, error: null } : { data: null, error: { message: 'no rows' } };
      return { data: data[0], error: null };
    }
    return { data: st.op === 'select' || st.ret ? data : null, error: null, count };
  };
  const b: any = {
    select(_c?: string, o?: { count?: string; head?: boolean }) { if (st.op === 'select') { st.count = !!o?.count; st.head = !!o?.head; } else st.ret = true; return b; },
    insert(p: any) { st.op = 'insert'; st.payload = p; return b; },
    upsert(p: any) { st.op = 'upsert'; st.payload = p; return b; },
    update(p: any) { st.op = 'update'; st.payload = p; return b; },
    delete() { st.op = 'delete'; return b; },
    eq: (k: string, v: any) => where((r) => String(field(r, k)) === String(v)),
    neq: (k: string, v: any) => where((r) => String(field(r, k)) !== String(v)),
    in: (k: string, v: any[]) => where((r) => v.map(String).includes(String(field(r, k)))),
    gte: (k: string, v: any) => where((r) => field(r, k) >= v),
    lt: (k: string, v: any) => where((r) => field(r, k) < v),
    lte: (k: string, v: any) => where((r) => field(r, k) <= v),
    like: (k: string, p: string) => where((r) => likeRe(p).test(String(field(r, k) ?? ''))),
    ilike: (k: string, p: string) => where((r) => likeRe(p, 'i').test(String(field(r, k) ?? ''))),
    not(k: string, op: string, v: any) {
      if (op === 'like') return where((r) => !likeRe(v).test(String(field(r, k) ?? '')));
      if (op === 'is') return where((r) => (field(r, k) ?? null) !== v);
      throw new Error('fake supabase: not(' + op + ') is not supported');
    },
    order(col: string, o?: { ascending?: boolean }) { st.order = { col, asc: o?.ascending !== false }; return b; },
    limit(n: number) { st.limit = n; return b; },
    single() { st.single = 'one'; return b; },
    maybeSingle() { st.single = 'maybe'; return b; },
    then(ok: any, bad: any) { return Promise.resolve().then(run).then(ok, bad); },
  };
  return b;
}
(globalThis as any).__fakeSupabase = () => ({
  from: query,
  storage: { from: (bucket: string) => ({
    upload: async (p: string, data: Uint8Array) => { db.files.set(bucket + '/' + p, data); return { data: { path: p }, error: null }; },
    download: async (p: string) => db.files.has(bucket + '/' + p) ? { data: new Blob([db.files.get(bucket + '/' + p)!]), error: null } : { data: null, error: { message: 'not found' } },
    createSignedUrl: async (p: string) => db.files.has(bucket + '/' + p) ? { data: { signedUrl: 'https://signed.example/' + p }, error: null } : { data: null, error: { message: 'not found' } },
  }) },
  auth: { admin: {
    createUser: async (o: Row) => { const u = { id: uuid(), email: o.email, user_metadata: o.user_metadata || {} }; db.users.push(u); return { data: { user: u }, error: null }; },
    getUserById: async (id: string) => { const u = db.users.find((x) => x.id === id); return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: 'no user' } }; },
    updateUserById: async (id: string, o: Row) => { const u = db.users.find((x) => x.id === id); if (u) Object.assign(u, o); return { data: { user: u }, error: null }; },
  } },
});
