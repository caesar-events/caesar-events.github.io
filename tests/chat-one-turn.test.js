// One message per turn (coordinator 28.12, for Noam's "ארוך מידי ולא נראה טוב"): the rules chat's short lines and its next question are one bubble,
// the time of day comes right after the date, two kinds in one sentence get one short question, new kind words, a short warm line above 100, and the microphone.
const assert=require('assert'),vm=require('vm'),{run,idle,unesc}=require('../tools/chat-harness.js');
let n=0;const ok=()=>n++;
const bot=c=>[...c.els.chat.innerHTML.matchAll(/<p class="cb(?! me)[^"]*">(.*?)<\/p>/g)].map(m=>unesc(m[1].replace(/<[^>]+>/g,'').replace(/^[^:]{0,14}:\s*/,'')));
const start=async(q='?live=1&chat=script',more)=>{const c=run(q,()=>null,more);c.els.chctl={innerHTML:''};c.ctx.CaesarEngine={rules:{},compute:i=>({seated_guests:i.guests})};Object.assign(c.ctx.S,{guests:30,guestsAsk:true,sample:true});c.ctx.openChat();await idle(c);return c};
const walk=async(first,q,lang)=>{const c=await start(q);if(lang)c.ctx.S.lang=lang;await c.ctx.answer(first);await idle(c);const asks=[];for(let i=0;i<10;i++){const x=c.ctx.CH.qs[c.ctx.CH.a.length];if(!x||x[2]==='wish')break;asks.push(x[2]);const v=x[2]==='when'&&!(x[1]||[]).includes('בוקר')?'15 באוגוסט':(x[1]||[])[0]||'לא יודע';await c.ctx.answer(v);await idle(c)}return {c,asks,b:bot(c)}};
(async()=>{
 // 1. every kind: six bubbles, one question in each, no bubble that asks nothing
 for(const k of ['חתונה','בר / בת מצווה','יום הולדת','אירוע חברה','ברית / בריתה','אירוח משפחתי']){const {b}=await walk(k);
  assert.equal(b.length,6,k+': '+b.join(' | '));assert.ok(b.slice(1).every(x=>/\?$/.test(x)),k+': every bubble asks: '+b.join(' | '));assert.ok(b[0]==='ספרו לי על האירוע שלכם מה חוגגים, כמה אורחים ומתי בערך.'&&!b.some(x=>/רשמתי/.test(x)),k+': '+b[0])}ok();
 // 2. the old separate lines are still there behind ?chat=lines
 {const {b}=await walk('חתונה','?live=1&chat=script&chat=lines');assert.ok(b.length>6&&b.includes('מזל טוב!')&&b.includes('15 באוגוסט, רשמתי.'),b.join(' | '))}ok();
 // 3. while the studio types, the reply waits for its question: a bubble never grows on screen
 {const c=await start();const seen=[];const orig=c.els.chat;let last='';const p=c.ctx.answer('יום הולדת');for(let i=0;i<60;i++){const h=c.els.chat.innerHTML;if(h!==last){seen.push(h);last=h}await new Promise(r=>setTimeout(r,2));if(!c.ctx.CH.typing&&i>3)break}await p;await idle(c);
  for(let i=1;i<seen.length;i++)assert.ok(seen[i].startsWith(seen[i-1].replace(/<p class="cb dots"[^]*$/,'')),'only added, never changed');assert.ok(bot(c).pop()==='יום הולדת, איזה כיף. כמה אורחים בערך?',bot(c).join(' | '))}ok();
 // 4. the time of day comes at once after a date, with no line between
 {const c=await start();await c.ctx.answer('בר מצווה, 60 איש');await idle(c);await c.ctx.answer('15 באוגוסט');assert.equal(c.ctx.CH.typing,false,'no typing pause');assert.equal(c.ctx.CH.qs[c.ctx.CH.a.length][0],'מתי ביום?');assert.equal(bot(c).pop(),'מתי ביום?')}ok();
 // 5. two kinds in one sentence: one short question; the pick is the event; a holiday said only as the time is no second kind
 for(const t of ['מסיבת חנוכה לעובדים, 60 איש','ערב פורים לצוות, 40 איש']){const {c,asks}=await walk(t);assert.ok(!asks.includes('kindfix'),t+': the people it is for decide it');assert.equal(vm.runInContext('eventProfile()',c.ctx).kind,'company',t);assert.equal(vm.runInContext('eventProfile()',c.ctx).season,'winter',t+': the holiday still gives the season')}
 {const {c,asks,b}=await walk('מסיבת חנוכה במשרד, office party, 40 איש');assert.equal(asks[0],'kindfix');assert.ok(b.includes('אירוע חברה או אירוע חג?'),b.join(' | '));const c2=await start();await c2.ctx.answer('מסיבת פורים, office party');await idle(c2);await c2.ctx.answer('אירוע חג');await idle(c2);const e=vm.runInContext('eventProfile()',c2.ctx);assert.equal(e.kind,'holiday');assert.equal(e.holiday,'purim')}
 {const {c,asks}=await walk('כנס משפחה בפסח, 40 איש');assert.ok(!asks.includes('kindfix'));assert.equal(vm.runInContext('eventProfile()',c.ctx).kind,'family')}
 for(const t of ['ארוחת ראש השנה עם כל המשפחה','ליל הסדר עם כל המשפחה','אירוע חברה בחנוכה','בר מצווה בחנוכה']){const {asks}=await walk(t);assert.ok(!asks.includes('kindfix'),t)}ok();
 // 6. kind words that were missing
 {const c=await start();for(const [t,k] of [['מסיבת הפתעה לבעלי','birthday'],['surprise party for my wife','birthday'],['חנוכת בית','family'],['baby shower','family'],['מסיבת פרישה לאבא','toast'],['ארוחה עסקית','company'],['מסיבת הפתעה לבר המצווה','mitzvah']])assert.equal((vm.runInContext('kindOf('+JSON.stringify(t)+')',c.ctx)||{}).id,k,t)}ok();
 // 7. more than 100: short and warm, in the same bubble as the next question
 {const {b}=await walk('חתונה, 150 איש');assert.ok(b[1].includes('150 אורחים, אירוע גדול! נכין רשימה ל-100 מתוך 150, ונציג ישלים איתכם את השאר.')&&b[1].endsWith('מתי האירוע, בערך?'),b[1])}ok();
 // 8. the four languages: the same six bubbles
 for(const [L,first] of [['en','a birthday party'],['ru','день рождения'],['ar','عيد ميلاد']]){const {b}=await walk(first,undefined,L);assert.equal(b.length,6,L+': '+b.join(' | '))}ok();
 // 9. the microphone: shown only with the browser's dictation; it fills the field, never sends, and stops when the answer goes
 {const c=await start();await c.ctx.answer('יום הולדת');await idle(c);assert.ok(!c.els.chctl.innerHTML.includes('id="cmic"'),'no dictation, no button')}
 {let inst;class SR{constructor(){inst=this}start(){}stop(){this.onend&&this.onend()}abort(){this.ab=1}}
  const c=await start('?live=1&chat=script',{window:{webkitSpeechRecognition:SR}});await c.ctx.answer('יום הולדת');await idle(c);vm.runInContext('drawChat()',c.ctx);assert.ok(c.els.chctl.innerHTML.includes('id="cmic" class="mic" aria-pressed="false" aria-label="לדבר במקום להקליד"'),'the button shows, as design drew it');
  vm.runInContext('chatMic()',c.ctx);assert.equal(inst.lang,'he-IL');inst.onresult({results:[[{transcript:'בערך חמישים'}]]});assert.equal(c.els.cti.value,'בערך חמישים','the words go into the field');assert.equal(c.ctx.CH.a.length,1,'nothing is sent by itself');
  await c.ctx.answer(c.els.cti.value);assert.equal(inst.ab,1,'sending stops the dictation');assert.equal(c.ctx.CH.mic,null)}ok();
 // 10. what the chat chose by itself is marked (spec #1052); engine's own PR leaves heaters and umbrellas off for a guessed outdoors
 {const g=async(t,pl)=>{const c=await start();Object.assign(c.ctx.S,pl);c.ctx.openChat();await idle(c);await c.ctx.answer(t);await idle(c);for(let i=0;i<8;i++){const x=c.ctx.CH.qs[c.ctx.CH.a.length];if(!x||x[2]==='wish')break;await c.ctx.answer((x[1]||[])[0]||'לא יודע');await idle(c)}return vm.runInContext('eventProfile()',c.ctx)};
  assert.deepEqual([...(await g('יום הולדת',{photo:'x.jpg',sample:false})).guessed],['setting','seating'],'no words, a photo that said nothing');
  assert.deepEqual([...(await g('יום הולדת',{sample:true})).guessed],['seating'],'the sample place is known');
  assert.equal((await g('יום הולדת בחצר, כולם יושבים',{photo:'x.jpg',sample:false})).guessed,undefined,'both said');
}ok();
 // 11. a photo still being read never brings the place question (a fast first sentence); a late reading replaces the guess quietly. A brit is named as said.
 {const c=await start();Object.assign(c.ctx.S,{sample:false,photo:'own.jpg'});c.ctx.CH.capWait='own.jpg';c.ctx.openChat();await idle(c);vm.runInContext("CH.capWait=S.photo",c.ctx);
  await c.ctx.answer('ברית בחורף 40 איש');await idle(c);await c.ctx.answer('בוקר');await idle(c);assert.equal(c.ctx.CH.qs[c.ctx.CH.a.length][2],'food','no place question while the photo is read');
  vm.runInContext("CH.capWait='';S.capFor=S.photo;S.capSet='indoor';seenNow()",c.ctx);const e=vm.runInContext('eventProfile()',c.ctx);assert.equal(e.setting,'indoor','the reading replaces the guess');assert.ok(!(e.guessed||[]).includes('setting'));
  await c.ctx.answer('מזנון');await idle(c);const sm=vm.runInContext('sumRows(t=>t,t=>t)',c.ctx);assert.ok(sm.includes('<em class="csl">סוג האירוע</em><span>ברית</span>'),'the summary says "ברית", not the button\'s "ברית / בריתה"')}ok();
 // 12. the chat's own outside-catalog words agree with the rep brief: a bare "במה" in a list is a stage; "קוקטייל" alone is no alcohol (spec 28.12 night)
 {const c=await start(),O=k=>vm.runInContext("OUT.find(o=>o.he==="+JSON.stringify(k)+").r",c.ctx);assert.ok(O('אוהל, במה או חופה').test('עם בר, במה, רחבת ריקודים')&&!O('אוהל, במה או חופה').test('במה מדובר?'));assert.ok(!O('ברמן ואלכוהול').test('קבלת פנים, קוקטייל')&&O('ברמן ואלכוהול').test('ערב קוקטיילים'))}ok();
 // 13. the chip "בר / בת מצווה" stays as it is in the summary, so a son is never called a bat mitzvah; a typed "בת מצווה" or "bar mitzvah" is named as said (UX 28-29.12)
 {const kn=async(t,L)=>{const {c}=await walk(t,undefined,L);return (vm.runInContext('sumRows(t=>t,t=>t)',c.ctx).match(/<em class="csl">סוג האירוע<\/em><span>([^<]*)<\/span>/)||[])[1]};
  for(const [t,L,want] of [['בר / בת מצווה',0,'בר / בת מצווה'],['Bar / bat mitzvah','en','בר / בת מצווה'],['Бар / бат-мицва','ru','בר / בת מצווה'],['بار / بات ميتسفا','ar','בר / בת מצווה'],['בת מצווה לנועה, 50 איש',0,'בת מצווה'],['בר מצווה, 60 איש',0,'בר מצווה'],['bar mitzvah for Ben','en','בר מצווה'],['бат-мицва','ru','בת מצווה']]){const got=await kn(t,L);if(want==='בר / בת מצווה')assert.ok(/^(?:בר \/ בת מצווה|Bar \/ bat mitzvah|Бар \/ бат-мицва|بار \/ بات ميتسفا)$/.test(got),t+': '+got);else assert.ok((want==='בר מצווה'?/^(?:בר מצווה|bar mitzvah|бар-мицва|بار ميتسفا)$/i:/^(?:בת מצווה|bat mitzvah|бат-мицва|بات ميتسفا)$/i).test(got),t+': '+got)}}ok();
 // 14. walk 29.12 (company 80 in Hebrew, brit 40 in Russian): a preference at the summary changes the place in four languages and the reply says so;
 // "внутри" is never "morning"; a bare "нет" is no request; the summary answer's reply comes after "רגע, בודק…"; a brit for a son or a daughter is named in en/ru/ar; "בבוקר" is translated
 {const fin=async(L,last,first='ברית לבן, 40 איש')=>{const {c}=await walk(first,undefined,L);await c.ctx.answer(last);await idle(c);await new Promise(r=>setTimeout(r,60));await idle(c);return c};
  for(const [L,t] of [[0,'לא, עדיף בפנים'],['en','no, better indoors'],['ru','нет, лучше внутри'],['ar','لا، الأفضل في الداخل']]){const c=await fin(L,t);assert.equal(c.ctx.S.event.setting,'indoor',t);assert.ok(bot(c).some(x=>/עדכנתי|Updated|обновил|حدّثت/.test(x)),t+': '+bot(c).slice(-2).join(' | '));assert.ok(!bot(c).some(x=>/^(?:נет|нет|no|לא|لا):/i.test(x)),t+': a bare no is no request')}
  assert.ok(!/בבוקר/.test(vm.runInContext("glossed('внутри')",(await start()).ctx)),'"внутри" has "утр" in it, and is no morning');
  {const c=await fin(0,'בעצם נהיה 50, וגם צריך במה','אירוע חברה, 40 איש');const b=bot(c),i=b.findIndex(x=>/^רגע, בודק/.test(x)),j=b.findIndex(x=>/^במה:/.test(x));assert.ok(i>=0&&j>i,'the stage line comes after "רגע, בודק…": '+b.slice(-3).join(' | '))}
  for(const [L,first,want] of [['ru','брит для сына, 40 гостей','Брит-мила'],['en','baby naming for our daughter, 40 guests','Baby naming'],['ru','наречение имени для дочки, 40 гостей','Наречение имени'],['en','a brit for our son, 40 guests','Brit milah']]){const {c}=await walk(first,undefined,L);c.ctx.CH.ctl='';c.ctx.drawChat();const h=unesc(c.els.chctl.innerHTML.replace(/<[^>]+>/g,' '));assert.ok(h.includes(want)&&!/\//.test((h.match(/(?:Type of event|Тип мероприятия)\s+([^\n]*?)\s+(?:Change|Изменить)/)||[])[1]||'/'),first+': '+h.slice(0,120));assert.ok(!/בבוקר|בערב|ביום/.test(h),first+': no Hebrew time word: '+h.slice(0,200))}}ok();
 console.log(`chat one turn: ${n} checks passed`)})().catch(e=>{console.error(e);process.exit(1)});
