const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const {test}=require("node:test");
const src=["data.js","loot.js","timed.js","rounds.js","opening.js","model.js","rivals.js","duel.js","arena.js","contest.js","lobby.js","scoreboard.js"].map(n=>fs.readFileSync("outputs/tft-assist/"+n,"utf8")).join("\n");
const {lab,catalog,rounds,opening}=vm.runInNewContext(src+";({lab,catalog,rounds,opening})",{structuredClone});
function step(s){
  const r=lab.stages[s.index];
  return lab.advance(s,r.kind==="pvp"?"win":r.items && r.kind==="carousel"?r.items[0]:undefined);
}
function until(s,id){
  while(lab.stages[s.index].id!==id){
    if(lab.stages[s.index].options&&!s.picks[s.index])s=lab.choose(s,lab.offers(s)[0]);
    s=step(s);
  }
  return s;
}
test("S19 catalog and templates",()=>{
  assert.equal(Object.keys(catalog.heroes).length,94);
  assert.equal(Object.keys(catalog.recipes).length,55);
  for(const t of lab.templates)for(const name of t.units)assert.ok(catalog.heroes[name]);
});
test("components are conserved, including doubles",()=>{
  let s=lab.choose(lab.start(0),"DD街区");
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
    const picks=lab.stages[s.index].options;
    if(!picks)return visit(step(s));
    for(const name of picks){
      const next=lab.choose(s,name);
      assert.throws(()=>lab.choose(next,name));
      visit(step(next));
    }
  }
  for(let i=0;i<3;i++)visit(lab.start(i,0));
  assert.equal(count,81);
});
test("new loot can change the top team",()=>{
  const s=lab.start(0);
  const top=bag=>lab.rank({...s,held:[],bag},lab.templates)[0].id;
  assert.notEqual(top(["暴风大剑","拳套"]),top(["无用大棒","女神之泪"]));
});
test("all S19 icons map to packaged PNGs and retain distinct IDs",()=>{
  assert.equal(catalog.augments.length,358);
  const heroes=Object.values(catalog.heroes);
  assert.equal(new Set(heroes.map(h=>h.icon)).size,94);
  assert.equal(new Set(catalog.augments.map(a=>a.id)).size,358);
  const paths=new Set([...heroes,...catalog.augments].map(h=>h.icon));
  assert.equal(paths.size,363);
  for(const path of paths){
    const png=fs.readFileSync("outputs/tft-assist/"+path);
    assert.equal(png.readUInt32BE(0),0x89504e47);
  }
  for(const n of Object.keys(lab.augments))assert.ok(catalog.augments.some(a=>a.name===n));
});
test("all CN cores ship, with the original nine featured, ordered by strength at equal fit",()=>{
  const {meta}=catalog;
  assert.equal(meta.total,27);
  assert.equal(meta.teams.length,27);
  assert.equal(meta.teams.filter(t=>t.featured).length,9);
  let previous=Infinity;
  for(const {meta:m,featured} of lab.templates){
    assert.equal(featured,m.pick>=1 && m.top>=50 && m.win>=12.5 && m.score>=105);
    assert.ok(Math.abs(m.score-(1.2*m.top+3.2*m.win))<1e-8);
    assert.ok(m.score<=previous);
    previous=m.score;
  }
  const empty={...lab.start(0),bag:[],held:[]};
  assert.deepEqual(lab.rank(empty,lab.templates.slice().reverse()).map(t=>t.id),lab.templates.map(t=>t.id));
});
test("every rated option can be reviewed at its listed stages, with no state mutation",()=>{
  const {pool,high}=catalog.guide;
  assert.equal(Object.keys(pool).length,350);
  assert.equal(Object.values(pool).filter(a=>a.quality).length,high);
  assert.equal(high,154);
  for(const id of ["2-1","3-2","4-2"]){
    const base=until(lab.start(0),id);
    const offered=lab.offers(base);
    assert.equal(new Set(offered.map(n=>pool[n].rarity)).size,1);
    assert.ok(offered.every(n=>lab.available(base).includes(n)));
    for(const name of lab.available(base)){
      const others=lab.available(base).filter(n=>name!==n&&pool[n].rarity===pool[name].rarity);
      const s=lab.setOffers(base,[name,...others.slice(0,2)]);
      const before=JSON.stringify(s);
      const r=lab.advise(s,name);
      assert.ok([0,1,2].includes(r.tier));
      if(!r.tier)assert.ok("SA".includes(r.grade)||pool[name].links||name==="救生员值班中");
      if(!r.available||"CD".includes(r.grade))assert.equal(r.tier,2);
      if(!r.routes.length)assert.ok(r.context);
      if(id==="2-1")assert.ok(r.routes.every(t=>t.level<=7));
      assert.ok(r.routes.length<=2&&r.routes.every(t=>t.meta&&lab.fit(t,name)>0));
      assert.equal(before,JSON.stringify(s));
      assert.ok(pool[name].desc&&!/[@{}<>]/.test(pool[name].desc));
    }
  }
});
test("rarity, stage, excluded routes, replay and pinned choices",()=>{
  const s=lab.start(0);
  assert.throws(()=>lab.setOffers(s,["时间跳跃","时间跳跃","DD街区"]));
  assert.throws(()=>lab.setOffers(s,["时间跳跃","飞升","DD街区"]));
  assert.throws(()=>lab.setOffers(s,["时间跳跃","对冲基金","DD街区"]));
  assert.deepEqual(Array.from(lab.offers(s),n=>lab.advise(s,n).tier),[0,1,1]);
  const a=until(lab.start(1),"3-2");
  assert.equal(lab.advise({...a,focus:"t5"},"叫嚣着狂乱的极致").tier,1);
  assert.equal(lab.advise({...a,focus:"t7"},"叫嚣着狂乱的极致").tier,1);
  const b=lab.setOffers(a,["大剑溢流","法杖溢流","男爵幻域"]);
  const c=lab.choose(b,"法杖溢流");
  assert.equal(c.bag.length,b.bag.length+4);
  assert.throws(()=>lab.choose(c,"男爵幻域"));
  const d=until(c,"4-2");
  assert.ok(!lab.offers(d).includes("法杖溢流"));
  const e=lab.setOffers(s,["救生员值班中","存心失利","时间跳跃"]);
  assert.equal(lab.advise(e,"救生员值班中").routes[0].id,"tc12");
  assert.equal(lab.advise(e,"救生员值班中").tier,1);
  assert.equal(lab.advise(e,"存心失利").tier,1);
});

test("Trade Sector and its plus variant are distinct, mutually exclusive stage choices",()=>{
  const s=lab.start(0);
  assert.equal(lab.augments["DD街区"].stage["2-1"],"B");
  assert.equal(lab.augments["DD街区"].grade,"D");
  assert.ok(!lab.available(s).includes("DD街区+"));
  assert.equal(lab.advise(lab.start(2),"DD街区").tier,1);
  assert.equal(lab.advise(lab.start(3),"DD街区").tier,0);
  assert.equal(lab.advise({...s,focus:"t7"},"DD街区").tier,1);
  assert.equal(lab.advise({...s,focus:"t3"},"DD街区").tier,1);
  const next=until(lab.choose(s,"DD街区"),"3-2");
  assert.ok(!lab.available(next).includes("DD街区+"));
  const normal=lab.setOffers(until(lab.start(0),"3-2"),["DD街区+","飞升","玻璃大炮 II"]);
  assert.equal(lab.advise({...normal,focus:"t6"},"DD街区+").tier,1);
  assert.equal(lab.augments["飞升"].stage["4-2"],"A");
  assert.equal(lab.augments["飞升"].stage["3-2"],"B");
});
test("CN preset roles and gear come from the matched core",()=>{
  const team=lab.templates.find(t=>t.id==="t6");
  assert.deepEqual(Array.from(team.units.slice(0,2)),["贾克斯","内瑟斯"]);
  assert.ok(team.units.includes("萨勒芬妮")&&!team.units.includes("蔚"));
  assert.equal(team.level,6);
  const s={...lab.start(0),bag:["锁子甲","反曲之弓"]};
  assert.equal(lab.gear(s,team).plan[0].item,"泰坦的坚决");
  assert.equal(lab.gear(s,team).plan[0].hero,"贾克斯");
  for(const a of Object.values(lab.augments))for(const id of a.routes||[])
    assert.ok(lab.templates.some(t=>t.id===id),id);
});

test("calendar, one settlement per planning round, PvE drops and terminal horizon",()=>{
  let s=lab.start(0,0);
  assert.equal(lab.stages.length,38);
  assert.equal(lab.stages.filter(r=>r.kind==="pvp").length,25);
  assert.equal(lab.stages.filter(r=>r.kind==="carousel").length,5);
  assert.deepEqual(until(s,"2-1"),lab.start(0));
  assert.throws(()=>lab.advance(lab.start(0),"win"));
  s=until(s,"2-3");
  assert.throws(()=>lab.advance(s));
  const c=step(s);
  assert.equal(lab.stages[c.index].id,"2-4");
  assert.throws(()=>lab.act(c,"xp"));
  assert.throws(()=>lab.advance(c,"win"));
  const after=step(c);
  assert.equal(after.gold,c.gold);
  assert.equal(after.xp,c.xp);
  assert.equal(after.bag.length,c.bag.length+1);
  assert.deepEqual([...after.shop],[...c.shop]);
  const pve=until(after,"2-7");
  assert.throws(()=>lab.advance(pve,"loss",1));
  const next=step(pve);
  assert.equal(next.streak,5);
  assert.equal(next.log.at(-1).streakBonus,2);
  assert.equal(next.bag.length,pve.bag.length+2);
  const final=until(next,"6-7"),done=step(final);
  assert.equal(done.log.length,38);
  assert.equal(done.gold,final.gold);
  assert.equal(done.xp,final.xp);
  assert.equal(done.bag.length,final.bag.length+2);
  assert.throws(()=>lab.advance(done));
  assert.throws(()=>lab.act(done,"roll"));
});
test("shop inventory and deterministic replay, including empty tiers and locked slots",()=>{
  const s=lab.choose(lab.start(0),"DD街区");
  const old=JSON.stringify(s);
  assert.equal(s.gold,22);
  const bought=lab.act(s,"buy",0),name=s.shop[0];
  assert.equal(bought.gold,s.gold-catalog.heroes[name].cost);
  assert.throws(()=>lab.act(bought,"buy",0));
  assert.equal(lab.act(bought,"sell",name).gold,s.gold);
  assert.throws(()=>lab.act(s,"sell","阿狸"));
  for(const action of ["roll","buy","xp"])assert.throws(()=>lab.act({...s,gold:0},action,0));
  assert.equal(JSON.stringify(s),old);
  const next=step(lab.act(bought,"lock"));
  assert.deepEqual(next.shop,bought.shop);
  assert.equal(next.free,1);
  assert.equal(next.seed,bought.seed);
  assert.equal(next.locked,false);
  const rolled=lab.act(next,"roll");
  assert.equal(rolled.gold,next.gold);
  assert.deepEqual(rolled,lab.act(next,"roll"));
  assert.equal(lab.act(rolled,"roll").gold,next.gold-2);
  const owned=Object.fromEntries(Object.entries(catalog.heroes).filter(([,h])=>h.cost===1&&!h.locked).map(([n])=>[n,30]));
  owned["妮蔻"]=29;
  const scarce=lab.act({...s,level:2,owned},"roll");
  assert.deepEqual(Array.from(scarce.shop),["妮蔻",null,null,null,null]);
  for(let level=1;level<=10;level++){
    const shop=lab.act({...s,level},"roll").shop;
    assert.equal(shop.length,5);
    for(const name of shop){
      const h=catalog.heroes[name];
      assert.ok(!h.locked && catalog.rules.odds[level][Math.min(h.cost,5)-1]);
    }
  }
});
test("loss reward before interest, death ends income, XP overflow and timed shop closure",()=>{
  const offered=lab.setOffers(lab.start(0),["救生员值班中","存心失利","时间跳跃"]);
  const s={...lab.choose(offered,"存心失利"),gold:18,streak:5};
  const loss=lab.advance(s,"loss",8);
  assert.deepEqual([loss.hp,loss.gold,loss.free,loss.streak],[92,26,1,-1]);
  for(const n of [-1,0.5,NaN,101])assert.throws(()=>lab.advance(s,"loss",n));
  assert.throws(()=>lab.advance(s,"win",1));
  const dead=lab.advance(s,"loss",100);
  assert.deepEqual([dead.hp,dead.gold,dead.free,dead.xp],[0,18,0,0]);
  assert.throws(()=>lab.advance(dead,"win"));
  let t=lab.choose(lab.start(0),"时间跳跃");
  for(let i=3;i>0;i--){
    assert.equal(t.closed,i);
    assert.throws(()=>lab.act(t,"roll"));
    t=step(t);
  }
  assert.equal(t.closed,0);
  t=step(t);
  assert.deepEqual([t.level,t.xp,t.shop.length],[6,8,5]);
  assert.throws(()=>lab.act({...t,level:10},"xp"));
  const example={...lab.choose(lab.start(0),"DD街区"),gold:49,level:7,xp:54,streak:4,index:lab.stages.findIndex(r=>r.id==="4-3")};
  const saved=step(example),paid=step(lab.act(example,"xp"));
  assert.deepEqual([saved.gold,saved.xp,saved.streak],[62,56,5]);
  assert.deepEqual([paid.gold,paid.level,paid.xp],[57,8,0]);
});
test("Python economy.step parity across every nonterminal planning round",()=>{
  const rows=[];
  for(const [index,r] of lab.stages.entries()){
    if(["opening","carousel"].includes(r.kind)||r.id==="6-7")continue;
    for(const result of r.kind==="pve"?["pve"]:["win","loss"]){
      for(const [gold,level,xp,streak] of [[9,4,8,1],[49,7,58,4],[60,9,66,-5],[0,3,0,-1]]){
        // Force a neutral, already-picked augment for isolated account tests.
        const s={...lab.start(0),index,gold,level,xp,streak,picks:{[index]:"飞升"}};
        const end=lab.advance(s,result==="pve"?undefined:result);
        const a=end.log.at(-1);
        rows.push({input:[r.id,result,gold,level,xp,streak],
          actual:[end.gold,end.level,end.xp,end.streak,a.base,a.interest,a.streakBonus,a.win]});
      }
    }
  }
  const script=`
import json,sys
from economy import Account,step
out=[]
for rid,result,*account in json.load(sys.stdin):
    row=step(Account(*account),tuple(map(int,rid.split('-'))),result)
    a=row.end
    out.append([a.gold,a.level,a.xp,a.streak,row.base,row.interest,row.streak_bonus,row.win])
print(json.dumps(out))`;
  const expected=JSON.parse(require("node:child_process").execFileSync("python3",["-c",script],
    {input:JSON.stringify(rows.map(r=>r.input)),encoding:"utf8"}));
  assert.equal(rows.length,216);
  rows.forEach(({actual,input},i)=>assert.deepEqual(actual,expected[i],input.join(" ")));
});

test("all item images exist and all unordered pairs have exactly one recipe",()=>{
  const {items,recipes}=catalog;
  const names=[...lab.parts,...Object.keys(recipes)];
  assert.equal(names.length,65);
  assert.equal(new Set(names.map(n=>items[n].icon)).size,65);
  assert.equal(new Set(names.map(n=>items[n].id)).size,65);
  assert.equal(Object.keys(items).length,172);
  assert.equal(new Set(Object.values(items).map(x=>x.icon)).size,128);
  for(const n of Object.keys(items)){
    const png=fs.readFileSync("outputs/tft-assist/"+items[n].icon);
    assert.equal(png.readUInt32BE(0),0x89504e47);
  }
  for(const a of lab.parts)for(const b of lab.parts){
    assert.equal(Object.keys(recipes).filter(n=>lab.consume([a,b],n)).length,1);
  }
});
test("all 54 variants preserve the holders, track reversible swaps and cannot double-count core stats",()=>{
  const unique=new Set();
  assert.equal(lab.variants.length,54);
  assert.equal(new Set(lab.presets.map(t=>t.id)).size,81);
  for(const base of lab.templates){
    const branches=lab.variants.filter(t=>t.parent===base.id);
    assert.equal(branches.length,2);
    for(const t of [base,...branches]){
      const key=[...t.units].sort().join("|");
      assert.ok(!unique.has(key),key);
      unique.add(key);
      assert.equal(new Set(t.units).size,t.units.length);
      assert.ok(t.units.every(n=>catalog.heroes[n]));
    }
    for(const t of branches){
      assert.ok(t.when&&t.title&&!t.meta);
      assert.deepEqual(t.units.slice(0,2),base.units.slice(0,2));
      assert.equal(t.level,base.level);
      assert.ok(t.preferred.flat().every(n=>catalog.items[n]));
      const s={...lab.start(0),focus:t.id};
      const pool=lab.candidates(s);
      assert.equal(pool.length,27);
      assert.ok(pool.includes(t)&&!pool.includes(base));
      assert.equal(lab.fit(t,"DD街区"),lab.fit(base,"DD街区"));
      for(const from of [base,...branches]){
        const {keep,drop,add}=lab.changes(from,t);
        assert.deepEqual([...keep,...drop].sort(),[...from.units].sort());
        assert.deepEqual([...keep,...add].sort(),[...t.units].sort());
      }
    }
  }
  const jax=lab.variants.find(t=>t.id==="t6-v2");
  assert.equal(lab.advise({...lab.start(0),focus:jax.id},"DD街区").routes[0].id,jax.id);
  assert.ok(lab.templates.find(t=>t.id==="tc17").units.includes("阿卡丽·真实"));
  assert.ok(lab.templates.find(t=>t.id==="tc03").units.includes("阿卡丽·KDA"));
  assert.equal(lab.templates.find(t=>t.id==="tc02").units[0],"泽丽");
});

const route=(s,id)=>opening.assess(s,lab.presets.find(t=>t.id===id));
test("only owned copies can qualify a route after the augment and shop reveal",()=>{
  const pair=lab.start(3),flat=lab.start(2);
  for(const t of lab.templates){
    assert.equal(route(lab.start(0,0),t.id).ready,false);
    assert.equal(route({...pair,focus:t.id},t.id).ready,false);
  }
  assert.equal(route(lab.choose(pair,"DD街区"),"t6").ready,true);
  assert.equal(route(lab.choose(pair,"潘朵拉的装备 II"),"t6").ready,false);
  assert.equal(route(lab.choose({...pair,bag:["巨人腰带"]},"DD街区"),"t6").ready,false);
  assert.equal(route(lab.choose({...flat,focus:"t6"},"DD街区"),"t6").ready,false);
  const offer=lab.start(2,3,3); // the second Jax will appear after selection
  assert.deepEqual(lab.advise(offer,"DD街区"),lab.advise(flat,"DD街区"));
  assert.equal(lab.advise(offer,"DD街区").tier,1);
  const picked=lab.choose(offer,"DD街区"),slot=picked.shop.indexOf("贾克斯");
  assert.notEqual(slot,-1);
  const bought=lab.act(picked,"buy",slot);
  assert.equal(route(picked,"t6").ready,false);
  assert.ok(route(bought,"t6").ready);
  assert.equal(route(lab.act(bought,"sell","贾克斯"),"t6").ready,false);
  assert.equal(bought.firstPick.owned.贾克斯,1);
  assert.equal(bought.beforePick.shop.length,0);
  assert.equal(bought.firstPick.shop,undefined);
  assert.equal(bought.shop[slot],null);
  assert.equal(route(lab.advance(picked,"win"),"t6").ready,false);
});
test("special augment, locked carry, automatic unlock deadline and inventory",()=>{
  const r=lab.start(5);
  assert.equal(route(lab.choose(r,"存心失利"),"tc12").ready,false);
  const rescue=lab.choose(r,"救生员值班中");
  assert.equal(rescue.owned.雷克顿,3);
  assert.ok(route(rescue,"tc12").ready);
  const zig=lab.choose(lab.start(4),"刷新.exe");
  assert.equal(zig.owned.吉格斯,5);
  assert.equal(route(zig,"t9").ready,false);
  const unlocked=lab.act(zig,"unlock","可酷伯");
  assert.equal(unlocked.owned.可酷伯,undefined);
  assert.equal(route(unlocked,"t9").ready,true);
  assert.equal(lab.act(unlocked,"roll").shop.at(-1),"可酷伯");
  assert.throws(()=>lab.act(unlocked,"unlock","可酷伯"));
  assert.throws(()=>lab.act(zig,"unlock","金克丝"));
  assert.throws(()=>lab.act(lab.choose(lab.start(3),"DD街区"),"unlock","艾希"));
  let a=lab.choose(lab.start(3),"DD街区");
  const missed=until(a,"2-5");
  assert.match(route(missed,"t6").gaps.map(g=>g.text).join(" "),/错过/);
  assert.throws(()=>lab.act(missed,"unlock","萨勒芬妮"));
  for(let i=0;i<4;i++)a=lab.act(a,"roll");
  assert.ok(rounds.isOpen(a,"萨勒芬妮"));
  assert.equal(a.guarantees[0],"萨勒芬妮");
  assert.equal(lab.act(a,"roll").shop[4],"萨勒芬妮");
  assert.equal(route({...until(a,"2-5"),owned:{...a.owned,贾克斯:3}},"t6").ready,true);
  assert.ok(!rounds.isOpen(lab.act(missed,"roll"),"萨勒芬妮"));
  const ashe=lab.choose(lab.start(9),"DD街区");
  const withBow=lab.act(ashe,"unlock","艾希");
  assert.equal(route(withBow,"tc10").ready,false);
  const available=lab.act(withBow,"roll");
  assert.equal(available.shop[4],"艾希");
  assert.equal(lab.act(available,"buy",4).owned.艾希,1);
});
test("three-cost replay pairs have identical cards and independent econ, timing, item and partner gates",()=>{
  for(const [hero,drill] of Object.entries(lab.drills)){
    const id=lab.templates.find(t=>t.units[0]===hero).id;
    const start=lab.choose(lab.start(drill.scenario),"贪财");
    assert.equal(route(start,id).ready,false);
    const good=lab.replay(hero,"贪财"),poor=lab.replay(hero,"三幻神");
    assert.deepEqual(good.shop,poor.shop);
    assert.deepEqual(good.owned,poor.owned);
    assert.equal(good.owned[hero],4);
    assert.equal(opening.stage(good),"3-5");
    assert.equal(good.level,7);
    assert.ok(good.gold>poor.gold);
    assert.ok(route(good,id).ready,hero);
    const richer={...poor,gold:100};
    assert.equal(route(richer,id).ready,false);
    assert.match(route(richer,id).gaps[0].text,/经济/);
    assert.equal(route({...good,gold:51},id).ready,false);
    assert.equal(route({...good,gold:53},id).ready,true);
    assert.equal(route({...good,gold:49,free:2},id).ready,true);
    for(const patch of [{level:6},{level:8},{hp:20},{bag:[]},{owned:{...good.owned,[drill.partner]:1}},
      {owned:{...good.owned,[hero]:3}},{index:lab.stages.findIndex(r=>r.id==="4-1")}]){
      assert.equal(route({...good,...patch},id).ready,false,hero+" "+JSON.stringify(patch));
    }
    assert.equal(route({...good,owned:{...good.owned,[hero]:9}},id).completed,true);
    const other=rounds.scout(good,{[hero]:4});
    assert.equal(route(other,id).ready,false);
    assert.equal(route(rounds.scout(other,{}),id).ready,true);
    assert.throws(()=>rounds.scout(good,{[hero]:18}));
    assert.throws(()=>rounds.scout(good,{[hero]:-1}));
    const blocked=rounds.scout(good,{[hero]:10});
    assert.match(route(blocked,id).gaps[0].text,/牌池/);
  }
  const d=lab.replay("德莱文","贪财");
  assert.equal(d.gold,73);
  assert.equal(lab.replay("德莱文","三幻神").gold,53);
  assert.equal(opening.levelCost({...d,level:6,xp:20},7),16);
  const v=lab.replay("佛耶戈","贪财");
  assert.ok(!route({...v,bag:["暴风大剑","拳套"]},"tc21").ready);
  assert.throws(()=>lab.replay("弗拉基米尔","贪财"));
});
test("duplicate-free board uses actual holdings and four-unit reference, never treats pairs as two stars",()=>{
  const {boards}=catalog.opening;
  assert.equal(boards.length,80);
  assert.equal(new Set(boards.map(b=>b.units.slice().sort().join(","))).size,80);
  for(const b of boards){
    const s={...lab.start(0),held:b.units,owned:Object.fromEntries(b.units.map(n=>[n,1]))};
    assert.equal(opening.board(s).ref.matched,4);
  }
  for(let i=0;i<lab.starts.length;i++){
    const s=lab.start(i),before=JSON.stringify(s);
    assert.equal(s.held.length,new Set(s.held).size);
    assert.equal(Object.values(s.owned).reduce((a,b)=>a+b),4);
    const line=opening.board(s);
    assert.ok(line.units.every(n=>s.owned[n]));
    assert.ok(line.units.length<=s.level);
    for(const n of s.held)if(s.owned[n]===2)assert.equal(opening.stars(s,n),1);
    assert.ok(lab.offers(s).every(n=>lab.available(s).includes(n)));
    assert.equal(new Set(lab.offers(s).map(n=>lab.augments[n].rarity)).size,1);
    opening.shop(s,line);
    assert.equal(JSON.stringify(s),before);
  }
  const empty={...lab.start(0),held:[],owned:{}};
  assert.equal(opening.board(empty).units.length,0);
  assert.ok(opening.equipment(empty,opening.board(empty)).list.every(x=>x.hold&&!x.hero));
});
test("both datasets determine item flexibility. Variants, repeated cores and effects are not extra votes",()=>{
  const sources=catalog.opening;
  assert.equal(sources.comps.length,22);
  assert.equal(lab.templates.filter(opening.analogue).length,17);
  assert.equal(Object.keys(sources.items).length,36);
  for(const item of Object.keys(sources.items)){
    const e=opening.evidence[item];
    assert.equal(new Set(e.targets).size,e.targets.length);
    assert.ok(e.both.every(n=>e.cn.includes(n)&&e.desk.includes(n)&&e.targets.includes(n)));
    assert.equal(e.grade==="泛用",e.both.length>=2&&e.targets.length>=4);
  }
  const shojin=opening.evidence.朔极之矛;
  assert.ok(shojin.both.includes("霞")&&shojin.both.includes("阿狸"));
  const s=lab.choose(lab.start(3),"DD街区"),line=opening.board(s);
  const row=opening.ordered(s,lab.templates)[0];
  assert.equal(opening.equipment(s,line,row).list[0].item,"泰坦的坚决");
  const a=lab.craft(s,"泰坦的坚决");
  assert.equal(opening.equipment(a,line,row).list.length,0);
  const conflict={...s,bag:catalog.recipes.日炎斗篷,made:["红霸符"]};
  assert.ok(opening.equipment(conflict,line).list[0].hold);
  const one={...s,level:1,held:["内瑟斯"],made:["窃贼手套","狂徒铠甲"]};
  assert.equal(opening.equipment(one,opening.board(one)).assigned.filter(x=>x.hero).length,1);
});

test("joint purchase preview respects the budget and two-stage arrival windows",()=>{
  const s={...lab.start(3),held:["贾克斯","莉莉娅"],owned:{贾克斯:1,莉莉娅:1},gold:2};
  const a={...lab.choose(s,"DD街区"),shop:["贾克斯","内瑟斯",null,null,null]};
  const team=lab.templates.find(t=>t.id==="t6");
  assert.equal(opening.preview(s,team).afterBuy,undefined);
  const post=opening.ordered(a,[team])[0];
  assert.equal(post.afterBuy,true);
  assert.equal(post.price,4);
  assert.deepEqual([...post.purchases],["贾克斯","内瑟斯"]);
  assert.equal(opening.preview({...a,gold:3},team).afterBuy,undefined);
  const bought=lab.act(lab.act(a,"buy",0),"buy",1);
  assert.ok(route(bought,"t6").ready);
  const timely=lab.advance(bought,"win");
  assert.ok(route(timely,"t6").ready);
  const late={...timely,endFirst:{贾克斯:1,内瑟斯:1}};
  assert.equal(route(late,"t6").ready,false);
  assert.equal(route({...late,owned:{...late.owned,内瑟斯:2}},"t6").ready,true);
  assert.equal(route({...late,index:10,endTwo:{贾克斯:1},owned:{...late.owned,贾克斯:4}},"t6-v1").ready,false);
});
test("shop sampling removes scouted copies and never promises a missing locked high-cost carry",()=>{
  const s=lab.choose(lab.start(1),"DD街区");
  const n="吉格斯";
  const empty=rounds.scout({...s,shop:[]},{[n]:30});
  for(let seed=1;seed<=30;seed++)assert.equal(lab.act({...empty,level:2,seed},"roll").shop.includes(n),false);
  const lategame={...s,index:lab.stages.findIndex(r=>r.id==="4-3"),level:8};
  assert.equal(route(lategame,"tc24").ready,false);
  assert.throws(()=>lab.act(lategame,"unlock","薇恩"));
  const ready={...lategame,held:["霞","蕾欧娜"],owned:{霞:1,蕾欧娜:1}};
  assert.equal(route(ready,"t3").ready,true);
  assert.equal(route({...ready,index:3},"t3").ready,false);
});

test("all three augment rounds defer drawing without leaking hidden cards into any advice",()=>{
  for(const [previous,id] of [["1-4","2-1"],["3-1","3-2"],["4-1","4-2"]]){
    const prev=until(lab.start(2,0,3),previous);
    const s=step(prev);
    assert.equal(opening.stage(s),id);
    assert.ok(rounds.pending(s));
    assert.equal(s.seed,prev.seed);
    assert.equal(s.shop.length,0);
    assert.equal(rounds.visibleShop(s).length,0);
    assert.throws(()=>lab.act(s,"buy",0));
    assert.throws(()=>lab.act(s,"roll"));
    const stale={...s,shop:["贾克斯","内瑟斯","贾克斯","烈娜塔·戈拉斯克","贾克斯"]};
    const before=JSON.stringify(s);
    for(const name of lab.offers(s)){
      const advice=lab.advise(s,name);
      assert.deepEqual(lab.advise(stale,name),advice);
      assert.doesNotMatch(advice.note,/店内|买下/);
      const after=lab.choose(s,name);
      assert.equal(after.beforePick.shop.length,0);
      assert.equal(after.beforePick.seed,s.seed);
      assert.equal(after.shop.length,after.closed?0:5);
      if(after.closed)assert.equal(after.seed,s.seed);
      else assert.notEqual(after.seed,s.seed);
      assert.deepEqual(lab.choose(s,name),after);
      assert.throws(()=>lab.choose(after,name));
    }
    assert.equal(JSON.stringify(s),before);
    assert.equal(opening.shop(stale,opening.board(s)).length,0);
    assert.deepEqual(opening.transitions(stale),opening.transitions(s));
    assert.equal(rounds.available(stale,"贾克斯"),rounds.available(s,"贾克斯"));
    assert.deepEqual(opening.ordered(stale,lab.templates),opening.ordered(s,lab.templates));
  }
});
test("a previous lock survives the choice with empty slots and pending unlocks intact",()=>{
  for(const id of ["3-1","4-1"]){
    const s=until(lab.start(0),id);
    const locked=lab.act(lab.act(s,"buy",0),"lock");
    const wait=step({...locked,unlocked:["可酷伯"],guarantees:["可酷伯"]});
    assert.ok(rounds.pending(wait));
    assert.equal(wait.shop.length,0);
    assert.equal(wait.seed,locked.seed);
    const t=lab.choose(wait,lab.offers(wait)[0]);
    assert.equal(t.seed,locked.seed);
    assert.deepEqual(t.shop,locked.shop);
    assert.equal(t.shop[0],null);
    assert.equal(t.locked,false);
    assert.equal(t.carriedShop,undefined);
    assert.equal(lab.act(t,"roll").shop[4],"可酷伯");
  }
});
test("no preview draw consumes an unlock and guaranteed grants precede the draw",()=>{
  const s={...lab.start(4),unlocked:["可酷伯"],guarantees:["可酷伯"]};
  for(const name of lab.offers(s))lab.advise(s,name);
  assert.deepEqual([...s.guarantees],["可酷伯"]);
  const picked=lab.choose(s,"刷新.exe");
  assert.equal(picked.owned.吉格斯,5);
  assert.equal(picked.shop[4],"可酷伯");
  assert.equal(picked.guarantees.length,0);
  const tiny=rounds.scout(lab.start(4),{吉格斯:25});
  const exhausted=lab.choose(tiny,"刷新.exe");
  assert.equal(exhausted.owned.吉格斯,5);
  assert.ok(!exhausted.shop.includes("吉格斯"));
});
