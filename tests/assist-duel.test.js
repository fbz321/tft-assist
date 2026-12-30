const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const js=["data","loot","timed","rounds","opening","model","rivals","duel"]
  .map(n=>fs.readFileSync("outputs/tft-assist/"+n+".js","utf8")).join("\n");
const {catalog,rounds,timed,opening,lab,rivals,duel}=vm.runInNewContext(js+";({catalog,rounds,timed,opening,lab,rivals,duel})",{structuredClone});
const plain=x=>JSON.parse(JSON.stringify(x));
const k=id=>lab.stages.findIndex(r=>r.id===id);
function arrive(seed=12){
  let s=rounds.randomStart(seed);
  for(let i=0;i<3;i++)s=lab.advance(s);
  return s;
}
const pick=s=>lab.choose(s,lab.offers(s)[0]);
function fixed(s,name){
  return lab.choose({...s,offers:{[s.index]:[name]}},name);
}
test("only explicit PvP confirmation draws a rival and no forecast reveals delayed prizes",()=>{
  const pending=arrive(),saved=rivals.get;
  let calls=0;
  rivals.get=(...args)=>{calls++;return saved(...args)};
  try{
    for(const state of [pending,rounds.randomStart(0),lab.start(0)])assert.throws(()=>duel.resolve(state));
    const s=pick(pending),copy=plain(s);
    for(const name of lab.offers(pending))lab.advise(pending,name);
    assert.ok(duel.prepare(s).cards.length);
    lab.advance(s,"win",0,true);
    lab.advance(s,"loss",8,true);
    assert.equal(calls,0);
    assert.deepEqual(plain(s),copy);
    duel.resolve(s);
    assert.equal(calls,1);
    assert.deepEqual(plain(s),copy);
  }finally{rivals.get=saved}
});
test("seeded reports only use actual fielded pieces, items and selected buffs",()=>{
  const s={...pick(arrive()),level:3,held:["布隆","安妮","卡莎"],owned:{布隆:2,安妮:1,卡莎:1},
    made:["狂徒铠甲"],picks:{3:"玻璃大炮 II"}};
  const result=(state,field=["布隆","安妮"],gear=["布隆"])=>duel.resolve(state,field,gear).log.at(-1).battle;
  const base=result(s);
  assert.deepEqual(plain(base),plain(result({...s,focus:"t9",shop:["安妮"],gold:500,bag:["无用大棒","女神之泪"],owned:{...s.owned,卡莎:9}})));
  assert.deepEqual(plain(base.home.buffs),["玻璃大炮 II"]);
  assert.equal(base.home.cards[0].star,1);
  const better=result({...s,owned:{...s.owned,布隆:3}});
  assert.ok(better.home.life>base.home.life&&better.home.rate>base.home.rate);
  assert.ok(result(s,undefined,[""]).home.life<base.home.life);
  assert.deepEqual(plain(base.away),plain(better.away));
  assert.equal(base.home.jitter,better.home.jitter);
  assert.throws(()=>result(s,["布隆","布隆"]));
  assert.throws(()=>result(s,["奥拉夫"]));
  assert.throws(()=>result({...s,level:1}));
  assert.throws(()=>result(s,undefined,["卡莎"]));
  assert.throws(()=>result({...s,made:["窃贼手套","日炎斗篷"]},undefined,["布隆","布隆"]));
  assert.throws(()=>result({...s,made:Array(4).fill("日炎斗篷")},undefined,Array(4).fill("布隆")));
  assert.throws(()=>result(s,undefined,[]));
});
test("all 25 PvP dates reconcile against the same manual result, including the following shop, rewards and carousel",()=>{
  let s=rounds.randomStart(129);
  let n=0;
  for(const r of lab.stages){
    if(rounds.pending(s))s=pick(s);
    if(r.kind!=="pvp"){s=lab.advance(s,r.kind==="carousel"?0:undefined);continue}
    // Compare each date regardless of whether the unplayed account would die.
    s={...s,hp:100};
    const actual=duel.resolve(s),row=actual.log.at(-1);
    const {base,alive,home,away,trace}=row.battle;
    assert.equal(base,[0,0,2,6,7,10,12][+r.id[0]]);
    assert.equal(row.damage,row.result==="win"?0:base+alive.length);
    assert.ok(alive.length>0);
    assert.equal(home.cards.length+away.cards.length,trace.length+alive.length);
    assert.ok(trace.every(([t],i)=>Number.isFinite(t)&&(!i||t>=trace[i-1][0])));
    const expected=lab.advance(s,row.result,row.damage);
    const replay=duel.resolve(plain(s));
    assert.deepEqual(plain(actual),plain(replay));
    delete row.battle;
    assert.deepEqual(plain(actual),plain(expected));
    s=actual;n++;
  }
  assert.equal(n,25);
  assert.equal(s.log.length,38);
});
test("lethal loss with an empty field neither pays income nor draws another shop",()=>{
  const s={...pick(arrive(99)),hp:1};
  const next=duel.resolve(s,[],s.made.map(()=>""));
  const row=next.log.at(-1);
  assert.equal(next.hp,0);
  assert.equal(row.damage,1);
  assert.equal(row.result,"loss");
  assert.equal(row.battle.alive.length,row.battle.away.cards.length);
  assert.equal(next.index,lab.stages.length);
  assert.equal(next.seed,s.seed);
  assert.equal(next.gold,s.gold);
  assert.equal(row.base+row.interest+row.xp,0);
});
test("timed rewards count committed fights only and respect purchase, choice and settlement level-ups",()=>{
  let s=fixed(arrive(),"团队建设");
  assert.equal(s.tools.filter(n=>n==="次级英雄复制器").length,1);
  assert.equal(timed.upcoming(s)[0].id,"2-6");
  while(s.index<k("2-6"))s=lab.stages[s.index].kind==="carousel"?lab.advance(s,0):lab.advance(s,"win");
  const prior=plain(s);
  assert.equal(lab.advance(s,"win",0,true).delayed,undefined);
  assert.deepEqual(plain(s),prior);
  const after=duel.resolve(s);
  assert.match(after.log.at(-1).delayed[0],/团队建设/);
  assert.equal(after.tools.filter(n=>n==="次级英雄复制器").length,2);
  assert.equal(timed.upcoming(after).length,0);
  const threshold=catalog.rules.thresholds[4];
  const b={...fixed(arrive(),"游神的眷顾"),level:4,xp:threshold-2,gold:55,anvils:[]};
  const xp=lab.act(b,"xp");
  assert.equal(xp.anvils.length,1);
  assert.match(xp.actions.at(-1),/游神的眷顾/);
  const natural=lab.advance(b,"win");
  assert.deepEqual(plain(natural.anvils),plain(xp.anvils));
  assert.match(natural.log.at(-1).delayed[0],/5 级/);
  const picked=fixed({...b,index:k("3-2"),shop:[]},"升级咯！");
  assert.equal(picked.anvils.length,1);
  assert.ok(picked.pickReceipt.some(x=>x.includes("游神的眷顾")));
  assert.equal(fixed({...b,index:k("3-2"),hp:84},"四分之四拍").hp,88);
});
test("the stat snapshot and all modeled combat augments match the bundled set",()=>{
  assert.equal(Object.keys(catalog.heroes).length,94);
  const s=pick(arrive(33));
  for(const n of duel.effects)assert.ok(lab.augments[n],n);
  for(const [name,h] of Object.entries(catalog.heroes)){
    assert.ok(h.stats.armor&&h.stats.magicResist&&h.stats.attackSpeed);
    const state={...s,held:[name],owned:{[name]:1},made:[]};
    const {home}=duel.resolve(state).log.at(-1).battle;
    assert.ok(home.life>0&&home.rate>0,name);
  }
});
test("pressure discounts interest for real field gains, with no stage-two panic or reliance on the next shop",()=>{
  let s=rounds.randomStart(2);
  while(s.index<k("3-1")){
    const r=lab.stages[s.index];
    if(rounds.pending(s))s=pick(s);
    s=lab.advance(s,r.kind==="pvp"?"win":r.kind==="carousel"?0:undefined);
  }
  s={...s,gold:20,level:4};
  const losses=s.log.map(r=>["2-5","2-6"].includes(r.id)?{...r,result:"loss",damage:6}:r);
  const hit={...s,log:losses,hp:88,streak:-2};
  const low={...s,hp:10};
  assert.equal(opening.pressure(s),"");
  assert.equal(opening.pressure({...hit,index:k("2-7")}),"");
  assert.match(opening.pressure(hit),/12 血/);
  assert.match(opening.pressure(low),/出局/);
  assert.equal(opening.early(s).buy.length,0);
  assert.ok(opening.early(hit).buy.length);
  assert.deepEqual(plain(opening.early(low).buy),plain(opening.early(hit).buy));
  const hidden={...hit,index:k("3-2"),shop:[]};
  assert.equal(opening.pressure(hidden),"");
  assert.equal(opening.early(hidden).buy.length,0);
});
test("radiant equipment uses the corresponding normal role, emblems update actual combat traits once",()=>{
  const s={...pick(arrive()),held:["内瑟斯","安妮"],owned:{内瑟斯:1,安妮:1},made:["光明版狂徒铠甲","护卫纹章"]};
  const line=duel.prepare(s);
  assert.deepEqual(plain(line.holders),["内瑟斯","安妮"]);
  assert.ok(line.traits.includes("2 护卫"));
  assert.throws(()=>duel.prepare(s,s.held,["内瑟斯","内瑟斯"]),/已拥有/);
  const disabled=duel.resolve(s,s.held,["内瑟斯",""]).log.at(-1).battle.home;
  assert.ok(!disabled.traits.includes("2 护卫"));
  const report=duel.resolve(s).log.at(-1).battle.home;
  assert.ok(report.traits.includes("2 护卫"));
  assert.ok(report.life>disabled.life);
  const one={...s,held:["内瑟斯"],made:["光明版窃贼手套","狂徒铠甲"]};
  assert.deepEqual(plain(duel.prepare(one).holders),["内瑟斯",""]);
  assert.throws(()=>duel.prepare(one,one.held,["内瑟斯","内瑟斯"]),/独占/);
});
