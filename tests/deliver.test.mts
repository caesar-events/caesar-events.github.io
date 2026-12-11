// Run: node --experimental-strip-types tests/deliver.test.mts  (no network: fetch is faked)
import { deliver, crmPayload, repList } from '../supabase/functions/api/deliver.ts';
const logs:any[]=[]; const calls:any[]=[];
const mk=(env:Record<string,string>, respond:(url:string,body:any,n:number)=>{status:number,body:string})=>({
  env:(k:string)=>env[k], sleep:async()=>{},
  fetch: (async (url:string, init:any)=>{const b=JSON.parse(init.body); calls.push({url,b,h:init.headers}); const r=respond(url,b,calls.length); return new Response(r.body,{status:r.status});}) as any,
  log: async (id:string,r:any)=>{logs.push(r)}, vizFile: async()=>new Uint8Array([1,2,3]), vizLink: async()=>'https://x/viz.jpg', setCrmRef: async()=>{},
});
const spec:any={orderId:'11111111-2222-3333-4444-555555555555',no:'K-111111',guests:30,date:'2026-12-24',address:'הרצל 1, חדרה',area:'sharon',areaName:'השרון',style:'יווני',layout:'',note:'<script>',lines:[{id:'tb-oval',name:'שולחן',q:4,reason:'שולחן לכל 8',origin:'picked'},{id:'buffet',name:'מזנון',q:1,reason:'מזנון לכל 40',origin:'auto'}],viz:'abc',customer:{email:'cust@example.com',phone:'0501234567'}};
// 1. nothing configured
let r=await deliver(mk({},()=>({status:200,body:'{}'})),spec); console.log('none',r,logs.map(l=>l.detail));
// 2. mail configured; customer refused 403 (sandbox), rep ok
logs.length=0;calls.length=0;
r=await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep1@example.com, bad, rep2@example.com'},(u,b)=>b.to[0]==='cust@example.com'?{status:403,body:'{"message":"You can only send testing emails to your own email address"}'}:{status:200,body:'{"id":"m1"}'}),spec);
console.log('split',r,logs.map(l=>[l.channel,l.ok,l.detail]));
const rep=calls.find(c=>c.b.to[0]==='rep1@example.com'); console.log('rep to',rep.b.to,'reply_to',rep.b.reply_to,'attachments',rep.b.attachments.map((a:any)=>a.filename),'escaped',rep.b.html.includes('&lt;script&gt;'),!rep.b.html.includes('<script>'));
// 3. 503 then ok retry
logs.length=0;calls.length=0;
r=await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},(u,b,n)=>n===1?{status:503,body:'busy'}:{status:200,body:'{"id":"m2"}'}),spec,['rep_mail']); console.log('retry',r,calls.length,logs.map(l=>l.detail));
// 4. crm
logs.length=0;calls.length=0;
r=await deliver(mk({CRM_WEBHOOK_URL:'https://crm.example.com/hook',CRM_WEBHOOK_KEY:'s'},()=>({status:200,body:'{"id":"CRM-9"}'})),spec,['crm']); console.log('crm',r,logs.map(l=>l.detail),calls[0].h.Authorization, calls[0].b.schema, calls[0].b.lines[1]);
console.log(repList('a@b.co,x'), JSON.stringify(crmPayload(spec)).length);

// 5. engine lines: unit, optional and the rep notes reach the rep email and the CRM
logs.length=0;calls.length=0;
const eng:any={...spec,eventType:'ברית',lines:[{id:'lounge',name:'פינת ישיבה',q:2,unit:'פינות',group:'lounge',optional:true,rule:'alt.lounge',reason:'פינה לכל 20',origin:'auto'}],removed:[{id:'umb',name:'שמשייה',reason:'x'}],assumptions:['עוד אין תשובה על מאווררים']};
await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com',CRM_WEBHOOK_URL:'https://crm.example.com/h'},()=>({status:200,body:'{"id":"x"}'})),eng,['rep_mail','crm']);
const rm=calls.find(c=>c.url.includes('resend')).b.html, cp=calls.find(c=>c.url.includes('crm')).b;
console.log('engine', ['× 2 פינות','הצעה, לאשר עם הלקוח','שמשייה','עוד אין תשובה','סוג האירוע: ברית'].every(t=>rm.includes(t)), cp.lines[0].optional, cp.lines[0].unit, cp.assumptions.length, cp.removed[0].name, cp.event.type);

// 6. over 100 guests: the rep email says so in the subject and on top, and the CRM gets over_max
logs.length=0;calls.length=0;
await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com',CRM_WEBHOOK_URL:'https://crm.example.com/h'},()=>({status:200,body:'{"id":"x"}'})),{...eng,guests:180,overMax:true},['rep_mail','crm']);
const om=calls.find(c=>c.url.includes('resend')).b, oc=calls.find(c=>c.url.includes('crm')).b;
console.log('overmax', om.subject.startsWith('מעל 100 אורחים'), om.html.includes('אירוע של 180 אורחים'), oc.event.over_max, crmPayload(spec).event.over_max);
