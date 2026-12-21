// Keep the original stem intact for editing and word lookup.
export function splitStem(stem){
  const match=stem.match(/^\s*((?:questions?\s*)?\d{1,3}\.?\s*[-–—]\s*\d{1,3}\.?\s*(?::\s*)?(?:soru\p{L}*|for these questions|answer these questions|questions?\b)[^.?!]{1,350}[.?!])\s*/iu);
  if(!match||!stem.slice(match[0].length).trim())return {instruction:'',text:stem};
  return {instruction:match[1].replace(/\s+/g,' ').replace(/ifadeyibulunuz/giu,'ifadeyi bulunuz')
    .replace(/^(\d+)\.?\s*[-–—]\s*(\d+)/,'$1–$2'),text:stem.slice(match[0].length).trim()};
}
export const marked=(round,id)=>round?.stars?.[id]?.on===true;
export function toggleStar(round,id){
  round.stars??={};
  round.stars[id]={on:!marked(round,id),time:Date.now()};
}
export function fresh(order,stars={}){
  return {run:crypto.randomUUID(),order,index:0,picks:[],sequence:[],visited:[0],stars,boosts:{}};
}
export function scoreRound(game,questions){
  const stats={xp:0,streak:0,correct:0,wrong:[],unknown:0,bonus:0,earned:0,award:false};
  for(const pos of game.sequence){
    const pick=game.picks[pos],id=game.order[pos],answer=questions[id].answer;
    if(!pick)continue;
    if(!answer){stats.unknown++;continue;}
    if(answer!==pick){stats.wrong.push(id);stats.streak=0;continue;}
    stats.correct++;stats.streak++;
    const bonus=stats.streak%3===0?5:0;
    stats.xp+=10+bonus;
    if(pos===game.index)stats.bonus=bonus;
    if(stats.streak%5===0){
      stats.earned++;
      if(pos===game.index)stats.award=true;
    }
  }
  const used=Object.values(game.boosts||{});
  stats.cut=Math.max(0,Math.floor(game.order.length/20)-used.filter(b=>b.kind==='cut').length);
  stats.double=Math.max(0,stats.earned-used.filter(b=>b.kind==='double').length);
  return stats;
}
export function activate(game,questions,kind){
  const pos=game.index,q=questions[game.order[pos]];
  if(!q?.answer||!q.options.some(o=>o.id===q.answer)||game.picks[pos]||game.boosts?.[pos])return false;
  const stats=scoreRound(game,questions);
  if(!['cut','double'].includes(kind)||!stats[kind])return false;
  const hidden=[];
  if(kind==='cut'){
    const wrong=q.options.filter(o=>o.id!==q.answer);
    if(wrong.length<3)return false;
    while(hidden.length<2)hidden.push(wrong.splice(Math.floor(Math.random()*wrong.length),1)[0].id);
  }
  game.boosts??={};
  game.boosts[pos]={kind,hidden};
  return true;
}
export function answerAt(game,q,id){
  const pos=game.index,b=game.boosts?.[pos];
  if(game.picks[pos]||b?.hidden.includes(id)||!q.options.some(o=>o.id===id))return 'blocked';
  if(b?.kind==='double'&&!b.hidden.length && q.answer && id!==q.answer){
    b.hidden.push(id);return 'second';
  }
  game.picks[pos]=id;game.sequence.push(pos);return 'done';
}
export function reviewGroups(game,questions){
  return {
    starred:questions.flatMap((_,id)=>marked(game,id)?[id]:[]),
    wrong:game.order.filter((id,pos)=>game.picks[pos]&&questions[id].answer&&questions[id].answer!==game.picks[pos]),
    blank:game.order.filter((_,pos)=>game.visited.includes(pos)&&pos!==game.index&&!game.picks[pos])
  };
}
export function mergeRound(mine,other){
  const stars={...other.stars};
  for(const [id,s] of Object.entries(mine.stars||{}))if(!stars[id]||s.time>=stars[id].time)stars[id]=s;
  const picks=mine.order.map((_,i)=>mine.picks[i]||other.picks[i]||null);
  return {...mine,picks,stars,boosts:{...other.boosts,...mine.boosts},
    sequence:[...new Set([...other.sequence,...mine.sequence])].filter(i=>picks[i]),
    visited:[...new Set([...other.visited,...mine.visited])]};
}
