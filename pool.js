// Ranges refer to the original numbered questions in the bundled English booklets.
export const categories=['Kelime','Çeviri','Paragraf','Dil Bilgisi','Parçada Boşluk','Cümle Tamamlama','Paragraf Tamamlama','Anlam Bütünlüğü','Diyalog','Yakın Anlam'];
const blocks={
  YDS:[[6,0],[16,3],[26,4],[36,5],[42,1],[62,2],[67,8],[71,9],[75,6],[80,7]],
  YÖKDİL:[[6,0],[20,3],[30,4],[41,5],[53,1],[59,6],[65,7],[80,2]]
};
export function pool(exams){
  const groups=categories.map(()=>[]);
  for(const exam of exams){
    let number=1;
    for(const [end,type] of blocks[exam.group==='YDS'?'YDS':'YÖKDİL']){
      while(number<=end && number<=(exam.count??80))groups[type].push({exam,number:number++});
    }
  }
  return groups;
}
export function draw(items,count,seen){
  const unused=[],old=[];
  for(const item of items)(seen.has(item.exam.id+':'+item.number)?old:unused).push(item);
  function shuffle(a){
    for(let i=a.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  return [...shuffle(unused),...shuffle(old)].slice(0,count);
}
export async function assemble(items,load){
  const ids=[...new Set(items.map(item=>item.exam.id))];
  const data=new Map(await Promise.all(ids.map(async id=>[id,await load(id)])));
  return items.map(({exam,number},page)=>{
    const q=data.get(exam.id).questions[number-1];
    if(!q||Number(q.number)!==number||!q.answer)throw Error('missing question');
    return {...q,page,origin:exam.name,sourceId:exam.id+':'+number};
  });
}
