// A Supabase deploy carries only its own folder, so the helpers several functions share are identical copies in each
// folder (supabase/functions/README.md, "Files copied on purpose"). This fails while one copy was changed and the
// others weren't, so a fix can't reach one function and miss the rest (code review 14.12).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const SAME = {
  "cors.ts": ["admin", "advise", "api", "brief", "pano", "visualize"],
  "health.ts": ["admin", "advise", "api", "pano", "place-check", "visualize"],
  "picture.ts": ["admin", "advise", "pano", "place-check", "visualize"],
  "smaller.ts": ["pano", "visualize"],
  "ticket.ts": ["pano", "visualize"],
  "ticketkeys.ts": ["api", "advise", "pano", "visualize"],
};
let n = 0;
for (const [file, fns] of Object.entries(SAME)) {
  const [first, ...rest] = fns, want = readFileSync(`supabase/functions/${first}/${file}`, "utf8");
  for (const fn of rest) {
    assert.equal(readFileSync(`supabase/functions/${fn}/${file}`, "utf8"), want, `supabase/functions/${fn}/${file} differs from ${first}'s copy: copy the change to every folder in the list`);
    n++;
  }
}
console.log(`${n} shared copies match`);
