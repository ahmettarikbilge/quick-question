import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomBytes,createHash} from 'node:crypto';
const token=randomBytes(24).toString('hex');
const origin='https://ahmettarikbilge.github.io';
const code=readFileSync('dist/qq-worker.js','utf8')
  .replace('__PAIR_DIGEST__',createHash('sha256').update(token).digest('hex'))
  .replace('__SITE_ORIGIN__',origin);
const worker=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;
let calls=0,reply='Bu cümlede karşıtlığı hangi sözcük kuruyor?';
const env={AI:{run:async(model,payload)=>{
  calls++;
  assert(!JSON.stringify(payload).includes('secret-answer'));
  assert(!JSON.stringify(payload).includes('source.pdf'));
  if(reply instanceof Error)throw reply;
  return {choices:[{message:{content:reply}}]};
}}};
const sample={task:'hint',stem:'Which word means heavy?',options:['Light','Big','Severe'],answer:'secret-answer',source:'source.pdf'};
function send(body,headers={},binding=env){
  return worker.fetch(new Request('https://quiz.example.workers.dev/assist',{method:'POST',headers:{origin,Authorization:'Bearer '+token,'Content-Type':'application/json',...headers},body:JSON.stringify(body)}),binding);
}
assert.equal((await send(sample,{origin:'https://fake.example'})).status,403);
assert.equal((await send(sample,{origin:'http://127.0.0.1:47863'})).status,200);
assert.equal((await send(sample,{origin:'https://qq.ahmettarikbilge.online'})).status,200);
assert.equal((await send(sample,{Authorization:''})).status,401);
assert.equal((await send(sample,{},{})).status,503);
const statusRes=await (await send({task:'status'})).json();
assert.equal(statusRes.ready,true);
assert.equal(statusRes.ai,true);
assert.equal(statusRes.sync,false);
assert.equal((await send({...sample,stem:'x'.repeat(6501)})).status,400);
const before=calls;
assert.equal((await (await send(sample)).json()).hint,reply);
assert.equal(calls,before+1);
for(reply of ['Yanıt A.','Doğru cevap C mi?','Severe olabilir mi?','Dört yerine 4 mü?','B şıkkı mı?','<think>private']){
  assert.equal((await send(sample)).status,422,reply);
}
reply=JSON.stringify({meaning:'ağır',why:'Bir şeyin ağırlığını anlatır.'});
assert.equal((await (await send({...sample,task:'word',context:sample.stem,word:'heavy',offset:17})).json()).meaning,'ağır');
reply=new Error('Daily quota exceeded');
assert.equal((await send(sample)).status,429);
console.log('Cloudflare Worker · auth, privacy, CORS, hint filters, quota OK');
