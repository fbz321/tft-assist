const assert=require("node:assert/strict"),{test}=require("node:test");
const fs=require("node:fs"),vm=require("node:vm");
const src=["data","loot","timed","rounds","opening","model","rivals"].map(name=>
  fs.readFileSync((name==="data"?"outputs/tft-assist/":"extension/")+name+".js","utf8")).join("\n");
const {rounds,rivals,opening,lab}=vm.runInNewContext(src+";({rounds,rivals,opening,lab})",{structuredClone});
const fights=rounds.stages.flatMap((r,i)=>r.kind==="pvp"?[i]:[]);

test("rivals only prepare PvP and never expose the next shop or augment",()=>{
  for(const i of [-1,0,1,2,6,9,38])assert.throws(()=>rivals.get(13,i));
  for(const seed of [-1,NaN,4294967296])assert.throws(()=>rivals.get(seed,3));
  const {state:s}=rivals.get(0,3);
  assert.equal(s.mode,"random");
  assert.equal(s.focus,"");
  assert.equal(s.index,3);
  assert.equal(s.log.length,3);
  assert.deepEqual(Object.keys(s.offers),["3"]);
  assert.ok(s.offers[3].includes(s.picks[3]));
  assert.ok(rounds.planning(s));
  assert.ok(s.closed||s.shop.length===5);
});

test("rivals rotate through all seven seats and develop independent legal boards",()=>{
  for(const seed of [0,14,4294967295]){
    const seen=[],streams=new Map();
    for(const i of fights){
      const {id,state:s}=rivals.get(seed,i);
      assert.ok(id>=1&&id<=7&&!seen.slice(-4).includes(id));
      seen.push(id);
      if(seen.length%7===0)assert.equal(new Set(seen.slice(-7)).size,7);
      if(streams.has(id))assert.equal(s.initialSeed,streams.get(id));
      streams.set(id,s.initialSeed);
      assert.equal(s.index,i);
      assert.equal(s.log.length,i);
      assert.ok(s.gold>=0&&s.level>=3&&s.level<=10&&s.held.length);
      assert.ok(rounds.planning(s));
      assert.ok(rounds.space(s)>=0);
      assert.ok(Object.keys(s.offers).every(k=>+k<=i&&s.offers[k].includes(s.picks[k])));
      assert.ok(s.held.every(n=>rounds.available(s,n)>=0));
      if(i===fights.at(-1)){
        assert.ok(s.level>=7&&s.made.length>0);
        assert.ok(opening.board(s).units.some(n=>opening.stars(s,n)>=2));
        assert.ok(s.log.some(r=>r.actions.some(a=>a.startsWith("买入"))));
        assert.ok(s.log.some(r=>r.actions.some(a=>a.startsWith("合成"))));
      }
    }
    assert.equal(new Set(streams.values()).size,7);
  }
});

test("rival snapshots survive external mutation, eviction and replay from a later turn",()=>{
  const i=fights.at(-1),late=rivals.get(72,i);
  const fresh=rivals.get(72,i);
  fresh.state.held.length=0;
  fresh.state.log[0].actions.push("mutated");
  assert.deepEqual(rivals.get(72,i),late);
  for(const ix of fights.slice(0,7))rivals.get(3,ix);
  for(const ix of fights.slice(0,7))rivals.get(72,ix);
  assert.deepEqual(rivals.get(72,i),late);
});

function chaseFixture(name="贪财",copies=4){
  const d=lab.replay("德莱文",name);
  return {...d,mode:"random",seat:1,tools:[],anvils:[],made:["无尽之刃"],gold:55,
    owned:{...d.owned,德莱文:copies},shop:["德莱文",null,null,null,null]};
}
test("shared bots can chase beyond two stars, retain the lead and stop on completion",()=>{
  const state=chaseFixture(),after=rivals.prepare(state);
  assert.ok(after.chase.active);
  assert.equal(after.owned.德莱文,5);
  assert.equal(after.gold,52);
  assert.equal(after.level,7);
  assert.equal(state.owned.德莱文,4);
  const finish=rivals.prepare(chaseFixture("贪财",8));
  assert.equal(finish.owned.德莱文,9);
  assert.equal(finish.chase,null);
  const without=rivals.prepare(chaseFixture("三幻神"));
  assert.equal(without.owned.德莱文,4);
  assert.ok(!without.chase?.active);
});
test("a contested or expired reroll returns excess copies but keeps the two-star holder",()=>{
  const state=chaseFixture("贪财",5);
  const chase={lead:"德莱文",id:"t5",active:true,level:7};
  for(const patch of [{observed:{德莱文:{held:5,max:5}}},{index:rounds.stages.findIndex(r=>r.id==="5-6")}]){
    const next=rivals.prepare({...state,chase,...patch});
    assert.equal(next.owned.德莱文,3);
    assert.notEqual(next.chase?.lead,"德莱文");
  }
});
test("shared bot unlocks only after the required unit is both upgraded and equipped on the field",()=>{
  const s={...rounds.randomStart(3),index:3,level:3,picks:{3:"贪财"},seat:3,
    held:["吉格斯"],owned:{吉格斯:3},made:["珠光护手"]};
  const next=rivals.prepare(s);
  assert.ok(next.unlocked.includes("可酷伯"));
  assert.ok(next.guarantees.includes("可酷伯"));
  for(const patch of [{made:[]},{owned:{吉格斯:2}},{seat:undefined}]){
    assert.ok(!rivals.prepare({...s,...patch}).unlocked?.includes("可酷伯"));
  }
});
test("missing Seraphine pivots to a genuine alternate that still has all its required pieces",()=>{
  const s={...rounds.randomStart(3),index:7,level:5,picks:{3:"贪财"},seat:3,
    held:["妮蔻","莉莉娅"],owned:{妮蔻:4,莉莉娅:2},made:["珠光护手"]};
  const after=rivals.prepare(s);
  assert.ok(after.chase?.active);
  const route=lab.variants.find(v=>v.id===after.chase.route);
  assert.ok(route&&!route.units.includes("萨勒芬妮"));
  assert.equal(route.units[0],"妮蔻");
  assert.ok(!rivals.prepare({...s,made:[]}).chase?.active);
});
