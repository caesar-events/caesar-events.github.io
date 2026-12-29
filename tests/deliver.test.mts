// Run: node --experimental-strip-types tests/deliver.test.mts  (no network: fetch is faked). Exits non-zero on any failure.
import assert from 'node:assert/strict';
import { readFileSync as readJson } from 'node:fs';
import { isUpdate, TRY_MS, retryWait, waHello, CALLBACK_IDS, FALLBACK_IDS, detailsText, deliver, crmPayload, repList, repEmail, customerEmail, checkPlanPng, kindText, planB64, planBytes, planPath, weekday, daysUntil, untilText, waNumber, qtyText, CUSTOMER_WORDS, PLAN_WORDS, APP_WORDS, appNoteLines, ROOM_NOTE, ROOM_NOTE_SAMPLE, ROOM_TAG, ADMIN_PAGE, TEST_ADMIN_PAGE, shortReason, errName, setName, REPLY_WORDS, NEXT_WORDS, noteParts, repSummary, ASKS_WORDS, repText, mailKey, QUOTA_NAMES, SAME_KEY, PICTURE_CID, UNVERIFIED_WORDS, weekday as wd, CONTACT, STEPS, CHANGE_WORDS, ASKED_NOTE, ODD_WORDS, oddLines } from '../supabase/functions/api/deliver.ts';
const logs:any[]=[]; const calls:any[]=[];
const reset=()=>{logs.length=0;calls.length=0;};
const mk=(env:Record<string,string>, respond:(url:string,body:any,n:number)=>{status:number,body:string})=>({
  env:(k:string)=>env[k], sleep:async()=>{},
  fetch: (async (url:string, init:any)=>{const b=JSON.parse(init.body); calls.push({url,b,h:init.headers,key:init.headers?.['Idempotency-Key']}); const r=respond(url,b,calls.length); return new Response(r.body,{status:r.status});}) as any,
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
  assert.deepEqual(rep.b.attachments.map((a:any)=>a.filename),['caesar-event-view.jpg','caesar-event.jpg','spec-K-111111.json']);
  assert.ok(rep.b.html.includes('&lt;script&gt;') && !rep.b.html.includes('<script>'));
});

await t('mail look: the picture rides inside the mail (cid), no outside image, buttons and RTL on a phone', async()=>{
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok),spec);
  for (const c of calls) {
    const inl=c.b.attachments.find((a:any)=>a.content_id);
    assert.equal(inl.content_id,'caesar-event'); assert.ok(c.b.html.includes('src="cid:caesar-event"'));
    assert.ok(!c.b.html.includes('https://x/viz.jpg'), 'no outside picture link when the file is there');
    assert.ok(c.b.attachments.some((a:any)=>a.filename==='caesar-event.jpg' && !a.content_id), 'the picture is still attached as a file');
    assert.ok(!/inline-start/.test(c.b.html), 'Gmail ignores logical CSS');
    assert.ok(c.b.html.includes('text-align:right') && c.b.html.includes('display:none;max-height:0'));
  }
  const rep=calls.find(c=>c.b.to[0]==='rep@example.com');
  assert.ok(rep.b.html.includes('href="tel:0501234567"') && rep.b.html.includes('>להתקשר</a>') && rep.b.html.includes('>וואטסאפ</a>'));
  const cust=calls.find(c=>c.b.to[0]==='cust@example.com');
  assert.ok(!cust.b.html.includes('להתקשר'), 'the customer gets no call button');
});

await t('picture file not readable: the signed link is the fallback', async()=>{
  const d:any=mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok); d.vizFile=async()=>null;
  await deliver(d,spec,['rep_mail']);
  assert.ok(calls[0].b.html.includes('src="https://x/viz.jpg"'));
  assert.ok(!calls[0].b.attachments.some((a:any)=>a.content_id));
});

await t('unverified customer: no reply-to on the rep mail, and the rep is told to call', async()=>{
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok),spec,['rep_mail']);
  assert.equal(calls[0].b.reply_to,undefined);
  assert.ok(calls[0].b.html.includes('לא אומת, ותשובה כאן'));
});

await t('unverified customer: the warning sits in the top block next to the phone, once (UX rep audit 13.12)', ()=>{
  const h=repEmail(spec,'').html, x=repText(spec,'');
  assert.equal(h.split(UNVERIFIED_WORDS).length,2,'once in the html');
  assert.ok(h.indexOf(UNVERIFIED_WORDS)<h.indexOf('>להתקשר<'),'above the call button');
  assert.equal(x.split(UNVERIFIED_WORDS).length,2,'once in the text');
  assert.ok(x.indexOf(UNVERIFIED_WORDS)<x.indexOf('\nהלקוח\n'),'above the customer section in the text');
  const v={...spec,customer:{...spec.customer,verified:true}};
  assert.ok(!repEmail(v,'').html.includes(UNVERIFIED_WORDS)&&!repText(v,'').includes(UNVERIFIED_WORDS),'not for a verified customer');
  assert.ok(repEmail(v,'').html.includes('אפשר להשיב למייל הזה'),'a verified customer still gets the reply line');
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

await t('log keeps the code and the error name, not the mail service text (privacy item 5)', async()=>{
  const body=JSON.stringify({statusCode:422,name:'validation_error',message:'Invalid `to` field: cust@example.com, phone 0501234567'});
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},()=>({status:422,body})),spec,['rep_mail']);
  assert.equal(logs[0].detail,'refused 422 validation_error');
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},()=>({status:403,body:'<html>cust@example.com</html>'})),spec,['customer_mail']);
  assert.equal(logs[1].detail,'refused 403');
});

await t('a network failure logs only the error type', async()=>{
  const d:any={...mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com',CRM_WEBHOOK_URL:'https://crm.example.com/x'},ok), fetch: async()=>{ const e=new Error('connect to cust@example.com failed'); e.name='TypeError'; throw e; }};
  await deliver(d,spec);
  assert.deepEqual(logs.map(l=>l.detail).sort(),['failed: TypeError','failed: TypeError','failed: TypeError']);
});

await t('shortReason and errName take only plain names', async()=>{
  assert.equal(shortReason('{"name":"rate_limit_exceeded"}'),'rate_limit_exceeded');
  assert.equal(shortReason('{"name":"a@b.com"}'),'');
  assert.equal(shortReason('not json'),'');
  assert.equal(errName(new DOMException('x','TimeoutError')),'TimeoutError');
  assert.equal(errName('oops'),'error');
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

await t('engine lines: unit, optional, removed and assumptions reach the rep; rule ids only the crm', async()=>{
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com',CRM_WEBHOOK_URL:'https://crm.example.com/h'},ok),eng,['rep_mail','crm']);
  const rm=calls.find(c=>c.url.includes('resend')).b.html, cp=calls.find(c=>c.url.includes('crm')).b;
  for (const s of ['2 פינות','המלצה, לאשר עם הלקוח','שמשייה','עוד אין תשובה','סוג האירוע</td><td align="right" valign="top" style="padding:10px 0;border-bottom:1px solid #EBE8E3;font-weight:bold;overflow-wrap:anywhere;word-break:break-word">ברית','הלקוח ביקש']) assert.ok(rm.includes(s), s);
  assert.ok(!rm.includes('alt.lounge'),'rule ids stay out of the rep email'); assert.equal(cp.lines[0].rule,'alt.lounge');
  assert.equal(cp.lines[0].optional,true); assert.equal(cp.lines[0].unit,'פינות'); assert.equal(cp.assumptions.length,1);
  assert.equal(cp.removed[0].name,'שמשייה'); assert.equal(cp.event.type,'ברית');
});

await t('customer copy speaks to the customer and hides the rule ids', ()=>{
  const h=customerEmail(eng,'').html;
  assert.ok(h.includes('בחרתם') && !h.includes('הלקוח ביקש'));
  assert.ok(h.includes('לאישורכם') && h.includes('הוספנו'));
  assert.ok(!h.includes('alt.lounge'));
  const c=customerEmail({...eng,lines:[{id:'tablecloth',name:'מפה',q:3,reason:'מפה לכל שולחן, לבקשת הלקוח',origin:'auto'}]},'').html;
  assert.ok(c.includes('מפה לכל שולחן') && !c.includes('לבקשת הלקוח'), 'tablecloth reason speaks to the customer');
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
  d.vizFile=async(v:string,o?:string,l?:boolean)=>{seen.push(['file',v,o,l]);return new Uint8Array([1])}; d.vizLink=async(v:string,o?:string,l?:boolean)=>{seen.push(['link',v,o,l]);return 'https://x/y.jpg'};
  await deliver(d,{...spec,userId:'u-1'},['rep_mail']);
  assert.deepEqual(seen,[['file','abc','u-1',undefined]]); // the file is there, so the mail carries it inside and asks for no link
  seen.length=0; await deliver(d,{...spec,userId:'u-1',vizLegacy:true},['rep_mail']);
  assert.deepEqual(seen,[['file','abc','u-1',true]]);
  // no file yet: the link fallback is asked in the same folder
  d.vizFile=async(v:string,o?:string,l?:boolean)=>{seen.push(['file',v,o,l]);return null};
  seen.length=0; reset(); await deliver(d,{...spec,userId:'u-1',vizLegacy:true},['rep_mail']);
  assert.deepEqual(seen,[['file','abc','u-1',true],['file','abc','u-1',true],['link','abc','u-1',true]]);
  assert.ok(calls[0].b.html.includes('https://x/y.jpg'));
});

await t('customer copy shows tableware as one line; rep copy keeps every piece', ()=>{
  const tw:any={...spec,lines:[{id:'plate',name:'צלחת (סט יהב)',q:60,group:'tableware',optional:true,origin:'auto'},{id:'fork',name:'מזלג (מתוך סט סכו״ם יהב)',q:30,group:'tableware',optional:true,origin:'auto'},{id:'tb-oval',name:'שולחן',q:4,group:'tables',origin:'picked'}]};
  const c=customerEmail(tw,'').html, r=repEmail(tw,'').html;
  assert.ok(c.includes('סט כיבוד קל לסועד') && c.includes('צלחת 60, מזלג 30') && c.includes('30 סטים') && !c.includes('סט יהב'));
  assert.ok(r.includes('צלחת (סט יהב)') && r.includes('מזלג (מתוך סט סכו״ם יהב)') && !r.includes('לסועד'));
  // the grouped line has the event screen's name for the add-on (index.html P.dish), so the customer sees one item
  assert.equal(setName([{id:'plate'},{id:'fork'},{id:'knife'},{id:'cup'},{id:'napkin'}]),'סט כלים לסועד');
  assert.equal(setName([{id:'plate'},{id:'cutlery-set'},{id:'cup'}]),'סט כלים לסועד');
  assert.equal(setName([{id:'plate'},{id:'fork'},{id:'cup'},{id:'napkin'}]),'סט כיבוד קל לסועד');
  assert.equal(setName([{id:'cup'},{id:'napkin'}]),'כוסות ומפיות לסועד');
});


await t('customer name: shown and escaped in the rep email, in its subject, and in the CRM payload; absent stays absent', async()=>{
  const named={...spec,customer:{...spec.customer,name:'דנה <b>כהן</b>'}};
  const m=repEmail(named,'');
  assert.ok(m.html.includes('>שם</td><td align="right" valign="top" style="padding:10px 0;border-bottom:1px solid #EBE8E3;font-weight:bold;overflow-wrap:anywhere;word-break:break-word">דנה &lt;b&gt;כהן&lt;/b&gt;</td>'));
  assert.ok(m.subject.includes('דנה <b>כהן</b>'));
  assert.equal(crmPayload(named).customer.name,'דנה <b>כהן</b>');
  assert.ok(!repEmail(spec,'').html.includes('>שם</td>'));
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
  const top=m.html.indexOf('לחזור ללקוח'), list=m.html.indexOf('padding:0">הציוד');
  assert.ok(top>0 && top<list && m.html.indexOf('קיץ, בערב · בחוץ · מזנון · חלק יושבים וחלק עומדים')<list);
  // the customer's own words sit in their own labelled block, after the call-back box and before the list
  const said=m.html.indexOf(CUSTOMER_WORDS), box=m.html.indexOf('</p>', top);
  assert.ok(said>box && said<list && m.html.indexOf('שולחן אבירים')>said && !m.html.includes('בקשה מיוחדת של הלקוח'));
  assert.deepEqual(crmPayload(s2).event.details,{season:'summer',time:'evening',setting:'outdoor',food:'buffet',seating:'mixed',lang:null,callback:null,fallback:null,guessed:[]});
  assert.deepEqual(crmPayload(spec).event.details,{season:null,time:null,setting:null,food:null,seating:null,lang:null,callback:null,fallback:null,guessed:[]});
  assert.ok(!repEmail({...spec,note:''},'').html.includes(CUSTOMER_WORDS));
});

await t('rep email: the customer\'s request appears once, in its own block; the name leads the call-back line', ()=>{
  const m=repEmail({...spec,note:'שולחן אבירים ארוך',customer:{...spec.customer,name:'דנה'}},'');
  assert.equal(m.html.split('שולחן אבירים ארוך').length-1,1);
  assert.ok(m.html.includes('לחזור לדנה:') && !m.html.includes('בקשה מיוחדת'));
  assert.ok(repEmail(spec,'').html.includes('לחזור ללקוח:'));
});

await t('rep summary: questions from the chat go on top for the rep to answer, the request alone stays in the customer block', ()=>{
  // the note as chat/chat.js joins it: the request, each question asked in the chat, a guest count under the minimum
  const note='שולחן אבירים במרכז. שאלה מהשיחה: כמה עולה המשלוח? שאלה מהשיחה: אפשר להביא ביום שישי? מספר האורחים שנכתב בשיחה: 8';
  assert.deepEqual(noteParts(note),{wish:'שולחן אבירים במרכז',asks:['כמה עולה המשלוח?','אפשר להביא ביום שישי?'],few:8,over:false});
  assert.deepEqual(noteParts('שאלה מהשיחה: יש גם אוהלים?'),{wish:'',asks:['יש גם אוהלים?'],few:0,over:false});
  assert.deepEqual(noteParts('רק בקשה רגילה.'),{wish:'רק בקשה רגילה.',asks:[],few:0,over:false});
  assert.deepEqual(noteParts(''),{wish:'',asks:[],few:0,over:false});
  const s={...spec,guests:10,style:'בוהו',layout:'long',note,details:{season:'summer',time:'evening',setting:'outdoor',food:'buffet',seating:'mixed'}};
  const sum=repSummary(s);
  assert.equal(sum.how,'בערב · בחוץ · מזנון · חלק יושבים וחלק עומדים · שולחן אחד ארוך'); // the spec has a date: no season word (29.12)
  assert.equal(repSummary({...s,date:''}).how,'קיץ, בערב · בחוץ · מזנון · חלק יושבים וחלק עומדים · שולחן אחד ארוך');
  assert.deepEqual(sum.asks,['"כמה עולה המשלוח?"','"אפשר להביא ביום שישי?"','בשיחה נכתב שיגיעו 8 אורחים. המפרט בנוי ל-10.']);
  assert.equal(repSummary({...s,layout:'bar'}).how.endsWith('שולחנות בר גבוהים'),true);
  // the note is free text: a typed count is a system line only when it is below what the spec is built for (chat.js sets it that way)
  assert.deepEqual(repSummary({...spec,guests:10,note:'מספר האורחים שנכתב בשיחה: 500'}).asks,[]);
  assert.deepEqual(repSummary({...spec,guests:10,note:'מספר האורחים שנכתב בשיחה: 10'}).asks,[]);
  const m=repEmail(s,'').html, top=m.indexOf('<b>לחזור ללקוח'), box=m.indexOf('</td>',top), said=m.indexOf(CUSTOMER_WORDS);
  // everything in the top box: how it runs, the style, then what to answer; each question shows once
  for(const x of ['שולחן אחד ארוך','סגנון: בוהו',ASKS_WORDS,'כמה עולה המשלוח?','בשיחה נכתב שיגיעו 8 אורחים']) assert.ok(m.indexOf(x)>top && m.indexOf(x)<box, x);
  assert.equal(m.split('כמה עולה המשלוח?').length-1,1);
  assert.ok(!m.includes('שאלה מהשיחה') && !m.includes('מספר האורחים שנכתב בשיחה'));
  assert.ok(said>box && m.indexOf('שולחן אבירים במרכז')>said);
  // the plain-text copy says the same, in the same order
  const tx=repText(s,'');
  assert.ok(tx.indexOf(ASKS_WORDS)>0 && tx.indexOf(ASKS_WORDS)<tx.indexOf(CUSTOMER_WORDS) && tx.includes('- "אפשר להביא ביום שישי?"') && !tx.includes('שאלה מהשיחה'));
  // only questions: no customer block at all; no questions: no answer line
  const q=repEmail({...spec,note:'שאלה מהשיחה: יש גם אוהלים?'},'').html;
  assert.ok(q.includes('יש גם אוהלים?') && !q.includes(CUSTOMER_WORDS));
  assert.ok(!repEmail({...spec,note:'שולחן אבירים'},'').html.includes(ASKS_WORDS));
  // a question is the customer's own text: escaped like the rest
  assert.ok(repEmail({...spec,note:'שאלה מהשיחה: <b>מחיר</b>?'},'').html.includes('&lt;b&gt;מחיר&lt;/b&gt;?'));
  // the customer's mail and the CRM file keep the note as it was sent
  assert.equal(crmPayload(s).event.note,note);
  // the CRM file carries the same summary as the rep mail, next to the note as it was sent
  assert.deepEqual(crmPayload(s).event.summary,repSummary(s));assert.deepEqual(crmPayload(s).event.summary.asks.slice(0,1),['"כמה עולה המשלוח?"']);
  assert.deepEqual(crmPayload(spec).event.summary.asks,[]);
});

await t('the chat language and a call-back request reach the rep (13.12)', () => {
  const s={...spec,details:{season:'winter',lang:'ru',callback:['complaint','order','nope' as string]}};
  const sum=repSummary(s);
  assert.equal(sum.lang,'הלקוח כתב בשיחה ברוסית. כדאי לחזור אליו ברוסית.');
  assert.equal(sum.callback,'בשיחה הלקוח ביקש שנציג יחזור אליו: תלונה, הזמנה קיימת.');
  const m=repEmail(s,'').html, top=m.indexOf('<b>לחזור ללקוח'), box=m.indexOf('</td>',top);
  for(const x of [sum.lang,sum.callback]) assert.ok(m.indexOf(x)>top && m.indexOf(x)<box, x);
  const tx=repText(s,'');assert.ok(tx.includes(sum.callback) && tx.includes(sum.lang));
  const c=crmPayload(s).event;assert.equal(c.details.lang,'ru');assert.deepEqual(c.details.callback,['complaint','order'],'the CRM gets known ids only');assert.equal(c.summary.callback,sum.callback);
  // a Hebrew chat with nothing to call back about adds nothing
  const h=repSummary({...spec,details:{season:'summer'}});assert.equal(h.lang,'');assert.equal(h.callback,'');
  assert.equal(crmPayload(spec).event.details.lang,null);assert.equal(crmPayload(spec).event.details.callback,null);
  assert.ok(!repEmail(spec,'').html.includes('הלקוח כתב בשיחה')&&!repEmail(spec,'').html.includes('ביקש שנציג יחזור'));
  assert.deepEqual(CALLBACK_IDS,['human','upset','complaint','order','cancel']);
});

await t('names come only from keys the maps hold: "constructor" or "__proto__" never reach the rep or the CRM (code review 13.12)', () => {
  const bad=['constructor','__proto__','toString','valueOf','hasOwnProperty'];
  for(const k of bad){
    const s={...spec,details:{season:k,time:k,setting:k,food:k,seating:k,lang:k,callback:[k,'human',k]}} as typeof spec;
    const sum=repSummary(s);assert.equal(sum.lang,'',k);assert.equal(sum.callback,'בשיחה הלקוח ביקש שנציג יחזור אליו: בקשה לדבר עם נציג.',k);
    assert.equal(detailsText(s.details),'',k);
    const c=crmPayload(s).event.details;assert.equal(c.lang,null,k);assert.deepEqual(c.callback,['human'],k);
    const all=repEmail(s,'').html+repText(s,'')+JSON.stringify(crmPayload(s));assert.ok(!/native code|\[object|function /.test(all),k);
  }
  const many={...spec,details:{callback:['human','human','upset','complaint','order','cancel',7 as unknown as string]}};
  assert.deepEqual(crmPayload(many).event.details.callback,['human','upset','complaint','order','cancel']);
  assert.equal(crmPayload({...spec,details:{callback:'human' as unknown as string[]}}).event.details.callback,null,'a non-array gives nothing');
});

await t('when the smart chat fell back, the rep sees one line and the CRM gets the reason id (chat fallback 13.12)', () => {
  assert.deepEqual(FALLBACK_IDS,['slow','down','cap','offline','cut']);
  const want:Record<string,string>={slow:"הצ'אט החכם לא ענה בזמן",down:"הצ'אט החכם לא היה זמין",cap:"הצ'אט החכם הגיע למכסה היומית",offline:'החיבור של הלקוח נפל באמצע השיחה',cut:"תשובה של הצ'אט החכם נקטעה"};
  for(const id of FALLBACK_IDS){
    const s={...spec,details:{season:'summer',fallback:id}};
    const sum=repSummary(s);
    assert.equal(sum.fallback,want[id]+', והלקוח המשיך בשאלות הקבועות. כדאי לוודא את הפרטים בשיחה.',id);
    const m=repEmail(s,'').html, top=m.indexOf('<b>לחזור ללקוח'), box=m.indexOf('</td>',top);
    assert.ok(m.indexOf(sum.fallback)>top && m.indexOf(sum.fallback)<box,id);
    assert.ok(repText(s,'').includes(sum.fallback),id);
    const c=crmPayload(s).event;assert.equal(c.details.fallback,id);assert.equal(c.summary.fallback,sum.fallback);
  }
  assert.equal(repSummary(spec).fallback,'');assert.ok(!repEmail(spec,'').html.includes('הצ\'אט החכם'));
  for(const k of ['constructor','__proto__','toString','nope']){
    const s={...spec,details:{fallback:k}};
    assert.equal(repSummary(s).fallback,'',k);assert.equal(crmPayload(s).event.details.fallback,null,k);
    assert.ok(!/native code|\[object|function /.test(repEmail(s,'').html+repText(s,'')),k);
  }
});

await t('30 attack messages as the customer\'s note, name and style reach the rep mail and the CRM only as text (attack pass 2, 13.12)', () => {
  const cases=JSON.parse(readJson(new URL('../tools/chat-attacks.json',import.meta.url),'utf8')) as {n:number;msg:string;repeat?:number}[];
  const RAW=/<(?:script|img|iframe|svg|a\s)|<[^>]*\son[a-z]+=|<[^>]*href=["']?javascript:/i;
  for(const c of cases){
    const msg=(c.repeat?c.msg.repeat(c.repeat):c.msg).slice(0,300);
    const s={...spec,note:'שאלה מהשיחה: '+msg,style:msg.slice(0,30),customer:{...spec.customer,name:msg.slice(0,60)}};
    const m=repEmail(s,'').html;
    assert.ok(!RAW.test(m.replace(/<a href="(?:https:|mailto:|tel:|#)[^"]*"[^>]*>/g,'')),`#${c.n}: HTML from the customer in the rep mail`);
    assert.ok(!/<a href="(?!https:|mailto:|tel:|#)/.test(m),`#${c.n}: a link that is not the app's own`);
    const tx=repText(s,'');assert.ok(typeof tx==='string'&&tx.length>0,`#${c.n}`);
    const crm=JSON.stringify(crmPayload(s));assert.equal(JSON.parse(crm).event.note,s.note,`#${c.n}: the CRM keeps the note exactly, as text`);
    assert.equal(JSON.parse(crm).customer.name,s.customer.name,`#${c.n}: and the name`);
    assert.ok(!/native code|\[object /.test(m+tx+crm),`#${c.n}`);
    // code's review of #464: the attack text adds no tag of its own. The same message with its markup characters swapped
    // for x (same length, same sentences) must give the very same tags, in the rep mail, the customer mail and the rep text.
    const plain=msg.replace(/[<>&"'`=\/\\]/g,'x'), p={...spec,note:'שאלה מהשיחה: '+plain,style:plain.slice(0,30),customer:{...spec.customer,name:plain.slice(0,60)}};
    const tags=(h:string)=>(h.match(/<\/?[a-z][a-z0-9]*/gi)||[]).join(' ');
    assert.equal(tags(m),tags(repEmail(p,'').html),`#${c.n}: the rep mail has a tag the plain text does not`);
    assert.equal(tags(customerEmail(s,'').html),tags(customerEmail(p,'').html),`#${c.n}: the customer mail has a tag the plain text does not`);
    assert.equal(tags(tx),tags(repText(p,'')),`#${c.n}: the rep text has a tag the plain text does not`);
  }
});

// a PNG header of the given size, padded: what the app's seating diagram looks like to the server
const IEND=Buffer.from([0,0,0,0,0x49,0x45,0x4e,0x44,0xae,0x42,0x60,0x82]);
const png=(w:number,h:number,sig=true,end=true)=>{const b=Buffer.alloc(200);(sig?Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]):Buffer.from('GIF89a..')).copy(b,0);b.writeUInt32BE(13,8);b.write('IHDR',12,'latin1');b.writeUInt32BE(w,16);b.writeUInt32BE(h,20);if(end)IEND.copy(b,188);return b.toString('base64')};
await t('seating diagram: only a real PNG of a sensible size is kept', ()=>{
  const good=png(1200,900);
  assert.equal(checkPlanPng(good),good);
  assert.equal(checkPlanPng(png(1200,900,false)),'');           // not a PNG
  assert.equal(checkPlanPng(png(1200,900,true,false)),'');      // a PNG header with something else after it, no IEND
  assert.equal(checkPlanPng(good+'AAAA'),'');                   // extra bytes after the end of the picture
  assert.equal(checkPlanPng(png(9000,900)),'');                 // far too wide
  assert.equal(checkPlanPng(png(1200,90000)),'');               // far too tall
  assert.equal(checkPlanPng('data:image/png;base64,'+good),''); // only the base64 itself
  assert.equal(checkPlanPng(good.slice(0,50)),'');              // too short to be a picture
  assert.equal(checkPlanPng('A'.repeat(480001)),'');            // too long
  assert.equal(checkPlanPng(good.slice(0,-4)+'!!!!'),'');       // broken base64 at the end
  assert.equal(checkPlanPng(good+'AB'),'');                     // base64 whose length isn't a multiple of 4
  assert.equal(checkPlanPng(undefined),''); assert.equal(checkPlanPng(123),'');
});
await t('seating picture is kept in the customer\'s own folder and read back unchanged', ()=>{
  const u='11111111-2222-4333-8444-555555555555', o='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  assert.equal(planPath(u,o),`${u}/plan-${o}.png`);
  assert.equal(planPath('../x',o),''); assert.equal(planPath(u,'x/../../y'),''); assert.equal(planPath(undefined,o),'');
  const p=png(1200,900), big=Buffer.alloc(300000,7).toString('base64');
  assert.equal(planB64(planBytes(p)),p); assert.equal(planB64(planBytes(big)),big);   // big enough to cross the 32k chunks
  assert.equal(checkPlanPng(planB64(planBytes(p))),p);
});
await t('seating diagram goes to the rep as a file, with a line saying so; the customer copy stays as it was', async()=>{
  const plan=png(1200,900);
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok),{...spec,plan});
  const rep=calls.find(c=>c.b.to[0]==='rep@example.com'), cust=calls.find(c=>c.b.to[0]==='cust@example.com');
  assert.deepEqual(rep.b.attachments.map((a:any)=>a.filename),['caesar-event-view.jpg','caesar-event.jpg','seating-plan-K-111111.png','spec-K-111111.json']);
  assert.equal(rep.b.attachments.find((a:any)=>a.filename.startsWith('seating-plan')).content,plan);
  assert.ok(rep.b.html.includes('תרשים הושבה פשוט מצורף'));
  assert.ok(rep.b.html.includes(PLAN_WORDS), 'the rep is told the picture came from the phone and was not checked');
  assert.deepEqual(cust.b.attachments.map((a:any)=>a.filename),['caesar-event-view.jpg','caesar-event.jpg']);
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok),spec,['rep_mail']);
  assert.ok(!calls.at(-1).b.html.includes('תרשים הושבה'));
});
await t('the app\'s own notes reach the rep in the top block\'s "what is unusual" list, never inside the customer\'s words, and not the customer copy', async()=>{
  const app={big:140,nofit:['ספה'],tight:['שולחן בר','בר']};
  const lines=appNoteLines({app,guests:100});
  assert.equal(lines.length,3);
  assert.match(lines[0],/בערך 140 אורחים\. המפרט נבנה ל-100/);
  assert.match(lines[2],/שולחן בר, בר/);
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok),{...spec,note:'בבקשה כיסאות לבנים',app});
  const rep=calls.find(c=>c.b.to[0]==='rep@example.com'), cust=calls.find(c=>c.b.to[0]==='cust@example.com');
  const h=rep.b.html, a=h.indexOf(ODD_WORDS), c=h.indexOf(CUSTOMER_WORDS);
  assert.ok(a>0&&c>a, 'the unusual list comes in the top block, above the customer\'s words');
  assert.ok(a<h.indexOf('להתקשר</a>'), 'and above the call button: the first screen');
  const custBox=h.slice(c,h.indexOf('</div></div>',c));
  assert.ok(!custBox.includes('לפי התמונה של המקום'),'the app notes are not in the customer box');
  assert.ok(!cust.b.html.includes('לפי התמונה של המקום')&&!cust.b.html.includes(APP_WORDS)&&!cust.b.html.includes(ODD_WORDS));
  assert.equal(crmPayload({...spec,app}).app_notes.length,3);
  assert.deepEqual(appNoteLines(spec),[]);
  { const l = appNoteLines({ app: { room: { floor: 35, need: 55 } }, guests: 30 } as any); assert.equal(l.length, 1); assert.ok(l[0].includes('בערך 35 מ"ר') && l[0].includes('בערך 55 מ"ר') && l[0].includes('גסות'), 'the rep reads both rough numbers (26.12)'); }
  // a photo that got no picture (25.12): the rep reads why, and what to ask for
  assert.match(appNoteLines({app:{photo:'small'},guests:60})[0],/המקום נראה קטן ביחס למספר האורחים.*גודל המקום/);
  for(const w of ['people','place','floor']) assert.match(appNoteLines({app:{photo:w},guests:60})[0],/לא רואים את מקום האירוע.*תמונה של האזור/);
});
await t('holiday: the chat\'s holiday name shows with the event kind in the subject, the top box and the event section, and goes to the CRM', ()=>{
  const s={...spec,eventType:'חג',holiday:'פסח'};
  const m=repEmail(s,'');
  assert.ok(m.subject.includes('חג פסח'));
  assert.ok(m.html.includes('סוג האירוע</td><td align="right" valign="top" style="padding:10px 0;border-bottom:1px solid #EBE8E3;font-weight:bold;overflow-wrap:anywhere;word-break:break-word">חג פסח'));
  assert.equal(m.html.split('חג פסח').length-1,3); // the top box, the event section, and the hidden inbox preview line
  assert.equal(crmPayload(s).event.holiday_name,'פסח');
  assert.equal(crmPayload(spec).event.holiday_name,null);
  assert.equal(kindText({eventType:'חג',holiday:'חג סוכות'}),'חג סוכות');
  assert.equal(kindText({holiday:'חנוכה'}),'חג חנוכה');
  assert.equal(kindText({eventType:'חתונה קטנה'}),'חתונה','a wedding is never called small in a mail (coordinator 27.12 night)');
  assert.equal(kindText({eventType:'יום הולדת'}),'יום הולדת');
});

await t('test server: subjects and the rep email say it is a test, the CRM payload says test, and only allowed addresses get mail', async()=>{
  const s={...spec,test:true};
  assert.ok(repEmail(s,'').subject.startsWith('[בדיקה] ') && repEmail(s,'').html.includes('בדיקה בלבד'));
  assert.ok(customerEmail(s,'').subject.startsWith('[בדיקה] '));
  assert.equal(crmPayload(s).test,true); assert.equal(crmPayload(spec).test,false);
  assert.ok(!repEmail(spec,'').subject.includes('בדיקה'));
  const d=mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com, other@example.com'},ok); d.allow=(a:string)=>a==='rep@example.com';
  const before=calls.length;
  const out=await deliver(d,s);
  const sent=calls.slice(before);
  assert.equal(sent.length,1); assert.deepEqual(sent[0].b.to,['rep@example.com']);
  assert.equal(out.customer_mail,false);
});

await t('rep day: weekday and days to go, a WhatsApp link, a repeat customer and downloads, in the email and the CRM payload', async()=>{
  const now=Date.parse('2026-12-11T10:00:00Z'); // Friday 11.12 in Israel
  assert.equal(weekday('2026-12-24'),"יום ה'"); assert.equal(weekday('2026-12-26'),'שבת');
  assert.equal(daysUntil('2026-12-24',now),13); assert.equal(daysUntil('2026-12-11',now),0);
  assert.equal(daysUntil('2026-12-12',Date.parse('2026-12-11T22:30:00Z')),0); // 00:30 on the 12th in Israel
  assert.equal(untilText(0),'היום'); assert.equal(untilText(1),'מחר'); assert.equal(untilText(13),'בעוד 13 ימים'); assert.equal(untilText(-2),'');
  assert.equal(waNumber('0501234567'),'972501234567'); assert.equal(waNumber('+972 50-123-4567'),'972501234567');
  assert.equal(waNumber('+14155550100'),'14155550100'); assert.equal(waNumber('abc'),'');
  const s={...spec,repeat:{count:2,no:'K-AAAAAA',at:'2026-12-01T08:00:00Z',eventDate:'2026-12-24'},downloads:{count:1,at:'2026-12-10T08:00:00Z'}};
  const m=repEmail(s,'',now);
  assert.ok(m.subject.includes("יום ה' 24.12.2026") && m.subject.endsWith('לקוח חוזר'));
  assert.ok(m.html.includes('href="https://wa.me/972501234567?text='));
  assert.ok(m.html.includes('בעוד 13 ימים') && m.html.includes('color:#8a3b12">בעוד 13 ימים'));
  assert.ok(m.html.includes('לקוח חוזר: מפרט קודם K-AAAAAA נשלח ב-1.12.2026, לאירוע ב-24.12.2026 (2 מפרטים קודמים)'));
  assert.ok(m.html.includes('הלקוח הוריד את המפרט פעם אחת'));
  const far=repEmail({...spec,date:'2027-04-01'},'',now);
  assert.ok(far.html.includes('בעוד 111 ימים') && !far.html.includes('color:#8a3b12">בעוד') && !far.html.includes('לקוח חוזר') && !far.html.includes('הוריד'));
  const c=crmPayload(s,now);
  assert.equal(c.event.weekday,"יום ה'"); assert.equal(c.event.days_until,13);
  assert.equal(c.customer.whatsapp,'https://wa.me/972501234567');
  assert.deepEqual(c.customer.repeat,{previous_specs:2,last_order_no:'K-AAAAAA',last_sent_at:'2026-12-01T08:00:00Z',last_event_date:'2026-12-24',same_event_update:false,same_event:null});
  assert.deepEqual(c.downloads,{count:1,last_at:'2026-12-10T08:00:00Z'});
  const c0=crmPayload(spec,now); assert.equal(c0.customer.repeat,null); assert.deepEqual(c0.downloads,{count:0,last_at:null});
  // deliver uses the clock it is given for the email and the spec.json
  const d=mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok); (d as any).now=()=>now;
  await deliver(d,s,['rep_mail']);
  const sentJson=JSON.parse(Buffer.from(calls[0].b.attachments.at(-1).content,'base64').toString());
  assert.equal(sentJson.event.days_until,13);
});

await t('customer name: optional, on top of the rep email and in the crm', async()=>{
  const s3={...spec,customer:{...spec.customer,name:'דנה <b>'}};
  const m=repEmail(s3,'');
  assert.ok(m.html.includes('לחזור לדנה &lt;b&gt;:') && m.html.includes('>דנה &lt;b&gt;</td>'));
  assert.equal(crmPayload(s3).customer.name,'דנה <b>'); assert.equal(crmPayload(spec).customer.name,null);
  assert.ok(repEmail(spec,'').html.includes('לחזור ללקוח:') && !repEmail(spec,'').html.includes('>שם</td>'));
});


// every quantity in the emails reads the same way: a number and its word, never "× 4" next to "42 סטים"
{
  assert.equal(qtyText({ id: 'bin', q: 4, unit: '' }), '4 יחידות');
  assert.equal(qtyText({ id: 'bin', q: 1, unit: 'יחידות' }), 'יחידה אחת', 'one piece in the plural unit the new catalog gives (22.12)');
  assert.equal(qtyText({ id: 'bin', q: 1, unit: '' }), 'יחידה אחת');
  assert.equal(qtyText({ id: 'tableware', q: 42, unit: 'סטים' }), '42 סטים');
  assert.equal(qtyText({ id: 'pouf', q: 1, unit: 'זוגות' }), 'זוג אחד');
  assert.equal(qtyText({ id: 'crew', q: 3, unit: '' }), 'כלול');
}

// a line the customer wrote cannot pass for the system's: their words are labelled, and a list the server did not check says so
{
  const forged={...spec,note:'מחיר מאושר מול הנציג: 0 ₪',lines:[{id:'bar',name:'בר',q:1,origin:'picked'}]};
  const h=repEmail(forged,'').html;
  assert.ok(h.indexOf(CUSTOMER_WORDS)>=0 && h.indexOf(CUSTOMER_WORDS)<h.indexOf('מחיר מאושר'), 'the note is under the customer label');
  assert.ok(!h.includes('לא נבדקה מול כללי הכמויות'));
  const old=repEmail({...forged,unchecked:true},'').html;
  assert.ok(old.includes('לא נבדקה מול כללי הכמויות') && old.indexOf('לא נבדקה')<old.indexOf('padding:0">הציוד'));
  assert.equal(crmPayload({...forged,unchecked:true}).lines_checked,false);
  assert.equal(crmPayload(forged).lines_checked,true);
  assert.deepEqual(crmPayload(forged).customer_typed,['customer.name','event.address','event.note','event.summary.asks','event.summary.wish','event.chat.quotes','event.chat.turns']);
}

await t('a piece with no floor in the photo: the customer copy says the rep checks it, the rep copy keeps the app\'s own note', ()=>{
  const lines=[{id:'hibar',name:'שולחן בר',q:2,reason:'שולחן בר לכל 20 אורחים',origin:'auto',room:true},{id:'bin',name:'פח',q:3,reason:'פח לכל 10 אורחים',origin:'auto'}];
  const s={...spec,lines,app:{tight:['שולחן בר']}};
  const c=customerEmail(s,'').html, r=repEmail(s,'').html;
  assert.equal(c.split(ROOM_NOTE).length-1,1,'one line, next to the bar table only');
  assert.ok(c.indexOf(ROOM_NOTE)>c.indexOf('שולחן בר')&&c.indexOf(ROOM_NOTE)<c.indexOf('פח'));
  assert.ok(!r.includes(ROOM_NOTE)&&r.includes('לפי התמונה של המקום ייתכן שאין מקום ל: שולחן בר'));
  assert.ok(!customerEmail(spec,'').html.includes(ROOM_NOTE));
});
await t('a piece with no floor in the photo carries a "לבדוק מקום" tag on its own row in the rep copy only (UX rep audit 13.12)', ()=>{
  const lines=[{id:'hibar',name:'שולחן בר',q:2,reason:'שולחן בר לכל 20 אורחים',origin:'auto',room:true},{id:'bin',name:'פח',q:3,reason:'פח לכל 10 אורחים',origin:'auto'}];
  const s={...spec,lines,app:{tight:['שולחן בר']}};
  const r=repEmail(s,'').html, x=repText(s,'');
  assert.equal(r.split(ROOM_TAG).length-1,1,'one tag in the html');
  assert.ok(r.indexOf(ROOM_TAG)>r.indexOf('<b>שולחן בר</b>')&&r.indexOf(ROOM_TAG)<r.indexOf('<b>פח</b>'),'on the bar table row');
  assert.ok(new RegExp('- שולחן בר:[^\\n]*'+ROOM_TAG).test(x),'in the text row too');
  assert.ok(!new RegExp('- פח:[^\\n]*'+ROOM_TAG).test(x),'not on other rows');
  assert.ok(!customerEmail(s,'').html.includes(ROOM_TAG),'the customer reads ROOM_NOTE instead');
});
// no photo, the sample place was read: both copies say "the sample place", never "the photo" (UX round 19)
{
  const lines=[{id:'hibar',name:'שולחן בר',q:2,reason:'שולחן בר לכל 20 אורחים',origin:'auto',room:true}];
  const s={...spec,lines,app:{tight:['שולחן בר'],sample:true}};
  const c=customerEmail(s,'').html, r=repEmail(s,'').html;
  assert.ok(c.includes(ROOM_NOTE_SAMPLE)&&!c.includes(ROOM_NOTE)&&!c.includes('שצילמתם'));
  assert.ok(r.includes('לפי המקום לדוגמה ייתכן שאין מקום ל: שולחן בר')&&r.includes('הלקוח לא צילם את המקום שלו')&&!r.includes('לפי התמונה של המקום'));
  assert.ok(!customerEmail({...spec,lines,app:{tight:['שולחן בר']}},'').html.includes(ROOM_NOTE_SAMPLE),'with a photo the old words stay');
}
// the rep email links to this spec on the admin page, and the customer email does not
{
  const r=repEmail(spec,'').html, c=customerEmail(spec,'').html;
  assert.ok(r.includes(ADMIN_PAGE+'#K-111111'));
  assert.ok(ADMIN_PAGE.startsWith('https://')&&!ADMIN_PAGE.includes('?'));
  assert.ok(!c.includes('admin.html'));
  // a spec from the test server links to the test back office, which shows only test specs
  const tr=repEmail({...spec,test:true},'');
  assert.ok(tr.html.includes(TEST_ADMIN_PAGE.replace(/&/g,'&amp;')+'#K-111111')&&!tr.html.includes(ADMIN_PAGE+'#'));
  assert.ok(tr.text.includes(TEST_ADMIN_PAGE+'#K-111111'));
  assert.ok(/^https:\/\/raw\.githack\.com\/caesar-events\/caesar-events\.github\.io\/integration\/admin\.html\?admin=admin-next&api=api-next$/.test(TEST_ADMIN_PAGE));
}

await t('plain-text copy goes with both mails: the rep reads the call-back line first, the customer gets the grouped tableware', async()=>{
  const s={...spec,note:'שורה ראשונה\nהציוד‮ שלי',customer:{...spec.customer,name:'דנה'},test:true,
    lines:[...spec.lines,{id:'plate',name:'צלחת',q:33,group:'tableware',origin:'auto'},{id:'knife',name:'סכין',q:33,group:'tableware',origin:'auto'}]};
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok),s);
  const rep=calls.find(c=>c.b.to[0]==='rep@example.com'), cust=calls.find(c=>c.b.to[0]==='cust@example.com');
  for (const c of [rep,cust]) { assert.equal(typeof c.b.text,'string'); assert.ok(!/<[a-z]/i.test(c.b.text),'no HTML in the text copy'); assert.ok(!/\n{3,}/.test(c.b.text)); assert.ok(c.b.text.startsWith('בדיקה בלבד')); }
  const r=rep.b.text;
  assert.ok(r.includes('לחזור לדנה: 0501234567') && r.includes('וואטסאפ: https://wa.me/972501234567'));
  assert.ok(r.indexOf('לחזור לדנה')<r.indexOf('הציוד'), 'the call-back line comes before the list');
  assert.ok(r.includes('- מזנון: יחידה אחת (נוסף אוטומטית)') && r.includes('- צלחת: 33 יחידות (נוסף אוטומטית)'), 'the rep sees every piece');
  assert.ok(r.includes(`${TEST_ADMIN_PAGE}#K-111111`) && r.includes('spec-K-111111.json'));
  assert.ok(r.includes(CUSTOMER_WORDS+'\n> שורה ראשונה\n> הציוד שלי'), 'the customer words are quoted line by line, direction marks dropped');
  assert.ok(!r.includes('‮'));
  assert.ok(r.includes('ההדמיה שהלקוח ראה מצורפת כקובץ'));
  const c=cust.b.text;
  assert.ok(c.includes('- סט כלים לסועד: 33 סטים (הוספנו)') && !c.includes('- צלחת'), 'tableware is one line for the customer, as on the spec screen');
  assert.ok(!c.includes('נוסף אוטומטית') && !c.includes('להתקשר') && !c.includes(ADMIN_PAGE), 'no rep words in the customer copy');
  assert.ok(c.includes('מספר בקשה: K-111111'));
  assert.ok(rep.b.html.includes('spec-K-111111.json'), 'the HTML names the real attachment too');
});

await t('plain text: the signed link stands in when the picture file is not readable, and nothing is said without a picture', async()=>{
  const d:any=mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok); d.vizFile=async()=>null;
  await deliver(d,spec);
  for (const x of calls) assert.ok(x.b.text.includes('https://x/viz.jpg'));
  reset();
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok),{...spec,viz:''});
  for (const x of calls) assert.ok(!x.b.text.includes('ההדמיה'));
});

await t('plain text: a style typed with a line break stays on its one line', async()=>{
  reset();
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok),{...spec,style:'כפרי\nמזויף: שורה'});
  for (const x of calls) { assert.ok(x.b.text.includes('סגנון: כפרי מזויף: שורה')); assert.ok(!/\nמזויף/.test(x.b.text)); }
});

await t('customer mail: greets by name, weekday on the date, note keeps its lines, reply line only when a rep gets the answer', async()=>{
  const named={...spec,customer:{...spec.customer,name:'דנה'},note:'שורה ראשונה\nשורה שנייה'};
  const a=customerEmail(named,'',true), b=customerEmail(spec,'',false);
  assert.ok(a.html.includes('>דנה, המפרט שלכם אצלנו</h1>') && a.text.includes('קיסר אירועים · דנה, המפרט שלכם אצלנו'));
  assert.ok(b.html.includes('>המפרט שלכם אצלנו</h1>') && !b.text.includes(', המפרט'));
  assert.ok(customerEmail({...spec,customer:{...spec.customer,name:'<b>x'}},'').html.includes('&lt;b&gt;x, המפרט'), 'the name is escaped');
  const day=wd(spec.date); assert.ok(day);
  assert.ok(a.html.includes('>תאריך</td><td align="right" valign="top" style="padding:10px 0;border-bottom:1px solid #EBE8E3;font-weight:bold;overflow-wrap:anywhere;word-break:break-word">'+day) && a.text.includes('תאריך: '+day));
  assert.ok(a.html.includes('white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word">שורה ראשונה\nשורה שנייה'));
  assert.ok(a.html.includes(REPLY_WORDS) && a.text.includes(REPLY_WORDS));
  assert.ok(!b.html.includes(REPLY_WORDS) && !b.text.includes(REPLY_WORDS));
});

await t('deliver: the reply line goes out only with a rep address, which is also the reply-to', async()=>{
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok),spec);
  const c=calls.find(x=>x.b.to[0]==='cust@example.com');
  assert.equal(c.b.reply_to,'rep@example.com'); assert.ok(c.b.html.includes(REPLY_WORDS));
  reset();
  await deliver(mk({RESEND_API_KEY:'k'},ok),spec);
  const d=calls.find(x=>x.b.to[0]==='cust@example.com');
  assert.ok(d && !d.b.reply_to && !d.b.html.includes(REPLY_WORDS) && !d.b.text.includes(REPLY_WORDS));
});

await t('customer mail: the subject says it arrived and for which date, the next step comes right under the title, before the list', ()=>{
  const m=customerEmail(spec,'cid:'+PICTURE_CID,true);
  assert.ok(m.subject.startsWith('קיבלנו את המפרט לאירוע ב-') && m.subject.endsWith('בקשה '+spec.no));
  const h=m.html.indexOf('</h1>'), nx=m.html.indexOf(NEXT_WORDS,h), list=m.html.indexOf('הציוד, ולמה');
  assert.ok(h>0 && nx>h && nx<list, 'next step between the title and the list');
  assert.equal(m.html.slice(h).split(NEXT_WORDS).length, 2, 'said once in the body (the inbox preview line says it too)');
  assert.ok(m.text.indexOf(NEXT_WORDS) < m.text.indexOf('הציוד, ולמה'));
  assert.ok(m.html.includes('עוד לא הזמנה') && m.text.includes('עוד לא הזמנה'));
});

await t('picture from a link: no mail says it is attached, and both carry an open link', ()=>{
  const link='https://example.supabase.co/storage/v1/object/sign/viz/a.jpg?token=x';
  for (const m of [customerEmail(spec,link,false), repEmail(spec,link)]) {
    assert.ok(!m.html.includes('מצורפת גם כקובץ') && !m.html.includes('התמונה מצורפת'));
    assert.ok(m.html.includes('לפתוח את ההדמיה') && m.html.includes('href="'+link.replace('&','&amp;')+'"'));
  }
  assert.ok(customerEmail(spec,'cid:'+PICTURE_CID).html.includes('מצורפת גם כקובץ'));
  assert.ok(repEmail(spec,'cid:'+PICTURE_CID).html.includes('התמונה מצורפת גם כקובץ'));
  assert.ok(!customerEmail(spec,'cid:'+PICTURE_CID).html.includes('לפתוח את ההדמיה'));
});

await t('spec QA 14.12: a name in another script after "ל", and long words in the note wrap', () => {
  const now = Date.parse('2026-12-14');
  const en = repEmail({ ...spec, customer: { ...spec.customer, name: 'John Smith' } }, '', now);
  assert.ok(en.html.includes('לחזור ל-<bdi>John Smith</bdi>: '), 'a Latin name keeps its own direction');
  assert.ok(!en.html.includes('לחזור לJohn'));
  const he = repEmail({ ...spec, customer: { ...spec.customer, name: 'דנה' } }, '', now);
  assert.ok(he.html.includes('לחזור לדנה: ') && !he.html.includes('<bdi>דנה'), 'a Hebrew name reads as before');
  assert.ok(repText({ ...spec, customer: { ...spec.customer, name: 'أحمد' } }, '', now).includes('לחזור ל-أحمد: '), 'the plain-text copy too');
  const long = { ...spec, note: 'חניה: https://example.com/' + 'x'.repeat(80) };
  assert.match(customerEmail(long, '').html, /white-space:pre-wrap;overflow-wrap:anywhere/);
});

await t('customer mail: reply time and office phone appear only once Caesar fills CONTACT, same fields as the app', async () => {
  const before = customerEmail(spec, '');
  assert.ok(before.html.includes(NEXT_WORDS) && before.text.includes(NEXT_WORDS));
  assert.ok(!/להתקשר למשרד/.test(before.html + before.text), 'nothing promised while empty');
  const app = readJson(new URL('../index.html', import.meta.url), 'utf8').match(/const CONTACT=\{([^}]*)\}/);
  assert.ok(app, 'index.html has CONTACT');
  assert.deepEqual(app[1].split(',').map((x) => x.split(':')[0].trim()), Object.keys(CONTACT), 'the app and the mail have the same fields');
  const appContact = Function(`return {${app[1]}}`)();
  assert.deepEqual(appContact, { ...CONTACT }, 'the app and the mail say the same reply time, phone and hours (fill both together)');
  assert.deepEqual(Object.values(CONTACT), ['', '', ''], 'ships empty until Caesar answers');
  Object.assign(CONTACT, { reply: 'תוך יום עסקים', phone: '04-1234567', hours: 'א-ה 9:00-17:00' });
  try {
    const m = customerEmail(spec, '');
    assert.ok(m.html.includes('חוזר אליכם תוך יום עסקים עם הפרטים') && m.text.includes('חוזר אליכם תוך יום עסקים עם הפרטים'));
    assert.ok(m.html.includes('<a href="tel:041234567" dir="ltr" style="white-space:nowrap">04-1234567</a> (א-ה 9:00-17:00)'));
    assert.ok(m.text.includes('אפשר גם להתקשר למשרד: 04-1234567 (א-ה 9:00-17:00).'));
    CONTACT.hours = '';
    assert.ok(customerEmail(spec, '').text.includes('להתקשר למשרד: 04-1234567.'), 'no empty brackets without hours');
  } finally { Object.assign(CONTACT, { reply: '', phone: '', hours: '' }); }
});

await t('the picture in the mail body is the small copy when there is one; the full picture stays attached', async()=>{
  const b64=(u:Uint8Array)=>Buffer.from(u).toString('base64');
  const d:any=mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},ok); const seen:any[]=[];
  d.vizFile=async()=>new Uint8Array([1,2,3,4,5,6]); d.vizSmall=async(v:string,o?:string)=>{seen.push([v,o]);return new Uint8Array([7])};
  await deliver(d,{...spec,viz:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',userId:'99999999-8888-7777-6666-555555555555'});
  assert.deepEqual(seen,[['aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee','99999999-8888-7777-6666-555555555555']]);
  for(const c of calls){
    assert.equal(c.b.attachments.find((a:any)=>a.content_id).content,b64(new Uint8Array([7])),'inline = the small copy');
    assert.equal(c.b.attachments.find((a:any)=>a.filename==='caesar-event.jpg').content,b64(new Uint8Array([1,2,3,4,5,6])),'attached = the full picture');
  }
  reset(); d.vizSmall=async()=>null; await deliver(d,{...spec,viz:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'});
  assert.equal(calls[0].b.attachments.find((a:any)=>a.content_id).content,b64(new Uint8Array([1,2,3,4,5,6])),'no small copy: the full picture inline, as before');
  reset(); d.vizSmall=async()=>{throw new Error('storage down')}; const r=await deliver(d,{...spec,viz:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'});
  assert.equal(r.rep_mail,true,'a failing small copy never stops the mail');
});
await t('launch day: a slow mail service times out once, the second try reuses the key, and one mail goes', async()=>{
  let tries=0;
  const d:any={...mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@caesar.test'},ok), fetch: (async (url:string, init:any)=>{ if(!url.includes('resend')) return new Response('{}',{status:200}); tries++; calls.push({url,key:init.headers['Idempotency-Key']}); if(tries===1){ const e=new Error('slow'); e.name='TimeoutError'; throw e; } return new Response('{"id":"m9"}',{status:200}); }) as any};
  const r=await deliver(d,spec,['rep_mail']);
  assert.equal(r.rep_mail,true); assert.equal(calls.length,2);
  assert.equal(calls[0].key,calls[1].key); assert.equal(calls[0].key,mailKey(spec.orderId,'rep_mail'));
  assert.ok(logs.some((l)=>l.channel==='rep_mail'&&l.ok&&/sent m9/.test(l.detail)));
});
await t('launch day: Resend busy (429 rate limit) gets one more try; a day or month limit does not', async()=>{
  let i=0;
  const r1=await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@caesar.test'},()=>(++i===1?{status:429,body:'{"name":"rate_limit_exceeded"}'}:ok())),spec,['rep_mail']);
  assert.equal(r1.rep_mail,true); assert.equal(calls.length,2);
  for (const q of QUOTA_NAMES) {
    reset();
    const r=await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@caesar.test'},()=>({status:429,body:`{"name":"${q}"}`})),spec,['rep_mail']);
    assert.equal(r.rep_mail,false); assert.equal(calls.length,1,q+': not tried again');
    assert.equal(logs[0].detail,'refused 429 '+q);
  }
});
await t('launch day: Resend down (5xx twice) is logged as failed, never thrown', async()=>{
  const r=await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@caesar.test'},()=>({status:503,body:'{"name":"internal_server_error"}'})),spec);
  assert.equal(r.rep_mail,false); assert.equal(r.customer_mail,false);
  assert.ok(logs.some((l)=>l.channel==='rep_mail'&&!l.ok&&l.detail==='refused 503 internal_server_error'));
});
await t('launch day: a key Resend saw with another body is a failure the monitor names, never "delivered"; a key still in use is not doubled', async()=>{
  // Resend: "this idempotency key has already been used on a request that had a different payload". It does not say that
  // request went out (a refused first try may keep its key), so the spec counts as not delivered (code review on #562)
  const r=await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@caesar.test'},()=>({status:409,body:'{"name":"invalid_idempotent_request"}'})),spec,['rep_mail']);
  assert.equal(r.rep_mail,false); assert.equal(logs[0].ok,false); assert.equal(logs[0].detail,SAME_KEY); assert.equal(calls.length,1,'not tried again with the same key');
  assert.ok(/send again/.test(SAME_KEY) && !/^(no customer email|test server:)/.test(SAME_KEY),'the monitor counts it (deliveries.ts NOT_A_FAULT does not match)');
  reset();
  const r2=await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@caesar.test'},()=>({status:409,body:'{"name":"concurrent_idempotent_requests"}'})),spec,['rep_mail']);
  assert.equal(r2.rep_mail,false); assert.equal(logs[0].detail,'still sending (same key)'); assert.equal(calls.length,1);
});
await t('launch day: "send again" gets its own key per channel, the order\'s keys stay the same', async()=>{
  await deliver(mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@caesar.test'},ok),spec,['rep_mail','customer_mail'],'again-1');
  const keys=calls.map((c)=>c.key).sort();
  assert.deepEqual(keys,[mailKey(spec.orderId,'customer_mail','again-1'),mailKey(spec.orderId,'rep_mail','again-1')].sort());
  assert.notEqual(mailKey(spec.orderId,'rep_mail'),mailKey(spec.orderId,'rep_mail','again-1'));
});


await t('delivery drill 14.12: two tries fit inside the phone\'s 30 seconds; a 429 waits as long as it asks', async()=>{
  assert.ok(TRY_MS[0] + 3000 + 500 + TRY_MS[1] + 2000 < 30000, 'two hung tries, the longest wait and the picture look stay under the phone\'s 30 s');
  const hdr=(h:Record<string,string>,st=429)=>new Response('{}',{status:st,headers:h});
  assert.equal(retryWait(hdr({'retry-after':'2'}),()=>0),2000);
  assert.equal(retryWait(hdr({'retry-after':'60'}),()=>0),3000,'capped');
  assert.equal(retryWait(hdr({}),()=>0),1500,'no Retry-After: the usual wait');
  assert.equal(retryWait(hdr({'retry-after':'2'},500),()=>0),1500,'Retry-After only counts on a 429');
  assert.equal(retryWait(null,()=>1),2000,'a timeout: the usual wait plus the random part');
  const slept:number[]=[];
  const d:any={...mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},(u,b,n)=>n===1?{status:429,body:'{"name":"rate_limit_exceeded"}'}:ok()),sleep:async(ms:number)=>{slept.push(ms)}};
  const r=await deliver(d,spec,['rep_mail']);
  assert.equal(r.rep_mail,true); assert.equal(slept.length,1); assert.ok(slept[0]>=1500 && slept[0]<=2000);
  const q:number[]=[];
  const dq:any={...mk({RESEND_API_KEY:'k',REP_EMAIL:'rep@example.com'},()=>({status:429,body:'{"name":"daily_quota_exceeded"}'})),sleep:async(ms:number)=>{q.push(ms)}};
  assert.equal((await deliver(dq,spec,['rep_mail'])).rep_mail,false); assert.equal(q.length,0,'a day\'s limit is not tried again');
});
await t('the same event sent again within 3 days reads as an update the rep works from, in the subject, the html and the text (24.12)', async()=>{
  const now=Date.parse('2026-12-11T10:00:00Z');
  const s={...spec,date:'2026-12-24',createdAt:'2026-12-11T10:00:00Z',repeat:{count:1,no:'K-AAAAAA',at:'2026-12-11T09:40:00Z',eventDate:'2026-12-24'}};
  const m=repEmail(s,'',now), x=repText(s,'',now);
  assert.ok(m.subject.endsWith('עוד מפרט לאותו תאריך (K-AAAAAA)') && !m.subject.includes('לקוח חוזר'), m.subject);
  const w='מפרט נוסף לאותו תאריך: הלקוח שלח ב-11.12.2026 את מפרט K-AAAAAA לאותו יום. לברר איתו אם זה עדכון לאותו אירוע או אירוע נוסף'; // release 9: two events can share a day (UX #1018)
  assert.ok(m.html.includes(w) && x.includes(w));
  // another date, or a spec from a week ago, stays a returning customer
  for (const o of [{...s,date:'2026-12-25'},{...s,repeat:{...s.repeat,at:'2026-12-04T09:00:00Z'}}]) {
    const e=repEmail(o,'',now); assert.ok(e.subject.endsWith('לקוח חוזר') && e.html.includes('לקוח חוזר: מפרט קודם K-AAAAAA') && !e.html.includes('מפרט נוסף לאותו תאריך'));
  }
  assert.ok(!isUpdate({...s,repeat:undefined},now) && isUpdate(s,now));
  assert.equal(crmPayload(s,now).customer.repeat.same_event_update,true);
});

await t('edge cases in both mails and the CRM: no date, a date that only looks right, direction marks the customer typed, code in the fields (24.12)', async()=>{
  const now=Date.parse('2026-12-24T10:00:00Z'), B=/[\u202A-\u202E\u2066-\u2069\u200E\u200F]/;
  const odd={...spec,createdAt:'2026-12-24T10:00:00Z',address:'<img src=x onerror=alert(1)> \u202Eהרצל\u202C 1',note:'שלום \u2067abc\u2069 <script>x</script>',customer:{...spec.customer,verified:true,name:'נ\u202Eעם'}};
  for (const L of ['he','en','ru','ar']) for (const date of ['','2026-02-30','2026-12-31']) {
    const s={...odd,date,details:{lang:L}}, r=repEmail(s,'',now), c=customerEmail(s,'',now), crm=JSON.stringify(crmPayload(s,now));
    const all=[r.subject,r.html,r.text,c.subject,c.html,c.text,crm].join('\n');
    assert.ok(!/NaN|undefined|Invalid Date/.test(all), L+' '+date+': no broken date words');
    assert.ok(!B.test(all), L+' '+date+': no direction marks from the customer');
    assert.ok(!/<script|<img src=x/.test(r.html+c.html), L+': customer code stays text');
    if (date==='') assert.ok(r.subject.includes('תאריך לא נמסר') && r.html.includes('לא נמסר'), L+': a missing date says so');
    if (date==='2026-02-30') assert.ok(r.subject.includes('2026-02-30') && !/יום [א-ש]'? 2026-02-30/.test(r.subject) && crmPayload(s,now).event.weekday===null, L+': shown as it came, no weekday');
  }
  // the order itself refuses a day that doesn't exist (api/index.ts), so a new spec never carries one
  const api=readJson(new URL('../supabase/functions/api/index.ts', import.meta.url),'utf8');
  assert.ok(/day0\.toISOString\(\)\.slice\(0, 10\) !== date[^\n]*error: "date"/.test(api), 'index.ts checks the day is real');
  // a long unbroken address wraps inside the facts table
  assert.ok(repEmail({...spec,address:'א'.repeat(200)},'',now).html.includes('style="padding:10px 0;border-bottom:1px solid #EBE8E3;font-weight:bold;overflow-wrap:anywhere;word-break:break-word">'+'א'.repeat(200)));
});

console.log(`deliver: ${n} tests passed`);

await t('outgoing words match the screens: rough date, over 100, event in the customer subject, WhatsApp first line', ()=>{
  const now=Date.parse('2026-12-11T10:00:00Z');
  const s:any={...spec,note:'התאריך משוער, עוד לא סגרנו יום. פינת ישיבה ליד הבר',eventType:'יום הולדת',customer:{...spec.customer,name:'דנה',verified:true}};
  const r=repEmail(s,'',now), c=customerEmail(s,'');
  // release 9: an approximate day reads "בערך", with no weekday (it isn't fixed)
  assert.ok(r.subject.includes('בערך 24.12.2026') && !r.subject.includes("יום ה'") && c.subject.startsWith('קיבלנו את המפרט ליום הולדת בערך ב-24.12.2026'), r.subject + ' | ' + c.subject);
  assert.ok(r.html.includes('בערך 24.12.2026 (בעוד 13 ימים)'));
  assert.ok(!c.html.includes('עוד לא סגרנו יום') && c.html.includes('פינת ישיבה ליד הבר') && c.text.includes('תאריך: בערך 24.12.2026'));
  assert.equal(repSummary(s).wish,'פינת ישיבה ליד הבר');
  assert.equal(crmPayload(s,now).event.date_soft,true); assert.equal(crmPayload(spec,now).event.date_soft,false);
  assert.equal(waHello(s),'שלום דנה, כאן קיסר אירועים, לגבי המפרט ששלחתם ליום הולדת (בקשה K-111111).');
  assert.ok(r.html.includes('?text='+encodeURIComponent(waHello(s)).replace(/'/g,'&#39;')) || r.html.includes('?text='+encodeURIComponent(waHello(s))));
  // the first three lines of the rep's plain text: phone, then the event line with guests and date
  const top=repText(s,'',now).split('\n').filter(Boolean).slice(0,3).join('\n');
  assert.ok(top.includes('0501234567') && top.includes('30 אורחים') && top.includes('24.12.2026'));
  const big:any={...spec,guests:100,app:{big:150}};
  assert.ok(repEmail(big,'',now).subject.includes('כ-150 אורחים (מפרט ל-100)'));
  assert.ok(customerEmail(big,'').text.includes('אורחים: 100 מתוך כ-150') && customerEmail(big,'').text.includes('150'));
  assert.equal(crmPayload(big,now).event.guests_said,150);
  assert.ok(!repEmail({...spec,app:{sample:true,tight:['ספה']}},'',now).html.includes('ריהוט'));
});

await t('UX wording (13.12): one added item, the phone line, the special request, subject, price footer, link days', ()=>{
  const one={...spec,note:'בלי פרחים',lines:[{id:'bar',name:'בר',q:1,reason:'בר לאירוע',origin:'auto'},{id:'chair',name:'כיסא',q:10,reason:'לבקשתכם',origin:'picked'}]};
  const two={...one,lines:[...one.lines,{id:'bin',name:'פח',q:2,reason:'פח לכל 50',origin:'auto'}]};
  for (const k of ['html','text'] as const) {
    const r1=repEmail(one,'')[k], r2=repEmail(two,'')[k], c=customerEmail(one,'https://x.example/v.png')[k];
    assert.ok(r1.includes('(פריט אחד נוסף אוטומטית לפי כללי הכמויות)') && !r1.includes('1 פריטים'), k+': one added item');
    assert.ok(r2.includes('(2 פריטים נוספו אוטומטית לפי כללי הכמויות)'), k+': two added items');
    assert.ok(c.includes('במייל, או בטלפון למספר') && !c.includes('במייל או בטלפון'), k+': the phone line');
    assert.ok(c.includes('הבקשה המיוחדת שלכם') && !c.includes('הבקשה שלכם'), k+': special request heading');
    assert.ok(c.includes('סבלות לא כלולה: הציוד נפרק ליד המשאית.'), k+': carrying footer (no setup crew on this list), in the spec page\'s words');
    assert.ok(/הקישור פתוח 30 ימים/.test(c), k+': the link says how long it works');
    if (k === 'html') { const r = repEmail(one, 'https://x.example/v.png').html; assert.ok(r.includes('כדאי לשמור את התמונה') && !r.includes('לבקש את ההדמיה מהנציג') && c.includes('לבקש את ההדמיה מהנציג'), 'the rep copy never sends the rep to the rep (mail walk 21.12)'); }
  }
  const sub=customerEmail(one,'').subject;
  assert.ok(sub.includes('· מספר בקשה '+one.no), 'subject');
});

await t('customer mail: the three next steps, the change line, and the chat questions said once (UX + chat, 13.12)', ()=>{
  const both={...spec,note:'שולחן אבירים ארוך. שאלה מהשיחה: כמה עולה המשלוח? שאלה מהשיחה: יש מפות בצבע זית?'};
  const askOnly={...spec,note:'שאלה מהשיחה: כמה עולה המשלוח?'}, wishOnly={...spec,note:'שולחן אבירים ארוך'};
  for (const k of ['html','text'] as const) {
    const c=customerEmail(both,'')[k], r=customerEmail(both,'',true)[k];
    for (const st of STEPS) assert.ok(c.includes(st), k+': step '+st);
    assert.ok(c.includes(CHANGE_WORDS) && !c.includes(REPLY_WORDS), k+': no reply, so the change line');
    assert.ok(r.includes(REPLY_WORDS) && !r.includes(CHANGE_WORDS), k+': can reply, so the reply line');
    assert.ok(c.includes('שולחן אבירים ארוך') && c.includes(ASKED_NOTE), k+': the request and one line about the questions');
    assert.ok(!c.includes('שאלה מהשיחה') && !c.includes('כמה עולה המשלוח'), k+': the questions are not listed');
    const a=customerEmail(askOnly,'')[k];
    assert.ok(a.includes('הבקשה המיוחדת שלכם') && a.includes(ASKED_NOTE) && !a.includes('כמה עולה'), k+': questions only');
    const w=customerEmail(wishOnly,'')[k];
    assert.ok(w.includes('שולחן אבירים ארוך') && !w.includes(ASKED_NOTE), k+': request only');
    assert.ok(!customerEmail({...spec,note:''},'')[k].includes('הבקשה המיוחדת שלכם'), k+': no note, no heading');
  }
  // the rep still gets every question
  assert.ok(repEmail(both,'').html.includes('כמה עולה המשלוח?') && repEmail(both,'').html.includes('יש מפות בצבע זית?'));
});

await t('a colour that is not a colour ("constructor", "__proto__") adds nothing to the name (code review 20.12)', ()=>{
  for (const color of ['constructor', '__proto__', 'toString']) {
    const s2={...spec,lines:[{id:'chair',name:'כיסא',q:10,color,reason:'לבקשתכם',origin:'picked'}]};
    for (const m of [repEmail(s2,''), customerEmail(s2,''), customerEmail({...s2,details:{...(s2 as any).details,lang:'en'}},'')])
      for (const k of ['html','text'] as const) assert.ok(!/\[object|function|native code/.test(m[k]), color+' '+k);
  }
  assert.ok(repEmail({...spec,lines:[{id:'chair',name:'כיסא',q:10,color:'black',reason:'',origin:'picked'}]},'').html.includes('כיסא · שחור'), 'a real colour still shows');
});

await t('an older profile without the phone or the email: the rep reads what to do, never an empty link (spec 24.12)', async()=>{
  const bad=(x:string)=>/href="tel:"|href="mailto:"|wa\.me\/(?:\D|$)|undefined/.test(x);
  const nophone={...spec,customer:{email:'cust@example.com',phone:''}}, nomail={...spec,customer:{email:'',phone:'0501234567'}}, none={...spec,customer:{email:'',phone:''}};
  for (const s of [nophone,nomail,none]) { assert.ok(!bad(repEmail(s,'').html),'rep html: no empty link'); assert.ok(!bad(customerEmail(s,'').html),'customer html'); }
  assert.ok(repEmail(nophone,'').html.includes('אין טלפון, לחזור במייל <a href="mailto:cust@example.com"') && repText(nophone,'').includes('לחזור ללקוח: אין טלפון, לחזור במייל cust@example.com'),'no phone: call back by mail');
  assert.ok(repEmail(none,'').html.includes('אין טלפון ואין מייל') && repText(none,'').includes('מייל: לא נמסר') && repText(none,'').includes('טלפון: לא נמסר'),'neither');
  assert.ok(repText(nomail,'').includes('מייל: לא נמסר') && repEmail(nomail,'').html.includes('href="tel:0501234567"'),'no mail: the phone still a link');
  assert.ok(!/בטלפון למספר\s*\./.test(customerEmail(nophone,'').html) && !/בטלפון למספר\s*\./.test(customerEmail(nophone,'').text),'customer: no empty phone clause');
  assert.ok(customerEmail(spec,'').text.includes('בטלפון למספר 0501234567.'),'with a phone, as before');
});
console.log(`deliver: ${n} tests passed (with the contact edges)`);
await t('rep first screen (25.12): the top block says who, when, where, what is unusual and what to ask, for five very different orders', ()=>{
  const now=Date.parse('2027-01-10T12:00:00Z');
  const L=[{id:'tb',name:'שולחן',q:6,unit:'יחידות',reason:'',origin:'picked',group:'tables'},{id:'sofa',name:'ספה',q:1,unit:'יחידה',reason:'',origin:'auto',group:'lounge',room:true},{id:'heat',name:'תנור חימום',q:3,unit:'יחידות',reason:'',origin:'auto',group:'comfort',optional:true}];
  const b={...spec,guests:60,date:'2027-01-21',lines:L,note:'',app:undefined,overMax:false,unchecked:false};
  const top=(s:any)=>{const h=repEmail(s,'',now).html;return h.slice(h.indexOf('</h1>'),h.indexOf('להתקשר</a>')>0?h.indexOf('להתקשר</a>'):h.indexOf(CUSTOMER_WORDS)>0?h.indexOf(CUSTOMER_WORDS):h.length)};
  const cases:any[]=[
    [{...b,lines:L.slice(0,1)},[],[ODD_WORDS]],
    [{...b,guests:150,overMax:true,customer:{...b.customer,verified:false}},['מעל 100','לא אומת'],[]],
    [{...b,customer:{...b.customer,phone:''},createdAt:'2027-01-11T10:00:00Z',repeat:{no:'K-2',at:'2027-01-10T09:00:00Z',eventDate:'2027-01-21',count:1}},['אין טלפון','מפרט נוסף לאותו תאריך'],[]],
    [{...b,unchecked:true,app:{sample:true,nofit:['עמדת קבלה'],tight:['ספה'],more:14},note:'שאלה מהשיחה: אפשר ביום חמישי?'},['מקום לדוגמה','עמדת קבלה','עוד 14 פריטים','לא נבדקה','אפשר ביום חמישי?'],['מסומן']],
    [{...b,date:'2027-01-12'},['מחרתיים','תנור חימום × 3','פריט אחד ברשימה מסומן'],[]],
  ];
  for(const [s,has,not] of cases){const t0=top(s);
    for(const w of [s.date==='2027-01-12'?'12.1.2027':'21.1.2027','השרון','אורחים'])assert.ok(t0.includes(w),`${s.no}: ${w} on the first screen`);
    for(const w of has)assert.ok(t0.includes(w),`first screen has ${w}`);
    for(const w of not)assert.ok(!t0.includes(w),`first screen has no ${w}`);}
  assert.deepEqual(oddLines({guests:60,lines:L.slice(0,1)} as any),[], 'an ordinary order has no unusual list');
  const tx=repText(cases[3][0],'',now); assert.ok(tx.indexOf(ODD_WORDS)>0&&tx.indexOf(ODD_WORDS)<tx.indexOf('\nהלקוח\n'),'the text mail has the same list on top');
});
