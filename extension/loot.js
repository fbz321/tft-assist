// S19, patch 19.2. Stage totals: https://tftflow.com/tables/set19/stage-loot-orbs
// Orb contents and component bag: https://www.tftclimb.com/en/cheatsheet/tft-loot-orbs
// https://www.tftclimb.com/en/tools/tft-item-drop-odds
const loot=(()=>{
  // Each row contains the relative weight, orb colours and random components.
  // We condition on the common upgrade roll, so it is only applied once.
  const stages={
    1:{
      normal:[[36,"白白白",3],[36,"蓝",3],[14,"白白白蓝",2],[14,"蓝蓝",2]],
      high:[[25,"白白白",5],[25,"蓝",5],[20,"蓝",4],[20,"蓝蓝",3],[10,"白白白白白",3]]
    },
    2:{
      normal:[[20,"蓝",2],[20,"白",2],[20,"白",3],[15,"白白",2],[15,"蓝",3],[5,"白蓝",2],[5,"蓝蓝",2]],
      high:[[50,"白白白",3],[50,"白金",2],[14,"蓝金",2]]
    },
    3:{
      normal:[[20,"白",4],[20,"白蓝",3],[20,"白白",4],[15,"白白白",3],[15,"蓝蓝",3],[5,"蓝蓝",2],[5,"蓝",4]],
      high:[[35,"白金",3],[33,"白",5],[28,"白彩",3],[15,"蓝金",3],[2,"白金",4]]
    },
    4:{
      normal:[[20,"白蓝",2],[20,"白白蓝",2],[20,"白白",2],[15,"白",3],[15,"白白白",2],[5,"蓝蓝",1],[5,"白",4]],
      high:[[36,"白金",2],[34,"白蓝",3],[31,"白白彩",1],[9,"蓝蓝金",2],[3,"金彩",1]]
    }
  };
  // Orb rows: weight, coins, then individual rewards. Numbers are unit costs.
  const small="次级英雄复制器",large="英雄复制器",reforge="装备重铸器",remove="装备拆卸器";
  const silver=[[48,0,1,1],[47,0,2],[1,2,remove],[3,2,reforge],[1,0,small]];
  const silverLate=[[49,0,3],[46,1,2],[1,3,remove],[3,3,reforge],[1,0,small]];
  const blue=[[31,3,3],[33,0,3,3],[31,0,2,2,2],[2,0,2,2,small],[1,0,3,large],[2,6,reforge]];
  const blueLate=[[49,4,4],[47,2,3,3],[1,3,large],[3,8,reforge]];
  const gold=[
    [20,15],[15,4,"锅铲",reforge],[3,6,large],[15,6,4,4],[13,2,3,3,3,3],
    [10,1,"窃贼手套"],[18,0,"成装"],[3,2,large,small],[3,5,3,3,3]
  ];
  const goldLate=[
    [3,10,4,4],[4,13,5],[4,2,"散件","散件"],[3,2,"成装"],[2,3,"窃贼手套"],
    [1,1,"锅铲",reforge,"散件"],[1,8,large],[1,7,5,5]
  ];
  const prismatic=[
    [15,0,remove,"神器","神器"],[15,0,"杰作升级",remove,"散件"],[15,24,"杰作升级"],
    [15,18,reforge,"成装","散件","金铲铲"],[10,25,remove,"神器"],
    [15,10,"光明版幸运装备宝箱"],[15,18,reforge,"成装","散件","金锅锅"]
  ];
  const items=kind=>Object.keys(catalog.items).filter(n=>catalog.items[n].kind===kind);
  const anvils={
    散件:items("散件").filter(n=>n!=="金铲铲"&&n!=="金锅锅"),
    成装:items("成装"),神器:items("神器")
  };
  const units=Array.from({length:6},(_,cost)=>Object.keys(catalog.heroes).filter(n=>
    !catalog.heroes[n].locked&&catalog.heroes[n].cost===cost));

  // Independent reproducible streams for the stage layout and actual rewards.
  // Shop rolls, selling a unit and rendering advice cannot advance either one.
  function random(state){
    let x=state.lootSeed=(state.lootSeed+0x6d2b79f5)>>>0;
    x=Math.imul(x^(x>>>15),x|1);
    x^=x+Math.imul(x^(x>>>7),x|61);
    return ((x^(x>>>14))>>>0)/4294967296;
  }
  function weighted(state,table){
    let value=random(state)*table.reduce((sum,[w])=>sum+w,0);
    return table.find(([weight])=>(value-=weight)<0);
  }
  function take(state,pool){
    return pool.splice(Math.floor(random(state)*pool.length),1)[0];
  }
  function layout(seed,stage,round){
    if(stage>=5)return ["白","蓝"];
    const rng={lootSeed:(seed^0x9e3779b9)>>>0};
    const [,count]=weighted(rng,[[630,0],[300,1],[58,2],[10,3],[2,4]]);
    const pool=[1,2,3,4];
    for(let i=0;i<count;i++)take(rng,pool);
    const table=pool.includes(stage)?stages[stage].normal:stages[stage].high;
    rng.lootSeed=(seed^Math.imul(0x85ebca6b,stage))>>>0;
    const [,orbs,num]=weighted(rng,table);
    const bag=[...orbs];
    // Stage 1 totals are public. Approximate their timing with one guaranteed
    // economy orb on 1-2 and at least one reward on each of 1-3 and 1-4.
    const first=stage===1?take(rng,bag):null;
    bag.push(...Array(num).fill("散"));
    if(stage!==1)return bag;
    const waves=[[first],[take(rng,bag)],[take(rng,bag)]];
    while(bag.length){
      const wave=waves[0].length===1&&random(rng)<.25?0:random(rng)<.45?1:2;
      waves[wave].push(take(rng,bag));
    }
    return waves[round-2];
  }
  function champion(s,row,cost){
    const slots=units[cost].map(n=>[rounds.available(s,n)-row.units.filter(u=>u===n).length,n])
      .filter(([left])=>left>0);
    if(slots.length)row.units.push(weighted(s,slots)[1]);
    else row.bonusGold+=cost;
  }
  function anvil(s,row,kind){
    const pool=anvils[kind].slice();
    row.anvils.push(Array.from({length:4},()=>take(s,pool)));
  }
  function settle(s,row){
    const [stage,round]=row.id.split("-").map(Number);
    if(!(stage===1&&[2,3,4].includes(round)||stage>=2&&stage<=6&&round===7))
      throw Error("当前回合没有野怪掉落");
    Object.assign(row,{loot:[],units:[],bonusGold:0,orbs:[],tools:[],equipment:[],anvils:[]});
    const tables={
      白:stage<3?silver:stage<5?silverLate:silverLate.slice(1),
      蓝:stage<4?blue:blueLate,金:stage<4?gold:goldLate,彩:prismatic
    };
    // Carry the bag across stages. Crafts, anvils, augments and carousels
    // never change it. Only the actual random component drops are removed.
    if(stage<=4&&(stage>1||round===2))(s.componentPool??=[]).push(...anvils.散件);
    for(const colour of layout(s.initialSeed,stage,round)){
      if(colour==="散"){
        row.loot.push(take(s,s.componentPool));
        continue;
      }
      row.orbs.push(colour+"球");
      const [,coins,...rewards]=weighted(s,tables[colour]);
      row.bonusGold+=coins;
      for(const reward of rewards){
        if(typeof reward==="number")champion(s,row,reward);
        else if(anvils[reward])anvil(s,row,reward);
        else if(reward==="锅铲")row.loot.push(random(s)<.5?"金铲铲":"金锅锅");
        else if(catalog.items[reward].kind==="散件")row.loot.push(reward);
        else if(catalog.items[reward].kind==="成装")row.equipment.push(reward);
        else row.tools.push(reward);
      }
    }
    if(stage===4)anvil(s,row,"散件");
    if(stage>=5)anvil(s,row,"成装");
  }
  return {settle};
})();
