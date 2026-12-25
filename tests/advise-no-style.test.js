// The model behind the chat is never told the customer chose a furniture style (Noam 21.12: no style question in the
// pre-chat), so its own reason can't say "הסגנון שבחרתם", and the style it names is never "יווני" (chat, 25.12).
const fs = require('fs'), assert = require('assert/strict');
const src = fs.readFileSync(__dirname + '/../supabase/functions/advise/index.ts', 'utf8');
for (const bad of ['which style they want', 'the style the customer chose', "app's three opening questions"]) assert.ok(!src.includes(bad), 'the prompt still says: ' + bad);
assert.ok(src.includes('The customer never picks a furniture style'), 'the prompt says the customer picks no style');
assert.ok(src.includes('without saying they chose a style'), 'the reason may not say they chose a style');
assert.ok(src.includes('never יווני'), 'the style is never "יווני"');
console.log('advise-no-style: ok');
