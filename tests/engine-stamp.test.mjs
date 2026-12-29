// Run: node tests/engine-stamp.test.mjs. The api function's engine stamp (supabase/functions/api/engine/stamp.ts) must
// match the engine files next to it and in engine/, or tools/engine-drift.mjs would vouch for the wrong engine.
// Fix a failure with: sh tools/sync-engine.sh
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stampOf, STAMP_FILE, stampSource } from "../tools/engine-stamp.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let n = 0; const t = (name, f) => { f(); n++; console.log("ok", name); };
const s = stampOf();
t("the stamp is 12 hex characters", () => assert.match(s, /^[0-9a-f]{12}$/));
t("stamp.ts holds the stamp of engine/ (run sh tools/sync-engine.sh)", () => assert.equal(fs.readFileSync(STAMP_FILE, "utf8"), stampSource(s)));
t("the api's copy of the engine has the same stamp", () => assert.equal(stampOf(path.join(root, "supabase/functions/api/engine")), s));
t("a change in any one file changes the stamp", () => {
  const tmp = fs.mkdtempSync(path.join(fs.realpathSync("/tmp"), "stamp-"));
  for (const f of ["engine.js", "rules.json", "catalog.json", "catalog-source.js"]) fs.copyFileSync(path.join(root, "engine", f), path.join(tmp, f));
  assert.equal(stampOf(tmp), s);
  for (const f of ["engine.js", "rules.json", "catalog.json", "catalog-source.js"]) { const p = path.join(tmp, f), was = fs.readFileSync(p); fs.appendFileSync(p, " "); assert.notEqual(stampOf(tmp), s, f); fs.writeFileSync(p, was); }
  fs.rmSync(tmp, { recursive: true });
});
t("the api's plain GET answers the stamp as \"engine\"", () => {
  const src = fs.readFileSync(path.join(root, "supabase/functions/api/index.ts"), "utf8");
  assert.ok(src.includes('import { ENGINE_STAMP } from "./engine/stamp.ts";'));
  assert.ok(/if \(req\.method === "GET"\) return json\(\{ ok: true, verify_email: true, engine: ENGINE_STAMP,/.test(src));
});
console.log(n + " engine stamp tests passed");
