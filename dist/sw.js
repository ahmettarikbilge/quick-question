const cacheName='quick-question-demo-v1';
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(['./','./app.js','./reader.js','./style.css','./manifest.webmanifest','./assets/icon.svg']))));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
  event.respondWith(fetch(event.request).catch(()=>caches.match(event.request).then(r=>r||Response.error())));
});
