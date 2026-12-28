// Written test sentences (realistic, none from a real chat) that the rules misread or asked again (release 11, 28.12): a welcome home is family, "כל אחד לוקח" is a buffet.
const assert=require('assert'),vm=require('vm'),{run,idle}=require('../tools/chat-harness.js');
(async()=>{let n=0;const c=run('?live=1&chat=script',()=>null);const k=t=>vm.runInContext(`kindOf(kindSelf(${JSON.stringify(t)})).id`,c.ctx),f=t=>vm.runInContext(`foodOf(${JSON.stringify(t)})`,c.ctx);
 for(const [t,v] of [['אנחנו עושים משהו קטן לסבתא שחוזרת מחול','family'],['מסיבה לבן שחוזר מחו"ל','family'],['יום הולדת 80 לסבתא','birthday'],['בר מצווה לנכד','mitzvah'],['ברית לנכד של סבא','brit']]){assert.equal(k(t),v,t);n++}
 for(const [t,v] of [['אוכל שכל אחד לוקח','buffet'],['כל אחת לוקחת מה שבא לה','buffet'],['כל אחד ניגש לקחת','buffet'],['הגשה לשולחנות','served']]){assert.equal(f(t),v,t);n++}
 {const h=run('?live=1&chat=script',()=>null);h.ctx.S.guests=30;h.ctx.openChat();await idle(h);await h.ctx.answer('אה כן אז זה יהיה ככה בגינה אולי שבעים איש נגיד אוכל שכל אחד לוקח');await idle(h);
  for(let i=0;i<8;i++){const q=h.ctx.CH.qs[h.ctx.CH.a.length];if(!q||q[2]==='wish')break;assert.notEqual(q[2],'food','the food was said: not asked again');await h.ctx.answer(vm.runInContext('dateStep(CH.qs[CH.a.length])',h.ctx)?'עוד לא יודעים':q[1][0]);await idle(h)}
  assert.equal(vm.runInContext('eventProfile().food',h.ctx),'buffet');n++}
 console.log(`saved sentences: ${n} checks passed`)})().catch(e=>{console.error('FAIL '+e.message);process.exit(1)});
