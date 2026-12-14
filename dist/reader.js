const marker = /^\s*(?:Soru\s*)?(\d{1,3})\s*(?:[.)]|-(?!\s*\d))\s*/i;
const keyTitle = /(?:cevap|yan[ıi]t)\s+anahtar[ıiİI]|answer\s+key/iu;
const labels = /(?:^|\s)([A-E])\s*[).:]\s*/g;
const keyPair = /\b(\d{1,3})\s*[-.:)]?\s*([A-E])\b/gi;
const inlineKey = /(?:^|\s)(?:(?:doğru\s+)?(?:cevap|yanıt)|(?:correct\s+)?answer)\s*[:：=\-]\s*([A-E])\s*[.)]?\s*$/iu;

export const blankOptions = () => ['A','B','C','D'].map(id=>({id,text:''}));

function addKey(keys, number, letter) {
  if (keys.has(number) && keys.get(number) !== letter) keys.set(number, '');
  else keys.set(number, letter);
}

function applyKeys(questions, keys) {
  const unique = new Map();
  for (const q of questions) {
    if (q.number) unique.set(q.number, unique.has(q.number) ? null : q);
  }
  for (const [number, answer] of keys) {
    const q = unique.get(number);
    if (!q) continue;
    if (!q.options.some(o=>o.id === answer) || (q.answer && q.answer !== answer)) {
      q.answer = '';
      q.conflict = true;
    } else if (!q.conflict) q.answer = answer;
  }
}

// Keep each booklet's own key local. A separate key can only fill unique question numbers.
export function parseFiles(files) {
  const questions = [];
  const shared = new Map();
  let offset = 0;
  for (const pages of files) {
    const keys = new Map();
    const found = parsePages(pages, keys);
    if (!found.length) {
      for (const [number,letter] of keys) addKey(shared,number,letter);
    }
    for (const q of found) {
      q.page += offset;
      questions.push(q);
    }
    offset += pages.length;
  }
  applyKeys(questions,shared);
  return questions;
}

export function parsePages(pages, keys = new Map()) {
  const drafts = [];
  for (const [page, source] of pages.entries()) {
    let chunk = [], number = null, column;
    let inKey = false;
    function finish(end, answer = '') {
      if (!chunk.length) return;
      const raw = chunk.map(line=>line.text).join('\n');
      const hits = [...raw.matchAll(labels)];
      let stem = raw.slice(0,hits[0]?.index ?? raw.length).replace(marker,'').trim();
      const questionEnd = chunk.findIndex(line=>line.text.endsWith('?'));
      const firstChoice = chunk.find(line=>/^A\s*[).:]/.test(line.text));
      let figure = null;
      if (questionEnd >= 0 && firstChoice && /şekil|şekli|grafi|tablo|diagram|figure|graph/i.test(stem)) {
        const start = chunk[questionEnd].bottom ?? chunk[questionEnd].top+.026;
        if (firstChoice.top-start > .065) {
          figure={start:start+.011,end:firstChoice.top-.004};
          stem=chunk.slice(0,questionEnd+1).map(line=>line.text).join(' ').replace(marker,'').trim();
        }
      }
      const options = hits.map((hit,i)=>({
        id:hit[1],
        text:raw.slice(hit.index+hit[0].length, hits[i+1]?.index ?? raw.length).trim()
      }));
      const distinct = new Set(options.map(o=>o.id));
      if (stem && (distinct.size >= 2 || stem.includes('?'))) {
        const valid = distinct.size === options.length && distinct.size >= 2;
        drafts.push({
          page,number,stem,figure,options:valid ? options : blankOptions(),
          answer:valid && distinct.has(answer) ? answer : '',
          left:column?.left ?? 0,right:column?.right ?? 1,
          start:Math.max(0,chunk[0].top-.008),end:Math.min(end,1)
        });
      }
      chunk=[];
      number=null;
    }
    for (const line of source.lines) {
      if (line.column !== column) {finish(1);column=line.column;}
      const text = line.text.normalize('NFC').trim();
      if (!text) continue;
      const heading = keyTitle.exec(text);
      const pairs = [...text.matchAll(keyPair)];
      const purePairs = pairs.length && !text.replace(keyPair,'').replace(/[\s,;|./-]/g,'');
      if (heading || (purePairs && (pairs.length >= 2 || !chunk.length))) {
        finish(line.top);
        inKey = true;
      }
      if (inKey) {
        for (const match of pairs) addKey(keys,match[1],match[2].toUpperCase());
        continue;
      }
      // Some PDF fonts split “DOĞRU” into multiple runs.
      const compact = text.replace(/\s/g,'').toLocaleUpperCase('tr-TR');
      const fullLine = /^(?:DOĞRUCEVAP|DOĞRUYANIT|CORRECTANSWER|CEVAP|YANIT|ANSWER)[:：=\-]?([A-E])[.)]?$/.exec(compact);
      const tail = inlineKey.exec(text);
      if (fullLine || tail) {
        if (!fullLine && tail.index > 0) chunk.push({...line,text:text.slice(0,tail.index)});
        finish(line.top,(fullLine || tail)[1].toUpperCase());
        continue;
      }
      const found = text.match(marker);
      if (found) {finish(line.top);number=found[1];}
      chunk.push({...line,text});
    }
    finish(1);
  }
  applyKeys(drafts,keys);
  return drafts;
}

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
  return rows.map(row=>({text:row.runs.sort((a,b)=>a.x-b.x).map(r=>r.text).join(' '),bottom:row.y/view.height,top:Math.max(0,(row.y-Math.max(...row.runs.map(r=>r.height)))/view.height)}));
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
    return (data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.map(l=>({text:l.text.trim(),top:l.bbox.y0/canvas.height,bottom:l.bbox.y1/canvas.height}))));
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
