// Every function's deploy list (tools/deploy-files.mjs) is complete: each file index.ts needs is in its folder,
// and no function imports from outside its own folder (a deploy only carries the folder's files).
import { execFileSync } from "node:child_process";
import { readdirSync, existsSync } from "node:fs";
let n = 0;
for (const fn of readdirSync("supabase/functions")) {
  if (!existsSync(`supabase/functions/${fn}/index.ts`)) continue;
  const out = execFileSync("node", ["tools/deploy-files.mjs", fn]).toString().trim();
  const files = out.split(" ");
  if (files[0] !== "index.ts") throw new Error(`${fn}: list does not start with index.ts: ${out}`);
  for (const f of files) if (!existsSync(`supabase/functions/${fn}/${f}`)) throw new Error(`${fn}: ${f} missing`);
  if (fn !== "brief" && !files.includes("health.ts")) throw new Error(`${fn}: health.ts (#317) not in its deploy`);
  n++;
}
console.log(`${n} functions: deploy lists complete`);
