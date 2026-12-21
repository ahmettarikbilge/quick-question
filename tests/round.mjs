import assert from 'node:assert/strict';
import fs from 'node:fs';
import {exams} from '../dist/catalog.js';
import {activate,answerAt,fresh,marked,toggleStar,mergeRound,reviewGroups,scoreRound,splitStem} from '../dist/round.js';

const sample='21 - 25. sorularda, parçada boş bırakılan yerlere uygun düşen sözcük ya da ifadeyibulunuz. Water is essential.';
assert.deepEqual(splitStem(sample),{instruction:'21–25. sorularda, parçada boş bırakılan yerlere uygun düşen sözcük ya da ifadeyi bulunuz.',text:'Water is essential.'});
for(const stem of ['Normal question','5-6= ?','1–5. soruları cevaplayınız.'])assert.deepEqual(splitStem(stem),{instruction:'',text:stem});
for(const {id,partial} of exams){
  if(partial)continue;
  const {questions}=JSON.parse(fs.readFileSync('dist/sets/'+id+'.json'));
  for(const {stem} of questions){
    const {text,instruction}=splitStem(stem);
    assert(instruction && text && stem.endsWith(text));
  }
}
const questions=Array.from({length:100},()=>({answer:'A',options:[...'ABCDE'].map(id=>({id}))}));
const start=n=>fresh(Array.from({length:n},(_,i)=>i));
for(const [length,rights] of [[10,0],[20,1],[80,4],[100,5]])assert.equal(scoreRound(start(length),questions).cut,rights);
const game=start(100);
const score=()=>scoreRound(game,questions),answer=id=>answerAt(game,questions[game.index],id);
assert(!activate(game,questions,'double'));
for(let i=0;i<15;i++){
  game.index=i;
  if(i<5){
    assert(activate(game,questions,'cut'));
    assert(!activate(game,questions,'cut'));
    const hidden=game.boosts[i].hidden;
    assert.equal(new Set(hidden).size,2);
    assert(!hidden.includes('A'));
    assert.equal(answer(hidden[0]),'blocked');
  }else assert(!activate(game,questions,'cut'));
  assert.equal(answer('A'),'done');
  assert.equal(answer('A'),'blocked');
  assert.equal(score().double,Math.floor((i+1)/5));
  assert.equal(score().award,(i+1)%5===0);
}
game.index=15;
assert(activate(game,questions,'double'));
assert.equal(answer('B'),'second');
assert.equal(answer('B'),'blocked');
assert.equal(score().streak,15);
assert.equal(score().double,2);
const restored=JSON.parse(JSON.stringify(game));
assert.equal(answerAt(restored,questions[15],'A'),'done');
assert.equal(scoreRound(restored,questions).streak,16);
assert.equal(answer('C'),'done');
assert.equal(score().streak,0);
toggleStar(game,4);
const other=structuredClone(game);
toggleStar(other,1);
assert(marked(mergeRound(game,other),1));
toggleStar(game,1);toggleStar(game,1);
assert(!marked(mergeRound(game,other),1));
game.visited=[...Array(19).keys()];
game.index=18;
const groups=reviewGroups(game,questions);
assert.deepEqual(groups.starred,[4]);
assert.deepEqual(groups.wrong,[15]);
assert.deepEqual(groups.blank,[16,17]);
assert.equal(groups.blank[0],16);
assert(!activate(start(80),[{...questions[0],answer:null}],'cut'));
assert(!activate(start(80),[{...questions[0],options:questions[0].options.slice(0,3)}],'cut'));
console.log('Yönergeler, jokerler, yıldızlar ve tekrar grupları doğrulandı.');
