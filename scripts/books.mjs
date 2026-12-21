import fs from 'node:fs';
import {rowsFromRuns} from '../dist/layout.js';
import {parsePages} from '../dist/reader.js';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const periods=['2019 Sonbahar','2020/1','2020/2','2021/1','2021/2'];
const yds=[9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,30];
const sessions=['2020/1','2019/2','2019/3','2019/1','2018 İlkbahar','2018 Sonbahar','2018/3','2017 İlkbahar','2017 Sonbahar','2016 İlkbahar','2016 Sonbahar','2015 İlkbahar','2015 Sonbahar','2014 İlkbahar','2014 Sonbahar','2013 Sonbahar','2013 İlkbahar','2021/1','2021/2'];
const list=[];
const dir=process.argv[2]+'/';
for(let i=0;i<34;i++){
const pages=JSON.parse(fs.readFileSync(dir+i+'.json')).map((rows,p,all)=>{
 const old=[18,20,21,22,23,24,25].includes(i);
 const body=p>=2&&p<all.length-1 && !rows.some(r=>r.text.includes("SINAVDA UYULACAK"));
 const filtered=rows.filter(r=>r.text!=='ÖSYM' && (!body||!(r.y>.86&&/^\d+$/.test(r.text))));
 const lines=[];
 for(const l of rowsFromRuns(filtered,body ? .5 : 0)){
  if(/^(TEST BİTTİ|CEVAPLARINIZI KONTROL|END OF THE TEST|CHECK YOUR ANSWERS)/i.test(l.text))continue;
  const x=l.left;
  const indent=x<.5?x>.09:x>(old ? .522 : .55);
  if(indent && /^\d{1,3}(?:\.(?!\s*[-–])|-[a-z])/.test(l.text)&&lines.length&&body)lines.at(-1).text+=' '+l.text;
  else lines.push(l);
 }
 return {lines:body||p===all.length-1?lines:[]};
});
const qs=parsePages(pages);
const n=yds.indexOf(i),k=[0,1,2,3,4,5,6,7,8,27,28,29,31,32,33].indexOf(i);
const group=n>=0?'YDS':['Fen','Sağlık','Sosyal'][k%3];
const session=n>=0?sessions[n]:periods[Math.floor(k/3)];
const name=(n>=0?'YDS':'YÖKDİL '+group)+' · '+session;
const hash=createHash('sha256').update(name).digest('hex');
const id=[hash.slice(0,8),hash.slice(8,12),'4'+hash.slice(13,16),'8'+hash.slice(17,20),hash.slice(20,32)].join('-');
const src=JSON.parse(fs.readFileSync(dir+'urls.json'))[i];
const rawKey=fs.readFileSync(dir+i+'.txt','utf8').split('\f').at(-1);
const answers=new Map([...rawKey.matchAll(/(?<!\d)(\d{1,2})\s*\.\s*([A-E])/g)].map(m=>[m[1],m[2]]));
if(i===22)answers.set('8','E'); // Confirmed visually on 2014 spring, page 24.
assert.equal(qs.length,80);
for(const [j,q] of qs.entries()){
 assert.equal(q.number,String(j+1));
 assert(q.answer && q.answer===answers.get(q.number));
 assert(q.options.length===5 && q.options.every((o,p)=>o.text&&o.id==='ABCDE'[p]));
 assert(q.stem.includes('\n\n'));
 q.stem=q.stem.replaceAll('\uf02d','–');
 if(i===8 && j>=74 && j<=76)q.underlined=['No matter how one views Jane Austen, there is no doubt she had so much more to offer the world.'];
 const term=q.stem.match(/underlined (?:word|verb|phrase)[^\n'‘"]*['‘"]([^'’"]+)['’"]/i)?.[1];
 if(term)q.underlined=[term];
 if(i===16&&j===55)q.underlined=['the control group'];
}
list.push({id,name,session,group,src});
fs.writeFileSync('dist/sets/'+id+'.json',JSON.stringify({questions:qs,pages:pages.map((_,i)=>({label:'Sayfa '+(i+1)}))}));
}
fs.writeFileSync('dist/catalog.js','export const exams='+JSON.stringify(list,null,2)+';\n');
