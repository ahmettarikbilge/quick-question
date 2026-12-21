import {bindPronunciation} from './pronounce.js';
import {annotated,core,keys,pairFor} from './gloss.js';
import {changed} from './sync.js';
import {cloudAction} from './cloud.js';
import {variants,explainWord} from './tutor.js';
const $=selector=>document.querySelector(selector);
const clean=text=>text.toLowerCase().trim().replaceAll('’',"'");
const escape=text=>String(text??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const storageKey='qq-vocabulary-v1';
let cards=[],dictionary,roleIndex,active=false,selection;
try{cards=JSON.parse(localStorage.getItem(storageKey)||'[]');}catch{}
const known=word=>cards.find(c=>c.word===clean(word));
export function wordCards(next){
  if(next){localStorage.setItem(storageKey,JSON.stringify(next));cards=next;}
  return cards;
}
function persist(next) {
  try{wordCards(next);changed('cards');return true;}
  catch{alert('Kelime kaydedilemedi. Bu cihazdaki tarayıcı depolama alanını kontrol et.');return false;}
}
const phrases=new Map(Object.entries({
  'take into account':'hesaba katmak','as long as':'-dığı sürece','due to':'nedeniyle','because of':'yüzünden, nedeniyle',
  'in spite of':'-e rağmen','as a result':'sonuç olarak','as well as':'yanı sıra','in terms of':'açısından',
  'in order to':'-mek için','according to':'-e göre','in contrast':'buna karşılık','even though':'-e rağmen',
  'draw a conclusion':'sonuca varmak','carry out':'gerçekleştirmek','rely on':'güvenmek, dayanmak',
  'look up':'sözlükte aramak','look after':'ilgilenmek, bakımını üstlenmek','give up':'vazgeçmek',
  'put off':'ertelemek','find out':'öğrenmek, keşfetmek','lead to':'yol açmak','deal with':'ele almak, başa çıkmak',
  'make up for':'telafi etmek','put up with':'katlanmak','take place':'gerçekleşmek','bring about':'yol açmak',
  'in addition to':'-e ek olarak','in other words':'başka bir deyişle','as soon as':'-ir -mez','so that':'-sin diye',
  'in case of':'durumunda','in favour of':'lehine','on the other hand':'öte yandan','at least':'en azından',
  'in the long run':'uzun vadede','a great deal of':'çok miktarda','as opposed to':'aksine','in fact':'aslında',
  'turn out':'ortaya çıkmak','point out':'dikkat çekmek','come up with':'ortaya atmak, bulmak','set up':'kurmak',
  'result in':'ile sonuçlanmak','result from':'-den kaynaklanmak','depend on':'bağlı olmak','focus on':'odaklanmak',
  'be aware of':'farkında olmak','take part in':'katılmak','pay attention to':'dikkat etmek','in charge of':'sorumlusu olmak',
  'give rise to':'yol açmak','make a difference':'fark yaratmak','take advantage of':'yararlanmak','run out of':'tüketmek',
  'severe drought':'şiddetli kuraklık','river bank':'nehir kıyısı','reliable evidence':'güvenilir kanıt'
}));
async function roles(){
  roleIndex??=fetch('./vendor/en-roles.json').then(r=>{
    if(!r.ok)throw Error();
    return r.json();
  }).catch(()=>{roleIndex=null;return {};});
  return roleIndex;
}
async function lookup(word){
  if(phrases.has(word))return phrases.get(word);
  dictionary??=fetch('./vendor/en-tr.json').then(r=>{
    if(!r.ok)throw Error();
    return r.json();
  }).catch(()=>{dictionary=null;throw Error();});
  const data=await dictionary;
  for(const variant of variants(word)){
    if(Object.hasOwn(data,variant))return data[variant].replaceAll('_',' ');
  }
  return '';
}
// Speech must start in the tap handler, including when the voice list is still loading.
const nativeVoice=window.quickQuestionDesktop&&window.webkit?.messageHandlers?.qqSpeak;
const speech=window.speechSynthesis;
let speaking=null,voices=[];
function readVoices(){
  try{voices=speech?.getVoices().filter(v=>/^en(-|_|$)/i.test(v.lang))||[];}
  catch{voices=[];}
}
readVoices();
speech?.addEventListener?.('voiceschanged',readVoices);
function stopVoice(){
  if(!speaking)return;
  const last=speaking;
  speaking=null;
  clearTimeout(last.timer);
  if(last.native)nativeVoice.postMessage('').catch(()=>{});
  else speech?.cancel();
}
function say(word,button,status,webOnly=false){
  stopVoice();
  const label=button.id==='listen'?'Dinle':'Diğer ses';
  status.textContent='';
  if(nativeVoice&&!webOnly){
    const current={native:true};
    speaking=current;
    button.textContent='Dinleniyor…';
    nativeVoice.postMessage(word).then(()=>{
      if(speaking!==current)return;
      current.timer=setTimeout(()=>{button.textContent=label;},1300);
    }).catch(()=>{
      if(speaking!==current)return;
      speaking=null;
      button.textContent=label;
      say(word,button,status,true);
    });
    return;
  }
  if(!speech || !window.SpeechSynthesisUtterance){
    status.textContent='Seslendirme bu tarayıcıda kullanılamıyor. Sayfayı Safari veya Chrome’da açmayı dene.';
    return;
  }
  const current={};
  speaking=current;
  const finish=(failed=false)=>{
    if(speaking!==current)return;
    clearTimeout(current.timer);
    speaking=null;
    button.textContent=failed?'Tekrar dinle':label;
    button.dataset.retry=failed?'yes':'no';
    if(failed)status.textContent='Ses başlatılamadı. Tekrar dene veya cihazındaki İngilizce konuşma sesini kontrol et.';
  };
  try{
    readVoices();
    const voice=voices.find(v=>v.localService&&v.lang==='en-US')||voices.find(v=>v.localService);
    const u=current.utterance=new SpeechSynthesisUtterance(word);
    u.lang='en-US';
    if(voice&&button.dataset.retry!=='yes'){u.voice=voice;u.lang=voice.lang;}
    u.rate=.85;
    button.textContent='Hazırlanıyor…';
    u.onstart=()=>{
      if(speaking!==current)return;
      button.textContent='Dinleniyor…';
      clearTimeout(current.timer);
      current.timer=setTimeout(()=>finish(),18000);
    };
    u.onend=()=>finish();
    u.onerror=()=>finish(true);
    current.timer=setTimeout(()=>{
      if(speaking===current){finish(true);speech.cancel();}
    },6000);
    if(speech.paused)speech.resume();
    speech.speak(u);
  }catch{finish(true);}
}
function markWords(){
  for(const token of document.querySelectorAll('.term'))token.classList.toggle('saved',!!known(token.textContent));
  for(const el of document.querySelectorAll('.studyText')){
    if(!cards.some(c=>c.word.includes(' ')))continue;
    const tokens=[...el.querySelectorAll('.term')];
    const text=clean(el.textContent);
    for(const c of cards.filter(c=>c.word.includes(' '))){
      let i=text.indexOf(c.word);
      while(i!==-1){
        for(const token of tokens)if(+token.dataset.offset>=i && +token.dataset.offset<i+c.word.length)token.classList.add('saved');
        i=text.indexOf(c.word,i+c.word.length);
      }
    }
  }
}
function highlight(text,word,offset){
  const i=Number.isInteger(offset)&&clean(text.slice(offset,offset+word.length))===word?offset:clean(text).indexOf(word);
  if(i<0)return escape(text);
  return escape(text.slice(0,i))+'<mark>'+escape(text.slice(i,i+word.length))+'</mark>'+escape(text.slice(i+word.length));
}
function occurrence(word,text,offset){
  const segment=Intl.Segmenter?new Intl.Segmenter('en',{granularity:'sentence'}).segment(text).containing(offset):null;
  const raw=segment?.segment||text;
  const context=raw.trim(),start=(segment?.index||0)+raw.indexOf(context);
  return {word,context,offset:offset-start};
}

function trio(word,synonym,meaning){
  return '<strong lang="en">'+escape(word)+'</strong>'+
    (synonym?'<span class="sep"> : </span><span class="near" lang="en">'+escape(synonym)+'</span>':'')+
    (meaning?'<span class="sep"> : </span><span>'+escape(meaning)+'</span>':'');
}
function expand(item){
  const words=[...item.context.matchAll(/[a-z]+(?:['-][a-z]+)*/gi)];
  const at=words.findIndex(w=>w.index===item.offset);
  if(at<0||item.word.includes(' '))return item;
  for(let n=5;n>=2;n--)for(let i=Math.max(0,at-n+1);i<=at&&i+n<=words.length;i++){
    const offset=words[i].index,last=words[i+n-1];
    const word=item.context.slice(offset,last.index+last[0].length);
    if(keys(word).some(k=>core.has(k)))return {...item,word,offset};
  }
  return item;
}
async function openWord(item,after=markWords,question=null){
  if(question)item=expand(item);
  const dialog=$('#wordDialog'),word=clean(item.word),previous=cards.find(c=>c.word===word && c.context===item.context);
  const card={...previous,...item,word};
  dialog.innerHTML=`<div class="row"><b class="count">Kelime kartı</b><form method="dialog"><button class="tool" aria-label="Kapat">✕</button></form></div>
    <div class="wordHeading"><h2 id="glossLine" aria-live="polite" class="trio">${escape(word)}</h2>
    <button type="button" class="quiet" id="listen" lang="tr">Dinle</button><button type="button" class="link" id="otherVoice">Diğer ses</button></div>
    <audio controls hidden preload="auto" aria-label="İngilizce telaffuz"></audio>
    <p id="speechStatus" role="status"></p>
    <form id="wordForm">
      <div class="actions"><button class="primary" disabled>${previous?'Kartı güncelle':'Kelimelerime ekle'}</button>
      <button class="link" id="editMeaning" type="button" aria-expanded="false">Düzenle</button></div>
      <div id="cardFields" hidden>
        <label class="field">İngilizce yakın anlam<input id="synonym" maxlength="100" lang="en"></label>
        <label class="field">Türkçe anlam<input id="meaning" maxlength="400"></label>
        ${previous?'<button type="button" id="forget" class="link">Kartı kaldır</button>':''}
      </div>
    </form>
    <details class="moreWord"><summary>Cümledeki kullanımı</summary>
      <p class="example" lang="en">${highlight(card.context,word,card.offset)}</p>
      <p id="senseWhy"></p><div class="cloudAction"></div>
      <p class="minor attribution">TURKZEN · <a href="./vendor/LICENSE-wordnet.txt" target="_blank" rel="noopener">WordNet 3.0</a></p>
    </details>`;
  const meaning=$('#meaning'),syn=$('#synonym'),line=$('#glossLine'),submit=$('#wordForm .primary');
  let edited=false;
  const paint=()=>{line.innerHTML=trio(word,syn.value,meaning.value);submit.disabled=!meaning.value.trim();};
  const edit=$('#editMeaning'),fields=$('#cardFields');
  edit.onclick=()=>{fields.hidden=!fields.hidden;edit.setAttribute('aria-expanded',String(!fields.hidden));};
  syn.oninput=meaning.oninput=()=>{edited=true;paint();};
  bindPronunciation(dialog,word,say,stopVoice);
  cloudAction(dialog.querySelector('.cloudAction'),question,card,value=>{
    if(value!==meaning.value)syn.value='';
    edited=true;meaning.value=value;paint();
  });
  const finish=next=>{
    if(!persist(next))return;
    dialog.close();after();
    if($('#storageStatus'))$('#storageStatus').textContent=known(word)?'“'+word+'” Kelimelerim’e kaydedildi.':'Kart kaldırıldı.';
  };
  const others=cards.filter(c=>c!==previous);
  if($('#forget'))$('#forget').onclick=()=>finish(others);
  $('#wordForm').onsubmit=e=>{
    e.preventDefault();
    if(meaning.value.trim())finish([{...card,synonym:syn.value.trim(),meaning:meaning.value.trim(),learned:false},...others]);
  };
  dialog.showModal();dialog.scrollTop=0;
  const [near,tr]=await pairFor(word);
  if(!line.isConnected)return;
  const fill=(en,turkish)=>{
    if(edited)return;
    syn.value=previous?.synonym??item.synonym??en??'';
    meaning.value=previous?.meaning||item.meaning||turkish||'';
    paint();
  };
  if(tr||previous?.meaning||item.meaning)fill(near,tr);
  const [value,index]=await Promise.all([lookup(word).catch(()=>''),roles()]);
  if(!line.isConnected)return;
  const sense=explainWord(word,card.context,card.offset??0,phrases,index,value);
  const specific=sense&&!sense.tentative&&!sense.phrase;
  const meaningTR=specific?sense.meaning:tr||sense?.meaning||value.split(', ')[0];
  const consistent=!specific||!tr||meaningTR.split(', ').includes(tr);
  const contextual={'sert, katı':'strict','sonuca varmak':'conclude','çizmek':'sketch','çekmek':'attract','tesis, fabrika':'factory','rezervasyon yapmak, ayırtmak':'reserve','doğru, uygun':'correct','hak':'entitlement'};
  fill(specific&&contextual[meaningTR]|| (consistent?near:''),meaningTR);
  $('#senseWhy').textContent=sense?.why||'';
  if(!meaning.value&&!edited){fields.hidden=false;edit.setAttribute('aria-expanded','true');meaning.placeholder='Kendi anlamını ekle';}
}

function selected(){
  const s=window.getSelection(),button=$('#selectionAction');
  if(!button)return;
  button.hidden=true;
  if(!s?.rangeCount || s.isCollapsed || $('dialog[open]'))return;
  const range=s.getRangeAt(0),el=range.startContainer.parentElement?.closest('.studyText');
  if(!el || !el.contains(range.endContainer))return;
  const word=s.toString().trim().replace(/^[^\p{L}]+|[^\p{L}]+$/gu,'');
  if(!word || word.length>70 || word.split(/\s+/).length>6)return;
  const before=range.cloneRange();
  before.selectNodeContents(el);before.setEnd(range.startContainer,range.startOffset);
  selection=occurrence(word,el.textContent,before.toString().length+s.toString().indexOf(word));
  button.hidden=false;
}
document.addEventListener('selectionchange',selected);

export function study(set,index,instruction,answered){
  const root=$('.gameLayout'),mode=$('#studyToggle'),action=$('#selectionAction');
  const question=set.questions[index];
  const english=/\b(the|of|with|and|have|had|that|this|as|from|into|for|in|to|which|by|is|are|were|was|it|than)\b/i.test(question.stem)
    || question.options.some(o=>annotated(o.text)||core.has(clean(o.text)));
  const open=item=>{
    const supplied=question.options.map(o=>annotated(o.text)).find(parts=>parts&&clean(parts[0])===clean(item.word));
    if(supplied)item={...item,synonym:supplied[1],meaning:supplied[2]};
    let selected=item;
    const standalone=clean(item.context)===clean(item.word);
    const quoted=/\b(?:meaning|mean|replace|refer|closest|synonym)\b/i.test(item.context) && item.context.endsWith('?');
    if(standalone || quoted){
      const stem=question.stem;
      const limit=quoted?stem.lastIndexOf(item.context):stem.length;
      const matches=[...stem.slice(0,Math.max(0,limit)).matchAll(/[a-z]+(?:['’-][a-z]+)*/gi)];
      const match=matches.findLast(m=>clean(m[0])===clean(item.word));
      if(match)selected=occurrence(item.word,stem,match.index);
      else if(standalone)selected={...item,context:stem+' — '+item.word,offset:stem.length+3};
    }
    openWord({...selected,source:set.name,number:question.number||index+1},markWords,question);
  };
  function switchMode(){
    root.classList.toggle('studying',active);
    mode.setAttribute('aria-pressed',String(active));
    mode.textContent=active?'✓ Kelime modu':'Kelime modu';
    $('#studyHint').textContent=instruction||(active?'Anlamını görmek için kelimeye dokun.':'');
  }
  for(const el of root.querySelectorAll('.studyText')){
    const text=el.textContent;
    let i=0;el.replaceChildren();
    for(const m of text.matchAll(/\p{L}+(?:['’-]\p{L}+)*/gu)){
      const span=document.createElement('span');
      span.textContent=m[0];span.className='term';span.dataset.offset=m.index;
      if(el.classList.contains('questionText') && question.underlined?.some(phrase=>{
        const start=text.indexOf(phrase);
        return start!==-1 && m.index>=start && m.index<start+phrase.length;
      }))span.classList.add('emphasis');
      el.append(text.slice(i,m.index),span);i=m.index+m[0].length;
    }
    el.append(text.slice(i));
    const isChoice=el.classList.contains('choiceText');
    const source=isChoice?annotated(question.options[Number(el.id.slice(6))].text):null;
    const short=isChoice&&/^[a-z][a-z’' -]{0,55}$/i.test(text)&&text.trim().split(/\s+/).length<=4;
    if(english && short && answered){
      const row=el.parentElement,gloss=document.createElement('span');
      gloss.setAttribute('role','button');gloss.tabIndex=0;gloss.className='choiceGloss';
      gloss.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();gloss.click();}};
      gloss.onclick=()=>open(occurrence(text,text,0));
      row.insertBefore(gloss,el.nextSibling);
      const update=([en,tr])=>{
        if(!gloss.isConnected)return;
        gloss.textContent=tr?' : '+(en?en+' : ':'')+tr:' · Anlamına bak';
        gloss.setAttribute('aria-label',text+' · '+gloss.textContent);
      };
      if(source)update(source.slice(1));
      else pairFor(text).then(async pair=>{
        if(pair.length)return update(pair);
        const value=await lookup(clean(text)).catch(()=>'');
        update(['',value.split(', ')[0]]);
      });
    }
    el.onclick=e=>{
      const target=e.target.closest('.term');
      if(!target || !active || !window.getSelection().isCollapsed)return;
      if(short&&(source||keys(text).some(k=>core.has(k))))open(occurrence(text,text,0));
      else open(occurrence(target.textContent,text,+target.dataset.offset));
    };
  }
  mode.onclick=()=>{active=!active;switchMode();};
  action.onpointerdown=e=>e.preventDefault();
  action.onclick=()=>{if(selection)open(selection);action.hidden=true;};
  switchMode();markWords();
}

export function vocabulary(app,back){
  const list=()=>{
    const pending=cards.filter(c=>!c.learned && c.meaning);
    app.innerHTML=`<section class="studio words">
      ${back?'<button class="link" id="backToQuiz">Soruya dön</button>':''}
      <div class="intro"><h1>Kelimelerim</h1>
      <p>${cards.length} kart · ${cards.filter(c=>c.learned).length} öğrendim</p></div>
      ${cards.length?`<div class="row"><h2>Tekrar kartları</h2><button class="primary" id="reviewWords">${pending.length?'Tekrara başla · '+pending.length:'Tümünü tekrarla'}</button></div>
        ${cards.map((c,i)=>`<button class="card wordRow" data-word="${i}"><span class="row"><span class="trio">${trio(c.word,c.synonym,c.meaning)}</span><span class="minor">${c.learned?'✓ Öğrendim':'Düzenle'}</span></span>
        <span class="minor" lang="en">${highlight(c.context,c.word,c.offset)}</span><span class="minor">${escape(c.source)} · ${escape(c.number)}. soru</span></button>`).join('')}`
        :'<section class="card"><h2>İlk kelimeni seç</h2><p class="muted">Soru veya şıkta bir kelime seç ve “Anlamına bak”a dokun. Kaydettiğin kelimeleri burada örnek cümleleriyle çalışabilirsin.</p><div class="actions"><a href="#studio" class="primary">Atölyeye git</a></div></section>'}
      </section>`;
    if(back)$('#backToQuiz').onclick=back;
    for(const btn of app.querySelectorAll('[data-word]'))btn.onclick=()=>openWord(cards[btn.dataset.word],list);
    if($('#reviewWords'))$('#reviewWords').onclick=()=>{
      const batch=pending.length?pending:cards.filter(c=>c.meaning);
      if(!batch.length){$('#reviewWords').textContent='Önce kartına anlam ekle';return;}
      let index=0;
      function flash(){
        const c=batch[index];
        if(!c)return list();
        app.innerHTML=`<section class="studio"><div class="row"><b class="count">Kart ${index+1} / ${batch.length}</b><button class="link" id="stopReview">Kapat</button></div>
          <article class="card flash"><h2 lang="en">${escape(c.word)}</h2><p class="example" lang="en">${highlight(c.context,c.word,c.offset)}</p>
          <button class="primary" id="reveal">Anlamı göster</button>
          <div id="revealed" hidden><p class="trio">${trio(c.word,c.synonym,c.meaning)}</p><div class="actions"><button class="quiet" id="later">Tekrar et</button><button class="primary" id="learned">Öğrendim</button></div></div>
          </article></section>`;
        $('#stopReview').onclick=list;
        $('#reveal').onclick=()=>{$('#reveal').hidden=true;$('#revealed').hidden=false;};
        for(const id of ['later','learned'])$('#'+id).onclick=()=>{
          if(persist(cards.map(x=>x.word===c.word && x.context===c.context?{...x,learned:id==='learned'}:x))){index++;flash();}
        };
      }
      flash();
    };
  };
  list();
}
