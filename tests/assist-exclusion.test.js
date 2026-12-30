const assert=require("node:assert/strict"),{test}=require("node:test");
const fs=require("node:fs"),vm=require("node:vm");
const source=["data","loot","timed","rounds","opening","model"]
  .map(file=>fs.readFileSync("outputs/tft-assist/"+file+".js","utf8")).join("\n");
const {lab,rounds}=vm.runInNewContext(source+";({lab,rounds})",{structuredClone});
const byId=new Map(Object.entries(lab.augments).map(([key,a])=>[a.id,key]));
const key=id=>{
  assert.ok(byId.has(id),"Missing augment "+id);
  return byId.get(id);
};
const index=round=>lab.stages.findIndex(s=>s.id===round);
const state=(round,picks={})=>({
  index:index(round),picks:Object.fromEntries(Object.entries(picks).map(([r,id])=>[index(r),key(id)]))
});
const offered=(round,picks)=>new Set(rounds.eligible(state(round,picks)).map(n=>lab.augments[n].id));

test("the seven hero augments belong to the first pick only",()=>{
  const heroes=[...byId.keys()].filter(id=>id.endsWith("_HeroAugment"));
  assert.equal(heroes.length,7);
  for(const r of ["2-1","3-2","4-2"]){
    const pool=offered(r);
    for(const id of heroes)assert.equal(pool.has(id),r==="2-1",r+" "+id);
  }
});

test("five Blind Box IDs retain their own stage and exclude later boxes and Destinies",()=>{
  const boxes=["DA_VIPAccess","DA_VIPAccessII","DA_VIPAccessPlus","DA_VIPAccessIIPlus","DA_VIPAccessPlusPlus"];
  assert.equal(new Set(boxes.map(key)).size,5);
  for(const [r,want] of [["2-1",boxes.slice(0,2)],["3-2",boxes.slice(2,4)],["4-2",boxes.slice(4)]]){
    const pool=offered(r);
    assert.deepEqual(boxes.filter(id=>pool.has(id)),want);
  }
  for(const id of [...boxes.slice(0,2),"DA_GoldDestiny","DA_SilverDestiny","DA_PrismaticDestiny"]){
    const second=offered("3-2",{"2-1":id});
    for(const other of [...boxes.slice(2,4),"DA_PandorasBox","DA_GoldDestinyPlus","DA_PrismaticDestinyPlus","DA_SilverDestinyPlus"]){
      assert.ok(offered("3-2").has(other),other);
      assert.ok(!second.has(other),id+" -> "+other);
    }
  }
  for(const [r,id] of [["2-1",boxes[1]],["3-2",boxes[2]],["3-2",boxes[3]],["3-2","DA_PandorasBox"]]){
    const last=offered("4-2",{[r]:id});
    assert.ok(!last.has(boxes[4])&&!last.has("DA_SilverDestinyPlusPlus"));
  }
});

test("an opening tour blocks other tours, while a crown only blocks its own circlet",()=>{
  const tours=["Heartsteel","KDA","IonicSpark","Pentakill"].map(band=>"DA_19_"+band+"PrismaticTour");
  const squad="DA_Augment19_Heartsteel_SmallSquad";
  for(const id of tours){
    const next=offered("3-2",{"2-1":id});
    assert.equal(next.has(squad),id!==tours[0]);
    for(const tour of tours)assert.ok(!next.has(tour+"Plus"));
    assert.ok(!offered("4-2",{"2-1":id}).has("DA_19_TrueDamagePrismaticTour"));
  }
  assert.ok(!offered("4-2",{"3-2":squad}).has(tours[0]+"Plus"));
  assert.ok(!offered("4-2",{"3-2":tours[0]+"Plus"}).has(squad));
  const crown=offered("3-2",{"2-1":"DA_19_HeartsteelCrown"});
  assert.ok(!crown.has("DA_19_HeartsteelCirclet"));
  assert.ok(crown.has("DA_19_KDACirclet")&&crown.has(tours[0]+"Plus"));
});

test("only prior selections count, without chaining through other blocked augments",()=>{
  const picks={"2-1":"DA_TradeSector","3-2":"DA_HoldTheLine"};
  const last=offered("4-2",picks);
  for(const id of ["DA_CommerceCore","DA_HoldTheLine","DA_TwinGuardians","DA_DangerousDuetIII","DA_GroupHugI"]){
    assert.ok(offered("4-2").has(id)&&!last.has(id),id);
  }
  assert.ok(last.has("DA_BoxingLessons"));
  assert.ok(offered("3-2",picks).has("DA_HoldTheLine"));
  assert.ok(offered("3-2",{"2-1":"DA_SoloPlate"}).has("DA_SeraphimsStaff"));
  assert.ok(!offered("3-2",{"2-1":"DA_SeraphimsStaff"}).has("DA_SoloPlate"));
});

test("manual offers and rerolls honor the same exclusions, discarded boxes have no later effect",()=>{
  const blocked=state("3-2",{"2-1":"DA_VIPAccessII"});
  const box=key("DA_VIPAccessPlus"),tier=lab.augments[box].rarity;
  const options=rounds.eligible(blocked).filter(n=>lab.augments[n].rarity===tier).slice(0,3);
  assert.throws(()=>lab.setOffers(blocked,[box,...options.slice(1)]));
  const current=lab.setOffers(blocked,options);
  assert.ok(!rounds.refreshPool(current).includes(box));
  assert.throws(()=>rounds.reroll(current,0,box));
  const seen=lab.setOffers(state("3-2"),[box,...options.slice(1)]);
  const discarded=rounds.reroll(seen,0,options[0]);
  const later={...discarded,index:index("4-2"),picks:{[index("3-2")]:options[0]}};
  assert.ok(rounds.eligible(later).includes(key("DA_VIPAccessPlusPlus")));
});
