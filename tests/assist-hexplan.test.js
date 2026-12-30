const {test}=require("node:test");
const vm=require("node:vm"),fs=require("node:fs"),assert=require("node:assert/strict");
const src="data loot timed rounds opening model rivals duel arena contest lobby valuation hexplan hexcontext".split(" ")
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
