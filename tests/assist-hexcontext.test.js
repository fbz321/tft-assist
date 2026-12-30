const assert=require("node:assert/strict"),{test}=require("node:test");
const fs=require("node:fs"),vm=require("node:vm"),{JSDOM}=require("jsdom");
const source=["data","loot","timed","rounds","opening","model","hexcontext"]
  .map(n=>fs.readFileSync("outputs/tft-assist/"+n+".js","utf8")).join("\n");
const plain=o=>JSON.parse(JSON.stringify(o));

function boot(){
  const dom=new JSDOM("<dialog></dialog>");
  const editor=dom.window.document.querySelector("dialog");
  const api=vm.runInNewContext(source+";({hexContext,rounds,lab})",{
    structuredClone,editor,popup(html){editor.innerHTML=html},
    portrait:()=>"",itemIcon:()=>"",escapeText:String
  });
  const get=q=>editor.querySelector(q);
  const input=(q,v)=>{
    const field=get(q);
    field.value=v;
    field.dispatchEvent(new dom.window.Event(field.tagName==="SELECT"?"change":"input",{bubbles:true}));
  };
  return {...api,get,input,click:q=>get(q).click(),submit:()=>get('[type="submit"]').click()};
}

test("direct entry starts with ratings only and never inherits a starter or a shop",()=>{
  const {hexContext,rounds}=boot();
  for(const id of ["2-1","3-2","4-2"]){
    const s=hexContext.create(id);
    assert.equal(rounds.stages[s.index].id,id);
    assert.ok(s.ratingsOnly&&rounds.pending(s));
    assert.ok(!s.lobby&&!s.starter);
    for(const k of ["owned","held","picks","offers","shop","made","bag"])assert.equal(Object.keys(s[k]).length,0);
  }
  assert.throws(()=>hexContext.create("1-2"));
});

test("position editing preserves the consumed slot and validates previously seen augments",()=>{
  const {hexContext,rounds,lab,get,input,click,submit}=boot();
  const s=hexContext.create("3-2");
  const names=rounds.eligible(s).filter(n=>lab.augments[n].rarity==="黄金"&&n!=="DD街区+");
  const base=rounds.reroll(lab.setOffers(s,["DD街区+",names[0],names[1]]),0,names[2]);
  const original=plain(base);
  let result;
  hexContext.edit(base,next=>{result=next},()=>{});
  input(".hc-prior select","DD街区");
  submit();
  assert.equal(result,undefined);
  assert.match(get("[role=alert]").textContent,/DD街区\+/);
  input(".hc-prior select","贪财");
  input("[name=gold]",39);
  click('[data-add="吉格斯"]');
  input("[name=own]",3);
  input("[name=other]",28);
  submit();
  assert.equal(result,undefined);
  input("[name=other]",6);
  click('[data-add="反曲之弓"]');click('[data-add="反曲之弓"]');
  click('[data-remove="反曲之弓"]');click('[data-add="大天使之杖"]');
  submit();
  assert.ok(result&&!result.ratingsOnly);
  assert.equal(result.gold,39);
  assert.deepEqual(result.owned.吉格斯,3);
  assert.deepEqual(result.outside.吉格斯,6);
  assert.deepEqual([...result.held],["吉格斯"]);
  assert.deepEqual([...result.bag],["反曲之弓"]);
  assert.deepEqual([...result.made],["大天使之杖"]);
  assert.equal(result.picks[3],"贪财");
  for(const k of ["offers","skipped","refreshes","rerollSeed"])assert.deepEqual(plain(result[k]),original[k]);
  assert.ok(!rounds.canRefresh(result,0));
  assert.deepEqual(plain(base),original);
});

test("changing stage clears old offers and refreshes only upon explicit apply",()=>{
  const {hexContext,rounds,lab,input,click,submit}=boot();
  const start=rounds.reroll(lab.setOffers(hexContext.create(),["贪财","三幻神","潘朵拉的装备 II"]),1);
  let result;
  hexContext.edit(start,next=>{result=next},()=>{result="cancel"});
  click('[data-round="4-2"]');
  click(".hc-cancel");
  assert.equal(result,"cancel");
  assert.equal(rounds.refreshHistory(start).length,1);
  hexContext.edit(start,next=>{result=next},()=>{});
  click('[data-round="4-2"]');
  input("[name=hp]",22);
  submit();
  assert.equal(rounds.stages[result.index].id,"4-2");
  assert.equal(result.hp,22);
  assert.equal(result.ratingsOnly,false);
  assert.equal(rounds.refreshHistory(result).length,0);
  assert.equal(lab.offers(result).length,0);
});
