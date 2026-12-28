const OUT=process.env.FIVE_OUT||'/tmp/five/';require('fs').mkdirSync(OUT,{recursive:true});
const b=require(''+OUT+'built.json'),m=require(''+OUT+'mails.json');
const strip=h=>String(h).replace(/<style[\s\S]*?<\/style>/g,'').replace(/<script[\s\S]*?<\/script>/g,'').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ');
const AR={'قطعة واحدة':1,'قطعتان':2,'طقمان':2},WORD={'יחידה אחת':1};
const qOf=s=>{s=s.trim();if(WORD[s]!=null)return WORD[s];if(AR[s]!=null)return AR[s];const n=s.match(/\d+/);return n?+n[0]:NaN};
const mailItems=t=>[...String(t).replace(/\u00a0/g,' ').matchAll(/^- ([^:\n]+): ([^\n(]+?)(?: \(|$)/gm)].map(x=>[x[1].trim(),qOf(x[2])]).filter(a=>!isNaN(a[1]));
const PRICE=/₪|ש["״]ח|\bNIS\b|מחיר|price|цен[аы]|سعر|أسعار|\bVAT\b|מע["״]מ/i;
for(const [i,x] of b.entries()){const r=m.res[i];console.log('\n######',x.name,'|',r.body.no,'| guests',x.S.guests,x.S.big?'(big '+x.S.big+')':'','| date',x.S.date,'| note',JSON.stringify(x.S.note));
 const spec=Object.fromEntries(x.spec.map(([id,q,n])=>[id,{q,n}])),scr=Object.fromEntries(x.screen);
 const probs=[];
 for(const id of new Set([...Object.keys(spec),...Object.keys(scr)]))if((spec[id]||{}).q!==scr[id])probs.push(`screen/spec differ on ${id}: ${scr[id]} vs ${(spec[id]||{}).q}`);
 const tw=new Set(['plate','fork','knife','cup','napkin','glass','spoon','teaspoon','dessert-plate','water-glass']);
 // picture plan
 const pr=Object.fromEntries(x.plan.refs.map(r=>[r.id,r.qty])),left=(x.plan.left||[]).map(l=>l.id||l);
 for(const [id,{q}] of Object.entries(spec)){if(tw.has(id))continue;if(id==='tablecloth'){}else if(id in pr){if(pr[id]!==q&&!/^ch-/.test(id))probs.push(`picture asks ${pr[id]} ${id}, spec ${q}`)}else if(!left.includes(id))probs.push(`picture leaves out ${id} with no reason`)}
 for(const id of Object.keys(pr))if(!spec[id])probs.push(`picture has ${id}, not in spec`);
 // file
 const doc=strip(x.doc);
 for(const [id,{q,n}] of Object.entries(spec)){if(!doc.includes(n))probs.push(`file lacks "${n}"`);else{const k=doc.indexOf(n),near=doc.slice(k,k+260);if(!tw.has(id)&&!new RegExp('(?:^|\\D)'+q+'(?!\\d)').test(near)&&!(q===1&&/יחידה אחת|one|одна|واحدة/.test(near))&&!(q===2&&/قطعتان|طقمان/.test(near)))probs.push(`file: "${n}" not near ${q}`)}}
 // mails
 for(const [who,mm] of [['rep',r.rep],['customer',r.customer]]){const it=mailItems(mm.text),names=it.map(a=>a[0]);
  for(const [id,{q,n}] of Object.entries(spec)){if(tw.has(id)&&who==='customer')continue;const hit=it.find(([nm])=>nm===n);if(!hit)probs.push(`${who} mail: no line named "${n}" (${id}:${q})`);else if(hit[1]!==q)probs.push(`${who} mail: "${n}" ${hit[1]}, spec ${q}`)}
  const extra=names.filter(nm=>nm!=='סט כלים לסועד'&&!Object.values(spec).some(s=>s.n===nm)); // the customer's copy counts the tableware as sets, as the file doesif(extra.length)probs.push(`${who} mail lines not in spec: ${extra.join(', ')}`);
  for(const [k,t] of [['subject',mm.subject],['text',mm.text],['html',strip(mm.html)]]){const p=t.match(PRICE);if(p)probs.push(`${who} ${k} has price word "${p[0]}"`)}
  if(x.S.note&&!mm.text.includes(x.S.note))probs.push(`${who} mail lacks the request`);
  const c=(mm.text.split(x.S.note||'\u0000').length-1);if(x.S.note&&c>1)probs.push(`${who} mail has the request ${c} times`);
  if(x.S.date){const [Y,M,D]=x.S.date.split('-').map(Number);if(!mm.text.includes(`${D}.${M}.${Y}`)&&!mm.text.includes(String(Y)))probs.push(`${who} mail lacks the date`)}}
 {const p=doc.match(PRICE);if(p)probs.push(`file has price word "${p[0]}"`);}
 if(x.S.note&&!doc.includes(x.S.note))probs.push('file lacks the request');
 console.log(probs.length?probs.map(p=>'  ✗ '+p).join('\n'):'  ✓ all agree');}
