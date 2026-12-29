// The back office loads several classic scripts into one page. A name declared at the top of two of them with const or let
// (29.12: thumbOf in leads.js and catalog.js) is a SyntaxError that stops the second script whole, and the page then stays
// on "טוענים…" with no word. Compiling them together, in the page's order, finds that before a browser does.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const html = readFileSync("admin.html", "utf8");
const parts: { name: string; code: string }[] = [];
for (const m of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
  const src = /\bsrc="([^"]+)"/.exec(m[1] || "");
  if (src) { if (!/^https?:/.test(src[1])) parts.push({ name: src[1], code: readFileSync(src[1], "utf8") }); }
  else parts.push({ name: "admin.html inline", code: m[2] });
}
// the scripts a tab loads when it first opens (admin.html NEED) join the same page, after the page's own
const need = /const NEED=(\{[^;]*?\}),LOADED/.exec(html);
assert.ok(need, "the tab scripts list");
for (const src of [...new Set([...need![1].matchAll(/'([^']+\.js)'/g)].map((m) => m[1]))]) parts.push({ name: src, code: readFileSync(src, "utf8") });
assert.ok(parts.length >= 6, "the page's scripts were found");
assert.ok(!/<script src="admin\/(leads|catalog)\.js"/.test(html), "the tab scripts are not on the sign-in screen's download");
let n = 0;
for (const p of parts) { new vm.Script(p.code, { filename: p.name }); n++; } // each compiles on its own
const seen = new Map<string, string>();
for (const p of parts) {
  // the top-level names each script declares: compiling each one alone after a declaration of every earlier name finds a clash
  const tops = [...p.code.matchAll(/^(?:const|let|class)\s+([A-Za-z_$][\w$]*)/gm)].map((m) => m[1])
    .concat([...p.code.matchAll(/^const\s+[^;\n]*?,\s*([A-Za-z_$][\w$]*)\s*=/gm)].map((m) => m[1]));
  for (const t of tops) { assert.ok(!seen.has(t) || seen.get(t) === p.name, `${t} is declared at the top of both ${seen.get(t)} and ${p.name}`); seen.set(t, p.name); }
}
// and all of them as one program, the way the page's one global scope sees them
assert.doesNotThrow(() => new vm.Script(parts.map((p) => p.code).join("\n;\n"), { filename: "admin page" }), "the page's scripts together");
n++;
console.log(`admin scripts together: ${n} checks passed`);

// a tab whose script failed, or whose answer never comes, shows the problem box with "לנסות שוב", never "טוענים…" for good
{
  const src = html.match(/let ROLE[^\n]*\nfunction show\(id,btn\)\{[\s\S]*?\n(?=const LD=)/);
  assert.ok(src, "show() found");
  const el = () => ({ hidden: true, innerHTML: "", setAttribute() {}, removeAttribute() {}, querySelector: () => null });
  const els: Record<string, ReturnType<typeof el>> = { leads: el(), stats: el(), orders: el(), catalog: el(), costs: el() };
  const boxes: unknown[] = [];
  // a tab script that fails to download (catalog's, here) fires its error, as a browser does
  const ctx: Record<string, unknown> = { $: (k: string) => els[k], document: { querySelectorAll: () => [], createElement: () => ({}), head: { appendChild: (x: { src: string; onload: () => void; onerror: () => void }) => setTimeout(() => (/catalog/.test(x.src) ? x.onerror() : x.onload()), 1) } }, say() {}, LD: "<div class=\"ld\"></div>", SHOW_COSTS: true,
    failBox: (_id: string, e: unknown) => { boxes.push(e); return "box"; }, setTimeout, clearTimeout, loadLeads: () => new Promise(() => {}) };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(src![0].replace("function show", "globalThis.show=function").replace("LOAD_MS=20000", "LOAD_MS=30"), ctx);
  (ctx.show as (id: string, b: null) => void)("catalog", null); // loadItems never defined: the script that has it failed
  (ctx.show as (id: string, b: null) => void)("leads", null);   // an answer that never comes
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(els.catalog.innerHTML, "box"); assert.equal(els.leads.innerHTML, "box");
  assert.ok((boxes[0] as { page?: boolean }).page && (boxes[1] as { slow?: boolean }).slow);
  const ft = html.match(/const failText=e=>e\.page\?'([^']+)':e\.slow\?'([^']+)'/);
  assert.ok(ft && /מחדש/.test(ft[1]) && ft[2], "both say what's wrong");
  assert.match(html, /e\.page\?'location\.reload\(\)'/, "a part that didn't load is tried again with the whole page");
  console.log("admin scripts together: a stuck tab says so (3 checks)");
}
