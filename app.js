import {readFile,parsePages,blankOptions} from './reader.js';

const $=selector=>document.querySelector(selector), app=$('#app'), input=$('#files');
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const icons={upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5"/>',stack:'<path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5m-18 5 9 5 9-5"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'};
function icon(name){return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';}
const intro=(title,subtitle)=>'<div class="intro"><h1>'+title+'</h1><p>'+subtitle+'</p></div>';
const art='<div class="art" aria-hidden="true"><span class="spark">✧</span><span class="spark two">✦</span><div class="sheet back"></div><div class="sheet"><div class="line"></div><div class="line" style="width:38%"></div><svg viewBox="0 0 90 65"><path d="M12 8v46h66Z" fill="#e4d6ff" stroke="#7450bf" stroke-width="2.4"/><path d="M12 46h8v8" stroke="#7450bf" fill="none"/><circle cx="78" cy="54" r="3" fill="#8551c2"/></svg></div></div>';
let current=null, pos=0, game=null, busy=false, notice='', library=[], volatile=false;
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
function rows(sets){return sets.length?sets.map(s=>'<button class="setrow" data-set="'+escape(s.id)+'"><span class="tile">'+icon('stack')+'</span><div><b class="filename">'+escape(s.name)+'</b><span class="minor">'+s.questions.length+' soru · '+s.pages.length+' sayfa · '+(s.ready?'Oynanabilir':'Taslak')+'</span></div></button>').join(''):'<div class="empty"><span class="tile">'+icon('stack')+'</span><div><b>Henüz soru setin yok</b><p class="minor">Hazırladığın setler burada görünecek.</p></div></div>';}
function studio(){
  app.innerHTML=intro('Soru atölyesi','PDF veya ekran görüntülerini yükle, sorularını kısa oyun turlarına dönüştür.')+
  '<div class="columns"><section class="upload"><div class="drop"><div class="uploadmark">'+icon('upload')+'</div><h2>Dosyalarını buraya bırak</h2><p>PDF, PNG, JPG veya WebP · Dosya başına 20 MB</p><button id="choose" class="primary">Dosya seç</button></div><p class="footnote">'+icon('lock')+' Dosyaların bu cihazda işlenir.</p></section>'+
  '<aside class="sample">'+art+'<div class="samplebody"><span class="minor">Örnek PDF · 2 soru</span><h2>Geometri antrenmanı</h2><p class="minor">Şekilli bir soruyla atölyeyi dene.</p><button class="secondary" id="sample">Örnek dosyayı dene</button></div></aside></div>'+
  '<div id="message" role="status">'+(notice?'<div class="note">'+escape(notice)+'</div>':'')+'</div><section class="section"><div class="sectionhead"><h2>Son setlerim</h2></div>'+rows(library.slice(0,3))+'</section>';
  $('#choose').onclick=()=>input.click();
  const zone=$('.drop');
  zone.ondragover=e=>{e.preventDefault();zone.classList.add('over');};zone.ondragleave=()=>zone.classList.remove('over');
  zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');prepare([...e.dataTransfer.files]);};
  $('#sample').onclick=async e=>{e.currentTarget.disabled=true;try{const res=await fetch('./assets/geometri.pdf');if(!res.ok)throw Error();await prepare([new File([await res.blob()],'Geometri antrenmanı.pdf',{type:'application/pdf'})]);}catch{notice='Örnek PDF açılamadı. Yeniden deneyebilirsin.';render();}};
}
function libraryView(){app.innerHTML=intro('Setlerim','Bu tarayıcıda hazırladığın soru setleri.')+rows(library)+'<div class="actions"><a href="#studio" class="primary">Dosya yükle</a></div>';}
input.onchange=()=>{const fs=[...input.files];input.value='';prepare(fs);};
function blank(page){return {page,number:null,stem:'',options:blankOptions(),answer:'',start:0,end:1};}
async function prepare(files){
  if(!files.length||busy)return;
  busy=true;notice='';let warnings=[],pages=[],questions=[],names=[];
  app.innerHTML=intro('Sorular hazırlanıyor','Dosyalar okunurken bu sekmeyi açık tut.')+'<section class="card" role="status"><h2 id="progressFile"></h2><div class="progress"><i></i></div><p id="step" class="muted"></p></section>';
  for(const [i,file] of files.entries()){
    try{
      if(file.size>20*1024*1024)throw Error('Dosya 20 MB sınırını aşıyor.');
      if(!/\.(pdf|png|jpe?g|webp)$/i.test(file.name)&&!['application/pdf','image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Desteklenmeyen dosya türü.');
      $('#progressFile').textContent=file.name;
      const extracted=await readFile(file,(msg,fraction)=>{$('#step').textContent=msg;$('.progress i').style.width=(100*(i+fraction)/files.length)+'%';});
      const qs=parsePages(extracted);
      if(!qs.length){warnings.push(file.name+' içinde soru sınırları bulunamadı. Kaynağı açıp soruyu elle girebilirsin.');qs.push(blank(0));}
      for(const q of qs){q.page+=pages.length;questions.push(q);}
      extracted.forEach((p,j)=>pages.push({image:p.image,label:file.name+' · Sayfa '+(j+1)}));names.push(file.name);
    }catch(e){warnings.push(file.name+' · '+(e.name==='PasswordException'?'Parola korumalı PDF açılamadı.':e.message||'Dosya okunamadı.'));}
  }
  busy=false;notice=warnings.join(' ');
  if(!pages.length){go('#studio');return;}
  current={id:crypto.randomUUID(),created:Date.now(),name:names[0].replace(/\.[^.]+$/,'')+(names.length>1?' + '+(names.length-1):''),pages,questions,ready:false};pos=0;await save();go('#review');
}
function review(){
  if(!current)return studio();
  const q=current.questions[pos],p=current.pages[q.page];
  app.innerHTML=intro('Soruları kontrol et','Kaynağı karşılaştır, şıkları düzenle ve doğru cevabı seç.')+
  (notice?'<p class="note">'+escape(notice)+'</p>':'')+
  '<div class="reviewgrid"><section class="card"><div class="reviewtop"><b class="count">Soru '+(pos+1)+' / '+current.questions.length+'</b><div><button class="quiet" id="prev" '+(pos===0?'disabled':'')+'>Önceki</button> <button class="quiet" id="next" '+(pos===current.questions.length-1?'disabled':'')+'>Sonraki</button></div></div>'+
  '<label class="field">Soru kökü<textarea id="stem">'+escape(q.stem)+'</textarea></label>'+
  q.options.map((o,i)=>'<label class="field">'+escape(o.id)+' şıkkı<input data-opt="'+i+'" placeholder="Metin veya görsel şık" value="'+escape(o.text)+'"></label>').join('')+
  '<div class="actions"><button class="quiet" id="more" '+(q.options.length>=5?'disabled':'')+'>Şık ekle</button><button class="quiet" id="less" '+(q.options.length<=2?'disabled':'')+'>Son şıkkı kaldır</button></div>'+
  '<label class="field">Doğru cevap<select id="answer"><option value="">Cevap seç</option>'+q.options.map(o=>'<option '+(q.answer===o.id?'selected':'')+'>'+escape(o.id)+'</option>').join('')+'</select></label></section>'+
  '<section class="card"><h2>Kaynak sayfa</h2><label class="field">Belge ve sayfa<select id="page">'+current.pages.map((pg,i)=>'<option value="'+i+'" '+(i===q.page?'selected':'')+'>'+escape(pg.label)+'</option>').join('')+'</select></label><img class="source" alt="Kaynak sayfa önizlemesi"><button class="secondary" id="view">Tam ekranda incele</button></section></div>'+
  '<p id="storageStatus" role="status" class="minor"></p><div class="actions"><button class="primary" id="play">Turu başlat</button><button class="secondary" id="add">Soru ekle</button><a href="#sets" class="quiet">Setlerime dön</a></div>';
  $('.source').src=p.image;$('#view').onclick=()=>viewImage(p.image);
  const dirty=()=>{current.ready=false;};$('#stem').oninput=e=>{q.stem=e.target.value;dirty();};document.querySelectorAll('[data-opt]').forEach(el=>el.oninput=()=>{q.options[Number(el.dataset.opt)].text=el.value;dirty();});
  $('#answer').onchange=e=>{q.answer=e.target.value;dirty();save();};app.onchange=e=>{if(e.target.matches('input,textarea'))save();};
  $('#prev').onclick=()=>{pos--;review();};$('#next').onclick=()=>{pos++;review();};
  $('#page').onchange=e=>{q.page=Number(e.target.value);q.start=0;q.end=1;q.left=0;q.right=1;dirty();save();review();};
  $('#add').onclick=()=>{current.questions.push(blank(q.page));pos=current.questions.length-1;dirty();save();review();};
  $('#more').onclick=()=>{const id='ABCDE'.split('').find(id=>!q.options.some(o=>o.id===id));if(id)q.options.push({id,text:''});dirty();save();review();};
  $('#less').onclick=()=>{if(q.options.pop().id===q.answer)q.answer='';dirty();save();review();};
  $('#play').onclick=async()=>{
    const bad=current.questions.findIndex(q=>!q.stem.trim()||!q.answer||q.options.length<2||new Set(q.options.map(o=>o.id)).size!==q.options.length);
    if(bad>=0){pos=bad;notice=(bad+1)+'. sorunun kökünü, şıklarını ve doğru cevabını kontrol et.';review();return;}
    current.ready=true;notice='';await save();startGame(current.questions);
  };
}
function startGame(questions){game={list:[...questions],index:0,xp:0,streak:0,wrong:[],selected:null};go('#play');}
function viewImage(src){const dlg=$('#viewer');$('.imagebox').classList.remove('big');$('.imagebox img').src=src;$('#zoom').textContent='Yakınlaştır';dlg.showModal();}
$('#close').onclick=()=>$('#viewer').close();$('#zoom').onclick=e=>{e.target.textContent=$('.imagebox').classList.toggle('big')?'Sığdır':'Yakınlaştır';};
async function viewQuestion(q){
  const img=new Image();img.src=current.pages[q.page].image;await img.decode();
  const top=Math.floor(q.start*img.height),height=Math.max(1,Math.ceil(q.end*img.height)-top);
  const left=Math.floor((q.left??0)*img.width),width=Math.max(1,Math.ceil((q.right??1)*img.width)-left);
  const c=document.createElement('canvas');c.width=width;c.height=height;c.getContext('2d').drawImage(img,left,top,width,height,0,0,width,height);viewImage(c.toDataURL('image/jpeg',.94));
}
function play(){
  if(!game||!current)return studio();
  if(game.index===game.list.length){
    app.innerHTML='<section class="card quiz">'+intro('Tur tamamlandı!',(game.list.length-game.wrong.length)+' doğru · '+game.wrong.length+' yanlış · '+game.xp+' XP')+'<div class="actions">'+(game.wrong.length?'<button class="primary" id="retry">Yanlışları tekrar et</button>':'')+'<button id="again" class="secondary">Yeniden oyna</button><a class="quiet" href="#sets">Setlerim</a></div></section>';
    if($('#retry'))$('#retry').onclick=()=>startGame(game.wrong);$('#again').onclick=()=>startGame(current.questions);return;
  }
  const q=game.list[game.index], answered=game.selected!==null;
  app.innerHTML='<section class="card quiz"><div class="row"><b class="count">Soru '+(game.index+1)+' / '+game.list.length+'</b><span>'+game.xp+' XP · '+game.streak+' seri</span></div><div class="progress"><i style="width:'+100*(game.index+(answered?1:0))/game.list.length+'%"></i></div><h2>'+escape(q.stem)+'</h2><button class="quiet" id="detail">Sorunun görselini aç</button><div class="actions"></div>'+
  q.options.map((o,i)=>'<button data-choice="'+i+'" class="choice '+(answered&&q.answer===o.id?'right':answered&&game.selected===o.id?'wrong':'')+'" '+(answered?'disabled':'')+'>'+escape(o.id)+') '+escape(o.text||'Görsel şık')+'</button>').join('')+
  (answered?'<p role="status">'+(game.selected===q.answer?'Doğru cevap!':'Doğru cevap '+escape(q.answer)+' şıkkı.')+'</p><div class="actions"><button class="primary" id="advance">'+(game.index+1===game.list.length?'Sonucu gör':'Sonraki soru')+'</button></div>':'')+'</section>';
  $('#detail').onclick=()=>viewQuestion(q);app.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{if(game.selected!==null)return;game.selected=q.options[Number(b.dataset.choice)].id;if(game.selected===q.answer){game.streak++;game.xp+=10+(game.streak%3===0?5:0);}else{game.wrong.push(q);game.streak=0;}play();});
  if(answered)$('#advance').onclick=()=>{game.index++;game.selected=null;play();};
}
function render(){
  if(busy)return;app.onchange=null;
  $('#setsNav').classList.toggle('active',location.hash==='#sets');$('#studioNav').classList.toggle('active',location.hash!=='#sets');
  if(location.hash==='#sets')libraryView();else if(location.hash==='#review'&&current)review();else if(location.hash==='#play'&&game)play();else studio();
  app.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>{current=library.find(s=>s.id===b.dataset.set);pos=0;notice='';go('#review');});
}
library=(await allSets().catch(()=>{volatile=true;return [];})).sort((a,b)=>b.created-a.created);
if(volatile)notice='Bu tarayıcıda kalıcı kayıt kullanılamıyor. Setler bu sekmede tutulacak.';
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
