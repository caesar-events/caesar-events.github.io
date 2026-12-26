#!/usr/bin/env node
// A small deploy of a server function: index.ts alone, with its "./" imports pointing at the same files in this repo at one
// commit, so a deploy through the Supabase connector (files sent in one call) stays small. api is about 370 KB in 19 files,
// too big for one call; its index.ts alone is about 57 KB.
//
//   node tools/launch/slim.mjs api --commit <40-hex sha> [--out DIR] [--check]
//
// What it writes in DIR (default /tmp/slim-<fn>): index.ts, where each `from "./x.ts"` (and `import "./x.js"`, and JSON
// imports) is replaced by https://raw.githubusercontent.com/caesar-events/caesar-events.github.io/<sha>/supabase/functions/<fn>/x.ts.
// Supabase bundles a function's imports when it is deployed (the jsr: imports already work this way), so the running copy holds
// the files as they are at that commit and nothing is fetched while it runs. A commit address never changes: the files are
// pinned. Relative imports inside those files resolve against the same address, so every module comes from the one commit.
//
// Safety:
// - the commit must be 40 hex characters and must be in this checkout; index.ts is taken from that commit (git show), not the working tree;
// - --check fetches every file the function needs from that address and compares it byte for byte with `git show <sha>:path`,
//   and stops at the first difference (run it before deploying; it needs raw.githubusercontent.com);
// - the TEST_FALLBACK line is kept as it is ("" in the repo): next.mjs's address step still applies to the written index.ts.
// It changes nothing anywhere: it writes files in DIR and prints what it checked.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const RAW = "https://raw.githubusercontent.com/caesar-events/caesar-events.github.io";

export function rawBase(fn, sha) {
  if (!/^[a-z-]+$/.test(fn)) throw new Error("bad function name: " + fn);
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("the commit must be a full 40-character sha");
  return `${RAW}/${sha}/supabase/functions/${fn}/`;
}

// index.ts with every "./" (or "../" inside the folder) import pointed at the pinned address; nothing else changes.
export function slimIndex(src, base) {
  let n = 0;
  const out = src.replace(/(\b(?:from|import)\s*\(?\s*)(["'])(\.\.?\/[^"']+)\2/g, (all, pre, q, rel) => {
    const p = normalize(rel).replace(/^\.\//, "");
    if (p.startsWith("..")) throw new Error(`index.ts imports ${rel}, outside the function folder`);
    n++;
    return `${pre}${q}${base}${p}${q}`;
  });
  if (/(\b(?:from|import)\s*\(?\s*)["']\.\.?\//.test(out)) throw new Error("a relative import was left in index.ts");
  return { text: out, count: n };
}

const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const git = (...a) => execFileSync("git", a, { cwd: ROOT, maxBuffer: 64 << 20 });

async function main() {
  const args = process.argv.slice(2), fn = args[0];
  const at = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
  const sha = at("--commit"), out = at("--out") || `/tmp/slim-${fn}`;
  if (!fn || !sha) { console.log("usage: node tools/launch/slim.mjs <fn> --commit <sha> [--out DIR] [--check]"); process.exit(2); }
  const base = rawBase(fn, sha);
  git("cat-file", "-e", `${sha}^{commit}`);
  // (26.12, code) the list of files to check comes from tools/deploy-files.mjs, which reads the working tree: on another checkout it can
  // miss a file the commit has (admin/siblings.ts was left out once). So the function's folder here must be the commit's, unchanged.
  const tree = (rev) => git("rev-parse", `${rev}:supabase/functions/${fn}`).toString().trim();
  if (tree(sha) !== tree("HEAD") || git("status", "--porcelain", "--", `supabase/functions/${fn}`).toString().trim())
    throw new Error(`check out ${sha.slice(0, 12)} first: supabase/functions/${fn} here is not that commit's, so the file list could miss a file`);
  const files = execFileSync(process.execPath, [join(ROOT, "tools/deploy-files.mjs"), fn], { cwd: ROOT, encoding: "utf8" }).trim().split(/\s+/);
  const index = git("show", `${sha}:supabase/functions/${fn}/index.ts`).toString("utf8");
  const { text, count } = slimIndex(index, base);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "index.ts"), text);
  console.log(`${fn}: index.ts with ${count} imports pinned to ${sha.slice(0, 12)} -> ${join(out, "index.ts")} (${Buffer.byteLength(text)} bytes, sha256 ${sha256(text)})`);
  if (args.includes("--check")) {
    for (const f of files.filter((f) => f !== "index.ts")) {
      const want = git("show", `${sha}:supabase/functions/${fn}/${f}`);
      const res = await fetch(base + f);
      if (!res.ok) throw new Error(`${f}: ${res.status} from ${base + f}`);
      const got = Buffer.from(await res.arrayBuffer());
      if (!got.equals(want)) throw new Error(`${f}: the pinned address does not serve the commit's bytes`);
      console.log(`  ok ${f} ${sha256(got).slice(0, 12)}`);
    }
    console.log(`${files.length - 1} pinned files match the commit`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error("slim: " + e.message); process.exit(1); });
