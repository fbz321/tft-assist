const {test}=require("node:test");
const vm=require("node:vm"),fs=require("node:fs"),assert=require("node:assert/strict");
const src="data loot timed rounds opening model rivals duel arena contest lobby augmentfit valuation hexplan hexcontext".split(" ")
  .map(n=>fs.readFileSync("outputs/tft-assist/"+n+".js","utf8")).join("\n");
const {lab,rounds,hexPlan,hexContext}=vm.runInNewContext(src+";({lab,rounds,hexPlan,hexContext})",{structuredClone});
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" != "+b);

// Independent exhaustive search considers all possible first actions and
// then reoptimizes for every draw. Equal scores are still distinct names.
function brute(cards,free,pool,protect){
  const best=Math.max(...cards);
  if(!pool.length)return best;
  let value=best;
  for(const i of free){
    if(protect&&cards.every((v,j)=>i===j||v<best))continue;
    const left=free.filter(j=>j!==i);
    let sum=0;
    for(let j=0;j<pool.length;j++){
      const next=cards.slice();next[i]=pool[j];
      sum+=brute(next,left,pool.filter((_,k)=>k!==j),protect);
    }
    value=Math.max(value,sum/pool.length);
  }
  return value;
}
test("adaptive refresh plan matches full action tree for ties, locked slots, repeated scores and short pools",()=>{
  for(const protect of [true,false])for(const pool of [[10,30,60,90],[40,40,40,90],[10,80],[],[70]]){
    for(let mask=0;mask<8;mask++)for(let k=0;k<27;k++){
      const scores=[0,1,2].map(i=>[20,40,70][Math.floor(k/3**i)%3]);
      const free=[0,1,2].filter(i=>mask>>i&1);
      const p=hexPlan.solve(scores,free,pool,protect);
      approx(p.expected,brute(scores,free,pool,protect));
      if(p.next!==null)assert.ok(free.includes(p.next)&&p.expected>p.base);
      if(protect)approx(p.worse,0);
      assert.ok(p.better+p.worse<=1+1e-9);
    }
  }
});
test("one click, stopping and subsequent rolls have different odds",()=>{
  const p=hexPlan.solve([80,20,30],[0,1,2],[5,90,50,70]);
  assert.equal(p.next,1);approx(p.options[1].better,1/4);
  approx(p.better,1/2);approx(p.expected,85);
  const keep=hexPlan.solve([50,40,20],[0],[90,30]);
  const risk=hexPlan.solve([50,40,20],[0],[90,30],false);
  assert.equal(keep.next,null);assert.equal(risk.next,0);
  approx(keep.options[0].worse,.5);approx(risk.expected,65);approx(risk.worse,.5);
  assert.equal(hexPlan.solve([95,40,20],[0],[90,30],false).next,null);
  assert.equal(hexPlan.solve([90,90,20],[0,1],[95,30]).best,0);
});
test("full-pool assessment is independent of future RNG, blind shops and probable grants",()=>{
  let s=lab.randomStart(3);
  while(!rounds.pending(s))s=lab.advance(s);
  const before=JSON.stringify(s),p=hexPlan.analyze(s);
  const hidden={...s,seed:0,giftSeed:6,offerSeed:10,lootSeed:99,rerollSeed:42,shop:["奇亚娜","贾克斯"]};
  assert.equal(JSON.stringify(hexPlan.analyze(hidden)),JSON.stringify(p));
  assert.equal(JSON.stringify(s),before);
  const pool=new Set(rounds.refreshPool(s));
  assert.equal(p.pool.length,pool.size);
  const hand=rounds.reroll(s,1,p.pool[0].name);
  const next=hexPlan.analyze(hand);
  assert.equal(next.pool.length,pool.size-1);
  assert.equal(next.cards[1].score,p.pool[0].score);
  assert.equal(next.options[1],null);
  assert.deepEqual([...next.free],[0,2]);
  assert.throws(()=>hexPlan.analyze(lab.choose(hand,next.cards[0].name)));
});
test("the assistant and simulation use identical eligibility in all nine round and rarity combinations",()=>{
  for(const id of ["2-1","3-2","4-2"])for(const tier of ["白银","黄金","棱彩"]){
    const s=hexContext.create(id);
    assert.ok(s.ratingsOnly);
    const eligible=lab.available(s).filter(n=>lab.augments[n].rarity===tier);
    let b=lab.setOffers(s,eligible.slice(0,3));
    for(let j=0;j<=3;j++){
      const p=hexPlan.analyze(b);
      assert.equal(p.free.length,3-j);
      assert.equal(p.pool.length,j===3?0:eligible.length-3-j);
      assert.equal(p.cards.length,3);
      if(j<3)b=rounds.reroll(b,j);
      else assert.equal(p.next,null);
    }
  }
});

test("all 350 playable IDs have multi-site evidence, legal rounds and consistent slot benchmarks",()=>{
  const cards=Object.values(lab.augments);
  assert.equal(new Set(cards.map(a=>a.id)).size,350);
  assert.equal(cards.filter(a=>a.legacy).length,175);
  assert.equal(cards.filter(a=>a.isHero).length,7);
  assert.equal(cards.filter(a=>a.isEmblem).length,34);
  assert.equal(cards.filter(a=>a.isTour).length,9);
  assert.ok(!cards.some(a=>/StarPower|PyramidScheme_Level/.test(a.id)));
  const anchor={S:88,A:75,B:59,C:35,D:22};
  let changed=0;
  for(const [k,count,estimated] of [["2-1",175,2],["3-2",171,6],["4-2",136,4]]){
    const items=cards.filter(a=>a.rounds.includes(k));
    assert.equal(items.length,count);
    assert.equal(items.filter(a=>!a.desk[k]).length,estimated);
    const names=lab.available(hexContext.create(k));
    assert.deepEqual(new Set(names),new Set(items.map(a=>a.name)));
    for(const a of items){
      const grades=Object.values(a.platforms).map(g=>anchor[g]).sort((a,b)=>a-b);
      assert.ok(grades.length>=2&&grades.every(Number.isFinite));
      const median=(grades[Math.floor((grades.length-1)/2)]+grades[Math.floor(grades.length/2)])/2;
      const desk=anchor[a.desk[k]];
      const expected=desk?desk+Math.max(-10,Math.min(10,.3*(median-desk))):median;
      assert.equal(a.scores[k],Math.round(expected),a.name);
      if(desk&&desk!==a.scores[k])changed++;
      const peers=items.filter(b=>a!==b&&a.rarity===b.rarity);
      const value=b=>b.scores[k]-6*Number(b.conditional);
      const h=a.hints[k];
      assert.equal(h.total,peers.length);
      assert.equal(h.better,peers.filter(b=>value(b)>value(a)).length);
      assert.equal(h.action==="优先刷",peers.reduce((s,b)=>s+value(b),0)>peers.length*value(a));
      assert.deepEqual(Object.keys(a.stage),[...a.rounds]);
      assert.ok(a.why&&!a.why.includes("先看实际奖励和来牌"));
    }
  }
  assert.ok(changed>100);
});

test("reused IDs and blind boxes do not inherit another stage's grade or price",()=>{
  const a=lab.augments;
  for(const [n,k,num] of [["手气不错","3-2",12],["手气不错+","4-2",18],
    ["暴击符文","2-1",8],["暴击符文+","3-2",14],["获得21金币","3-2",21],
    ["获得28金币","4-2",28],["知识下载 II","4-2",30]]){
    assert.deepEqual([...a[n].rounds],[k]);
    assert.equal(a[n].desk[k],undefined);
    const gift=rounds.effects[n]||rounds.gifts[n];
    assert.equal(gift.gold||gift.xp,num);
  }
  assert.equal(a["蘑菇大礼包"].rarity,"白银");
  assert.match(a["蘑菇大礼包 II"].desc,/11个蘑菇/);
  for(const [k,fees] of [["2-1",[5,8]],["3-2",[8,12]],["4-2",[14]]]){
    const names=lab.available(hexContext.create(k)).filter(n=>n.startsWith("盲盒"));
    assert.deepEqual(Array.from(names,n=>Number(a[n].desc.match(/失去(\d+)金币/)[1])).sort((a,b)=>a-b),fees);
    for(const n of names)assert.ok(n.endsWith("扣"+a[n].desc.match(/失去(\d+)金币/)[1]+"金"));
  }
});
