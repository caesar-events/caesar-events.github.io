// Run: node --experimental-strip-types tests/picture.test.mts
// The first-bytes check on uploaded pictures (admin/, advise/, pano/ and visualize/picture.ts, which must stay equal).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isPicture } from '../supabase/functions/visualize/picture.ts';
for (const f of ['advise', 'admin', 'pano']) assert.equal(readFileSync(`supabase/functions/${f}/picture.ts`, 'utf8'), readFileSync('supabase/functions/visualize/picture.ts', 'utf8'), `the ${f} copy is the same`);
const b64 = (bytes: number[], tail = 'x'.repeat(40)) => Buffer.concat([Buffer.from(bytes), Buffer.from(tail)]).toString('base64');
assert.ok(isPicture(b64([0xff, 0xd8, 0xff, 0xe0])), 'JPEG');
assert.ok(isPicture(b64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'PNG');
assert.ok(isPicture(Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 ' + 'x'.repeat(30), 'latin1').toString('base64')), 'WebP');
assert.ok(isPicture('/9j/' + 'A'.repeat(100)), 'what the phone sends: a canvas JPEG');
for (const [what, s] of [['html', Buffer.from('<html><script>').toString('base64')], ['pdf', Buffer.from('%PDF-1.7 xxxxxxxxx').toString('base64')],
  ['zip', b64([0x50, 0x4b, 0x03, 0x04])], ['gif', Buffer.from('GIF89a xxxxxxxxx').toString('base64')], ['RIFF but not WebP', Buffer.from('RIFF\x10\x00\x00\x00WAVEfmt xxxx', 'latin1').toString('base64')],
  ['only A', 'A'.repeat(100)], ['not base64', '!!!!****'.repeat(4)], ['empty', '']] as const) assert.equal(isPicture(s), false, what);
console.log('picture: 13 checks passed');
