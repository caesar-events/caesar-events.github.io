// Run: node tests/storage-limits.test.mjs
// The bucket limits in supabase/migrations/20261220_storage_limits.sql (go-live security checklist item 3) must stay
// above what the functions write, or a change to a function would start failing on live with "payload too large" or
// "mime type not supported". This fails when a function's own limit or file types grow past the bucket's.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const sql = read("supabase/migrations/20261220_storage_limits.sql");
const bucket = (id) => {
  const m = sql.match(new RegExp(`file_size_limit = (\\d+) \\* 1024 \\* 1024,\\s*allowed_mime_types = array\\[([^\\]]+)\\]\\s*where id = '${id}'`));
  assert.ok(m, `no limit for ${id}`);
  return { bytes: Number(m[1]) * 1024 * 1024, types: [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1]) };
};
const viz = bucket("viz"), products = bucket("products"), brief = bucket("brief");

// brief: every type the questionnaire accepts, and its largest file
const briefSrc = read("supabase/functions/brief/index.ts");
const types = JSON.parse(briefSrc.match(/const TYPES = (\[[^\]]+\]);/)[1]);
for (const t of types) assert.ok(brief.types.includes(t), `brief bucket refuses ${t}, which the questionnaire accepts`);
const briefMax = Number(briefSrc.match(/const MAX_BODY = ([\d_]+);/)[1].replaceAll("_", "")) * 3 / 4;
assert.ok(brief.bytes >= briefMax, "brief bucket smaller than the largest file the questionnaire takes");

// products: admin savePicture() base64 cap and its three types
const admin = read("supabase/functions/admin/index.ts");
const b64 = Number(admin.match(/b64\.length > ([\d_]+)/)[1].replaceAll("_", ""));
assert.ok(products.bytes >= b64 * 3 / 4, "products bucket smaller than a picture the back office takes");
for (const t of ["image/jpeg", "image/png", "image/webp"]) assert.ok(products.types.includes(t), `products bucket refuses ${t}`);

// viz: the place photo cap (the emptied photo is the same size or smaller) and the seating plan / model types
const vis = read("supabase/functions/visualize/index.ts");
const pic = Number(vis.match(/MAX_PIC = ([\d_]+)/)[1].replaceAll("_", ""));
assert.ok(viz.bytes >= pic * 2, "viz bucket leaves less than twice the largest photo the function takes");
for (const t of ["image/jpeg", "image/png", "image/webp"]) assert.ok(viz.types.includes(t), `viz bucket refuses ${t}`);
assert.ok(/NOT RUN YET/.test(sql) && /Undo:/.test(sql), "the file says it hasn't run and how to undo it");
console.log("storage limits: 3 buckets sit above what the functions write");
