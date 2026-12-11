import assert from 'node:assert/strict';
import { cleanKey, placeOnce, type Found } from '../supabase/functions/api/once.ts';
let n=0; const t=async(name:string,f:()=>Promise<void>)=>{await f();n++;console.log('ok',name)};
const K='3f9a21c4-1111-4222-8333-444455556666';
// a fake orders table with a primary key and random delays, so parallel copies really race
function store(){const rows=new Map<string,Found>();let inserts=0;const tick=()=>new Promise(r=>setTimeout(r,Math.random()*5));
  return {rows,get inserts(){return inserts},
    find:async(id:string)=>{await tick();return rows.get(id)||null},
    insert:async(id:string)=>{await tick();if(rows.has(id))return 'taken' as const;const row={id,user_id:cur,created_at:'now'};rows.set(id,row);inserts++;return {row}}};}
let cur='u1';
await t('key: only a UUID, lower-cased; anything else is no key',async()=>{
  assert.equal(cleanKey(K.toUpperCase()),K); assert.equal(cleanKey(' '+K+' '),K);
  for(const b of [undefined,'',123,'abc',K+'x',"'; drop table orders"]) assert.equal(cleanKey(b),'');
});
await t('first send is new, the same key again is a repeat with the same order',async()=>{
  const s=store(); const a=await placeOnce(s,K,'u1'); assert.equal(a.v,'new');
  const b=await placeOnce(s,K,'u1'); assert.equal(b.v,'repeat'); assert.equal((b as any).row.id,K); assert.equal(s.inserts,1);
});
await t('10 copies sent at once: one order, one "new" (one email), nine repeats',async()=>{
  const s=store(); const r=await Promise.all(Array.from({length:10},()=>placeOnce(s,K,'u1')));
  assert.equal(r.filter(x=>x.v==='new').length,1); assert.equal(r.filter(x=>x.v==='repeat').length,9); assert.equal(s.inserts,1);
});
await t('another customer with the same key is refused and learns nothing',async()=>{
  const s=store(); await placeOnce(s,K,'u1'); cur='u2';
  const r=await placeOnce(s,K,'u2'); assert.deepEqual(r,{v:'foreign'}); cur='u1';
});
console.log(`once: ${n} tests passed`);
