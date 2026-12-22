// The last question's request is answered once (UX phone walk, 22.12: a bar mitzvah for 60, "שולחן ממתקים ותאורה חמה",
// came back as "שולחן ממתקים: העברתי לנציג…" and "תאורה חמה: העברתי לנציג…", the customer's own words read back right
// under their bubble). When every part only goes to the representative, one line says so; a part said twice is answered
// once; a part with its own outcome (a question, a piece that went into the list) still names the part. All four languages.
const assert=require('assert'),vm=require('vm');
const {drive,unesc}=require('../tools/chat-harness.js');
const said=h=>[...h.els.chat.innerHTML.matchAll(/<p class="cb(?: wr[^"]*)?">(.*?)<\/p>/g)].map(m=>unesc(m[1].replace(/<[^>]+>/g,'').replace(/^קיסר:\s*/,'')));
const base=w=>['wish',`ai`,60,'','בר מצווה',{when:'באוגוסט בערב',place:'בפנים',food:'מזנון',wish:w}];
(async()=>{
 let n=0;
 // 1. the walk's own request: one line, and the chat does not read the words back
 {const {h,got}=await drive(base('שולחן ממתקים ותאורה חמה'));const P=vm.runInContext('WISH_PASSED',h.ctx);
  assert.deepStrictEqual(got.replies,[P],'one line for a request that only goes to the representative');
  const lines=said(h);assert.ok(!lines.some(l=>/שולחן ממתקים/.test(l)),'the chat never repeats "שולחן ממתקים": '+lines.join(' | '));n++}
 // 2. the AI's sentence and the customer's words, the same request, are one request
 {const {h,got}=await drive([...base('שולחן ממתקים ותאורה חמה'),{wish:'שולחן ממתקים ותאורה חמה.'}]);
  assert.strictEqual(got.replies.length,1,'one line when the AI repeats the request: '+got.replies.join(' | '));
  assert.ok(!/שולחן ממתקים.*שולחן ממתקים/.test(h.ctx.S.note),'the note keeps the request once: '+h.ctx.S.note);n++}
 // 3. a part said twice is answered once
 {const {got}=await drive(base('שולחן ממתקים. שולחן ממתקים'));assert.strictEqual(got.replies.length,1,'one line for a part said twice');n++}
 // 4. a question keeps its own line, which names it
 {const {got}=await drive(base('שולחן ממתקים, ואפשר להגיע יום קודם?'));assert.ok(got.replies.length>=2&&got.replies.some(r=>/יום קודם/.test(r)),'a question is still answered as a question: '+got.replies.join(' | '));n++}
 // 5. the new line in all four languages
 {const {h}=await drive(base('שולחן ממתקים'));const P=vm.runInContext('WISH_PASSED',h.ctx);
  for(const L of ['en','ru','ar']){const t=vm.runInContext(`tr(${JSON.stringify(P)},${JSON.stringify(L)})`,h.ctx);assert.ok(t&&t!==P&&!/[א-ת]/.test(t),L+': '+t)}n++}
 console.log(`${n} request-once checks passed`);
})().catch(e=>{console.error(e.message||e);process.exit(1)});
