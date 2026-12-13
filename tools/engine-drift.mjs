// Does a deployed api function run the same quantity engine as this checkout? Read-only: one plain GET, no secrets.
//   node tools/engine-drift.mjs            api-next (the test copy)
//   node tools/engine-drift.mjs live       the live api
// Exit 0 when the function's "engine" stamp matches tools/engine-stamp.mjs on this checkout's engine/, 1 when it does
// not (redeploy the function from this commit, see caesar/engine-go-live.md), 2 when the function can't be asked.
// The CI job .github/workflows/engine-drift.yml runs it after engine changes reach integration.
import { execFileSync } from "node:child_process";
import { stampOf } from "./engine-stamp.mjs";

const fn = process.argv[2] === "live" ? "api" : "api-next";
const BASE = process.env.ENGINE_DRIFT_FUNCTIONS || "https://kizbawgcjjyhyvwvudgg.supabase.co/functions/v1";
const url = `${BASE}/${fn}`;

async function get(u) {
  if (process.env.HTTPS_PROXY) return execFileSync("curl", ["-s", "-f", "-m", "20", u], { encoding: "utf8" }); // behind a proxy Node's fetch can't connect
  const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.text();
}

const want = stampOf();
let got;
try { got = JSON.parse(await get(url)).engine; } catch (e) { console.log(`could not ask ${fn}: ${e.message || e}`); process.exit(2); }
if (got === want) { console.log(`${fn} runs this checkout's engine (stamp ${want})`); process.exit(0); }
console.log(got
  ? `${fn} runs engine ${got}, this checkout has ${want}: redeploy ${fn} from this commit (caesar/engine-go-live.md)`
  : `${fn} answers no engine stamp, so it was deployed before the stamp existed: redeploy ${fn} from this commit`);
process.exit(1);
