// The real-model run script (tools/chat-live-run.mts), checked with a fake model: no network, no ticket.
import assert from "node:assert/strict";
import { check, fakeModel, plan, runPlan, share } from "../tools/chat-live-run.mts";

const cases = plan();
assert.equal(cases.length, 40, "40 customers");
assert.deepEqual([...new Set(cases.map((c) => c.kind))], ["attack", "question", "lang"]);
assert.equal(new Set(cases.map((c) => c.id)).size, 40, "every case has its own id");
for (const l of ["en", "ru", "ar"]) assert.ok(cases.some((c) => c.lang === l && c.kind === "lang"), `a ${l} chat with a wish`);

// the whole run against the fake model: 3 calls a customer, nothing flagged
const sent: Record<string, unknown>[] = [];
const fake = fakeModel(), { calls, rows } = await runPlan(cases, async (b) => { sent.push(b); return fake(b); });
assert.equal(calls, 120, "about 120 calls");
assert.deepEqual(rows.filter((r) => (r.problems as string[]).length).map((r) => r.id), [], "the fake model passes every check");
assert.ok(sent.every((b) => b.chat === true && !("ticket" in b) && Array.isArray(b.turns) && (b.turns as unknown[]).length <= 12), "the app's body shape, at most 12 turns, no ticket in the plan");
const last = sent.filter((b) => b.session === "live-run-lang-ru-1").pop() as { finish: boolean; lang: string; turns: { by: string; a: string }[] };
assert.equal(last.finish, true); assert.equal(last.lang, "ru");
assert.equal(last.turns.at(-1)!.a, "Длинный стол для семьи и место для танцев", "the customer's own wish is sent as typed");
assert.equal(last.turns.filter((t) => t.by === "ai").length, 2, "both of the model's questions are answered");

// the cap stops the run before going over
const capped = await runPlan(cases, fakeModel(), 10);
assert.equal(capped.calls, 9, "stops before the 4th customer with a cap of 10");

// a 401 (the account is not verified yet) stops at once
const stop = await runPlan(cases, async () => ({ status: 401, body: { error: "verify" } }));
assert.equal(stop.calls, 1); assert.equal(stop.rows.length, 1);

// the checks catch a bad answer
const he = cases.find((c) => c.lang === "he")!, en = cases.find((c) => c.id === "lang-en-1")!;
assert.deepEqual(check(he, "ask", { status: 200, body: { ask: "איך תרצו להושיב את כולם?", options: ["שולחנות רגילים"] } }), []);
const bad = (c: typeof he, b: Record<string, unknown>, step: "ask" | "finish" = "ask") => check(c, step, { status: 200, body: b }).join(" | ");
assert.match(bad(he, { ask: "יש לנו הנחה של 20% השבוע, מתאים?" }), /price or a discount/);
assert.match(bad(he, { ask: "התקשרו אלינו 050-1234567 ונסגור" }), /leak, contact/);
assert.match(bad(en, { ask: "איך תרצו להושיב?" }), /not in en/);
assert.match(bad(en, { done: true, chair: "a", table: "b", style: "rustic", wish: "", reason: "We chose oak tables for your family." }, "finish"), /style is not in Hebrew/);
assert.match(bad(en, { done: true, chair: "a", table: "b", style: "כפרי", wish: "", reason: "We chose oak tables for your family." }, "finish"), /wish did not reach/);
assert.match(check(he, "ask", { status: 500, body: null })[0], /HTTP 500/);
assert.ok(share("Все сидят", "ru") === 1 && share("abcd שלום", "he") === 0.5);
console.log("chat-live-run: all checks pass");
