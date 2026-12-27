// The pre-chat in four languages (chat audit, 25.12, Noam's rules): every event type is read in Hebrew, English, Russian and
// Arabic also when the smart chat is down (the fixed questions); a seating answer in Arabic is not asked again; no style
// question, no "יווני", no price; a request that is only a question gets the answer alone, without "?:".
const assert=require('assert'),vm=require('vm');
const {drive,run}=require('../tools/chat-harness.js');
const KINDS={brit:['בריתה לבת שלי','a brit milah','брит-мила','بريت ميلا'],enlist:['מסיבת גיוס','an army send-off party','проводы в армию','حفلة توديع قبل التجنيد'],
 mitzvah:['בת מצווה','a bat mitzvah','бат-мицва','بات ميتسفا'],mimouna:['מימונה','mimouna','мимуна','ميمونة'],bachelorette:['מסיבת רווקות','a bachelorette party','девичник','حفلة توديع العزوبية'],
 toast:['הרמת כוסית','a toast for friends','встреча с тостом','حفلة نخب'],holiday:['מסיבת חנוכה','a hanukkah party','праздник хануки','عيد حانوكا'],wedding:['חתונה קטנה','a small wedding','свадьба','عرس صغير'],
 company:['אירוע חברה','a company event','корпоратив','حفل شركة'],birthday:['יום הולדת','a birthday party','день рождения','عيد ميلاد']};
const ANS=[{seating:'כולם יושבים'},{when:'in August, in the evening',place:'outside',food:'a buffet',seating:'everyone seated'},
 {when:'в августе вечером',place:'на улице',food:'фуршет',seating:'все сидят'},{when:'في أغسطس مساءً',place:'في الخارج',food:'بوفيه',seating:'الجميع جالسون'}];
(async()=>{let n=0;
 for(const [id,ws] of Object.entries(KINDS))for(let i=0;i<4;i++){const {h,got}=await drive([id,'script',60,'',ws[i],ANS[i]]);const tag=`${['he','en','ru','ar'][i]} ${ws[i]}`;
  assert.strictEqual(h.ctx.S.event.kind,id,tag+': the kind');assert.ok(!/style/.test(got.path),tag+': no style question: '+got.path);
  const qs=h.ctx.CH.qs.filter((q,j)=>!h.ctx.CH.auto[j]).map(q=>q[0]);assert.strictEqual(new Set(qs).size,qs.length,tag+': a question asked twice: '+qs.join(' | '));
  assert.ok(!/יווני|greek|греч|يوناني/i.test(h.els.chat.innerHTML+(h.ctx.S.style||'')),tag+': "יווני"');n++}
 // seating in other words
 const c=run('?live=1&chat=ai',()=>null),seat=t=>vm.runInContext(`seatsOf(glossed(${JSON.stringify(t)}))`,c.ctx);
 for(const [t,want] of [['الجميع جالسون','full'],['كلهم سيجلسون','full'],['بعضهم جالس وبعضهم واقف','mixed'],['كلهم واقفين','standing'],['все будут сидеть','full'],['все стоят','standing'],
  ['everyone stands','standing'],['most stand','standing'],['not everyone stands','mixed'],['כולם יושבים','full'],['לא כולם עומדים','mixed']]){assert.strictEqual(seat(t),want,t);n++}
 // a request that is only a question: the answer alone
 for(const [k,w,want] of [['יום הולדת','כמה זה עולה?','העברתי לנציג, והוא יחזור אליכם עם הפרטים.'],['день рождения','сколько это стоит?','העברתי לנציג, והוא יחזור אליכם עם הפרטים.'],
  ['عيد ميلاد','كم يكلف هذا؟','העברתי לנציג, והוא יחזור אליכם עם הפרטים.'],['יום הולדת','אפשר להגיע יום קודם?','העברתי לנציג, והוא יאשר לכם את מועד ההובלה.']]){
  const {got}=await drive(['q','script',40,'',k,{wish:w}]);assert.deepStrictEqual(got.replies,[want],w);n++}
 {const {got}=await drive(['q2','script',40,'','יום הולדת',{wish:'שולחן ממתקים, וכמה זה עולה?'}]);assert.ok(got.replies.every(r=>!/\?:/.test(r))&&got.replies.some(r=>/^כמה זה עולה: /.test(r)),'no "?:": '+got.replies.join(' | '));n++}
 console.log(`${n} pre-chat language checks passed`);
})().catch(e=>{console.error(e.message||e);process.exit(1)});
