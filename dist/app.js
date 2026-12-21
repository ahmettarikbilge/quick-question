import {categories,pool,draw,assemble} from './pool.js';
import {exams} from './catalog.js';
import {annotated} from './gloss.js';
import {syncEnabled,startSync,changed,syncLabel,refresh} from './sync.js';
import {setup,checkPairLink} from './cloud.js';
import {splitStem,fresh,marked,toggleStar,scoreRound,activate,answerAt,reviewGroups,mergeRound} from './round.js';
import {study,vocabulary,wordCards} from './words.js';
import {readFile,parseFiles,blankOptions} from './reader.js';

const $=selector=>document.querySelector(selector), app=$('#app'), input=$('#files');
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const icons={upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',stack:'<path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5m-18 5 9 5 9-5"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'};
function icon(name){return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';}
const intro=(title,subtitle)=>'<div class="intro"><h1>'+title+'</h1><p>'+subtitle+'</p></div>';
let current=null, game=null, busy=false, notice='', library=[], volatile=false;
const dbPromise=new Promise((resolve,reject)=>{const req=indexedDB.open('quick-question-atolye',1);req.onupgradeneeded=()=>req.result.createObjectStore('sets',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);}).catch(()=>null);
async function allSets(){const db=await dbPromise;if(!db){volatile=true;return [];}
  return new Promise((ok,fail)=>{const req=db.transaction('sets').objectStore('sets').getAll();req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);});
}
async function storeSet(record){
  const db=await dbPromise;
  if(!db)throw Error();
  await new Promise((ok,fail)=>{
    const tx=db.transaction('sets','readwrite');
    tx.objectStore('sets').put(record);tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);tx.onerror=()=>fail(tx.error);
  });
}
async function save(){
  const record=current;if(!record)return;
  if(syncEnabled())localStorage.removeItem('qq-removed:'+record.id);
  library=[record,...library.filter(s=>s.id!==record.id)];
  try{await storeSet(record);changed('set-'+record.id);}
  catch{volatile=true;notice='Tarayıcı bu seti kalıcı kaydedemedi. Bu sekmede çalışmaya devam edebilirsin.';const n=$('#storageStatus');if(n)n.textContent=notice;}
}
function go(hash){if(location.hash===hash)render();else location.hash=hash;}
Object.assign(icons,{
  edit:'<path d="m16 4 4 4M4 20l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L5 15Z"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="9" r="1.5"/><path d="m4 18 5-5 3 3 4-5 5 6"/>',
  bolt:'<path d="M14 2 4 14h7l-1 8 10-12h-7Z"/>',
  fire:'<path d="M12 22a8 8 0 0 0 8-8c0-4-3-9-8-12 1 5-2 8-4 10-1-2-1-3-1-5-2 2-3 5-3 7a8 8 0 0 0 8 8Z"/>',
  play:'<path d="M7 4v16l13-8Z" fill="currentColor"/>',
  check:'<path d="m5 12 5 5L20 6"/>',
  cross:'<path d="m6 6 12 12M18 6 6 18"/>'
});

function getRound(set) {
  try {
    const round=JSON.parse(localStorage.getItem('round:'+set.id));
    if(round?.order?.length && round.order.every(i=>set.questions[i])) {
      // Rounds saved before free navigation were always answered in order.
      round.sequence ??= round.picks.flatMap((answer,i)=>answer?[i]:[]);
      round.visited ??= [...new Set([...round.sequence,round.index])];
      return round;
    }
  } catch {}
  return null;
}

function remember() {
  try {
    localStorage.setItem('round:'+current.id,JSON.stringify(game));changed('round-'+current.id);
  } catch {
    notice='Bu tarayıcı tur ilerlemesini kaydedemedi.';
  }
}

const removed=id=>localStorage.getItem('qq-removed:'+id);
const recordId=key=>key.slice(key.indexOf('-')+1);
async function removeLocal(id,stamp){
  const db=await dbPromise;
  if(db)await new Promise((ok,fail)=>{
    const tx=db.transaction('sets','readwrite');
    tx.objectStore('sets').delete(id);
    tx.oncomplete=ok;tx.onabort=tx.onerror=()=>fail(tx.error);
  });
  if(syncEnabled())localStorage.setItem('qq-removed:'+id,stamp);
  localStorage.removeItem('round:'+id);
  library=library.filter(s=>s.id!==id);
  if(current?.id===id){current=null;game=null;}
}
function confirmDelete(set){
  const dlg=$('#deleteDialog');
  dlg.innerHTML=`<h2 id="deleteTitle">Seti silmek istiyor musun?</h2>
    <p><b>${escape(set.name)}</b></p>
    <p>Bu set ve ilerlemen ${syncEnabled()?'bu cihazdan ve eşitlenen cihazlarından':'bu cihazdan'} silinecek. Kelime kartların korunacak.${exams.some(e=>e.id===set.id)?' Kitapçığı Hazır setler’den yeniden açabilirsin.':''}</p>
    <div role="status"></div><div class="actions"><button class="secondary" id="cancelDelete">Vazgeç</button>
    <button class="primary danger" id="confirmDelete">Seti sil</button></div>`;
  $('#cancelDelete').onclick=()=>dlg.close();
  $('#confirmDelete').onclick=async e=>{
    const button=e.currentTarget;
    button.disabled=true;
    try{
      await removeLocal(set.id,crypto.randomUUID());
      changed('set-'+set.id);changed('round-'+set.id);
      dlg.close();render();
      if($('#libraryStatus'))$('#libraryStatus').textContent='Set silindi.';
      refresh();
    }catch{button.disabled=false;dlg.querySelector('[role=status]').textContent='Set silinemedi. Lütfen tekrar dene.';}
  };
  dlg.showModal();
}
function bindLibrary(){
  const close=()=>app.querySelectorAll('.setShell.reveal').forEach(el=>{
    el.classList.remove('reveal');el.querySelector('.setMenu').setAttribute('aria-expanded','false');
  });
  for(const shell of app.querySelectorAll('.setShell')){
    const row=shell.querySelector('.setrow'),set=library.find(s=>s.id===row.dataset.set);
    const menu=shell.querySelector('.setMenu'),trash=shell.querySelector('.setTrash');
    let start,swiped=false;
    const toggle=on=>{close();shell.classList.toggle('reveal',on);menu.setAttribute('aria-expanded',String(on));};
    menu.onclick=()=>toggle(!shell.classList.contains('reveal'));
    trash.onclick=()=>confirmDelete(set);
    shell.onkeydown=e=>{if(e.key==='Escape')toggle(false);};
    shell.ontouchstart=e=>{
      swiped=false;start=e.touches.length===1?e.touches[0]:null;
    };
    shell.ontouchend=e=>{
      if(!start)return;
      const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
      start=null;
      if(Math.abs(dx)>40&&Math.abs(dx)>1.35*Math.abs(dy)){
        swiped=true;toggle(dx<0);
        if(e.cancelable)e.preventDefault();
      }
    };
    shell.ontouchcancel=()=>{start=null;};
    row.onclick=e=>{
      if(swiped&&e.detail){swiped=false;return;}
      if(shell.classList.contains('reveal'))return toggle(false);
      openSet(set);
    };
    const restore=shell.querySelector('.restoreMain');
    if(restore)restore.onclick=()=>{
      const saved=getRound(set);
      if(!saved?.main)return;
      current=set;notice='';game={...saved.main,stars:saved.stars};
      remember();go('#play/'+set.id);
    };
    for(const b of shell.querySelectorAll('[data-quick]'))b.onclick=()=>{
      const saved=getRound(set);
      if(!saved)return;
      current=set;notice='';game=saved.main?{...saved.main,stars:saved.stars}:saved;
      beginReview(b.dataset.quick);
    };
  }
}
function quickReview(set,round){
  if(!round)return '';
  if(round.main)return '<button class="quickReview restoreMain">Ana tura dön</button>';
  const groups=reviewGroups(round,set.questions);
  return Object.entries(groups).map(([key,ids])=>ids.length?
    `<button class="quickReview" data-quick="${key}">${reviewNames[key]} · ${ids.length}</button>`:'').join('');
}

function setRows(sets,manage=false) {
  if (!sets.length) return '<p class="muted">İlk setin için bir PDF veya görsel yükle.</p>';
  return sets.map(set=>{
    const round=getRound(set);
    const finished=round && round.index===round.order.length && answeredCount(round)===round.order.length;
    const resume=round && !finished && (round.main || round.index || answeredCount(round));
    const action=finished?'Özeti gör':resume?'Devam et':'Oyna';
    const info=resume?' · '+(round.main?reviewNames[round.mode]+' · ':'')+answeredCount(round)+'/'+round.order.length+' yanıtlandı':'';
    const known=set.questions.filter(q=>q.answer).length;
    const quick=manage?quickReview(set,round):'';
    const row=`<button class="setrow" data-set="${escape(set.id)}">
      <span class="tile">${icon('stack')}</span>
      <div><b class="filename">${escape(set.name)}</b>
      <span class="minor">${set.questions.length} soru · ${known} cevap eşleşti${info}</span></div>
      <span class="openSet">${icon('play')}${action}</span></button>`;
    if(!manage)return row;
    return `<article class="setShell"><div class="setSlide"><div class="setFront">${row}
      <button type="button" class="setMenu" aria-expanded="false" aria-label="${escape(set.name)} için silme seçeneğini göster" title="Silme seçeneğini göster">•••</button></div>
      <button class="setTrash" aria-label="${escape(set.name)} setini sil">Sil</button></div>
      ${quick?'<div class="quickActions"><span>'+(round.main?'Tekrar turu':'Tekrar çöz')+'</span>'+quick+'</div>':''}</article>`;
  }).join('');
}

let repaint=false;
const syncBar=()=>syncEnabled()?'<div class="account"><button class="link" id="syncStatus" title="Şimdi eşitle">'+syncLabel()+'</button><span class="minor">Kaynak sayfalar bu cihazda kalır.</span></div>':'';
function initializeAccount(){
  for(const dlg of document.querySelectorAll('#wordDialog,#editor,#deleteDialog')){
    dlg.addEventListener('close',()=>{
      if(syncEnabled()&&Object.keys(localStorage).some(k=>k.startsWith('qq-dirty:')))refresh();
    });
  }
  startSync({
    safe(key){
      if(busy||volatile||document.querySelector('#editor[open],#wordDialog[open],#deleteDialog[open]'))return false;
      return true;
    },
    keys(){
      const keys=[];
      for(const set of library){
        keys.push('set-'+set.id);
        if(getRound(set))keys.push('round-'+set.id);
      }
      for(const k of Object.keys(localStorage))if(k.startsWith('qq-removed:')){
        const id=k.slice('qq-removed:'.length);
        keys.push('set-'+id,'round-'+id);
      }
      if(localStorage.getItem('qq-vocabulary-v1'))keys.push('cards');
      return keys;
    },
    async read(key){
      if(key==='cards')return wordCards();
      const deleted=removed(recordId(key));
      if(deleted)return {deleted};
      if(key.startsWith('round-'))return JSON.parse(localStorage.getItem('round:'+key.slice(6)));
      const set=library.find(s=>s.id===key.slice(4));
      const questions=structuredClone(set.questions);
      for(const q of questions){
        if(q.figure && !q.figureImage && set.pages[q.page]?.image)
          q.figureImage=await cropQuestion({...q,...q.figure},set);
      }
      return {id:set.id,name:set.name,created:set.created,questions,pages:set.pages.map(({label})=>({label}))};
    },
    async write(key,value){
      if(key==='cards'){
        wordCards(value);repaint=true;return;
      }
      if(value.deleted){
        const id=recordId(key);
        if(key.startsWith('set-'))await removeLocal(id,value.deleted);
        else if(removed(id))localStorage.removeItem('round:'+id);
        repaint=true;return;
      }
      if(key.startsWith('round-')){
        const id=key.slice(6);
        if(removed(id))return;
        if(!library.some(s=>s.id===id))throw Error('missing set');
        localStorage.setItem('round:'+id,JSON.stringify(value));
        if(current?.id===id)game=getRound(current);
      }else{
        if(key!=='set-'+value.id||!value.questions?.length)throw Error('invalid set');
        const prev=library.find(s=>s.id===value.id);
        if(prev)value.pages=prev.pages;
        await storeSet(value);
        localStorage.removeItem('qq-removed:'+value.id);
        library=[value,...library.filter(s=>s.id!==value.id)].sort((a,b)=>b.created-a.created);
        if(current?.id===value.id)current=value;
      }
      repaint=true;
    },
    resolve(key,mine,other){
      if(key==='cards'){
        const all=new Map();
        for(const c of [...other,...mine])all.set(JSON.stringify([c.word,c.context]),c);
        return [...all.values()];
      }
      if(mine?.deleted||other?.deleted)return mine?.deleted?mine:other;
      if(key.startsWith('round-') && mine.run===other.run && JSON.stringify(mine.order)===JSON.stringify(other.order)){
        return mergeRound(mine,other);
      }
      return null;
    },
    done(){
      if(repaint && !busy && !document.querySelector('dialog[open]')){
        repaint=false;render();
      }
    }
  });
}

function browseLink(){
  return `<a class="shelf" href="#ready"><span class="shelfIcon">${icon('stack')}</span><span><b>Hazır setler</b><small>YDS ve YÖKDİL · ${exams.length} set</small></span><span class="shelfGo">Göz at →</span></a>`;
}
const groups=['Öncelikli','YDS','Sosyal','Fen','Sağlık'];
function catalogView(hash){
  const filter=groups[Number(hash.split('/')[1])]||groups[0];
  const rows=exams.filter(e=>filter===groups[0]?['Sosyal','YDS'].includes(e.group):e.group===filter);
  const rank=e=>100*Number(e.session.slice(0,4))+(Number(e.session.split('/')[1])||(e.session.includes('Sonbahar')?2:1));
  rows.sort((a,b)=>rank(b)-rank(a)||a.group.localeCompare(b.group));
  app.innerHTML=`<section class="studio ready">
    ${intro('Hazır setler','İngilizce · Kitapçıklar ve çalışma setleri')}
    ${categoriesLink()}<nav class="filters" aria-label="Sınav filtresi">${groups.map((g,i)=>`<a href="#ready/${i}" ${filter===g?'aria-current="page"':''}>${g}</a>`).join('')}</nav>
    <div class="readyCount">${filter===groups[0]?'YDS ve YÖKDİL Sosyal · ':''}${rows.length} set · ${rows.reduce((n,e)=>n+(e.count??80),0).toLocaleString('tr-TR')} soru</div>
    <p id="readyNotice" role="status"></p>
    <div class="examGrid">${rows.map(exam=>{
      const set=library.find(s=>s.id===exam.id),round=set&&getRound(set);
      const done=round?answeredCount(round):0,total=round?.order.length||set?.questions.length||80;
      const finished=done===total&&round?.index===total;
      const label=finished?'Özeti gör':round&&(round.main||done||round.index)?'Devam et':'Başla';
      return `<button type="button" class="examCard" data-exam="${exam.id}">
        <span class="examTag ${exam.group==='YDS'?'yds':''}">${exam.group==='YDS'?'YDS':'YÖKDİL '+exam.group}</span>
        <b>${exam.session}</b><span class="examInfo"><span>${exam.partial?'Fotoğraflar · ':''}${round?.main?reviewNames[round.mode]+' · ':''}${round?done+'/'+total+' yanıt':(exam.count??80)+' soru'}</span><strong>${label} →</strong></span>
        <span class="meter"><i style="width:${100*done/total}%"></i></span></button>`;
    }).join('')}</div>
    <p class="minor">Kaynak · ÖSYM. 2020/2 YÖKDİL, 28 Şubat 2021’de yapıldı.</p></section>`;
  for(const button of app.querySelectorAll('[data-exam]'))button.onclick=async()=>{
    const exam=rows.find(e=>e.id===button.dataset.exam);
    const existing=()=>library.find(s=>s.id===exam.id);
    if(existing())return openSet(existing());
    button.disabled=true;
    try{
      const response=await fetch('./sets/'+exam.id+'.json');
      if(!response.ok)throw Error();
      const data=await response.json();
      if(data.questions?.length!==(exam.count??80))throw Error();
      if(!button.isConnected)return;
      if(existing())return openSet(existing());
      current={id:exam.id,name:exam.name,created:Date.now(),pages:data.pages,questions:data.questions};
      save();startGame();
    }catch{
      if(button.isConnected)$('#readyNotice').textContent='Set açılamadı. İnternet bağlantını kontrol edip tekrar dene.';
    }finally{button.disabled=false;}
  };
}

function categoriesLink(){
  return '<a href="#topics" class="shelf topicsLink"><span class="shelfIcon">'+icon('stack')+'</span><span><b>Kategoriler</b><small>Kelime, çeviri, paragraf ve daha fazlası</small></span><span class="shelfGo">Seç →</span></a>';
}
function topicsView(hash){
  const filters=[...groups,'Tümü'],filter=filters[+hash.split('/')[1]]||groups[0];
  const source=exams.filter(e=>filter==='Tümü'||(filter===groups[0]?['YDS','Sosyal'].includes(e.group):filter===e.group));
  const lists=pool(source);
  const label=filter===groups[0]?'YDS ve YÖKDİL Sosyal':filter;
  app.innerHTML=`<section class="studio ready">
    <div class="row"><a class="link" href="#sets">← Setlerim</a><a class="link" href="#ready">Hazır setler →</a></div>
    ${intro('Kategoriler','Bir soru türü seç. Yeni turunu Setlerim’e kaydedelim.')}
    <nav class="filters" aria-label="Kategori kaynağı">${filters.map((g,i)=>`<a href="#topics/${i}" ${filter===g?'aria-current="page"':''}>${g}</a>`).join('')}</nav>
    <div class="readyCount">${label} · ${source.length} kitapçık</div>
    <div class="row poolSize"><label for="poolSize">Tur uzunluğu</label><select id="poolSize">
    ${[10,20,40,80].map(n=>`<option value="${n}" ${n===20?'selected':''}>${n} soru</option>`).join('')}</select></div>
    <p id="topicStatus" role="status"></p>
    <div class="examGrid topicsGrid">${lists.map((items,i)=>!items.length?'':`<button class="examCard" data-topic="${i}">
      <b>${categories[i]}</b><span class="examInfo"><span>${items.length} soru</span><strong>Başla →</strong></span></button>`).join('')}</div>
    </section>`;
  const status=$('#topicStatus'),buttons=app.querySelectorAll('[data-topic]');
  const size=$('#poolSize');
  size.onchange=()=>{
    for(const b of buttons){
      const available=lists[b.dataset.topic].length;
      b.querySelector('strong').textContent=available<Number(size.value)?available+' soru çöz →':'Başla →';
    }
  };
  size.onchange();
  for(const button of buttons)button.onclick=async()=>{
    const type=+button.dataset.topic,items=lists[type];
    const seen=new Set(library.flatMap(s=>s.questions.map(q=>q.sourceId).filter(Boolean)));
    const selection=draw(items,+$('#poolSize').value,seen);
    for(const b of buttons)b.disabled=true;
    status.textContent=selection.length+' soru hazırlanıyor…';
    try{
      const questions=await assemble(selection,async id=>{
        const response=await fetch('./sets/'+id+'.json');
        if(!response.ok)throw Error();
        return response.json();
      });
      if(!button.isConnected)return;
      const name=categories[type]+' · '+label;
      let nth=1;
      while(library.some(s=>s.name===name+' · '+nth))nth++;
      current={id:crypto.randomUUID(),created:Date.now(),name:name+' · '+nth,questions,
        pages:questions.map(q=>({label:q.origin+' · '+q.number+'. soru'}))};
      notice='';save();startGame();
    }catch{
      status.textContent='Sorular yüklenemedi. Bağlantını kontrol edip tekrar dene.';
      for(const b of buttons)b.disabled=false;
    }
  };
}

function studio() {
  app.innerHTML=`<section class="studio">
    ${intro('Soru atölyesi','PDF veya görsel yükle. Soruları çöz, yeni kelimeleri kartlarına ekle.')}
    ${browseLink()}<section class="upload">
      <div class="drop">
        <div class="uploadmark">${icon('upload')}</div>
        <h2>Dosyalarını buraya bırak</h2>
        <p>PDF, PNG, JPG veya WebP · Dosya başına 20 MB · En fazla 150 sayfa</p>
        <button id="choose" class="primary">Dosya seç</button>
        <div class="samples"><span>Örneklerle dene</span><button class="link" id="sample">Geometri</button><button class="link" id="english">İngilizce</button></div>
      </div>
      <div class="footnote">${icon('lock')} Türkçe ve İngilizce metinler bu cihazda okunur.</div>
      <button id="connectCloud" class="link"></button>${syncBar()}
    </section>
    <div role="status">${notice?'<p class="note">'+escape(notice)+'</p>':''}</div>
    ${library.length?`<section class="section"><div class="sectionhead"><h2>Son setlerim</h2>
      <a class="link" href="#sets">Tümünü gör</a></div>${setRows(library.slice(0,3))}</section>`:''}
    </section>`;
  setup();
  $('#choose').onclick=()=>input.click();
  const zone=$('.drop');
  zone.ondragover=e=>{e.preventDefault();zone.classList.add('over');};
  zone.ondragleave=()=>zone.classList.remove('over');
  zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');prepare([...e.dataTransfer.files]);};
  $('#english').onclick=$('#sample').onclick=async e=>{
    const english=e.currentTarget.id==='english';
    e.currentTarget.disabled=true;
    try {
      const res=await fetch(english?'./assets/english.pdf':'./assets/geometri.pdf');
      if(!res.ok)throw Error();
      await prepare([new File([await res.blob()],english?'İngilizce kelime alıştırması.pdf':'Geometri antrenmanı.pdf',{type:'application/pdf'})]);
    } catch {
      busy=false;
      notice='Örnek PDF açılamadı. Yeniden deneyebilirsin.';
      render();
    }
  };
}

async function exportBackup(){
  const sets=[];
  for(const set of library){
    const questions=structuredClone(set.questions);
    for(const q of questions){
      if(q.figure && !q.figureImage && set.pages[q.page]?.image)
        q.figureImage=await cropQuestion({...q,...q.figure},set);
    }
    sets.push({id:set.id,name:set.name,created:set.created,questions,pages:set.pages.map(({label})=>({label}))});
  }
  const rounds={};
  for(const set of library){
    const r=getRound(set);
    if(r)rounds[set.id]=r;
  }
  const data={version:1,exportedAt:new Date().toISOString(),sets,rounds,cards:wordCards()};
  const blob=new Blob([JSON.stringify(data)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download='quick-question-yedek-'+new Date().toISOString().slice(0,10)+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function importBackup(file){
  if(!file)return;
  const status=$('#libraryStatus')||$('#backupStatus');
  try{
    const data=JSON.parse(await file.text());
    if(!data||data.version!==1||!Array.isArray(data.sets))throw Error('invalid');
    let addedSets=0;
    for(const incoming of data.sets){
      if(!incoming?.id||!Array.isArray(incoming.questions)||!incoming.questions.length)continue;
      const prev=library.find(s=>s.id===incoming.id);
      if(prev)incoming.pages=prev.pages;
      await storeSet(incoming);
      localStorage.removeItem('qq-removed:'+incoming.id);
      library=[incoming,...library.filter(s=>s.id!==incoming.id)].sort((a,b)=>b.created-a.created);
      changed('set-'+incoming.id);
      addedSets++;
    }
    if(data.rounds&&typeof data.rounds==='object'){
      for(const [id,incoming] of Object.entries(data.rounds)){
        const set=library.find(s=>s.id===id);
        if(!set||!incoming?.order?.length)continue;
        const mine=getRound(set);
        let next=incoming;
        if(mine&&mine.run===incoming.run&&JSON.stringify(mine.order)===JSON.stringify(incoming.order)){
          next=mergeRound(mine,incoming);
        }else if(mine&&answeredCount(mine)>answeredCount(incoming)){
          next=mine;
        }
        localStorage.setItem('round:'+id,JSON.stringify(next));
        changed('round-'+id);
      }
    }
    let cardCount=0;
    if(Array.isArray(data.cards)){
      const all=new Map();
      for(const c of [...data.cards,...wordCards()])all.set(JSON.stringify([c.word,c.context]),c);
      const merged=[...all.values()];
      wordCards(merged);changed('cards');
      cardCount=data.cards.length;
    }
    render();
    const out=$('#libraryStatus')||$('#backupStatus');
    if(out)out.textContent='Yedek yüklendi: '+addedSets+' set, '+cardCount+' kelime kartı.';
  }catch{
    if(status)status.textContent='Yedek dosyası okunamadı. Geçerli bir Quick Question JSON yedeği seç.';
  }
}
function libraryView() {
  app.innerHTML=`<section class="studio">${intro('Setlerim','Bir set seç veya yanlışlarını ve boşlarını tekrar çöz.')}
    <div class="shelves">${browseLink()}${categoriesLink()}</div>${syncBar()}
    <div class="row setGuide"><b>${library.length} set</b><span id="libraryStatus" class="minor" role="status">${library.length?'Silmek için sola kaydır veya ••• düğmesine dokun.':''}</span></div>
    ${setRows(library,true)}<div class="actions"><a href="#studio" class="primary">Dosya yükle</a><button type="button" class="secondary" id="exportBackup">Yedekle (JSON)</button><button type="button" class="quiet" id="importBackup">Yedekten yükle</button></div></section>`;
  $('#exportBackup').onclick=exportBackup;
  $('#importBackup').onclick=()=>$('#backupFile').click();
}
$('#backupFile').onchange=e=>{const f=e.target.files?.[0];e.target.value='';importBackup(f);};
input.onchange=()=>{const files=[...input.files];input.value='';prepare(files);};

async function prepare(files) {
  if(!files.length||busy)return;
  busy=true;
  notice='';
  const warnings=[], pages=[], sources=[], names=[];
  app.innerHTML=`<section class="studio">
    ${intro('Sorular hazırlanıyor','Sorular ve cevap anahtarı eşleştiriliyor.')}
    <section class="card" role="status"><h2 class="filename" id="progressFile"></h2>
    <div class="progress"><i></i></div><p id="step" class="muted">Dosya açılıyor…</p></section></section>`;
  for(const [i,file] of files.entries()){
    try {
      if(file.size>20*1024*1024)throw Error('Dosya 20 MB sınırını aşıyor.');
      if(!/\.(pdf|png|jpe?g|webp)$/i.test(file.name)&&!['application/pdf','image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Desteklenmeyen dosya türü.');
      $('#progressFile').textContent=file.name;
      const extracted=await readFile(file,(msg,fraction)=>{
        $('#step').textContent=msg;
        $('.progress i').style.width=(100*(i+fraction)/files.length)+'%';
      });
      sources.push(extracted);
      extracted.forEach((p,j)=>pages.push({image:p.image,label:file.name+' · Sayfa '+(j+1)}));
      names.push(file.name);
    } catch(e) {
      warnings.push(file.name+' · '+(e.name==='PasswordException'?'Parola korumalı PDF açılamadı.':e.message||'Dosya okunamadı.'));
    }
  }
  busy=false;
  const questions=parseFiles(sources);
  const missing=questions.filter(q=>q.uncertain).length;
  if(missing)warnings.push(missing+' soruda okuma belirsizliği var. Bu sorular turda işaretlendi.');
  if(!questions.length) {
    notice=[...warnings,pages.length?'Soru bulunamadı. Soru kökü ve şıkların birlikte göründüğü bir sayfa yükle.':''].join(' ');
    go('#studio');
    return;
  }
  notice=warnings.join(' ');
  current={id:crypto.randomUUID(),created:Date.now(),name:names[0].replace(/\.[^.]+$/,'')+(names.length>1?' + '+(names.length-1):''),pages,questions};
  save();
  startGame();
}

function startGame(order=current.questions.map((_,i)=>i)) {
  game=fresh(order,getRound(current)?.stars);
  remember();
  go('#play/'+current.id);
}

function openSet(set) {
  current=set;
  notice='';
  game=getRound(set);
  if(!game)startGame();
  else go('#play/'+set.id);
}
function viewImage(src){const dlg=$('#viewer');$('.imagebox').classList.remove('big');$('.imagebox img').src=src;$('#zoom').textContent='Yakınlaştır';dlg.showModal();}
$('#close').onclick=()=>$('#viewer').close();$('#zoom').onclick=e=>{e.target.textContent=$('.imagebox').classList.toggle('big')?'Sığdır':'Yakınlaştır';};
async function cropQuestion(q,set=current){
  if(q.figureImage && !set.pages[q.page]?.image)return q.figureImage;
  const img=new Image();img.src=set.pages[q.page].image;await img.decode();
  const top=Math.floor(q.start*img.height),height=Math.max(1,Math.ceil(q.end*img.height)-top);
  const left=Math.floor((q.left??0)*img.width),width=Math.max(1,Math.ceil((q.right??1)*img.width)-left);
  const c=document.createElement('canvas');c.width=width;c.height=height;c.getContext('2d').drawImage(img,left,top,width,height,0,0,width,height);return c.toDataURL('image/jpeg',.94);
}

function editQuestion(index,adding=false) {
  const original=current.questions[index];
  const draft=adding
    ? {page:original.page,start:0,end:1,stem:'',options:blankOptions(),answer:''}
    : structuredClone(original);
  const editor=$('#editor');
  editor.innerHTML=`<form id="editForm">
    <div class="row"><h2 id="editTitle">${adding?'Soru ekle':'Soruyu düzenle'}</h2>
    <button type="button" class="tool" id="cancelTop" aria-label="Kapat">${icon('cross')}</button></div>
    <label class="field">Soru kökü<textarea id="stem" required rows="4">${escape(draft.stem)}</textarea></label>
    <div id="options"></div>
    <div class="actions"><button type="button" class="quiet" id="more">Şık ekle</button>
      <button type="button" class="quiet" id="less">Son şıkkı kaldır</button></div>
    <label class="field">Doğru cevap<select id="answer"></select></label>
    <label class="field">Kaynak sayfa<select id="page">${current.pages.map((pg,i)=>`<option value="${i}" ${i===draft.page?'selected':''}>${escape(pg.label)}</option>`).join('')}</select></label>
    <button type="button" class="link" id="view">Kaynak sayfayı aç</button>
    <div class="editActions"><button type="button" class="secondary" id="cancel">Vazgeç</button>
    <button type="submit" class="primary">Kaydet</button></div>
  </form>`;
  function options() {
    $('#options').innerHTML=draft.options.map((o,i)=>`<label class="field optionField">${escape(o.id)}
      <textarea data-opt="${i}" aria-label="${escape(o.id)} şıkkı" rows="1" placeholder="Şık metnini yaz">${escape(o.text)}</textarea></label>`).join('');
    $('#answer').innerHTML='<option value="">Bilinmiyor · Puansız</option>'+draft.options.map(o=>`<option ${o.id===draft.answer?'selected':''}>${escape(o.id)}</option>`).join('');
    $('#more').disabled=draft.options.length>=5;
    $('#less').disabled=draft.options.length<=2;
  }
  options();
  $('#options').oninput=e=>{draft.options[Number(e.target.dataset.opt)].text=e.target.value;};
  $('#answer').onchange=e=>{draft.answer=e.target.value;};
  $('#more').onclick=()=>{
    const id=[...'ABCDE'].find(id=>!draft.options.some(o=>o.id===id));
    if(id)draft.options.push({id,text:''});
    options();
  };
  $('#less').onclick=()=>{if(draft.options.pop().id===draft.answer)draft.answer='';options();};
  $('#view').hidden=!current.pages[draft.page]?.image;
  $('#view').onclick=()=>viewImage(current.pages[Number($('#page').value)].image);
  $('#cancel').onclick=$('#cancelTop').onclick=()=>editor.close();
  $('#editForm').onsubmit=e=>{
    e.preventDefault();
    draft.stem=$('#stem').value.trim();
    if(!draft.stem){$('#stem').focus();return;}
    const page=Number($('#page').value);
    if(page!==draft.page)Object.assign(draft,{page,start:0,end:1,left:0,right:1,figure:null,figureImage:null});
    if(adding) {
      (game.main||game).order.push(current.questions.length);
      current.questions.push(draft);
    } else {
      if(draft.answer!==original.answer)delete draft.answerSource;
      delete draft.conflict;
      delete draft.uncertain;
      current.questions[index]=draft;
      for(const round of [game,game.main].filter(Boolean)){
        const pos=round.order.indexOf(index);
        if(pos<0)continue;
        const boost=round.boosts?.[pos];
        if(boost)boost.hidden=boost.hidden.filter(id=>id!==draft.answer&&draft.options.some(o=>o.id===id));
        if(round.picks[pos]&&!draft.options.some(o=>o.id===round.picks[pos])){
          round.picks[pos]=null;round.sequence=round.sequence.filter(n=>n!==pos);
        }
      }
    }
    editor.close();
    remember();
    save();
    play();
    $('#storageStatus').textContent=adding?'Soru turun sonuna eklendi.':'Değişiklikler kaydedildi.';
  };
  editor.showModal();
  editor.scrollTop=0;
}

function answeredCount(round) {
  return round.picks.filter(Boolean).length;
}

function visit(index) {
  game.index=index;
  if(index<game.order.length && !game.visited.includes(index))game.visited.push(index);
  remember();
  play();
  window.scrollTo(0,0);
}

function nextBlank() {
  const length=game.order.length;
  for(let offset=1; offset<=length; offset++) {
    const candidate=(game.index+offset)%length;
    if(!game.picks[candidate])return candidate;
  }
  return -1;
}

function questionMap(stats) {
  const length=game.order.length;
  const remaining=length-answeredCount(game);
  const cells=game.order.map((questionIndex,i)=>{
    const answer=current.questions[questionIndex].answer;
    const pick=game.picks[i];
    let state='empty', label='Yanıtsız', mark='';
    if(pick) {
      if(!answer){state='neutral';label='Puansız';mark='•';}
      else if(answer===pick){state='correct';label='Doğru';mark='✓';}
      else {state='incorrect';label='Yanlış';mark='×';}
    }else if(game.visited.includes(i) && i!==game.index){
      state='skipped';label='Boş bırakıldı';mark='–';
    }
    const star=marked(game,questionIndex);
    return `<button class="mapCell ${state}" data-position="${i}"
      aria-label="${i+1}. soru, ${label}${star?", yıldızlı":""}" ${i===game.index?'aria-current="step"':''}>
      ${star?'<i class="mapStar">★</i>':''}${i+1}<span aria-hidden="true">${mark}</span></button>`;
  }).join('');
  const blank=nextBlank();
  return `<div class="mapHeader"><h3>Soru haritası</h3>
    <span class="minor">${answeredCount(game)}/${length} yanıt</span></div>
    <div class="mapGrid">${cells}</div>
    <div class="legend"><span class="okText">${stats.correct} doğru</span>
    <span class="badText">${stats.wrong.length} yanlış</span>
    <span>${remaining} yanıtsız</span>${stats.unknown?'<span>'+stats.unknown+' puansız</span>':''}</div>
    ${reviewButtons()}
    ${remaining && blank!==game.index?'<button class="quiet blanks">Sıradaki yanıtsız soruya git</button>':''}
    ${game.index<length?'<button class="link summary">Tur özeti</button>':''}`;
}

function bindMap(container) {
  bindReview(container);
  container.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button.matches('.closeMap'))return $('#mapDialog').close();
    let index;
    if(button.hasAttribute('data-position'))index=Number(button.dataset.position);
    else if(button.matches('.blanks'))index=nextBlank();
    else if(button.matches('.summary'))index=game.order.length;
    else return;
    if($('#mapDialog').open)$('#mapDialog').close();
    if(index>=0)visit(index);
  };
}

const reviewNames={starred:'Yıldızlılar',wrong:'Yanlışlar',blank:'Boşlar'};
function reviewButtons(){
  if(game.main)return '<button class="link returnMain">Ana tura dön</button>';
  const groups=reviewGroups(game,current.questions);
  if(!Object.values(groups).some(ids=>ids.length))return '';
  return '<div class="reviewButtons"><b>Tekrar turu başlat</b>'+Object.entries(groups).map(([key,ids])=>ids.length?
    `<button type="button" class="quiet" data-review="${key}">${reviewNames[key]} · ${ids.length}</button>`:'').join('')+'</div>';
}
function beginReview(mode){
  const order=reviewGroups(game,current.questions)[mode];
  if(!order.length)return;
  if($('#mapDialog').open)$('#mapDialog').close();
  game={...fresh(order,game.stars),main:game,mode};
  remember();go('#play/'+current.id);
  window.scrollTo(0,0);
}
function bindReview(container){
  container.querySelectorAll('[data-review]').forEach(button=>button.onclick=()=>beginReview(button.dataset.review));
  for(const b of container.querySelectorAll('.returnMain'))b.onclick=()=>{
    if($('#mapDialog').open)$('#mapDialog').close();
    game={...game.main,stars:game.stars};
    visit(game.index);
  };
}
function score(){return scoreRound(game,current.questions);}

function results(stats) {
  const remaining=game.order.length-answeredCount(game);
  app.innerHTML=`<section class="card quiz results">
    <div class="reward">${icon('bolt')} ${stats.xp} XP</div>
    ${game.main?'<p>'+reviewNames[game.mode]+'</p>':''}
    <h1>${remaining?'Tur özeti':'Tur tamamlandı!'}</h1>
    <div class="resultMap">${questionMap(stats)}</div>
    <div class="actions">
      ${!remaining?'<button class="secondary" id="again">Yeniden oyna</button>':''}
      <a class="quiet" href="#sets">Setlerim</a>
    </div></section>`;
  bindMap($('.resultMap'));
  if($('#again'))$('#again').onclick=()=>{
    if(!game.main)return startGame();
    game={...fresh(game.order,game.stars),mode:game.mode,main:game.main};visit(0);
  };
}

function play() {
  const stats=score();
  if(game.index===game.order.length)return results(stats);
  const index=game.order[game.index], q=current.questions[index];
  const pick=game.picks[game.index];
  const answered=Boolean(pick);
  const star=marked(game,index);
  const boost=game.boosts?.[game.index];
  const eligible=!answered&&q.answer&&!boost;
  const {instruction,text}=splitStem(q.stem);
  const correct=answered && q.answer===pick;
  const last=game.index+1===game.order.length;
  const message=!q.answer?'Seçimin kaydedildi. Bu soru puansız.':
    correct?'Doğru! +'+(10+stats.bonus)+' XP'+(stats.award?' · +1 çift cevap kazandın!':''):'Doğru cevap '+q.answer+' şıkkı.';
  const remaining=game.order.length-answeredCount(game);
  const map=questionMap(stats);
  app.innerHTML=`<div class="gameLayout"><section class="quiz">
    ${game.main?`<div class="row practice"><b>${reviewNames[game.mode]} · Tekrar</b><button class="link returnMain">Ana tura dön</button></div>`:''}
    <button id="showMap" class="quiet" aria-haspopup="dialog">Soru haritası · ${remaining} yanıtsız</button>
    <div class="row roundHead"><b class="count">Soru ${game.index+1} / ${game.order.length}</b>
      <div class="stats"><span>${icon('fire')} ${stats.streak} seri</span><span>${icon('bolt')} ${stats.xp} XP</span></div></div>
    <div class="progress"><i style="width:${100*answeredCount(game)/game.order.length}%"></i></div>
    ${notice?'<p class="note">'+escape(notice)+'</p>':''}
    <article class="card">
      <div class="row tools">${current.pages[q.page]?.image?`<button class="sourceLink" id="detail">${icon('image')} Kaynağı gör</button>`:''}
        <span class="minor">${q.number?escape(q.origin||'Kitapçık')+' · '+escape(q.number)+'. soru':''}</span>
        <button class="tool" id="star" aria-pressed="${star}" aria-label="${star?'Yıldızı kaldır':'Soruyu yıldızla'}" title="${star?'Yıldızı kaldır':'Soruyu yıldızla'}">${star?'★':'☆'}</button>
        <button class="tool" id="edit" title="Soruyu düzenle" aria-label="Soruyu düzenle">${icon('edit')}</button></div>
      <div class="wordTools">
        <button id="studyToggle" class="quiet" aria-pressed="false">Kelime modu</button>
        <button id="cut" class="quiet joker" ${!eligible||q.options.length<4||!stats.cut?'disabled':''}>İki şık ele <b>${stats.cut}</b></button>
        <button id="double" class="quiet joker" ${!eligible||!stats.double?'disabled':''}>Çift cevap <b>${stats.double}</b></button>
        <details class="rules"><summary aria-label="Joker kuralları">?</summary>
          <p>Her 20 soru için 1 eleme hakkın var. İki yanlış şıkkı eler ve en az iki seçenek bırakır.</p>
          <p>Art arda her 5 doğruda 1 çift cevap kazanırsın. Cevaplamadan önce etkinleştir. İlk seçimin yanlışsa bir kez daha deneyebilirsin.</p>
          <p>Haklar bu turda geçerli. Cevap anahtarı olan her soruda en fazla bir joker kullanabilirsin.</p>
        </details>
        <span class="minor" id="studyHint"></span>
      </div>
      ${!answered&&boost?`<p role="status" class="boostNote">${boost.kind==='cut'?'İki yanlış şık elendi.':boost.hidden.length?'İlk seçimin yanlış. Bir kez daha dene.':'Çift cevap etkin. İlk seçimin yanlışsa tekrar deneyebilirsin.'}</p>`:''}
      <button id="selectionAction" class="primary" hidden>Anlamına bak</button>
      ${q.uncertain?'<p class="note">Bazı ifadeler net okunamadı. Kaynağı açıp kalem simgesinden düzeltebilirsin.</p>':''}
      <div class="studyText questionText" lang="${/[ğışüçö]/i.test(text)?'tr':'en'}">${escape(text)}</div>
      ${q.figure?'<button id="figure" aria-label="Şekli büyüt"><img alt="Soru şekli"></button>':''}
      ${!q.answer&&!answered?'<p class="minor ungraded">Cevap anahtarı yok · Puansız alıştırma</p>':''}
      ${q.answerSource==='estimated'?'<p class="minor ungraded">Cevap anahtarı tahmini · ÖSYM tarafından doğrulanmadı</p>':''}
      ${q.options.map((o,i)=>{
        const right=answered && o.id===q.answer;
        const selected=o.id===pick;
        const excluded=boost?.hidden.includes(o.id)&&o.id!==q.answer;
        const state=excluded?'excluded':right?'right':selected?(q.answer?'wrong':'selected'):'';
        return `<div class="choice ${state}">
          <button data-choice="${i}" class="letter" aria-label="${escape(o.id)} şıkkı${excluded?", elendi":""}" aria-describedby="choice${i}" ${answered||excluded?'disabled':''}>${escape(o.id)}</button>
          <div class="choiceLine"><span class="studyText choiceText" id="choice${i}">${escape(annotated(o.text)?.[0]||o.text||'Şık okunamadı')}</span></div>
          ${right?icon('check'):selected&&q.answer?icon('cross'):''}</div>`;
      }).join('')}
      ${answered?`<div class="feedback"><b role="status">${escape(message)}</b></div>`:''}
      <div class="gameActions">
        <button class="secondary" id="previous" ${game.index===0?'disabled':''}>Önceki</button>
        <button class="${answered?'primary':'quiet'}" id="advance">${!remaining?'Sonucu gör':last?'Tur özeti':answered?'Sonraki soru':'Boş bırak'}</button>
      </div>
    </article>
    <div id="storageStatus" class="minor" role="status"></div>
    <div class="row under"><a class="link" href="#sets">Setlerime dön</a><button class="link" id="add">Soru ekle</button></div>
    </section>
    <aside class="card sidebarMap">${map}</aside></div>`;
  study(current,index,instruction,answered);
  if(game.main)bindReview($('.practice'));
  $('#star').onclick=()=>{toggleStar(game,index);remember();play();$('#star').focus({preventScroll:true});};
  for(const kind of ['cut','double'])$('#'+kind).onclick=()=>{
    if(activate(game,current.questions,kind)){remember();play();}
  };
  bindMap($('.sidebarMap'));
  $('#showMap').onclick=()=>{
    const modal=$('#mapDialog');
    modal.innerHTML='<button class="tool closeMap" aria-label="Kapat">'+icon('cross')+'</button>'+map;
    bindMap(modal);
    modal.showModal();
    modal.querySelector('[aria-current]')?.focus();
  };
  $('#previous').onclick=()=>visit(game.index-1);
  $('#advance').onclick=()=>visit(!remaining || last?game.order.length:game.index+1);
  $('#detail').hidden=!current.pages[q.page]?.image;
  if($('#detail'))$('#detail').onclick=async()=>viewImage(await cropQuestion(q));
  const figure=$('#figure');
  if(figure){
    cropQuestion({...q,...q.figure}).then(src=>{
      figure.querySelector('img').src=src;
      figure.onclick=()=>viewImage(src);
    });
  }
  $('#edit').onclick=()=>editQuestion(index);
  $('#add').onclick=()=>editQuestion(index,true);
  for(const button of app.querySelectorAll('[data-choice]')) {
    button.onclick=()=>{
      const outcome=answerAt(game,q,q.options[Number(button.dataset.choice)].id);
      if(outcome==='blocked')return;
      remember();
      play();
      if(outcome==='second'){
        $('.boostNote').scrollIntoView({block:'nearest'});
        return;
      }
      $('#advance').focus({preventScroll:true});
      $('.gameActions').scrollIntoView({block:'nearest'});
    };
  }

}

function render() {
  if(busy)return;
  if($('#mapDialog').open)$('#mapDialog').close();
  if($('#deleteDialog').open)$('#deleteDialog').close();
  if($('#editor').open)$('#editor').close();
  if($('#viewer').open)$('#viewer').close();
  if($('#cloudDialog').open)$('#cloudDialog').close();
  if($('#wordDialog').open)$('#wordDialog').close();
  const hash=location.hash;
  $('#wordsNav').classList.toggle('active',hash==='#words');
  $('#setsNav').classList.toggle('active',hash==='#sets'||hash.startsWith('#ready')||hash.startsWith('#topics'));
  $('#studioNav').classList.toggle('active',!hash || hash==='#studio');
  if(hash==='#words')vocabulary(app,current && game ? ()=>go('#play/'+current.id):null);
  else if(hash==='#sets')libraryView();
  else if(hash.startsWith('#topics'))topicsView(hash);
  else if(hash.startsWith('#ready'))catalogView(hash);
  else if(hash.startsWith('#play/')) {
    const set=library.find(s=>s.id===hash.slice(6));
    if(!set)return go('#sets');
    if(current!==set || !game){
      current=set;
      game=getRound(set) || fresh(set.questions.map((_,i)=>i));
    }
    play();
  } else if(hash==='#review'||hash==='#play')return go('#sets');
  else studio();
  if($('#syncStatus'))$('#syncStatus').onclick=refresh;
  if(hash==='#sets')bindLibrary();
  else app.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>openSet(library.find(s=>s.id===b.dataset.set)));
}

library=(await allSets().catch(()=>{volatile=true;return [];})).sort((a,b)=>b.created-a.created);
if(volatile)notice='Bu tarayıcıda kalıcı kayıt kullanılamıyor. Setler bu sekmede tutulacak.';
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});
const pairNote=await checkPairLink();
if(pairNote)notice=pairNote;
render();
initializeAccount();
if('serviceWorker' in navigator && !window.quickQuestionDesktop)navigator.serviceWorker.register('./sw.js').catch(()=>{});
