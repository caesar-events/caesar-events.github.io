#!/usr/bin/env node
// The test version on the real site, at its own path (26.12): caesar-events.github.io/new/ serves the app as it is at one
// commit of integration, against the test servers, while the page customers use at the root stays exactly as it is.
//
//   node tools/launch/test-path.mjs --commit <40-hex sha> --out <folder>   (writes <folder>/new/..., nothing else)
//
// What it changes in the copy, and only there:
// - every page gets <meta name="robots" content="noindex,nofollow"> and a small "גרסת בדיקה" badge that ignores taps;
// - pages with scripts get one first script that sets the address to the test servers before anything reads it
//   (live=1, api=api-next, vizfn=visualize-next, chatfn=advise-next; admin.html also admin=admin-next). It overwrites what
//   the address says, so /new/ never reaches the live servers;
// - the same script puts "new:" in front of every localStorage and sessionStorage key, so the test copy and the customers'
//   page on the same site never read each other's saved details.
// Left out of the copy: brief.html (it talks to the live questionnaire server), 404.html (GitHub Pages serves only the root
// one), and everything that is not part of the page: tests, tools, supabase, docs, caesar, .github, package files.
// Files come from `git archive <sha>`, so the working tree does not matter.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const KEEP = ["index.html", "admin.html", "accessibility.html", "manifest.webmanifest", "favicon.ico", "apple-touch-icon.png", "share.jpg", ".nojekyll", "assets", "chat", "engine", "spec", "ui", "viz", "security"];
export const TEST = { live: "1", api: "api-next", vizfn: "visualize-next", chatfn: "advise-next" };

export function headScript(extra = {}) {
  const d = JSON.stringify({ ...TEST, ...extra });
  return `<script>/* test version (tools/launch/test-path.mjs): test servers only, own saved details */(function(){try{var q=new URLSearchParams(location.search),d=${d},c=0;for(var k in d)if(q.get(k)!==d[k]){q.set(k,d[k]);c=1}if(c)history.replaceState(history.state,'',location.pathname+'?'+q+location.hash);['getItem','setItem','removeItem'].forEach(function(m){var f=Storage.prototype[m];Storage.prototype[m]=function(k){var a=[].slice.call(arguments);a[0]='new:'+k;return f.apply(this,a)}})}catch(e){}})()</script>`;
}
export const META = '<meta name="robots" content="noindex,nofollow">';
export const BADGE = '<div aria-hidden="true" style="position:fixed;bottom:8px;left:8px;z-index:2147483647;background:#1a1a1a;color:#fff;font:600 12px/1.7 system-ui,sans-serif;padding:1px 9px;border-radius:10px;opacity:.85;pointer-events:none">גרסת בדיקה</div>';

export function patchHtml(name, html) {
  const head = html.indexOf("<head>"), end = html.indexOf("</head>");
  if (head < 0 || end < 0) throw new Error(name + ": no <head>");
  const first = html.indexOf("<script", head);
  let out;
  if (first >= 0 && first < end) {
    const extra = name === "admin.html" ? { admin: "admin-next" } : {};
    out = html.slice(0, first) + META + headScript(extra) + html.slice(first);
  } else {
    if (/<script/i.test(html)) throw new Error(name + ": a script outside <head> with none inside it");
    out = html.slice(0, end) + META + html.slice(end);
  }
  out = out.replace(/<body([^>]*)>/, (b) => b + BADGE);
  if (!out.includes(BADGE)) throw new Error(name + ": no <body>");
  return out;
}

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) { const p = join(dir, f); statSync(p).isDirectory() ? walk(p, out) : out.push(p); }
  return out;
}

function main() {
  const a = process.argv.slice(2), at = (k) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const sha = at("--commit"), out = at("--out");
  if (!sha || !/^[0-9a-f]{40}$/.test(sha) || !out) { console.log("usage: node tools/launch/test-path.mjs --commit <40-hex sha> --out <folder>"); process.exit(2); }
  const dest = join(out, "new");
  rmSync(dest, { recursive: true, force: true }); mkdirSync(dest, { recursive: true });
  const tar = execFileSync("git", ["archive", "--format=tar", sha, ...KEEP], { cwd: ROOT, maxBuffer: 256 << 20 });
  execFileSync("tar", ["-x", "-C", dest], { input: tar });
  for (const p of walk(dest).filter((p) => p.endsWith(".html"))) {
    const rel = p.slice(dest.length + 1);
    writeFileSync(p, patchHtml(rel, readFileSync(p, "utf8")));
  }
  writeFileSync(join(dest, "VERSION.txt"), `integration ${sha}\nmade by tools/launch/test-path.mjs; test servers only (api-next, visualize-next, advise-next, admin-next)\n`);
  console.log(`new/ from ${sha.slice(0, 12)}: ${walk(dest).length} files in ${dest}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
