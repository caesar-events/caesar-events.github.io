// Run: node tests/e2e-bridge.test.mjs
// The bridge the browser check uses for its live send (tools/e2e/real-server.mts, called by tools/e2e/flow.mjs): with an
// order shaped like the app's, the real api takes it, the rep's mail and the customer's copy go out and the rep desk lists
// it with no problem reported; an order the api refuses comes back as a problem, never as a quiet pass.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
const day = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10);
const order = (o = {}) => ({ action: "order", session: "x", order: { guests: 31, area: "center", address: "הרצל 1, תל אביב", event_date: day, style: "יווני", layout: "rows", pay_method: "apple", engine: 1,
  engine_input: { guests: 31, event: { kind: "mitzvah", time: "evening", setting: "outdoor", layout: "rows", style: "יווני" }, table: "tb-oak", chair: "ch-louis", cloth: "style", tableware: "ask", off: [], want: [], mine: [] },
  lines: [{ id: "tb-oak", q: 4, origin: "auto" }, { id: "ch-louis", q: 31, origin: "auto" }], ...o } });
const bridge = (body) => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "tools/e2e/real-server.mts"], { input: JSON.stringify({ order: body, email: "test@example.com", phone: "0500000000" }), encoding: "utf8", timeout: 60000 });
  return JSON.parse(r.stdout.trim().split("\n").pop());
};
const good = bridge(order());
assert.deepEqual(good.problems, [], "an app-shaped order goes through: " + good.problems.join("; "));
assert.equal(good.status, 200); assert.match(good.body.no, /^K-/);
const bad = bridge(order({ event_date: "not a date" }));
assert.notEqual(bad.status, 200); assert.ok(bad.problems.some((p) => p.includes("refused")), "a refused order is reported");
console.log("e2e bridge: the real api takes an app-shaped order and the desk lists it; a refused order is reported");
