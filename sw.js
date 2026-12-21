const cacheName='quick-question-demo-v18';
const setFiles=['./sets/6d5b2026-0002-4000-8000-000000000020.json'];
const appFiles=['./', './app.js','./round.js','./pool.js','./pronounce.js','./voice-worker.js','./catalog.js','./sync.js', './reader.js','./layout.js','./words.js','./gloss.js','./vendor/synonyms.json','./vendor/LICENSE-wordnet.txt','./tutor.js','./cloud.js','./qq-worker.js','./vendor/en-roles.json','./assets/english.pdf', './style.css', './manifest.webmanifest', './assets/icon.svg', './assets/geometri.pdf','./install.js','./assets/install.png','./assets/icon-192.png','./assets/icon-512.png'];
const readerFiles=[
  './vendor/pdf.min.mjs',
  './vendor/pdf.worker.min.mjs',
  './vendor/standard_fonts/FoxitDingbats.pfb',
  './vendor/standard_fonts/FoxitFixed.pfb',
  './vendor/standard_fonts/FoxitFixedBold.pfb',
  './vendor/standard_fonts/FoxitFixedBoldItalic.pfb',
  './vendor/standard_fonts/FoxitFixedItalic.pfb',
  './vendor/standard_fonts/FoxitSerif.pfb',
  './vendor/standard_fonts/FoxitSerifBold.pfb',
  './vendor/standard_fonts/FoxitSerifBoldItalic.pfb',
  './vendor/standard_fonts/FoxitSerifItalic.pfb',
  './vendor/standard_fonts/FoxitSymbol.pfb',
  './vendor/standard_fonts/LiberationSans-Bold.ttf',
  './vendor/standard_fonts/LiberationSans-BoldItalic.ttf',
  './vendor/standard_fonts/LiberationSans-Italic.ttf',
  './vendor/standard_fonts/LiberationSans-Regular.ttf',
  './vendor/tesseract-core-lstm.js',
  './vendor/tesseract-core-lstm.wasm',
  './vendor/tesseract.min.js',
  './vendor/tur.traineddata.gz',
  './vendor/eng.traineddata.gz',
  './vendor/en-tr.json',
  './vendor/LICENSE-en-tr',
  './vendor/wasm/jbig2.wasm',
  './vendor/wasm/openjpeg.wasm',
  './vendor/wasm/openjpeg_nowasm_fallback.js',
  './vendor/wasm/qcms_bg.wasm',
  './vendor/worker.min.js',
];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll([...appFiles,...readerFiles,...setFiles])).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(name=>name!==cacheName).map(name=>caches.delete(name)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  if(new URL(event.request.url).pathname.startsWith('/api/'))return;
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
  if(new URL(event.request.url).pathname.endsWith('/vendor/flite.wasm')){
    event.respondWith((async()=>{
      const cache=await caches.open(cacheName);
      const stored=await cache.match(event.request);
      if(stored)return stored;
      const response=await fetch(event.request);
      if(response.ok&&response.headers.get('content-type')?.includes('wasm'))
        await cache.put(event.request,response.clone()).catch(()=>{});
      return response;
    })());
    return;
  }
  event.respondWith(fetch(event.request).catch(async()=>{
    const cache=await caches.open(cacheName);
    return await cache.match(event.request)||Response.error();
  }));
});
