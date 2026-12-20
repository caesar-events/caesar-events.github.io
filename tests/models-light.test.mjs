// Run: node tests/models-light.test.mjs
// The 3D models (viz/models/*.glb) are downloaded on a phone when the customer taps "לראות בתלת־ממד", often on a slow
// connection. Each stays under 40 KB, its pictures are JPEG (tools/models/glb-jpeg.py; a PNG wood picture was 110 KB), and the
// file is a well-formed glTF binary: every piece inside its part, on a 4-byte boundary, and the lengths add up.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'viz', 'models');
const MAX = 40 * 1024;
let n = 0;
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.glb'))) {
  const b = fs.readFileSync(path.join(DIR, f));
  assert.ok(b.length <= MAX, `${f}: ${b.length} bytes, over ${MAX}; run python3 tools/models/glb-jpeg.py on it`);
  assert.equal(b.toString('latin1', 0, 4), 'glTF', f); assert.equal(b.readUInt32LE(4), 2, f); assert.equal(b.readUInt32LE(8), b.length, `${f}: length in header`);
  const jl = b.readUInt32LE(12); assert.equal(b.toString('latin1', 16, 20), 'JSON', f); assert.equal(jl % 4, 0, `${f}: JSON part padded`);
  const g = JSON.parse(b.toString('utf8', 20, 20 + jl));
  const bl = b.readUInt32LE(20 + jl); assert.equal(b.toString('latin1', 24 + jl, 28 + jl), 'BIN\0', f);
  assert.equal(28 + jl + bl, b.length, `${f}: parts add up`); assert.equal(g.buffers[0].byteLength, bl, `${f}: buffer length`);
  for (const [i, v] of (g.bufferViews || []).entries()) {
    assert.equal((v.byteOffset || 0) % 4, 0, `${f}: piece ${i} on a 4-byte boundary`);
    assert.ok((v.byteOffset || 0) + v.byteLength <= bl, `${f}: piece ${i} inside the binary part`);
  }
  for (const im of g.images || []) assert.equal(im.mimeType, 'image/jpeg', `${f}: a ${im.mimeType} picture; run python3 tools/models/glb-jpeg.py on it`);
  n++;
}
assert.ok(n >= 5, 'the five models are there');
console.log(`ok ${n} models light and well-formed`);
