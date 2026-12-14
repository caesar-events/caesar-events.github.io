// The chat's English, Russian and Arabic (chat/lang.js), copied for the api function, so the customer's mail names the
// products and says the reasons the way the customer's screens did. A Supabase function deploys only its own folder.
//   node tools/sync-lang.mjs           writes supabase/functions/api/engine/lang.js (tools/sync-engine.sh runs this)
// tests/deliver-lang.test.mts checks the copy is current.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const LANG_SRC = path.join(ROOT, "chat/lang.js");
export const LANG_COPY = path.join(ROOT, "supabase/functions/api/engine/lang.js");
// chat/lang.js is a page script: it fills TR and trLine (declared in chat/questions.js) and reads TRI. Here they are
// local to one call, so the copy runs as a module and shares nothing with the page's globals.
export const langCopy = (src) => `// Written by tools/sync-lang.mjs from chat/lang.js (run sh tools/sync-engine.sh). Do not edit here: edit chat/lang.js.
export function chatWords() {
const TRI = { en: 0, ru: 1, ar: 2 };
let TR = {}, trLine = () => "";
${src}
return { TR, TRI, trLine, uiLine, SN, CN };
}
`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(LANG_COPY, langCopy(fs.readFileSync(LANG_SRC, "utf8")));
  console.log("chat/lang.js copied to " + path.relative(ROOT, LANG_COPY));
}
