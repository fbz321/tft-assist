// Offline account transitions. A combat result is an input, never a forecast.
const rounds = (() => {
  const {heroes,rules} = catalog;
  const parts = ["暴风大剑","反曲之弓","无用大棒","女神之泪","拳套","锁子甲","负极斗篷","巨人腰带","金铲铲","金锅锅"];
  // Retained for saved exercises and deterministic regression cases only.
  const starts = [
    ["法系开局","莉莉娅 妮蔻 佐伊 拉克丝", [2,3,7]],
    ["物理开局","韦鲁斯 奥拉夫 纳尔 卢锡安",[0,4,1]],
    ["护卫散牌","贾克斯 内瑟斯 莉莉娅 凯南",[5,6,0]],
    ["护卫对子","贾克斯 贾克斯 内瑟斯 莉莉娅",[5,1,0]],
    ["吉格斯开局","吉格斯 吉格斯 安妮 佐伊",[1,2,4]],
    ["主唱对子","雷克顿 雷克顿 俄洛伊 伊莉丝",[4,3,7]],
    ["德莱文来牌","德莱文 德莱文 布隆 纳尔",[0,4,3]],
    ["天才对子","玛尔扎哈 玛尔扎哈 妮蔻 艾克",[2,4,3]],
    ["舞者对子","佛耶戈 佛耶戈 凯隐 贝蕾亚",[4,3,0]],
    ["海之歌开局","塔里克 佐伊 雷克顿 安妮",[1,4,0]],
    ["非主流对子","奇亚娜 奇亚娜 古拉加斯 凯南",[4,3,0]]
  ];
  const choices = {
    "2-1":["潘朵拉的装备 II","时间跳跃","DD街区"],
    "3-2":["飞升","玻璃大炮 II","叫嚣着狂乱的极致"],
    "4-2":["男爵幻域","法杖溢流","大剑溢流"]
  };
  const practiceOffers={
    4:["刷新.exe","潘朵拉的装备 II","DD街区"],
    5:["救生员值班中","存心失利","时间跳跃"],
    6:["贪财","三幻神","潘朵拉的装备 II"],
    7:["贪财","三幻神","潘朵拉的装备 II"],
    8:["贪财","三幻神","潘朵拉的装备 II"]
  };
  const drops = [[0,4],[5,6],[2,1],[0,3],[5,7]];
  const carousels = [[0,2,5],[1,3,6],[4,7,0],[2,5,1],[3,6,4]];
  const stages = [2,3,4].map(n=>({id:"1-"+n,kind:"opening"}));
  for(let stage=2;stage<=6;stage++){
    for(let n=1;n<=7;n++){
      const id=stage+"-"+n;
      if(n===4)stages.push({id,kind:"carousel",items:carousels[stage-2].map(i=>parts[i])});
      else if(n===7)stages.push({id,kind:"pve",items:drops[stage-2].map(i=>parts[i])});
      else stages.push({id,kind:"pvp",options:choices[id]});
    }
  }
  // Stage base only. Surviving enemy units are counted by the battle report.
  const stageDamage=id=>[0,0,2,6,7,10,12][Number(id.split("-")[0])];
  const effects = {
    "贪财":{gold:7,stageGold:7}, "贪财+":{gold:13,stageGold:7},
    "投资+":{gold:26,investment:1}, "投资++":{gold:45,investment:1},
    "高级贷款":{gold:24}, "高级贷款+":{gold:33}, "获得21金币":{gold:21},
    "D个痛快！":{rolls:10}, "四分之四拍":{gold:4,rolls:4},
    "英勇福袋":{gold:6}, "英勇福袋+":{gold:8}, "英勇福袋++":{gold:14},
    "新纪元":{xp:4,rolls:3,stageXP:4,stageRolls:3}, "新纪元+":{xp:8,rolls:3,stageXP:8,stageRolls:3},
    "救生员值班中":{unit:"雷克顿",copies:1}, "刷新.exe":{unit:"吉格斯",copies:3,rolls:2,stageRolls:2},
    "DD街区":{gold:2,rollsPerRound:1}, "DD街区+":{gold:8,rollsPerRound:1},
    "贸易中心":{rolls:16,rollsPerRound:3}, "升级咯！":{xp:8,buyBonus:2},
    "对冲基金":{gold:22,cap:10}, "存心失利":{lossGold:2,lossRolls:1},
    "耐心学习":{winXP:2,lossXP:3}, "摇钱树":{gold:7,goldPerRound:7},
    "时间跳跃":{closed:3}, "潘朵拉的装备 II":{gold:1},
    "潘朵拉的装备 II+":{gold:4}, "潘朵拉的装备 II++":{gold:7}
  };
  function bonus(s,key){
    return Object.values(s.picks).reduce((sum,name)=>sum+(effects[name]?.[key]||0),0);
  }
  function gainXP(s,amount){
    s.xp+=amount;
    while(s.level<10 && s.xp>=rules.thresholds[s.level]){
      s.xp-=rules.thresholds[s.level++];
    }
  }
  // Immediate rewards only. Names are keyed to the bundled Chinese tooltips.
  // Random outcomes have their own stream and are NEVER sampled by advise().
  const gifts={
    "暴击符文":{gold:8},"暴击符文+":{gold:14},"手气不错+":{gold:18,flip:6},
    "获得28金币":{gold:28},"知识下载":{xp:20},"知识下载 II":{xp:30},
    "一枝独秀":{units:["瑟提","凯隐","伊泽瑞尔"]},
    "风暴聚集":{units:["奥拉夫","纳尔","卡尔萨斯"]},
    "丶掷骰犭王人灬":{units:["奇亚娜"]},
    "举高点，提伯斯！我看不到舞台":{units:["安妮"],unlock:"提伯斯"},
    "叫嚣着狂乱的极致":{units:["妮蔻","莉莉娅"]},
    "夜空正被点亮":{units:["伊莉丝","芸阿娜","安妮"]},
    "各绽异彩，光芒万丈":{units:["伊莉丝","芸阿娜","安妮"]},
    "在剧院中永生":{units:["卡特琳娜","烈娜塔·戈拉斯克"]},
    "生涯规划+":{units:["蕾欧娜"]},
    "别再错过":{allOnes:true},
    "一二二三":{costs:[1,1,2,2,3]},"纷乱头脑":{costs:[1,1,1,1]},
    "弈子空投":{costs:[2,2,2]},"弈子配送":{costs:[2,2,2]},"弈子配送+":{costs:[3,3,3]},
    "征战之路":{star:2},"生日聚会":{star:2},"博弈开启":{star:2,gold:1},
    "前线地基":{star:1,tank:true},"后排蓝图":{costs:[3],tank:false},
    "镀金钢铁":{costs:[5,5]},"双排":{costs:[5,5],pair:true},
    "认知过载":{star:1,costs:[2,3,3],gold:11,xp:1,rolls:1},
    "奢侈品订购":{star:1,costs:[5],gold:5},
    "扩展包":{budget:12,min:3},"扩展包+":{budget:18,min:4},"扩展包++":{budget:26,min:5},
    "手气不错":{gold:12,flip:4},"顶尖构筑":{rolls:10},"物尽其用+":{gold:4,xp:10},
    "资本利得 II":{gold:3},"不拘一格":{gold:5},"潘朵拉的备战席":{gold:1},
    "团队建设":{items:["次级英雄复制器"]},
    "英勇福袋":{items:["次级英雄复制器","次级英雄复制器"]},
    "英勇福袋+":{items:["次级英雄复制器","次级英雄复制器"]},
    "英勇福袋++":{items:["次级英雄复制器","次级英雄复制器"]},
    "黑铁资产":{gold:3,anvil:"散件"},"便携锻炉":{anvil:"神器"},"甜点":{anvil:"神器"},
    "光明圣物":{anvil:"光明",items:["装备拆卸器"]},
    "幸运手套+":{items:["拳套","拳套"]},"厨神阿福":{items:["金铲铲"]},
    "源计划植入":{items:["暴风大剑"]},"一波带走俩":{items:["鬼索的狂暴之刃"]},
    "1个霸符，2个霸符":{items:["红霸符","蓝霸符","英雄复制器"]},
    "单身板甲":{items:["石像鬼石板甲"]},"炽天使之拥":{items:["大天使之杖"]},
    "救赎盔甲":{items:["振奋盔甲"]},"承诺之护":{items:["圣盾使的誓约"]},
    "悬枪济世":{items:["海克斯科技枪刃"]},"心之钢":{items:["坚定之心"]},
    "窃贼帮派":{items:["窃贼手套"]},"光明无赖":{items:["光明版窃贼手套"]},
    "兹若特传送门":{items:["兹若特传送门"]},
    "装备百宝袋":{gear:"成装"},"打捞桶+":{gear:"成装"},"纺织魔法":{parts:1},
    "潘朵拉的装备":{parts:1},"潘朵拉的装备 II":{parts:2},"潘朵拉的装备 II+":{parts:2},
    "潘朵拉的装备 II++":{parts:2},"潘朵拉的装备 III":{gear:"光明"},
    "小小福袋":{parts:2},"大百宝袋":{parts:3,gold:2,items:["装备重铸器"]},
    "可大可小":{gold:4,parts:4,items:["金制装备拆卸器"]},
    "阿福的百宝袋":{gold:5,parts:3,items:["金铲铲"]},
    "三幻神":{gear:"纹章"},"节外生枝":{gear:"纹章"}
  };
  for(const [name,a] of Object.entries(catalog.guide.pool))if(a.gift)gifts[name]=a.gift;
  function giftItem(s,item){
    if(parts.includes(item))s.bag.push(item);
    else if(catalog.items[item].kind==="道具")s.tools.push(item);
    else s.made.push(item);
    s.actions.push("获得"+item);
  }
  function giftUnit(s,n,num=1){
    const amount=Math.min(num,available(s,n));
    if(amount>0){addCopies(s,n,amount);s.actions.push("获得"+n+" ×"+amount)}
  }
  function fixedGift(s,name){
    const e=gifts[name];
    if(!e)return;
    if(e.gold){s.gold+=e.gold;s.actions.push("金币 +"+e.gold)}
    if(e.xp){gainXP(s,e.xp);s.actions.push("经验 +"+e.xp)}
    if(e.rolls){s.free+=e.rolls;s.actions.push("免费刷新 +"+e.rolls)}
    for(const n of e.allOnes?ordinary(1):e.units||[])giftUnit(s,n);
    if(e.unlock&&!isOpen(s,e.unlock))unlock(s,e.unlock);
    for(const item of e.items||[])giftItem(s,item);
  }
  function claim(s,name){
    if(s.mode!=="random")return;
    const e=gifts[name];
    if(!e)return;
    function unit(cost,num=1){
      const pool=ordinary(cost).filter(n=>available(s,n)>=num&&
        (e.tank===undefined||heroes[n].role.endsWith("Tank")===e.tank));
      if(pool.length)giftUnit(s,take(s,pool,"giftSeed"),num);
      else {s.gold+=cost*num;s.actions.push("库存不足，折算 "+cost*num+" 金")}
    }
    function itemPool(kind){
      return kind==="散件"?parts.slice(0,8):Object.keys(catalog.items).filter(n=>catalog.items[n].kind===kind);
    }
    if(e.star)unit(e.star,3);
    for(const cost of e.costs||[])unit(cost);
    if(e.budget){
      unit(e.min);
      for(let left=e.budget-e.min;left>0;){
        const cost=1+Math.floor(random(s,"giftSeed")*Math.min(e.min,left));
        unit(cost);left-=cost;
      }
    }
    if(e.flip&&random(s,"giftSeed")<.5){s.gold+=e.flip;s.actions.push("正面 +"+e.flip+" 金")}
    for(let i=0;i<e.parts;i++)giftItem(s,take(s,itemPool("散件"),"giftSeed"));
    if(e.pair){
      const part=take(s,itemPool("散件"),"giftSeed");
      giftItem(s,part);giftItem(s,part);
    }
    if(e.gear)giftItem(s,take(s,itemPool(e.gear),"giftSeed"));
    if(e.anvil){
      const pool=itemPool(e.anvil);
      s.anvils.push(Array.from({length:e.anvil==="光明"?5:4},()=>take(s,pool,"giftSeed")));
      s.actions.push("获得"+e.anvil+"锻造器");
    }
  }
  // Practice exercises may only have the stage defaults. Keep their displayed
  // options, recommendations and the actual draw on exactly the same list.
  function currentOffers(s){
    if(s.offers?.[s.index])return s.offers[s.index];
    if(s.mode==="random")return [];
    const defaults=stages[s.index]?.options||[],pool=eligible(s);
    const used=new Set(defaults),augments=catalog.guide.pool;
    return defaults.map(n=>{
      if(pool.includes(n))return n;
      const replacement=pool.find(k=>!used.has(k)&&augments[k].rarity===augments[n].rarity);
      used.add(replacement);
      return replacement;
    });
  }
  function refreshHistory(s){
    if(s.refreshes)return s.refreshes.map(entry=>({...entry}));
    if(!s.skipped)return [];
    // Through 0.11 only slot -> discarded name was stored. The action log
    // retains the order, except in old pre-pick snapshots.
    const names=currentOffers(s);
    const at=entry=>s.actions?.findIndex(a=>a.startsWith("更换强化选项 "+entry.from+" → "))??-1;
    return Object.entries(s.skipped).map(([slot,from])=>({slot:+slot,from,to:names[slot]}))
      .sort((a,b)=>at(a)-at(b));
  }
  function refreshPool(s){
    if(!pending(s))return [];
    const names=currentOffers(s),pool=catalog.guide.pool;
    const tier=pool[names[0]]?.rarity;
    if(!tier||names.length!==3||new Set(names).size!==3||names.some(n=>pool[n]?.rarity!==tier))return [];
    const seen=new Set(names);
    for(const {from,to} of refreshHistory(s)){seen.add(from);seen.add(to)}
    return eligible(s).filter(n=>pool[n].rarity===tier&&!seen.has(n));
  }
  function unused(s,slot){
    return Number.isInteger(slot)&&slot>=0&&slot<3&&!refreshHistory(s).some(e=>e.slot===slot);
  }
  function canRefresh(s,slot){
    return unused(s,slot)&&refreshPool(s).length>0;
  }
  function reroll(state,slot,manualName){
    if(!pending(state)||!unused(state,slot))throw Error("该强化无法刷新");
    const possible=refreshPool(state);
    if(!possible.length)throw Error("没有候选强化");
    if(manualName!==undefined&&!possible.includes(manualName))throw Error("请选择本轮尚未出现的同级强化");
    const s=structuredClone(state),names=currentOffers(s).slice(),from=names[slot];
    // Recording an observed result never advances the simulation's RNG.
    if(manualName===undefined)s.rerollSeed??=stream(s.initialSeed??s.seed??0,7);
    const to=manualName??take(s,possible,"rerollSeed");
    s.refreshes=[...refreshHistory(s),{slot,from,to}];
    (s.skipped??={})[slot]=from;
    names[slot]=to;
    (s.offers??={})[s.index]=names;
    (s.actions??=[]).push("更换强化选项 "+from+" → "+to);
    return s;
  }
  function grant(s,name){
    const e=effects[name]||{};
    s.gold+=e.gold||0;
    s.actions.push(name+(e.gold?" +"+e.gold:""));
    s.free+=e.rolls||0;
    gainXP(s,e.xp||0);
    if(e.unit){
      const amount=Math.min(e.copies,Math.max(0,available(s,e.unit)));
      if(amount)addCopies(s,e.unit,amount);
      s.actions.push("获得"+e.unit+" ×"+amount);
    }
    if(s.mode==="random")fixedGift(s,name);
    if(s.mode==="random"&&name==="四分之四拍"&&s.hp<100){
      const heal=Math.min(4,100-s.hp);
      s.hp+=heal;
      s.actions.push("生命 +"+heal);
    }
    if(e.closed){s.closed=e.closed;s.shop=[];s.locked=false}
  }
  // A saved RNG state makes undo + replay deterministic. Only owned copies
  // persist between shops. Within one draw reserve each displayed copy.
  function random(s,key="seed"){
    s[key]=(Math.imul(1664525,s[key])+1013904223)>>>0;
    return s[key]/4294967296;
  }
  // S19 19.2, https://www.tftiq.com/en/tables/exclusive-augments and
  // https://lolchess.gg/augments/set19/exclusive?hl=en . Only include pairs
  // playable in that order. Neither symmetry nor transitivity is implied.
  const exclusions=new Map();
  function exclude(picks,later){
    const targets=later.split(" ").map(id=>"DA_"+id);
    for(const id of picks.split(" ")){
      const key="DA_"+id;
      exclusions.set(key,[...(exclusions.get(key)||[]),...targets]);
    }
  }
  // Trait crowns and tours. Only the four opening tours have the full
  // cross-trait list. The Heartsteel pair also interacts with Small Squad.
  for(const trait of ["Arcanist","Choreographer","DemonVision","Heartsteel","Hitmaker","IllBeats",
    "IonicSpark","Jazz","KDA","Mosher","OceanSong","Pentakill","Renegade","Swiftstriker","TrueDamage","Virtuosos"]){
    exclude("19_"+trait+"Crown","19_"+trait+"Circlet");
  }
  const tours=["Heartsteel","IonicSpark","KDA","Pentakill"].map(t=>"19_"+t+"PrismaticTour");
  exclude(tours.join(" "),[...tours.map(t=>t+"Plus"),"19_TrueDamagePrismaticTour"].join(" "));
  exclude("19_HeartsteelPrismaticTour 19_HeartsteelPrismaticTourPlus","Augment19_Heartsteel_SmallSquad");
  exclude("Augment19_Heartsteel_SmallSquad","19_HeartsteelPrismaticTourPlus");
  exclude("Augment19_Manager_ManagementTrack","Augment19_Manager_ManagementTrackPlus Augment19_Manager_StakeholderMeetingLate");
  exclude("Augment19_Manager_StakeholderMeeting","Augment19_Manager_ManagementTrackPlus");
  exclude("CookingPot","SpreadingRootsPlus TheTraitTreePlus");
  exclude("SpreadingRoots SpreadingRootsPlus TheTraitTree TheTraitTreePlus","URF");
  exclude("URF","TheTraitTreePlus");
  exclude("TraitLadder","CursedCrown SpreadingRootsPlus TheTraitTreePlus VerticalityI VerticalityII VerticalityIII");

  // Blind Boxes share display names across rounds. The DA_ IDs distinguish
  // the five versions and also cover the Destiny / Supercombobulator pairs.
  const secondDraw="VIPAccessPlus VIPAccessIIPlus SilverDestinyPlus GoldDestinyPlus PrismaticDestinyPlus PandorasBox";
  const finalDraw="VIPAccessPlusPlus SilverDestinyPlusPlus";
  exclude("VIPAccess VIPAccessII SilverDestiny GoldDestiny PrismaticDestiny",secondDraw+" "+finalDraw);
  exclude(secondDraw,finalDraw);

  // Economy, shop, bench and unit rewards.
  exclude("AdvancedLoan","AdvancedLoanPlus");
  exclude("Epoch","EpochPlus");
  exclude("LevelUp","LateGameSpecialist");
  exclude("HedgeFund Hustler","InvestedPlus InvestedPlusPlus");
  exclude("InvestedPlus","InvestedPlusPlus");
  exclude("TradeSector","TradeSectorPlus CommerceCore");
  exclude("TradeSectorPlus","CommerceCore");
  exclude("ShoppingSpree","TradeSectorPlus");
  exclude("HeroicGrabBag","HeroicGrabBagPlus HeroicGrabBagPlusPlus");
  exclude("HeroicGrabBagPlus","HeroicGrabBagPlusPlus");
  exclude("BranchingOut","BranchingOutPlus");
  exclude("ClearMind Cloning ClutteredMind Expedition","PandorasBench");
  exclude("BuildABud DoubleTrouble WorththeWait WorththeWaitII","18_WeightTheWorth");
  exclude("NoScoutNoPivot","Dummify PandorasBox Recombobulator");
  exclude("Pinata","Dummify");
  exclude("BonusGift","ConstructACompanion");
  exclude("BonusGift BonusGiftPlus","ForgeAFriend MissedConnections");

  // Items, anvils and dummies.
  exclude("AllThatShimmers","AllThatShimmers+");
  exclude("TacticiansKitchen","Royalties");
  exclude("OneBuffTwoBuff","MaxBuild");
  exclude("BoosterPackPlus","PlotArmor");
  exclude("BandOfThieves","BandOfThievesIIPlus BandOfThievesIIPlusPlus");
  exclude("BandOfThievesII","BandOfThieves BandOfThievesIIPlus BandOfThievesIIPlusPlus");
  exclude("BandOfThievesIIPlus","BandOfThieves BandOfThievesIIPlusPlus");
  exclude("ForgedInStrength LatentForge","NestingAnvils NestingAnvilsPlus PortableForge SweetTreats");
  exclude("NestingAnvils","NestingAnvilsPlus PortableForge SweetTreats");
  exclude("PortableForge","NestingAnvils NestingAnvilsPlus SweetTreats");
  exclude("SweetTreats","NestingAnvilsPlus PortableForge");
  exclude("Flexible","SalvageBinPlus TheTraitTreePlus URF");
  exclude("Flexible Slammin PandorasItemsIIMinus","PandorasItemsI PandorasItemsIII PandorasItemsIIPlus PandorasItemsIIPlusPlus");
  exclude("PandorasItemsIIMinus","SlamminPlus");
  exclude("PandorasItemsI","PandorasItemsIII PandorasItemsIIPlus PandorasItemsIIPlusPlus SlamminPlus");
  exclude("PandorasItemsIII","PandorasItemsI PandorasItemsIIPlus PandorasItemsIIPlusPlus SlamminPlus");
  exclude("PandorasItemsIIPlus SlamminPlus","PandorasItemsI PandorasItemsIIPlusPlus");
  exclude("CraftedCrafting","SalvageBinPlus");
  exclude("DeadlierBlades DeadlierCaps","SalvageBinPlus SoloPlate SpiritOfRedemption");
  // TFTIQ 19.2 omits Spirit Of Redemption for Heart Of Steel. Keep the
  // narrower list while the two sources disagree on this specific pair.
  exclude("HeartOfSteel","SalvageBinPlus SoloPlate");
  exclude("SeraphimsStaff","SoloPlate SpiritOfRedemption");
  exclude("SoloPlate","SpiritOfRedemption TwinGuardians");
  exclude("SpiritOfRedemption","SoloPlate");
  exclude("CryMeARiver PromisedProtection LuckyGloves","MakeshiftArmorI MakeshiftArmorII");
  exclude("MakeshiftArmorI MakeshiftArmorII LuckyGloves","LuckyGlovesPlus");
  exclude("MakeshiftArmorI MakeshiftArmorII GoodForSomethingI","CyberneticImplants_Gold CyberneticUplink_Gold");

  // Combat and positioning.
  exclude("CelestialBlessingI","CelestialBlessingII CelestialBlessingIII");
  exclude("CelestialBlessingII","CelestialBlessingI CelestialBlessingIII");
  exclude("CelestialBlessingIII","CelestialBlessingI CelestialBlessingII");
  exclude("ElectrochargeI","ElectrochargeII");
  exclude("ElectrochargeII","ElectrochargeI");
  exclude("JeweledLotus_I","JeweledLotus_II");
  exclude("JeweledLotus_II","JeweledLotus_I");
  const duets="DangerousDuet DangerousDuetII DangerousDuetIII",hugs="GroupHugI GroupHugII";
  exclude("BoxingLessons InfinityProtection GlassCannon_Gold GlassCannon_Silver HoldTheLine",duets+" "+hugs);
  exclude(duets+" "+hugs,"BoxingLessons GlassCannon_Gold GlassCannon_Silver HoldTheLine");
  exclude(duets,hugs);
  exclude(hugs,duets);
  exclude("GlassCannon_Gold","GlassCannon_Silver");
  exclude("GlassCannon_Silver","GlassCannon_Gold");
  exclude("HoldTheLine","TwinGuardians");
  exclude("TwinGuardians","HoldTheLine");

  // The guide defines availability (including the seven 2-1 hero augments).
  // Preserve the pool's order so the same seed yields the same draw.
  const byRound=new Map(),pool=catalog.guide.pool;
  for(const [key,a] of Object.entries(pool)){
    for(const round of a.rounds){
      if(!byRound.has(round))byRound.set(round,[]);
      byRound.get(round).push(key);
    }
  }
  function eligible(s){
    const round=stages[s.index]?.id;
    if(!stages[s.index]?.options)return [];
    const blocked=new Set();
    for(const [index,key] of Object.entries(s.picks)){
      const id=pool[key]?.id;
      if(+index>=s.index||!id)continue;
      blocked.add(id);
      for(const other of exclusions.get(id)||[])blocked.add(other);
    }
    return (byRound.get(round)||[]).filter(key=>!blocked.has(pool[key].id));
  }
  // Shop rolls must not change PvE drops, augment choices or carousel contents.
  function stream(seed,salt){
    let v=(seed+salt)>>>0;
    v=Math.imul(v^(v>>>16),0x21f0aaad);
    v=Math.imul(v^(v>>>15),0x735a2d97);
    return (v^(v>>>15))>>>0;
  }
  function take(s,items,key){
    return items.splice(Math.floor(random(s,key)*items.length),1)[0];
  }
  // S19 joint tier frequencies from TFT Academy, conditioned on past tiers.
  const tierPatterns=[
    ["001",5],["002",5],["011",12],["012",5],["022",1],
    ["101",18],["102",2],["111",22],["112",12],["120",6],["121",10],["122",1],
    ["201",4],["202",1],["211",2],["212",1],["221",1],["222",1]
  ];
  function dealAugments(s){
    const tiers=["白银","黄金","棱彩"],pool=catalog.guide.pool;
    const prior=s.naturalTiers||"";
    const options=tierPatterns.filter(([p])=>p.startsWith(prior));
    let ticket=random(s,"offerSeed")*options.reduce((v,[,w])=>v+w,0);
    const pattern=options.find(([,w])=>(ticket-=w)<0)?.[0];
    s.naturalTiers=prior+pattern[prior.length];
    const last=Object.values(s.picks).at(-1);
    const shift=last==="强化之能量"?1:["高级贷款","高级贷款+"].includes(last)?-1:0;
    const tier=tiers[Math.min(2,Math.max(0,Number(pattern[prior.length])+shift))];
    const possible=eligible(s).filter(n=>pool[n].rarity===tier);
    s.offers[s.index]=Array.from({length:3},()=>take(s,possible,"offerSeed"));
  }
  const ordinary=cost=>Object.keys(heroes).filter(n=>heroes[n].cost===cost&&!heroes[n].locked);
  function carousel(s){
    const stage=Number(stages[s.index].id[0]);
    const roll=random(s,"carouselSeed");
    // Nine visible choices, without simulated opponent pick order.
    const costs=stage===2?(roll<.92?"122223333":roll<.97?"222233333":"333333333"):
      stage===3?(roll<.9?"122233344":"333344444"):
      roll<.8?"122334455":roll<.9?"334455555":roll<.95?"444455555":"444444444";
    const gear=stage<5?parts.slice(0,8):Object.keys(catalog.opening.items);
    if(stage<5)gear.push(random(s,"carouselSeed")<.15?take(s,parts.slice(8),"carouselSeed"):take(s,gear.slice(),"carouselSeed"));
    else if(random(s,"carouselSeed")<.5){
      const pool=parts.slice(0,8);
      while(gear.length>4)take(s,gear,"carouselSeed");
      for(let i=0;i<5;i++)gear.push(take(s,pool,"carouselSeed"));
    }
    const taken=new Set(),result=[];
    for(const cost of costs){
      const names=ordinary(+cost).filter(n=>!taken.has(n)&&available(s,n)>0);
      if(!names.length)continue;
      const unit=take(s,names,"carouselSeed");
      taken.add(unit);
      result.push({unit,item:take(s,gear,"carouselSeed")});
    }
    return result;
  }
  function randomStart(seed=globalThis.crypto?.getRandomValues(new Uint32Array(1))[0]??Math.floor(Math.random()*4294967296)){
    if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error("种子无效");
    const pool=ordinary(1),starter=pool[Math.floor(stream(seed,1)/4294967296*pool.length)];
    return {version:2,mode:"random",index:0,initialSeed:seed,starter,
      seed:stream(seed,2),giftSeed:stream(seed,6),rerollSeed:stream(seed,7),lootSeed:stream(seed,3),offerSeed:stream(seed,4),carouselSeed:stream(seed,5),
      held:[starter],owned:{[starter]:1},bag:[],made:[],tools:[],anvils:[],offers:{},picks:{},focus:"",
      hp:100,gold:2,level:1,xp:0,streak:0,free:0,shop:[],locked:false,closed:0,log:[],openingGold:2,actions:[]};
  }
  const copies=n=>rules.copies[Math.min(5,heroes[n].cost)];
  const isOpen=(s,n)=>!heroes[n].locked||!!s.owned[n]||!!s.unlocked?.includes(n);
  const pending=s=>!!stages[s.index]?.options&&!s.picks[s.index];
  const visibleShop=s=>planning(s)&&!s.closed?s.shop:[];
  // A shop locked last round still reserves its copies, even while the
  // augment screen is open. No new cards are drawn or reserved on that screen.
  const available=(s,n)=>copies(n)-(s.pooled?.[n]||0)-(s.outside?.[n]||0)-
    (s.hp===0&&s.lobby?0:(s.owned[n]||0)+(s.carriedShop||visibleShop(s)).filter(x=>x===n).length);
  function addCopies(s,n,num){
    if(!s.owned[n])s.held.push(n);
    s.owned[n]=(s.owned[n]||0)+num;
  }
  function unlock(s,n){
    (s.unlocked??=[]).push(n);
    (s.guarantees??=[]).push(n);
    s.actions.push("解锁"+n);
  }
  function unlockBlock(s,n){
    const u=catalog.opening.unlocks[n];
    if(!u||isOpen(s,n))return "已解锁";
    if(n==="萨勒芬妮")return s.index>=6?"已错过 2-4 时限":"刷新进度 "+(s.earlyRolls||0)+"/4";
    if(s.level<u.level)return "需 "+u.level+" 级";
    if(n.startsWith("阿卡丽")&&isOpen(s,n==="阿卡丽·真实"?"阿卡丽·KDA":"阿卡丽·真实"))return "另一形态已解锁";
    if(n==="可酷伯"&&!(s.owned.吉格斯>=3))return "缺二星吉格斯";
    if(n==="提伯斯"&&!(s.owned.安妮>=3))return "缺二星安妮";
    const gate={
      "艾希":[1,["海之歌"]],"莎弥拉":[1,["古典乐","非主流","花式射手"]],
      "伊芙琳":[3,["K/DA","非主流"]],"凯尔":[4,["五杀乐队","迅击鼓手"]],
      "拉露恩":[4,["心之钢","天才"]],"金克丝":[1,["离子火花","音乐制作人"]],
      "扎克":[5,["海之歌","主宰"]],"薇恩":[5,["摇滚恶魔","花式射手"],true],
      "亚索":[6,["真实伤害","舞者"],true],"莫德凯撒":[9,["五杀乐队"],true],
      "阿卡丽·KDA":[12,["K/DA"],true]
    }[n];
    if(gate){
      const [min,tags,stars]=gate;
      const units=s.held.filter(h=>heroes[h].traits.split(" / ").some(t=>tags.includes(t)));
      const progress=units.map(h=>!stars?1:s.owned[h]>=9?3:s.owned[h]>=3?2:1)
        .sort((a,b)=>b-a).slice(0,s.level).reduce((a,b)=>a+b,0);
      if(progress<min)return "现有 "+progress+"/"+min+(stars?" 星":" 人");
    }
    if(n==="厄斐琉斯"&&!(s.owned.拉露恩>=3||s.owned.永恩>=3))return "缺二星搭档";
    if(n==="洛"&&s.streak<4&&s.streak>-3)return "连胜败不足";
    const items=({"可酷伯":1,"提伯斯":1,"艾希":2,"莎弥拉":2,"金克丝":3})[n];
    if(items&&s.made.length+s.bag.length<items)return "缺装备";
    return "";
  }
  // The first roll following each confirmed unlock reserves its last slot.
  function refresh(s){
    const tiers=Array.from({length:5},()=>[]);
    for(const [n,h] of Object.entries(heroes))if(isOpen(s,n)&&!(s.mode==="random"&&s.owned[n]>=9))tiers[Math.min(5,h.cost)-1].push(n);
    s.shop=[];
    const last=s.guarantees?.shift();
    const left=tiers.map(names=>names.map(n=>Math.max(0,available(s,n)-Number(n===last))));
    for(let slot=0;slot<(last?4:5);slot++){
      let roll=random(s)*100;
      const i=rules.odds[s.level].findIndex(p=>(roll-=p)<0);
      let draw=random(s)*left[i].reduce((a,b)=>a+b,0);
      const j=left[i].findIndex(k=>(draw-=k)<0);
      s.shop.push(j<0?null:tiers[i][j]);
      if(j>=0)left[i][j]--;
    }
    if(last)s.shop.push(available(s,last)>0?last:null);
  }
  function revealShop(s){
    if(!planning(s))throw Error("当前不可揭示商店");
    const carried=s.carriedShop;
    delete s.carriedShop;
    if(s.closed)return;
    if(carried)s.shop=carried;
    else refresh(s);
  }
  // Pre-0.8.1 saves drew a shop before the player picked. Drop that draw
  // on load, including in undo frames. Preserve an explicit, prior lock.
  function restore(s){
    if(pending(s)&&s.shop?.length){
      const actions=s.log.at(-1)?.actions||[];
      const last=actions.filter(a=>/^(锁店|解锁$|刷新|免费刷新)/.test(a)).at(-1);
      if(last==="锁店")s.carriedShop=s.shop;
      s.shop=[];
    }
    if(s.beforePick)s.beforePick.shop=[];
    if(s.firstPick)delete s.firstPick.shop;
    return s;
  }
  function scout(state,counts){
    if(state.lobby)throw Error("已按七家实有持牌计算，不重复录入");
    if(!stages[state.index]||state.index<3)throw Error("当前无法调整场外持牌");
    const outside={};
    for(const [n,num] of Object.entries(counts)){
      if(!heroes[n]||!Number.isInteger(num)||num<0||num>available({...state,outside:{}},n))throw Error("场外张数超出库存");
      if(num)outside[n]=num;
    }
    return {...state,outside,actions:[...state.actions,"场外持牌 "+(Object.entries(outside).map(([n,x])=>n+" ×"+x).join("、")||"清空")]};
  }
  function start(scenario,index=3,seed){
    if(scenario===undefined)return randomStart(seed);
    seed??=1907;
    if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error("种子无效");
    if(!starts[scenario] || !Number.isInteger(index) || index<0 || index>3)throw Error("开局无效");
    const cards=starts[scenario][1].split(" "),held=[...new Set(cards)];
    const s={version:2,index:0,scenario,seed,initialSeed:seed,held,owned:Object.fromEntries(held.map(n=>[n,cards.filter(h=>h===n).length])),
      offers:practiceOffers[scenario]?{3:practiceOffers[scenario].slice()}:{},
      bag:[],made:[],picks:{},focus:"",hp:100,gold:0,level:1,xp:0,streak:0,free:0,
      shop:[],locked:false,closed:0,log:[],openingGold:0,actions:[]};
    let state=s;
    while(state.index<index)state=advance(state);
    return state;
  }
  function planning(s){
    const r=stages[s.index];
    if(r?.kind==="opening")return s.mode==="random"&&s.index>0;
    return !!r && ["pvp","pve"].includes(r.kind) && (!r.options || !!s.picks[s.index]);
  }
  // Three copies merge into one. Count actual pieces after merging, while
  // owned keeps the underlying number of copies for odds and route checks.
  const pieces=num=>Math.floor(num/9)+Math.floor(num%9/3)+num%3;
  const space=s=>s.level+9-Object.values(s.owned).reduce((v,n)=>v+pieces(n),0);
  const canFit=(s,n)=>s.mode!=="random"||space(s)>0||s.owned[n]%3===2;
  function sale(s,n){
    const count=s.owned[n];
    const amount=s.mode!=="random"||count%3?1:count%9?3:9;
    const price=heroes[n].cost*amount-Number(amount>1&&heroes[n].cost>1);
    return {amount,price,star:amount===1?1:amount===3?2:3};
  }
  // Reserve the cheapest merges first, then fill remaining empty slots.
  // Reward overflow is retained. While full, only immediate merges can enter.
  function purchaseOrder(s,indices){
    if(s.mode!=="random"||space(s)>=indices.length)return indices;
    const left=indices.slice(),out=[],owned={...s.owned};
    let room=space(s);
    while(left.length){
      const need=i=>3-(owned[s.shop[i]]||0)%3;
      const priority=i=>left.filter(j=>s.shop[i]===s.shop[j]).length>=need(i)?need(i):4;
      left.sort((i,j)=>priority(i)-priority(j));
      const i=left.shift(),n=s.shop[i],num=owned[n]||0;
      if(room<=0&&num%3!==2)return null;
      room+=pieces(num)-pieces(num+1);
      owned[n]=num+1;out.push(i);
    }
    return out;
  }
  function act(state,action,arg){
    if(!planning(state))throw Error("当前无法操作");
    const s=structuredClone(state);
    if(["lock","roll","buy"].includes(action)&&s.closed)throw Error("商店已暂停");
    switch(action){
      case "duplicate":{
        const [tool,n]=arg;
        const i=s.tools?.indexOf(tool)??-1;
        if(i<0||!["次级英雄复制器","英雄复制器"].includes(tool)||!s.owned[n]||
            (tool==="次级英雄复制器"&&heroes[n].cost>3)||available(s,n)<1||!canFit(s,n)||s.owned[n]>=9)
          throw Error("当前无法复制");
        s.tools.splice(i,1);addCopies(s,n,1);
        s.actions.push(tool+" → "+n);
        return s;
      }
      case "unlock":
        if(unlockBlock(s,arg))throw Error("解锁条件未满足");
        unlock(s,arg);
        return s;
      case "xp":
        if(s.level>=10)throw Error("已满级");
        s.gold-=rules.xp_price;
        gainXP(s,rules.xp_amount+bonus(s,"buyBonus"));
        break;
      case "lock": s.locked=!s.locked;break;
      case "roll":
        if(s.free)s.free--;
        else s.gold-=2;
        s.locked=false;
        refresh(s);
        if(s.index<6){
          s.earlyRolls=(s.earlyRolls||0)+1;
          if(s.earlyRolls===4&&!isOpen(s,"萨勒芬妮"))unlock(s,"萨勒芬妮");
        }
        break;
      case "buy":{
        const name=s.shop[arg];
        if(!Number.isInteger(arg)||!name)throw Error("该格无法购买");
        if(!canFit(s,name))throw Error("备战席已满");
        s.gold-=heroes[name].cost;
        addCopies(s,name,1);
        s.shop[arg]=null;
        break;
      }
      case "sell":
        if(!s.held.includes(arg))throw Error("没有这张牌");
        s.gold+=sale(state,arg).price;
        s.owned[arg]-=sale(state,arg).amount;
        if(!s.owned[arg]){
          delete s.owned[arg];
          s.held=s.held.filter(n=>n!==arg);
        }
        break;
      default: throw Error("无效操作");
    }
    if(s.gold<0)throw Error("金币不足");
    const description={
      xp:"买经验",roll:state.free?"免费刷新":"刷新",lock:s.locked?"锁店":"解锁",
      buy:"买入"+state.shop[arg],sell:"卖出"+arg+(action==="sell"&&s.mode==="random"?" "+sale(state,arg).star+"★":"")
    };
    const delta=s.gold-state.gold;
    s.actions.push(description[action]+(delta?" "+(delta>0?"+":"")+delta:""));
    if(action==="xp"&&s.level>state.level)timed.levelUp(s,state.level,s.actions);
    return s;
  }
  function forge(state,item){
    if(!state.hp||!state.anvils?.[0]?.includes(item))throw Error("请选择当前锻造器内的装备");
    const s=structuredClone(state);
    s.anvils.shift();
    (parts.includes(item)?s.bag:s.made).push(item);
    if(stages[s.index])s.actions.push("锻造器 → "+item);
    else s.log.at(-1).actions.push("锻造器 → "+item);
    return s;
  }
  function enter(s,shared=false){
    const r=stages[s.index];
    if(!r){s.shop=[];s.locked=false;delete s.carriedShop;return}
    if(r.options||r.kind==="carousel"&&s.mode==="random"){
      if(!s.closed&&s.locked)s.carriedShop=s.shop;
      s.shop=[];s.locked=false;
      if(s.mode==="random"){
        if(r.options)dealAugments(s);
        else if(!shared)s.carousel=carousel(s);
      }
    }else if(s.mode==="random"){
      if(s.locked)s.carriedShop=s.shop;
      s.locked=false;
      revealShop(s);
    }else if(r.kind!=="opening"&&stages[s.index-1]?.kind!=="carousel"){
      if(!s.closed&&!s.locked)refresh(s);
      s.locked=false;
    }
  }
  // A forecast returns only the PvP accounting row, before any draw.
  function advance(state,result,damage=0,forecast=false,options={}){
    if(state.lobby&&!forecast)return lobby.advance(state,result,damage);
    const live=state.mode==="random";
    const r=stages[state.index];
    if(!r)throw Error("练习已结束");
    if(forecast&&r.kind!=="pvp")throw Error("仅可预览玩家对战");
    if(r.options&&!state.picks[state.index])throw Error("请先选择强化");
    if(r.kind==="pvp"){
      if(!["win","loss"].includes(result))throw Error("请选择胜负");
    }else if(r.kind==="carousel"){
      if(live?!(Number.isInteger(result)&&state.carousel[result]):!r.items.includes(result))throw Error("请选择本轮选秀奖励");
    }else if(result!==undefined)throw Error("非玩家战斗");
    if(!Number.isInteger(damage)||damage<0||damage>100||(result!=="loss"&&damage))throw Error("掉血应为 0 至 100 的整数");
    const s=structuredClone(state);
    const row={id:r.id,kind:r.kind,opening:s.openingGold,cash:s.gold,win:0,combat:0,
      base:0,interest:0,streakBonus:0,extra:0,xp:0,loot:[],damage:Math.min(s.hp,damage)};
    if(r.kind==="opening"&&!live){
      row.loot=[parts[starts[s.scenario][2][s.index]]];
      if(r.id==="1-4"){
        // Synthetic 2-1 baseline shared with augments.py.
        s.level=4;
        row.base=20;
        // 2-1 opens on the augment screen. The shop waits for the pick.
      }
    }else if(r.kind==="carousel"){
      if(live){
        const {unit,item}=s.carousel[result];
        if(available(s,unit)<1)throw Error("库存不足");
        addCopies(s,unit,1);row.units=[unit];
        if(parts.includes(item))row.loot=[item];
        else {s.made.push(item);row.equipment=[item]}
        delete s.carousel;
      }else row.loot=[result];
    }else{
      if(r.kind==="pvp"){
        row.result=result;
        const dir=result==="win"?1:-1;
        s.streak=dir*(Math.max(0,dir*s.streak)+1);
        s.hp-=row.damage;
        if(s.hp){
          row.win=Number(dir>0);
          if(dir<0){
            row.combat=bonus(s,"lossGold");
            s.free+=bonus(s,"lossRolls");
          }
          row.xp+=bonus(s,dir>0?"winXP":"lossXP");
        }
      }else if(live){
        loot.settle(s,row);
        for(const n of row.units)addCopies(s,n,1);
        s.tools.push(...row.tools);s.made.push(...row.equipment);
        s.anvils.push(...row.anvils);
      }else row.loot=r.items.slice();
      // Match economy.step: pay once for the next planning phase, even
      // across a carousel. Never issue income after death or the horizon.
      if(s.hp && !options.final && s.index+1<stages.length){
        row.base=live?([2,3,4][s.index]??5):r.id==="2-1"?4:5;
        row.interest=Math.min(Math.floor((s.gold+row.win+row.combat+(row.bonusGold||0))/10),bonus(s,"cap")||rules.interest_cap);
        row.streakBonus=[2,5,6].filter(k=>Math.abs(s.streak)>=k).length;
        row.extra=bonus(s,"goldPerRound");
        s.free+=bonus(s,"rollsPerRound");
        if(r.kind==="pve"){
          row.extra+=bonus(s,"stageGold");
          row.xp+=bonus(s,"stageXP");
          s.free+=bonus(s,"stageRolls");
        }
        row.xp+=2;
        if(s.closed && --s.closed===0)row.xp+=32;
        gainXP(s,row.xp);
      }
    }
    if(r.id==="2-1")s.endFirst={...s.owned};
    if(r.id==="2-7")s.endTwo={...s.owned};
    s.gold+=row.win+row.combat+row.base+row.interest+row.streakBonus+row.extra+(row.bonusGold||0);
    if(s.hp&&!options.final&&r.kind!=="carousel"&&stages[s.index+1]&&bonus(s,"investment"))
      s.free+=Math.max(0,Math.min(3,Math.floor(s.gold/10)-5));
    s.bag.push(...row.loot);
    if(live&&!forecast&&!options.final&&s.hp&&stages[s.index+1]&&r.kind!=="carousel"){
      timed.settle(s,row);
      if(s.level>state.level){
        const receipt=[];
        timed.levelUp(s,state.level,receipt);
        if(receipt.length)(row.delayed??=[]).push(...receipt);
      }
    }
    s.log.push({...row,actions:s.actions,gold:s.gold,hp:s.hp,level:s.level,progress:s.xp,free:s.free});
    if(forecast)return s.log.at(-1);
    s.actions=[];
    s.openingGold=s.gold;
    s.index=s.hp?s.index+1:stages.length;
    delete s.beforePick;delete s.skipped;delete s.refreshes;delete s.pickReceipt;
    if(!options.defer)enter(s);
    return s;
  }
  return {stages,enter,carousel,copies,stageDamage,starts,parts,start,randomStart,advance,forge,eligible,act,space,sale,canFit,purchaseOrder,planning,pending,visibleShop,revealShop,restore,grant,claim,currentOffers,refreshPool,refreshHistory,canRefresh,reroll,bonus,effects,gifts,available,scout,isOpen,unlockBlock};
})();
