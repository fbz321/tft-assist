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
  assert.equal(meta.total,30);
  assert.equal(meta.teams.length,6);
  let previous=Infinity;
  for(const {meta:m} of lab.templates){
    assert.ok(m.sample>=1000 && m.top>=50 && m.win>=12.5 && m.score>=105);
    assert.ok(Math.abs(m.score-(1.2*m.top+3.2*m.win))<1e-8);
    assert.ok(m.score<=previous);
    previous=m.score;
  }
  const empty={...lab.start(),bag:[],held:[]};
  assert.deepEqual(lab.rank(empty,lab.templates.slice().reverse()).map(t=>t.id),lab.templates.map(t=>t.id));
});
