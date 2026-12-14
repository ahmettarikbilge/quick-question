const cacheName='quick-question-demo-v4';
const appFiles=['./', './app.js', './reader.js', './style.css', './manifest.webmanifest', './assets/icon.svg', './assets/geometri.pdf','./install.js','./assets/install.png','./assets/icon-192.png','./assets/icon-512.png'];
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
  './vendor/wasm/jbig2.wasm',
  './vendor/wasm/openjpeg.wasm',
  './vendor/wasm/openjpeg_nowasm_fallback.js',
  './vendor/wasm/qcms_bg.wasm',
  './vendor/worker.min.js',
];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll([...appFiles,...readerFiles])).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(Promise.all(['quick-question-demo-v3','quick-question-demo-v1','quick-question-demo-v2'].map(name=>caches.delete(name))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
  event.respondWith(fetch(event.request).catch(async()=>{
    const cache=await caches.open(cacheName);
    return await cache.match(event.request)||Response.error();
  }));
});
