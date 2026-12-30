// Every reroll consumes one slot. Previously seen names never return during
// this choice. Scores are frozen until the player changes the public context.
const hexPlan=(()=>{
  const EPS=1e-9;
  function solve(scores,free,pool,protect=true){
    const base=Math.max(...scores);
    const counts=new Map();
    for(const value of pool)counts.set(value,(counts.get(value)||0)+1);
    const terminal=value=>({expected:value,better:Number(value>base),worse:Number(value<base),next:null});
    // Exchanging two unused slots changes neither the unseen population nor
    // the next draw. Removing the lowest first keeps the stronger fallbacks
    // and all later decisions available. A drawn slot is locked for the round.
    // Thus only the final unlocked maximum can require a trade-off.
    function step(locked,open,left){
      const now=Math.max(locked,open.at(-1)?.value??-1);
      if(!left||!open.length)return terminal(now);
      const fallback=Math.max(locked,open.length>1?open.at(-1).value:-1);
      if(protect&&fallback<now)return terminal(now);
      const keep=open.slice(1);
      const result={expected:0,better:0,worse:0,next:open[0].slot};
      for(const [v,n] of counts){
        if(!n)continue;
        counts.set(v,n-1);
        const child=step(Math.max(locked,v),keep,left-1);
        counts.set(v,n);
        result.expected+=n*child.expected/left;
        result.better+=n*child.better/left;
        result.worse+=n*child.worse/left;
      }
      return result.expected>now+EPS?result:terminal(now);
    }
    const open=free.map(slot=>({slot,value:scores[slot]}))
      .sort((a,b)=>a.value-b.value||b.slot-a.slot);
    const locked=Math.max(-1,...scores.filter((_,i)=>!free.includes(i)));
    const result=step(locked,open,pool.length);
    // Single-click comparison, with no further draws. The other two slots
    // remain selectable, even if both have already been rerolled.
    const options=scores.map((_,i)=>{
      if(!free.includes(i)||!pool.length)return null;
      const backup=Math.max(...scores.filter((_,j)=>i!==j));
      const outcomes=pool.map(v=>Math.max(v,backup));
      return {backup,expected:outcomes.reduce((a,b)=>a+b,0)/pool.length,
        better:outcomes.filter(v=>v>base).length/pool.length,
        worse:outcomes.filter(v=>v<base).length/pool.length};
    });
    const best=scores.findIndex((v,i)=>v===base&&!free.includes(i));
    return {...result,best:best<0?scores.indexOf(base):best,base,options};
  }
  function analyze(s,protect=true){
    const names=lab.offers(s);
    if(names.length!==3||!rounds.pending(s))throw Error("请先录入本轮三项强化");
    const available=rounds.refreshPool(s);
    const free=names.map((_,i)=>i).filter(i=>rounds.canRefresh(s,i));
    // Never pass the future shop or the reroll stream into a sampling routine.
    // Score the whole eligible population once. No hypothetical prize is drawn.
    const all=names.concat(free.length?available:[]);
    const values=valuation.evaluate(s,all).map((r,i)=>({...r,name:all[i]}));
    const cards=values.slice(0,3),pool=values.slice(3).sort((a,b)=>b.score-a.score);
    const plan=solve(cards.map(c=>c.score),free,pool.map(c=>c.score),protect);
    return {...plan,cards,pool,free,protect,history:rounds.refreshHistory(s)};
  }
  return {solve,analyze};
})();
