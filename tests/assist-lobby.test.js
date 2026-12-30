const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const src="data loot timed rounds opening model rivals duel arena contest lobby".split(" ")
  .map(n=>fs.readFileSync("outputs/tft-assist/"+n+".js","utf8")).join("\n");
const {catalog,rounds,opening,lab,lobby,duel,contest}=vm.runInNewContext(
  src+";({catalog,rounds,opening,lab,lobby,duel,contest})",{structuredClone});
const plain=x=>JSON.parse(JSON.stringify(x));
const seats=s=>[s,...s.lobby.bots];
const choose=s=>lab.choose(s,lab.offers(s)[0]);
function check(s){
  const group=seats(s);
  assert.equal(group.length,8);
  for(const [i,p] of group.entries()){
    assert.equal(p.seat,i);
    if(!p.hp){assert.equal(p.shop.length,0);continue}
    assert.equal(p.index,s.index);
    assert.deepEqual([...p.held].sort(),Object.keys(p.owned).sort());
    if(rounds.pending(s))assert.ok(rounds.pending(p)&&p.shop.length===0);
  }
  // Independent reconstruction, including sold slots, locked shops,
  // knockouts, and the two star merges represented in base copies.
  for(const [n,h] of Object.entries(catalog.heroes)){
    const left=catalog.rules.copies[Math.min(5,h.cost)];
    const reserved=p=>p.hp?(p.owned[n]||0)+(p.carriedShop||p.shop).filter(x=>x===n).length:0;
    const other=group.slice(1).reduce((v,p)=>v+reserved(p),0);
    assert.equal(s.pooled[n]||0,other,n);
    assert.equal(rounds.available(s,n),left-other-reserved(s),n);
    assert.ok(left>=other+reserved(s),n+" overdrawn");
  }
}
function toPick(seed=3){
  let s=lab.randomStart(seed);
  for(let k=0;k<3;k++)s=lab.advance(s);
  return s;
}
test("default match, shop reservations, sale, lock, choice, preview and save/replay share one inventory",()=>{
  const first=lab.start(undefined,undefined,3);
  check(first);
  assert.equal(seats(first).filter(p=>p.hp===100).length,8);
  assert.equal(seats(first).reduce((v,p)=>v+p.held.length,0),8);
  let s=lab.advance(first);
  const n=s.shop[0],before=rounds.available(s,n),own=s.owned[n]||0;
  s=lab.act(s,"buy",0);
  assert.equal(s.owned[n],own+1);
  assert.equal(rounds.available(s,n),before);
  const sold=rounds.sale(s,n);
  s=lab.act(s,"sell",n);
  assert.equal(rounds.available(s,n),before+sold.amount);
  s=lab.advance(s);
  const prior=plain(s.shop);
  s=lab.advance(lab.act(s,"lock"));
  check(s);
  assert.deepEqual(plain(s.carriedShop),prior);
  const saved=plain(s);
  assert.throws(()=>duel.resolve(s),/强化/);
  assert.throws(()=>rounds.scout(s,{吉格斯:2}),/重复/);
  lab.advise(s,lab.offers(s)[0]);
  assert.deepEqual(plain(s),saved);
  s=choose(s);
  check(s);
  assert.deepEqual(plain(s.shop),prior);
  assert.deepEqual(plain(s),plain(choose(saved)));
  const atFight=plain(s);
  assert.equal(lab.advance(s,"loss",13,true).table,undefined);
  const played=duel.resolve(s);
  assert.deepEqual(plain(s),atFight);
  assert.deepEqual(plain(played),plain(duel.resolve(atFight)));
  check(played);
  const log=played.log.at(-1);
  assert.equal(log.battle.id,log.table[0].opponent);
  assert.equal(log.table[0].damage,log.damage);
});
test("one field-wide carousel, lower HP first, exclusive choices and no duplicate settlement",()=>{
  let s=choose(toPick());
  for(let i=0;i<3;i++)s=lab.advance(s,"win");
  assert.equal(lab.stages[s.index].kind,"carousel");
  const {taken}=s.lobby;
  assert.ok(taken.length&&s.carousel.length+taken.length===9);
  assert.ok(taken.every(d=>!s.carousel.some(x=>x.unit===d.unit)));
  assert.throws(()=>lab.advance(s,s.carousel.length));
  const prior=plain(s);
  const after=lab.advance(s,0),row=after.log.at(-1);
  assert.deepEqual(plain(s),prior);
  check(after);
  assert.equal(row.draft.length,8);
  assert.equal(new Set(row.draft.map(x=>x.unit)).size,8);
  assert.equal(new Set(row.draft.map(x=>x.seat)).size,8);
  assert.equal(row.draft[taken.length].unit,s.carousel[0].unit);
  for(const [i,p] of row.draft.entries()){
    assert.ok(!i||seats(s)[p.seat].hp>=seats(s)[row.draft[i-1].seat].hp);
    assert.equal(row.table[p.seat].damage,0);
  }
  assert.equal(s.gold,after.gold);
  assert.equal(s.hp,after.hp);
});
test("a forced knockout returns hands and locked shop, removes the rival from future rounds and preserves historical cards",()=>{
  const s=choose(toPick(81));
  for(const p of s.lobby.bots)p.hp=1;
  const after=lab.advance(s,"win");
  const row=after.log.at(-1),opponent=row.table[0].opponent;
  const foe=after.lobby.bots[opponent-1];
  assert.ok(row.table[opponent].estimated);
  assert.equal(foe.hp,0);
  assert.equal(row.table[opponent].damage,1);
  assert.ok(foe.held.length);
  assert.equal(seats(after).filter(p=>p.hp).length,4);
  check(after);
  for(const n of foe.held)assert.ok(!contest.info(after,n).owners.some(o=>o.seat===opponent));
  const next=duel.resolve(after);
  check(next);
  assert.equal(next.log.at(-1).table[opponent].opponent,null);
  assert.equal(next.log.at(-1).table[opponent].damage,0);
  assert.equal(next.log.at(-1).table[opponent].rank,foe.rank);
  const end=lab.advance(s,"loss",100);
  assert.equal(end.hp,0);
  assert.ok(end.rank>=5&&end.rank<=8);
  assert.equal(end.index,lab.stages.length);
  check(end);
  assert.throws(()=>lab.advance(end,"win"));
});
test("winner is final, no phantom rolls, no further payouts or waiting for 6-7",()=>{
  const s=choose(toPick(99));
  s.lobby.bots.forEach((p,i)=>{p.hp=i?0:1;if(i)p.shop=[]});
  s.pooled=lobby.reserved(seats(s),0);
  const n=s.lobby.bots[0].held[0];
  const end=lab.advance(s,"win");
  check(end);
  assert.equal(end.rank,1);
  assert.equal(end.lobby.bots[0].rank,2);
  assert.equal(end.index,lab.stages.length);
  assert.equal(end.seed,s.seed);
  assert.equal(end.log.at(-1).base,0);
  assert.equal(rounds.available(end,n),rounds.copies(n)-(end.owned[n]||0));
});
test("full synchronized matches preserve stock, unique live pairings, actual HP, elimination order and carry lock",()=>{
  let deaths=0,mirrors=0,picks=0;
  for(const seed of [0,12,41,107]){
    let s=lab.randomStart(seed);
    while(lab.stages[s.index]){
      const r=lab.stages[s.index];
      check(s);
      if(r.options){s=choose(s);picks++}
      if(rounds.planning(s)&&!s.closed){
        const j=s.shop.findIndex(n=>n&&s.gold>=catalog.heroes[n].cost&&rounds.canFit(s,n));
        if(j>=0)s=lab.act(s,"buy",j);
        if(s.gold>=32&&s.level<9)s=lab.act(s,"xp");
        if(s.free||s.gold>=55)s=lab.act(s,"roll");
        if(s.index%5===0)s=lab.act(s,"lock");
      }
      check(s);
      const prev=seats(s),before=s.log.at(-1)?.table;
      s=r.kind==="pvp"?lab.advance(s,"win"):lab.advance(s,r.kind==="carousel"?0:undefined);
      const table=s.log.at(-1).table;
      assert.equal(table.length,8);
      assert.equal(table.filter(t=>t.ghost).length,r.kind==="pvp"?prev.filter(p=>p.hp).length%2:0);
      for(const [i,t] of table.entries()){
        assert.equal(t.hp,(before?.[i].hp??100)+(t.heal||0)-t.damage);
        assert.ok(t.hp>=0&&t.hp<=100);
        if(!prev[i].hp||r.kind!=="pvp"){
          assert.equal(t.opponent,null);
          assert.equal(t.damage,0);
          continue;
        }
        assert.ok(prev[t.opponent].hp>0&&t.opponent!==i);
        if(t.ghost)mirrors++;
        else {
          assert.equal(table[t.opponent].opponent,i);
          assert.notEqual(table[t.opponent].result,t.result);
        }
        if(t.result==="loss")assert.equal(t.damage,Math.min(prev[i].hp,t.base+t.survivors));
        if(!t.hp){deaths++;assert.ok(t.rank)}
      }
      const ranks=table.map(t=>t.rank).filter(Boolean);
      assert.equal(new Set(ranks).size,ranks.length);
    }
    check(s);
    assert.ok(s.rank===1||s.log.length===38);
  }
  assert.ok(mirrors&&deaths&&picks===12);
});
