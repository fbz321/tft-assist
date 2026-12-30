const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const source=fs.readFileSync("extension/arena.js","utf8");
const rounds={
  stages:[{id:"1-2",kind:"opening"},{id:"2-1",kind:"pvp"},{id:"5-5",kind:"pvp"}],
  stageDamage:id=>id==="2-1"?2:10
};
function fixture(){
  const calls=[];
  const duel={match(a,b,seed,index,left,right,units,holders){
    assert.equal(a.seat,left);
    assert.equal(b.seat,right);
    calls.push({left,right,units,holders});
    const win=a.strength>b.strength;
    return {win,alive:["A","B","C"],home:{seat:left},away:{seat:right},trace:[[10,win?1:0,"D"]]};
  }};
  const arena=vm.runInNewContext(source+";arena",{rounds,duel});
  return {arena,calls};
}
const lobby=(mask=255)=>Array.from({length:8},(_,seat)=>({
  seat,hp:mask&(1<<seat)?100:0,level:6,strength:seat,recent:[]
}));

test("all survival masks account for every living seat once without touching the supplied players",()=>{
  const {arena,calls}=fixture();
  for(let mask=0;mask<256;mask++){
    const players=lobby(mask),before=structuredClone(players);
    const n=players.filter(p=>p.hp).length;
    calls.length=0;
    const {rows,battle}=arena.play(players,12345,1);
    assert.deepEqual(players,before);
    assert.equal(rows.length,8);
    assert.equal(rows.filter(Boolean).length,n);
    assert.equal(calls.length,n>1?Math.ceil(n/2):0);
    assert.equal(rows.filter(r=>r?.ghost).length,n>1?n%2:0);
    if(n>1&&players[0].hp){
      assert.equal(battle.home.seat,0);
      assert.equal(battle.id,rows[0].opponent);
      assert.equal(battle.away.seat,rows[0].opponent);
      assert.equal(battle.ghost,rows[0].ghost);
    }else assert.equal(battle,undefined);
    for(const p of players){
      const r=rows[p.seat];
      if(!p.hp){assert.equal(r,null);continue}
      assert.equal(r.seat,p.seat);
      if(n===1){
        assert.equal(r.bye,true);
        assert.equal(r.opponent,null);
        assert.equal(r.damage,0);
        continue;
      }
      assert.notEqual(p.seat,r.opponent);
      const opponent=rows[r.opponent];
      assert.ok(opponent&&!opponent.ghost);
      assert.equal(r.result,r.seat>r.opponent?"win":"loss");
      assert.equal(r.survivors,3);
      assert.equal(r.base,2);
      assert.equal(r.damage,r.result==="win"?0:5);
      assert.equal(r.raw,r.damage);
      if(r.ghost){
        assert.notEqual(opponent.opponent,r.seat);
      }else{
        assert.equal(opponent.opponent,r.seat);
        assert.notEqual(r.result,opponent.result);
      }
    }
  }
});
test("seeded pairings avoid recent opponents and prefer an older rematch when forced",()=>{
  const players=lobby(),{arena}=fixture();
  const first=arena.play(players,3,1);
  assert.deepEqual(arena.play(players,3,1),first);
  for(const r of first.rows)players[r.seat].recent.push(r.opponent);
  const second=arena.play(players,3,2);
  for(const r of second.rows)assert.notEqual(r.opponent,first.rows[r.seat].opponent);
  // Four contestants, all meeting once before. 0-1 and 2-3 are least recent.
  const limited=lobby(15);
  const history=[[1,2,3],[0,3,2],[3,0,1],[2,1,0]];
  history.forEach((list,i)=>limited[i].recent=list);
  const forced=arena.play(limited,5,1);
  assert.equal(forced.rows[0].opponent,1);
  assert.equal(forced.rows[2].opponent,3);
  const opponents=new Set();
  for(let seed=1;seed<=30;seed++)opponents.add(arena.play(lobby(),seed,1).rows[0].opponent);
  assert.ok(opponents.size>=4);
});
test("manual results affect only the entered pairing, with actual HP loss capped and enemy loss estimated",()=>{
  const {arena}=fixture(),players=lobby();
  players[0].hp=3;
  const automatic=arena.play(players,16,2);
  const seat=automatic.rows[0].opponent;
  assert.equal(automatic.rows[0].damage,3);
  assert.equal(automatic.rows[0].raw,13);
  players[seat].hp=6;
  const loss=arena.play(players,16,2,{result:"loss",damage:14});
  assert.equal(loss.rows[0].survivors,4);
  assert.equal(loss.rows[0].damage,3);
  assert.equal(loss.rows[0].raw,14);
  assert.equal(loss.rows[seat].damage,0);
  assert.equal(loss.rows[seat].result,"win");
  assert.ok(loss.rows[0].manual&&!loss.rows[0].estimated&&!loss.battle);
  const impossible=arena.play(players,16,2,{result:"loss",damage:100});
  assert.equal(impossible.rows[0].survivors,null);
  const win=arena.play(players,16,2,{result:"win"});
  assert.equal(win.rows[0].damage,0);
  assert.equal(win.rows[seat].result,"loss");
  assert.equal(win.rows[seat].damage,6);
  assert.equal(win.rows[seat].raw,11);
  assert.equal(win.rows[seat].survivors,1);
  assert.ok(win.rows[seat].manual&&win.rows[seat].estimated&&!win.battle);
  for(let i=1;i<8;i++)if(i!==seat){
    assert.deepEqual(loss.rows[i],automatic.rows[i]);
    assert.deepEqual(win.rows[i],automatic.rows[i]);
  }
  players[0].strength=99;
  const agree=arena.play(players,16,2,{result:"win",damage:0});
  assert.equal(agree.rows[seat].raw,13);
  assert.equal(agree.rows[seat].survivors,3);
  assert.throws(()=>arena.play(players,16,2,{result:"win",damage:5}));
  assert.throws(()=>arena.play(players,16,2,{result:"loss",damage:-1}));
  assert.throws(()=>arena.play(players,16,0));
});
test("a mirrored player uses the same selected field without suffering double damage or inheriting manual results",()=>{
  const {arena,calls}=fixture(),players=lobby(7);
  const units=["X"],holders=["Y"];
  let supplied=false,faced=false;
  for(let seed=1;seed<=100&&!(supplied&&faced);seed++){
    calls.length=0;
    const {rows,battle}=arena.play(players,seed,1,undefined,units,holders);
    const mirror=rows.find(r=>r?.ghost);
    if(mirror.seat===0){
      faced=true;
      assert.ok(battle.ghost);
      const manual=arena.play(players,seed,1,{result:"win",damage:0});
      assert.deepEqual(manual.rows[mirror.opponent],rows[mirror.opponent]);
    }
    if(mirror.opponent===0){
      supplied=true;
      assert.equal(calls.length,2);
      assert.ok(calls.every(c=>c.left===0&&c.units===units&&c.holders===holders));
      assert.ok(!battle.ghost);
      assert.equal(rows[0].damage,5);
      const manual=arena.play(players,seed,1,{result:"win",damage:0});
      assert.deepEqual(manual.rows[mirror.seat],mirror);
    }
  }
  assert.ok(supplied&&faced);
});
