// Simultaneous PvP pairings. This module only describes the outcomes;
// the caller applies all HP changes and returns eliminated holdings at once.
const arena=(()=>{
  function pair(players,seed,index,live){
    // Enumerate the small matching space (105 pairings at eight alive).
    // Prefer fewer repeats, then prefer the least recent rematches.
    const history=players.map(p=>(p?.recent||[]).slice(-4));
    function cost(a,b){
      const list=history[a],i=list.lastIndexOf(b);
      return i<0?0:100+(1<<(4-list.length+i));
    }
    // Reservoir sampling among equally good schedules is deterministic
    // per round, independent of purchases, combat and shop random streams.
    let rng=seed^Math.imul(index+1,0x9e3779b9),best=Infinity,ties=0,choice;
    function consider(pairs,score){
      if(score>best)return;
      if(score<best){best=score;ties=0}
      rng=(Math.imul(rng,1664525)+1013904223)>>>0;
      ties++;
      if(rng/4294967296<1/ties)choice=pairs;
    }
    function visit(free,pairs,score){
      if(score>best)return;
      if(!free.length){consider(pairs,score);return}
      const [a,...rest]=free;
      for(const b of rest){
        visit(rest.filter(n=>n!==b),[...pairs,[a,b,false]],score+cost(a,b)+cost(b,a));
      }
    }
    if(live.length%2===0)visit(live,[],0);
    else for(const a of live)for(const b of live){
      // Only a actually encounters b's mirror. b still fights one real duel.
      if(a!==b)visit(live.filter(n=>n!==a),[[a,b,true]],cost(a,b));
    }
    return choice;
  }

  function play(players,initialSeed,index,manual,units,holders){
    const stage=rounds.stages[index];
    if(stage?.kind!=="pvp"||players.length!==8)throw Error("需要八个席位的玩家对战回合");
    if(manual?.result==="win"&&manual.damage===undefined)manual={...manual,damage:0};
    if(manual&&(!["win","loss"].includes(manual.result)||
      !Number.isInteger(manual.damage)||manual.damage<0||manual.damage>100||
      (manual.result==="win"&&manual.damage)))throw Error("手动胜负或掉血无效");
    const live=players.flatMap((p,i)=>p?.hp>0?[i]:[]);
    const base=rounds.stageDamage(stage.id),rows=Array(8).fill(null);
    let battle;
    if(live.length<=1){
      // The training calendar can continue after the lobby has a winner.
      // There is no remaining adversary to fabricate or take damage.
      const seat=live[0];
      if(seat!==undefined)rows[seat]={seat,opponent:null,ghost:false,bye:true,
        result:"win",damage:0,base,survivors:0,raw:0};
      return {rows,battle};
    }
    for(const [a,b,ghost] of pair(players,initialSeed,index,live)){
      // a is always a real participant. Seat 0 is first in a normal
      // pairing; when it supplies a mirror, keep its actual selected field.
      const reversed=b===0;
      const left=reversed?b:a,right=reversed?a:b;
      const input=a===0&&manual;
      let win,survivors,raw;
      if(input&&manual.result==="loss"){
        win=false;
        raw=manual.damage;
        const count=raw-base;
        survivors=count>=0&&count<=players[b].level?count:null;
      }else{
        const useField=left===0&&!manual;
        const m=duel.match(players[left],players[right],initialSeed,index,left,right,
          useField?units:undefined,useField?holders:undefined);
        win=reversed?!m.win:m.win;
        survivors=m.alive.length;
        if(input){
          // A manual win says nothing about the opposing player's damage.
          // If the estimate disagrees, model a narrow one-survivor win.
          survivors=win?Math.max(1,survivors):1;
          win=true;
        }else if(a===0){
          battle={id:b,home:m.home,away:m.away,base,alive:m.alive,trace:m.trace,ghost};
        }
        raw=base+survivors;
      }
      function record(seat,opponent,victory,mirror){
        const loss=victory?0:raw;
        const row={seat,opponent,ghost:mirror,result:victory?"win":"loss",
          damage:Math.min(players[seat].hp,loss),base,survivors,raw:loss};
        if(input){
          row.manual=true;
          if(win)row.estimated=true;
        }
        rows[seat]=row;
      }
      record(a,b,win,ghost);
      if(!ghost)record(b,a,!win,false);
    }
    return {rows,battle};
  }
  return {play};
})();
