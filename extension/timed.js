// Delayed awards from the S19 Chinese tooltips. Only call on committed events.
// Initial grants (including the first delivery) remain in rounds.grant/claim.
const timed=(()=>{
  const training={
    "坦克学徒":"负极斗篷","射手学徒":"暴风大剑","战士学徒":"锁子甲","法师学徒":"无用大棒"
  };
  // Keep this stream lazy. Browsing, previews and deterministic awards must
  // not consume a future roll or change any other random sequence.
  function draw(s,pool){
    let x=s.timedSeed=((s.timedSeed??(s.initialSeed^0x713aad19))+0x6d2b79f5)>>>0;
    x=Math.imul(x^(x>>>15),x|1);
    x^=x+Math.imul(x^(x>>>7),x|61);
    const u=((x^(x>>>14))>>>0)/4294967296;
    return pool.splice(Math.floor(u*pool.length),1)[0];
  }
  const parts=()=>rounds.parts.slice(0,8);
  function anvil(s,kind){
    const pool=kind==="散件"?parts():Object.keys(catalog.items).filter(n=>catalog.items[n].kind===kind);
    s.anvils.push(Array.from({length:4},()=>draw(s,pool)));
    return kind+"锻造器";
  }
  function item(s,name){
    (catalog.items[name].kind==="道具"?s.tools:s.bag).push(name);
    return name;
  }
  function champions(s,cost,number,copies=1){
    const names=Object.keys(catalog.heroes).filter(n=>catalog.heroes[n].cost===cost&&!catalog.heroes[n].locked);
    const awards=[];
    for(let i=0;i<number;i++){
      const pool=names.filter(n=>rounds.available(s,n)>=copies);
      if(!pool.length){
        awards.push(cost+" 费库存不足，少发 "+(number-i)+" 名");
        break;
      }
      const n=draw(s,pool);
      if(!s.owned[n])s.held.push(n);
      s.owned[n]=(s.owned[n]||0)+copies;
      awards.push((copies===3?"二星":"")+n);
    }
    return awards.join("、");
  }
  function levelUp(s,oldLevel,receipt){
    if(s.mode!=="random"||!s.hp||s.level<=oldLevel)return;
    const picks=new Set(Object.entries(s.picks).filter(([i])=>+i<=s.index).map(([,name])=>name));
    for(let level=oldLevel+1;level<=s.level;level++){
      const give=(name,reward)=>receipt.push(name+" · "+level+" 级 · "+reward);
      if(picks.has("游神的眷顾")&&level>=5&&level<=8)give("游神的眷顾",anvil(s,"散件"));
      if(picks.has("生日聚会")){
        if(level===6)give("生日聚会",item(s,draw(s,parts())));
        if(level===9)give("生日聚会",champions(s,5,1,3));
      }
      if(picks.has("8级D干的传说")&&level===8){
        s.free+=20;
        give("8级D干的传说","免费刷新 +20");
      }
      if(picks.has("顶尖构筑")&&level===9){
        s.free+=3;
        give("顶尖构筑","免费刷新 +3、"+item(s,"英雄复制器"));
      }
    }
  }
  const levelRewards={
    "游神的眷顾":[5,6,7,8],"生日聚会":[6,9],"8级D干的传说":[8],"顶尖构筑":[9]
  };
  // The same calendar drives the reminder and actual award. No prize is
  // sampled until the corresponding fight is settled.
  const schedules={
    ...Object.fromEntries(Object.entries(training).map(([name,part])=>[name,{pvp:3,give:s=>item(s,part)}])),
    "幸运手套+":{pvp:4,give:s=>item(s,"拳套")},
    "打捞桶+":{pvp:4,give:s=>item(s,draw(s,parts()))},
    "团队建设":{pvp:5,give:s=>item(s,"次级英雄复制器")},
    "世界巡演":{pvp:7,repeat:true,give:s=>anvil(s,"成装")},
    "休眠锻炉":{pvp:8,give:s=>anvil(s,"神器")},
    "四分之四拍":{all:4,give:s=>champions(s,4,1)},
    "弈子配送":{all:6,give:s=>champions(s,2,3)},
    "弈子配送+":{all:6,give:s=>champions(s,3,3)},
    "弈子空投":{all:5,repeat:true,growing:true,give:(s,i)=>champions(s,2,3+i)}
  };
  const supports=name=>!!(schedules[name]||levelRewards[name]);
  function upcoming(s){
    if(s.mode!=="random"||!s.hp||!rounds.stages[s.index])return [];
    const result=[];
    for(const [start,name] of Object.entries(s.picks)){
      if(+start>s.index)continue;
      const level=levelRewards[name]?.find(l=>l>s.level);
      if(level)result.push({name,level});
      const rule=schedules[name];
      if(!rule)continue;
      let elapsed=0,iteration=0;
      for(let i=+start;i<rounds.stages.length-1;i++){
        const {kind,id}=rounds.stages[i];
        if(kind!=="pvp"&&!(rule.all&&kind==="pve"))continue;
        const delay=(rule.pvp||rule.all)+(rule.growing?iteration:0);
        if(++elapsed<delay)continue;
        if(i>=s.index){result.push({name,id,index:i,iteration});break}
        if(!rule.repeat)break;
        elapsed=0;iteration++;
      }
    }
    return result;
  }
  function settle(s,row){
    for(const {name,index,iteration} of upcoming(s)){
      if(index===s.index)(row.delayed??=[]).push(name+" · "+schedules[name].give(s,iteration));
    }
  }
  return {settle,levelUp,supports,upcoming};
})();
