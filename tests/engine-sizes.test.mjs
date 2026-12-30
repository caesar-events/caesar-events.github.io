// Run: node tests/engine-sizes.test.mjs   (no dependencies)
// engine/sizes.json (from tools/sizes.mjs) gives the picture real sizes from Caesar's site and, for every table the engine
// lists, the seats and how they sit: chairs per long side and at each end, or around a round table. It must match the
// engine's own seats per table (rules.json), so the picture and the list never disagree on how many sit at a table.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseSize, arrange } from "../tools/sizes.mjs";

const S = JSON.parse(readFileSync("engine/sizes.json", "utf8")).items;
const R = JSON.parse(readFileSync("engine/rules.json", "utf8"));

assert.deepEqual(parseSize("244/122 ס״מ, גובה 75"), { length_m: 2.44, width_m: 1.22, height_m: 0.75 });
assert.deepEqual(parseSize("קוטר 160 ס״מ"), { diameter_m: 1.6 });
assert.deepEqual(parseSize("44/51/80 ס״מ"), { width_m: 0.44, depth_m: 0.51, height_m: 0.8 });
assert.deepEqual(parseSize("רוחב 47 ס״מ"), { width_m: 0.47 });
assert.equal(parseSize(""), null);
assert.deepEqual(arrange({ length_m: 2.44, width_m: 1.22 }, 10), { shape: "long", per_side: [4, 4], ends: 2, seats: 10 });
assert.deepEqual(arrange({ length_m: 2.44, width_m: 1.22 }, 7), { shape: "long", per_side: [3, 2], ends: 2, seats: 7 });
assert.deepEqual(arrange({ length_m: 2.44, width_m: 1.22 }, 4), { shape: "long", per_side: [2, 2], ends: 0, seats: 4 });
assert.deepEqual(arrange({ diameter_m: 1.6 }, 8), { shape: "round", around: 8 });

for (const [id, seats] of Object.entries(R.per_table)) { if (R.no_model && R.no_model[id]) continue; // (30.12) no model, so no seats on the site
  assert.ok(S[id], `${id} has sizes`);
  assert.equal(S[id].seats, seats, `${id}: sizes.json seats ${S[id].seats}, rules.json ${seats}`);
  const a = S[id].arrangement;
  const n = a.shape === "round" ? a.around : a.per_side[0] + a.per_side[1] + a.ends;
  assert.equal(n, seats, `${id}: the arrangement seats ${n}, not ${seats}`);
}
for (const [id, x] of Object.entries(S)) {
  for (const k of ["length_m", "width_m", "depth_m", "height_m", "diameter_m"]) if (k in x) assert.ok(x[k] > 0.1 && x[k] < 4, `${id} ${k} ${x[k]}`);
  assert.ok(!/₪|מחיר|price/.test(JSON.stringify(x)), `${id}: no price`);
}
console.log(`ok engine sizes: ${Object.keys(S).length} pieces, ${Object.keys(R.per_table).length} tables match the engine`);
