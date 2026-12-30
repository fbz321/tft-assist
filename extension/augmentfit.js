// Situational modifiers for the S19 guide. These are decision points, not
// placement estimates. The caller has already removed shops and hidden rolls.
const augmentFit=(()=>{
  const {heroes,opening:{traits:steps}}=catalog;
  const hasTrait=(n,t)=>heroes[n].traits.split(" / ").includes(t);
  const owned=(s,n)=>s.owned[n]||0;
  function outside(s,n){
    return (s.outside?.[n]||0)+(s.lobby?.bots||[]).reduce((sum,b)=>
      sum+(b.hp>0?owned(b,n):0),0);
  }
  const cost={DA_VIPAccess:5,DA_VIPAccessPlus:8,DA_VIPAccessPlusPlus:14,
    DA_VIPAccessII:8,DA_VIPAccessIIPlus:12};
  function blindBox(s,fee,add){
    const left=s.gold-fee;
    if(left<0)return add(-26,"只有 "+s.gold+" 金，扣 "+fee+" 金会挤占买牌预算");
    const prior=Object.values(s.picks).map(n=>lab.augments[n]?.id);
    const cap=prior.includes("DA_Hustler")?0:rounds.bonus(s,"cap")||
      catalog.rules.interest_cap+(prior.includes("DA_InvestmentStrategy")?2:0);
    const interest=g=>Math.min(cap,Math.floor(g/10));
    const drop=interest(s.gold)-interest(left);
    const cash="扣 "+fee+" 金后剩 "+left+" 金";
    add(-Math.ceil(fee/2)-drop*5-(left<3?6:0),
      cash+(drop?"，本轮可能少 "+drop+" 金利息":"，要能接受随机强化"));
  }

  // Use the transformed role. In particular the normal tank's equipment
  // preferences are a poor proxy for an assassin or ranged carry.
  const magic="珠光护手 正义之手 夜之锋刃 灭世者的死亡之帽";
  const fighter="饮血剑 泰坦的坚决 正义之手 无尽之刃 斯特拉克的挑战护手";
  const gear={
    安妮:"朔极之矛 珠光护手 大天使之杖 灭世者的死亡之帽 蓝霸符",
    伊莉丝:magic,凯南:magic,莉莉娅:"正义之手 珠光护手 冕卫 泰坦的坚决 饮血剑",
    奥拉夫:"鬼索的狂暴之刃 无尽之刃 海妖之怒 朔极之矛 最后的轻语",
    瑟提:fighter,雷克顿:fighter
  };
  function hero(s,n,add){
    const own=owned(s,n),taken=outside(s,n);
    // The selection grants one copy. If no units were entered, do not infer
    // a bad start from the empty roster. A missing lobby is not an open pool.
    if(own>=3)add(8,n+"已有 "+own+" 张，可直接用二星以上主力");
    else if(own===2&&own+taken<rounds.copies(n))add(12,n+"已有对子，赠送一张可合二星");
    else if(!own&&s.held.length)add(-8,"还没持有"+n+"，别只靠赠送的一张定阵");
    const item=gear[n]?.split(" ").find(i=>s.made.some(x=>opening.baseItem(x)===i)||lab.consume(s.bag,i));
    if(item)add(6,n+"转职后可用"+item);
    else if(s.made.length||s.bag.length>=2)add(-5,"暂时没有适合强化后"+n+"的成装或配方");
    if(own<9&&taken>rounds.copies(n)-9)add(-24,n+"场外已有 "+taken+" 张，追三要等回池");
    else if(own<8&&taken>=3&&own<taken+2)add(-10,n+"场外已有 "+taken+" 张，同行会抬高追三成本");
  }

  // Project a single trait on a possible board, not the hand plus bench.
  // A non-member can hold only one copy of an emblem. K/DA counts stars.
  function potential(s,t,cards,emblems){
    const stars=n=>t==="K/DA"?opening.stars({owned:cards},n):1;
    const best=(a,b)=>b-a;
    const names=Object.keys(cards).filter(n=>cards[n]>0);
    const members=names.filter(n=>hasTrait(n,t)).map(stars);
    const others=names.filter(n=>!hasTrait(n,t)).map(stars).sort(best).slice(0,emblems);
    const num=members.concat(others).sort(best).slice(0,s.level).reduce((sum,x)=>sum+x,0);
    return {num,step:steps[t].filter(k=>k<=num).at(-1)||0};
  }
  function emblem(s,a,t,add){
    const cards={...s.owned};
    // gift.units contains immediate base copies, including three per two-star.
    // Mundo is a later Management Track milestone, never a free opener.
    for(const n of a.gift.units)
      cards[n]=Math.min((cards[n]||0)+1,rounds.copies(n)-outside(s,n));
    const have=s.made.filter(i=>opening.emblem(i)===t).length;
    const before=potential(s,t,s.owned,have),after=potential(s,t,cards,have+1);
    if(after.step>before.step){
      const value=t==="K/DA"?after.num+" 总星级":after.num+" 人";
      add(before.num?10:4,"计入赠牌，调整上场人选后"+t+"可达 "+value+"，开 "+after.step+" 档");
    }else if(before.step===steps[t].at(-1)){
      add(-8,t+"已能开最高档，先看能否靠纹章腾出位置");
    }else{
      const gap=steps[t].find(k=>k>after.num)-after.num;
      add(gap>1?-10:-4,"计入赠牌和可带纹章的人选，"+t+"距下一档还差 "+gap+(t==="K/DA"?" 星":" 人"));
    }
  }
  function tour(s,t,ctx,add){
    const round=opening.stage(s),late=round==="4-2";
    if(s.held.length){
      const have=s.made.filter(i=>opening.emblem(i)===t).length;
      const {num}=potential(s,t,s.owned,have);
      const goal=steps[t].at(-1);
      const milestone=t==="离子火花"?7:goal;
      const ready=t==="K/DA"?num>=(round==="2-1"?3:7):num>=(round==="2-1"?2:late?milestone-1:4);
      const status=t+"现有可上场"+(t==="K/DA"?"总星级 ":"人数 ")+num+"，目标 "+goal;
      add(ready?11:late?-17:-8,status+"，随机赠牌可能重复");
    }
    if(ctx.urgent)add(-22,"只剩 "+s.hp+" 血，任务可能来不及完成，优先刷新找即时战力");
    else if(late&&s.gold<20)add(-8,"最后一次强化且只剩 "+s.gold+" 金，补齐任务阵容的预算紧");
    if(t==="五杀乐队"&&late&&s.level<10&&opening.levelCost(s,10)>s.gold)
      add(-7,"任务还要求升十，目前升级预算不足");
    if(t==="K/DA"){
      const contested=s.held.find(n=>hasTrait(n,t)&&owned(s,n)<8&&outside(s,n)>=Math.max(3,owned(s,n)));
      if(contested)add(-7,contested+"已有同行，追总星级时要预留更多搜牌钱");
    }
  }
  function synergy(s,a,t,ctx,add){
    const members=s.held.filter(n=>hasTrait(n,t));
    if(a.id==="DA_Augment19_Heartsteel_SmallSquad"){
      const count=ctx.units.filter(n=>hasTrait(n,t)).length;
      if(count>3)add(-14,"预计上阵 "+count+" 名心之钢，须减到三名才有额外加成");
      else if(members.some(n=>!["瑟提","伊泽瑞尔"].includes(n))&&s.level>=3)
        add(8,"已有第三名心之钢人选，可搭配赠送的瑟提和伊泽瑞尔");
    }else if(a.id==="DA_19_HundredPercentChanceOfSlay"){
      const duo=["卡莎","伊芙琳"];
      const pair=duo.find(n=>owned(s,n)===2);
      if(pair)add(9,pair+"已有对子，赠牌能补二星");
      const rival=duo.find(n=>outside(s,n)>=3&&owned(s,n)<outside(s,n)+2);
      if(rival)add(-9,rival+"已有同行，先按二星打工，别硬追双三费");
      if(!ctx.income&&s.gold<30)add(-7,"经济不足以支持双三费追三，先考虑补搜牌预算");
    }else if(members.length>=2)add(7,"已有 "+members.length+" 名"+t+"弈子，可承接羁绊强化");
    else if(!members.length&&s.held.length&&opening.stage(s)!=="2-1")add(-8,"已有持牌中缺少"+t+"，转阵需要额外投入");
    if(a.id==="DA_Augment19_Manager_StakeholderMeeting"&&ctx.urgent)
      add(-12,"蕾欧娜和天才还要等四回合，低血换阵风险大");
  }

  function adjust(s,name,a,ctx,add){
    const {id,unit}=a,t=a.traits?.[0];
    const {units,front,high,urgent,armored}=ctx;
    if(cost[id])return blindBox(s,cost[id],add);
    // Lifeguard on Duty already has a full chase route in fitHand.
    if(a.isHero&&unit&&!(a.legacy&&id==="DA_Renekton19_HeroAugment"))return hero(s,unit,add);
    if(a.isTour&&steps[t])return tour(s,t,ctx,add);
    if(a.isEmblem&&steps[t]){
      if(s.held.length&&a.tag!==t)emblem(s,a,t,add);
      if(t==="经纪人"&&urgent)add(-10,"剩 "+s.hp+" 血，别提前计入集金后的蒙多和狂徒");
      return;
    }
    if(a.legacy)return;
    if(a.tag==="羁绊强化"&&t)synergy(s,a,t,ctx,add);
    const chasing=s.held.find(n=>owned(s,n)>=5&&owned(s,n)<9);
    switch(id){
      case "DA_19_RareCollection":{
        const count=units.filter(n=>heroes[n].locked).length;
        if(units.length)add(count>=2?9:count?2:-12,"预计上阵 "+count+" 名不同的可解锁弈子");
        break;
      }
      case "DA_BattleOfTheBands":{
        // Only origins count here. Never count a class or a unique trait.
        const origins=["摇滚恶魔","高能流行","心之钢","国风","大触打击乐","离子火花","爵士乐",
          "K/DA","海之歌","五杀乐队","R&B","真实伤害","古典乐"];
        const active=opening.traitList(s,units).filter(x=>origins.includes(x.name)).map(x=>x.name);
        if(units.filter(n=>hasTrait(n,"电子舞曲")).length>=2)active.push("电子舞曲");
        if(active.length>=2)add(9,"预计可同时开出"+active.join("、")+"，满足两支乐队要求");
        else if(units.length)add(-8,"按当前过渡阵容，先确认能否同时激活两支乐队");
        break;
      }
      case "DA_CursedCrown":
        if(urgent||s.hp<=45)add(-22,"剩 "+s.hp+" 血，双倍扣血容易提前出局");
        else if(units.length&&s.held.length>=s.level+2&&high&&armored)add(7,"有二星和备用人选，可利用两个额外人口");
        else if(units.length&&!high)add(-8,"尚无二星，难保证加人口后每轮都能赢");
        break;
      case "DA_ThreeStepsAhead":{
        const hit=rounds.stageDamage(opening.stage(s))+3;
        const safe=Math.min(3,Math.floor((s.hp-1)/hit));
        add(safe<3?-10*(3-safe):5,"按每次敌方剩三人估算，三次奖励中可安全兑现 "+safe+" 次");
        break;
      }
      case "DA_FutureFocused":
        if(urgent||s.hp<=50||units.length&&!high)add(-14,"先扣二十血，五场玩家对战后才有奖励");
        break;
      case "DA_DuplicatorDeal":{
        const pair=s.held.find(n=>heroes[n].cost>=4&&owned(s,n)===2);
        if(chasing)add(-25,chasing+"已有 "+owned(s,chasing)+" 张，拿后无法再升三星");
        else if(pair)add(9,pair+"已有对子，可用复制器补二星");
        break;
      }
      case "DA_Dummify":
        if(high||chasing||s.gold<20)add(-20,"会清空场上和备战席，当前重建阵容代价高");
        break;
      case "DA_PandorasBox":
      case "DA_Recombobulator":
        if(chasing)add(-9,"先把"+chasing+"撤到备战席，避免追三目标变形");
        if(id==="DA_PandorasBox"&&s.made.length>=2)add(-7,"已有 "+s.made.length+" 件成装也会被重铸");
        break;
      case "DA_LateGameSpecialist":{
        const gap=opening.levelCost(s,9)-s.gold;
        if(gap<=0)add(10,"现有金币足够升九，可迅速兑现奖励");
        else if(urgent||chasing)add(-14,"现在升九仍差约 "+gap+" 金，奖励来得太晚");
        break;
      }
      case "DA_Hustler":
        if(s.gold>=30)add(-13,"已有 "+s.gold+" 金，放弃利息代价较大");
        break;
      case "DA_CapitalGainsI":
      case "DA_InvestmentStrategy":
      case "DA_InvestmentStrategyI":
        if(s.gold>=20)add(7,"已有 "+s.gold+" 金本金，容易靠利息累积收益");
        break;
      case "DA_ClearMind":
        if(s.held.length>s.level||chasing)add(-10,"留牌与清空备战席冲突，先算卖牌代价");
        break;
      case "DA_NoScoutNoPivot":
        if(units.length&&(!front.length||!high))add(-12,"过渡阵容尚未稳定，参战后不能再卖或撤下");
        break;
      case "DA_ComponentQuest":
      case "DA_CalledShot":
      case "DA_Steamroll":
      case "DA_Choreographer19_DanceParty":{
        const strong=high&&front.length&&units.length===s.level;
        if(units.length)add(strong?6:-7,strong?"已有二星、前排且人口齐，较能争取胜场":"当前场面偏弱，依赖胜场的收益不稳定");
        break;
      }
      case "DA_GlassCannon_Silver":
        if(units.length&&!armored)add(-9,"前排较薄，后排降低初始血量后容易被突破");
        break;
      case "DA_TheGoldenDragon":
        if(units.length===s.level)add(-7,"预计阵容已占满人口，带大亨之铠还得撤下一人");
        break;
      case "DA_CraftedCrafting":
        if(Object.keys(catalog.recipes).some(n=>lab.consume(s.bag,n)))add(6,"已有散件可合装，能立即拿刷新");
        break;
    }
  }
  return {adjust};
})();
