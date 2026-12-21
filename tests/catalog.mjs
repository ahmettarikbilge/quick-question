import {exams} from '../dist/catalog.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
assert.equal(new Set(exams.map(e=>e.id)).size,35);
assert.equal(exams.filter(e=>['Sosyal','YDS'].includes(e.group)).length,25);
for(const {id,count} of exams){
 const {questions,pages}=JSON.parse(fs.readFileSync('dist/sets/'+id+'.json'));
 assert.equal(questions.length,count??80);
 for(const [j,q] of questions.entries()){
   assert.equal(+q.number,j+1);
   assert(q.stem && pages[q.page] && /^[A-E]$/.test(q.answer));
   assert.equal(q.options.map(o=>o.text&&o.id).join(''),'ABCDE');
 }
}
console.log('35 set · 2740 soru ve cevap doğrulandı');
