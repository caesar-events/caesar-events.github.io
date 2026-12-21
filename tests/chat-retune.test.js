// Re-tune (UX personas 14.12, item 2): "להתאים מחדש" after a finished chat keeps the answers and asks only what to change.
// The script chat (the demo and the fallback) is driven to the end, then opened again: it asks what to change, re-asks just
// that question, puts every later answer back, and finishes with the new pick. "Nothing" puts it back as it was; "something
// else" asks for words that join the first request. No server and no model is called (tools/chat-harness.js).
const assert=require('assert'),vm=require('vm');
const {run,idle,wait,plain,unesc}=require('../tools/chat-harness.js');
const ANS={kind:'יום הולדת',when:'קיץ, בערב',place:'בחוץ, בחצר או בגינה',food:'מזנון',seating:'כולם סביב שולחנות',style:'כפרי',wish:'שולחן אבירים ארוך במרכז'};
const lines=h=>{const l=all(h),i=l.map((x,j)=>/^היי!|^Hi!/.test(x)?j:-1).filter(j=>j>=0).pop();return l.slice(i>0?i:0)}; // the fake page keeps one #chat for every redraw: only the newest drawing counts
const all=h=>[...h.els.chat.innerHTML.matchAll(/<p class="cb(?: me)?(?: wr[^"]*)?">(.*?)<\/p>/g)].map(m=>unesc(m[1].replace(/<[^>]+>/g,'').replace(/^(?:קיסר|אתם):\s*/,'')));
const G=(h,s)=>vm.runInContext(s,h.ctx);
async function chat(){
  const h=run('?live=1&chat=script',()=>null);h.ctx.S.guests=40;h.ctx.openChat();await idle(h);await wait(10);
  for(let i=0;i<14;i++){const q=h.ctx.CH.qs[h.ctx.CH.a.length];if(!q)break;await h.ctx.answer(ANS[q[2]]||q[1][0]);await idle(h)}
  assert.ok(h.ctx.CH.fin&&h.ctx.S.advised,'the first chat finished');
  return h;
}
const keyNow=h=>(h.ctx.CH.qs[h.ctx.CH.a.length]||[])[2];
const ansBy=h=>Object.fromEntries(h.ctx.CH.qs.slice(0,h.ctx.CH.a.length).map((q,i)=>[q[2],h.ctx.CH.a[i]]));
(async()=>{
  let n=0;const ok=(c,m)=>{assert.ok(c,m);n++};

  // 1. Opened again: the earlier answers are on screen and one question asks what to change
  {const h=await chat(),before=plain(h.ctx.CH.a);
   h.ctx.openChat();await idle(h);
   ok(keyNow(h)==='retune','asks what to change');
   ok(JSON.stringify(plain(h.ctx.CH.a))===JSON.stringify(before),'every answer is still there');
   const q=h.ctx.CH.qs[h.ctx.CH.a.length];
   ok(['סוג האירוע','התאריך','המקום','האוכל','הישיבה','הסגנון'].every(t=>q[1].includes(t))&&q[1].includes('משהו אחר, במילים שלי')&&q[1].includes('שום דבר, להשאיר כמו שהיה'),'a chip for each topic answered, something else, and nothing');
   ok(lines(h).includes(ANS.food)&&lines(h).includes(ANS.wish),'the earlier conversation is in view');
   ok(/משנים תשובה/.test(h.els.sheetBody.innerHTML),'the header says an answer is being changed, not a question count');
   // nothing: back as it was, closed
   await h.ctx.answer('שום דבר, להשאיר כמו שהיה');await idle(h);
   ok(h.ctx.CH.fin&&!h.els.sheet.classList.contains('open'),'nothing: the chat closes');
   ok(JSON.stringify(plain(h.ctx.CH.a))===JSON.stringify(before)&&!h.ctx.CH.qs.some(q=>q[2]==='retune'),'nothing: the answers are as they were');
   h.ctx.openChat();await idle(h);ok(keyNow(h)==='retune','and it can be opened again');}

  // 2. One topic: only that question is asked again; the later answers come back; served food drops the seating question
  {const h=await chat(),was=ansBy(h);
   h.ctx.openChat();await idle(h);await h.ctx.answer('האוכל');await idle(h);
   ok(keyNow(h)==='food','the food question is asked again');
   ok(h.ctx.CH.a.length===h.ctx.CH.qs.findIndex(q=>q[2]==='food'),'the answers after it are put aside');
   await h.ctx.answer('הגשה לשולחנות');await idle(h);
   const now=ansBy(h);
   ok(h.ctx.CH.fin&&!h.ctx.CH.redo,'finished again, without asking anything else');
   ok(now.food==='הגשה לשולחנות'&&h.ctx.S.event.food==='served','the new food answer counts');
   ok(['kind','when','place','style','wish'].every(k=>now[k]===was[k]),'every other answer is kept');
   ok(!('seating' in now),'served food: the seating question drops out, as in a new chat');
   ok(/אבירים/.test(h.ctx.S.note),'the request written the first time is still sent');
   ok(lines(h).some(l=>l.includes('עדכנתי. שאר התשובות נשארו כמו שהיו.')),'one line says the rest stayed');
   ok(lines(h).filter(l=>l.includes('שאר התשובות נשארו')).length===1,'said once: '+JSON.stringify(lines(h)));}

  // 3. The style: the new style is picked, the food stays
  {const h=await chat();
   h.ctx.openChat();await idle(h);await h.ctx.answer('הסגנון');await idle(h);
   ok(keyNow(h)==='style','the style question again');
   await h.ctx.answer('קלאסי');await idle(h);
   ok(h.ctx.S.style==='קלאסי'&&h.ctx.S.event.food==='buffet','the new style, the same food');}

  // 4. Something else: words that join the first request
  {const h=await chat();
   h.ctx.openChat();await idle(h);await h.ctx.answer('משהו אחר, במילים שלי');await idle(h);
   ok(keyNow(h)==='wish'&&/מה תרצו לשנות/.test(h.ctx.CH.qs[h.ctx.CH.a.length][0]),'asks for the change in their words');
   await h.ctx.answer('גם פינת ישיבה ליד הבר');await idle(h);
   ok(h.ctx.CH.fin&&/אבירים/.test(h.ctx.S.note)&&/פינת ישיבה ליד הבר/.test(h.ctx.S.note),'the old and new words are both in the request');
   ok(lines(h).filter(l=>l===ANS.wish).length<=1,'the first request is not repeated as a new message');}

  // 5. Words typed straight at the change question are the change
  {const h=await chat();
   h.ctx.openChat();await idle(h);await h.ctx.answer('בלי מפות');await idle(h);
   ok(h.ctx.CH.fin&&/בלי מפות/.test(h.ctx.S.note)&&/אבירים/.test(h.ctx.S.note),'typed words join the request and the chat finishes');}

  // 6. Closed midway through a change (✕): opened again, it goes on from the same question
  {const h=await chat();
   h.ctx.openChat();await idle(h);await h.ctx.answer('המקום');await idle(h);
   h.ctx.closeSheet();h.ctx.openChat();await idle(h);
   ok(keyNow(h)==='place'&&h.ctx.CH.redo,'goes on with the change');
   await h.ctx.answer('בפנים');await idle(h);
   ok(h.ctx.CH.fin&&ansBy(h).place==='בפנים'&&ansBy(h).food===ANS.food,'and finishes with the rest kept');}

  // 7. Another photo: a new chat from the start, as before
  {const h=await chat();h.ctx.S.photo='blob:other';
   h.ctx.openChat();await idle(h);
   ok(h.ctx.CH.a.length===0&&keyNow(h)==='kind','another photo starts over');}

  // 8. English: the change question and its chips are in the customer's language
  {const h=run('?live=1&chat=script',()=>null);h.ctx.S.guests=40;h.ctx.openChat();await idle(h);await wait(10);
   const EN={kind:'a birthday party for my son',when:'in the summer, in the evening',place:'outside in the garden',food:'a buffet',seating:'everyone sits at tables',style:'rustic style',wish:'a long knights table'};
   for(let i=0;i<14;i++){const q=h.ctx.CH.qs[h.ctx.CH.a.length];if(!q)break;await h.ctx.answer(EN[q[2]]||q[1][0]);await idle(h)}
   h.ctx.openChat();await idle(h);
   const html=unesc(h.els.sheetBody.innerHTML+h.els.chat.innerHTML),chips=h.ctx.CH.qs[h.ctx.CH.a.length][1].map(c=>G(h,`tr(${JSON.stringify(c)},'en')`));
   ok(/What would you like to change\?/.test(html)&&/Changing an answer/.test(html),'English question and header');
   ok(chips.includes('The food')&&chips.includes('Nothing, keep it as it was')&&chips.includes('Something else, in my own words'),'English chips');
   ok(!chips.some(c=>/[\u0590-\u05ff]/.test(c))&&!/מה תרצו לשנות/.test(html),'no Hebrew left in them');
   ok(chips.includes('The date')&&['ru','ar'].every(L=>{const t=G(h,`tr('התאריך','${L}')`);return t&&!/[\u0590-\u05ff]/.test(t)}),'the date chip in English, Russian and Arabic (UX: "התאריך")');
   await h.ctx.answer('האוכל');await idle(h);await h.ctx.answer('הגשה לשולחנות');await idle(h);
   ok(h.ctx.CH.fin&&h.ctx.S.event.food==='served'&&/Updated\. The other answers stayed as they were\./.test(unesc(h.els.chat.innerHTML)),'an English change finishes, with the English line');}

  console.log(`chat re-tune: ${n} checks passed`);
})().catch(e=>{console.error(e);process.exit(1)});
