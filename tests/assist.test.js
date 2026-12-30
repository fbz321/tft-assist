const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const {test}=require("node:test");
const src=["data.js","model.js"].map(n=>fs.readFileSync("outputs/tft-assist/"+n,"utf8")).join("\n");
const {lab,catalog}=vm.runInNewContext(src+";({lab,catalog})",{structuredClone});
test("S19 catalog and templates",()=>{
  assert.equal(Object.keys(catalog.heroes).length,94);
  assert.equal(Object.keys(catalog.recipes).length,55);
  for(const t of lab.templates)for(const name of t.units)assert.ok(catalog.heroes[name]);
});
test("components are conserved, including doubles",()=>{
  let s=lab.start();
  assert.throws(()=>lab.craft(s,"灭世者的死亡之帽"));
  s=lab.craft(s,"大天使之杖");
  assert.equal(s.bag.length,1);
  assert.throws(()=>lab.craft(s,"大天使之杖"));
});
test("all three starts × all 27 augment paths, joint gear never overspends",()=>{
  let count=0;
  function visit(s){
    if(s.index===lab.stages.length){count++;return}
    for(const team of lab.rank(s,lab.templates)){
      let left=s.bag;
      for(const o of team.plan){
        if(!o.existing)left=lab.consume(left,o.item);
        assert.ok(left);
      }
    }
    const picks=lab.stages[s.index][2];
    if(!picks)return visit(lab.advance(s));
    for(const name of picks){
      const next=lab.choose(s,name);
      assert.throws(()=>lab.choose(next,name));
      visit(lab.advance(next));
    }
  }
  for(let i=0;i<3;i++)visit(lab.start(i,0));
  assert.equal(count,81);
});
test("new loot can change the top team",()=>{
  const s=lab.start();
  const top=bag=>lab.rank({...s,held:[],bag},lab.templates)[0].id;
  assert.notEqual(top(["暴风大剑","拳套"]),top(["无用大棒","女神之泪"]));
});
test("all S19 icons map to packaged PNGs and retain distinct IDs",()=>{
  assert.equal(catalog.augments.length,349);
  const heroes=Object.values(catalog.heroes);
  assert.equal(new Set(heroes.map(h=>h.icon)).size,94);
  assert.equal(new Set(catalog.augments.map(a=>a.id)).size,349);
  const paths=new Set([...heroes,...catalog.augments].map(h=>h.icon));
  assert.equal(paths.size,354);
  for(const path of paths){
    const png=fs.readFileSync("outputs/tft-assist/"+path);
    assert.equal(png.readUInt32BE(0),0x89504e47);
  }
  for(const n of Object.keys(lab.augments))assert.ok(catalog.augments.some(a=>a.name===n));
});
test("only qualified teams ship, ordered by normalized strength at equal fit",()=>{
  const {meta}=catalog;
  assert.equal(meta.total,27);
  assert.equal(meta.teams.length,9);
  let previous=Infinity;
  for(const {meta:m} of lab.templates){
    assert.ok(m.pick>=1 && m.top>=50 && m.win>=12.5 && m.score>=105);
    assert.ok(Math.abs(m.score-(1.2*m.top+3.2*m.win))<1e-8);
    assert.ok(m.score<=previous);
    previous=m.score;
  }
  const empty={...lab.start(),bag:[],held:[]};
  assert.deepEqual(lab.rank(empty,lab.templates.slice().reverse()).map(t=>t.id),lab.templates.map(t=>t.id));
});
test("every rated option can be reviewed at its listed stages, with no state mutation",()=>{
  const {pool,high}=catalog.guide;
  assert.equal(Object.keys(pool).length,175);
  assert.equal(Object.values(pool).filter(a=>a.quality).length,high);
  assert.equal(high,91);
  for(const index of [3,5,7]){
    const base=lab.start(0,index);
    const offered=lab.offers(base);
    assert.equal(new Set(offered.map(n=>pool[n].rarity)).size,1);
    assert.ok(offered.every(n=>lab.available(base).includes(n)));
    for(const name of lab.available(base)){
      const others=lab.available(base).filter(n=>name!==n&&pool[n].rarity===pool[name].rarity);
      const s=lab.setOffers(base,[name,...others.slice(0,2)]);
      const before=JSON.stringify(s);
      const r=lab.advise(s,name);
      assert.ok([0,1,2].includes(r.tier));
      if(!r.tier)assert.ok("SA".includes(r.grade)||pool[name].links);
      if(!r.routes.length||"CD".includes(r.grade))assert.equal(r.tier,2);
      assert.ok(r.routes.length<=2&&r.routes.every(t=>t.meta&&lab.fit(t,name)>0));
      assert.equal(before,JSON.stringify(s));
      assert.ok(pool[name].desc&&!/[@{}<>]/.test(pool[name].desc));
    }
  }
});
test("rarity, stage, excluded routes, replay and pinned choices",()=>{
  const s=lab.start();
  assert.throws(()=>lab.setOffers(s,["时间跳跃","时间跳跃","DD街区"]));
  assert.throws(()=>lab.setOffers(s,["时间跳跃","飞升","DD街区"]));
  assert.throws(()=>lab.setOffers(s,["时间跳跃","对冲基金","DD街区"]));
  assert.deepEqual(Array.from(lab.offers(s),n=>lab.advise(s,n).tier),[0,1,1]);
  const a=lab.start(1,5);
  assert.equal(lab.advise({...a,focus:"t5"},"叫嚣着狂乱的极致").tier,1);
  assert.equal(lab.advise({...a,focus:"t7"},"叫嚣着狂乱的极致").tier,1);
  const b=lab.setOffers(a,["大剑溢流","法杖溢流","男爵幻域"]);
  const c=lab.choose(b,"法杖溢流");
  assert.equal(c.bag.length,b.bag.length+4);
  assert.throws(()=>lab.choose(c,"男爵幻域"));
  const d=lab.advance(lab.advance(c));
  assert.ok(!lab.offers(d).includes("法杖溢流"));
  const e=lab.setOffers(s,["救生员值班中","存心失利","时间跳跃"]);
  assert.equal(lab.advise(e,"救生员值班中").routes.length,0);
  assert.equal(lab.advise(e,"存心失利").tier,1);
});

test("Trade Sector and its plus variant are distinct, mutually exclusive stage choices",()=>{
  const s=lab.start();
  assert.equal(lab.augments["DD街区"].stage["2-1"],"B");
  assert.equal(lab.augments["DD街区"].grade,"D");
  assert.ok(!lab.available(s).includes("DD街区+"));
  assert.equal(lab.advise(lab.start(2),"DD街区").tier,0);
  assert.equal(lab.advise({...s,focus:"t7"},"DD街区").tier,0);
  assert.equal(lab.advise({...s,focus:"t3"},"DD街区").tier,1);
  const next=lab.advance(lab.advance(lab.choose(s,"DD街区")));
  assert.ok(!lab.available(next).includes("DD街区+"));
  const normal=lab.setOffers(lab.start(0,5),["DD街区+","飞升","玻璃大炮 II"]);
  assert.equal(lab.advise({...normal,focus:"t6"},"DD街区+").tier,0);
  assert.equal(lab.augments["飞升"].stage["4-2"],"A");
  assert.equal(lab.augments["飞升"].stage["3-2"],"B");
});
test("CN preset roles and gear come from the matched core",()=>{
  const team=lab.templates.find(t=>t.id==="t6");
  assert.deepEqual(Array.from(team.units.slice(0,2)),["贾克斯","内瑟斯"]);
  assert.ok(team.units.includes("萨勒芬妮")&&!team.units.includes("蔚"));
  assert.equal(team.level,6);
  const s={...lab.start(),bag:["锁子甲","反曲之弓"]};
  assert.equal(lab.gear(s,team).plan[0].item,"泰坦的坚决");
  assert.equal(lab.gear(s,team).plan[0].hero,"贾克斯");
  for(const a of Object.values(lab.augments))for(const id of a.routes||[])
    assert.ok(lab.templates.some(t=>t.id===id),id);
});
