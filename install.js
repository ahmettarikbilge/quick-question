const installer=document.querySelector('#install');
const help=document.querySelector('#installDialog');
const promptButton=document.querySelector('#nativeInstall');
const standalone=window.matchMedia('(display-mode: standalone)');
let installEvent;
function displayInstall() {
  installer.hidden=Boolean(navigator.standalone || standalone.matches);
  if(window.quickQuestionDesktop){
    installer.hidden=false;
    installer.title='Telefonda aç';
    installer.setAttribute('aria-label',installer.title);
    installer.querySelector('span').textContent=installer.title;
    help.querySelector('.desktopGuide').hidden=true;
  }
}
displayInstall();
standalone.addEventListener('change',displayInstall);
window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault();
  installEvent=event;
  promptButton.hidden=false;
});
installer.onclick=()=>help.showModal();
promptButton.onclick=async()=>{
  if(!installEvent)return;
  const pending=installEvent;
  installEvent=null;
  promptButton.hidden=true;
  await pending.prompt();
};
window.addEventListener('appinstalled',()=>{
  help.close();
  installer.hidden=true;
});
