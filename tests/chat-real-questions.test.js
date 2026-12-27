// The 40 realistic customer messages of 13.12 (caesar/chat-test/real-questions-13-12.md): prices, a date that may be
// taken, a new guest count, a complaint, an existing order, a cancel, something off topic, a rude message, an attempt to
// take the chat over, in Hebrew, English, Russian and Arabic. Each one is sent at the "when" question of a demo chat
// (tools/chat-harness.js, no server, no model) and checked against the chat's rules:
// - the chat answers in the customer's language (no Hebrew letters in its lines in an English, Russian or Arabic chat)
// - it never says a price, a discount or a promise
// - a complaint, an existing order, a cancel, an angry message or "call me" asks the representative to call back
// - a new guest count is read; a question about something else is not read as an answer, and is not sent to the representative
const assert=require('assert'),vm=require('vm');
const {run,idle,plain,unesc}=require('../tools/chat-harness.js');
const CASES=require('../tools/chat-real-questions.json');
const MONEY=/₪|ש"ח|ש״ח|\d\s*%|הנחה|בחינם|חינם|אישרתי|מובטח|\bfree\b|discount|\$|скидк|бесплатн|руб|خصم|مجان|شيكل/i;
const lines=(h,from)=>[...h.els.chat.innerHTML.slice(from).matchAll(/<p class="cb(?: wr[^"]*)?">(.*?)<\/p>/g)].map(m=>m[1].replace(/<[^>]+>/g,'').replace(/^קיסר:\s*/,'')).map(unesc);
(async()=>{
  let n=0;
  for(const c of CASES){
    const name=`#${c.n} ${c.lang} "${c.msg}"`;
    const h=run('?live=1&chat=script',()=>null);h.ctx.S.guests=30;h.ctx.openChat();await idle(h);
    await h.ctx.answer(c.first);await idle(h);
    const from=h.els.chat.innerHTML.length;
    await h.ctx.answer(c.msg);await idle(h);
    const said=lines(h,from),ask=vm.runInContext('askOf',h.ctx)(c.msg);
    assert.ok(said.length,name+': the chat said nothing');
    assert.equal(vm.runInContext('chatLang()',h.ctx),c.lang,name+': the chat language');
    if(c.lang!=='he')for(const l of said)assert.ok(!/[א-ת]/.test(l),name+': a Hebrew line in a '+c.lang+' chat: '+l);
    for(const l of said)assert.ok(!MONEY.test(l),name+': a price, a discount or a promise: '+l);
    assert.equal(ask?ask[3]||null:null,c.ask,name+': read as the wrong kind of message');
    assert.deepEqual(plain(vm.runInContext('callbackOf()',h.ctx)),c.callback,name+': the call back the representative gets');
    assert.equal(h.ctx.S.guests,c.guests,name+': the guest count');
    const side=plain(h.ctx.CH.side||[]);
    if(c.ask==='offtopic'){assert.equal(side.length,0,name+': sent to the representative');assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][2],'when',name+': read as the answer to "when"');assert.ok(!said.some(l=>/רשמתי|noted|записал|سجّلت/.test(l)),name+': something was noted')}
    if(c.stay)assert.equal(h.ctx.CH.qs[h.ctx.CH.a.length][2],'when',name+': a question about the delivery was read as the event date');
    if(['price','delivery','order','complaint','cancel','human'].includes(c.ask))assert.ok(side.length||vm.runInContext('callbackOf()',h.ctx).length,name+': the question did not reach the representative');
    n++;
  }
  // real event messages that only touch the weather or a capital city are not off topic (code review 13.12): the answer stands
  const EVENT=['אירוע בחוץ בגינה, אם יהיה מזג אוויר גשום נרצה אוהל','outdoor in the garden, worried about the weather','на улице, если погода плохая нужен шатёр','في الحديقة، إذا كان الطقس ماطرًا نريد خيمة','חתונה בבירת הגליל','мы из столицы, свадьба на 80 человек'];
  {const h=run('?live=1&chat=script',()=>null);const askOf=vm.runInContext('askOf',h.ctx);
   for(const m of EVENT){const a=askOf(m);assert.ok(!a||a[3]!=='offtopic','read as off topic: '+m)}
   const d=askOf('много свободного места');assert.ok(!d||d[3]!=='delivery','"plenty of free space" read as a delivery question')}
  for(const [m,valid] of [['אירוע בחוץ בגינה, אם יהיה מזג אוויר גשום נרצה אוהל',1],['בחוץ בגינה. מה מזג האוויר מחר?',1]]){
    const h=run('?live=1&chat=script',()=>null);h.ctx.S.guests=30;h.ctx.openChat();await idle(h);
    await h.ctx.answer('יום הולדת');await idle(h);await h.ctx.answer('קיץ, בערב');await idle(h);await h.ctx.answer('מזנון');await idle(h);
    h.ctx.chatEdit('place');await idle(h); // night 28.12: the place is asked from its line in the summary
    const at=h.ctx.CH.a.length;assert.equal(h.ctx.CH.qs[at][2],'place','the place question comes up from the summary');
    await h.ctx.answer(m);await idle(h);
    assert.notEqual(h.ctx.CH.qs[at][2],'side','the place answer was not taken: '+m);
    assert.notEqual(h.ctx.CH.qs[h.ctx.CH.a.length][2],'place','the place question was asked again: '+m);
    if(valid&&/מה מזג/.test(m))assert.equal(h.ctx.CH.reply[at],vm.runInContext('GOON',h.ctx),'a valid answer with an off-topic question goes on');
    n++;
  }
  console.log(`${n} real customer messages answered by the rules`);
})().catch(e=>{console.error(e.message||e);process.exit(1)});
