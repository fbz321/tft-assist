const assert=require("node:assert/strict");
const {test}=require("node:test");
const fs=require("node:fs"),vm=require("node:vm");
const files=["outputs/tft-assist/data.js","extension/rounds.js","extension/timed.js"];
const src=files.map(file=>fs.readFileSync(file,"utf8")).join("\n");
const {rounds,catalog,timed}=vm.runInNewContext(src+";({rounds,catalog,timed})",{structuredClone});
const index=id=>rounds.stages.findIndex(r=>r.id===id);
function picked(name,id="2-1"){
  const s=rounds.randomStart(3);
  assert.ok(catalog.guide.pool[name].rounds.includes(id));
  s.index=index(id);
  s.picks[s.index]=name;
  rounds.grant(s,name);
  rounds.claim(s,name);
  s.bag.push(...catalog.guide.pool[name].grants.map(i=>rounds.parts[i]));
  return s;
}
function tick(s,id){
  s.index=index(id);
  const row={id,kind:rounds.stages[s.index].kind};
  timed.settle(s,row);
  return row.delayed||[];
}
const count=(s,cost)=>s.held.filter(n=>catalog.heroes[n].cost===cost)
  .reduce((total,n)=>total+s.owned[n],0);

test("apprentices count the fight on the pick round, but skip the carousel",()=>{
  for(const [name,first,later] of [["坦克学徒","巨人腰带","负极斗篷"],["法师学徒","女神之泪","无用大棒"],
    ["射手学徒","反曲之弓","暴风大剑"],["战士学徒","拳套","锁子甲"]]){
    const s=picked(name,"3-2");
    for(const id of ["3-2","3-3","3-4"])assert.equal(tick(s,id).length,0);
    assert.deepEqual([...s.bag],[first]);
    assert.ok(tick(s,"3-5")[0].includes(later));
    assert.equal(tick(s,"3-6").length,0);
    assert.deepEqual([...s.bag],[first,later]);
    assert.equal(s.timedSeed,undefined);
  }
});
test("only PvP fights grant repeated world tour and one-off tool or anvil rewards",()=>{
  const team=picked("团队建设","3-2");
  for(const id of ["3-2","3-3","3-4","3-5","3-6","3-7"])tick(team,id);
  assert.equal(team.tools.length,1);
  assert.equal(tick(team,"4-1").length,1);
  assert.deepEqual([...team.tools],["次级英雄复制器","次级英雄复制器"]);
  const s=picked("世界巡演");
  for(const id of ["3-2","3-7","4-5","5-7","6-1"])tick(s,id);
  assert.equal(s.anvils.length,3);
  const smith=picked("休眠锻炉");
  assert.equal(tick(smith,"3-2").length,0);
  assert.equal(tick(smith,"3-3").length,1);
  for(const [state,kind] of [[s,"成装"],[smith,"神器"]])for(const a of state.anvils){
    assert.equal(new Set(a).size,4);
    assert.ok(a.every(n=>catalog.items[n].kind===kind));
  }
  const gloves=picked("幸运手套+","4-2");
  assert.equal(gloves.bag.length,2);
  tick(gloves,"4-6");
  assert.deepEqual([...gloves.bag],["拳套","拳套","拳套"]);
  const bin=picked("打捞桶+","3-2");
  tick(bin,"3-6");
  assert.equal(bin.bag.length,1);assert.equal(bin.made.length,1);
});
test("delivery counts PvE, respects stock, and replay does not depend on the shop seed",()=>{
  for(const [name,start,due,cost] of [["弈子配送","2-1","2-7",2],["弈子配送+","3-2","4-1",3],
    ["四分之四拍","3-2","3-6",4]]){
    const s=picked(name,start),before=count(s,cost),add=cost===4?1:3;
    const prior=structuredClone(s);
    for(let i=index(start);i<index(due);i++)assert.equal(tick(s,rounds.stages[i].id).length,0);
    assert.equal(s.timedSeed,undefined);
    const other=structuredClone(s);other.seed=99;
    assert.deepEqual([...tick(s,due)],[...tick(other,due)]);
    assert.deepEqual({...s.owned},{...other.owned});
    assert.equal(count(s,cost),before+add);
    for(const n of s.held)assert.ok(!catalog.heroes[n].locked&&rounds.available(s,n)>=0);
    for(const k of ["gold","xp","hp","seed","giftSeed","offerSeed","lootSeed","carouselSeed"])
      assert.equal(s[k],prior[k]);
  }
  const full=picked("四分之四拍","3-2");
  full.outside=Object.fromEntries(Object.keys(catalog.heroes).filter(n=>catalog.heroes[n].cost===4)
    .map(n=>[n,catalog.rules.copies[4]]));
  assert.match(tick(full,"3-6")[0],/库存不足/);
  assert.equal(count(full,4),0);
});
test("airdrops gain one unit and one combat of waiting per subsequent package",()=>{
  const s=picked("弈子空投");
  assert.equal(count(s,2),3);
  const drops=[];
  for(const r of rounds.stages.slice(s.index))if(tick(s,r.id).length)drops.push([r.id,count(s,2)]);
  assert.deepEqual(drops,[["2-6",6],["3-6",10],["4-7",15],["6-2",21]]);
});
test("level triggers cross each threshold once even with multiple levels at once",()=>{
  const s=picked("游神的眷顾"),receipt=[];
  s.picks[index("3-2")]="8级D干的传说";
  s.picks[index("4-2")]="顶尖构筑";
  s.index=index("4-2");s.level=9;
  timed.levelUp(s,4,receipt);
  assert.equal(s.free,23);
  assert.equal(receipt.length,6);
  assert.deepEqual([...s.tools],["英雄复制器"]);
  assert.equal(s.anvils.length,4);
  for(const a of s.anvils)assert.ok(new Set(a).size===4&&a.every(n=>rounds.parts.slice(0,8).includes(n)));
  timed.levelUp(s,9,receipt);
  s.level=10;timed.levelUp(s,9,receipt);
  assert.equal(receipt.length,6);
  const b=picked("生日聚会");
  assert.equal(count(b,2),3);
  b.level=6;timed.levelUp(b,5,[]);
  assert.equal(b.bag.length,1);
  b.level=9;timed.levelUp(b,6,[]);
  assert.equal(count(b,5),3);
  assert.equal(b.held.filter(n=>catalog.heroes[n].cost===5).length,1);
});
test("old exercises and eliminated accounts get no timed rewards",()=>{
  for(const s of [rounds.start(0),{...rounds.randomStart(18),hp:0}]){
    s.picks[index("2-1")]="世界巡演";s.picks[index("3-2")]="8级D干的传说";
    s.index=index("3-2");s.level=8;
    const before=JSON.stringify(s),receipt=[];
    timed.levelUp(s,7,receipt);
    assert.equal(tick(s,"3-2").length,0);
    assert.equal(receipt.length,0);
    assert.equal(JSON.stringify(s),before);
  }
});
