// A fake Supabase for running the edge functions (supabase/functions/*/index.ts) in Node, used by the handler tests
// (tests/api-handler, visualize-handler, advise-handler and admin-handler .test.mts). Importing this file:
//   - swaps the jsr: imports for an empty module and a fake createClient(), so index.ts loads in Node;
//   - sets globalThis.__fakeSupabase to an in-memory database, storage and auth.admin with only what the functions use.
// The test reads and changes the data through `db` (db.tables.<name> is an array of rows) and calls resetDb() between checks.
// It lives in tools/ and not in tests/, because tools/test.sh runs every file in tests/ as a test.
import { register } from 'node:module';

// ---- swap the Deno-only imports for a fake Supabase client ----
const fakeClient = `export function createClient(){return globalThis.__fakeSupabase()}`;
const hooks = `
export async function resolve(spec, ctx, next) {
  if (spec === 'jsr:@supabase/functions-js@2.120.0/edge-runtime.d.ts') return { url: 'data:text/javascript,export{}', shortCircuit: true };
  if (spec.startsWith('jsr:@supabase/supabase-js')) return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(fakeClient)}), shortCircuit: true };
  return next(spec, ctx);
}`;
register('data:text/javascript,' + encodeURIComponent(hooks));

// ---- the in-memory database ----
export type Row = Record<string, any>;
export const db = {
  tables: {} as Record<string, Row[]>,
  users: [] as Row[],
  rpcs: {} as Record<string, (args: Row) => unknown>, // database functions a test answers (db.rpc(name, args)); calls are kept in rpcCalls
  rpcCalls: [] as { name: string; args: Row }[],
  files: new Map<string, Uint8Array>(),
  signBatches: 0, // how many createSignedUrls requests were made (tests check that a list signs its pictures in one)
  fileAt: new Map<string, string>(), // upload time per stored file (bucket/path), for storage list()
  failOn: {} as { table?: string; op?: string },
  keys: {} as Record<string, string>, // the unique column per table for insert/upsert (default id)
  unique: {} as Record<string, (a: Row, b: Row) => boolean>, // a unique index a test turns on: true when two rows may not both be in the table (Postgres answers 23505)
  latency: 0, // ms each query waits before it runs, like a network round trip; lets tests send requests side by side
  serial: {} as Record<string, number>, // tables whose id is a growing number, like a bigint identity column: the last id given
  // foreign keys a test turns on, like the live database's: deleting a parent row (a table's row by id, or a sign-in user,
  // parent "users") removes the child rows (cascade) or is refused with 23503 while any remain (restrict)
  refs: [] as { table: string; col: string; parent: string; onDelete: 'cascade' | 'restrict' }[],
};
// a parent's rows are going: refuse (restrict) or remove the child rows (cascade). Returns the refusal, or null.
function dropChildren(parent: string, ids: string[]): { code: string; message: string } | null {
  const mine = db.refs.filter((r) => r.parent === parent), hit = (r: { table: string; col: string }) => (x: Row) => ids.includes(String(x[r.col]));
  for (const r of mine) if (r.onDelete === 'restrict' && (db.tables[r.table] || []).some(hit(r))) return { code: '23503', message: 'violates foreign key constraint on ' + r.table };
  for (const r of mine) if (r.onDelete === 'cascade' && db.tables[r.table]) {
    const gone = db.tables[r.table].filter(hit(r)).map((x) => String(x.id ?? x[r.col]));
    db.tables[r.table] = db.tables[r.table].filter((x) => !hit(r)(x));
    const deeper = dropChildren(r.table, gone); if (deeper) return deeper;
  }
  return null;
}
// the next id of a serial table (for rows a test puts in by hand)
export const nextId = (table: string) => (db.serial[table] = (db.serial[table] || 0) + 1);
export function resetDb(tables: Record<string, Row[]> = {}) {
  db.tables = tables; db.users = []; db.files = new Map(); db.fileAt = new Map(); db.failOn = {}; db.latency = 0; db.unique = {};
  for (const k of Object.keys(db.serial)) db.serial[k] = 0;
  db.rpcs = {}; db.rpcCalls = []; db.refs = [];
}
export const uuid = () => crypto.randomUUID();
let lastStamp = 0;
const stamp = () => { lastStamp = Math.max(Date.now(), lastStamp + 1); return new Date(lastStamp).toISOString(); };
const field = (r: Row, k: string) => { const m = k.match(/^(\w+)->>(\w+)$/); return m ? (r[m[1]]?.[m[2]] == null ? undefined : String(r[m[1]][m[2]])) : r[k]; };
const likeRe = (p: string, flags = '') => new RegExp('^' + p.replace(/\\([\\%_])|([%_])|([.*+?^${}()|[\]])/g, (_, esc, w, sp) => esc ? '\\' + esc : w === '%' ? '.*' : w === '_' ? '.' : '\\' + sp) + '$', flags + 's');

function query(table: string) {
  const st: any = { op: 'select', filters: [] as ((r: Row) => boolean)[], limit: Infinity, offset: 0, order: null, count: false, head: false, single: '', ret: false, payload: null };
  const t = () => (db.tables[table] ||= []);
  const where = (f: (r: Row) => boolean) => { st.filters.push(f); return b; };
  const run = () => {
    if (db.failOn.table === table && (!db.failOn.op || db.failOn.op === st.op)) return { data: null, error: { message: 'boom' }, count: null };
    const now = stamp(); // like now() in Postgres: microseconds apart, so two rows inserted together never share a time
    const match = (r: Row) => st.filters.every((f: any) => f(r));
    let rows: Row[] = [];
    if (st.op === 'insert' || st.op === 'upsert') {
      for (const p of [].concat(st.payload)) {
        const key = db.keys[table] || 'id';
        const had = t().find((r) => p[key] !== undefined && r[key] === p[key]);
        if (had && st.op === 'insert') return { data: null, error: { code: '23505', message: 'duplicate key' } };
        if (!had && db.unique[table] && t().some((r) => db.unique[table](r, p))) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
        if (had) { Object.assign(had, p); rows.push(had); continue; }
        const r = { id: table in db.serial ? nextId(table) : uuid(), at: now, created_at: now, ...p };
        t().push(r); rows.push(r);
      }
    } else if (st.op === 'update') { rows = t().filter(match); for (const r of rows) Object.assign(r, st.payload); }
    else if (st.op === 'delete') {
      rows = t().filter(match);
      const refused = dropChildren(table, rows.map((r) => String(r.id)));
      if (refused) return { data: null, error: refused, count: null };
      db.tables[table] = t().filter((r) => !match(r));
    }
    else rows = t().filter(match);
    if (st.order) rows = [...rows].sort((a, c) => (a[st.order.col] < c[st.order.col] ? -1 : 1) * (st.order.asc ? 1 : -1));
    const all = rows.length;
    rows = rows.slice(st.offset, st.offset + Math.min(st.limit, 1000)); // like Supabase, at most 1000 rows come back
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
    is: (k: string, v: any) => where((r) => (field(r, k) ?? null) === v),
    neq: (k: string, v: any) => where((r) => String(field(r, k)) !== String(v)),
    in: (k: string, v: any[]) => where((r) => v.map(String).includes(String(field(r, k)))),
    gte: (k: string, v: any) => where((r) => field(r, k) >= v),
    gt: (k: string, v: any) => where((r) => field(r, k) > v),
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
    range(from: number, to: number) { st.offset = from; st.limit = to - from + 1; return b; },
    single() { st.single = 'one'; return b; },
    maybeSingle() { st.single = 'maybe'; return b; },
    then(ok: any, bad: any) { return (db.latency ? new Promise((r) => setTimeout(r, db.latency)) : Promise.resolve()).then(run).then(ok, bad); },
  };
  return b;
}
(globalThis as any).__fakeSupabase = () => ({
  from: query,
  // a database function: answered by db.rpcs[name]; failOn.table 'rpc' or a missing answer is an error
  rpc: async (name: string, args: Row = {}) => {
    db.rpcCalls.push({ name, args });
    if (db.failOn.table === 'rpc' || !db.rpcs[name]) return { data: null, error: { message: 'boom' } };
    return { data: db.rpcs[name](args), error: null };
  },
  storage: { from: (bucket: string) => ({
    upload: async (p: string, data: Uint8Array) => { if (db.failOn.table === 'upload') return { data: null, error: { message: 'boom' } }; db.files.set(bucket + '/' + p, data); db.fileAt.set(bucket + '/' + p, new Date().toISOString()); return { data: { path: p }, error: null }; },
    // one level, like Supabase: files ({name, id, created_at}) and folders ({name, id: null}) right under the prefix, sorted by name
    list: async (prefix = '', o: { limit?: number; offset?: number } = {}) => {
      if (db.failOn.table === 'storage') return { data: null, error: { message: 'boom' } };
      const base = bucket + '/' + (prefix ? prefix.replace(/\/$/, '') + '/' : ''), seen = new Map<string, Row>();
      for (const k of db.files.keys()) {
        if (!k.startsWith(base)) continue;
        const rest = k.slice(base.length), i = rest.indexOf('/');
        if (i < 0) seen.set(rest, { name: rest, id: 'f-' + rest, created_at: db.fileAt.get(k) || new Date().toISOString() });
        else if (!seen.has(rest.slice(0, i))) seen.set(rest.slice(0, i), { name: rest.slice(0, i), id: null, created_at: null });
      }
      const all = [...seen.values()].sort((a, c) => (a.name < c.name ? -1 : 1)), from = o.offset || 0;
      return { data: all.slice(from, from + (o.limit ?? 100)), error: null };
    },
    remove: async (paths: string[]) => { for (const p of paths) { db.files.delete(bucket + '/' + p); db.fileAt.delete(bucket + '/' + p); } return { data: paths.map((name) => ({ name })), error: null }; },
    getPublicUrl: (p: string) => ({ data: { publicUrl: 'https://fake.supabase.co/storage/v1/object/public/' + bucket + '/' + p } }),
    download: async (p: string) => db.files.has(bucket + '/' + p) ? { data: new Blob([db.files.get(bucket + '/' + p)!]), error: null } : { data: null, error: { message: 'not found' } },
    createSignedUrl: async (p: string) => db.files.has(bucket + '/' + p) ? { data: { signedUrl: 'https://signed.example/' + p }, error: null } : { data: null, error: { message: 'not found' } },
    // one request for many paths, as storage-js: an entry for every path in order, an error on the ones with no file
    createSignedUrls: async (ps: string[]) => { db.signBatches++; return { data: ps.map((p) => db.files.has(bucket + '/' + p) ? { path: p, signedUrl: 'https://signed.example/' + p, error: null } : { path: p, signedUrl: null, error: 'Either the object does not exist or you do not have access to it' }), error: null }; },
  }) },
  auth: { admin: {
    createUser: async (o: Row) => { const u = { id: uuid(), email: o.email, user_metadata: o.user_metadata || {} }; db.users.push(u); return { data: { user: u }, error: null }; },
    getUserById: async (id: string) => { const u = db.users.find((x) => x.id === id); return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: 'no user' } }; },
    listUsers: async (o: { page?: number; perPage?: number } = {}) => { if (db.failOn.table === 'auth') return { data: null, error: { message: 'boom' } }; const per = o.perPage || 50, from = ((o.page || 1) - 1) * per; return { data: { users: db.users.slice(from, from + per).map((u) => ({ ...u })) }, error: null }; },
    deleteUser: async (id: string) => {
      const refused = dropChildren('users', [id]);
      if (refused) return { data: null, error: refused };
      db.users = db.users.filter((x) => x.id !== id); return { data: {}, error: null };
    },
    updateUserById: async (id: string, o: Row) => { const u = db.users.find((x) => x.id === id); if (u) Object.assign(u, o); return { data: { user: u }, error: null }; },
  } },
});
