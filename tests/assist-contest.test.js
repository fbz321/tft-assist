const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const src=["data","loot","timed","rounds","opening","model","rivals","duel","contest"].map(n=>
  fs.readFileSync((n==="data"?"outputs/tft-assist/":"extension/")+n+".js","utf8")).join("\n");
const {rounds,lab,contest,catalog,opening}=vm.runInNewContext(src+";({rounds,lab,contest,catalog,opening})",{structuredClone});
const approx=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-11,actual+" != "+expected);
const byId=id=>rounds.stages.findIndex(r=>r.id===id);
const state=(n="吉格斯",count=8)=>({...rounds.randomStart(12),index:byId("1-3"),held:[n],owned:{[n]:count},
  shop:[],gold:30,lobby:{bots:[]},pooled:{}});
function five(stock,other){
  let miss=1;
  for(let i=0;i<5;i++)miss*=(other-i)/(stock+other-i);
  return 1-miss;
}

test("probability uses the shared tier denominator and releases the current shop before reroll",()=>{
  const s=state();
  // Fourteen open one-cost champions. One more can be unlocked.
  const other=13*30;
  const a=contest.odds(s,"吉格斯",1,3);
  approx(a.one,five(22,other));approx(a.target,a.one);
  const scarce={...s,pooled:{吉格斯:9}};
  const b=contest.odds(scarce,"吉格斯",1,3);
  approx(b.one,five(13,other));assert.ok(b.one<a.one);
  const easier=contest.odds({...s,pooled:{妮蔻:6}},"吉格斯",1,3);
  approx(easier.one,five(22,other-6));assert.ok(easier.one>a.one);
  approx(contest.odds({...s,owned:{吉格斯:8,妮蔻:9}},"吉格斯").one,five(22,other-30));
  const locked={...s,shop:["吉格斯","妮蔻",null,null,null],locked:true};
  const now=contest.odds(locked,"吉格斯",1,1);
  approx(now.one,a.one);assert.equal(now.target,1);assert.equal(now.visible,1);
  assert.equal(contest.odds({...s,pooled:{吉格斯:22}},"吉格斯").one,0);
  assert.equal(contest.odds(state("吉格斯",9),"吉格斯").one,0);
});

test("rolling accounts for buy cost, free rolls, queued guaranteed cards, pending augments and inaccessible tiers",()=>{
  const s=state();
  const saved=JSON.stringify(s);
  const p=contest.odds(s,"吉格斯").one;
  assert.equal(contest.odds(s,"吉格斯",1,2).target,0);
  const a=contest.odds({...s,free:2},"吉格斯",1,3);
  assert.equal(a.rolls,3);approx(a.target,1-(1-p)**3);
  assert.equal(contest.odds({...s,free:10},"吉格斯",1,0).target,0);
  const blocked=contest.odds(s,"可酷伯");
  assert.equal(blocked.locked,true);assert.equal(blocked.target+blocked.one,0);
  const guaranteed={...state("可酷伯",8),unlocked:["可酷伯"],guarantees:["可酷伯"]};
  assert.equal(contest.odds(guaranteed,"可酷伯",1,3).target,1);
  const forcedOther=contest.odds(guaranteed,"吉格斯");
  let miss=1;
  for(let k=0;k<4;k++)miss*=(13*30+21-k)/(14*30+21-k);
  approx(forcedOther.one,1-miss);
  assert.equal(contest.odds({...s,closed:2},"吉格斯").one,0);
  assert.equal(contest.odds({...s,index:byId("2-1")},"吉格斯").paused,true);
  const low={...state("薇恩",2),guarantees:["可酷伯","薇恩"],unlocked:["可酷伯","薇恩"]};
  assert.equal(contest.odds(low,"薇恩",1,6).target,0);
  assert.equal(contest.odds(low,"薇恩",1,8).target,1);
  assert.equal(JSON.stringify(s),saved);
});

test("multiple-hit distribution reproduces the original uncontested Python benchmark at each level",()=>{
  for(const n of ["霞","金克丝","泽丽"]){
    const s={...state(n,1),index:byId("3-5")};
    for(let level=5;level<=10;level++){
      const row=contest.odds(s,n,level,30);
      assert.equal(row.goal,3);
      assert.ok(Math.abs(row.target*100-catalog.heroes[n].benchmark[level])<=.0051,n+" "+level);
    }
  }
});

test("the automatic fourth reroll unlock reserves one slot of the following shop only",()=>{
  const s={...state(),earlyRolls:3};
  const miss=1-contest.odds(s,"吉格斯").one;
  let miss4=1;
  for(let k=0;k<4;k++)miss4*=(13*30-k)/(13*30+22-k);
  approx(contest.odds(s,"吉格斯",1,7).target,1-miss**2*miss4);
  const late={...s,index:byId("2-5")};
  approx(contest.odds(late,"吉格斯",1,7).target,1-miss**3);
});

test("visible holdings, committed rivals, blocked stock, leader and elimination are distinct",()=>{
  const d=lab.replay("德莱文","贪财");
  const team=lab.templates.find(t=>t.id==="t5");
  const active={seat:2,hp:30,field:["德莱文","卡莎","布隆"],made:["无尽之刃"],owned:{德莱文:4}};
  const withBot=bot=>({...d,lobby:{bots:[bot]},pooled:{德莱文:bot.hp?bot.owned.德莱文:0}});
  const route=s=>opening.assess(s,team);
  const pair=withBot({...active,field:["卡莎"],owned:{德莱文:2}});
  assert.equal(route(pair).competition.held,2);
  assert.equal(route(pair).competition.rivals.length,0);
  assert.equal(route(pair).ready,true);
  const signal=withBot({...active,owned:{德莱文:2}});
  assert.deepEqual([...route(signal).competition.rivals],[2]);
  const hit=withBot(active);
  assert.equal(route(hit).ready,false);
  assert.match(route(hit).gaps[0].text,/同行/);
  const lead={...hit,owned:{...hit.owned,德莱文:6}};
  assert.ok(route(lead).competition.leading);
  assert.ok(route(lead).ready);
  const blocked={...lead,lobby:{bots:[active,{...active,seat:3,owned:{德莱文:6}}]},pooled:{德莱文:10}};
  assert.ok(route(blocked).competition.impossible);
  assert.equal(route(blocked).ready,false);
  assert.equal(contest.odds(blocked,"德莱文",7,100).target,0);
  const done=route({...hit,owned:{...hit.owned,德莱文:9}});
  assert.ok(done.ready);assert.equal(done.competition.penalty,0);
  const freed=withBot({...active,hp:0});
  assert.equal(route(freed).competition.held,0);
  assert.ok(route(freed).ready);
  assert.ok(contest.odds(freed,"德莱文").one>contest.odds(hit,"德莱文").one);
});

test("the same inventory can reorder eligible routes, with no inference of rivals from hidden shops",()=>{
  const s={...state(),index:byId("4-1"),level:8,held:["霞","烬","蕾欧娜","内瑟斯"],
    owned:{霞:1,烬:1,蕾欧娜:1,内瑟斯:1},made:["无尽之刃"]};
  const teams=lab.templates.filter(t=>["t3","tJ"].includes(t.id));
  const first=x=>opening.ordered(x,teams)[0].lead;
  assert.equal(first(s),"霞");
  const hidden={...s,pooled:{霞:3},lobby:{bots:[{seat:5,hp:50,owned:{},shop:["霞","霞","霞"]}]}};
  assert.equal(first(hidden),first(s));assert.equal(contest.info(hidden,"霞").held,0);
  assert.ok(contest.odds(hidden,"霞").one<contest.odds(s,"霞").one);
  const committed={...hidden,lobby:{bots:[{seat:5,hp:50,owned:{霞:3},field:["霞"]}]}};
  assert.equal(first(committed),"烬");
  assert.equal(contest.odds(committed,"霞").one,contest.odds(hidden,"霞").one);
});

test("a contested defensive carrier lowers the route preference without forcing an unrelated carry pivot",()=>{
  const s={...state(),index:byId("4-1"),level:8,held:["霞","烬","蕾欧娜","内瑟斯"],
    owned:{霞:1,烬:1,蕾欧娜:1,内瑟斯:1},made:["无尽之刃"]};
  const teams=lab.templates.filter(t=>["t3","tJ"].includes(t.id));
  const n="孙悟空",qty=rounds.copies(n)-2;
  const hit={...s,lobby:{bots:[{seat:4,hp:39,owned:{[n]:qty}}]},pooled:{[n]:qty}};
  const rows=opening.ordered(hit,teams);
  assert.equal(rows[0].lead,"烬");
  assert.equal(rows[1].lead,"霞");
  assert.equal(rows[1].ready,true);
  assert.equal(rows[1].support.held,qty);
  assert.equal(rows[1].competition.rivals.length,0);
  assert.equal(contest.support({...s,owned:{...s.owned,[n]:3}},rows[1].team),null);
});
