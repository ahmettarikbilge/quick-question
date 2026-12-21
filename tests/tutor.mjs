import assert from 'node:assert/strict';
import {hints,explainWord} from '../dist/tutor.js';
const sample=['Bir','İki','Üç'];
for(const [stem,topic] of [
 ['3ˣ⁺¹ + 4 · 3ˣ⁻¹ = 39 eşitliğini sağlayan x gerçel sayısı kaçtır?','Üslü ifade'],
 ['Numaralanmış cümlelerden hangisinin parçanın anlam bütünlüğünü bozduğunu bulunuz.'+' Uzun ifade.'.repeat(120),'Anlam bütünlüğü'],
 ['Bir üçgenin iki iç açısı verildiğinde üçüncü açı kaç derecedir?','Açılar'],
 ['Which word could replace the underlined word?','Yakın anlam'],
 ['Aşağıdakilerden hangisi söylenemez?','Olumsuz soru'],
 ['What does the word refer to in this sentence?','Bağlam'],
 ['Şekildeki dik üçgenin hipotenüsü kaç cm’dir?','Dik üçgen']
]){
  const h=hints(stem,sample);
  assert.equal(h.title,topic,stem);
  assert.notEqual(h.first,h.second);
  assert.deepEqual(hints(stem,sample.slice().reverse()),h);
  assert(!/doğru cevap|[A-E] şıkkı|[A-E]\)/i.test(h.first+h.second));
}
const sense=(word,context)=>explainWord(word,context,context.indexOf(word),new Map(),{},'');
assert.match(sense('bank','We sat on the river bank.').meaning,/kıyı/);
assert.equal(sense('bank','She went to the bank for a loan.').meaning,'banka');
assert.equal(sense('bank','The bank is here.'),null);
assert.equal(sense('light','This is a light suitcase.').meaning,'hafif');
assert.equal(sense('light','The bright light filled the room.').meaning,'ışık');
assert.equal(sense('ran','They ran a company.').meaning,'yönetmek, işletmek');
assert.equal(explainWord('up','She gave up.',9,new Map([['give up','vazgeçmek']]),{},'').meaning,'vazgeçmek');
console.log('İpucu ve bağlam testleri geçti.');
