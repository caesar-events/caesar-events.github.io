// Switches the human check on the sign-up screen on or off in the app's files (security/README.md).
//   node tools/human-check-on.mjs --live <site key>     the live page's key (caesar-events.github.io, caesarevents.co.il)
//   node tools/human-check-on.mjs --next <site key>     the test page's key (?api=api-next)
//   node tools/human-check-on.mjs --off                 both keys out, and the page's policy closed to Cloudflare again
// It edits security/human-check.js (the key) and index.html (its Content-Security-Policy: script-src and frame-src
// allow https://challenges.cloudflare.com only while a key is set). It changes no server setting: the secret goes in
// Supabase secrets by hand, AFTER the page with the key is live (the order matters: security/README.md).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const CF = "https://challenges.cloudflare.com";
export function switchHuman(root, which, key = "") {
  const jsP = join(root, "security", "human-check.js"), htmlP = join(root, "index.html");
  let js = readFileSync(jsP, "utf8"), html = readFileSync(htmlP, "utf8");
  if (which !== "off" && !/^[0-9A-Za-z_-]{10,80}$/.test(key)) throw new Error("that doesn't look like a Turnstile site key");
  const m = js.match(/var KEYS = \{ live: '([^']*)', next: '([^']*)' \};/);
  if (!m) throw new Error("security/human-check.js: KEYS line not found");
  const keys = which === "off" ? { live: "", next: "" } : { live: m[1], next: m[2], [which]: key };
  js = js.replace(m[0], `var KEYS = { live: '${keys.live}', next: '${keys.next}' };`);
  const on = !!(keys.live || keys.next);
  html = html.replace(/(<meta http-equiv="Content-Security-Policy" content=")([^"]+)(">)/, (_, a, csp, b) => {
    const parts = csp.split(";").map((p) => p.trim()).filter(Boolean).map((p) => {
      const [k, ...v] = p.split(/\s+/);
      if (k === "script-src") { const w = v.filter((x) => x !== CF); if (on) w.push(CF); return [k, ...w].join(" "); }
      if (k === "frame-src") return on ? `frame-src ${CF}` : "frame-src 'none'";
      return p;
    });
    return a + parts.join("; ") + b;
  });
  writeFileSync(jsP, js); writeFileSync(htmlP, html);
  return { on, keys };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [, , flag, key] = process.argv, root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const which = { "--live": "live", "--next": "next", "--off": "off" }[flag];
  if (!which) { console.log("usage: node tools/human-check-on.mjs --live <site key> | --next <site key> | --off"); process.exit(2); }
  try { const r = switchHuman(root, which, key); console.log(r.on ? `human check on (live key ${r.keys.live ? "set" : "empty"}, test key ${r.keys.next ? "set" : "empty"}). Commit, merge, deploy the page, then set the secret.` : "human check off in the page. Remove the secret first if it is still set."); }
  catch (e) { console.log(String(e.message || e)); process.exit(1); }
}
