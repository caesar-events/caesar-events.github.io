// Twenty new kinds of customers in four languages (chat team, 26.12). Before: the event's kind typed late ("תעשה מהר",
// then "חתונה" at the date question) was dropped; a memorial got no word at all; a bare "בית", "restaurant", "в ресторане"
// or "في مطعم" was not read as indoors; "in May" in English was no month; "عشاء على الطاولات" was not table service; and
// "כולם יושבים" written at the last question, after a served meal had already noted it, went to the representative.
const assert=require('assert'),vm=require('vm');
const {run,idle,unesc}=require('../tools/chat-harness.js');
const AI=b=>b.size?{ok:true,seated:80}:b.chat?{done:true,chair:'ch-byron',table:'tb-oak',extras:[],cloth:false,layout:'rows',style:'',wish:'',profile:{},reason:'x'}:null;
async function talk(say){const h=run('?live=1&chat=script',AI);h.ctx.S.guests=40;h.ctx.openChat();await idle(h);let k=0;
 for(let s=0;s<16;s++){const x=h.ctx.CH.qs[h.ctx.CH.a.length];if(!x)break;await h.ctx.answer(k<say.length?say[k++]:x[2]==='wish'?vm.runInContext('NOSKIP',h.ctx):(x[1]||[])[0]||'כן');await idle(h)}
 const l=[...h.els.chat.innerHTML.replace(/ <span class="cj"><\/span>/g,'</p><p class="cb">').matchAll(/<p class="cb([^"]*)">(.*?)<\/p>/g)].map(m=>({me:/\bme\b/.test(m[1]),t:unesc(m[2].replace(/<[^>]+>/g,'').replace(/^[^:]{0,14}:\s*/,''))}));
 return {h,l,ev:h.ctx.S.event||{},note:h.ctx.S.note}}
(async()=>{let n=0;const c=run('?live=1&chat=ai',()=>null),E=s=>vm.runInContext(s,c.ctx),J=JSON.stringify;
 for(const t of ['בית','הבית','in a restaurant','office party','hotel','в ресторане','в кафе','في مطعم','في فندق']){assert.strictEqual(E(`settingOf(glossed(${J(t)}))`),'indoor',t);n++}
 for(const [t,m] of [['in May evening',5],['late may',5],['May 5',0],['I may come',0]]){assert.strictEqual(E(`monthIn(${J(t)})`),m,t);n++}
 assert.strictEqual(E(`foodOf(glossed('عشاء على الطاولات'))`),'served','Arabic table service');n++;
 {const {ev,l}=await talk(['תעשה מהר אין לי זמן','חתונה','ביולי','בחוץ','מזנון','כולם יושבים']);assert.strictEqual(ev.kind,'wedding','a late kind is taken');assert.strictEqual(ev.season,'summer','the date question is asked again and read');assert.ok(l.some(x=>x.t==='מזל טוב!'),'the late kind gets its word');n++}
 for(const [say,line] of [[['אזכרה לאבי ז"ל','בעוד חודש','בבית','כיבוד קל','כולם יושבים'],'שלא תדעו עוד צער.'],[['поминки','в январе','дома','лёгкие закуски','все сидят'],'Примите наши соболезнования.'],[['عزاء','في يناير','في البيت','ضيافة خفيفة','الجميع جالسون'],'نشارككم أحزانكم.']]){
  const {l}=await talk(say);assert.ok(l.some(x=>x.t===line),say[0]+': '+l.map(x=>x.t).join(' | '));assert.ok(!l.some(x=>/מזל טוב|Поздравляем|مبروك|كم هذا رائع|נשמע מעולה/.test(x.t)),'no cheerful word for '+say[0]);n++}
 for(const say of [['תעשה מהר','אזכרה משפחתית','בעוד חודש','בבית','כיבוד קל','כולם יושבים'],['תעשה מהר','סעודת אבלים','בעוד חודש','בבית','כיבוד קל','כולם יושבים']]){const {l}=await talk(say);assert.ok(l.some(x=>x.t==='שלא תדעו עוד צער.'),say[1]+': '+l.map(x=>x.t).join(' | '));assert.ok(!l.some(x=>/נשמע נהדר|מזל טוב/.test(x.t)),'no cheerful word for a late '+say[1]);n++}
 for(const [say,last] of [[['חתונה','בספטמבר בערב','באולם','הגשה לשולחנות'],'כולם יושבים'],[['wedding','October evening','in a hall','plated dinner'],'everyone seated'],[['свадьба','в июне вечером','в саду','банкет'],'все сидят'],[['عزومة عائلية','في الصيف مساء','في البيت','عشاء على الطاولات'],'الجميع جالسون']]){
  const {note,l}=await talk(say.concat([last]));assert.strictEqual(note,'','"'+last+'" after a served meal adds nothing');assert.ok(l.some(x=>x.me&&x.t===last),'the bubble keeps the words');assert.ok(!l.some(x=>/לנציג|representative|представител|المندوب/.test(x.t)&&/העברתי|passed|Передал|نقلت|أرسلت/.test(x.t)),'nothing passed on: '+last);n++}
 {const {note}=await talk(['חתונה','בספטמבר בערב','באולם','הגשה לשולחנות','כולם יושבים ובר בצד']);assert.strictEqual(note,'כולם יושבים ובר בצד','a real wish beside the seating still goes on');n++}
 console.log('chat-20-customers: '+n+' checks passed');process.exit(0)})().catch(e=>{console.error(e);process.exit(1)});
