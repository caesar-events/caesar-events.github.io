// Prints every file a function needs in its deploy: index.ts and all it imports with "./", followed to the end.
//   node tools/deploy-files.mjs api        (or advise, visualize, pano, admin, brief)
// A deploy that leaves one out fails to start, so the go-live runbook takes its file lists from here.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const fn = process.argv[2];
const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "supabase", "functions", fn || "");
if (!fn || !/^[a-z-]+$/.test(fn) || !existsSync(join(dir, "index.ts"))) {
  console.log("usage: node tools/deploy-files.mjs api|advise|visualize|pano|admin|brief"); process.exit(2);
}
const seen = new Set(), todo = ["index.ts"];
while (todo.length) {
  const f = todo.shift();
  if (seen.has(f)) continue;
  if (!existsSync(join(dir, f))) { console.log(`MISSING ${f} (imported but not in supabase/functions/${fn})`); process.exit(1); }
  seen.add(f);
  if (!/\.(ts|js|mjs)$/.test(f)) continue;
  const src = readFileSync(join(dir, f), "utf8");
  for (const m of src.matchAll(/\b(?:from|import)\s*\(?\s*["'](\.\.?\/[^"']+)["']/g)) {
    const p = normalize(join(dirname(f), m[1]));
    if (p.startsWith("..")) { console.log(`${f} imports ${m[1]}, outside the function folder: copy it in before deploying`); process.exit(1); }
    todo.push(p);
  }
}
console.log([...seen].sort((a, b) => (a === "index.ts" ? -1 : b === "index.ts" ? 1 : a.localeCompare(b))).join(" "));
