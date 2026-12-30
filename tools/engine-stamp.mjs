// The engine's stamp: a short fingerprint of engine/engine.js, rules.json and catalog.json, so anyone can tell which
// engine a deployed api function runs without reading its files (api-next drifted behind integration on 13.12).
//   node tools/engine-stamp.mjs [dir]          prints the stamp of dir (default engine/)
//   node tools/engine-stamp.mjs --write        writes supabase/functions/api/engine/stamp.ts (tools/sync-engine.sh runs this)
// The api's plain GET answers it as "engine"; tools/engine-drift.mjs compares that with this checkout.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const FILES = ["engine.js", "rules.json", "catalog.json", "catalog-source.js"]; // (29.12) the shared catalog loader too, so a change to it shows on GET

export function stampOf(dir = path.join(ROOT, "engine")) {
  const h = createHash("sha256");
  for (const f of FILES) h.update(f + "\n").update(createHash("sha256").update(fs.readFileSync(path.join(dir, f))).digest("hex") + "\n");
  return h.digest("hex").slice(0, 12);
}

export const STAMP_FILE = path.join(ROOT, "supabase/functions/api/engine/stamp.ts");
export const stampSource = (s) => `// Written by tools/engine-stamp.mjs (run tools/sync-engine.sh): the fingerprint of engine.js, rules.json and catalog.json\n// in this folder. tests/engine-stamp.test.mjs checks it; the api's plain GET answers it as "engine".\nexport const ENGINE_STAMP = "${s}";\n`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === "--write") { const s = stampOf(); fs.writeFileSync(STAMP_FILE, stampSource(s)); console.log("engine stamp " + s + " written to " + path.relative(ROOT, STAMP_FILE)); }
  else console.log(stampOf(process.argv[2] ? path.resolve(process.argv[2]) : undefined));
}
