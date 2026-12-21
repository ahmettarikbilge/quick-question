// Local retrieval with TF-IDF and cosine similarity. Only curated teaching
// points can be returned. Neither the answer key nor the student's pick is input.
const tokens=text=>text.toLowerCase().replaceAll('i̇','i').replaceAll('ı','i')
  .match(/[\p{L}]+|[√%°=∠]|(?:[-_]{3,})/gu)||[];
const stop=new Set(tokens('of the an a in to be is was for with have had i it this does do are and bu bir ve ne nedir göre hangi hangisi soruda soru kaç kaçı kaçtır aşağıdaki aşağıdakilerden buna verilen'));
const terms=s=>tokens(s).filter(t=>!stop.has(t));
function fit(samples){
  const df=new Map();
  const rows=samples.map(([id,example])=>{
    const features=new Set(terms(example));
    for(const t of features)df.set(t,(df.get(t)||0)+1);
    return {id,features};
  });
  const weight=t=>(1+Math.log((rows.length+1)/(df.get(t)+1)))**2;
  const norm=xs=>Math.sqrt([...xs].reduce((n,t)=>n+weight(t),0));
  for(const row of rows)row.size=norm(row.features);
  return text=>{
    const query=new Set(terms(text).filter(t=>df.has(t))),size=norm(query);
    if(!size)return [];
    const best=new Map();
    for(const row of rows){
      const evidence=[...query].filter(t=>row.features.has(t));
      if(!evidence.length)continue;
      const score=norm(evidence)**2/(size*row.size);
      if(score>(best.get(row.id)?.score||0))best.set(row.id,{id:row.id,evidence,score});
    }
    return [...best.values()].sort((a,b)=>b.score-a.score);
  };
}

const lessons=[
  ['Yakın anlam','closest in meaning synonym closest equivalent|which word could replace best replaces similar meaning phrase|eş anlamlı yakın anlam karşılayan',
    'Sorulan sözcüğün hangi kelimeyi nitelediğini ya da hangi eylemi anlattığını bul. Önce bu ilişkiyi kendi sözlerinle tarif et.',
    'Her seçeneği özgün cümlede aynı yere koy. Anlamın yönü, şiddeti ve cümledeki görev birlikte korunuyor mu?'],
  ['Karşıt anlam','opposite meaning antonym contrary|zıt anlam karşıt anlamlı',
    'Önce sözcüğün cümlede hangi özelliği anlattığını belirle.',
    'Bu özelliği bir ölçek gibi düşün. Ölçeğin diğer ucunu anlatan sözcükle sadece farklı bir özellik anlatan sözcüğü ayır.'],
  ['Bağlam','refer refers refers to stand for|what does mean in this sentence context phrase|altı çizili sözle anlatılmak kastedilen',
    'İfadenin geçtiği cümledeki eylemi ve çevresindeki isimleri bul. Bunlar nasıl bir ortam tarif ediyor?',
    'Seçeneklerdeki anlamları cümleye sırayla yerleştir. Ortamla ve eylemle çelişen anlamları ele.'],
  ['Paragraf','main idea author purpose according passage inference inferred paragraph|parçanın yazarı söylenebilir parçada ana düşünce yazar paragraf anlatılmak|metnin başlığı vurgulanmaktadır',
    'Yazarın iddiasını ve bu iddiayı desteklemek için verdiği örneği ayır. Metni tek cümlede özetle.',
    'Her seçenek için metinde dayanak ara. Örneği genelleştiren ya da metne yeni bilgi ekleyen ifadeleri kontrol et.'],
  ['Anlam bütünlüğü','anlam bütünlüğünü bozan bozduğunu bozmaktadır cümlelerinden|irrelevant sentence disrupts coherence',
    'Her cümlenin yanına bir anahtar kelime yaz. Konu aynı kalsa bile anlatımın amacı değişiyor mu?',
    'Bir cümleyi geçici olarak çıkarıp iki komşu cümleyi art arda oku. Bağlantı kendiliğinden kuruluyor mu?'],
  ['Sıralama','baştan sıralandığında sıralama numaralanmış kurallı sözler|sentence order arrange sentences sequence',
    'Tek başına başlayabilen parçayı ve yargıyı tamamlayan yüklemi ayrı ayrı bul.',
    'Zamirleri işaret ettikleri isimle, bağlaçları bağladıkları ifadeyle eşleştir. Önce küçük gruplar kur.'],
  ['Boşluk doldurma','complete blanks blank fill sentence completion|boşluğa boşluklara tamamlayan boşluğu|---- ____',
    'Seçeneklere bakmadan önce boşluğun iki yanını oku. Buraya bir eylem mi, özellik mi, bağlaç mı gelmeli?',
    'Tahminini cümlenin tamamında dene. İki boşluk varsa aynı seçeneğin her iki bölüme de uyduğunu kontrol et.'],
  ['Dik üçgen','hipotenüsü hipotenüs pisagor hypotenuse pythagorean',
    'Dik açının karşısındaki kenarı bul. Ölçüsü verilen kenarların dik açıyla ilişkisini kontrol et.',
    'Pisagor bağıntısını kur. Uzunluk arıyorsan en son bulduğun değerin bir uzunluk mu, uzunluğun karesi mi olduğunu kontrol et.'],
  ['Açılar','iç açısı açıları açının açı derecedir ° ∠|angle degrees triangle angles',
    'Şeklin iç ve dış açılarını ayır. Bilinen açıları aynı şekil üzerinde işaretle.',
    'Üçgenin iç açıları toplamını kullan. Dış açı verilmişse önce komşu iç açıyla ilişkisini kur.'],
  ['Alan','üçgeninin alanı boyalı birimkaredir taban yükseklik alan|triangle area height base shaded',
    'Boyalı bölgenin tabanını seç ve o tabana dik olan yüksekliği düşün.',
    'Üçgenin alanını taban ile yüksekliğin çarpımının yarısı olarak yaz. Aynı yüksekliği paylaşan üçgenlerde taban oranlarını karşılaştır.'],
  ['Fonksiyon','fonksiyonu fonksiyon fonksiyonda tanımlı function functionnotation',
    'Fonksiyonun parantez içindeki girdisini ve ürettiği sonucu ayır.',
    'İstenen her girdi için parantez içini o değere eşitle. Bulduğun değişkeni sonuç ifadesinde kullan.'],
  ['Köklü ifade','√ köklü kök karekök radicals',
    'Köklerin içinde ortak çarpan olup olmadığına bak. Pay ve paydayı ayrı ayrı düzenle.',
    'Çarpımı açmadan önce eşlenik çarpanlar aramayı dene. Sadeleştirirken yalnızca ortak çarpanları götür.'],
  ['Üslü ifade','üssü üs üslü kuvvetleri powers exponential exponent powernotation',
    'Aynı tabanlı kuvvetleri belirle. Üsler arasındaki farkı incele.',
    'En küçük üslü terimi ortak çarpan olarak dışarı al. Kalan ifadeyi sadeleştirdikten sonra tabanları eşitle.'],
  ['Yaş problemi','yaşındayım yaşında doğum yıllarının yaşı yaşındaydım yılındaki|years old ages born',
    'Kişiler için birer satır, geçmiş ve bugün için birer sütun aç. Verileri doğru zamana yaz.',
    'İki kişinin yaş farkı değişmez. Ortalamayı toplama çevirip tablodaki yaş ilişkisiyle birleştir.'],
  ['Yüzde','% yüzde indirim artış zam percent discount percentage',
    'Her değişimin hangi başlangıç miktarına uygulandığını bul.',
    'Artış ve azalışları ayrı çarpanlarla yaz. Ardışık işlemlerde ikinci değişim ilk işlemden sonra kalan miktara uygulanır.'],
  ['Olasılık','olasılık olasılığı rastgele torbadan çekilen probability randomly',
    'Tüm olası sonuçları ve istenen koşulu ayrı ayrı yaz. Sonuçlar eş olasılıklı mı?',
    'Seçim tekrar ediliyorsa nesnenin geri konup konmadığını kontrol et. Bu, sonraki adımın örnek uzayını değiştirebilir.'],
  ['Denklem','= eşitliğini denklem denklemi denklemin equation solve',
    'Bilinmeyeni ve sabit terimleri ayır. Varsa parantezleri işaretlerine dikkat ederek aç.',
    'Eşitliği korumak için aynı işlemi iki tarafa uygula. Son adımda tahminini ilk ifadede kontrol et.'],
  ['Grafik okuma','grafiğe grafikte grafik tablodaki tablo chart graph table',
    'Önce eksen adlarını, birimleri ve ölçek aralıklarını incele.',
    'Sorudaki karşılaştırmanın fark mı, oran mı istediğini belirle. Gerekli değerleri aynı birime getir.']
];
const rankLesson=fit(lessons.flatMap(([title,examples],i)=>examples.split('|').map(row=>[i,row])));
const negative=['Olumsuz soru','','Önce soru kökündeki olumsuzluğu işaretle. Hangi koşulun sağlanmaması istendiğini kendi sözlerinle söyle.',
  'Her seçeneği aynı koşulla sınayıp yanına uyuyor veya uymuyor yaz. Sonra kökteki olumsuzluğu tekrar kontrol et.'];
const numeric=['Sayısal karşılaştırma','','Sorulan büyüklüğü ve birimini belirle. Verilenleri ve aradığını ayrı satırlara yaz.',
  'İşlem yapmadan önce sonucun büyüklüğünü tahmin et. Şıklardaki değerleri bu tahmin ve birimle karşılaştır.'];
const general=['Çözüm stratejisi','','Soru kökünü kendi sözlerinle bir kez daha kur. Hangi koşulun mutlaka sağlanması gerekiyor?',
  'Birbirine en yakın iki seçeneğin ayrıldığı noktayı bul. Soruda bu farkı sınayacak bir ayrıntı ara.'];
export function hints(stem,options,hasFigure=false){
  const texts=options.map(s=>s.trim());
  const numbers=texts.length>1 && texts.every(t=>/^[-+−]?\d[\d.,%°/ ]*$/.test(t));
  const short=texts.length>1 && texts.every(t=>/^[a-z'-]+$/i.test(t));
  let prompt=stem.length>720 ? stem.slice(0,200)+' '+stem.slice(-520):stem;
  if(/[⁰¹²³⁴⁵⁶⁷⁸⁹ˣ^]/u.test(stem))prompt+=' powernotation';
  if(/\bf\s*\(/i.test(stem))prompt+=' functionnotation';
  const ranked=rankLesson(prompt);
  const best=ranked[0];
  let lesson=best?.score>.27?lessons[best.id]:numbers?numeric:general;
  if(lesson[0]==='Denklem' && prompt.includes('powernotation'))lesson=lessons.find(l=>l[0]==='Üslü ifade');
  if(/değildir|söylenemez|çıkarılamaz|ulaşılamaz|olamaz|yanlıştır|\b(?:except|not true|not mentioned|cannot be inferred)\b/iu.test(stem.slice(-160)))lesson=negative;
  const [title,,first,second]=lesson;
  const step=short?'Her sözcüğü özgün cümlede dene.':numbers?'Bulduğun değeri sorudaki koşullarla kontrol et.':
    hasFigure?'Şekli büyüterek ölçüleri kontrol et.':'Her seçeneği aynı ölçüte göre değerlendir.';
  let focus='';
  if(title==='Yakın anlam' && short){
    if(/\bdespite\b/i.test(stem))focus='“Despite” iki durum arasında karşıtlık kuruyor. Beklentinin tersine gerçekleşen olayı bul. ';
    else if(/\bbefore\b/i.test(stem))focus='“Before” ile ayrılan olaylardan hangisinin önce gerçekleşmesi gerektiğini düşün. ';
  }
  return {title,first:focus||first,second:second+(lesson===general?' '+step:'')};
}

// Word-sense examples are kept apart from quiz content. Prefer nearby evidence
// to distant words, especially when a sentence contains two uses of one term.
const readings={
  bank:[
    ['river lake stream creek water shore flood fishing riverside canal pond','kıyı, nehir kenarı','Bir suyun kenarındaki kara kısmını anlatıyor.'],
    ['loan loans account cash deposit withdrew withdraw finance financial mortgage credit savings money','banka','Para işlemlerinin yapıldığı kurumdan söz ediliyor.']],
  light:[
    ['heavy bag travel suitcase luggage carry weight backpack weighed meal','hafif','Burada ağırlığın ya da yükün az olması öne çıkıyor.'],
    ['lamp dark room sunlight window bright bulb switched rays shines red green traffic','ışık','Bir ışık kaynağı ya da aydınlıktan söz ediliyor.'],
    ['blue greenish pink shade colour color brown gray grey','açık renkli','Bir rengin tonunu belirtiyor.']],
  plant:[
    ['factory power nuclear manufacturing industrial processing production electricity coal','tesis, fabrika','Bir üretim yerini anlatıyor.'],
    ['leaves watering soil garden grows roots root flower pot seed sunlight','bitki','Canlı bir bitkinin büyümesi veya bakımından söz ediliyor.']],
  severe:[['drought pain storm weather damage illness injury injuries crisis shortage cold stress flood headache','şiddetli, ağır','Olumsuz bir durumun ne kadar güçlü olduğunu belirtiyor.'],
    ['punishment penalty teacher discipline judge strict rules','sert, katı','Bir kişi ya da yaptırımın ne kadar katı olduğunu anlatıyor.']],
  drought:[['severe farmers crops rain rainfall dry climate water fields prolonged','kuraklık','Yağışın uzun süre yetersiz kalmasını anlatıyor.']],
  reliable:[['source sources data results information evidence study research witness method','güvenilir','Bilginin veya kaynağın güven vermesi gerektiğini belirtiyor.']],
  evidence:[['reliable need researchers research data found conclusion proof study trial scientific','kanıt, bulgu','Bir iddiayı destekleyen veya değerlendirmeyi sağlayan bilgiyi anlatıyor.']],
  draw:[['conclusion conclusions inference inferences','sonuca varmak','Bilgilerden hareketle bir çıkarım yapmayı anlatıyor.'],
    ['pencil picture sketch paper diagram map paint','çizmek','Bir nesneyi veya biçimi çizgilerle göstermeyi anlatıyor.'],
    ['attention crowd audiences visitors interest','çekmek','İlginin ya da insanların bir yere yönelmesini anlatıyor.']],
  significant:[['change changes increase difference decrease impact effect progress growth role','önemli, kayda değer','Bir etkinin veya değişimin dikkate değer olduğunu belirtiyor.']],
  address:[['problem issue problems challenge concerns challenges needs situation','ele almak','Bir sorunla ilgilenmeyi veya çözüm aramayı anlatıyor.'],
    ['mail email street home postal shipping letter send','adres','Bir iletinin veya gönderinin ulaşacağı yeri anlatıyor.']],
  current:[['electric battery circuit voltage electrical wire','elektrik akımı','Elektrik yüklerinin hareketinden söz ediliyor.'],
    ['river water sea ocean tide wave swim','akıntı','Suyun belirli bir yönde hareketini anlatıyor.'],
    ['situation events president policy system present conditions level version','mevcut, güncel','Şu anki durumu işaret ediyor.']],
  charge:[['phone battery electric cable laptop charger device','şarj etmek, şarj','Bir cihazın enerji depolamasıyla ilgili.'],
    ['cost service admission fee hotel extra pay price','ücret, ücret almak','Bir hizmetin bedelinden söz ediliyor.'],
    ['police accused evidence trial court crime criminal theft','suçlama, suçlamak','Hukuki bir iddiadan söz ediliyor.']],
  run:[['business firm company team organization shop store department','yönetmek, işletmek','Bir işin yürütülmesini anlatıyor.'],
    ['race miles marathon every morning park fast track','koşmak','Fiziksel bir hareketten söz ediliyor.'],
    ['program code software test tests computer application experiment','çalıştırmak, yürütmek','Bir süreci başlatıp sürdürmeyi anlatıyor.']],
  book:[['read pages reading library author chapter novel published wrote','kitap','Okunan veya yazılan bir eserden söz ediliyor.'],
    ['room ticket flight tickets hotel table seats reservation advance','rezervasyon yapmak, ayırtmak','Önceden yer ayırmayı anlatıyor.']],
  right:[['turn hand side left direction corner straight','sağ','Konum ya da yön belirtiyor.'],
    ['answer wrong correct decision choice solution time','doğru, uygun','Bir kararın ya da seçimin uygunluğunu belirtiyor.'],
    ['vote freedom human legal law protect','hak','Yasal veya toplumsal bir yetkiyi anlatıyor.']],
  bark:[['tree trunk branch wood oak trees','ağaç kabuğu','Ağacın dış katmanından söz ediliyor.'],
    ['dog dogs puppy loud sound loudly','havlama, havlamak','Bir hayvanın çıkardığı sesi anlatıyor.']],
  match:[['football team tennis score game players won lost final','maç, karşılaşma','Bir spor karşılaşması anlatılıyor.'],
    ['fire candle flame lit struck','kibrit','Ateş yakmak için kullanılan bir nesneyi anlatıyor.']],
  mean:[['average numbers values arithmetic data calculate','ortalama','Bir sayı grubunun merkezini belirten istatistik terimi.'],
    ['word phrase expression context sentence','anlamına gelmek','Bir ifadenin ne anlattığını sorguluyor.']],
  issue:[['solve problem discuss controversial social political important address','konu, sorun','Üzerinde durulan bir konuyu ifade ediyor.'],
    ['magazine journal article latest edition newspaper','sayı, baskı','Süreli bir yayının belirli bir baskısını anlatıyor.']],
  interest:[['rate loan pay savings rates mortgage debt earned','faiz','Para kullanımının getirisi veya bedeli anlatılıyor.'],
    ['show showed topic subject keen attracted lost research','ilgi','Bir şeye yönelen merak veya isteği anlatıyor.']],
  fair:[['decision judge treatment rules equal price chance share vote','adil, makul','Hakkaniyet ya da uygunluk anlatılıyor.'],
    ['science trade visitors exhibition school stalls career','fuar, sergi','Etkinlik veya sergiden söz ediliyor.']],
  fine:[['pay speeding parking penalty paid ticket police','para cezası','Bir kural ihlalinin maddi karşılığını anlatıyor.'],
    ['feel feeling doing everything looks','iyi, yolunda','Bir durumun iyi olduğunu anlatıyor.']],
  case:[['court legal lawyer trial judge','dava','Yargı sürecindeki bir uyuşmazlığı anlatıyor.'],
    ['disease reported patient medical hospital infection confirmed','vaka','Belirli bir hastalık örneğini anlatıyor.']],
  despite:[['severe managed success difficulties rain problems illness weather drought','-e rağmen','Beklenen sonuçla gerçekleşen durum arasında karşıtlık kuruyor.']]
};
const models=new Map(Object.entries(readings).map(([word,samples])=>[word,fit(samples.map(([text],i)=>[i,text]))]));
const irregular={ran:'run',drew:'draw',drawn:'draw',took:'take',taken:'take',gave:'give',given:'give',led:'lead',caught:'catch',made:'make',went:'go',bought:'buy',better:'good',children:'child',grew:'grow',grown:'grow',feet:'foot',found:'find',paid:'pay',built:'build'};
export function variants(word){
  const roots=[word];
  if(Object.hasOwn(irregular,word))roots.push(irregular[word]);
  if(word.length>3)roots.push(word.replace(/'s$/,''),word.replace(/ies$/,'y'),word.replace(/s$/,''),word.replace(/es$/,''));
  if(/(ed|ing)$/.test(word)){
    const root=word.replace(/(ed|ing)$/,'');
    roots.push(root,root+'e',root.replace(/(.)\1$/,'$1'),root.replace(/i$/,'y'));
  }
  return [...new Set(roots)];
}
const roleNames={j:'sıfat',v:'fiil',n:'isim',r:'zarf',c:'bağlaç',p:'edat'};
const roleHints={j:'Bir ismin nasıl olduğunu anlatır.',v:'Bir eylem veya durum bildirir.',n:'Bir varlığı, kavramı veya durumu adlandırır.',r:'Bir eylemin ya da özelliğin nasıl veya ne ölçüde gerçekleştiğini belirtir.',c:'İki ifade arasında bağlantı kurar.',p:'Sözcükler arasında ilişki kurar.'};

export function explainWord(word,context,offset,phrases,roles,gloss){
  const sentence=context.toLowerCase().replaceAll('’',"'");
  const start=sentence.slice(offset,offset+word.length)===word?offset:sentence.indexOf(word);
  if(start<0)return null;
  const words=[...sentence.matchAll(/[a-z]+(?:['-][a-z]+)*/g)];
  const idx=words.findIndex(w=>w.index===start);
  if(idx<0)return null;
  const count=word.split(/\s+/).length;
  // Only match expressions containing the selected occurrence.
  for(let length=5;length>=2;length--){
    for(let from=Math.max(0,idx+count-length);from<=idx && from+length<=words.length;from++){
      const span=words.slice(from,from+length);
      const literal=sentence.slice(span[0].index,span.at(-1).index+span.at(-1)[0].length);
      if(!/^[a-z' -]+$/.test(literal))continue;
      for(const first of variants(span[0][0])){
        const key=[first,...span.slice(1).map(m=>m[0])].join(' ');
        if(count===1 && ['river bank','severe drought','reliable evidence'].includes(key))continue;
        if(phrases.has(key))return {meaning:phrases.get(key),why:'“'+literal+'” birlikte kullanılan bir ifade. Anlamı bu sözcük grubuyla düşün.',phrase:literal};
      }
    }
  }
  if(count>1)return null;
  const roots=variants(word),base=roots.find(r=>models.has(r));
  if(base){
    const near=words.map((m,i)=>({token:m[0],distance:Math.abs(i-idx)}))
      .filter(x=>x.distance && x.distance<=9).sort((a,b)=>a.distance-b.distance);
    const cues=near.map(x=>x.token);
    const hits=models.get(base)(cues.join(' '));
    for(const hit of hits)hit.score/=Math.sqrt(near.find(x=>hit.evidence.includes(x.token))?.distance||1);
    hits.sort((a,b)=>b.score-a.score);
    if(hits.length>1 && hits[0].score<hits[1].score*1.3)return null;
    if(hits.length){
      const [,meaning,why]=readings[base][hits[0].id];
      const cue=hits[0].evidence.slice(0,2).join('”, “');
      return {meaning,why:'“'+cue+'” bu anlamı destekliyor. '+why};
    }
  }
  const lemma=roots.find(v=>Object.hasOwn(roles,v));
  if(!lemma || !gloss)return null;
  const entry=roles[lemma],prev=words[idx-1]?.[0],next=words[idx+1]?.[0];
  const single=typeof entry==='string';
  let pos=single?entry:null,why='';
  if(!single){
    if(/^(?:to|can|should|could|might|must|will|would|may)$/.test(prev) && entry.v){
      pos='v';why='Önündeki “'+prev+'” burada fiil kullanımını destekliyor.';
    }else if(/^(?:a|an|the|his|her|my|this|our|their|your|its)$/.test(prev) && entry.n && !entry.j){
      pos='n';why='Önündeki “'+prev+'” bir isim grubuna işaret ediyor.';
    }else if(entry.j && next && Object.hasOwn(roles,next) && roles[next]==='n'){
      pos='j';why='Ardından gelen “'+next+'” ismini niteliyor olabilir.';
    }
  }
  if(!pos)return null;
  const meaning=single?gloss.split(', ')[0]:entry[pos];
  const note=lemma===word?'':'Kökü “'+lemma+'”. ';
  return {meaning,why:note+'Olası görev · '+roleNames[pos]+'. '+(why||roleHints[pos]),tentative:true};
}
