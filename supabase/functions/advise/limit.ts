// Daily limits for the chat function, kept apart so they can be tested without a server.
// Every paid model call takes a slot FIRST: a pending row goes into `events`, then the rows of the last day up
// to its own (ids are given in order) are counted. Calls running side by side are ranked by their rows, so
// together they can never pass a limit, and the earliest ones get the slots that are left. A refused call removes its own row; a call that fails at
// the provider keeps its row, so failures and retries count too. The row is filled in at the end (settle).
// The test function (advise-next) writes its rows under other names (chat_turn_next, ...), so test runs never
// use up the live app's daily total.

export const PER_DAY = 30, TURNS_PER_DAY = 200, ALL_PER_DAY = 1500;
// Before sign-up (chat team, 28.12, code's caps in night-28-12/code/chat-before-signup.md): a visitor's typed answer can be
// read by the model with no ticket. Per visitor key (an HMAC of the caller's address, never the address) 40 a day, per
// conversation 10, all visitors together 600; all of it inside ALL_PER_DAY, so signed-up customers keep at least 900.
export const ANON_PER_VISITOR = 40, ANON_PER_SESSION = 10, ANON_ALL = 600;
export const LIMITS: Record<string, number> = { size: PER_DAY, chat_turn: TURNS_PER_DAY, advise: PER_DAY, chat_turn_anon: ANON_PER_VISITOR };
export const COUNTED = ["chat_turn", "size", "advise", "chat_turn_anon"]; // the whole app's daily total counts these together

// "advise-next" (the test function) logs under its own names; the live function under the plain ones.
export const namesFor = (path: string) => {
  const sfx = /\/advise-next(\/|$)/.test(path) ? "_next" : "";
  return (name: string) => name + sfx;
};

// Same check as api/verify.ts: compares in constant time.
export function same(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// The few things the limits need from the database (the real one is a thin wrapper over supabase-js).
export interface EventStore {
  insert(row: { session: string; user_id: string | null; name: string; source: string; props: Record<string, unknown> }): Promise<number | null>;
  remove(id: number): Promise<void>;
  update(id: number, props: Record<string, unknown>): Promise<void>;
  count(q: { user_id?: string; source?: string; session?: string; names: string[]; since: string; upTo: number }): Promise<number | null>; // rows with id <= upTo
}

export type Claim = { ok: true; id: number } | { ok: false; status: 429 | 503; paused?: true };

// allCap: the whole app's daily total, ALL_PER_DAY unless CHAT_PER_DAY lowers it (index.ts, capOf); 0 pauses the model: every
// call is refused before a row is written, and the chat goes on with its own fixed questions (chat/chat.js, "cap").
export function limiter(store: EventStore, who: { session: string; user_id: string; source: string }, N: (n: string) => string, now = () => Date.now(), allCap = ALL_PER_DAY) {
  return {
    async claim(name: string): Promise<Claim> {
      if (allCap <= 0) return { ok: false, status: 429, paused: true };
      const id = await store.insert({ ...who, name: N(name), props: { pending: true } });
      if (id === null) return { ok: false, status: 503 };
      const since = new Date(now() - 24 * 3600 * 1000).toISOString();
      const [mine, all] = await Promise.all([
        store.count({ user_id: who.user_id, names: [N(name)], since, upTo: id }),
        store.count({ names: COUNTED.map(N), since, upTo: id }),
      ]);
      if (mine === null || all === null || mine > (LIMITS[name] ?? PER_DAY) || all > Math.min(allCap, ALL_PER_DAY)) {
        await store.remove(id);
        return { ok: false, status: mine === null || all === null ? 503 : 429 };
      }
      return { ok: true, id };
    },
    settle: (id: number, props: Record<string, unknown>) => store.update(id, props),
  };
}

// The visitor's read turn before sign-up: one row with no user, counted by visitor key, by conversation, for all
// visitors, and in the whole app's total, side by side like limiter() above (parallel claims can't pass a cap).
export function anonLimiter(store: EventStore, who: { session: string; source: string }, N: (n: string) => string, now = () => Date.now(), allCap = ALL_PER_DAY) {
  return {
    async claim(): Promise<Claim> {
      if (allCap <= 0) return { ok: false, status: 429, paused: true };
      const name = N("chat_turn_anon");
      const id = await store.insert({ session: who.session, user_id: null, name, source: who.source, props: { pending: true } });
      if (id === null) return { ok: false, status: 503 };
      const since = new Date(now() - 24 * 3600 * 1000).toISOString();
      const [visitor, convo, anon, all] = await Promise.all([
        store.count({ source: who.source, names: [name], since, upTo: id }),
        store.count({ session: who.session, names: [name], since, upTo: id }),
        store.count({ names: [name], since, upTo: id }),
        store.count({ names: COUNTED.map(N), since, upTo: id }),
      ]);
      if (visitor === null || convo === null || anon === null || all === null) { await store.remove(id); return { ok: false, status: 503 }; }
      if (visitor > ANON_PER_VISITOR || convo > ANON_PER_SESSION || anon > ANON_ALL || all > Math.min(allCap, ALL_PER_DAY)) { await store.remove(id); return { ok: false, status: 429 }; }
      return { ok: true, id };
    },
    settle: (id: number, props: Record<string, unknown>) => store.update(id, props),
  };
}
