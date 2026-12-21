const pairKey='qq-pair-v1';
export function getPair(){
  try{
    const raw=JSON.parse(localStorage.getItem(pairKey));
    if(raw?.url && /^[a-f0-9]{48}$/.test(raw?.token||''))return {...raw,engine:'qwen'};
  }catch{}
  return null;
}
export function syncEnabled(){
  const p=getPair();
  return Boolean(p && p.sync!==false);
}
export async function api(path,method='GET',body,version=''){
  const pair=getPair();
  if(!pair)throw Error('unpaired');
  const headers={Authorization:'Bearer '+pair.token};
  if(body!==undefined)headers['Content-Type']='application/json';
  if(version)headers['X-Version']=version;
  const r=await fetch(pair.url+'/sync/'+path,{
    method,cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',
    headers,signal:AbortSignal.timeout(method==='PUT'?60000:40000),
    body:body===undefined?undefined:JSON.stringify(body)
  });
  const data=await r.json();
  if(!r.ok)throw Error(data.error||'unavailable');
  return {data,version:r.headers.get('x-version')};
}
const meta=k=>'qq-version:'+k,dirty=k=>'qq-dirty:'+k;
let timer,running,again,adapter;
let status=syncEnabled()?'Eşitleme kontrol ediliyor…':'Bu cihazda kayıtlı';
function show(text){
  status=text;
  const el=document.querySelector('#syncStatus');
  if(el)el.textContent=text;
}
export function syncLabel(){return status;}
export function changed(key){
  if(!syncEnabled())return;
  localStorage.setItem(dirty(key),crypto.randomUUID());
  show('Değişiklikler bekliyor');
  clearTimeout(timer);timer=setTimeout(refresh,550);
}
async function transfer(key,remote,local){
  const version=localStorage.getItem(meta(key));
  const pending=localStorage.getItem(dirty(key));
  const modified=local && (pending||!version);
  if(!modified && (!remote || (version===remote && local)))return;
  if(modified && (!remote || remote===version)){
    const value=await adapter.read(key);
    if(!value)return;
    const {data}=await api(key,'PUT',value,remote);
    localStorage.setItem(meta(key),data.version);
    if(localStorage.getItem(dirty(key))===pending)localStorage.removeItem(dirty(key));
    else again=true;
    return;
  }
  const result=await api(key);
  if(pending!==localStorage.getItem(dirty(key))||!adapter.safe(key)){again=true;return;}
  if(modified){
    const mine=await adapter.read(key);
    if(JSON.stringify(mine)!==JSON.stringify(result.data)){
      const merged=await adapter.resolve(key,mine,result.data);
      if(!merged)throw Error('conflict');
      await adapter.write(key,merged);
      localStorage.setItem(meta(key),result.version);
      changed(key);again=true;return;
    }
  }else await adapter.write(key,result.data);
  localStorage.setItem(meta(key),result.version);
  localStorage.removeItem(dirty(key));
}
async function run(){
  if(!syncEnabled()){show('Bu cihazda kayıtlı');return;}
  if(!navigator.onLine)throw Error('offline');
  show('Eşitleniyor…');
  const {data:{files}}=await api('index');
  const local=new Set(adapter.keys());
  const keys=[...new Set([...local,...Object.keys(files)])].sort().reverse();
  let blocked=false;
  for(const key of keys){
    if(!adapter.safe(key)){blocked=true;continue;}
    try{await transfer(key,files[key],local.has(key));}
    catch(e){if(e.message!=='conflict')throw e;blocked=true;}
  }
  show(blocked?'Çakışma var · yerel kopya korundu':again?'Eşitleniyor…':'Bulutla eşitlendi');
}
export async function refresh(){
  if(!adapter)return;
  if(!syncEnabled()){show('Bu cihazda kayıtlı');return;}
  if(running){again=true;return running;}
  again=false;
  running=run().catch(err=>{
    if(err?.message==='sync_binding')show('Yalnızca AI bağlı · Eşitleme için KV ekle');
    else if(err?.message==='pair')show('Eşleştirme kodu geçersiz');
    else show(navigator.onLine?'Eşitleme bekliyor · tekrar dene':'Çevrimdışı · cihazda kayıtlı');
  }).finally(()=>{running=null;adapter.done();if(again)setTimeout(refresh,600);});
  return running;
}
export function startSync(callbacks){
  adapter=callbacks;
  addEventListener('online',refresh);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});
  if(syncEnabled())refresh();
}
