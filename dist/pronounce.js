// Keep a real audio player for devices whose system voice never produces sound.
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let worker,serial=0,abandon;
async function synthesize(word){
  abandon?.();
  worker??=new Worker('./voice-worker.js');
  const id=++serial;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(fail,45000);
    function fail(){
      clearTimeout(timer);
      if(id===serial){worker?.terminate();worker=null;}
      reject(Error('audio'));
    }
    abandon=()=>{clearTimeout(timer);reject(Error('closed'));};
    worker.onerror=fail;
    worker.onmessage=({data})=>{
      if(!data||data.id!==id)return;
      if(!data.wav)return fail();
      clearTimeout(timer);
      resolve(new Blob([data.wav],{type:'audio/wav'}));
    };
    worker.postMessage({id,word});
  });
}
export function bindPronunciation(dialog,word,say,stopVoice){
  const button=dialog.querySelector('#listen'),alt=dialog.querySelector('#otherVoice');
  const status=dialog.querySelector('#speechStatus'),player=dialog.querySelector('audio');
  let url,closed=false,loading,playNow=false;
  const reset=()=>{player.pause();playNow=false;button.textContent='Dinle';alt.textContent='Diğer ses';};
  const play=async()=>{
    player.hidden=false;
    player.currentTime=0;
    try{await player.play();status.textContent='';}
    catch{status.textContent='Sesi başlatmak için oynat düğmesine dokun.';}
  };
  function prepare(){
    if(loading||url)return;
    loading=synthesize(word).then(blob=>{
      if(closed)return;
      player.src=url=URL.createObjectURL(blob);
      if(playNow){reset();play();}
    }).catch(()=>{
      if(!closed&&playNow){
        reset();status.textContent='Ses dosyası hazırlanamadı. Bağlantını kontrol et veya diğer sesi dene.';
      }
    }).finally(()=>{loading=null;});
  }
  function recorded(){
    stopVoice();reset();
    if(url)return play();
    playNow=true;
    status.textContent='İngilizce ses hazırlanıyor. İlk yükleme biraz sürebilir.';
    prepare();
  }
  function system(e){
    reset();player.hidden=true;
    say(word,e.currentTarget,status);
  }
  const preferAudio=ios&&!window.quickQuestionDesktop||!window.speechSynthesis&&!window.quickQuestionDesktop;
  button.onclick=preferAudio?recorded:system;
  alt.onclick=preferAudio?system:recorded;
  player.onplay=stopVoice;
  if(preferAudio)prepare();
  dialog.addEventListener('close',()=>{
    closed=true;stopVoice();reset();
    if(loading)abandon?.();
    if(url)URL.revokeObjectURL(url);
  },{once:true});
}
