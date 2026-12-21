import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pool,draw,assemble,categories} from '../dist/pool.js';
import {exams} from '../dist/catalog.js';
import {splitStem} from '../dist/round.js';
const lists=pool(exams),all=lists.flat(),key=r=>r.exam.id+':'+r.number;
assert.equal(new Set(all.map(key)).size,2740);
assert.equal(all.length,2740);
assert(categories.every(s=>s.split(' ').length<=2));
assert.equal(lists[0].length,210);
const first=draw(lists[0],80,new Set()),seen=new Set(first.map(key));
assert(draw(lists[0],80,seen).every(item=>!seen.has(key(item))));
const read=id=>JSON.parse(fs.readFileSync('dist/sets/'+id+'.json'));
const checks=[/sözcük|word/i,/Türkçe|translation/i,/göre cevaplayınız|Answer these questions/i,/sözcük|word/i,/parçada|spaces in the passage/i,/tamamlayan|complete the given/i,/getirilebilecek|missing part/i,/bozan|irrelevant/i,/konuşma|dialogue/i,/en yakın|rephrased/i];
for(const [i,items] of lists.entries()){
 const qs=await assemble(items.filter(x=>!x.exam.partial),read);
 for(const q of qs)assert.match(splitStem(q.stem).instruction,checks[i]);
 console.log(categories[i],items.length);
}
