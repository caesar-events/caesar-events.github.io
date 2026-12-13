// House style for every text file in the repo (.editorconfig says the same for editors): UTF-8, LF line ends, spaces
// not tabs, no spaces at line ends, one newline at the end. No formatter rewrites the code: index.html keeps its long
// one-line functions on purpose, and reformatting it would only make every open pull request conflict.
// Also: no .ceb backup files and no node_modules may ever be committed (.gitignore keeps them out).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

let files;
try { files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean); }
catch { console.log("tidy: not a git checkout, skipped"); process.exit(0); }
const TEXT = /\.(html|js|mjs|cjs|ts|mts|json|css|md|yml|yaml|sh|sql|txt|webmanifest|svg)$/;
const VENDOR = /(^|\/)(OFL[^/]*\.txt|[^/]+\.min\.js|models\.js)$/; // third-party files kept exactly as their authors ship them
const MADE = /^tools\/preview\/mail\/out\//; // written by tools/preview/mail, byte for byte what the mail code returns
const bad = [];
for (const f of files) {
  assert.ok(!/\.ceb$/.test(f) && !/(^|\/)node_modules\//.test(f), "must never be committed: " + f);
  if (!TEXT.test(f) || VENDOR.test(f) || MADE.test(f)) continue;
  const s = readFileSync(f, "utf8");
  if (!s.length) continue;
  if (s.includes("\r")) bad.push(f + ": CR line ends");
  if (s.includes("\uFFFD")) bad.push(f + ": not valid UTF-8");
  if (/\.md$/.test(f) ? false : /[ \t]+$/m.test(s)) bad.push(f + ": spaces at a line end, line " + (s.split("\n").findIndex((l) => /[ \t]+$/.test(l)) + 1));
  if (!/\.(md|txt)$/.test(f) && /^\t/m.test(s)) bad.push(f + ": a tab used for indenting");
  if (!s.endsWith("\n")) bad.push(f + ": no newline at the end");
}
assert.deepEqual(bad, [], "tidy:\n" + bad.join("\n"));
console.log(`tidy: ${files.length} files, house style kept`);
