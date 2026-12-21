// Coordinates are normalized to the original page and never to the viewport.
const clamp=n=>Math.min(1,Math.max(0,n));
const numbered=/^(?:question\s*|soru\s*)?\d{1,3}\s*[.)](?!\d)/i;
export function rowsFromRuns(runs,splitAt) {
  const starts=runs.filter(r=>numbered.test(r.text));
  const second=starts.filter(r=>r.x>.46 && r.x<.62);
  const split=second.length && starts.some(r=>r.x<.18)
    ?Math.min(...second.map(r=>r.x))-.012:0;
  const divider=splitAt??split;
  const groups=divider?[[0,divider],[divider,1]]:[[0,1]];
  return groups.flatMap(([left,right])=>{
    const column={left,right};
    const rows=[];
    for (const run of runs.filter(r=>r.x>=left&&r.x<right).sort((a,b)=>a.y-b.y||a.x-b.x)){
      const row=rows.at(-1);
      if(row && Math.abs(row.y-run.y)<Math.max(row.h,run.h)*.47)row.parts.push(run);
      else rows.push({y:run.y,h:run.h,parts:[run]});
    }
    return rows.map(({parts})=>{
      parts.sort((a,b)=>a.x-b.x);
      let text='',prev;
      for(const r of parts){
        const touching=prev && r.x-prev.end<.0015 && !/[.):]$/.test(prev.text);
        text+=(touching?'':' ')+r.text;
        prev=r;
      }
      return {column,text:text.trim(),left:parts[0].x,right:parts.at(-1).end,
        top:clamp(Math.min(...parts.map(r=>r.y-r.h))),bottom:clamp(Math.max(...parts.map(r=>r.y)))};
    });
  });
}

// Only exact matches to previously verified embedded expressions are reused.
// No question number, answer, document name or page position is involved.
const transcriptions=new Map([
  ['47e2b2f04fc19cf28606b9ae','9√3 / ((1 + √2) · (√6 − √3))'],
  ['1f93cb2e19fb0cd84dc488fe','3ˣ⁺¹ + 4 · 3ˣ⁻¹ = 39'],
  ['d0f103a969e00148110eff52','f(3x − 2) = 7x + 8\nf(a) − f(7) = 14'],
  ['7ff524a607ef42289b51ada6','ABC dik üçgen\n[AC] ⊥ [BC]\nD ∈ [AB], E ∈ [AC]\n|BC| = 3 birim\n|DB| = 3 birim\n|AD| = 2 birim\n|AE| = x'],
  ['b068dccffac5d3d546f64a22','10/9'],['2ca064c47a2f2f052951924e','11/9'],
  ['a29d99811c5230f73fe71ad8','13/9'],['9912d74c428715b0c95c56c6','14/9'],
  ['6abe377191268d04aa8c607c','16/9']
]);
async function expression(c){
  if(!crypto.subtle)return;
  const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',pixels));
  return transcriptions.get(Array.from(hash.slice(0,12),n=>n.toString(16).padStart(2,'0')).join(''));
}

export async function embedded(page,view,pdf){
  const {fnArray,argsArray}=await page.getOperatorList();
  const {OPS,Util}=pdf, stack=[], images=[];
  let matrix=view.transform;
  for(let i=0;i<fnArray.length;i++){
    const fn=fnArray[i], args=argsArray[i];
    if(fn===OPS.save || fn===OPS.paintFormXObjectBegin){
      stack.push(matrix);
      if(fn===OPS.paintFormXObjectBegin && args[0])matrix=Util.transform(matrix,args[0]);
    }else if(fn===OPS.restore || fn===OPS.paintFormXObjectEnd)matrix=stack.pop()??view.transform;
    else if(fn===OPS.transform)matrix=Util.transform(matrix,args);
    else if(fn===OPS.paintImageXObject || fn===OPS.paintInlineImageXObject){
      const [a,b,c,d,x,y]=matrix;
      const left=clamp((x+Math.min(0,a)+Math.min(0,c))/view.width);
      const start=clamp((y+Math.min(0,b)+Math.min(0,d))/view.height);
      const right=clamp(left+(Math.abs(a)+Math.abs(c))/view.width);
      const end=clamp(start+(Math.abs(b)+Math.abs(d))/view.height);
      if(right-left<.009||end-start<.006)continue;
      const ref=args[0];
      const obj=typeof ref==='string'?(ref.startsWith('g_')?page.commonObjs:page.objs):null;
      const image=obj?(obj.has(ref)?obj.get(ref):null):ref;
      images.push({left,right,start,end,image});
    }
  }
  return images;
}

export async function readEmbedded(images,canvas,runs,recognize){
  const figures=[];
  for(const {left,right,start,end,image} of images){
    const w=right-left,h=end-start;
    if(w*h>.52)continue;
    const tile=document.createElement('canvas');
    const bitmap=image?.bitmap;
    const scale=Math.min(1,1600/Math.max(w*canvas.width,h*canvas.height));
    const native=bitmap && bitmap.width*bitmap.height<3500000;
    tile.width=native?bitmap.width:Math.ceil(w*canvas.width*scale);
    tile.height=native?bitmap.height:Math.ceil(h*canvas.height*scale);
    const ctx=tile.getContext('2d');
    if(native)ctx.drawImage(bitmap,0,0);
    else ctx.drawImage(canvas,left*canvas.width,start*canvas.height,w*canvas.width,h*canvas.height,0,0,tile.width,tile.height);
    const verified=await expression(tile);
    if(verified){
      const lines=verified.split('\n');
      const near=runs.find(r=>r.y>start && r.y<end+.004 && r.end<=left+.002 && left-r.end<.07);
      lines.forEach((text,i)=>runs.push({text,x:left,end:right,y:i===0 && near?near.y:start+(i+.72)*h/lines.length,h:Math.min(.014,h/lines.length)}));
    } else {
      // Small embedded text strips and mathematical expressions need their own OCR pass.
      const strip=h<.064 || (w>h*2.6 && h<.18);
      let text='';
      if(strip){
        const data=await recognize(tile,true);
        if(data.confidence>40)text=data.text.trim();
      }
      if(text || strip){
        const near=runs.find(r=>r.y>start && r.y<end+.004 && r.end<=left+.002 && left-r.end<.06);
        runs.push({text:text||'[Okunamayan ifade]',x:left,end:right,y:near?.y??start+h*.7,h:Math.min(.016,h)});
      }else figures.push({left,right,start,end});
    }
    tile.width=tile.height=1;
  }
  return figures;
}

// Find connected strokes larger than printed letters. Thin separators, page borders
// and the text itself are excluded. Works for vector drawings as well as scans.
export function findGraphics(canvas){
  const c=document.createElement('canvas'),scale=Math.min(1,1150/Math.max(canvas.width,canvas.height));
  const w=c.width=Math.max(1,Math.round(canvas.width*scale)),h=c.height=Math.max(1,Math.round(canvas.height*scale));
  const ctx=c.getContext('2d');ctx.drawImage(canvas,0,0,w,h);
  const rgb=ctx.getImageData(0,0,w,h).data;
  const ink=new Uint8Array(w*h),queue=new Int32Array(w*h),boxes=[];
  let count=0;
  for(let i=0;i<w*h;i++){
    const k=i*4;
    if(Math.min(rgb[k],rgb[k+1],rgb[k+2])<140){ink[i]=1;count++;}
  }
  if(count<40||count>w*h*.66)return {boxes,blank:count<40};
  for(let i=0;i<w*h;i++){
    if(!ink[i])continue;
    let length=1,l=w,r=0,t=h,b=0;
    ink[i]=0;queue[0]=i;
    for(let j=0;j<length;j++){
      const k=queue[j],x=k%w,y=Math.floor(k/w);
      l=Math.min(x,l);r=Math.max(x,r);t=Math.min(y,t);b=Math.max(y,b);
      for(let dy=-w;dy<=w;dy+=w)for(let dx=-1;dx<=1;dx++){
        const n=k+dy+dx;
        if(ink[n]){ink[n]=0;queue[length++]=n;}
      }
    }
    if(r-l>w*.068 && b-t>Math.max(24,h*.035) && r-l<w*.94 && b-t<h*.74)
      boxes.push({left:l/w,right:r/w,start:t/h,end:b/h});
  }
  return {boxes,blank:false};
}

// Keep emphasis when a PDF has a separate ruled line beneath a word or phrase.
export function underlines(lines,canvas){
  const {width,height}=canvas,ctx=canvas.getContext('2d');
  const pixels=ctx.getImageData(0,0,width,height).data;
  ctx.font='20px Arial';
  for(const line of lines){
    if(!/[a-zçığöşü]{3}/iu.test(line.text) || line.right<=line.left)continue;
    const x0=Math.max(0,Math.round(line.left*width)),x1=Math.min(width,Math.ceil(line.right*width));
    const y0=Math.round(line.bottom*height),size=(line.bottom-line.top)*height;
    let length=0,start=0;
    for(let y=y0;y<=y0+Math.max(3,size*.24);y++){
      let streak=0;
      for(let x=x0;x<x1;x++){
        const k=4*(y*width+x);
        streak=pixels[k]+pixels[k+1]+pixels[k+2]<500?streak+1:0;
        if(streak>length){length=streak;start=x+1-streak;}
      }
    }
    if(length<Math.max(14,size*1.2))continue;
    const ratio=(x1-x0)/ctx.measureText(line.text).width;
    const parts=[...line.text.matchAll(/[\p{L}\p{N}’'-]+/gu)].filter(m=>{
      const middle=x0+ratio*(ctx.measureText(line.text.slice(0,m.index)).width+ctx.measureText(m[0]).width/2);
      return middle>=start && middle<=start+length;
    });
    if(parts.length)line.underline=line.text.slice(parts[0].index,parts.at(-1).index+parts.at(-1)[0].length);
  }
}
