// tools/backup-lib.mjs client(): a legacy service-role JWT goes in apikey and Authorization: Bearer; a Supabase secret
// key (sb_secret_…, made just for the backup so it can be revoked alone) goes only in apikey, since it isn't a JWT.
import assert from "node:assert/strict";
import { client } from "../tools/backup-lib.mjs";

const seen = [];
globalThis.fetch = async (url, init) => { seen.push(init.headers); return new Response("[]", { status: 200 }); };
const tryKey = async (key) => {
  seen.length = 0;
  const c = client("https://abcdefghijklmnopqrst.supabase.co", key);
  await c.call("/rest/v1/products?select=id&limit=1");
  return seen[0];
};
const jwt = await tryKey("eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sample");
assert.equal(jwt.apikey.startsWith("eyJ"), true);
assert.equal(jwt.Authorization, "Bearer eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sample");
const sec = await tryKey("sb_secret_sample_not_a_key");
assert.equal(sec.apikey, "sb_secret_sample_not_a_key");
assert.equal("Authorization" in sec, false, "a secret key is not sent as a Bearer token");
console.log("backup key headers: JWT in apikey and Bearer, secret key in apikey only");
