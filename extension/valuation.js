// Comparable, bounded decision scores, not estimated win rates. Rate all
// alternatives against the same hand before drawing the new shop or rewards.
const valuation=(()=>{
  const {heroes,recipes}=catalog;
  const combat=new Set(["战力","续航","持久战","前排","后排","承伤","技能","近战","羁绊"]);
  const roles={法系:["法系","法战"],物理:["物理","攻速","近战"],攻速:["攻速"],近战:["近战","法战"],后排:["物理","攻速","法系"]};
  const chaseTags=new Set(["追星","免费刷新","低费"]);
  const gradeTag=n=>lab.augments[n]?.tag;
  const grants=n=>rounds.gifts[n]||{};

  // Project only visible fields. In particular, a stored seed, blind shop,
  // pending reward and even another player's reserved shelf are unnecessary.
  function visible(s,names){
    const {index,mode,picks,held=[],owned={},bag=[],made=[],hp=100,gold=0,level=1,xp=0,
      free=0,focus="",closed=0,unlocked,firstPick,endFirst,endTwo,outside}=s;
    const out={index,mode,picks,held,owned,bag,made,hp,gold,level,xp,free,focus,closed,
      unlocked,firstPick:firstPick&&{owned:firstPick.owned},endFirst,endTwo,outside,
      shop:[],log:[],actions:[],tools:[],offers:{[index]:names}};
    if(s.lobby){
      out.lobby={bots:s.lobby.bots.map(({seat,hp,owned,field,made,picks})=>({seat,hp,owned,field,made,picks}))};
      out.pooled={};
      for(const bot of out.lobby.bots)if(bot.hp>0)
        for(const [n,num] of Object.entries(bot.owned))out.pooled[n]=(out.pooled[n]||0)+num;
    }
    return out;
  }

  function profile(s){
    const units=opening.board(s).units;
    const front=units.filter(n=>opening.tank(s,n));
    const armored=front.some(n=>s.owned[n]>=3)||front.length>0&&s.made.some(opening.tankItem);
    const high=units.some(n=>s.owned[n]>=3);
    const three=lab.templates.find(t=>heroes[t.units[0]].cost===3&&s.owned[t.units[0]]>=2);
    const urgent=s.hp<=3*(rounds.stageDamage(opening.stage(s))+3);
    const previous=Object.values(s.picks);
    const income=previous.find(n=>["经济","升级","免费刷新","跳级"].includes(gradeTag(n)));
    return {units,front,armored,high,three,urgent,income};
  }

  // Count at most one craft. Two candidate crafts can need the same item.
  function gearGain(s,name,a){
    const fixed=s.mode==="random"?grants(name).items||[]:[];
    const parts=[...a.grants.map(i=>lab.parts[i]),...fixed.filter(n=>lab.parts.includes(n))];
    const bag=s.bag.concat(parts);
    const items=fixed.filter(n=>recipes[n]);
    if(parts.length)for(const n of Object.keys(recipes))
      if(lab.consume(bag,n)&&!lab.consume(s.bag,n))items.push(n);
    for(const n of items){
      const hero=s.held.find(h=>opening.accepts(h,n,s));
      if(hero)return hero+"能用"+n+(fixed.includes(n)?"":"，补入散件后可合");
    }
  }

  function fitHand(s,name,a,advice,ctx,add){
    const {units,front,armored,high,three,urgent,income}=ctx;
    const tag=a.tag;
    const chase=chaseTags.has(tag)||name==="救生员值班中"||name==="丶掷骰犭王人灬"||tag==="K/DA";
    const ready=advice.routes.find(t=>t.status==="可考虑追三"&&opening.supports(name,lab.parentId(t)));
    if(ready&&chase){
      add(a.links||a.conditional||a.routes?.length===1?26:16,ready.units[0]+"的持牌、装备和搭档支持追三");
    }else if(chase&&units.length){
      const route=advice.routes[0],lead=route?.units[0];
      const stalled=route&&["同行争抢","等回池"].includes(route.status);
      if(stalled)add(-16,lead+"被争抢，等卖牌或淘汰回池");
      else if(lead&&s.outside?.[lead]>=3&&(s.owned[lead]||0)<s.outside[lead]+2)
        add(-12,lead+"场外有 "+s.outside[lead]+" 张，先别强追");
      else if(a.links||a.routes?.length===1)add(-8,advice.note);
      else if(tag==="追星"&&!route)add(-5,"暂时缺少明确的追三目标");
    }
    if(tag==="经济"){
      const cash=rounds.effects[name]?.gold||grants(name).gold||0;
      if(three&&opening.supports(name,three.id)&&s.level<=7&&!income)
        add(11,three.units[0]+"已有 "+s.owned[three.units[0]]+" 张，可补七级搜牌预算");
      if(cash&&s.gold<30)add(6,"现有 "+s.gold+" 金，固定收益可补 "+cash+" 金");
      else if(name.startsWith("投资")&&s.gold+cash>=60)add(5,"保留 60 金以上可换取后续刷新");
      if(urgent&&cash<12)add(-12,"仅剩 "+s.hp+" 血，等后续收益风险高");
    }
    if(tag==="三费"&&three)add(7,three.units[0]+"能直接吃到加成，仍需另找经济");
    if(tag==="跳级"&&units.length){
      const stable=units.length>=s.level&&front.length&&front.length<units.length&&high;
      add(stable?3:-16,stable?"有前后排和二星，较能承受停店":"当前阵容不稳，停店三轮无法补牌");
    }
    if(tag==="延迟收益"){
      if(urgent||s.hp<=40)add(-23,"剩 "+s.hp+" 血，等待奖励风险高");
      else if(s.hp>=75)add(7,"还有 "+s.hp+" 血，有时间等待延迟奖励");
    }
    if(name==="8级D干的传说"&&s.level<8){
      const gap=opening.levelCost(s,8)-s.gold;
      if(gap>0)add(urgent?-20:-6,"现在升八仍差 "+gap+" 金，无法立刻兑现");
      else add(5,"当前金币足够升八，能接免费刷新");
    }
    if(combat.has(tag)&&urgent)add(7,"仅剩 "+s.hp+" 血，优先补本轮战力");
    if(tag==="前排"&&units.length&&!armored)add(5,"现有前排偏弱，优先补承伤");
    if(units.length&&(tag==="持久战"||tag==="承伤"))
      add(armored?5:-8,armored?"前排有星级或防装，可延长战斗":"前排较薄，持续作战收益不稳");
    if(tag==="技能"&&s.made.some(n=>["无尽之刃","珠光护手"].includes(opening.baseItem(n))))
      add(-7,"已有技能暴击装，部分效果重叠");
    if(tag==="转装"&&s.bag.length>=3)add(5,"有 "+s.bag.length+" 件散件，可留不合适的换装");
    if(roles[tag]){
      const holder=units.find(n=>roles[tag].includes(opening.role(n,s)));
      if(holder)add(5,holder+"可承接"+tag+"加成或装备");
      else if(units.length)add(-7,"当前过渡阵容缺少"+tag+"输出");
    }
    if(units.length&&catalog.opening.traits[tag]){
      const matching=s.held.filter(n=>heroes[n].traits.split(" / ").includes(tag));
      if(matching.length>=2)add(7,"已有 "+matching.length+" 名"+tag+"棋子");
      else if(!matching.length)add(-7,"当前还没有"+tag+"棋子");
    }
    const gear=gearGain(s,name,a);
    if(gear)add(6,gear);
    augmentFit.adjust(s,name,a,ctx,add);
  }

  function compare(s,name,ctx){
    const a=lab.augments[name],advice=lab.advise(s,name);
    const factors=[];
    let score=a.scores[opening.stage(s)];
    function add(delta,text){score+=delta;factors.push({delta,text})}
    if(!ctx){
      if(a.conditional)add(-6,a.why);
    }else{
      if(s.held.length?advice.tier===1&&("SA".includes(advice.grade)||a.conditional):a.conditional)
        add(-6,a.conditional?"专属条件或兑现时机仍需确认":advice.note);
      fitHand(s,name,a,advice,ctx,add);
    }
    const prior=Object.values(s.picks);
    const same=prior.find(p=>gradeTag(p)===a.tag);
    if(same&&["转装","技能"].includes(a.tag))add(-12,"与已选的"+same+"效果部分重叠");
    if(combat.has(a.tag)&&prior.length&&prior.every(p=>["经济","升级","跳级","免费刷新"].includes(gradeTag(p))))
      add(5,"前面已有发育强化，可补战力");
    if(name==="幸运手套+"&&prior.some(n=>["光明无赖","窃贼帮派"].includes(n))||
      prior.includes("幸运手套+")&&["光明无赖","窃贼帮派"].includes(name))
      add(10,"能与已选强化的窃贼手套效果配合");
    const reasons=factors.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)).slice(0,3).map(f=>f.text);
    if(!reasons.length)reasons.push(ctx&&s.held.length&&advice.tier===1?advice.note:a.why);
    return {score:Math.min(100,Math.max(0,score)),reasons,advice,factors};
  }

  function evaluate(state,names){
    if(!rounds.pending(state))throw Error("请在选择强化前评估");
    const s=visible(state,names);
    const available=new Set(lab.available(s));
    // Retain already displayed choices in saves predating a new exclusion.
    // Only these names get an exception, never a replacement from the pool.
    for(const n of lab.offers(state))if(lab.augments[n]?.stage?.[opening.stage(s)])available.add(n);
    if(!names.every(n=>available.has(n)))throw Error("有强化不属于本轮可选范围");
    const ctx=state.ratingsOnly?null:profile(s);
    return names.map(n=>compare(s,n,ctx));
  }
  return {evaluate,rate:(s,n)=>evaluate(s,[n])[0]};
})();
