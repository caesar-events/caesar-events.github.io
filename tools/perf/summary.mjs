// Prints a short reading of Lighthouse JSON reports: scores, load times, the heaviest files, and every failed accessibility
// check with the elements it named. Used by the speed workflow (.github/workflows/speed.yml); the log is the report.
// Run: node tools/perf/summary.mjs report1.json [report2.json ...]   Exit code 1 when a page falls under the floors below.
import { existsSync, readFileSync } from "node:fs";

// Floors the CI holds a page to (mobile, simulated slow 4G). Raise them as the pages get faster; never lower them quietly.
const FLOOR = { performance: 0.8, accessibility: 0.95 }; // 13.12.2026: home 95, admin and spec page 100; accessibility 100 on all three
let bad = false;
const kb = (b) => Math.round(b / 1024) + " KB";
const ms = (v) => (v >= 1000 ? (v / 1000).toFixed(1) + " s" : Math.round(v) + " ms");

for (const f of process.argv.slice(2)) {
  if (!existsSync(f)) { console.log(`\n=== ${f}: Lighthouse wrote no report`); bad = true; continue; }
  const r = JSON.parse(readFileSync(f, "utf8"));
  const a = r.audits, c = r.categories;
  const score = (k) => Math.round((c[k]?.score ?? 0) * 100);
  console.log(`\n=== ${r.finalDisplayedUrl || r.requestedUrl}`);
  if (r.runtimeError) console.log(`lighthouse error: ${r.runtimeError.code} ${r.runtimeError.message || ""}`);
  for (const k of ["first-contentful-paint", "largest-contentful-paint", "speed-index", "interactive", "total-blocking-time"]) if (a[k]?.errorMessage) console.log(`  ${k}: ${a[k].errorMessage.slice(0, 200)}`);
  for (const w of r.runWarnings || []) console.log(`  warning: ${String(w).slice(0, 200)}`);
  console.log(["performance", "accessibility", "best-practices", "seo"].map((k) => `${k} ${score(k)}`).join(" · "));
  console.log(["first-contentful-paint", "largest-contentful-paint", "total-blocking-time", "speed-index", "interactive"]
    .map((k) => `${k.replace(/-/g, " ")} ${ms(a[k]?.numericValue || 0)}`).join(" · ") + ` · CLS ${(a["cumulative-layout-shift"]?.numericValue || 0).toFixed(3)}`);
  const items = a["network-requests"]?.details?.items || [];
  console.log(`requests ${items.length} · transferred ${kb(items.reduce((s, i) => s + (i.transferSize || 0), 0))}`);
  console.log("heaviest:");
  for (const i of [...items].sort((x, y) => (y.transferSize || 0) - (x.transferSize || 0)).slice(0, 10))
    console.log(`  ${kb(i.transferSize || 0).padStart(7)}  ${i.resourceType || ""}  ${String(i.url).replace(/^https?:\/\/[^/]+/, "")}`);
  const opp = Object.values(a).filter((x) => x.details?.type === "opportunity" && (x.details.overallSavingsMs > 50 || x.details.overallSavingsBytes > 20000));
  if (opp.length) console.log("could save:");
  for (const o of opp) console.log(`  ${o.title}: ${ms(o.details.overallSavingsMs || 0)}, ${kb(o.details.overallSavingsBytes || 0)}`);
  const refs = c.accessibility?.auditRefs || [];
  const failed = refs.map((x) => a[x.id]).filter((x) => x && x.score !== null && x.score < 1);
  if (failed.length) console.log("accessibility checks that failed:");
  for (const x of failed) {
    console.log(`  - ${x.id}: ${x.title}`);
    for (const it of (x.details?.items || []).slice(0, 6)) console.log(`      ${(it.node?.snippet || it.node?.selector || "").slice(0, 160)}${it.node?.explanation ? "\n        " + it.node.explanation.split("\n").slice(0, 2).join(" ").slice(0, 200) : ""}`);
  }
  for (const k of Object.keys(FLOOR)) if (score(k) < FLOOR[k] * 100) { console.log(`FAIL ${k} ${score(k)} is under ${FLOOR[k] * 100}`); bad = true; }
}
process.exit(bad ? 1 : 0);
