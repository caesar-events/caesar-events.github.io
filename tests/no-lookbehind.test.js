// No regex lookbehind in shipped code: node tests/no-lookbehind.test.js
// iPhones before iOS 16.4 can't parse (?<= or (?<!, and one such regex breaks its whole file (the chat, for example).
const fs=require('fs'),path=require('path'),assert=require('assert');
const R=path.join(__dirname,'..'),SKIP=new Set(['tests','node_modules','.git','supabase']),bad=[];
(function walk(d){for(const f of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,f.name);
  if(f.isDirectory()){if(!SKIP.has(f.name))walk(p);continue}
  if(!/\.(js|html|mjs)$/.test(f.name)||/\.min\.js$/.test(f.name))continue;
  fs.readFileSync(p,'utf8').split('\n').forEach((l,i)=>{if(/\(\?<[=!]/.test(l))bad.push(path.relative(R,p)+':'+(i+1))})}})(R);
assert.deepEqual(bad,[],'regex lookbehind breaks older iPhones: '+bad.join(', '));
console.log('ok no regex lookbehind in shipped js or html');
