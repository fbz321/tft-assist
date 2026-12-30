const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const {test}=require("node:test");
const src="data loot timed rounds opening model rivals duel arena contest lobby augmentfit valuation".split(" ")
  .map(n=>fs.readFileSync("outputs/tft-assist/"+n+".js","utf8")).join("\n");
const {lab,valuation}=vm.runInNewContext(src+";({lab,valuation})",{structuredClone});
const at=(stage,scenario=0)=>({...lab.start(scenario),index:lab.stages.findIndex(r=>r.id===stage),
  level:{"2-1":4,"3-2":6,"4-2":7}[stage],mode:"random",tools:[],offers:{}});
const score=(s,n)=>valuation.rate(s,n).score;

test("all stages score every eligible name, preserving order, grades and the real hand",()=>{
  const seen=new Set();
  for(const stage of ["2-1","3-2","4-2"]){
    const s=at(stage),names=lab.available(s);
    const before=JSON.stringify(s);
    const rows=valuation.evaluate(s,names);
    assert.equal(rows.length,names.length);
    for(const [i,{score,reasons,advice}] of rows.entries()){
      seen.add(names[i]);
      assert.ok(Number.isInteger(score)&&score>=0&&score<=100);
      assert.ok(reasons.length>=1&&reasons.length<=3&&reasons.every(Boolean),names[i]);
      assert.equal(advice.grade,lab.augments[names[i]].stage[stage]);
    }
    assert.equal(JSON.stringify(s),before);
    assert.deepEqual(valuation.rate(s,names[0]),rows[0]);
  }
  assert.equal(seen.size,Object.keys(lab.augments).length);
});

test("only visible hands can inform previews, even with a lobby and reserved shops",()=>{
  let s=lab.randomStart(12);
  for(let i=0;i<3;i++)s=lab.advance(s);
  const names=[...lab.offers(s),"刷新.exe","值得等待","团队建设","时间跳跃"];
  const before=valuation.evaluate(s,names);
  for(const state of [s,...s.lobby.bots])for(const key of [
    "shop","carriedShop","pooled","giftSeed","offerSeed","seed","lootSeed","rerollSeed","initialSeed"
  ])Object.defineProperty(state,key,{enumerable:true,get(){throw Error("read "+key)}});
  assert.deepEqual(valuation.evaluate(s,names),before);
});

test("pairs need gear and a partner, peer pressure matters, tools do not predispose the board",()=>{
  const s=at("2-1",3),name="DD街区";
  const ready=valuation.rate(s,name);
  assert.ok(ready.score>score(s,"潘朵拉的装备 II"));
  for(const other of [{...s,bag:[]},at("2-1",2),{...s,owned:{贾克斯:2},held:["贾克斯"]}])
    assert.ok(score(other,name)<ready.score);
  const contested={...s,lobby:{bots:[{owned:{贾克斯:4},field:["贾克斯"],hp:70,seat:4}]}};
  assert.ok(score(contested,name)<ready.score);
  assert.match(valuation.rate(contested,name).reasons.join(""),/贾克斯.*争抢/);
  assert.ok(score({...s,outside:{贾克斯:4}},name)<ready.score);
  assert.equal(score({...s,ratingsOnly:true},name),score({...contested,ratingsOnly:true},name));
  assert.ok(score(at("2-1",5),"救生员值班中")>score(s,"救生员值班中"));
});

test("earlier development, pressure, resources and skill-crit overlap change the comparison",()=>{
  const s=at("4-2"),low={...s,hp:18};
  assert.ok(score(s,"金蛋")>score(low,"金蛋"));
  assert.ok(score(s,"成吨的属性！")<score(low,"成吨的属性！"));
  assert.ok(score(s,"星界赐福")<score({...s,picks:{3:"对冲基金"}},"星界赐福"));
  assert.ok(score(s,"珠光莲花")>score({...s,made:["珠光护手"]},"珠光莲花"));
  const first=at("2-1");
  assert.ok(score(at("2-1",6),"贪财")>score(first,"贪财"));
  assert.ok(score(first,"高级贷款")>score({...first,gold:80},"高级贷款"));
  const gear=valuation.rate({...first,bag:["无用大棒"]},"泪流成河");
  assert.ok(gear.score>score({...first,bag:[]},"泪流成河"));
  assert.match(gear.reasons.join(""),/大天使之杖/);
});

test("standalone grades follow the selected stage, with no assumed board",()=>{
  const early={...at("3-2"),ratingsOnly:true};
  const late={...at("4-2"),ratingsOnly:true};
  assert.equal(score(early,"飞升"),64);
  assert.equal(score(late,"飞升"),75);
  assert.equal(score({...late,hp:1,gold:3},"飞升"),75);
  assert.equal(score({...late,ratingsOnly:false,held:[],owned:{}},"飞升"),75);
  assert.throws(()=>valuation.rate(early,"金蛋"));
  assert.throws(()=>valuation.rate({...late,picks:{[late.index]:"飞升"}},"金蛋"));
});

test("new exclusions do not invalidate already displayed choices on old saves",()=>{
  const s={...at("4-2"),picks:{11:"星界赐福"}};
  assert.throws(()=>valuation.rate(s,"星界赐福 II"));
  s.offers[s.index]=["星界赐福 II","飞升","珠光莲花"];
  assert.equal(valuation.rate(s,"星界赐福 II").advice.grade,"A");
  assert.throws(()=>valuation.rate(s,"星界赐福 III"));
  s.offers[s.index][0]="时间跳跃";
  assert.throws(()=>valuation.rate(s,"时间跳跃"));
});
