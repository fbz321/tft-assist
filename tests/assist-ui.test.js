const {JSDOM}=require("jsdom");
const {test}=require("node:test");
const assert=require("node:assert/strict");
const html=require("node:fs").readFileSync("outputs/TFT-Assist.html","utf8");
function boot(saved){
  const dom=new JSDOM(html,{url:"https://local.invalid/",runScripts:"dangerously",beforeParse(w){
    w.URL.createObjectURL=()=> "blob:test"; w.atob=raw=>Buffer.from(raw,"base64").toString("latin1"); w.structuredClone=structuredClone;
    w.scrollTo=()=>{};
    w.confirm=()=>true;
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
    w.HTMLDialogElement.prototype.close=function(){this.open=false};
    if(saved)w.localStorage.setItem("tft-assist-lab-1",saved);
  }});
  const get=q=>dom.window.document.querySelector(q);
  const click=(a,v)=>{const b=get('[data-act="'+a+'"]'+(v?'[data-val="'+v+'"]':''));
    assert.ok(b&&!b.disabled,a+" "+v);b.click()};
  return {get,click,read:()=>dom.window.localStorage.getItem("tft-assist-lab-1")};
}
test("choose augment, craft, undo, reload, switch scenario and finish",()=>{
  const {get,click,read}=boot();
  assert.ok(get("h1").textContent.includes("2-1"));
  assert.ok(get('[data-act="next"]').disabled);
  click("pick","DD街区");click("craft","大天使之杖");
  assert.equal(JSON.parse(read()).s.bag.length,1);
  click("undo");assert.equal(JSON.parse(read()).s.bag.length,3);
  click("next");assert.match(boot(read()).get("h1").textContent,/2-7/);
  for(let i=0;i<3;i++){
    click("restart");click("scenario",String(i));
    for(let k=0;k<11;k++){
      if(get(".aug"))click("pick");
      click("next");
    }
    assert.match(get("h1").textContent,/路线回顾/);
  }
});
test("create, edit, pin, delete and reload",()=>{
  const {get,click,read}=boot();
  click("new");click("add","霞");click("add","盖伦");click("add","阿狸");click("lead","阿狸");click("save");
  const saved=JSON.parse(read());
  assert.equal(saved.custom[0].units[0],"阿狸");
  const id=saved.custom[0].id;
  const again=boot(read());again.click("edit",id);again.click("remove","霞");again.click("save");
  assert.equal(JSON.parse(again.read()).custom[0].units.length,2);
  again.click("edit",id);again.click("delete");
  assert.equal(JSON.parse(again.read()).custom.length,0);
});
test("art gallery, search and enlarged image",()=>{
  const {get,click}=boot();
  assert.ok(get(".crest .sigil"));
  assert.ok(get(".board .portrait"));
  click("atlas","augments");
  assert.equal(get(".atlas").children.length,349);
  const input=get("#filterArt");
  input.value="耐心学习"; input.oninput();
  assert.equal(get(".atlas").children.length,1);
  click("enlarge","DA_PatientStudy");
  assert.equal(get(".zoom h2").textContent,"耐心学习");
  get(".zoom button").click();
  click("atlas","heroes");
  assert.equal(get(".atlas").children.length,94);
  click("close");click("new");
  assert.equal(get("#roster").querySelectorAll(".portrait").length,94);
});
test("public stats stay with presets, copied teams remain manual and old locks expire",()=>{
  const {get,click,read}=boot();
  click("library");
  assert.equal(get(".qualified").children.length,6);
  assert.match(get(".qualified .stats").textContent,/129.40.*53.7%.*20.3%.*1,219/);
  click("edit","t4");click("save");
  const saved=JSON.parse(read());
  assert.ok(!saved.custom[0].meta);
  assert.match(get(".ranklist .active").textContent,/无公开统计/);
  get('[data-act="focus"][data-val=""]').click();
  assert.doesNotMatch(get(".ranklist").textContent,/自建/);
  saved.s.focus="t0";
  const restored=boot(JSON.stringify(saved));
  assert.equal(JSON.parse(restored.read()).s.focus,"");
  assert.equal(JSON.parse(restored.read()).custom.length,1);
});
