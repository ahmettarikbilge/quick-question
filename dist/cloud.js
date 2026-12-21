import {getPair,refresh} from './sync.js';
const $=s=>document.querySelector(s);
const key='qq-pair-v1',pending='qq-setup-v1';
const labels={qwen:'Qwen3.8 27B'};
const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
const cache=new Map();
function endpoint(url){
  const m=url.trim().match(/^(?:https:\/\/)?([a-z0-9-]+\.[a-z0-9-]+\.workers\.dev)\/?$/i);
  if(!m)throw Error('address');
  return 'https://'+m[1].toLowerCase();
}
const errors={
  pair:'Eşleştirme kodu geçersiz. Worker kodunu ve bağlantıyı kontrol et.',
  address:'Kendi Worker adresini https://ad.hesap.workers.dev biçiminde gir.',
  binding:'Worker ayarlarında AI adlı Workers AI bağlantısı eksik.',
  quota:'Cloudflare kullanım sınırına ulaşıldı. Yerel asistanı kullanabilirsin.',
  length:'Bu soru eksik veya bulut için fazla uzun. Kalem simgesiyle kontrol et.',
  filtered:'Yanıt güvenle gösterilemedi. Yerel asistan kullanılabilir.',
  unavailable:'Buluta ulaşılamadı. Yerel asistan kullanılabilir.',
  storage:'Tarayıcı yerel kayda izin vermedi.'
};
const message=e=>Object.hasOwn(errors,e.message)?errors[e.message]:errors.unavailable;
async function request(config,payload){
  if(!navigator.onLine)throw Error('unavailable');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),payload.task==='status'?9000:35000);
  try{
    const r=await fetch(endpoint(config.url)+'/assist',{
      method:'POST',redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+config.token},signal:controller.signal,
      body:JSON.stringify({...payload,engine:config.engine})
    });
    if(r.status===429)throw Error('quota');
    const result=await r.json();
    if(!r.ok)throw Error(result.error||'unavailable');
    if(result.model!==('@cf/qwen/qwen3.8-27b'))throw Error('unavailable');
    return result;
  }finally{clearTimeout(timer);}
}
function label(){
  const config=getPair();
  const btn=$('#connectCloud');
  if(!btn)return;
  if(!config){btn.textContent='Bulut asistanı ve eşitlemeyi bağla';return;}
  const parts=[];
  if(config.ai!==false)parts.push(labels.qwen);
  if(config.sync!==false)parts.push('Eşitleme');
  btn.textContent='Bulut · '+(parts.join(' + ')||'Bağlı');
}
async function copy(value,info){
  try{await navigator.clipboard.writeText(value);info.textContent='Kopyalandı.';}
  catch{
    const field=document.createElement('textarea');field.readOnly=true;field.value=value;
    info.textContent='Metni seçip kopyala.';info.append(field);field.select();
  }
}
export function setup(){
  label();
  const trigger=$('#connectCloud');
  if(!trigger)return;
  trigger.onclick=()=>{
    const dlg=$('#cloudDialog'),config=getPair();
    const info=$('#cloudInfo'),form=$('#cloudForm'),address=$('#workerUrl');
    form.reset();
    info.textContent='';
    address.value=config?.url||'';
    const stateParts=[];
    if(config){
      if(config.ai!==false)stateParts.push(labels[config.engine]);
      if(config.sync!==false)stateParts.push('Cihazlar arası eşitleme');
    }
    $('#cloudState').textContent=config?'Bağlı · '+(stateParts.join(' · ')||'Etkin'):'Yerel asistan etkin · Veriler bu cihazda kayıtlı';
    $('#pairedTools').hidden=!config;
    $('#newSetup').open=!config;
    $('#newSetup').hidden=!!config;
    $('#otherDevice').hidden=!!config;
    $('#pairCode').value='';
    $('#copyWorker').onclick=async()=>{
      const btn=$('#copyWorker');btn.disabled=true;
      try{
        const token=localStorage.getItem(pending)||hex(crypto.getRandomValues(new Uint8Array(24)));
        localStorage.setItem(pending,token);
        const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));
        const r=await fetch('./qq-worker.js');
        const code=await r.text();
        if(!r.ok||!code.includes('__PAIR_DIGEST__'))throw Error('unavailable');
        const filled=code.replace('__PAIR_DIGEST__',digest).replace('__SITE_ORIGIN__',location.origin);
        await copy(filled,$('#copyInfo'));
      }catch{$('#copyInfo').textContent='Kod hazırlanamadı. Tarayıcı kaydını ve bağlantıyı kontrol et.';}
      finally{btn.disabled=false;}
    };
    $('#exportPair').onclick=()=>copy(config.url+'#'+config.token,info);
    if($('#exportLink'))$('#exportLink').onclick=()=>{
      const base=location.protocol.startsWith('http')&&!location.hostname.startsWith('127.')&&location.hostname!=='localhost'
        ?location.origin+location.pathname:'https://ahmettarikbilge.github.io/quick-question/';
      copy(base+'#pair='+encodeURIComponent(config.url+'#'+config.token),info);
    };
    $('#disconnect').onclick=()=>{
      localStorage.removeItem(key);localStorage.removeItem(pending);cache.clear();label();refresh();dlg.close();
    };
    $('#pairCode').oninput=e=>{
      const entry=e.target.value.trim();
      if(entry.includes('#'))address.value=entry.split('#')[0];
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const btn=$('#checkCloud');
      const code=$('#pairCode').value.trim();
      const token=code?code.split('#').at(-1):config?.token||localStorage.getItem(pending);
      if(!token||!/^[a-f0-9]{48}$/.test(token)){info.textContent='Önce Worker kodunu kopyala veya diğer cihazdaki eşleştirme kodunu gir.';return;}
      btn.disabled=true;info.textContent='Bağlantı kontrol ediliyor…';
      try{
        const next={url:endpoint(address.value),engine:'qwen',token};
        if(config&&next.url!==config.url)throw Error('address');
        const result=await request(next,{task:'status'});
        if(!dlg.open)return;
        if(result.ready!==true)throw Error('unavailable');
        next.ai=result.ai!==false;
        next.sync=Boolean(result.sync);
        try{localStorage.setItem(key,JSON.stringify(next));localStorage.removeItem(pending);}catch{throw Error('storage');}
        cache.clear();label();refresh();dlg.close();$('#connectCloud').click();
        $('#cloudInfo').textContent=next.sync?'Bağlantı ve eşitleme doğrulandı.':'AI bağlantısı doğrulandı. Eşitleme için Worker’a SYNC adlı KV ekle.';
      }catch(err){info.textContent=message(err);}
      finally{btn.disabled=false;}
    };
    address.readOnly=!!config;
    dlg.showModal();dlg.scrollTop=0;
  };
}
export async function checkPairLink(){
  if(!location.hash.startsWith('#pair='))return '';
  const raw=decodeURIComponent(location.hash.slice(6));
  history.replaceState(null,'','#studio');
  const parts=raw.split('#');
  const url=parts[0],token=parts.at(-1);
  if(!url||!token||!/^[a-f0-9]{48}$/.test(token))return 'Eşleştirme linki geçersiz.';
  try{
    const next={url:endpoint(url),engine:'qwen',token};
    const result=await request(next,{task:'status'});
    if(result.ready!==true)throw Error('unavailable');
    next.ai=result.ai!==false;
    next.sync=Boolean(result.sync);
    localStorage.setItem(key,JSON.stringify(next));
    localStorage.removeItem(pending);
    cache.clear();label();refresh();
    return next.sync?'Cihaz otomatik eşleştirildi · AI ve eşitleme etkin.':'Cihaz otomatik eşleştirildi · AI etkin.';
  }catch(err){return message(err);}
}
export function cloudAction(container,q,card=null,onUse=null){
  const config=getPair();
  if(!container||!config||config.ai===false||!q)return;
  const btn=document.createElement('button'),note=document.createElement('p'),answer=document.createElement('p');
  btn.type='button';btn.className='quiet';
  btn.textContent=labels[config.engine]+(card?' ile açıkla':' ile ipucu al');
  note.className='minor';
  note.textContent='Dokunduğunda yalnızca bu soru, şıkları ve varsa seçtiğin ifade Cloudflare’a gider.';
  answer.setAttribute('role','status');
  container.append(btn,note,answer);
  btn.onclick=async()=>{
    if(btn.disabled)return;
    const payload={task:card?'word':'hint',stem:q.stem,options:q.options.map(o=>o.text)};
    if(card)Object.assign(payload,{word:card.word,context:card.context,offset:card.offset??0});
    const id=JSON.stringify([config.engine,payload]);
    btn.disabled=true;answer.textContent='Yanıt hazırlanıyor…';
    try{
      const result=cache.get(id)||await request(config,payload);
      if(!container.isConnected)return;
      if(card){
        if(typeof result.meaning!=='string'||typeof result.why!=='string')throw Error('filtered');
        answer.textContent=result.meaning+' · '+result.why;
        const use=document.createElement('button');use.className='link';use.type='button';use.textContent='Bu anlamı kartıma aktar';
        use.onclick=()=>onUse(result.meaning);container.append(use);
      }else{
        if(typeof result.hint!=='string')throw Error('filtered');
        answer.textContent=result.hint;
      }
      if(cache.size>=40)cache.delete(cache.keys().next().value);
      cache.set(id,result);
      btn.hidden=true;note.textContent=labels[config.engine]+' · Yanıtı kontrol et';
    }catch(err){answer.textContent=message(err);btn.disabled=false;}
  };
}
