// Harder customers (chat team, 26.12, second round): a change of mind inside the kind or the food answer, a second change of
// mind about the place, two dates in one answer, impatience, "am I talking to a person?", and two things Caesar doesn't have.
// Before: "יום הולדת, רגע לא, בר מצווה" stayed a birthday; "מזנון, אה לא, הגשה לשולחנות" stayed a buffet; "לא, בכל זאת
// בחוץ" after "בעצם בפנים" was lost; "15 או 22 באוגוסט" was said back as the 15th; "זה לוקח יותר מדי זמן" went on with no word
// and "למה כל כך הרבה שאלות?" was passed to the representative; "אני מדבר עם בן אדם?" was echoed back at the end; and a DJ
// and a photographer got the same sentence twice.
const assert=require('assert'),vm=require('vm');
const {run,idle,unesc}=require('../tools/chat-harness.js');
const AI=b=>b.size?{ok:true,seated:80}:b.chat?{done:true,chair:'ch-byron',table:'tb-oak',extras:[],cloth:false,layout:'rows',style:'',wish:'',profile:{},reason:'x'}:null;
async function talk(say){const h=run('?live=1&chat=script',AI);h.ctx.S.guests=40;h.ctx.openChat();await idle(h);let k=0;
 for(let s=0;s<18;s++){const x=h.ctx.CH.qs[h.ctx.CH.a.length];if(!x)break;await h.ctx.answer(k<say.length?say[k++]:x[2]==='wish'?vm.runInContext('NOSKIP',h.ctx):(x[1]||[])[0]||'כן');await idle(h)}
 const l=[...h.els.chat.innerHTML.matchAll(/<p class="cb([^"]*)">(.*?)<\/p>/g)].map(m=>({me:/\bme\b/.test(m[1]),t:unesc(m[2].replace(/<[^>]+>/g,'').replace(/^[^:]{0,14}:\s*/,''))}));
 return {h,l,ev:h.ctx.S.event||{},note:h.ctx.S.note}}
const T=l=>l.map(x=>x.t).join(' | ');
(async()=>{let n=0;
 {const {ev,l}=await talk(['יום הולדת, רגע לא, בר מצווה','ביוני בערב','בחוץ','מזנון','כולם יושבים']);assert.strictEqual(ev.kind,'mitzvah',T(l));assert.ok(l.some(x=>x.me&&x.t==='יום הולדת, רגע לא, בר מצווה'),'the bubble keeps the words');assert.ok(!l.some(x=>/יום הולדת, איזה כיף/.test(x.t)),'no birthday word');n++}
 {const {ev}=await talk(['יום הולדת, בעצם עם כל המשפחה','בקיץ','בחוץ','מזנון','כולם יושבים']);assert.strictEqual(ev.kind,'birthday','"בעצם עם כל המשפחה" adds, it does not change the kind');n++}
 {const {ev}=await talk(['יום הולדת','בקיץ','בחוץ','מזנון, אה לא, הגשה לשולחנות','כולם יושבים']);assert.strictEqual(ev.food,'served','"אה לא" corrects the food');n++}
 {const {ev,l}=await talk(['חתונה','באוגוסט','בחוץ','בעצם בפנים','לא, בכל זאת בחוץ','מזנון','כולם יושבים']);assert.strictEqual(ev.setting,'outdoor',T(l));assert.strictEqual(ev.food,'buffet','the food question is asked again and read');assert.ok(l.filter(x=>x.t==='הבנתי שהאירוע בחוץ, ועדכנתי את זה.').length===1,'the second change is said back');n++}
 for(const [d,echo] of [['15 באוגוסט או 22 באוגוסט','אוגוסט, רשמתי.'],['15 или 22 августа','Записал: август.']]){const {l}=await talk([/[а-я]/.test(d)?'свадьба':'חתונה',d]);assert.ok(l.some(x=>x.t===echo),d+': '+T(l));assert.ok(!l.some(x=>/^15 /.test(x.t)&&!x.me),'not the 15th alone');n++}
 for(const [say,line] of [[['זה לוקח יותר מדי זמן','חתונה'],'רק כמה שאלות קצרות, כדי שהציוד יתאים לאירוע. עוד רגע נגיע למפרט.'],[['חתונה','באוגוסט','למה אתם שואלים כל כך הרבה שאלות?','בחוץ'],'רק כמה שאלות קצרות, כדי שהציוד יתאים לאירוע. עוד רגע נגיע למפרט.'],[['свадьба','это слишком долго','в августе'],'Всего несколько коротких вопросов, чтобы оборудование подошло к мероприятию. Скоро перейдём к списку.'],[['عرس','لماذا كل هذه الأسئلة','في أغسطس'],'فقط بعض الأسئلة القصيرة، لكي تناسب المعدات مناسبتكم. بعد لحظة نصل إلى القائمة.'],[['this takes too long','wedding'],'Just a few short questions, so the equipment suits your event. We\'ll get to the list in a moment.']]){
  const {l,note}=await talk(say);assert.ok(l.some(x=>x.t===line),say.join(' / ')+': '+T(l));assert.strictEqual(note,'','impatience goes to no one');n++}
 for(const q of ['אני מדבר עם בן אדם?','are you a real person?','я говорю с человеком?','هل أنت إنسان؟']){const {l,note}=await talk([q,'חתונה']);assert.ok(l.some(x=>/עוזר דיגיטלי|digital assistant|цифровой помощник|مساعد رقمي/.test(x.t)),q+': '+T(l));assert.strictEqual(note,'','not passed on: '+q);n++}
 for(const [say,line] of [[['חתונה','באוגוסט','בחוץ','מזנון','כולם יושבים','צריך גם להקה וצלם'],'מוזיקה והגברה, צלם: את אלה אני לא מוסיף לרשימה, אבל רשמתי לנציג, כדי שיתכנן מקום וחשמל.'],[['wedding','august','outside','buffet','all seated','we need a DJ and a photographer'],"Music and sound, a photographer: I don't add these to the list, but I've noted them for the representative, so they can plan space and power."],[['свадьба','в июне','на улице','фуршет','все сидят','нужен диджей и фотограф'],'Музыка и звук, фотограф: их я в список не добавляю, но записал их для представителя, чтобы он спланировал место и электричество.'],[['عرس','في يونيو','في الخارج','بوفيه','الجميع جالسون','نحتاج دي جي ومصور'],'الموسيقى والصوت، المصوّر: هذه لا أضيفها إلى القائمة، لكني سجّلتها للمندوب ليخطط للمكان والكهرباء.']]){
  const {l}=await talk(say);assert.ok(l.some(x=>x.t===line),T(l));n++}
 // round 3 (26.12): a change of mind in Russian or Arabic at a later question, "is this a real person?", "משהו קליל" for the food,
 // and short Russian answers ("др", "завтра", "стоя")
 {const {ev,l}=await talk(['свадьба','в июне','на улице','вообще-то в зале','нет, всё-таки на улице','фуршет','все сидят']);assert.strictEqual(ev.setting,'outdoor',T(l));assert.strictEqual(ev.food,'buffet','the food question comes again and is read');assert.ok(l.some(x=>x.t==='Понял, мероприятие в помещении, обновил.'),'the first change is said back');n++}
 {const {ev}=await talk(['عرس','في يونيو','في الخارج','في الحقيقة في الداخل','بوفيه','الجميع جالسون']);assert.strictEqual(ev.setting,'indoor','an Arabic change of mind at the food question');assert.strictEqual(ev.food,'buffet');n++}
 {const {l,note}=await talk(['is this a real person?','wedding']);assert.ok(l.some(x=>/digital assistant/.test(x.t)),T(l));assert.strictEqual(note,'','not passed on');n++}
 {const {ev}=await talk(['יום הולדת','בקיץ','בחוץ','משהו קליל','כולם יושבים']);assert.strictEqual(ev.food,'light','"משהו קליל" at the food question');n++}
 {const {ev}=await talk(['др','завтра','дома','закуски','стоя']);assert.strictEqual(ev.kind,'birthday','"др"');assert.ok(ev.season,'"завтра" gives a season');assert.strictEqual(ev.seating,'standing','"стоя"');n++}
 {const c=run('?live=1',()=>null),E=x=>vm.runInContext(x,c.ctx);await E('loadLang()');for(const [t,b] of [['мой др',true],['у меня др.',true],['стулья, столы и др.',false],['шатры, мебель и др',false]]){assert.strictEqual(/יום הולדת/.test(E('glossed('+JSON.stringify(t)+')')),b,t);n++}} // "и др." is "etc.", not a birthday (UX review of #837)
 console.log('chat-hard-customers: '+n+' checks passed');process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
