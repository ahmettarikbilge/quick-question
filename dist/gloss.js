import {variants} from './tutor.js';
// Exam vocabulary. These are study glosses, not CEFR classifications.
const rows=`inception|beginning|başlangıç
mindset|attitude|zihniyet
entanglement|complication|karmaşıklık
indication|sign|belirti
prevention|avoidance|önleme
classification|categorization|sınıflandırma
assurance|guarantee|güvence
substitution|replacement|yerine koyma
stagnation|inactivity|durgunluk
consistency|stability|tutarlılık
variable|changeable|değişken
accessible|available|erişilebilir
debatable|questionable|tartışılabilir
comprehensive|wide-ranging|kapsamlı
superficial|shallow|yüzeysel
faithfully|loyally|sadakatle
thoroughly|completely|tamamen
accidentally|unintentionally|kazara
ambiguously|unclearly|belirsiz biçimde
vaguely|indistinctly|muğlak biçimde
restrain|restrict|kısıtlamak
perceive|recognize|algılamak
necessitate|require|gerektirmek
prioritise|give priority to|öncelik vermek
constitute|form|oluşturmak
go against|oppose|karşı çıkmak
hand in|submit|teslim etmek
break down|stop working|bozulmak
pick up|collect|alıp götürmek
run into|encounter|karşılaşmak
severe|intense|şiddetli
drought|dry spell|kuraklık
reliable|dependable|güvenilir
evidence|proof|kanıt
adaptable|flexible|uyum sağlayabilen
shortfall|deficit|eksiklik
dissemination|spread|yayılma
exemption|exception|muafiyet
suffering|distress|acı
consequence|outcome|sonuç
determination|resolve|kararlılık
frequency|rate of occurrence|sıklık
resemblance|similarity|benzerlik
adjustment|adaptation|uyum sağlama
deterrent|discouragement|caydırıcı etken
submission|surrender|boyun eğme
adherence|compliance|bağlılık
deteriorate|worsen|kötüleşmek
attain|achieve|elde etmek
negligible|insignificant|önemsiz
substantial|considerable|kayda değer
subsequent|following|sonraki
inevitable|unavoidable|kaçınılmaz
compelling|convincing|ikna edici
convey|communicate|iletmek
coherent|consistent|tutarlı
ambiguous|unclear|muğlak
undermine|weaken|zayıflatmak
mitigate|alleviate|hafifletmek
exacerbate|worsen|kötüleştirmek
scrutinize|examine closely|ayrıntılı incelemek
plausible|believable|akla yatkın
prevalent|widespread|yaygın
profound|deep|derin
eliminate|remove|ortadan kaldırmak
facilitate|make easier|kolaylaştırmak
imply|suggest|ima etmek
infer|deduce|çıkarım yapmak
obtain|acquire|elde etmek
retain|keep|korumak
demonstrate|show|göstermek
contribute to|help bring about|katkıda bulunmak
account for|explain|açıklamak
give up|quit|vazgeçmek
put off|postpone|ertelemek
carry out|conduct|gerçekleştirmek
lead to|result in|yol açmak
bring about|cause|neden olmak
deal with|handle|ele almak
point out|highlight|dikkat çekmek
look after|care for|ilgilenmek
make up for|compensate for|telafi etmek
put up with|tolerate|katlanmak
take into account|consider|hesaba katmak
give rise to|cause|yol açmak
come up with|devise|bulmak, geliştirmek
in spite of|despite|rağmen
due to|because of|nedeniyle
dispose of|get rid of|elden çıkarmak
turn down|reject|reddetmek
hand over|transfer|devretmek
look for|seek|aramak
figure out|understand|çözmek
cope with|manage|başa çıkmak
rule out|exclude|olasılık dışı bırakmak`;
export const core=new Map(rows.split('\n').map(row=>{const [word,...pair]=row.split('|');return [word,pair]}));
let lexicon;
export function annotated(text){
  const m=text.match(/^([a-z][a-z' -]{0,48})\s*:\s*([a-z][a-z' ,/-]{0,50})\s*:\s*([^:\n]{1,70})$/i);
  return m && m.slice(1).map(x=>x.trim());
}
export function keys(word){
  const [head,...rest]=word.toLowerCase().split(/\s+/);
  return variants(head).flatMap(v=>[v,v.replace(/ize$/,'ise'),v.replace(/ise$/,'ize')]).map(v=>[v,...rest].join(' '));
}
export async function pairFor(word){
  const forms=keys(word);
  for(const key of forms)if(core.has(key))return core.get(key);
  lexicon??=fetch('./vendor/synonyms.json').then(r=>r.json()).catch(()=>{lexicon=null;return {}});
  const data=await lexicon;
  for(const key of forms)if(Object.hasOwn(data,key))return data[key];
  return [];
}
