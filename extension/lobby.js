// The seven other accounts belong to the same save and advance on the same
// clock. Owned counts are base copies (1/3/9). Unbought cards reserve one
// copy apiece, including a locked shop carried across an interrupt.
const lobby=(()=>{
  function reserved(players,except){
    const total={};
    for(const p of players){
      if(!p.hp||p.seat===except)continue;
      for(const [n,num] of Object.entries(p.owned))total[n]=(total[n]||0)+num;
      for(const n of p.carriedShop||p.shop||[])if(n)total[n]=(total[n]||0)+1;
    }
    return total;
  }
  function detach(state){
    const {lobby:group,...me}=state;
    return [me,...group.bots];
  }
  function combine(players,other={}){
    const [me,...bots]=players;
    for(const bot of bots){
      delete bot.pooled;
      delete bot.beforePick;
      delete bot.pickReceipt;
      bot.log=[];
      bot.actions=[];
    }
    me.lobby={bots,...other};
    me.pooled=reserved(players,0);
    return me;
  }
  function start(seed){
    const me=rounds.randomStart(seed);
    me.seat=0;
    const players=[me];
    for(let seat=1;seat<8;seat++){
      const bot=rounds.randomStart(rivals.mix(me.initialSeed,seat));
      bot.seat=seat;
      bot.field=[bot.starter];
      players.push(bot);
    }
    // Eight one-cost starters cannot exhaust a 30-copy bag.
    return combine(players);
  }
  // Rotate the ordering reproducibly. No one can use an opponent's hand or
  // collect a unit already reserved in another seat's shop.
  function order(players,index,salt){
    const value=i=>rivals.mix(players[0].initialSeed,1000+index*64+salt*8+i);
    return players.filter(p=>p.hp).map(p=>p.seat).sort((a,b)=>value(a)-value(b));
  }
  function prepareBots(players){
    for(const seat of order(players,players[0].index,3)){
      if(!seat)continue;
      const p=players[seat];
      p.pooled=reserved(players,seat);
      p.observed={};
      for(const other of players)if(other.seat!==seat&&other.hp){
        for(const [n,count] of Object.entries(other.owned)){
          const entry=p.observed[n]??={held:0,max:0};
          entry.held+=count;entry.max=Math.max(entry.max,count);
        }
      }
      const bot=rivals.prepare(p);
      delete bot.observed;
      bot.field=opening.board(bot).units;
      players[seat]=bot;
    }
  }
  function choose(state,name,select){
    if(!rounds.pending(state))throw Error("当前不能选择强化");
    // Do not attach hidden shops to the stored, pre-choice advice snapshot.
    const players=detach(structuredClone(state));
    const publicBots=players.slice(1).map(({seat,owned,field,hp,picks,made,level})=>
      ({seat,owned,field,hp,picks,made,level}));
    for(const seat of order(players,state.index,2)){
      const p=players[seat];
      p.pooled=reserved(players,seat);
      players[seat]=select(p,seat?rivals.pick(p):name);
    }
    players[0].beforePick.lobby={bots:publicBots};
    players[0].beforePick.pooled=state.pooled;
    prepareBots(players);
    return combine(players);
  }
  // One carousel for the whole lobby. Reserve the earlier choices for
  // lower-HP opponents and expose only the remaining options to the user.
  function draft(players){
    const me=players[0];
    me.pooled=reserved(players,0);
    const pool=rounds.carousel(me);
    const queue=order(players,me.index,4).sort((a,b)=>players[a].hp-players[b].hp);
    const taken=[];
    while(queue[0]!==0){
      const seat=queue.shift(),option=rivals.draft(players[seat],pool);
      if(!option)throw Error("选秀奖励不足");
      taken.push({seat,...option});
      pool.splice(pool.indexOf(option),1);
    }
    me.carousel=pool;
    return {taken,queue};
  }
  function distribute(players,group,choice){
    const pool=players[0].carousel.slice();
    if(!Number.isInteger(choice)||!pool[choice])throw Error("请选择本轮选秀奖励");
    const picks=group.taken.slice();
    for(const seat of group.queue){
      const option=seat?rivals.draft(players[seat],pool):pool[choice];
      if(!option)throw Error("选秀奖励不足");
      picks.push({seat,...option});
      pool.splice(pool.indexOf(option),1);
    }
    for(const {seat,unit,item} of picks)players[seat].carousel=[{unit,item}];
    return picks;
  }
  function enter(players){
    const me=players[0],r=rounds.stages[me.index];
    for(const seat of order(players,me.index,1)){
      const p=players[seat];
      p.pooled=reserved(players,seat);
      rounds.enter(p,true);
    }
    if(r.kind==="carousel")return combine(players,draft(players));
    if(!r.options)prepareBots(players);
    else for(const bot of players.slice(1))if(bot.hp)bot.field=opening.board(bot).units;
    return combine(players);
  }
  function advance(state,result,damage=0,units,holders){
    const r=rounds.stages[state.index];
    if(!r||!state.hp)throw Error("本局已结束");
    if(rounds.pending(state))throw Error("请先选择强化");
    if(r.kind!=="pvp"&&(damage||r.kind!=="carousel"&&result!==undefined))throw Error("非玩家对战");
    const players=detach(structuredClone(state));
    const picks=r.kind==="carousel"?distribute(players,state.lobby,result):null;
    const {rows,battle}=r.kind==="pvp"?arena.play(players,state.initialSeed,state.index,
      result==="auto"?undefined:{result,damage},units,holders):{rows:[]};
    const alive=order(players,state.index,0);
    const eliminated=alive.filter(i=>rows[i]?.damage>=players[i].hp);
    // Ties among simultaneous knockouts use overkill, pre-combat HP, then
    // the seeded ordering. Everyone is removed before any new resources roll.
    const after=i=>players[i].hp-rows[i].raw;
    eliminated.sort((a,b)=>after(a)-after(b)||players[a].hp-players[b].hp);
    eliminated.forEach((i,k)=>{players[i].rank=alive.length-k});
    const left=alive.filter(i=>!eliminated.includes(i));
    const terminal=left.length<=1||eliminated.includes(0);
    if(left.length===1)players[left[0]].rank=1;
    // Release unretained shelves together. Locked shelves stay reserved
    // throughout the simultaneous payouts, even when interrupted by picks.
    for(const i of alive){
      const p=players[i];
      if(!p.locked||eliminated.includes(i))p.shop=[];
      if(eliminated.includes(i)){delete p.carriedShop;p.locked=false}
    }
    const table=players.map((p,i)=>({seat:i,hp:p.hp,damage:0,opponent:null,...rows[i]}));
    for(const seat of [...eliminated,...left]){
      const p=players[seat],row=table[seat];
      p.pooled=reserved(players,seat);
      const next=rounds.advance(p,picks?0:row.result,row.damage,false,{defer:true,final:terminal});
      const prior=state.log.at(-1)?.table?.[seat]?.hp??100;
      if(p.hp>prior)row.heal=p.hp-prior;
      row.hp=next.hp;
      if(r.kind==="pvp")next.recent=[...(p.recent||[]),row.opponent].slice(-4);
      if(terminal){next.index=rounds.stages.length;next.locked=false;delete next.carriedShop}
      if(!rounds.stages[next.index])next.shop=[];
      players[seat]=next;
    }
    for(const p of players)if(p.rank)table[p.seat].rank=p.rank;
    const last=players[0].log.at(-1);
    last.table=table;
    if(battle)last.battle=battle;
    if(picks)last.draft=picks;
    if(!rounds.stages[players[0].index])return combine(players);
    return enter(players);
  }
  return {start,choose,advance,reserved};
})();
