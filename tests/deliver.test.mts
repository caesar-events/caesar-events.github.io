// Run: node --experimental-strip-types tests/deliver.test.mts  (no network: fetch is faked). Exits non-zero on any failure.
import assert from 'node:assert/strict';
import { deliver, crmPayload, repList, repEmail, customerEmail } from '../supabase/functions/api/deliver.ts';
const logs:any[]=[]; const calls:any[]=[];
const reset=()=>{logs.length=0;calls.length=0;};
const mk=(env:Record<string,string>, respond:(url:string,body:any,n:number)=>{status:number,body:string})=>({
  env:(k:string)=>env[k], sleep:async()=>{},
  fetch: (async (url:string, init:any)=>{const b=JSON.parse(init.body); calls.push({url,b,h:init.headers}); const r=respond(url,b,calls.length); return new Response(r.body,{status:r.status});}) as any,
  log: async (id:string,r:any)=>{logs.push(r)}, vizFile: async()=>new Uint8Array([1,2,3]), vizLink: async()=>'https://x/viz.jpg', setCrmRef: async()=>{},
});
const ok=()=>({status:200,body:'{"id":"x"}'});
const spec:any={orderId:'11111111-2222-3333-4444-555555555555',no:'K-111111',guests:30,date:'2026-12-24',address:'הרצל 1, חדרה',area:'sharon',areaName:'השרון',style:'יווני',layout:'',note:'<script>',lines:[{id:'tb-oval',name:'שולחן',q:4,reason:'שולחן לכל 8',origin:'picked'},{id:'buffet',name:'מזנון',q:1,reason:'מזנון לכל 40',origin:'auto'}],viz:'abc',customer:{email:'cust@example.com',phone:'0501234567'}};
let n=0; const t=async(name:string,f:()=>Promise<void>|void)=>{reset(); await f(); n++; console.log('ok', name);};

await t('nothing configured: every channel logged, none sent', async()=>{
  const r=await deliver(mk({},ok),spec);
  assert.deepEqual(r,{rep_mail:false,customer_mail:false,crm:false});
  assert.equal(calls.length,0);
  assert.deepEqual(logs.map(l=>l.detail).sort(),['not configured: CRM_WEBHOOK_URL','not configured: REP_EMAIL','not configured: RESEND_API_KEY'].sort());
});

await t('customer refused does not stop the rep copy; bad rep address dropped; html escaped', async()=>{
  const r=await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep1@example.com, bad, rep2@example.com'},(u,b)=>b.to[0]==='cust@example.com'?{status:403,body:'{"message":"testing only"}'}:{status:200,body:'{"id":"m1"}'}),spec);
  assert.equal(r.rep_mail,true); assert.equal(r.customer_mail,false);
  const rep=calls.find(c=>c.b.to[0]==='rep1@example.com');
  assert.deepEqual(rep.b.to,['rep1@example.com','rep2@example.com']);
  assert.deepEqual(rep.b.attachments.map((a:any)=>a.filename),['caesar-event.jpg','spec-K-111111.json']);
  assert.ok(rep.b.html.includes('&lt;script&gt;') && !rep.b.html.includes('<script>'));
});

await t('unverified customer: no reply-to on the rep mail, and the rep is told to call', async()=>{
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok),spec,['rep_mail']);
  assert.equal(calls[0].b.reply_to,undefined);
  assert.ok(calls[0].b.html.includes('עוד לא אומתה'));
});

await t('verified customer: reply-to is the customer', async()=>{
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok),{...spec,customer:{...spec.customer,verified:true}},['rep_mail']);
  assert.equal(calls[0].b.reply_to,'cust@example.com');
  assert.ok(calls[0].b.html.includes('התשובה תגיע ישר ללקוח'));
});

await t('customer mail replies to the first rep', async()=>{
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com,rep2@example.com'},ok),spec,['customer_mail']);
  assert.deepEqual(calls[0].b.to,['cust@example.com']); assert.equal(calls[0].b.reply_to,'rep@example.com');
});

await t('503 is tried once more', async()=>{
  const r=await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},(u,b,i)=>i===1?{status:503,body:'busy'}:{status:200,body:'{"id":"m2"}'}),spec,['rep_mail']);
  assert.equal(r.rep_mail,true); assert.equal(calls.length,2); assert.equal(logs[0].detail,'sent m2');
});

await t('400 is not retried', async()=>{
  const r=await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},()=>({status:400,body:'bad'})),spec,['rep_mail']);
  assert.equal(r.rep_mail,false); assert.equal(calls.length,1);
});

await t('crm gets the versioned payload with the key', async()=>{
  const r=await deliver(mk({CRM_WEBHOOK_URL:'https://crm.example.com/hook',CRM_WEBHOOK_KEY:'s'},()=>({status:200,body:'{"id":"CRM-9"}'})),spec,['crm']);
  assert.equal(r.crm,true); assert.equal(logs[0].detail,'crm ref CRM-9');
  assert.equal(calls[0].h.Authorization,'Bearer s'); assert.equal(calls[0].b.schema,'caesar-spec/1');
  assert.equal(calls[0].b.lines[1].origin,'auto'); assert.equal(calls[0].b.lines[1].qty,1);
});

await t('crm address must be https', async()=>{
  const r=await deliver(mk({CRM_WEBHOOK_URL:'http://crm.example.com'},ok),spec,['crm']);
  assert.equal(r.crm,false); assert.equal(calls.length,0);
});

await t('repList keeps valid addresses, at most 5', ()=>{
  assert.deepEqual(repList('a@b.co,x'),['a@b.co']);
  assert.equal(repList(Array.from({length:8},(_,i)=>`r${i}@b.co`).join(',')).length,5);
  assert.deepEqual(repList(undefined),[]);
});

const eng:any={...spec,eventType:'ברית',lines:[{id:'lounge',name:'פינת ישיבה',q:2,unit:'פינות',group:'lounge',optional:true,rule:'alt.lounge',reason:'פינה לכל 20',origin:'auto'},{id:'bar',name:'בר',q:1,reason:'הלקוח ביקש',origin:'picked'}],removed:[{id:'umb',name:'שמשייה',reason:'x'}],assumptions:['עוד אין תשובה על מאווררים']};

await t('engine lines: unit, optional, rule, removed and assumptions reach the rep and the crm', async()=>{
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com',CRM_WEBHOOK_URL:'https://crm.example.com/h'},ok),eng,['rep_mail','crm']);
  const rm=calls.find(c=>c.url.includes('resend')).b.html, cp=calls.find(c=>c.url.includes('crm')).b;
  for (const s of ['× 2 פינות','הצעה, לאשר עם הלקוח','alt.lounge','שמשייה','עוד אין תשובה','סוג האירוע: ברית','הלקוח ביקש']) assert.ok(rm.includes(s), s);
  assert.equal(cp.lines[0].optional,true); assert.equal(cp.lines[0].unit,'פינות'); assert.equal(cp.assumptions.length,1);
  assert.equal(cp.removed[0].name,'שמשייה'); assert.equal(cp.event.type,'ברית');
});

await t('customer copy speaks to the customer and hides the rule ids', ()=>{
  const h=customerEmail(eng,'').html;
  assert.ok(h.includes('בחרתם') && !h.includes('הלקוח ביקש'));
  assert.ok(h.includes('לאישורכם') && h.includes('הוספנו'));
  assert.ok(!h.includes('alt.lounge'));
});

await t('over 100 guests: subject, banner and crm flag', async()=>{
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com',CRM_WEBHOOK_URL:'https://crm.example.com/h'},ok),{...eng,guests:180,overMax:true},['rep_mail','crm']);
  const om=calls.find(c=>c.url.includes('resend')).b, oc=calls.find(c=>c.url.includes('crm')).b;
  assert.ok(om.subject.startsWith('מעל 100 אורחים')); assert.ok(om.html.includes('אירוע של 180 אורחים'));
  assert.equal(oc.event.over_max,true); assert.equal(crmPayload(spec).event.over_max,false);
  assert.ok(!repEmail(spec,'').subject.startsWith('מעל'));
});

await t('the picture is asked for in the customer\'s folder', async()=>{
  const seen:any[]=[]; const d:any=mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok);
  d.vizFile=async(v:string,o?:string)=>{seen.push(['file',v,o]);return new Uint8Array([1])}; d.vizLink=async(v:string,o?:string)=>{seen.push(['link',v,o]);return 'https://x/y.jpg'};
  await deliver(d,{...spec,userId:'u-1'},['rep_mail']);
  assert.deepEqual(seen,[['file','abc','u-1'],['link','abc','u-1']]);
  assert.ok(calls[0].b.html.includes('https://x/y.jpg'));
});

await t('customer copy shows tableware as one line; rep copy keeps every piece', ()=>{
  const tw:any={...spec,lines:[{id:'plate',name:'צלחת (סט יהב)',q:60,group:'tableware',optional:true,origin:'auto'},{id:'fork',name:'מזלג (מתוך סט סכו״ם יהב)',q:30,group:'tableware',optional:true,origin:'auto'},{id:'tb-oval',name:'שולחן',q:4,group:'tables',origin:'picked'}]};
  const c=customerEmail(tw,'').html, r=repEmail(tw,'').html;
  assert.ok(c.includes('כלי אוכל לאורחים') && c.includes('צלחת 60, מזלג 30') && c.includes('× 2 סוגים') && !c.includes('סט יהב'));
  assert.ok(r.includes('צלחת (סט יהב)') && r.includes('מזלג (מתוך סט סכו״ם יהב)') && !r.includes('כלי אוכל לאורחים'));
});


await t('customer name: shown and escaped in the rep email, in its subject, and in the CRM payload; absent stays absent', async()=>{
  const named={...spec,customer:{...spec.customer,name:'דנה <b>כהן</b>'}};
  const m=repEmail(named,'');
  assert.ok(m.html.includes('שם: <b>דנה &lt;b&gt;כהן&lt;/b&gt;</b>'));
  assert.ok(m.subject.includes('דנה <b>כהן</b>'));
  assert.equal(crmPayload(named).customer.name,'דנה <b>כהן</b>');
  assert.ok(!repEmail(spec,'').html.includes('שם: '));
  assert.equal(crmPayload(spec).customer.name,null);
});

await t('crm: one more try on 5xx with the same Idempotency-Key; a 4xx is not tried again', async()=>{
  reset();
  let r=await deliver(mk({CRM_WEBHOOK_URL:'https://crm.example.com/h'},(u,b,n)=>n===1?{status:503,body:''}:{status:200,body:'{"id":"L-7"}'}),spec,['crm']);
  assert.equal(r.crm,true); assert.equal(calls.length,2); assert.equal(calls[0].h['Idempotency-Key'],spec.orderId); assert.equal(calls[1].h['Idempotency-Key'],spec.orderId);
  reset();
  r=await deliver(mk({CRM_WEBHOOK_URL:'https://crm.example.com/h'},()=>({status:400,body:''})),spec,['crm']);
  assert.equal(r.crm,false); assert.equal(calls.length,1); assert.equal(logs[0].detail,'refused 400');
  reset();
  r=await deliver(mk({CRM_WEBHOOK_URL:'https://crm.example.com/h'},()=>({status:502,body:''})),spec,['crm']);
  assert.equal(r.crm,false); assert.equal(calls.length,2);
});

await t('picture not saved yet: one more look after 2 s, then it is attached; still missing goes without it', async()=>{
  reset(); let looks=0; const slept:number[]=[];
  const d:any={...mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok), sleep:async(ms:number)=>{slept.push(ms)}, vizFile:async()=>(++looks===1?null:new Uint8Array([9]))};
  assert.equal((await deliver(d,spec,['rep_mail'])).rep_mail,true);
  assert.equal(looks,2); assert.deepEqual(slept,[2000]); assert.ok(calls[0].b.attachments.some((a:any)=>a.filename==='caesar-event.jpg'));
  reset(); looks=0; slept.length=0;
  const d2:any={...d, vizFile:async()=>{looks++;return null}};
  assert.equal((await deliver(d2,spec,['rep_mail'])).rep_mail,true);
  assert.equal(looks,2); assert.ok(!calls[0].b.attachments.some((a:any)=>a.filename==='caesar-event.jpg'));
  reset(); looks=0; slept.length=0;
  await deliver({...d, vizFile:async()=>{looks++;return new Uint8Array([1])}},spec,['rep_mail']);
  assert.equal(looks,1); assert.deepEqual(slept,[]);
});

await t('rep email: call-back line on top, type and area in the subject, the chat details in mail and crm', async()=>{
  const s2={...spec,eventType:'בר / בת מצווה',note:'שולחן אבירים',details:{season:'summer',time:'evening',setting:'outdoor',food:'buffet',seating:'mixed'}};
  const m=repEmail(s2,'');
  assert.equal(m.subject,'מפרט חדש K-111111 · בר / בת מצווה · 30 אורחים · '+m.subject.split(' · ')[3]+' · השרון');
  const top=m.html.indexOf('לחזור ללקוח'), list=m.html.indexOf('<h2 style="font-size:17px;margin:0 0 6px">הציוד');
  assert.ok(top>0 && top<list && m.html.indexOf('קיץ, בערב · בחוץ · מזנון · חלק יושבים וחלק עומדים')<list);
  assert.ok(m.html.indexOf('הלקוח ביקש:</b> שולחן אבירים')<list && !m.html.includes('בקשה מיוחדת של הלקוח'));
  assert.deepEqual(crmPayload(s2).event.details,{season:'summer',time:'evening',setting:'outdoor',food:'buffet',seating:'mixed'});
  assert.deepEqual(crmPayload(spec).event.details,{season:null,time:null,setting:null,food:null,seating:null});
  assert.ok(!repEmail({...spec,note:''},'').html.includes('הלקוח ביקש'));
});

await t('rep email: the customer\'s request appears once, in the top box; the name leads the call-back line', ()=>{
  const m=repEmail({...spec,note:'שולחן אבירים ארוך',customer:{...spec.customer,name:'דנה'}},'');
  assert.equal(m.html.split('שולחן אבירים ארוך').length-1,1);
  assert.ok(m.html.includes('לחזור לדנה:') && !m.html.includes('בקשה מיוחדת'));
  assert.ok(repEmail(spec,'').html.includes('לחזור ללקוח:'));
});

console.log(`deliver: ${n} tests passed`);
