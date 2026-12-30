const assert=require("node:assert/strict"),{test}=require("node:test");
const fs=require("node:fs"),vm=require("node:vm");
const source=["data","loot","timed","rounds","opening","model","rivals","duel","arena","contest","lobby"]
  .map(file=>fs.readFileSync("outputs/tft-assist/"+file+".js","utf8")).join("\n");
const {lab,rounds}=vm.runInNewContext(source+";({lab,rounds})",{structuredClone});
const plain=x=>JSON.parse(JSON.stringify(x));
const first=seed=>lab.advance(lab.advance(lab.advance(lab.randomStart(seed))));

test("all rounds and rarities use an unseen same-tier pool, one draw per slot in any order",()=>{
  for(const [index,r] of lab.stages.entries())if(r.options){
    for(const tier of ["白银","黄金","棱彩"]){
      const base={...rounds.randomStart(3),index};
      const names=[...rounds.eligible(base)].filter(n=>lab.augments[n].rarity===tier);
      let s=lab.setOffers(base,names.slice(0,3));
      const seen=new Set(lab.offers(s)),trace=[];
      for(const slot of [2,0,1]){
        const before=plain(s),old=[...lab.offers(s)],pool=rounds.refreshPool(s);
        assert.deepEqual([...pool],names.filter(n=>!seen.has(n)));
        assert.equal(rounds.canRefresh(s,slot),true);
        const next=rounds.reroll(s,slot);
        assert.deepEqual(plain(s),before);
        assert.deepEqual(next,rounds.reroll(s,slot));
        const to=lab.offers(next)[slot];
        assert.ok(pool.includes(to));
        seen.add(to);
        trace.push({slot,from:old[slot],to});
        assert.deepEqual(plain(rounds.refreshHistory(next)),trace);
        assert.deepEqual([...lab.offers(next)],old.map((n,i)=>i===slot?to:n));
        assert.equal(rounds.canRefresh(next,slot),false);
        assert.throws(()=>rounds.reroll(next,slot));
        s=next;
      }
      assert.equal(seen.size,6);
      assert.ok([0,1,2].every(slot=>!rounds.canRefresh(s,slot)));
    }
  }
});

test("manual replacement affects only the specified option, not the shop, lobby or RNG",()=>{
  const s=first(3),original=lab.offers(s),pool=rounds.refreshPool(s),name=pool.at(-1);
  for(const slot of [-1,3,null,"0",1.2])assert.throws(()=>rounds.reroll(s,slot,name));
  const invalid=Object.keys(lab.augments).filter(n=>!pool.includes(n));
  for(const bad of [...invalid,"未知",null,""])assert.throws(()=>rounds.reroll(s,1,bad));
  const next=rounds.reroll(s,1,name);
  assert.deepEqual([...lab.offers(next)],[original[0],name,original[2]]);
  const after=plain(next),before=plain(s);
  for(const key of Object.keys(before))if(!["offers","actions"].includes(key))
    assert.deepEqual(after[key],before[key],key);
  assert.throws(()=>lab.choose(next,original[1]));
  assert.throws(()=>lab.setOffers(next,original));
  assert.throws(()=>rounds.reroll(next,0,original[1]));
  assert.throws(()=>rounds.reroll(next,1,rounds.refreshPool(next)[0]));
  assert.equal(next.shop.length,0);
  assert.ok(next.lobby.bots.every(b=>!b.shop.length));
  const picked=lab.choose(next,name);
  assert.equal(rounds.refreshPool(picked).length,0);
  assert.throws(()=>rounds.reroll(picked,0));
  assert.deepEqual(plain(rounds.refreshHistory(picked.beforePick)),[{slot:1,from:original[1],to:name}]);
  const following=lab.advance(picked,"win");
  assert.equal(rounds.refreshHistory(following).length,0);
  assert.equal(rounds.canRefresh(following,1),false);
});

test("legacy 0.11 rerolls retain slot usage and chronological order across a save",()=>{
  const a=first(1),b=rounds.reroll(rounds.reroll(a,2),0);
  const saved=plain(b);
  delete saved.refreshes;
  const restored=rounds.restore(saved);
  assert.deepEqual(plain(rounds.refreshHistory(restored)),plain(rounds.refreshHistory(b)));
  assert.deepEqual([...rounds.refreshPool(restored)],[...rounds.refreshPool(b)]);
  assert.throws(()=>rounds.reroll(restored,2));
  const next=rounds.reroll(restored,1);
  assert.deepEqual(plain(rounds.refreshHistory(next)),plain(rounds.refreshHistory(rounds.reroll(b,1))));
});

test("practice defaults, manual inputs and simulated draws share the same exclusions",()=>{
  const practice=lab.start(0),defaults=lab.offers(practice).slice();
  const changed=rounds.reroll(practice,0,"新纪元");
  assert.deepEqual(lab.offers(practice),defaults);
  assert.deepEqual(lab.offers(lab.start(0)),defaults);
  assert.deepEqual(rounds.reroll(practice,0),rounds.reroll(practice,0));
  let s=lab.choose(changed,"新纪元");
  while(!rounds.pending(s)){
    const r=lab.stages[s.index];
    s=lab.advance(s,r.kind==="pvp"?"win":r.kind==="carousel"?r.items[0]:undefined);
  }
  assert.equal(lab.stages[s.index].id,"3-2");
  assert.ok(rounds.canRefresh(s,0));
  assert.ok(!rounds.refreshPool(s).includes("新纪元+"));
  assert.ok(rounds.refreshPool(s).includes("潘朵拉的装备 II+"));
  assert.throws(()=>rounds.reroll(s,0,"新纪元+"));
  for(const [prior,excluded] of [
    ["DD街区","DD街区+"],["英勇福袋","英勇福袋+"],["潘朵拉的装备 II","物尽其用+"],
    ["对冲基金","投资+"],["便携锻炉","甜点"],["黄金命运","白银命运+"],
    ["心之钢","打捞桶+"],["意外之礼","挑个好伙计！"]
  ])assert.ok(!rounds.eligible({...s,picks:{3:prior}}).includes(excluded),prior);
  const noChain=rounds.eligible({...s,picks:{3:"心之钢"}});
  assert.ok(noChain.includes("救赎盔甲"));
});

test("power and loan change only the next actual offer tier, including its rerolls",()=>{
  for(const [pick,expected] of [["强化之能量","棱彩"],["高级贷款+","白银"],["飞升","黄金"]]){
    const s={...rounds.randomStart(0),index:18,naturalTiers:"11",
      picks:{3:pick==="强化之能量"?"高级贷款":"时间跳跃",11:pick}};
    rounds.enter(s);
    assert.equal(s.naturalTiers,"111");
    assert.ok([...lab.offers(s),...rounds.refreshPool(s)].every(n=>lab.augments[n].rarity===expected));
  }
});
