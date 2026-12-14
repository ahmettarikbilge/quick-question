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
async function save(){
  const record=current;if(!record)return;
  library=[record,...library.filter(s=>s.id!==record.id)];
  try{const db=await dbPromise;if(!db)throw Error();await new Promise((ok,fail)=>{const tx=db.transaction('sets','readwrite');tx.objectStore('sets').put(record);tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);tx.onerror=()=>fail(tx.error);});}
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
    localStorage.setItem('round:'+current.id,JSON.stringify(game));
  } catch {
    notice='Bu tarayıcı tur ilerlemesini kaydedemedi.';
  }
}

function setRows(sets) {
  if (!sets.length) return '<p class="muted">İlk setin için bir PDF veya görsel yükle.</p>';
  return sets.map(set=>{
    const round=getRound(set);
    const finished=round && round.index===round.order.length && answeredCount(round)===round.order.length;
    const resume=round && !finished && (round.index || answeredCount(round));
    const action=finished?'Tekrar oyna':resume?'Devam et':'Oyna';
    const info=resume?' · '+answeredCount(round)+'/'+round.order.length+' yanıtlandı':'';
    const known=set.questions.filter(q=>q.answer).length;
    return `<button class="setrow" data-set="${escape(set.id)}">
      <span class="tile">${icon('stack')}</span>
      <div><b class="filename">${escape(set.name)}</b>
      <span class="minor">${set.questions.length} soru · ${known} cevap eşleşti${info}</span></div>
      <span class="openSet">${icon('play')}${action}</span></button>`;
  }).join('');
}

function studio() {
  app.innerHTML=`<section class="studio">
    ${intro('Soru atölyesi','PDF veya görsellerini yükle, ilk sorudan çözmeye başla.')}
    <section class="upload">
      <div class="drop">
        <div class="uploadmark">${icon('upload')}</div>
        <h2>Dosyalarını buraya bırak</h2>
        <p>PDF, PNG, JPG veya WebP · Dosya başına 20 MB · En fazla 30 sayfa</p>
        <button id="choose" class="primary">Dosya seç</button>
        <button class="link" id="sample">Örnek PDF ile dene</button>
      </div>
      <div class="footnote">${icon('lock')} Dosyaların bu cihazda işlenir.</div>
    </section>
    <div role="status">${notice?'<p class="note">'+escape(notice)+'</p>':''}</div>
    ${library.length?`<section class="section"><div class="sectionhead"><h2>Son setlerim</h2>
      <a class="link" href="#sets">Tümünü gör</a></div>${setRows(library.slice(0,3))}</section>`:''}
    </section>`;
  $('#choose').onclick=()=>input.click();
  const zone=$('.drop');
  zone.ondragover=e=>{e.preventDefault();zone.classList.add('over');};
  zone.ondragleave=()=>zone.classList.remove('over');
  zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');prepare([...e.dataTransfer.files]);};
  $('#sample').onclick=async e=>{
    e.currentTarget.disabled=true;
    try {
      const res=await fetch('./assets/geometri.pdf');
      if(!res.ok)throw Error();
      await prepare([new File([await res.blob()],'Geometri antrenmanı.pdf',{type:'application/pdf'})]);
    } catch {
      busy=false;
      notice='Örnek PDF açılamadı. Yeniden deneyebilirsin.';
      render();
    }
  };
}

function libraryView() {
  app.innerHTML=`<section class="studio">${intro('Setlerim','Bir set seçerek çözmeye devam et.')}
    ${setRows(library)}<div class="actions"><a href="#studio" class="primary">Dosya yükle</a></div></section>`;
}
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
  game={order,index:0,picks:[],sequence:[],visited:[0]};
  remember();
  go('#play/'+current.id);
}

function openSet(set) {
  current=set;
  notice='';
  game=getRound(set);
  if(!game || (game.index===game.order.length && nextBlank()<0))startGame();
  else if(game.index===game.order.length){game.index=nextBlank();remember();go('#play/'+set.id);}
  else go('#play/'+set.id);
}
function viewImage(src){const dlg=$('#viewer');$('.imagebox').classList.remove('big');$('.imagebox img').src=src;$('#zoom').textContent='Yakınlaştır';dlg.showModal();}
$('#close').onclick=()=>$('#viewer').close();$('#zoom').onclick=e=>{e.target.textContent=$('.imagebox').classList.toggle('big')?'Sığdır':'Yakınlaştır';};
async function cropQuestion(q){
  const img=new Image();img.src=current.pages[q.page].image;await img.decode();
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
      <textarea data-opt="${i}" aria-label="${escape(o.id)} şıkkı" rows="1" placeholder="Görsel şık için boş bırak">${escape(o.text)}</textarea></label>`).join('');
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
  $('#view').onclick=()=>viewImage(current.pages[Number($('#page').value)].image);
  $('#cancel').onclick=$('#cancelTop').onclick=()=>editor.close();
  $('#editForm').onsubmit=e=>{
    e.preventDefault();
    draft.stem=$('#stem').value.trim();
    if(!draft.stem){$('#stem').focus();return;}
    const page=Number($('#page').value);
    if(page!==draft.page)Object.assign(draft,{page,start:0,end:1,left:0,right:1,figure:null});
    if(adding) {
      game.order.push(current.questions.length);
      current.questions.push(draft);
    } else {
      delete draft.conflict;
      current.questions[index]=draft;
      if(!draft.options.some(o=>o.id===game.picks[game.index])) {
        game.picks[game.index]=null;
        game.sequence=game.sequence.filter(i=>i!==game.index);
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
    let state='empty', label='Boş', mark='';
    if(pick) {
      if(!answer){state='neutral';label='Puansız';mark='•';}
      else if(answer===pick){state='correct';label='Doğru';mark='✓';}
      else {state='incorrect';label='Yanlış';mark='×';}
    }else if(game.visited.includes(i) && i!==game.index){
      state='skipped';label='Boş bırakıldı';mark='–';
    }
    return `<button class="mapCell ${state}" data-position="${i}"
      aria-label="${i+1}. soru, ${label}" ${i===game.index?'aria-current="step"':''}>
      ${i+1}<span aria-hidden="true">${mark}</span></button>`;
  }).join('');
  const blank=nextBlank();
  return `<div class="mapHeader"><h3>Soru haritası</h3>
    <span class="minor">${answeredCount(game)}/${length} yanıt</span></div>
    <div class="mapGrid">${cells}</div>
    <div class="legend"><span class="okText">${stats.correct} doğru</span>
    <span class="badText">${stats.wrong.length} yanlış</span>
    <span>${remaining} boş</span>${stats.unknown?'<span>'+stats.unknown+' puansız</span>':''}</div>
    ${remaining && blank!==game.index?'<button class="quiet blanks">Boşlara dön</button>':''}
    ${game.index<length?'<button class="link summary">Tur özeti</button>':''}`;
}

function bindMap(container) {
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

function score() {
  const result={xp:0,streak:0,correct:0,wrong:[],unknown:0,bonus:0};
  for(const position of game.sequence) {
    const pick=game.picks[position];
    if(!pick)continue;
    const index=game.order[position];
    const answer=current.questions[index].answer;
    if(!answer){result.unknown++;continue;}
    if(answer===pick){
      result.correct++;
      result.streak++;
      const bonus=result.streak%3===0?5:0;
      result.xp+=10+bonus;
      if(position===game.index)result.bonus=bonus;
    }else{
      result.wrong.push(index);
      result.streak=0;
    }
  }
  return result;
}

function results(stats) {
  const remaining=game.order.length-answeredCount(game);
  app.innerHTML=`<section class="card quiz results">
    <div class="reward">${icon('bolt')} ${stats.xp} XP</div>
    <h1>${remaining?'Tur özeti':'Tur tamamlandı!'}</h1>
    <div class="resultMap">${questionMap(stats)}</div>
    <div class="actions">
      ${!remaining && stats.wrong.length?'<button class="primary" id="retry">Yanlışları tekrar et</button>':''}
      ${!remaining?'<button class="secondary" id="again">Yeniden oyna</button>':''}
      <a class="quiet" href="#sets">Setlerim</a>
    </div></section>`;
  bindMap($('.resultMap'));
  if($('#retry'))$('#retry').onclick=()=>startGame(stats.wrong);
  if($('#again'))$('#again').onclick=()=>startGame();
}

function play() {
  const stats=score();
  if(game.index===game.order.length)return results(stats);
  const index=game.order[game.index], q=current.questions[index];
  const pick=game.picks[game.index];
  const answered=Boolean(pick);
  const correct=answered && q.answer===pick;
  const last=game.index+1===game.order.length;
  const message=!q.answer?'Seçimin kaydedildi. Bu soru puansız.':
    correct?'Doğru! +'+(10+stats.bonus)+' XP':'Doğru cevap '+q.answer+' şıkkı.';
  const remaining=game.order.length-answeredCount(game);
  const map=questionMap(stats);
  app.innerHTML=`<div class="gameLayout"><section class="quiz">
    <button id="showMap" class="quiet" aria-haspopup="dialog">Soru haritası · ${remaining} boş</button>
    <div class="row roundHead"><b class="count">Soru ${game.index+1} / ${game.order.length}</b>
      <div class="stats"><span>${icon('fire')} ${stats.streak} seri</span><span>${icon('bolt')} ${stats.xp} XP</span></div></div>
    <div class="progress"><i style="width:${100*answeredCount(game)/game.order.length}%"></i></div>
    ${notice?'<p class="note">'+escape(notice)+'</p>':''}
    <article class="card">
      <div class="row tools"><button class="sourceLink" id="detail">${icon('image')} Kaynağı gör</button>
        <span class="minor">${q.number?'Kitapçık · '+escape(q.number)+'. soru':''}</span>
        <button class="tool" id="edit" title="Soruyu düzenle" aria-label="Soruyu düzenle">${icon('edit')}</button></div>
      <h2>${escape(q.stem||'Soru görselini incele.')}</h2>
      ${q.figure?'<button id="figure" aria-label="Şekli büyüt"><img alt="Soru şekli"></button>':''}
      ${!q.answer&&!answered?'<p class="minor ungraded">Cevap anahtarı yok · Puansız alıştırma</p>':''}
      ${q.options.map((o,i)=>{
        const right=answered && o.id===q.answer;
        const selected=o.id===pick;
        const state=right?'right':selected?(q.answer?'wrong':'selected'):'';
        return `<button data-choice="${i}" class="choice ${state}" ${answered?'disabled':''}>
          <span class="letter">${escape(o.id)}</span><span>${escape(o.text||'Görsel şık')}</span>
          ${right?icon('check'):selected&&q.answer?icon('cross'):''}</button>`;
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
  $('#detail').onclick=async()=>viewImage(await cropQuestion(q));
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
      if(game.picks[game.index])return;
      game.picks[game.index]=q.options[Number(button.dataset.choice)].id;
      game.sequence.push(game.index);
      remember();
      play();
      $('#advance').focus({preventScroll:true});
      $('.gameActions').scrollIntoView({block:'nearest'});
    };
  }

}

function render() {
  if(busy)return;
  if($('#mapDialog').open)$('#mapDialog').close();
  if($('#editor').open)$('#editor').close();
  if($('#viewer').open)$('#viewer').close();
  const hash=location.hash;
  $('#setsNav').classList.toggle('active',hash==='#sets');
  $('#studioNav').classList.toggle('active',!hash || hash==='#studio');
  if(hash==='#sets')libraryView();
  else if(hash.startsWith('#play/')) {
    const set=library.find(s=>s.id===hash.slice(6));
    if(!set)return go('#sets');
    if(current!==set || !game){
      current=set;
      game=getRound(set) || {order:set.questions.map((_,i)=>i),index:0,picks:[],sequence:[],visited:[0]};
    }
    play();
  } else if(hash==='#review'||hash==='#play')return go('#sets');
  else studio();
  app.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>openSet(library.find(s=>s.id===b.dataset.set)));
}

library=(await allSets().catch(()=>{volatile=true;return [];})).sort((a,b)=>b.created-a.created);
if(volatile)notice='Bu tarayıcıda kalıcı kayıt kullanılamıyor. Setler bu sekmede tutulacak.';
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});
render();
if('serviceWorker' in navigator && !window.quickQuestionDesktop)navigator.serviceWorker.register('./sw.js').catch(()=>{});
