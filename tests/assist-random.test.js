const assert=require("node:assert/strict"),{test}=require("node:test");
const fs=require("node:fs"),vm=require("node:vm");
const source=["data","loot","timed","rounds","opening","model"].map(file=>fs.readFileSync("outputs/tft-assist/"+file+".js","utf8")).join("\n");
const {lab,catalog,rounds,opening}=vm.runInNewContext(source+";({lab,catalog,rounds,opening})",{structuredClone});
const copies=(s,n)=>s.owned[n]||0;
const count=s=>Object.values(s.owned).reduce((a,b)=>a+b,0);
const wave=(s,k)=>k?wave(lab.advance(s),k-1):s;
const stable=obj=>JSON.parse(JSON.stringify(obj));

test("ordinary start is 1-2, no team, hidden shop, a single random 1-cost",()=>{
  for(const s of [rounds.start(),rounds.randomStart(0),rounds.randomStart(4294967295)]){
    assert.equal(s.mode,"random");
    assert.equal(s.index,0);
    assert.equal(s.focus,"");
    assert.equal(s.scenario,undefined);
    assert.equal(count(s),1);
    assert.equal(s.starter,s.held[0]);
    assert.equal(catalog.heroes[s.starter].cost,1);
    assert.equal(s.gold,2);assert.equal(s.level,1);
    assert.equal(s.shop.length+s.bag.length+lab.offers(s).length,0);
    assert.throws(()=>lab.act(s,"roll"));
    assert.deepEqual(s,rounds.randomStart(s.initialSeed));
  }
  for(const seed of [-1,NaN,Infinity,1.4,4294967296])assert.throws(()=>rounds.randomStart(seed));
});
test("stage 1 conserves actual rewards and follows the S19 loot table, no repeated components",()=>{
  const starters=new Set(),offers=new Set(),gold=new Set(),totals=new Set();
  for(let i=0;i<640;i++){
    let s=rounds.randomStart(i);
    starters.add(s.starter);
    for(let k=0;k<3;k++){
      const prior=s;
      assert.equal(Object.keys(s.offers).length,0);
      s=lab.advance(s);
      const row=s.log.at(-1);
      assert.ok(row.orbs.length+row.loot.length);
      if(!k)assert.match(row.orbs[0],/白球|蓝球/);
      assert.equal(row.base,[2,3,4][k]);
      assert.equal(row.xp,2);
      assert.equal(s.gold,prior.gold+row.bonusGold+row.base+row.interest);
      assert.equal(count(s),count(prior)+row.units.length);
      assert.equal(s.bag.length,prior.bag.length+row.loot.length);
      assert.equal(s.shop.length,k===2?0:5);
      assert.equal(s.level,k===0?2:3);
      assert.equal(s.xp,k===2?2:0);
      if(k===0)assert.ok(s.shop.every(n=>catalog.heroes[n].cost===1));
      for(const n of [...row.units,...s.shop])assert.ok(!catalog.heroes[n].locked);
    }
    assert.equal(s.bag.length,new Set(s.bag).size);
    totals.add(s.bag.length);
    assert.equal(s.componentPool.length+s.bag.length,8);
    const picks=lab.offers(s);
    assert.equal(new Set(picks).size,3);
    assert.equal(new Set(picks.map(n=>lab.augments[n].rarity)).size,1);
    offers.add(picks.join("/"));gold.add(s.gold);
    assert.ok(rounds.pending(s));
    assert.equal(s.log.length,3);
  }
  assert.deepEqual([...totals].sort(),[2,3,4,5]);
  assert.ok(starters.size>10&&offers.size>100&&gold.size>2);
});
test("early purchases, selling, leveling and locking persist through 2-1, rolling never rerolls loot or augments",()=>{
  const a=wave(rounds.randomStart(3),1);
  const shop=a.shop.slice();
  const before=a.gold;
  const b=lab.act(a,"buy",0);
  assert.equal(b.gold,before-1);
  assert.equal(lab.act(b,"sell",shop[0]).gold,before);
  const bought=lab.advance(b);
  assert.equal(copies(bought,shop[0]),copies(a,shop[0])+1);
  const xp=lab.act(bought,"xp");
  const pending=lab.advance(lab.act(xp,"lock"));
  assert.equal(pending.level,4);
  assert.equal(pending.xp,0);
  assert.equal(pending.shop.length,0);
  assert.deepEqual([...pending.carriedShop],[...xp.shop]);
  const choice=lab.choose(pending,lab.offers(pending)[0]);
  assert.deepEqual([...choice.shop],[...xp.shop]);
  assert.equal(choice.seed,pending.seed);
  const rolled=wave(lab.act(a,"roll"),2);
  assert.equal(rolled.level,3);
  assert.equal(rolled.lootSeed,pending.lootSeed);
  assert.deepEqual([...rolled.bag],[...pending.bag]);
  assert.deepEqual([...lab.offers(rolled)],[...lab.offers(pending)]);
  assert.notEqual(rolled.seed,pending.seed);
  assert.throws(()=>lab.act(pending,"buy",0));
});
test("buy suggestions use only affordable revealed cards, actual equipment and actual bench",()=>{
  const a=lab.advance(rounds.randomStart(1));
  const s={...a,held:["凯南"],owned:{凯南:1},level:2,gold:1,shop:["吉格斯","韦鲁斯",null,null,null],made:[],bag:["无用大棒","拳套"]};
  const mage=opening.early(s);
  assert.equal(mage.buy[0].name,"吉格斯");
  assert.equal(opening.early({...s,bag:["暴风大剑","拳套"]}).buy[0].name,"韦鲁斯");
  assert.deepEqual([...mage.field],["凯南"]);
  assert.equal(opening.early({...s,gold:0}).buy.length,0);
  const snapshot=stable(s);
  assert.deepEqual(mage,opening.early({...s,seed:0,initialSeed:56789,lootSeed:1,offerSeed:19}));
  assert.deepEqual(stable(s),snapshot);
  for(let k=0;k<60;k++){
    let t=wave(rounds.randomStart(k),2);
    const advice=opening.early(t);
    assert.ok(advice.field.every(n=>t.owned[n]));
    assert.ok(advice.buy.reduce((v,o)=>v+o.cost,0)<=t.gold);
    for(const x of advice.buy){
      assert.equal(t.shop[x.slot],x.name);
      t=lab.act(t,"buy",x.slot);
    }
    assert.ok(!opening.ordered(t,lab.templates).some(r=>r.ready||r.afterBuy));
  }
});
test("full 38-round random journeys protect hidden shops, prevent double income, preserve reward types and replay",()=>{
  function play(seed){
    let s=rounds.randomStart(seed),picks=0;
    for(const r of lab.stages){
      assert.equal(r.id,lab.stages[s.index].id);
      if(r.options){
        const choices=lab.offers(s);
        assert.equal(new Set(choices).size,3);
        assert.equal(new Set(choices.map(n=>lab.augments[n].rarity)).size,1);
        assert.ok(choices.every(n=>lab.available(s).includes(n)));
        assert.equal(s.shop.length+opening.early(s).buy.length,0);
        const old=stable(s);
        if(seed===0)for(const n of choices)assert.deepEqual(lab.advise(s,n),lab.advise({...s,seed:77,lootSeed:0},n));
        assert.deepEqual(stable(s),old);
        s=lab.choose(s,choices[seed%3]);picks++;
      }
      assert.equal(Object.keys(s.offers).length,picks);
      if(r.kind==="carousel"){
        assert.equal(s.shop.length,0);
        assert.equal(s.carousel.length,9);
        const {unit,item}=s.carousel[0];
        const p=s;
        assert.throws(()=>lab.advance(s,-1));
        s=lab.advance(s,0);
        assert.equal(s.gold,p.gold);
        assert.equal(s.xp,p.xp);
        assert.equal(copies(s,unit),copies(p,unit)+1);
        assert.ok([...s.bag,...s.made].includes(item));
        continue;
      }
      if(r.kind==="pvp"){
        const forecast=lab.advance(s,"win",0,true);
        assert.ok(!("shop" in forecast));
        const before=s;
        s=lab.advance(s,"win");
        const {delayed,free,...settled}=s.log.at(-1);
        const {free:beforeRewards,...projected}=forecast;
        assert.deepEqual(projected,settled);
        assert.ok(free===beforeRewards||delayed?.length&&free===beforeRewards+20);
        assert.ok(!("delayed" in forecast));
        assert.equal(s.log.at(-1).base,5);
        assert.equal(before.lootSeed,s.lootSeed);
      }else{
        const prior=s;
        s=lab.advance(s);
        const row=s.log.at(-1);
        assert.equal(s.gold,prior.gold+row.bonusGold+row.base+row.interest+row.streakBonus+row.extra);
        for(const n of [...row.tools,...row.loot,...row.equipment])assert.ok(catalog.items[n]);
        if(["4-7","5-7","6-7"].includes(r.id))assert.ok(s.anvils.length);
        while(s.anvils.length){
          const options=s.anvils[0];
          assert.equal(new Set(options).size,catalog.items[options[0]].kind==="光明"?5:4);
          assert.throws(()=>rounds.forge(s,"invalid"));
          const num=s.bag.length+s.made.length;
          s=rounds.forge(s,options[0]);
          assert.equal(s.bag.length+s.made.length,num+1);
        }
      }
    }
    assert.equal(s.log.length,38);assert.equal(s.shop.length,0);
    assert.equal(picks,3);
    return s;
  }
  for(let i=0;i<25;i++)assert.deepEqual(play(i),play(i));
});
test("duplicators consume a single charge and never conjure an unowned or unavailable card",()=>{
  const n="玛尔扎哈",tool="次级英雄复制器";
  const s={...lab.advance(rounds.randomStart(7)),held:[n,"盖伦"],owned:{[n]:2,盖伦:1},tools:[tool]};
  const next=lab.act(s,"duplicate",[tool,n]);
  assert.equal(next.owned[n],3);
  assert.equal(next.tools.length,0);
  for(const a of [next,{...s,outside:{[n]:16}}])assert.throws(()=>lab.act(a,"duplicate",[tool,n]));
  for(const x of ["盖伦","安妮"])assert.throws(()=>lab.act(s,"duplicate",[tool,x]));
});
test("reroll one augment slot once, without revealing or changing the shop and loot streams",()=>{
  let s=wave(rounds.randomStart(3),3);
  const tier=lab.augments[lab.offers(s)[0]].rarity;
  const seen=new Set(lab.offers(s));
  for(let i=0;i<3;i++){
    const p=s;
    s=rounds.reroll(p,i);
    assert.equal(s.seed,p.seed);assert.equal(s.giftSeed,p.giftSeed);
    assert.equal(s.lootSeed,p.lootSeed);
    assert.ok(!s.shop.length);
    const name=lab.offers(s)[i];
    assert.ok(!seen.has(name));
    seen.add(name);
    assert.equal(lab.augments[name].rarity,tier);
    assert.throws(()=>rounds.reroll(s,i));
  }
  assert.throws(()=>rounds.reroll(lab.choose(s,lab.offers(s)[0]),0));
});
test("all immediate gifts resolve after picking and never bias the preview with random grants",()=>{
  const base=wave(rounds.randomStart(3),3);
  for(const [name,e] of Object.entries(rounds.gifts)){
    assert.ok(lab.augments[name],name);
    const index=lab.stages.findIndex(r=>r.id===lab.augments[name].rounds[0]);
    const pending={...base,index};
    const names=lab.available(pending).filter(n=>n!==name&&lab.augments[n].rarity===lab.augments[name].rarity);
    const s=lab.setOffers(pending,[name,...names.slice(0,2)]);
    const frozen=stable(s);
    assert.deepEqual(lab.advise(s,name),lab.advise({...s,giftSeed:9,seed:88},name));
    const actual=lab.choose(s,name);
    assert.deepEqual(stable(s),frozen);
    for(const n of new Set(e.units||[]))assert.equal(copies(actual,n),copies(s,n)+e.units.filter(x=>x===n).length);
    for(const item of e.items||[])assert.ok([...actual.bag,...actual.made,...actual.tools].includes(item));
    for(const n of actual.held)assert.ok(catalog.heroes[n]&&rounds.available(actual,n)>=0);
    for(const item of [...actual.bag,...actual.made,...actual.tools,...actual.anvils.flat()])assert.ok(catalog.items[item]);
    if(e.star)assert.ok(actual.held.some(n=>copies(actual,n)-copies(s,n)>=3&&catalog.heroes[n].cost===e.star));
    if(e.parts)assert.equal(actual.bag.length,base.bag.length+e.parts+(e.items||[]).filter(x=>lab.parts.includes(x)).length);
    if(e.unlock)assert.equal(actual.shop[4],e.unlock);
  }
});
test("a loan lowers the next tier, an eliminated account cannot redeem an anvil",()=>{
  let s=wave(rounds.randomStart(85),3);
  s=lab.choose(s,"高级贷款");
  while(!rounds.pending(s)){
    const r=lab.stages[s.index];
    s=lab.advance(s,r.kind==="pvp"?"win":r.kind==="carousel"?0:undefined);
  }
  assert.equal(s.naturalTiers,"12");
  assert.ok(lab.offers(s).every(n=>lab.augments[n].rarity==="黄金"));
  const dead=lab.advance({...lab.choose(s,lab.offers(s)[0]),anvils:[["拳套"]]},"loss",100);
  assert.throws(()=>rounds.forge(dead,"拳套"));
});
test("live reroll suggestions keep the fifth copy of a three-cost carry only after qualification",()=>{
  const state=first=>({...lab.replay("德莱文",first),mode:"random",shop:["德莱文",null,null,null,null]});
  const x=opening.early(state("贪财"));
  assert.equal(x.buy[0].name,"德莱文");
  assert.match(x.buy[0].reason,/追三/);
  assert.equal(opening.early(state("三幻神")).buy.length,0);
});
test("full bench can immediately merge a pair, then spend the opened space; merged units sell together",()=>{
  const held=["贾克斯","凯南","凯隐","佐伊","塔里克","吉格斯","韦鲁斯","莉莉娅","奥拉夫","妮蔻"];
  const s={...lab.advance(rounds.randomStart(3)),held,owned:{...Object.fromEntries(held.map(n=>[n,1])),贾克斯:2},
    shop:["卡莎","贾克斯",null,null,null],gold:5};
  assert.equal(rounds.space(s),0);
  assert.throws(()=>lab.act(s,"buy",0));
  assert.deepEqual([...rounds.purchaseOrder(s,[0,1])],[1,0]);
  const upgraded=lab.act(s,"buy",1);
  assert.equal(rounds.space(upgraded),1);
  assert.equal(rounds.sale(upgraded,"贾克斯").price,5);
  const sold=lab.act(upgraded,"sell","贾克斯");
  assert.equal(sold.gold,8);assert.equal(sold.owned.贾克斯,undefined);
  const single=lab.act({...upgraded,owned:{...upgraded.owned,贾克斯:4}},"sell","贾克斯");
  assert.equal(single.owned.贾克斯,3);
  assert.equal(single.gold,5);
  for(const plan of opening.early(s).buy)assert.ok(plan.name);
  assert.doesNotThrow(()=>opening.ordered(s,lab.templates));
});
