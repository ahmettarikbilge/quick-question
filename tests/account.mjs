import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomBytes,createHash} from 'node:crypto';
const token=randomBytes(24).toString('hex');
const origin='https://ahmettarikbilge.github.io';
const code=readFileSync('dist/qq-worker.js','utf8')
  .replace('__PAIR_DIGEST__',createHash('sha256').update(token).digest('hex'))
  .replace('__SITE_ORIGIN__',origin);
const worker=(await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))).default;

// Test KV (SYNC) binding
const kvStore=new Map();
const SYNC={
  async getWithMetadata(k){
    const item=kvStore.get(k);
    return item?{value:item.value,metadata:item.metadata}:{value:null,metadata:null};
  },
  async get(k){return kvStore.get(k)?.value??null;},
  async put(k,v,{metadata}={}){kvStore.set(k,{value:String(v),metadata});},
  async list({prefix}){
    return {keys:[...kvStore.entries()].filter(([k])=>k.startsWith(prefix)).map(([name,v])=>({name,metadata:v.metadata})),list_complete:true};
  }
};
const call=(path,method='GET',value,auth='Bearer '+token,version='',env={SYNC})=>worker.fetch(
  new Request('https://quiz.example.workers.dev/sync/'+path,{
    method,
    body:value===undefined?undefined:JSON.stringify(value),
    headers:{
      Origin:origin,
      Authorization:auth,
      ...(value===undefined?{}:{'Content-Type':'application/json','Content-Length':String(JSON.stringify(value).length)}),
      ...(version?{'X-Version':version}:{})
    }
  }),env
);

assert.equal((await call('index','GET',undefined,'')).status,401);
assert.equal((await call('index','GET',undefined,'Bearer '+token,'',{})).status,503);
const v=(await (await call('cards','PUT',[1])).json()).version;
assert(v);
assert.equal((await call('cards','PUT',[2])).status,409);
assert.equal((await call('cards','PUT',[2],'Bearer '+token,v)).status,200);
assert.deepEqual(await (await call('cards')).json(),[2]);
assert.deepEqual(Object.keys((await (await call('index')).json()).files),['cards']);
assert.equal((await call('invalid-key','GET')).status,404);
console.log('Platform-independent KV sync, auth, and conflict checks OK');
