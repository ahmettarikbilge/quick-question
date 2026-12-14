const marker = /^\s*(?:Soru\s*)?(\d{1,3})\s*(?:[.)]|-(?!\s*\d))\s*/i;
const keyTitle = /(?:cevap|yan[ıi]t)\s+anahtar[ıi]/i;
const labels = /(?:^|\s)([A-E])\s*[).:](?=\s*\S|$)\s*/g;

export function parsePages(pages) {
  const keys = new Map(), drafts = [];
  let inKey = false;
  for (const [page, source] of pages.entries()) {
    let chunk = [], number = null, inlineAnswer = null, column = null;
    const finish = end => {
      if (!chunk.length) return;
      const raw = chunk.map(line => line.text).join('\n');
      const hits = [...raw.matchAll(labels)];
      const body = raw.slice(0, hits[0]?.index ?? raw.length).replace(marker, '').trim();
      const options = hits.map((hit,i) => ({id:hit[1], text:raw.slice(hit.index + hit[0].length, hits[i+1]?.index ?? raw.length).trim()}));
      if (body && (hits.length >= 2 || body.includes('?'))) {
        drafts.push({page, number, stem:body, options:options.length ? options : blankOptions(), answer:options.some(o=>o.id===inlineAnswer) ? inlineAnswer : '', left:column?.left ?? 0, right:column?.right ?? 1, start:Math.max(0,chunk[0].top-.008), end:Math.min(end,1)});
      }
      chunk=[]; inlineAnswer=null;
    };
    for (const line of source.lines) {
      if (line.column !== column) {finish(1);number=null;column=line.column;}
      // Embedded fonts can split a single heading into several positioned text runs.
      const inline = /^(?:DOĞRUCEVAP|DOĞRUYANIT|CORRECTANSWER)[:：]([A-E])\.?$/u.exec(
        line.text.normalize('NFC').replace(/\s/g,'').toLocaleUpperCase('tr-TR')
      );
      if (inline) {
        inlineAnswer=inline[1].toUpperCase();
        finish(line.top);
        number=null;
        continue;
      }
      const key = keyTitle.exec(line.text);
      if (key) {finish(line.top); inKey=true;}
      if (inKey) {
        const keyText = key ? line.text.slice(key.index + key[0].length) : line.text;
        for (const match of keyText.matchAll(/(\d{1,3})\s*[-.:)]?\s*([A-E])\b/gi)) {
          const letter=match[2].toUpperCase();
          keys.set(match[1],keys.has(match[1]) && keys.get(match[1])!==letter ? '' : letter);
        }
        continue;
      }
      const found = line.text.match(marker);
      if (found) {finish(line.top); number=found[1];}
      chunk.push(line);
    }
    finish(1);
  }
  for(const q of drafts) {
    const key=keys.get(q.number);
    if(!q.answer && key && drafts.filter(x=>x.number===q.number).length===1 && q.options.some(o=>o.id===key)) q.answer=key;
  }
  return drafts;
}
export const blankOptions = () => ['A','B','C','D'].map(id=>({id,text:''}));

function pdfLines(items, view, pdf) {
  const runs=items.filter(i=>i.str?.trim()).map(i=>{
    const t=pdf.Util.transform(view.transform,i.transform);
    return {text:i.str,x:t[4],y:t[5],height:Math.max(3,Math.hypot(t[2],t[3]))};
  }).sort((a,b)=>a.y-b.y || a.x-b.x);
  // Independent question numbers on both margins identify a two-column page.
  const numbered=runs.filter(run=>marker.test(run.text) && !/^\s*\d+\s*[-–]\s*\d+/.test(run.text));
  const rightStarts=numbered.filter(run=>run.x>view.width*.46 && run.x<view.width*.60);
  if(rightStarts.length && numbered.some(run=>run.x<view.width*.15)) {
    const split=Math.min(...rightStarts.map(r=>r.x))-view.width*.008;
    return [[0,split],[split,view.width]].flatMap(([left,right])=>{
      const column={left:left/view.width,right:right/view.width};
      return joinRows(runs.filter(run=>run.x>=left && run.x<right),view).map(line=>({...line,column}));
    });
  }
  return joinRows(runs,view);
}

function joinRows(runs,view) {
  const rows=[];
  for(const run of runs) {
    const row=rows.at(-1);
    if(row && Math.abs(row.y-run.y)<Math.min(run.height*.45,6)) row.runs.push(run);
    else rows.push({y:run.y,runs:[run]});
  }
  return rows.map(row=>({text:row.runs.sort((a,b)=>a.x-b.x).map(r=>r.text).join(' '),top:Math.max(0,(row.y-Math.max(...row.runs.map(r=>r.height)))/view.height)}));
}
const vendor=new URL('./vendor/',import.meta.url).href;
let ocrScript;
async function getWorker() {
  if (!ocrScript) ocrScript=new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src=vendor+'tesseract.min.js';s.onload=resolve;s.onerror=()=>{ocrScript=null;reject(Error('OCR bileşeni açılamadı.'));};document.head.append(s);
  });
  await ocrScript;
  return window.Tesseract.createWorker('tur',1,{workerPath:vendor+'worker.min.js',langPath:vendor,corePath:vendor+'tesseract-core-lstm.js',workerBlobURL:false});
}
export async function readFile(file, report) {
  let worker, doc;
  const pages=[];
  async function recognize(canvas) {
    worker ??= await getWorker();
    const {data}=await worker.recognize(canvas,{}, {blocks:true});
    return (data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.map(l=>({text:l.text.trim(),top:l.bbox.y0/canvas.height}))));
  }
  function snapshot(canvas,lines) {
    pages.push({image:canvas.toDataURL('image/jpeg',.88),lines});
    canvas.width=canvas.height=1;
  }
  try {
    if (/\.pdf$/i.test(file.name) || file.type==='application/pdf') {
      const pdf=await import('./vendor/pdf.min.mjs');
      pdf.GlobalWorkerOptions.workerSrc=vendor+'pdf.worker.min.mjs';
      doc=await pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,wasmUrl:vendor+'wasm/',standardFontDataUrl:vendor+'standard_fonts/'}).promise;
      if(doc.numPages>30) throw Error('Demo en fazla 30 sayfalık PDF işleyebilir. Daha kısa bir bölüm seç.');
      for(let i=1;i<=doc.numPages;i++) {
        report('Sayfa '+i+' / '+doc.numPages+' okunuyor', (i-1)/doc.numPages);
        const page=await doc.getPage(i), view=page.getViewport({scale:1});
        const renderView=page.getViewport({scale:Math.min(3,1900/Math.max(view.width,view.height))});
        const canvas=document.createElement('canvas');canvas.width=Math.ceil(renderView.width);canvas.height=Math.ceil(renderView.height);
        await page.render({canvasContext:canvas.getContext('2d'),viewport:renderView}).promise;
        let lines=pdfLines((await page.getTextContent()).items,view,pdf);
        if(lines.map(l=>l.text).join('').length<24) {report('Sayfa '+i+' için Türkçe OCR çalışıyor',(i-.5)/doc.numPages);lines=await recognize(canvas);}
        snapshot(canvas,lines);page.cleanup();
      }
    } else {
      report('Görsel Türkçe OCR ile okunuyor',.2);
      const img=new Image(), url=URL.createObjectURL(file);
      try {
        img.src=url;await img.decode();
        const scale=Math.min(2,2300/Math.max(img.naturalWidth,img.naturalHeight));
        const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
        const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
        snapshot(c,await recognize(c));
      } finally {URL.revokeObjectURL(url);}
    }
    return pages;
  } finally {if(worker) await worker.terminate();if(doc) await doc.destroy();}
}
