import {underlines,rowsFromRuns,findGraphics,embedded,readEmbedded} from './layout.js';
const marker = /^\s*(?:(?:Soru|Question|Q)\s*)?(\d{1,3})\s*(?:[.)](?!\d)|[:]|-(?!\s*\d))\s*/i;
const keyTitle = /(?:cevap|yan[ıi]t)\s+anahtar[ıiİI]|answer\s+key/iu;
const labels = /(?:^|\s)\(?([A-Ea-e])\s*(?:[):]|\.(?!\d)|[-–](?=\s))\s*/g;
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

function selectFigure(source,chunk,column,firstChoice) {
  const left=column?.left??0,right=column?.right??1;
  const top=chunk[0].top, bottom=firstChoice?.top??chunk.at(-1).bottom;
  const regions=(source.figures||[]).filter(b=>b.left>=left-.01 && b.right<=right+.01 &&
    (b.start>=top-.018 || (b.end<=top && top-b.end<.055 && !source.lines.some(l=>l.column===column && l.top>=b.end && l.bottom<top && l.text.length>12))) && b.end<=bottom+.012);
  if(!regions.length)return null;
  const area={left:Math.min(...regions.map(r=>r.left)),right:Math.max(...regions.map(r=>r.right)),
    start:Math.min(...regions.map(r=>r.start)),end:Math.max(...regions.map(r=>r.end))};
  const labels=chunk.filter(l=>l.text.length<14 && !marker.test(l.text) && l!==firstChoice &&
    l.top<area.end+.035 && l.bottom>area.start-.032 && l.left>=area.left-.12 && l.right<=area.right+.1);
  for(const line of labels){
    area.left=Math.min(area.left,line.left);area.right=Math.max(area.right,line.right);
    area.start=Math.min(area.start,line.top);area.end=Math.max(area.end,line.bottom);
  }
  const exact=source.embedded?.some(b=>regions.includes(b));
  const pad=exact ? .002 : .013;
  const horizontal=source.ocr ? .115 : pad;
  return {start:Math.max(0,area.start-pad),end:Math.min(bottom,area.end+pad),
    left:Math.max(left,area.left-horizontal),right:Math.min(right,area.right+horizontal)};
}

function choices(raw){
  // Accept only an ordered sequence. A capital letter inside a paragraph
  // (e.g. "vitamin C.") must not start a new option.
  let matches=[...raw.matchAll(labels)];
  if(!matches.some(m=>m[1].toUpperCase()==='B')){
    const simple=[...raw.matchAll(/^\s*([A-E])(?:\s+[–-]?\s*|$)/gm)];
    if(simple.length>=2 && simple[0][1]==='A' && simple[1][1]==='B')matches=simple;
  }
  let best=[];
  for(let i=0;i<matches.length;i++){
    if(matches[i][1].toUpperCase()!=='A')continue;
    const chain=[matches[i]];
    for(const next of matches.slice(i+1)){
      if(next[1].toUpperCase()==='ABCDE'[chain.length])chain.push(next);
      if(chain.length===5)break;
    }
    if(chain.length>best.length || (chain.length===best.length && chain[1] && chain[1].index===best[1].index))best=chain;
  }
  return best;
}

const tidy=s=>s.replace(/(\p{L})-\n(?=\p{Ll})/gu,'$1')
  .replace(/\n(?![IVX]+\.\s|Buna göre\b|Bu parça|Which |What |How |\[|\||D ∈|Şekildeki |eşitli|işleminin |[\w(]+.*=)/g,' ')
  .replace(/[ \t]+/g,' ').trim();

export function parsePages(pages, keys = new Map()) {
  const drafts = [];
  let passage=null;
  for (const [page, source] of pages.entries()) {
    let chunk = [], number = null, column;
    let inKey = false;
    function finish(end, answer = '') {
      if (!chunk.length) return;
      const firstChoice = chunk.find(line=>/^(?:\(?[Aa]\s*[).:]|[Aa]\s*-\s)/.test(line.text));
      const figure=selectFigure(source,chunk,column,firstChoice);
      const content=chunk.filter(l=>!figure || l===chunk[0] || l.top<figure.start-.003 ||
        l.bottom>figure.end+.003 || l.left<figure.left-.005 || l.right>figure.right+.005);
      const raw=content.map(line=>line.text).join('\n');
      const hits=choices(raw);
      const stem=tidy(raw.slice(0,hits[0]?.index??raw.length).replace(marker,''));
      const options=hits.map((hit,i)=>({
        id:hit[1].toUpperCase(),text:tidy(raw.slice(hit.index+hit[0].length,hits[i+1]?.index??raw.length)).replace(/^\)\s+/, '')
      }));
      const context=passage && Number(number)>=passage.first && Number(number)<=passage.last ? passage.text : '';
      const cloze=!stem && number && context.includes('('+number+')');
      if ((stem || figure || cloze) && options.length>=2) {
        const uncertain=options.some(o=>!o.text) || raw.includes('[Okunamayan ifade]') ||
          (source.ocr && source.confidence<70);
        drafts.push({
          page,number,stem:cloze?context+'\n\n('+number+') numaralı boşluğu tamamlayın.':context?context+'\n\n'+stem:stem,figure,options,uncertain,underlined:content.map(l=>l.underline).filter(Boolean),
          answer:options.some(o=>o.id===answer)?answer:'',
          left:column?.left ?? 0,right:column?.right ?? 1,
          start:Math.max(0,Math.min(figure?.start??1,chunk[0].top)-.008),end:Math.min(end,1)
        });
      }
      chunk=[];
      number=null;
    }
    for (const line of source.lines) {
      if (line.column !== column) {finish(1);column=line.column;}
      const text=line.text.normalize('NFC').trim().replace(/^[|•]\s*(?=[A-E]\))/,'');
      if (!text || /^(?:Diğer sayfaya|Go on to the next page|Turn (?:over|to the next page)|Page \d+|\d{4}[-–](?:ALES|YDS|YÖKDİL|YOKDIL|YKS)|\d+\. (?:Bu testte|Cevaplarınızı))/iu.test(text))continue;
      const heading = keyTitle.exec(text);
      const pairs = [...text.matchAll(keyPair)];
      const purePairs = pairs.length && !text.replace(keyPair,'').replace(/[\s,;|./-]/g,'');
      if (heading || (purePairs && (pairs.length >= 2 || !chunk.length || /\d\s*[-:]/.test(text)))) {
        finish(line.top);
        inKey = true;
      }
      if (inKey) {
        for (const match of pairs) addKey(keys,match[1],match[2].toUpperCase());
        continue;
      }
      const compact = text.replace(/\s/g,'').toLocaleUpperCase('tr-TR');
      const fullLine = /^(?:DO[ĞG]RUCEVAP|DO[ĞG]RUYANIT|CORRECTANSWER|CEVAP|YANIT|ANSWER)[:：=\-]?([A-E])[.)]?$/.exec(compact);
      const tail = inlineKey.exec(text);
      if (fullLine || tail) {
        if (!fullLine && tail.index > 0) chunk.push({...line,text:text.slice(0,tail.index)});
        finish(line.top,(fullLine || tail)[1].toUpperCase());
        continue;
      }
      const range=text.match(/^(?:questions?\s*)?(\d+)\.?\s*[–-]\s*(\d+)\.?\s*(?:soru|questions?|[:.])/iu);
      if(range){
        finish(line.top);
        passage={first:+range[1],last:+range[2],text,collecting:true};
        continue;
      }
      // A wrapped Turkish ordinal can begin a line inside an option.
      const ordinal=chunk.length && /^\d{1,3}\.\s*(?:yüzyıl|yüzyil|yy\.|asır|asrın)/iu.test(text);
      const found=ordinal?null:text.match(marker);
      if (found) {
        finish(line.top);number=found[1];
        if(passage)passage.collecting=false;
      } else if(passage?.collecting){
        passage.text+=' '+text;
        continue;
      }
      if(/^\d{1,3}$/.test(text)&&line.top>.91 && chunk.length>1)continue;
      chunk.push({...line,text});
    }
    finish(1);
  }
  applyKeys(drafts,keys);
  return drafts;
}

// Some WebKit versions support stream readers but not PDF.js's for-await loop.
async function textItems(page) {
  if (typeof ReadableStream.prototype[Symbol.asyncIterator] === 'function' || page.isPureXfa)
    return (await page.getTextContent()).items;
  const reader=page.streamTextContent().getReader();
  const items=[];
  try {
    while (true) {
      const {value,done}=await reader.read();
      if (done) return items;
      items.push(...value.items);
    }
  } finally { reader.releaseLock(); }
}

function pdfRuns(items, view, pdf) {
  return items.filter(i=>i.str?.trim()).map(i=>{
    const t=pdf.Util.transform(view.transform,i.transform);
    return {text:i.str.trim(),x:t[4]/view.width,end:(t[4]+i.width)/view.width,
      y:t[5]/view.height,h:Math.max(3,Math.hypot(t[2],t[3]))/view.height};
  });
}
const vendor=new URL('./vendor/',import.meta.url).href;
let ocrScript;
async function getWorker() {
  if (!ocrScript) ocrScript=new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src=vendor+'tesseract.min.js';s.onload=resolve;s.onerror=()=>{ocrScript=null;reject(Error('OCR bileşeni açılamadı.'));};document.head.append(s);
  });
  await ocrScript;
  return window.Tesseract.createWorker(['eng','tur'],1,{workerPath:vendor+'worker.min.js',langPath:vendor,corePath:vendor+'tesseract-core-lstm.js',workerBlobURL:false});
}
export async function readFile(file, report) {
  let worker, doc;
  const pages=[];
  async function recognize(canvas,strip=false) {
    worker ??= await getWorker();
    await worker.setParameters({tessedit_pageseg_mode:strip?'6':'3',preserve_interword_spaces:'1'});
    const {data}=await worker.recognize(canvas,{}, {blocks:true,text:true});
    return data;
  }
  async function scan(canvas,graphics) {
    const data=await recognize(canvas);
    const runs=(data.blocks||[]).flatMap(b=>b.paragraphs.flatMap(p=>p.lines.flatMap(line=>{
      const words=line.words?.length?line.words:[line];
      return words.filter(w=>w.text.trim()).map(w=>({text:w.text.trim(),
        x:w.bbox.x0/canvas.width,end:w.bbox.x1/canvas.width,
        y:line.bbox.y1/canvas.height,h:(line.bbox.y1-line.bbox.y0)/canvas.height}));
    })));
    return {lines:rowsFromRuns(runs),figures:graphics.boxes,ocr:true,confidence:data.confidence};
  }
  function snapshot(canvas,details) {
    pages.push({image:canvas.toDataURL('image/jpeg',.91),...details});
    canvas.width=canvas.height=1;
  }
  try {
    if (/\.pdf$/i.test(file.name) || file.type==='application/pdf') {
      const pdf=await import('./vendor/pdf.min.mjs');
      pdf.GlobalWorkerOptions.workerSrc=vendor+'pdf.worker.min.mjs';
      doc=await pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,wasmUrl:vendor+'wasm/',standardFontDataUrl:vendor+'standard_fonts/'}).promise;
      if(doc.numPages>150) throw Error('Uygulama en fazla 150 sayfalık PDF işleyebilir. Daha kısa bir bölüm seç.');
      for(let i=1;i<=doc.numPages;i++) {
        report('Sayfa '+i+' / '+doc.numPages+' okunuyor', (i-1)/doc.numPages);
        const page=await doc.getPage(i), view=page.getViewport({scale:1});
        const renderView=page.getViewport({scale:Math.min(3,1900/Math.max(view.width,view.height))});
        const canvas=document.createElement('canvas');canvas.width=Math.ceil(renderView.width);canvas.height=Math.ceil(renderView.height);
        await page.render({canvasContext:canvas.getContext('2d'),viewport:renderView}).promise;
        const runs=pdfRuns(await textItems(page),view,pdf);
        const images=await embedded(page,view,pdf);
        const graphics=findGraphics(canvas);
        const plain=runs.map(r=>r.text).join(' ');
        const scanned=images.some(b=>(b.end-b.start)*(b.right-b.left)>.52);
        const sparse=plain.length<24 || (scanned && !/[AB][).:]/.test(plain));
        if(!graphics.blank && (sparse || /\uFFFD{2,}/.test(plain)) && !keyTitle.test(plain) && !/^([0-9]{1,3}\s*[-.:)]?\s*[A-E]\s*)+$/i.test(plain)){
          report('Sayfa '+i+' · Türkçe ve İngilizce metin tanınıyor',(i-.5)/doc.numPages);
          const result=await scan(canvas,graphics);
          snapshot(canvas,result.lines.length?result:{lines:rowsFromRuns(runs),figures:graphics.boxes});
        }else{
          const boxes=scanned?[]:await readEmbedded(images,canvas,runs,recognize);
          const lines=rowsFromRuns(runs);
          if(lines.some(l=>/altı çizili|underlined|hangisi|which/iu.test(l.text)))underlines(lines,canvas);
          snapshot(canvas,{lines,figures:boxes.length?boxes:graphics.boxes,embedded:boxes});
        }
        page.cleanup();
      }
    } else {
      report('Görselde Türkçe ve İngilizce metin tanınıyor',.2);
      const img=new Image(), url=URL.createObjectURL(file);
      try {
        img.src=url;await img.decode();
        const scale=Math.min(2,2300/Math.max(img.naturalWidth,img.naturalHeight));
        const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
        const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
        snapshot(c,await scan(c,findGraphics(c)));
      } finally {URL.revokeObjectURL(url);}
    }
    return pages;
  } finally {if(worker) await worker.terminate();if(doc) await doc.destroy();}
}
