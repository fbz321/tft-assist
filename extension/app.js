const root=document.querySelector("#app"), editor=document.querySelector("#editor");
const {heroes,recipes}=catalog, {stages,augments,templates}=lab;
const key="tft-assist-lab-2";
let historyStack=[], custom=[],s=lab.start(),draft, message="";
try{
  const data=JSON.parse(localStorage.getItem(key));
  if(data?.s?.version===2){
    s=rounds.restore(data.s);custom=data.custom||[];historyStack=(data.historyStack||[]).map(frame=>{
      if(!frame.undoRows)return rounds.restore(frame);
      const {undoRows,undoLobby,...account}=frame;
      return rounds.restore({...account,log:undoRows.map(i=>data.snapshots[i]),lobby:data.snapshots[undoLobby]});
    });
    if(!s.lobby)message="已恢复单人练习。点击「新开一局」进入八人共享卡池。";
  }
  else{
    const old=JSON.parse(localStorage.getItem("tft-assist-lab-1"));
    if(old){
      custom=old.custom||[];
      message="已保留旧版自建队伍。本局从 1-2 随机开始。";
    }
  }
}catch{}
function escapeText(x){return String(x).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")}
const btn=(label,action,arg="",cls="",disabled=false)=>`<button class="${cls}" data-act="${action}" data-val="${escapeText(arg)}" ${disabled?"disabled":""}>${label}</button>`;
const byName=new Map(catalog.augments.map(a=>[a.name,a]));
const cachedUrls=new Map();
function iconSrc(path){
  if(!globalThis.localArt?.[path])return path;
  if(!cachedUrls.has(path)){
    const raw=localArt[path];
    const url=URL.createObjectURL
      ? URL.createObjectURL(new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type:"image/png"}))
      : "data:image/png;base64,"+raw;
    cachedUrls.set(path,url);
  }
  return cachedUrls.get(path);
}
const portrait=n=>`<img class="portrait tier${heroes[n].cost}" title="${n}" alt="" src="${iconSrc(heroes[n].icon)}">`;
const sigil=a=>`<img class="sigil" alt="" src="${iconSrc(a.icon)}">`;
const lineup=t=>`<div class="lineup">${t.units.map(portrait).join("")}</div>`;
const itemIcon=n=>`<img class="item ${catalog.items[n].kind==="光明"?"radiant":""}" title="${escapeText(n)}" alt="" src="${iconSrc(catalog.items[n].icon)}">`;
const itemLabel=n=>`<span class="item-label">${itemIcon(n)}${escapeText(n)}</span>`;
const itemButton=n=>btn(itemLabel(n),"enlarge",catalog.items[n].id,"chip item-link");
const formula=n=>recipes[n].map(itemLabel).join('<span class="plus">+</span>');
const gearStrip=names=>names.map(n=>btn(itemIcon(n)+`<span class="sr">${escapeText(n)}</span>`,"enlarge",catalog.items[n].id,"item-link")).join("");
const kinds=["散件","成装","纹章","冠冕","光明","神器","辅助","道具","赛季专属"];
const inventory=[...new Set([...lab.parts,...Object.keys(recipes),...Object.keys(catalog.items)])]
  .map(name=>({...catalog.items[name],name}))
  .sort((a,b)=>kinds.indexOf(a.kind)-kinds.indexOf(b.kind));
function gallery(tab="augments"){
  const isAug=tab==="augments",isItem=tab==="items";
  const all=isAug?catalog.augments:isItem?inventory:Object.entries(heroes).map(([name,h])=>({...h,name}));
  popup(`<header><h2>S19 图鉴</h2>${btn("关闭","close")}</header>
    <div class="wrap tabs">${btn("海克斯 · "+catalog.augments.length,"atlas","augments",isAug?"mint":"")}${btn("英雄 · "+Object.keys(heroes).length,"atlas","heroes",tab==="heroes"?"mint":"")}${btn("装备 · "+inventory.length,"atlas","items",isItem?"mint":"")}
    <input id="filterArt" placeholder="${isAug?"搜索强化名称或 ID":isItem?"搜装备或合成散件":"搜索英雄或羁绊"}">
    ${isItem?`<select id="itemKind" aria-label="装备类别"><option value="">全部装备</option>${kinds.map(k=>`<option>${k}</option>`).join("")}</select>`:""}</div>
    <div class="atlas-stat"></div><div class="atlas"></div>`);
  const input=editor.querySelector("#filterArt"), body=editor.querySelector(".atlas"),kind=editor.querySelector("#itemKind");
  function filter(){
    const term=input.value.trim().toLowerCase();
    const matched=all.filter(x=>(!kind?.value||kind.value===x.kind)&&
      [x.name,x.id,x.traits||"",...(isItem?recipes[x.name]||[]:[])].join(" ").toLowerCase().includes(term));
    editor.querySelector(".atlas-stat").textContent=`共 ${matched.length} 条 · 点击查看${isItem?"配方与搭配":isAug?"评级与效果":"大图"}`;
    body.innerHTML=matched.map(x=>btn((isAug?sigil(x):isItem?itemIcon(x.name):portrait(x.name))+`<span>${escapeText(x.name)}</span>`,"enlarge",x.id,"art")).join("");
    body.scrollTop=0;
  }
  input.oninput=filter;
  if(kind)kind.onchange=filter;
  filter();
}
function itemInfo(n){
  if(recipes[n]){
    const carriers=new Set();
    for(const t of templates)t.meta.gear.forEach((g,i)=>{if(g.includes(n))carriers.add(t.units[i])});
    return `<div class="formula">${formula(n)}</div>
      <small>${lab.consume(s.bag,n)?"本局散件已齐":"本局散件不足"}</small>
      ${evidenceLine(n)}
      ${carriers.size?`<p>常见持有者 · 主阵参考</p><div class="wrap">${[...carriers].map(pill).join("")}</div>`:""}`;
  }
  if(!lab.parts.includes(n)){
    const kind=catalog.items[n].kind;
    const original=kind==="光明"?n.slice(3):null;
    return `<p>${kind} · 当前练习不支持散件直接合成</p>
      ${original&&recipes[original]?`<small>对应普通装备 · ${original}</small><div class="formula">${formula(original)}</div>`:""}
      <small>${escapeText(catalog.items[n].id)}</small>`;
  }
  const choices=lab.parts.map(part=>Object.keys(recipes).find(k=>
    recipes[k].includes(n)&&recipes[k].includes(part)&&(part!==n||recipes[k][0]===recipes[k][1])));
  return `<small>基础散件 · 当前持有 ${s.bag.filter(x=>x===n).length} 件</small>
    ${choices.map(k=>`<div class="pair">${itemLabel(recipes[k].find(x=>x!==n)||n)}<span>→</span>${itemLabel(k)}</div>`).join("")}`;
}
function enlarge(id){
  const a=catalog.augments.find(x=>x.id===id);
  const item=inventory.find(x=>x.id===id);
  const name=a?.name||item?.name||Object.keys(heroes).find(n=>heroes[n].id===id);
  const pane=document.createElement("dialog");
  pane.className="zoom"+(item?" item-zoom":a?" hg-art":"");
  pane.innerHTML=`<div class="hero-art">${a?sigil(a):item?itemIcon(name):portrait(name)}</div><h2>${escapeText(name)}</h2>
    ${item?itemInfo(name):`<small>${a?escapeText(id):heroes[name].cost+" 费 · "+heroes[name].traits}</small>`}
    ${a?a.inactive?`<small>${escapeText(a.inactive)}</small>`:hexGrades.detail(augments[name]):""}
    <button>${item?"返回":"返回图鉴"}</button>`;
  pane.querySelector("button").onclick=()=>pane.close();
  pane.onclose=()=>pane.remove();
  document.body.append(pane);pane.showModal();
}
const pill=(n)=>`<span class="chip">${heroes[n]?portrait(n):byName.has(n)?sigil(byName.get(n)):""}${escapeText(n)}</span>`;
const cost=n=>`<i class="cost c${heroes[n].cost}">${heroes[n].cost}</i>`;
const teams=()=>[...custom,...lab.presets];
function stats(t){
  const m=t.meta;
  if(t.parent)return `<small>练习变阵 · ${t.units.length} 人 · 无独立统计</small>`;
  if(!m)return '<small>自建队伍 · 无公开统计</small>';
  return `<div class="stats"><b>强度 ${m.score.toFixed(2)}</b><span>前四率 ${m.top.toFixed(1)}%</span><span>登顶率 ${m.win.toFixed(1)}%</span><span>国服出场率 ${m.pick.toFixed(1)}%</span></div>`;
}
// Store repeated settled rounds and opponent snapshots once across undo
// frames. The latest account stays self-contained and old saves still load.
function encode(retained){
  const snapshots=[],seen=new Map();
  function intern(value){
    const key=JSON.stringify(value);
    if(!seen.has(key)){
      seen.set(key,snapshots.length);
      snapshots.push(value);
    }
    return seen.get(key);
  }
  const historyStack=retained.map(frame=>{
    if(!frame.lobby)return frame;
    const {log,lobby,...account}=frame;
    return {...account,undoRows:log.map(intern),undoLobby:intern(lobby)};
  });
  return JSON.stringify({s,custom,historyStack,snapshots});
}
function save(){
  // A late-game undo stack can exceed the origin quota. Keep the entire
  // stack in memory and retain as many recent steps on disk as will fit.
  let retained=historyStack;
  for(;;){
    try{
      localStorage.setItem(key,encode(retained));
      if(retained.length<historyStack.length)message="存储空间有限，重新打开后可撤销最近 "+retained.length+" 步。";
      return;
    }catch(e){
      if(e.name!=="QuotaExceededError"||!retained.length){
        message="本次浏览器无法保存，关闭后进度会丢失。";return;
      }
      retained=retained.slice(Math.ceil(retained.length/3));
    }
  }
}
function change(next){
  historyStack.push(s);
  if(historyStack.length>100)historyStack.shift();
  message="";
  s=next;save();render();
}
function section(title,hint,body){
  return `<section><header><h2>${title}</h2><small>${hint}</small></header>${body}</section>`;
}
function augCards(){
  const chosen=s.picks[s.index];
  if(chosen&&!s.beforePick?.owned)return `<div class="guide">旧版练习已选 · ${pill(chosen)}　可继续前往下一轮。</div>`;
  const state=chosen?{...s.beforePick,log:[],actions:[],picks:{...s.beforePick.picks}}:{...s,picks:{...s.picks}};
  delete state.picks[s.index];
  const names=lab.offers(state),g=catalog.guide;
  const plan=chosen?null:hexUI.plan(state);
  const advice=plan?plan.cards.map(c=>c.advice):names.map(name=>lab.advise(state,name));
  const specific=advice.some(r=>!r.tier&&r.routes.some(t=>t.status==="可考虑追三"));
  const cards=names.map((name,i)=>{
    const a=augments[name],r=advice[i];
    if(specific&&!r.tier&&!r.routes.length&&stages[state.index].id==="2-1"){
      r.tier=1;r.label="看条件";r.note="若放弃追三，可保留转向空间";
    }
    const card=btn(`<div class="spread"><span class="verdict">${r.label}</span>${plan?`<b class="hx-score">${i===plan.best?"首选 · ":""}${plan.cards[i].score} 分</b>`:""}<em>${chosen===name?"✓ 已选 · ":""}${a.tag} / ${a.rarity}</em></div>
      <div class="crest">${sigil(byName.get(name))}</div>
      <h3>${escapeText(name)}</h3>
      <div class="evidence">${stages[state.index].id} · ${r.grade} 级${a.desk[stages[state.index].id]?"":"（推算）"} · ${r.note}</div>
      ${plan?`<small class="hx-reason">${escapeText(plan.cards[i].reasons.filter(t=>t!==r.note&&t!==a.why).join(" · "))}</small>`:""}
      <p>${escapeText(a.desc)}</p>${a.grants.length?`<div class="grants">${a.grants.map(i=>itemIcon(lab.parts[i])).join("")}</div>`:""}<small>${a.why}</small>
      <div class="paths"><div>条件预览 <span>${a.links?"TFT Desk 适配":"选择后再判断"}</span></div>
      ${r.routes.map(t=>`<div class="route">${portrait(t.units[0])}${portrait(t.units[1])}<strong>${escapeText(t.name)}</strong><em>${t.status}${a.links?" · "+a.links[lab.parentId(t)]+" 分":""}</em></div>`).join("")||`<small>${r.context}</small>`}</div>`,
      "pick",name,"aug advice"+r.tier+(chosen===name?" chosen":""),!!chosen);
    if(chosen)return card;
    return `<div class="offer-slot ${i===plan.best?"hx-best":""}">${card}${hexUI.controls(plan,i)}</div>`;
  }).join("");
  return `<div class="spread guidebar"><strong>海克斯三选一</strong>
    <div class="tools">${btn("评级库","hex-grades","","link")}${btn("高质量池 · "+g.high,"shortlist","","link")}${chosen||plan.history.length?"":btn("调整三选一","offers")}</div></div>
    ${plan?hexUI.banner(plan):hexUI.history(rounds.refreshHistory(state))}
    <div class="augs">${cards}</div>
    <details class="method"><summary>19.2b 轮次评级与推荐规则 · ${g.high} 个高质量海克斯</summary>
    ${hexGrades.method()}
    <small>选择前只看已持有的资源与强化的固定收益。B 级通常看条件，C 级不优先。DD街区要有对应持牌、搭档和装备才提高建议。选定后显示商店，买下的牌才算持有。</small>
    <small>阵容取自 Hexdata 国服榜。普通适配由插件按效果推算，自建队伍不参与。随机奖励在确认强化后生成。只有已配置的奖励入账，战力和未配置的特殊效果不自动结算。</small></details>`;
}
function shortlist(){
  const groups=["2-1","3-2","4-2"];
  popup(`<header><h2>高质量海克斯 · ${catalog.guide.high} 个</h2>${btn("关闭","close")}</header>
    <p>19.2b 本轮综合 S / A 级 · 按可选轮次展示，同一海克斯可跨轮出现。</p>
    <div class="wrap">${groups.map(round=>btn(round,"poolStage",round)).join("")}</div>
    <div id="qualityPool"></div>`);
  showPool(stages[s.index].id);
}
function showPool(round){
  editor.querySelectorAll('[data-act="poolStage"]').forEach(b=>b.classList.toggle("mint",b.dataset.val===round));
  const pool=Object.entries(augments).filter(([,a])=>["S","A"].includes(a.stage[round]))
    .sort(([,a],[,b])=>b.stage[round].localeCompare(a.stage[round]));
  editor.querySelector("#qualityPool").innerHTML=pool.map(([name,a])=>{
    const suited=templates.filter(t=>!a.routes||a.routes.includes(t.id));
    return `<div class="recipe poolrow">${sigil(byName.get(name))}
      <div><strong>${a.stage[round]} · ${escapeText(name)}</strong>　<em>${a.rarity} / ${a.tag}</em>
      <small>${a.why}</small><small>${a.routes?suited.map(t=>t.name).join("、"):"通用 · 可随持牌和装备选阵容"}</small></div></div>`;
  }).join("");
}
const roundNames={opening:"开局野怪",pve:"野怪",pvp:"玩家对战",carousel:"选秀"};
function summary(row){
  const outcome=row.result==="win"?"胜利":row.result==="loss"?"战败 −"+row.damage+" 血":roundNames[row.kind];
  const income=[["胜利",row.win],["战败奖励",row.combat],["法球金币",row.bonusGold],["基础",row.base],["利息",row.interest],
    ["连胜败",row.streakBonus],["强化",row.extra]].filter(([,n])=>n).map(([k,n])=>k+" +"+n);
  const rewards=[...(row.orbs||[]),...(row.delayed||[]).map(escapeText),...(row.units||[]).map(n=>`<span class="unit-reward">${portrait(n)}${n}</span>`),
    ...[...row.loot,...(row.equipment||[]),...(row.tools||[])].map(itemLabel),
    ...(row.anvils||[]).map(a=>catalog.items[a[0]].kind+"锻造器")];
  return [row.id+" "+outcome,row.battle?"陪练 "+row.battle.id+(row.battle.ghost?" 镜像":"")+" · 推演":row.table?.[0].manual?"手动 · 对阵 "+row.table[0].opponent+" 号":"",...rewards,...income,row.xp?"经验 +"+row.xp:""].filter(Boolean).join(" · ");
}
function ledger(){
  popup(`<header><h2>逐轮账本</h2>${btn("关闭","close")}</header>
    ${s.lobby?btn("全场逐轮血量","lobby",8,"link"):""}
    ${s.mode==="random"?`<div class="wrap">${pill(s.starter)}<small>1-2 初始棋子 · 2 金</small></div>
      <div class="wrap seedbox"><label>对局种子 <input id="seed" type="number" min="0" max="4294967295" required value="${s.initialSeed}"></label>${btn("按种子重开","reseed")}</div>
      <small>同一种子和操作可复现同一局。重开后可撤销。</small>`:""}
    <small>备战净额含强化、买卖、刷新和升级。战后计入下一次备战收入，选秀不重复发放。</small>
    ${s.actions.length?`<div class="entry"><strong>本轮操作</strong><small>${s.actions.map(escapeText).join(" · ")}</small></div>`:""}
    ${s.log.slice().reverse().map(row=>`<div class="entry"><strong>${summary(row)}</strong> ${row.battle?btn("查看战报","report",row.id,"link"):""}
      ${row.table?`<small>${row.table.map((r,i)=>(i?i+"号":"我")+" "+(r.hp||r.damage?r.hp+(r.damage?" (−"+r.damage+")":""):"已出局")).join("　")}</small>`:""}
      ${row.draft?`<small>选秀顺序 · ${row.draft.map(d=>(d.seat?d.seat+"号":"我方")+" "+d.unit).join("、")}</small>`:""}
      ${row.actions.length?`<small>${row.actions.map(escapeText).join(" · ")}</small>`:""}
      <small>期初 ${row.opening} 金　备战净额 ${row.cash-row.opening>=0?"+":""}${row.cash-row.opening}　结算后 ${row.gold} 金 · ${row.hp} 血 · ${row.level} 级 ${row.progress} 经验 · 免费刷新 ${row.free}</small></div>`).join("")}`);
}
function account(){
  const streak=s.streak?Math.abs(s.streak)+(s.streak>0?" 连胜":" 连败"):"无连胜败";
  const threshold=catalog.rules.thresholds[s.level];
  const last=s.log.at(-1);
  const due=timed.upcoming(s).map(r=>r.name+" · "+(r.level?r.level+" 级":r.index===s.index?"本轮战后":r.id+" 战后"));
  return `<section class="account"><div class="metrics">
    <div><small>生命值</small><b class="${s.hp<=20?"danger":""}">${s.hp}</b></div>
    <div><small>金币</small><b class="gold">${s.gold}</b></div>
    <div><small>等级 / 经验</small><b>${s.level} 级 <span>${threshold?s.xp+" / "+threshold:"已满级"}</span></b></div>
    <div><small>战绩</small><b>${streak}</b></div>
    <div><small>免费刷新</small><b>${s.free} 次</b></div>
    <div>${btn("逐轮账本","ledger")}${poolButton(null,"共享卡池")}</div></div>
    ${due.length?`<small class="credited">下次强化奖励　${due.join("　 /　 ")}</small>`:""}
    ${last?`<small class="receipt">${summary(last)} ${last.battle?btn("查看战报","report",last.id,"link"):""}</small>`:""}</section>`;
}
function market(team){
  const {xp_price,xp_amount,odds}=catalog.rules;
  const canRoll=s.free>0||s.gold>=2;
  const rates=odds[s.level].map((n,i)=>`<span><i class="cost c${i+1}">${i+1}</i>${n}%</span>`).join("");
  return `<section class="market"><header><h2>备战商店</h2><div class="tools">
    ${btn("买 "+(xp_amount+rounds.bonus(s,"buyBonus"))+" 经验 · "+xp_price+" 金","xp","","",s.level===10||s.gold<xp_price)}
    ${btn(s.locked?"已锁定 · 解锁":"锁定一轮","lock","",s.locked?"active":"",!!s.closed)}
    ${btn(s.free?"刷新 · 免费":"刷新 · 2 金","roll","","",!canRoll||!!s.closed)}</div></header>
    ${s.closed?`<p>时间跳跃 · 商店暂停，剩余 ${s.closed} 个战斗回合，结束时获得 32 经验。</p>`:
      `<div class="shop">${s.shop.map((n,i)=>n?btn(`${portrait(n)}<strong>${n}</strong><small>${heroes[n].cost} 金${s.owned[n]?" · 已有 "+s.owned[n]:""}</small>`,"buy",i,(team.slots?team.slots.includes(i):team.units.includes(n))?"target":"",s.gold<heroes[n].cost||!rounds.canFit(s,n)):'<div class="empty">空位</div>').join("")}</div>
      <div class="rates wrap"><small>下次刷新</small>${rates}${poolButton(null,"查搜牌概率 →")}<small>点击购买 · 绿框提示本轮可补强的牌</small></div>`}
    ${s.mode==="random"&&rounds.space(s)<=0?`<p class="locked-note">备战席已满，先出售或升人口。能立即合星的棋子仍可买入。</p>`:""}
    <details><summary>持牌与出售 · 共 ${Object.values(s.owned).reduce((a,b)=>a+b,0)} 张</summary>
      <small>${s.mode==="random"?"同名三张自动合星，优先出售最低星。场上和备战席共余 "+Math.max(0,rounds.space(s))+" 格。":"按单张原价卖出。专项练习不限制备战席。"}</small><div class="wrap sales">
      ${s.held.map(n=>{
        const {star,price}=rounds.sale(s,n);
        return btn(portrait(n)+n+" ×"+s.owned[n]+" · 卖 "+star+"★ +"+price,"sell",n,"chip");
      }).join("")}</div></details>
    </section>`;
}
// Editing the field only changes this dialog. No opponent is drawn until commit.
function fieldEditor(){
  const parent=editor.querySelector("#field");
  let units=opening.board(s).units,holders;
  function draw(){
    const line=duel.prepare(s,units,holders);
    holders=line.holders.slice();
    const slot=n=>`<button class="fighter" data-field="${n}" aria-pressed="${units.includes(n)}"
      ${!units.includes(n)&&units.length>=s.level?"disabled":""}>
      ${portrait(n)}<span>${n}<small>${opening.stars(s,n)}★ · ${opening.tank(s,n)?"前排":opening.role(n,s)}</small></span></button>`;
    const bench=s.held.filter(n=>!units.includes(n));
    const active=Object.values(s.picks).filter(n=>duel.effects.has(n));
    parent.innerHTML=`<div class="spread"><strong>出战 · ${units.length} / ${s.level}</strong>
      <button class="link" id="restoreField">恢复推荐</button></div>
      <div class="wrap">${units.map(slot).join("")||"<small>空场出战将直接战败。</small>"}</div>
      <small><span id="fieldTraits">${line.traits.join(" · ")||"暂无激活羁绊"}</span>${active.length?"　战力强化估算 · "+active.join("、"):""}</small>
      ${bench.length?`<small>备战席 · ${units.length>=s.level?"先点上方棋子下场，再换人":"点击补位"}</small>
        <div class="wrap">${bench.map(slot).join("")}</div>`:""}
      ${s.made.length?`<div class="field-gear">${s.made.map((n,i)=>`<label>${itemLabel(n)}
        <select data-equip="${i}"><option value="">未装备</option>${units.map(u=>`<option ${holders[i]===u?"selected":""}>${u}</option>`).join("")}</select></label>`).join("")}</div>`:""}
      <small>每种棋子最多上一名。换人后重新分装，只对本轮生效。${s.bag.length?"背包散件不计入战力。":""}</small>`;
    parent.querySelector("#restoreField").onclick=()=>{units=opening.board(s).units;holders=undefined;draw()};
    for(const card of parent.querySelectorAll("[data-field]"))card.onclick=()=>{
      const n=card.dataset.field;
      units=units.includes(n)?units.filter(u=>u!==n):[...units,n];
      holders=undefined;
      draw();
    };
    for(const select of parent.querySelectorAll("[data-equip]"))select.onchange=()=>{
      const i=Number(select.dataset.equip),next=holders.slice();
      next[i]=select.value;
      const warning=editor.querySelector("#warning");
      try{
        const field=duel.prepare(s,units,next);
        parent.querySelector("#fieldTraits").textContent=field.traits.join(" · ")||"暂无激活羁绊";
        holders=next;warning.textContent="";
      }
      catch(e){select.value=holders[i];warning.textContent=e.message}
    };
    editor.querySelector("#warning").textContent="";
    editor.querySelector("#simulate").textContent=units.length?"自动推演本轮":"空场出战";
  }
  draw();
  editor.querySelector("#simulate").onclick=ev=>{
    ev.currentTarget.disabled=true;
    const next=duel.resolve(s,units,holders);
    change(next);window.scrollTo(0,0);
    battleReport(s.log.at(-1));
  };
}
function battle(){
  function forecast(result,damage=0){
    const row=lab.advance(s,result,damage,true);
    if(!row.hp)return "本轮淘汰，无下轮收入";
    return `${s.lobby?"若继续 · ":""}${row.gold} 金（含利息 ${row.interest} 金、连胜败 ${row.streakBonus} 金） · ${row.hp} 血 · ${row.level} 级`;
  }
  const base=duel.baseDamage(s);
  popup(`<header><h2>${stages[s.index].id} · 结算对战</h2>${btn("返回备战","close")}</header>
    ${s.mode==="random"?`<div class="battle-plan"><div id="field"></div>
      <div class="wrap launch"><button id="simulate" class="mint">自动推演本轮</button>
      <small>${s.lobby?"确认后同步结算全场对战。":"确认后匹配陪练并结算。"}胜负是训练估算，可撤销重试。</small></div></div>`:""}
    <p id="warning" role="alert"></p>
    <strong>手动复盘</strong><small>可直接填入实战结果。胜利先得 1 金，再计利息。${s.lobby?"手动胜利时对手扣血按推演估算，其余对局照常结算。":""}</small>
    <div class="outcome">${btn("获胜并结算","win")}<small>${forecast("win")}</small></div>
    <div class="outcome"><div class="wrap">
      <label>对方剩余 <select id="survivors"><option value="">自填掉血</option>${Array.from({length:11},(_,i)=>`<option value="${i}">${i} 人</option>`).join("")}</select></label>
      <label>掉血 <input id="damage" type="number" min="0" max="100" step="1" required value="${base+2}"></label>
      ${btn("战败并结算","loss")}</div><small id="lossPreview"></small></div>`);
  const input=editor.querySelector("#damage"),survivors=editor.querySelector("#survivors");
  function preview(){
    editor.querySelector("#warning").textContent="";
    editor.querySelector("#lossPreview").textContent=input.validity.valid?forecast("loss",input.valueAsNumber):"";
  }
  survivors.onchange=()=>{
    if(survivors.value!=="")input.value=base+Number(survivors.value);
    preview();
  };
  input.oninput=()=>{survivors.value="";preview()};
  preview();
  if(s.mode==="random")fieldEditor();
}
function recapHint(row){
  const {home:h,away:a}=row.battle;
  const count=t=>t.cards.filter(u=>u.star>=2).length;
  if(h.cards.length<h.level)return `本轮空了 ${h.level-h.cards.length} 个位置。备战时可先用已有棋子补位，再考虑攒钱。`;
  if(h.spare.length)return `${h.spare.join("、")} 没有装备。可在出战前手动分配，再比较同一对手下的结果。`;
  if(!h.front)return "本轮没有近战或坦克。先补一名前排，给后排留出输出时间。";
  if(h.cards.length<a.cards.length)return `对手多上了 ${a.cards.length-h.cards.length} 人。试着比较提前升人口和保利息的代价。`;
  if(count(h)<count(a))return `对手有 ${count(a)} 名二星及以上棋子，我方有 ${count(h)} 名。优先看已有对子能否合星。`;
  if(h.life<a.life*.9)return "我方承伤估值偏低。可试着把防装交给高星前排，再比较首名棋子倒下的时间。";
  if(h.rate<a.rate*.9)return "我方起始输出较低。检查输出装是否给到了合适的打工卡。";
  return row.result==="win"?"可以考虑保留利息。下轮仍需根据来牌和战力重新判断。":"双方起始战力相近。可对照出局顺序，尝试调换装备或前排。";
}
function battleReport(row,back=false){
  const {id,home,away,alive,base,trace}=row.battle;
  const win=row.result==="win",raw=base+alive.length;
  function team(side,name){
    return `<div class="match-side"><div class="spread"><strong>${name}</strong>
        <small>${side.cards.length} 人 · ${side.level} 级</small></div>
      <div class="wrap">${side.cards.map(u=>`<div class="fighter">${portrait(u.n)}<span>${u.n}
        <small>${u.star}★ ${u.gear.map(itemIcon).join("")}</small></span></div>`).join("")||"空场"}</div>
      <small>${side.traits.join(" · ")||"无激活羁绊"}</small>
      ${side.buffs.length?`<small>强化估算 · ${side.buffs.join("、")}</small>`:""}
      <small>承伤 ${side.life} · 输出 ${side.rate} · 波动 ${side.jitter>0?"+":""}${side.jitter}%</small>
      ${side.spare.length?`<small>未装备 · ${side.spare.join("、")}</small>`:""}
      </div>`;
  }
  popup(`<header><h2>${row.id} · 推演战报</h2>${btn(back?"返回账本":"继续",back?"ledger":"close","","mint")}</header>
    <div class="report-head">
      <div class="spread"><strong class="${win?"met":"danger"}">${win?"胜利":"战败　−"+row.damage+" 血"}</strong>
        <span>${row.hp} 血 · ${row.gold} 金</span></div>
      <small>${win?"我方":"对方"}剩余 ${alive.length} 人 · ${alive.join("、")}</small>
      <small>${win?"本轮未掉血":"阶段基础 "+base+" + 幸存 "+alive.length+" = "+raw+" 点伤害"+(raw>row.damage?"，扣至 0 血":"")}</small>
    </div>
    <div class="battle-sides">${team(home,"我方")}${team(away,"陪练 "+id+(row.battle.ghost?" · 镜像":""))}</div>
    <p class="guide">${recapHint(row)}</p>
    ${trace.length?`<details><summary>估算出局顺序 · ${trace.at(-1)[0]} 秒</summary>
      <div class="timeline">${trace.map(([time,enemy,n])=>`<small>${time.toFixed(1)} 秒　${enemy?"对方":"我方"} · ${n}</small>`).join("")}</div></details>`:""}
    <small class="model-note">按基础属性、星级、装备、羁绊与部分强化估算。承伤、输出为开战时的相对值。战斗先集中攻击前排，未逐个模拟技能与站位。${s.lobby?"其他玩家同时对战，淘汰后释放持牌。":"陪练独立运营，不占用你的卡池。"}</small>`);
}
function starterPanel(){
  const n=s.starter,h=heroes[n],role=opening.role(n,s);
  const need=opening.tank(s,n)?"下一轮优先找一张能打伤害的后排。":"下一轮优先找能扛伤害的前排。";
  return `<section class="now first-wave">
    <header><div><small>初始棋子 · 随机获得</small><h2 class="decision">${n}先上场，打完野怪看掉落</h2></div>
      ${btn("过渡库","earlyBoards","","link")}</header>
    <div class="now-layout"><div class="starter">
      ${portrait(n)}<div><b>${cost(n)} ${n}　★</b><small>${h.traits}</small>
      <p>${role==="坦克"?"前排":role+"打工"} · ${need}</p></div></div>
      <div class="scout timeline">
        <div><em>1-2</em><b>首轮野怪</b><small>本轮没有商店，结算后打开法球。</small></div>
        <div><em>1-3 / 1-4</em><b>看牌补强</b><small>根据实有金币和来牌决定买谁、留谁。</small></div>
        <div><em>2-1</em><b>选择强化</b><small>选定后再看商店，复核追三条件。</small></div>
      </div>
    </div></section>`;
}
function economyHint(plan,choice){
  if(s.closed)return "";
  const money=s.gold-plan.buy.reduce((v,b)=>v+b.cost,0);
  const id=stages[s.index].id;
  const urgent=opening.pressure(s);
  const level=opening.levelCost(s,s.level+1);
  const reserve=(rounds.bonus(s,"cap")||5)*10;
  const spare=new Set([...plan.field,...plan.bench,...plan.buy.map(b=>b.name)]).size>s.level;
  let note="";
  if(id==="1-3"&&s.level<3)note="先靠自然经验升到 3 级，尽量不花钱刷新。";
  else if(id==="1-4")note=s.level===3&&s.xp+2<catalog.rules.thresholds[3]?"不买经验会以 3 级进入 2-1，可等强化选完再决定是否升 4。":"先留钱看强化，下一轮再看商店。";
  else if(urgent){
    const canLevel=s.level<10&&spare&&money>=level&&!(choice?.cost<=3&&!choice.completed);
    note=urgent+(canLevel?"按建议买牌后，可花 "+level+" 金升到 "+(s.level+1)+" 级补一人。":
      "优先补上场二星和可用成装，能立即补强时可以少吃一档利息。");
  }else if(choice?.cost<=3&&!choice.completed)return "";
  else if(s.level<10&&spare&&money>=level&&
    (s.hp<=35||money-level>=reserve||s.level===3&&s.streak>=0&&s.held.some(n=>s.owned[n]>=3))){
    note="还有可上场的牌，花 "+level+" 金能升 "+(s.level+1)+" 级。";
  }else if(s.hp<31)note="血量偏低，优先补二星前排和输出。";
  else if(money<reserve)note="距下一档利息还差 "+(10-money%10)+" 金。";
  else note="保留 "+reserve+" 金，用多余金币升人口或补二星。";
  return note?`<small class="economy">${note}</small>`:"";
}
// Evaluate only currently revealed options. No shop is rolled for a hypothetical pick.
function rewardHint(item,unit,choice){
  const held=unit&&!s.owned[unit]?[...s.held,unit]:s.held;
  const own=unit?s.owned[unit]||0:0,part=lab.parts.includes(item);
  const after={...s,held,owned:unit?{...s.owned,[unit]:own+1}:s.owned,
    bag:part?[...s.bag,item]:s.bag,made:part?s.made:[...s.made,item]};
  const {list,assigned}=opening.equipment(after,opening.board(after),choice);
  const option=part?list.find(x=>!x.hold&&recipes[x.item].includes(item)&&!lab.consume(s.bag,x.item)):assigned.at(-1);
  const rise=own===2||own===8;
  const tag=rise?(own===2?"合二星":"合三星"):own===1?"凑对子":"";
  const use=option?.hero?(part?option.item+" → ":"交给 ")+option.hero:part?"保留散件":"暂存装备";
  const score=(rise?6:own===1?2:0)+(option?.hero?4:0)+(choice&&choice.team.units.includes(unit)?2:0)+
    Number(option?.ev?.grade==="泛用")+Number(!!unit)*((heroes[unit]?.cost||0)/10);
  return {text:[tag,use].filter(Boolean).join(" · "),score};
}
function carouselPanel(choice){
  const hints=s.carousel.map(({unit,item})=>rewardHint(item,unit,choice));
  const best=hints.reduce((k,h,i)=>h.score>hints[k].score?i:k,0);
  const taken=s.lobby?.taken||[];
  return section("选秀 · 选择一组",s.lobby?"低血量优先 · 你第 "+(taken.length+1)+" 个选":"领取棋子和装备后进入下轮，不重复发钱或经验",
    `<div class="carousel-grid">${s.carousel.map(({unit,item},i)=>{
      const recommend=i===best&&hints[i].score>=2;
      return btn(`<div class="wrap">${portrait(unit)}<strong>${cost(unit)}${unit}</strong>${recommend?"<em>优先看</em>":""}</div>
        ${itemLabel(item)}<small>${hints[i].text}</small>`,"take",i,"carousel-unit"+(recommend?" active":""));
    }).join("")}${taken.map(d=>`<div class="carousel-unit taken"><div class="wrap">${portrait(d.unit)}${d.unit} · ${d.seat} 号已选</div>${itemLabel(d.item)}</div>`).join("")}</div>`);
}
function anvilPanel(){
  const items=s.anvils?.[0];
  if(!items||!s.hp)return "";
  return section(catalog.items[items[0]].kind+"锻造器","剩余 "+s.anvils.length+" 个 · "+items.length+" 选 1，也可稍后选",
    `<div class="wrap anvil">${items.map(n=>btn(itemLabel(n)+`<small>${rewardHint(n).text}</small>`,"forge",n)).join("")}</div>`);
}
function toolsPanel(planning){
  if(!s.tools?.length)return "";
  const tools=[...new Set(s.tools)];
  return `<p>道具</p><div class="wrap">${s.tools.map(itemButton).join("")}</div>
    ${tools.filter(t=>t.endsWith("英雄复制器")).map(t=>`<details><summary>使用${t}</summary><div class="wrap">
    ${s.held.filter(n=>t==="英雄复制器"||heroes[n].cost<=3).map(n=>btn(portrait(n)+n,"duplicate",t+"|"+n,"chip",!planning||s.owned[n]>=9||!rounds.canFit(s,n)||rounds.available(s,n)<1)).join("")}</div>
    <small>可在备战时复制持有的非三星棋子。次级仅限 1 至 3 费。</small></details>`).join("")}
    ${tools.some(t=>!t.endsWith("英雄复制器"))?"<small>除复制器外的道具仅记录掉落。</small>":""}`;
}
function roundBody(event,team){
  if(!event){
    const wins=s.log.filter(r=>r.result==="win").length,losses=s.log.filter(r=>r.result==="loss").length;
    const title=s.rank===1?"第 1 名 · 最后存活":s.hp?"已完成 6-7"+(s.lobby?" · 仍有 "+(1+s.lobby.bots.filter(p=>p.hp).length)+" 人存活":""):
      "已在 "+s.log.at(-1).id+" 淘汰"+(s.rank?" · 第 "+s.rank+" 名":"");
    return section(title,"可撤销并重新推演",
      `<p>玩家对战 ${wins} 胜 ${losses} 负 · 累计利息 ${s.log.reduce((a,r)=>a+r.interest,0)} 金 · 合成 ${s.made.length} 件装备</p>`);
  }
  if(event.kind==="opening"&&s.mode==="random")return s.index===0?"":market(team);
  if(event.kind==="carousel"&&s.carousel)return carouselPanel(team.choice);
  if(event.kind==="opening")return `<div class="drop">击败野怪后领取开局散件。进入 2-1 时按练习设定获得 20 金，升至 4 级。</div>`;
  if(event.kind==="carousel")return section("选择一件散件","领取后进入下轮，不额外计息或发经验",
    `<div class="wrap">${event.items.map(n=>btn(itemLabel(n),"take",n,"take-item")).join("")}</div>`);
  if(event.options&&!s.picks[s.index])return augCards();
  const pick=s.picks[s.index];
  const credited=s.pickReceipt?.filter((x,i)=>i||x!==pick).join(" · ");
  const reward=credited?`<small class="credited">强化到账 · ${escapeText(credited)}</small>`:"";
  const info=pick?`<details class="selected"><summary>已选 · ${pick}　${rounds.effects[pick]||rounds.gifts[pick]&&s.mode==="random"||augments[pick]?.grants.length||s.mode==="random"&&timed.supports(pick)?"按配置发放资源":s.mode==="random"&&duel.effects.has(pick)?"计入战力估算":"仅计入适配"}　查看三选一</summary>${augCards()}</details>`:"";
  return reward+info+market(team)+(event.kind==="pve"?'<small>野怪战保持连胜败，结算后领取掉落。</small>':"");
}
function dataNote(){
  const d=catalog.opening;
  return `<details class="method"><summary>怎么判断 · ${catalog.meta.patch} 多平台数据与练习规则</summary>
    <p><a href="https://tftraits.com/rounds" target="_blank" rel="noreferrer">回合</a> ·
      <a href="https://tftflow.com/tables/set19/stage-loot-orbs" target="_blank" rel="noreferrer">法球分布</a> ·
      <a href="https://www.tftclimb.com/en/tools/tft-item-drop-odds" target="_blank" rel="noreferrer">散件池</a> ·
      <a href="https://topmeta.gg/en/tables/economy/" target="_blank" rel="noreferrer">收入</a> ·
      <a href="https://tftacademy.com/tools/tables/augment-tier-odds" target="_blank" rel="noreferrer">强化等级</a> ·
      <a href="https://www.tftiq.com/en/tables/player-damages" target="_blank" rel="noreferrer">阶段伤害</a> ·
      <a href="https://tftflow.com/tables/set19/player-damage-calculator" target="_blank" rel="noreferrer">扣血公式</a> ·
      <a href="https://teamfighttactics.leagueoflegends.com/en-us/news/game-updates/teamfight-tactics-patch-19-1/" target="_blank" rel="noreferrer">共享与解锁</a> ·
      <a href="https://noxutft.com/zh/tft-shop-odds" target="_blank" rel="noreferrer">卡池张数</a></p>
    <small>普通开局，按公开阶段表抽取法球。具体掉落时点和选秀组合为近似值，未模拟开局奇遇。八人对局按血量从低到高选秀，同血量按种子确定先后。自动战报用近似战力估算胜负，战败扣血为阶段伤害加敌方幸存人数。种子可在逐轮账本查看。</small>
    <p><a href="https://hexdata.com.cn/tft/comps" target="_blank" rel="noreferrer">Hexdata 国服</a> · ${catalog.meta.window} · ${catalog.meta.volume}。主榜 ${templates.length} 套，另看 36 件成装的常用携带者。
    <a href="https://tftdesk.com/en/" target="_blank" rel="noreferrer">TFT Desk 五服</a> · 12-27 至 12-30，取 72 小时快照中样本至少 1000 的 ${d.comps.length} 组阵容，另有 ${d.boards.length} 种去重四人过渡组合。</p>
    <small>同主 C 且至少重合 3 人时展示跨服对照。两边的群体和分类不同，名次、前四率各自保留。过渡组合来自模型，不是 2-1 实战胜率。</small>
    <small><a href="https://www.pivottft.com/guides/tft-reroll-comps/" target="_blank" rel="noreferrer">PivotTFT</a> 参考来牌、同行和搜牌时点。
    <a href="https://bunnymuffins.lol/meta/" target="_blank" rel="noreferrer">BunnyMuffins</a> 对照阵容前提。
    <a href="https://tftdesk.com/en/unlocks/" target="_blank" rel="noreferrer">解锁明细</a> · 选择“解锁与同行”录入练习假设。</small>
    <small>PivotTFT 的 12 月 25 日快照覆盖 1,151,455 个黄金以上终局棋盘。在其追三阵容分类中，1、2、3 费主 C 最终三星的比例依次为 81%、82%、60%。已进该类阵容的结果不能当成开局追牌概率。</small>
    <small>张数和预算是训练阈值。1、2 费看二阶段，3 费从 3-5 起复核经济强化、升七、搭档对子、装备和留 30 金后的刷新数。4、5 费至少到 4-1 再看实际到牌。手动标记只供查看。</small></details>`;
}
function evidenceLine(n){
  const ev=opening.evidence[n],raw=catalog.opening.items[n];
  if(!ev)return "";
  return `<div class="item-evidence"><p>${ev.grade} · 主阵中可接装的核心 ${ev.targets.length} 人</p>
    <small>两边均列出 · ${ev.both.join("、")||"暂无重合"}</small>
    <p>国服常用携带者</p><small>${Object.entries(raw.cn).map(([name,x])=>name+" "+x+"%").join("　")}</small>
    <p>五服装备榜的携带者 · 各自样本数</p><small>${Object.entries(raw.desk).map(([name,x])=>name+" "+x).join("　")||"无足量样本"}</small>
    <small>合并两边的榜单和阵容出装后按英雄去重，再筛本库主 C、前排和角色适配。至少 4 人可接、其中至少 2 人两边重合，标为泛用。仅反映本库覆盖。</small>
    <small><a href="https://hexdata.com.cn/tft/items/${raw.uid}" target="_blank" rel="noreferrer">Hexdata ↗</a>　<a href="https://tftdesk.com/en/items/" target="_blank" rel="noreferrer">TFT Desk ↗</a></small></div>`;
}
function currentBoard(line,buys,choice,event,plan){
  if(s.mode==="random"&&s.index===0)return starterPanel();
  if(rounds.pending(s)){
    const pairs=s.held.filter(n=>s.owned[n]===2);
    return `<section class="now before-choice">
      <header><div><small>${event.id==="2-1"?"野怪阶段结束":"强化选择前"}</small>
        <h2 class="decision">先选强化，再看本轮商店</h2></div>
        <div class="tools">${btn("过渡库","earlyBoards","","link")}${btn("解锁与同行","settings","","link")}</div>
      </header>
      <div class="now-layout"><div>
        <div class="spread"><strong>上轮已持有</strong><small>${pairs.length?"对子 · "+pairs.join("、"):"暂无对子"}</small></div>
        <div class="wrap prior-hand">${s.held.map(n=>`<span class="chip">${portrait(n)}${n} ×${s.owned[n]}</span>`).join("")||"<small>暂无持牌</small>"}</div>
      </div><div class="scout">
        <div class="spread"><strong>已有装备</strong><small>${s.gold} 金 · ${s.level} 级</small></div>
        <div class="wrap">${[...s.bag,...s.made].map(itemButton).join("")||"<small>暂无装备</small>"}</div>
      </div></div>
      <small class="timing">${s.carriedShop?"上轮已锁店，选定后恢复原有货架和空位。":"强化建议只用已有资源和已知效果。选定后再根据新牌判断买入与转阵。"}</small>
    </section>`;
  }
  const decision=opening.pressure(s)?"先稳场，减少掉血":choice?choice.team.name+" · "+choice.label:event.kind==="opening"?(plan?.title||"先看掉落"):
    event.id<"3-5"?"继续过渡，保留转向":"暂不定阵，优先稳场";
  const traitText=line.traits.map(x=>x.step+" "+x.name).join(" · ");
  const ref=line.ref;
  const missing=ref?.units.filter(n=>!line.units.includes(n))||[];
  const openingCards=event.kind==="opening"&&!plan;
  const carousel=event.kind==="carousel";
  const nameWithGate=n=>n+(rounds.isOpen(s,n)?"":"（待解锁）");
  const top=opening.equipment(s,line,choice).list[0];
  const prep=event.kind!=="opening"&&event.id<"2-4"&&s.owned.贾克斯>=2&&!rounds.isOpen(s,"萨勒芬妮");
  return `<section class="now">
    <header><div><small>${event.kind==="opening"?"野怪备战 · 先凑战力":choice?"本轮有符合条件的路线":"本轮判断"}</small><h2 class="decision">${escapeText(decision)}</h2></div>
      <div class="tools">${btn("过渡库","earlyBoards","","link")}${event.kind!=="opening"&&!carousel?btn("解锁与同行","settings","","link"):""}</div></header>
    <div class="now-layout"><div>
      <div class="spread"><strong>本轮上场 · ${line.units.length}/${s.level}</strong><small>${traitText||"暂无组合羁绊"}</small></div>
      <div class="board live count${line.units.length}">${line.units.map(n=>`<div class="unit"><div class="frame">${portrait(n)}${cost(n)}</div><b>${n}</b>
        <small>${opening.stars(s,n)>1?opening.stars(s,n)+"★":s.owned[n]===2?"对子":"1★"} · ${choice?.lead===n?"核心":opening.tank(s,n)?"前排":s.owned[n]===2?"打工":opening.role(n,s)+"打工"}</small></div>`).join("")||"<small>暂无持牌，先从商店补前排和输出。</small>"}</div>
      <small>${line.units.length<s.level?"还空 "+(s.level-line.units.length)+" 个位置。":""}${!line.units.some(n=>opening.tank(s,n))?"先补能扛伤的前排。":line.units.every(n=>opening.tank(s,n))?"先补输出。":""}
      ${ref?"TFT Desk 过渡组合 · 已有 "+ref.matched+"/4 人"+(missing.length?"，可留 "+missing.map(nameWithGate).join("、"):s.level<5?"，五级可补 "+ref.extra.map(nameWithGate).join(" 或 "):""):"根据持牌、可凑星级与羁绊选人。对子仅按一星上场。"}</small>
      ${s.bag.length?`<div class="quick-gear">${gearStrip(s.bag)}<small>${top&&!top.hold?"可先合 "+top.item+" → "+top.hero:"先保留散件"}</small></div>`:""}
      ${plan?.bench.length?`<div class="reserve"><small>备战席 · ${plan.bench.map(n=>n+(s.owned[n]>1?" ×"+s.owned[n]:"")).join("、")}</small></div>`:""}
      ${prep?`<small class="pair-hint">萨勒芬妮还差 ${4-(s.earlyRolls||0)} 次主动刷新，限 2-4 前。也可留钱走古典乐双核。</small>`:""}
      </div>
      <div class="scout"><div class="spread"><strong>${openingCards?"备选打工卡":carousel?"选秀参考":"买牌参考"}</strong><small>${openingCards?"待进入备战":carousel?s.carousel?"棋子与装备一起拿":"仅补一件散件":plan?"按当前金币合计":"各项单独计算"}</small></div>
      ${openingCards?`<div class="wrap">${s.held.filter(n=>!line.units.includes(n)).map(pill).join("")}</div>`:
      carousel&&s.carousel?`<small>优先看能立即合装或升星的组合。选定后再看下轮商店。</small>`:
      carousel?event.items.map(part=>{
        const withPart=opening.equipment({...s,bag:[...s.bag,part]},line,choice);
        const item=withPart.list.find(x=>!x.hold&&recipes[x.item].includes(part)&&!lab.consume(s.bag,x.item));
        return `<div class="buy-hint">${itemLabel(part)}<small>${item?"新可合 "+item.item+" → "+item.hero:"可保留散件"}</small></div>`;
      }).join(""):buys.map(x=>`<div class="buy-hint">${portrait(x.n)} <b>${x.n}</b> ×${x.num} · ${x.reason} <small>${x.cost} 金${!plan&&x.loses?" · 掉利息档":""}</small></div>`).join("")||(plan?"":`<small>${s.closed?"停店期间先用已有棋子。":"本轮没有明显补强，保留利息。"}</small>`)}
      ${plan?`<small class="signal">${event.kind==="opening"?"":plan.title+"。"}${plan.detail}</small>${economyHint(plan,choice)}`:""}
      ${choice&&!opening.pressure(s)?`<small class="signal">${choice.action}</small>`:""}
      </div></div></section>`;
}
function crossCheck(r){
  const a=r.confidence;
  const common=a?.gear[r.lead]?.filter(n=>templates.find(t=>t.id===r.id||r.id.startsWith(t.id+"-v"))?.meta.gear[0].includes(n));
  return a?`五服近似阵容 · ${escapeText(a.name)} · 重合 ${a.common} 人 · ${a.sample} 个样本 · 前四 ${a.top}%${common?.length?"。两边主 C 共同出装有"+common.join("、"):""}`:"五服样本中没有满足同主 C、重合人数和样本量要求的对照。";
}
function routeChecks(r){
  const n=r.lead,first=s.firstPick;
  return `<div class="checklist">${r.checks.map(x=>`<small class="${x.ok?"met":"need"}">${x.ok?"✓":"○"} ${escapeText(x.text)}</small>`).join("")}
    ${first?`<small>2-1 选强化前 · ${n}持有 ${first.owned[n]||0} 张 · 选择${first.name}${s.endFirst?" · 当轮留 "+(s.endFirst[n]||0):""}${s.endTwo?" · 二阶段末持有 "+(s.endTwo[n]||0):""}</small>`:""}
    ${r.locked.length?`<small>完整阵容仍需解锁 · ${r.locked.join("、")}</small>`:""}
    <small>${crossCheck(r)}</small></div>`;
}
function directions(rows){
  const pinned=teams().find(t=>t.id===s.focus);
  const shown=rows.filter(r=>r.ready||(r.interest&&r.cost<=3)).slice(0,3);
  const warning=rows.find(r=>r.competition?.blocked&&r.own>0);
  if(warning&&!shown.includes(warning))shown.push(warning);
  if(pinned&&!shown.some(r=>r.id===pinned.id)){
    const row=rows.find(r=>r.id===pinned.id);
    shown.unshift(row||{id:pinned.id,team:pinned,manual:true,lead:pinned.units[0]});
  }
  const entry=r=>{
    const t=r.team;
    const context=r.manual?"仅供对照":r.ready?r.action:
      r.afterBuy?"花 "+r.price+" 金买下"+r.purchases.join("、")+"后满足条件":r.gaps.slice(0,2).map(g=>g.text).join(" · ")||"等本轮强化";
    return `<article class="watch-row ${r.ready?"passed":""}">
      ${btn(`<div class="spread"><strong>${escapeText(t.name)}</strong><em>${r.manual?"自建":r.afterBuy&&r.competition?.blocked?"买后复核":r.label}</em></div>
      ${r.manual?stats(t):`<small>${r.window}</small><div class="seen">${portrait(r.lead)} 持有 ${r.own}${rounds.visibleShop(s).length?"　店内 "+r.visible:""}　场外 ${r.competition?.held??s.outside?.[r.lead]??0}${r.competition?.rivals.length?"　同行 "+r.competition.rivals.length+" 家":""}</div>`}
      <small>${escapeText(context)}</small>`,"focus",t.id,"row "+(s.focus===r.id?"active":""))}
      ${!r.afterBuy&&r.competition?.rivals.length?`<small class="${r.competition.blocked?"danger":""}">${r.competition.reason}</small>`:""}
      ${r.support?`<small>${r.support.reason} ${poolButton(r.support.name,"查"+r.support.name)}</small>`:""}
      ${poolButton(r.lead,"场外持牌与搜牌概率")}
      ${r.manual?"":`<details><summary>看条件与转向</summary>${routeChecks(r)}<p>${r.action}</p>${btn("比较变阵","variants",t.id,"link")}</details>`}</article>`;
  };
  const left=rows.filter(r=>r.cost<=3&&!shown.includes(r));
  return section("定阵条件",btn("全部 "+templates.length+" 套","library","","link"),`
    <div class="ranklist">${shown.map(entry).join("")||"<p>没有足够的追三信号，先保留对子和通用装。</p>"}</div>
    ${pinned?`<div class="spread foot">${btn("取消标记","focus","","link")}${btn("调整队伍","edit",pinned.id,"link")}</div>`:""}
    ${left.length?`<details class="all-checks"><summary>其他追三路线 · ${left.length}</summary>${left.map(entry).join("")}</details>`:""}
    <small>点击卡片可标记对照。定阵条件随本轮资源重算。</small>`);
}
function gearPanel(line,choice,planning){
  const {assigned,list}=opening.equipment(s,line,choice),best=list[0];
  const possible=Object.keys(recipes).filter(n=>lab.consume(s.bag,n));
  const row=(o,i)=>`<div class="craft-row">
      <div class="spread"><div>${itemButton(o.item)} <b>${o.hero?"→ "+o.hero:""}</b></div>
      ${btn("合成","craft",o.item,i===0&&!o.hold?"mint":"",!planning)}</div>
      <div class="formula">${formula(o.item)}</div>
      <small>${o.reason} · 本库 ${o.ev.targets.length} 人可接 · 双方重合 ${o.ev.both.length} 人</small>
      ${o.options.length?`<small>后续可交给 ${o.options.slice(0,4).map(n=>n+(rounds.isOpen(s,n)?"":"（待解锁）")).join("、")}</small>`:""}
    </div>`;
  return section("打工与转装",btn("装备图鉴","atlas","items","link"),`
    <div class="wrap">${s.bag.map(itemButton).join("")||"<small>没有闲置散件</small>"}</div>
    <p class="craft-note">${!best?"先留散件，等下轮补齐配方。":best.hold?"建议先留散件 · "+best.reason:"本轮可先合 · 每次只选一件，合成后重算"}</p>
    ${best?row(best,0):""}
    ${list.length>1?`<details><summary>比较其他选项 · 可能共用散件</summary>${list.slice(1).map((x,i)=>row(x,i+1)).join("")}</details>`:""}
    ${possible.length&&planning?`<details><summary>全部可合成装备 · ${possible.length}</summary><div class="wrap">${possible.map(n=>btn(itemLabel(n)+`<span class="mini-pair">${recipes[n].map(itemIcon).join("+")}</span>`,"craft",n,"craft-alt")).join("")}</div></details>`:""}
    <p>成装 · 本轮建议持有者</p><div class="wrap">${assigned.map(o=>`<span class="equipped">${itemButton(o.item)} → ${o.hero||"待分配"}</span>`).join("")||"<small>还没有成装。点装备图标看两个平台的依据。</small>"}</div>`);
}
function targetPanel(t,assessment){
  if(!t)return "";
  const lead=t.units[0],bench=heroes[lead].benchmark;
  const ref=Object.keys(bench).map(l=>`<span class="${+l===t.level?"mark":""}">${l} 级<b>${bench[l]}%</b></span>`).join("");
  return section(escapeText(t.name),t.meta||t.parent?btn("查看变阵","variants",t.id,"branch-link"):"自建队伍",`
    <div class="route-switch"><small>${s.focus?"已标记 · 对照":"条件已满足"} · ${t.parent?"练习变阵":t.meta?"主阵核心":"手动方案"}</small>${t.parent?btn("返回主阵","focus",t.parent,"link"):""}</div>
    ${assessment&&!assessment.ready?`<p class="locked-note">仍需观察 · ${escapeText(assessment.gaps[0]?.text||"本轮尚未完成强化选择")}</p>`:""}
    <div class="board target-board count${t.units.length}">${t.units.map((n,i)=>`<div class="unit ${s.owned[n]?"have":""}"><div class="frame">${portrait(n)}${cost(n)}</div><b>${n}</b><small>${i===0?"主 C":i===1?"前排":!rounds.isOpen(s,n)?"需解锁":"可选"} ${s.owned[n]?"✓":""}</small></div>`).join("")}</div>
    ${loadouts(t)}
    ${t.when?`<p class="guide">${t.when}</p>`:""}
    ${s.lobby?poolNote(lead,t):`<details><summary>追二概率 · ${lead} · 固定样例</summary><div class="odds">${ref}</div>
      <small>假设已有 1 张，30 金含买牌费用，已解锁，无场外占用和额外保底。未扣升级费，独立于本轮判断。</small></details>`}`);
}
// Actual aggregate stock is a training diagnostic. The individual
// opponents' shop slots are never disclosed or used to infer commitment.
function probability(p){
  return p===0?"0%":p===1?"100%":p<.001?"&lt;0.1%":p>.999?"&gt;99.9%":(100*p).toFixed(1)+"%";
}
function poolDialog(initial){
  const pool=Object.keys(heroes),team=teams().find(t=>t.id===s.focus);
  const options=[...new Set([...s.held,...rounds.visibleShop(s).filter(Boolean),...pool])];
  const lead=initial||team?.units[0]||s.held.slice().sort((a,b)=>s.owned[b]-s.owned[a])[0]||options[0];
  popup(`<header><h2>共享卡池 · ${opening.stage(s)}</h2>${btn("关闭","close")}</header>
    <div class="pool-options">
      <label>查看棋子<select id="poolHero">${options.map(n=>`<option value="${n}" ${lead===n?"selected":""}>${heroes[n].cost} 费 · ${n}</option>`).join("")}</select></label>
      <label>搜牌等级<select id="poolLevel">${Object.keys(catalog.rules.odds).map(l=>`<option value="${l}" ${+l===s.level?"selected":""}>${l} 级</option>`).join("")}</select></label>
      <label>预算 / 金<input id="poolBudget" type="number" min="0" max="300" required value="${Math.min(300,s.gold)}"></label>
    </div>
    <div id="poolReadout" aria-live="polite"></div>
    <details><summary>全场持牌 · 按费用查看</summary>
      <div class="pool-list">${pool.map(n=>{
        const c=contest.info(s,n);
        return btn(`${portrait(n)}<span>${n}<small>我 ${s.owned[n]||0} · 场外 ${c.held}${c.rivals.length?" · 同行 "+c.rivals.length:""}</small></span>`,"poolSelect",n,"fighter"+(c.rivals.length?" contested":""));
      }).join("")}</div>
    </details>`);
  const hero=editor.querySelector("#poolHero"),level=editor.querySelector("#poolLevel"),money=editor.querySelector("#poolBudget");
  function update(){
    const out=editor.querySelector("#poolReadout");
    if(!money.validity.valid){out.textContent="请输入 0 至 300 的整数预算。";return}
    const n=hero.value,c=contest.info(s,n,team?.units[0]===n?team:undefined);
    const o=contest.odds(s,n,+level.value,money.valueAsNumber);
    const baseline=contest.odds({...s,pooled:{}},n,+level.value,money.valueAsNumber);
    const goal=o.goal===9?"三星":"二星";
    const report=o.own>=o.goal?"已达"+goal+"目标":o.price>o.budget?"买齐还缺的牌就需 "+o.price+" 金，已超预算。":
      o.stock<o.goal-o.own?"当前可搜数量不足，等其他人卖牌、刷新或出局。":
      "先留 "+o.price+" 金买牌，最多可刷 "+o.rolls+" 次（含免费 "+o.free+" 次）。";
    out.innerHTML=`<div class="pool-focus"><div class="member">${portrait(n)}<div><b>${n} · ${heroes[n].cost} 费</b>
      <small>共 ${rounds.copies(n)} 张　我方 ${o.own}　其他玩家 ${c.held}${o.paused?"":"　本店 "+o.visible+"　其他货架 "+Math.max(0,(s.pooled[n]||0)-c.held)}</small></div></div>
      ${c.reason?`<p class="${c.blocked?"danger":""}">${c.reason}</p>`:"<small>场外暂无同名持牌</small>"}
      <div class="wrap">${c.owners.map(h=>btn(`${h.seat} 号 · ${h.count} 张 · ${h.field?"上场":"备战"}${h.rival?" · 同行":""}`,"lobby",h.seat,"chip"+(h.rival?" contested":""))).join("")}</div>
      </div>
      ${o.paused?`<p>${rounds.pending(s)?"先选强化，确认后再看商店和搜牌概率。":s.closed?"商店暂停，恢复营业后再看概率。":"备战商店开启后可测算搜牌概率。"}</p>`:`
      <div class="pool-metrics"><div><small>刷新后可搜</small><strong>${o.stock} 张</strong></div>
        <div><small>下一刷有牌</small><strong>${probability(o.one)}</strong></div>
        <div><small>预算内${goal}</small><strong>${probability(o.target)}</strong></div></div>
      <small>对照 · 若其余七家不占牌，下一刷 ${probability(baseline.one)}，预算内${goal} ${probability(baseline.target)}。</small>
      <p>${o.locked?"尚未解锁。除萨勒芬妮的自动解锁外，需先满足解锁条件。":report}</p>
      <small>下一刷按直接刷新五格计算。预算内先买当前商店目标，计买牌费与免费刷新，不计升级费，假设备战席有空间。调整预算或等级不会花钱。${o.budget>s.gold?"预算高于持金，仅作假设。":""}</small>`}
      <small class="model-note">概率使用模拟库存，释放本店未买棋子，暂时固定其余各家的持牌和货架。其他货架只显示合计，不作为同行依据。同费的其他牌被拿走时，搜到这张牌的概率也可能上升。</small>`;
  }
  for(const el of [hero,level,money])el.oninput=update;
  editor.querySelector(".pool-list").onclick=e=>{
    const b=e.target.closest("[data-act=poolSelect]");
    if(b){hero.value=b.dataset.val;update();editor.scrollTop=0}
  };
  update();
}
function poolButton(n,label="查看卡池"){
  if(!s.lobby)return "";
  return btn(label,"pool",n||"","link");
}
function poolNote(n,t){
  if(!s.lobby)return "";
  const c=contest.info(s,n,t),o=contest.odds(s,n,s.level,Math.min(s.gold,300));
  return `<div class="pool-note"><div class="spread"><strong>${n} · ${c.rivals.length?"同行 "+c.rivals.length+" 家":"场外 "+c.held+" 张"}</strong>
    ${poolButton(n,"搜牌测算 →")}</div>
    ${c.reason?`<small>${c.reason}</small>`:""}
    ${o.paused?"":`<small>${s.level} 级下一刷 ${probability(o.one)} · ${o.budget} 金内${o.goal===9?"三星":"二星"} ${probability(o.target)}${o.locked?" · 暂未解锁":""}</small>`}
  </div>`;
}
function settings(){
  const names=[...new Set(templates.filter(t=>t.level<=7).map(t=>t.units[0]))];
  const keys=Object.entries(catalog.opening.unlocks);
  popup(`<header><h2>练习假设</h2>${btn("完成","close")}</header>
    ${s.lobby?`<div class="wrap">${poolButton(null,"共享卡池与同行")}${btn("全场血量","lobby",8,"link")}</div>
    <small>场外持牌来自同局七家，已按星级折算，出售和淘汰自动回池。无需额外填写。</small>`:`<p>场外持牌 · 填写其他玩家合计持有的张数</p>
    <small>只影响后续刷新与追三判断。未填按 0 张，不能超过当前剩余库存。</small>
    <div class="scouting">${names.map(n=>`<label>${portrait(n)}${n}<input type="number" data-outside="${n}" min="0" max="${rounds.available({...s,outside:{}},n)}" step="1" required value="${s.outside?.[n]||0}"></label>`).join("")}</div>
    <div class="spread"><small>同名主 C 的不同路线共用库存</small>${btn("应用场外持牌","scout","","mint")}</div>`}
    <p>解锁记录 · ${keys.filter(([n])=>rounds.isOpen(s,n)).length} / ${keys.length}</p>
    <small>萨勒芬妮自动记录选秀前的主动刷新。其他条件由你确认已完成，系统只校验等级和部分持牌。确认后下一次刷新有库存时在最右格出现，仍需购买。多项按顺序处理。</small>
    ${!rounds.planning(s)?"<p>可在备战时确认解锁。</p>":""}
    ${keys.map(([n,u])=>{const block=rounds.unlockBlock(s,n);
      return `<div class="unlock">${portrait(n)}<div><b>${n}</b><small>${u.level>1?u.level+" 级 · ":""}${u.reason}</small></div>
        ${btn(block||"确认已达成","unlock",n,"",!!block||!rounds.planning(s))}</div>`}).join("")}`);
}

function render(){
  if(s.focus&&!teams().some(t=>t.id===s.focus)){s.focus="";save()}
  const event=stages[s.index],done=!event;
  const stage=event?.id||"回顾", locked=rounds.pending(s);
  const selected=Object.values(s.picks), planning=rounds.planning(s);
  const rows=event?.kind==="opening"&&!s.focus?[]:opening.ordered(s,lab.candidates(s));
  const choice=rows.find(r=>r.ready)||null;
  const target=teams().find(t=>t.id===s.focus)||choice?.team;
  const line=opening.board(s);
  const plan=planning&&s.mode==="random"?opening.early(s,line,choice):null;
  const buys=planning?opening.shop(s,line,plan):[];
  const nextLabel=done?"再开一局":locked?"请先选择强化":event.kind==="pvp"?"结算对战 →":"领取野怪掉落 →";
  const main=roundBody(event,{choice,slots:plan?.buy.map(b=>b.slot),units:[...buys.map(b=>b.n),...(choice?[choice.lead]:[])]});
  root.innerHTML=`
    <nav><div class="brand"><b>◈</b> TFT Assist <em>S19</em></div>
    <div class="tools">${btn("海克斯助手","hex-open","","mint")}${btn("图鉴","atlas","augments")}${btn("阵容库","library")}${btn("＋ 新建队伍","new")}</div></nav>
    <div class="spread intro"><div><small>模拟对局 / ${s.lobby?"八人共享卡池":s.mode==="random"?"单人练习":"专项练习 · "+lab.starts[s.scenario][0]}</small><h1>${stage}　${done?"路线回顾":locked?"选择强化符文":roundNames[event.kind]}</h1></div>
    <div class="tools">${btn("新开一局","restart")}${btn("↶ 撤销","undo","","",!historyStack.length)}
    ${event?.kind==="carousel"?"":btn(nextLabel,"next","","mint",locked)}</div></div>
    <div class="rail">${stages.map((r,i)=>`<div class="${i===s.index?"current":i<s.log.length?"past":""}">${r.id}<small>${s.picks[i]||(r.options?"强化":roundNames[r.kind])}</small></div>`).join("")}</div>
    ${message?`<div class="notice">${message}</div>`:""}
    ${account()}${scoreboard.strip(s)}${anvilPanel()}${event?currentBoard(line,buys,choice,event,plan):""}${main}
    ${s.mode==="random"&&s.index===0&&!s.focus?"":`
    <div class="grid"><div>
    ${event?.kind==="opening"&&!s.focus?"":directions(rows)}
    ${section("本局资源","已选强化 "+selected.length+"/3",`
      <p>持有棋子</p><div class="wrap">${s.held.map(n=>pill(n)+(s.owned[n]>1?" ×"+s.owned[n]:"")).join("")}</div>
      ${toolsPanel(planning)}<p>强化符文</p><div class="wrap">${selected.map(pill).join("")||"<small>暂未选择</small>"}</div>`)}
    </div><div>
    ${gearPanel(line,choice,planning)}
    ${targetPanel(target,rows.find(r=>r.id===target?.id))}
    </div></div>`}
    ${dataNote()}
    <footer>离线训练 · ${s.lobby?"八人模拟":s.mode==="random"?"单人练习":"专项练习"} · ${s.mode==="random"?"自动推演或手动复盘":"手动复盘"} · 图源 CommunityDragon · Riot Games · 非 Riot 官方产品</footer>`;
  const rail=root.querySelector(".rail"), marker=rail.querySelector(".current");
  if(marker)rail.scrollLeft=marker.offsetLeft-rail.offsetLeft-rail.clientWidth/2;
}
function popup(content){
  editor.innerHTML=content;
  if(!editor.open)editor.showModal();
  editor.scrollTop=0;
}
let libraryQuery="",libraryMode="all",libraryScroll=0;
function library(back=false){
  if(!back){libraryQuery="";libraryMode="all";libraryScroll=0}
  const {patch,window:period,source,limits,volume}=catalog.meta;
  const featured=templates.filter(t=>t.featured);
  const modes=[["all","全部",templates.length],["featured","强势",featured.length],["early","过渡",catalog.opening.boards.length],["custom","自建",custom.length]];
  const earlyBoards=libraryMode==="early"?opening.transitions(s):[];
  function earlyEntry(t){
    const describe=n=>n+(s.owned[n]?" ✓":!rounds.isOpen(s,n)?"（待解锁）":"");
    return `<article class="listing transition">
      <div class="spread"><strong>${t.tags.join(" · ")||"四人过渡"}</strong><em>持有 ${t.held.length}/4</em></div>
      <div class="wrap">${t.units.map(n=>`<span class="chip">${portrait(n)}${describe(n)}</span>`).join("")}</div>
      <small>${t.affordable.length?"店内可补 "+t.affordable.join("、")+"，合计 "+t.price+" 金":t.missing.length?"缺 "+t.missing.join("、"):"四人已齐"}</small>
      <p>${t.front?"前排 · "+t.front:"要补前排"}　${t.damage?opening.role(t.damage,s)+"打工 · "+t.damage:"要补输出"}</p>
      <small>五级可补 ${t.extra.map(describe).join(" 或 ")}</small></article>`;
  }
  function entry(t){
    const r=t.meta?opening.assess(s,t):null;
    return `<article class="listing">
      <div class="spread"><strong>${t.meta?`<i class="grade">${t.meta.tier}</i>`:""}${escapeText(t.name)}</strong>
      <small>${t.level} 级找牌 · ${t.units.length} 人核心</small></div>
      ${stats(t)}${lineup(t)}
      ${r?`<details class="entry-gate"><summary>${r.label} · ${r.window}</summary>${routeChecks(r)}<small>${r.action}</small></details>`:""}
      <div class="spread team-foot"><div class="tools">${t.meta?`<span class="carry">${t.units[0]}</span>${gearStrip(t.meta.gear[0])}`:""}
      </div><div class="tools">
      ${t.meta?btn("变阵 × "+t.variants.length,"variants",t.id,"branch-link"):""}
      ${btn(t.meta?"复制":"编辑","edit",t.id)}${btn(s.focus===t.id?"已标记":"标记","focus",t.id,s.focus===t.id?"active":"")}</div></div>
      ${t.meta?`<small class="branch-names">${t.variants.map(v=>v.title).join("　/　")}</small>`:""}
      <details><summary>成员与装备</summary><div class="wrap">${t.units.map(pill).join("")}</div>
      ${t.meta?`${loadouts(t)}<a href="${escapeText(t.meta.url)}" target="_blank" rel="noopener noreferrer">国服阵容详情 ↗</a>`:""}</details>
    </article>`;
  }
  popup(`<header><h2>阵容库 · ${patch}</h2>${btn("关闭","close")}</header>
    <div class="wrap library-filter">${btn("三费对照练习","drills")}${modes.map(([id,label,n])=>btn(label+" "+n,"scope",id,libraryMode===id?"mint":"")).join("")}
    <input id="teamSearch" type="search" value="${escapeText(libraryQuery)}" placeholder="搜索阵容、英雄、羁绊、装备或变阵"></div>
    <details class="method"><summary>国服主榜 · ${period} · ${volume} · 统计说明</summary>
      <p><a href="${source}" target="_blank" rel="noopener noreferrer">Hexdata 国服排位 ↗</a> · 强度 = 100 × (60% × 前四率 / 50% + 40% × 登顶率 / 12.5%)。</p>
      <small>强势筛选要求前四率 ≥ ${limits.top}%，登顶率 ≥ ${limits.win}%，出场率 ≥ ${limits.pick}%，强度 ≥ ${limits.index}。统计只对应主阵。展开条件可查看跨服近似阵容，变阵按羁绊和装备搭配设计。</small>
    </details>
    ${dataNote()}<div id="teamCount"></div><div class="qualified"></div>`);
  const search=editor.querySelector("#teamSearch");
  function filter(){
    const list=libraryMode==="all"?templates:libraryMode==="featured"?featured:custom;
    const term=libraryQuery.trim().toLowerCase();
    if(libraryMode==="early"){
      const matches=earlyBoards.filter(t=>[...t.units,...t.extra,...t.tags,...t.units.map(n=>heroes[n].traits)]
        .some(v=>v.toLowerCase().includes(term)));
      editor.querySelector("#teamCount").textContent="过渡组合 "+matches.length+" 种 · "+(rounds.visibleShop(s).length?"先看已持有，再看店内可补。":"根据已有持牌排序。")+"TFT Desk 四人示例，打工分配按角色估计。";
      editor.querySelector(".qualified").innerHTML=matches.map(earlyEntry).join("")||"<p>没有匹配的过渡组合。</p>";
      return;
    }
    const matches=list.filter(t=>{
      if(!term)return true;
      const units=[...t.units,...(t.variants||[]).flatMap(v=>v.units)];
      return [t.name,...units,...units.map(n=>heroes[n].traits),...(t.meta?.gear.flat()||[]),
        ...(t.variants||[]).map(v=>v.title)].join(" ").toLowerCase().includes(term);
    });
    editor.querySelector("#teamCount").textContent=`共 ${matches.length} 套${libraryMode!=="custom"?" · "+matches.length*2+" 条变阵 · 按强度排序":""}`;
    editor.querySelector(".qualified").innerHTML=matches.map(entry).join("")||'<p>没有匹配的阵容，试试其他关键词或分类。</p>';
  }
  search.oninput=()=>{libraryQuery=search.value;filter()};
  filter();
  editor.scrollTop=back?libraryScroll:0;
}
function loadouts(t){
  const g=t.meta?.gear||t.preferred;
  if(!g)return "";
  return `<div class="loadouts">${g.map((items,i)=>`<div>${portrait(t.units[i])}<small>${i?"前排":"主 C"} · ${t.units[i]}</small>${gearStrip(items)}</div>`).join("")}</div>`;
}
function branches(id){
  const selected=lab.presets.find(t=>t.id===id);
  const core=templates.find(t=>t.id===lab.parentId(selected));
  const group=[core,...lab.variants.filter(v=>v.parent===core.id)];
  const current=group.find(t=>t.id===s.focus)||core;
  const preview=group.find(t=>t!==current&&t.parent);
  const fromList=editor.open;
  if(fromList)libraryScroll=editor.scrollTop;
  popup(`<header><div><small>主阵与变阵 · ${core.level} 级找${core.units[0]}</small><h2>${core.name}</h2></div>
      <div class="tools">${fromList?btn("返回列表","backList"):""}${btn("关闭","close")}</div></header>
    <div class="branch-tabs">${group.map(t=>btn(`<small>${t.parent?t.units.length+" 人方案":"主阵核心"}${current===t?" · 对照":""}</small>${t.title||"主阵"}`,"compare",t.id)).join("")}</div>
    <div id="comparison"></div>
    <small>变阵是练习建议，无独立胜率。选择只会标记对照阵容，持牌、装备、金币和回合不变。</small>`);
  function compare(t){
    editor.querySelectorAll('[data-act="compare"]').forEach(b=>b.setAttribute("aria-pressed",b.dataset.val===t.id));
    const {keep,drop,add}=lab.changes(current,t);
    const unmet=t.units.filter(n=>!s.held.includes(n));
    const locked=unmet.filter(n=>!rounds.isOpen(s,n));
    const row=(label,units,cls)=>`<div class="diff ${cls}"><b>${label}</b><div class="wrap">${units.map(pill).join("")||"<small>无</small>"}</div></div>`;
    const assessed=opening.assess(s,t);
    const deltas=lab.traitChanges(current,t);
    const counts=deltas.map(({name,before,after})=>`<span>${name} ${before} → ${after}</span>`).join("");
    editor.querySelector("#comparison").innerHTML=`
      ${t.when?`<p class="guide">${t.when}</p>`:stats(core)}
      <div class="spread"><h3>${current.title||"主阵"} → ${t.title||"主阵"}</h3><em>${assessed.label}</em></div>
      ${routeChecks(assessed)}
      ${row("保留",keep,"keep")}${row("换下",drop,"out")}${row("补入",add,"in")}
      ${counts?`<details class="trait-info"><summary>查看羁绊人数变化</summary><div class="wrap">${counts}</div>
        <small>只数名单上带该羁绊的英雄，不计纹章或特殊加成，实际激活档位可能不同。</small></details>`:""}
      ${loadouts(t)}
      <small>已持有 ${t.units.length-unmet.length} / ${t.units.length} · ${unmet.length?"缺少 "+unmet.join("、"):"成员已齐"}</small>
      ${locked.length?`<small class="locked-note">需解锁 · ${locked.join("、")}</small>`:""}
      <div class="spread apply"><a href="${core.meta.url}" target="_blank" rel="noopener noreferrer">主阵来源 ↗</a>
        <div class="tools">${btn("复制编辑","edit",t.id)}${btn(t.id===s.focus?"已锁定":t.parent?"采用变阵":"采用主阵","focus",t.id,"mint",t.id===s.focus)}</div>
      </div>`;
  }
  editor.querySelectorAll('[data-act="compare"]').forEach(b=>b.onclick=()=>compare(group.find(t=>t.id===b.dataset.val)));
  compare(preview);
  editor.scrollTop=0;
}
function editTeam(){
  popup(`<header><h2>编辑队伍</h2>${btn("关闭","close")}</header>
    <div class="wrap"><input id="title" maxlength="24" placeholder="队伍名" value="${escapeText(draft.name)}"><select id="level">${[5,6,7,8,9,10].map(n=>`<option ${draft.level===n?"selected":""} value="${n}">${n} 级找牌</option>`).join("")}</select></div>
    <p>核心成员 · ${draft.units.length}/10　点击姓名移除，指定主 C 和前排决定装备方向。</p>
    <div class="wrap">${draft.units.map((n,i)=>`<div class="member">${portrait(n)}${btn((i===0?"主 C · ":i===1?"前排 · ":"")+n+" ×","remove",n)}${i!==0?btn("主 C","lead",n,"link"):""}${i!==1&&draft.units.length>1?btn("前排","tank",n,"link"):""}</div>`).join("")}</div>
    <header><input id="search" placeholder="搜索英雄或羁绊"><small>费用 / 英雄 / 羁绊</small></header>
    <div id="roster"></div><header>${draft.id?btn("删除队伍","delete",draft.id):"<small>至少选择两位英雄</small>"}${btn("保存并标记","save","","mint",draft.units.length<2)}</header>`);
  const filter=()=>{
    const q=editor.querySelector("#search").value.trim();
    editor.querySelector("#roster").innerHTML=Object.keys(heroes).filter(n=>(n+heroes[n].traits).includes(q)).map(n=>btn(portrait(n)+"<span>"+cost(n)+n+"<small>"+heroes[n].traits+"</small></span>","add",n,"hero",draft.units.includes(n)||draft.units.length>=10)).join("");
  };
  filter(); editor.querySelector("#search").oninput=filter;
  editor.querySelector("#title").oninput=e=>draft.name=e.target.value;
  editor.querySelector("#level").onchange=e=>draft.level=Number(e.target.value);
}
function drills(){
  popup(`<header><h2>专项练习</h2>${btn("取消","close")}</header>
    <div class="drill"><strong>3-5 三费对照</strong>
    <small>固定种子，全胜假设。相同的来牌与买牌操作，只换 2-1 的强化。点一项从七级继续练习，逐轮账本可查。</small>
    ${Object.keys(lab.drills).map(n=>`<div class="spread">${pill(n)}<div class="tools">${btn("贪财 · 经济","drill",n+" 贪财")}${btn("三幻神 · 战力","drill",n+" 三幻神")}</div></div>`).join("")}</div>
    <small>这是固定持牌和经济的对照实验，可用撤销返回此前的对局。</small>`);
}
function newGame(seed){
  editor.close();change(lab.randomStart(seed));window.scrollTo(0,0);
}
document.addEventListener("click",ev=>{
  const b=ev.target.closest("button[data-act]");
  if(!b||b.disabled)return;
  const {act:a,val:v}=b.dataset;
  if(a==="atlas")return gallery(v);
  if(a==="enlarge")return enlarge(v);
  if(a==="library")return library();
  if(a==="earlyBoards"){libraryQuery="";libraryMode="early";libraryScroll=0;return library(true)}
  if(a==="scope"){libraryMode=v;libraryScroll=0;return library(true)}
  if(a==="variants")return branches(v);
  if(a==="backList")return library(true);
  if(a==="compare")return;
  if(a==="close")return editor.close();
  if(a==="restart")return newGame();
  if(a==="reseed"){
    const input=editor.querySelector("#seed");
    if(input.reportValidity())newGame(input.valueAsNumber);
    return;
  }
  if(a==="drills")return drills();
  if(a==="drill"){const next=lab.replay(...v.split(" "));editor.close();change(next);window.scrollTo(0,0);return}
  if(a==="forge")return change(rounds.forge(s,v));
  if(a==="duplicate")return change(lab.act(s,a,v.split("|")));
  if(a==="lobby"&&s.lobby)return scoreboard.show(s,Number(v));
  if(a==="pool"&&s.lobby)return poolDialog(v);
  if(a==="settings")return settings();
  if(a==="scout"){
    const inputs=[...editor.querySelectorAll("[data-outside]")];
    if(!inputs.every(el=>el.reportValidity()))return;
    const next=rounds.scout(s,Object.fromEntries(inputs.map(el=>[el.dataset.outside,el.valueAsNumber])));
    editor.close();change(next);return;
  }
  if(a==="unlock"){const next=lab.act(s,a,v);editor.close();change(next);return}
  if(a.startsWith("hex-"))return hexUI.handle(a,v);
  if(a==="offers")return hexUI.simulator();
  if(a==="shortlist")return shortlist();
  if(a==="poolStage")return showPool(v);
  if(a==="reroll")return change(rounds.reroll(s,Number(v)));
  if(a==="pick"){change(lab.choose(s,v));window.scrollTo(0,0);return}
  if(a==="craft")return change(lab.craft(s,v));
  if(a==="undo"){s=historyStack.pop();message="";save();render();return}
  if(a==="ledger")return ledger();
  if(a==="report")return battleReport(s.log.find(row=>row.id===v),editor.open);
  if(["buy","sell","roll","xp","lock"].includes(a))return change(lab.act(s,a,a==="buy"?Number(v):v));
  if(a==="next"&&stages[s.index]?.kind==="pvp")return battle();
  if(["next","take","win","loss"].includes(a)){
    const input=editor.querySelector("#damage");
    if(a==="loss"&&!input.checkValidity()){
      editor.querySelector("#warning").textContent="掉血应为 0 至 100 的整数";
      return;
    }
    const result=a==="take"?(s.carousel?Number(v):v):a==="next"?undefined:a;
    const next=stages[s.index]?lab.advance(s,result,a==="loss"?input.valueAsNumber:0):lab.randomStart();
    editor.close();change(next);window.scrollTo(0,0);return;
  }
  if(a==="focus"){
    const adopted=!!b.closest("#comparison");
    editor.close();change({...s,focus:v});
    if(adopted)root.querySelector(".route-switch")?.closest("section").scrollIntoView?.({block:"center"});
    return;
  }
  if(a==="new"||a==="edit"){
    draft=a==="new"?{name:"",level:8,units:[]}:structuredClone(teams().find(t=>t.id===v));
    if(draft.id?.startsWith("t"))draft={name:(draft.name+" · 自建").slice(0,24),units:draft.units,level:draft.level};
    return editTeam();
  }
  if(a==="save"){
    draft.id ||= "u"+Date.now();
    draft.name=draft.name.trim()||draft.units[0]+" · 自建";
    custom=[draft,...custom.filter(t=>t.id!==draft.id)];
    s.focus=draft.id;editor.close();save();render();return;
  }
  if(a==="delete"){
    if(!confirm("删除这支自建队伍？"))return;
    custom=custom.filter(t=>t.id!==v);if(s.focus===v)s.focus="";
    editor.close();save();render();return;
  }
  if(a==="add")draft.units.push(v);
  if(a==="remove")draft.units=draft.units.filter(n=>n!==v);
  if(a==="lead"||a==="tank"){
    const i=a==="lead"?0:1,j=draft.units.indexOf(v);
    [draft.units[i],draft.units[j]]=[draft.units[j],draft.units[i]];
  }
  editTeam();
});
save();render();
if(document.body.dataset.start==="hex"||location.hash==="#hex")hexUI.open();
