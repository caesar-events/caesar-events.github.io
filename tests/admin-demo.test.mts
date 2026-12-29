// The back office preview with made-up customers (admin/demo.js): only on a preview address with ?demo, never on the live site;
// nothing in it reaches a server, asks for a code, saves or sends.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
let n = 0; const t = async (name: string, f: () => unknown) => { try { await f(); n++; } catch (e) { console.log("FAIL " + name); throw e; } };
const page = readFileSync(new URL("../admin.html", import.meta.url), "utf8"), demo = readFileSync(new URL("../admin/demo.js", import.meta.url), "utf8");
await t("the page loads it only on a preview address with ?demo", () => {
  const m = page.match(/<script>\/\* pictures with made-up customers[\s\S]*?<\/script>/);
  assert.ok(m, "the loader"); const code = m![0].replace(/^<script>|<\/script>$/g, "");
  for (const [host, search, want] of [["caesar-events.github.io", "?demo", false], ["caesarevents.co.il", "?demo", false], ["raw.githack.com", "", false], ["raw.githack.com", "?demo", true], ["rawcdn.githack.com", "?demo", true], ["rawcdn.githack.com", "", false], ["localhost", "?x=1&demo", true], ["raw.githack.com.evil.example", "?demo", false]] as const) {
    let added = false; const ctx = { location: { hostname: host, search }, document: { createElement: () => ({}), head: { appendChild: () => { added = true; } } } };
    vm.runInNewContext(code, ctx); assert.equal(added, want, host + search);
  }
});
await t("every call is answered here; writes and files are refused with 'demo'; no real fetch", async () => {
  const seen: string[] = [];
  const win: Record<string, unknown> = { fetch: async (u: string) => { seen.push(String(u)); return new Response("{}"); } };
  const ctx: Record<string, unknown> = { window: win, Response, document: { readyState: "complete", getElementById: () => null }, localStorage: { getItem: () => "x", setItem() {} }, setTimeout, Intl, Date, JSON, Math, String, Promise };
  vm.runInNewContext(demo, ctx);
  const f = win.fetch as (u: string, o?: RequestInit) => Promise<Response>, A = "https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1/admin";
  const ask = async (action: string) => { const r = await f(A, { method: "POST", body: JSON.stringify({ action }) }); return { s: r.status, b: await r.json() }; };
  assert.equal((await ask("leads")).b.leads.length, 8);
  for (const a of ["leads_xlsx", "lead_xlsx", "leads_set", "lead_act", "catalog_save", "catalog_photo", "order_track", "order_status", "customer_forget", "product_delete"]) assert.deepEqual(await ask(a), { s: 400, b: { error: "demo" } }, a);
  assert.equal(win.CAESAR_DEMO, true); assert.deepEqual(seen, [], "no call left the page");
});
await t("made-up people only: example.com mails, and the card's call, WhatsApp and mail do nothing in the preview", () => {
  assert.ok(!/@(?!example\.com)[\w-]+\.[a-z]/i.test(demo.replace(/\/\/[^\n]*/g, "")), "a mail that isn't example.com");
  const leads = readFileSync(new URL("../admin/leads.js", import.meta.url), "utf8");
  assert.ok(leads.includes("const waOf=p=>{if(window.CAESAR_DEMO)return'';") && leads.includes("const telOf=p=>{if(window.CAESAR_DEMO)return'';"), "the call and WhatsApp links are empty in the preview, whoever draws them");
  assert.ok(leads.includes("if(window.CAESAR_DEMO){say(FILE_ERR.demo);return}"), "no log line from the preview");
});
console.log(`admin demo: ${n} checks passed`);
