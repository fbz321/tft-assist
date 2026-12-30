const assert=require("node:assert/strict");
const {test}=require("node:test");
const fs=require("node:fs"),vm=require("node:vm");
const src="data loot timed rounds opening model rivals duel arena contest lobby augmentfit valuation hexcontext hexplan"
  .split(" ").map(n=>fs.readFileSync("outputs/tft-assist/"+n+".js","utf8")).join("\n");
const {lab,hexContext,valuation,hexPlan}=vm.runInNewContext(src+";({lab,hexContext,valuation,hexPlan})",{structuredClone});
const names=new Map(Object.entries(lab.augments).map(([name,a])=>[a.id,name]));
const state=(round,owned={},attrs={})=>({...hexContext.create(round),ratingsOnly:false,owned,held:Object.keys(owned),...attrs});
const rate=(s,id)=>valuation.rate(s,names.get("DA_"+id));
const score=(s,id)=>rate(s,id).score;
const reasons=(s,id)=>rate(s,id).reasons.join(" ");

test("hero evaluations honor transformed builds, known pairs, live rivals and the blind shop",()=>{
  const id="Kennen19_HeroAugment";
  const s=state("2-1",{凯南:2,奇亚娜:1,赛娜:1},{bag:["无用大棒","拳套"]});
  assert.match(reasons(s,id),/凯南.*对子/);
  assert.match(reasons(s,id),/珠光护手/);
  assert.ok(score(s,id)>score({...s,bag:["锁子甲","锁子甲"]},id));
  assert.ok(score(s,id)>score(state("2-1",{奥拉夫:2,纳尔:1}),id));
  const live={owned:{凯南:5},hp:45,seat:3,field:["凯南"]};
  const lobby={bots:[live,{...live,hp:0,seat:5,owned:{凯南:15}}]};
  const manual={...s,outside:{凯南:5}};
  for(const entity of [s,live])for(const key of ["shop","pooled","seed","giftSeed","carriedShop"])
    Object.defineProperty(entity,key,{enumerable:true,get(){throw Error("hidden "+key)}});
  const scouted=state("2-1",s.owned,{bag:s.bag,lobby});
  assert.ok(score(s,id)>score(scouted,id));
  assert.equal(score(scouted,id),score(manual,id));
  assert.match(reasons(scouted,id),/场外已有 5 张/);
  assert.match(reasons({...manual,outside:{凯南:22}},id),/回池/);
});

test("fixed emblem grants count named units, distinct holders, board slots and K/DA stars",()=>{
  const id="19_KDACrown";
  const s=state("2-1",{妮蔻:2,凯南:3});
  // One gifted Neeko upgrades a pair. Gragas adds a star. An emblem on
  // two-star Kennen reaches five, but the same board at level 2 reaches four.
  assert.match(reasons(s,id),/5 总星级.*开 5/);
  assert.match(reasons({...s,level:2},id),/4 总星级.*开 3/);
  assert.match(reasons(state("2-1",{妮蔻:2}),id),/3 总星级/);
  const jazz="19_JazzCirclet";
  const two=state("3-2",{加里奥:1,凯南:3});
  assert.match(reasons(two,jazz),/爵士乐.*开 4/);
  assert.match(reasons({...two,made:["爵士乐纹章"]},jazz),/爵士乐.*开 4/);
  assert.match(reasons(state("3-2",{凯南:1}),"Augment19_Manager_ManagementTrack"),/经纪人.*开 2/);
});

test("tours reward existing potential without assuming distinct prizes or ignoring late danger",()=>{
  const id="19_TrueDamagePrismaticTour";
  const s=state("4-2",{凯南:3,艾克:1,奇亚娜:1,赛娜:1});
  const poor=state("4-2",{奥拉夫:2,纳尔:3});
  assert.ok(score(s,id)>score(poor,id));
  assert.ok(score(s,id)>score({...s,hp:12},id));
  assert.match(reasons(s,id),/人数 4.*目标 5/);
  assert.match(reasons({...s,hp:12},id),/12 血/);
  assert.equal(score({...s,ratingsOnly:true},id),score({...poor,hp:10,ratingsOnly:true},id));
  const kda=state("3-2",{莉莉娅:9,妮蔻:9,古拉加斯:3});
  assert.match(reasons(kda,"19_KDAPrismaticTourPlus"),/总星级 8.*目标 21/);
});

test("each blind box prices its own guaranteed fee and possible lost interest",()=>{
  for(const [id,fee] of Object.entries({VIPAccess:5,VIPAccessPlus:8,VIPAccessPlusPlus:14,
    VIPAccessII:8,VIPAccessIIPlus:12})){
    const a=lab.augments[names.get("DA_"+id)];
    const s=state(a.rounds[0],{},{gold:40});
    assert.match(reasons(s,id),new RegExp("扣 "+fee+" 金后剩 "+(40-fee)+" 金.*利息"));
    assert.ok(score({...s,gold:80},id)>score({...s,gold:2},id));
  }
  const picks={3:names.get("DA_Hustler")};
  assert.doesNotMatch(reasons(state("3-2",{},{gold:40,picks}),"VIPAccessPlus"),/利息/);
});

test("health, existing reroll targets and a three-cost budget affect risky choices",()=>{
  const id="ThreeStepsAhead",s=state("4-2",{伊芙琳:7});
  assert.ok(score(s,id)>score({...s,hp:10},id));
  assert.match(reasons({...s,hp:10},id),/0 次/);
  assert.match(reasons(s,"DuplicatorDeal"),/无法再升三星/);
  const duo="19_HundredPercentChanceOfSlay",early=state("3-2",{卡莎:2,伊芙琳:1});
  assert.ok(score(early,duo)>score({...early,gold:7},duo));
  assert.ok(score(early,duo)>score({...early,outside:{伊芙琳:4}},duo));
});

test("trait requirements distinguish active bands, high verticals and unlockable units",()=>{
  const many=state("3-2",{凯隐:1,瑟提:1,奎桑提:1,伊泽瑞尔:1});
  const small=state("3-2",{凯隐:1,瑟提:1,伊泽瑞尔:1});
  const id="Augment19_Heartsteel_SmallSquad";
  assert.ok(score(many,id)<score(small,id));
  const two=state("3-2",{凯隐:1,瑟提:1,伊泽瑞尔:1,卡尔萨斯:1,纳尔:1,奥拉夫:1});
  assert.ok(score(two,"BattleOfTheBands")>score(many,"BattleOfTheBands"));
  const unlocked=state("3-2",{伊芙琳:1,艾希:1,提伯斯:1});
  assert.match(reasons(unlocked,"19_RareCollection"),/3 名不同的可解锁弈子/);
  assert.ok(score(unlocked,"19_RareCollection")>score(many,"19_RareCollection"));
});

test("reroll alternatives and displayed offers use identical contextual evaluations",()=>{
  const s=state("2-1",{奥拉夫:2,纳尔:1},{made:["鬼索的狂暴之刃"]});
  const target=names.get("DA_Olaf19_HeroAugment"),rarity=lab.augments[target].rarity;
  const other=lab.available(s).filter(n=>n!==target&&lab.augments[n].rarity===rarity);
  const initial=lab.setOffers(s,other.slice(0,3));
  const pool=hexPlan.analyze(initial).pool.find(x=>x.name===target);
  const shown=hexPlan.analyze(lab.setOffers(s,[target,...other.slice(0,2)])).cards[0];
  assert.equal(pool.score,shown.score);
  assert.deepEqual(pool.reasons,shown.reasons);
  assert.match(pool.reasons.join(" "),/鬼索的狂暴之刃/);
});
