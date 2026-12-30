const root=document.querySelector("#app"), editor=document.querySelector("#editor");
const {heroes,recipes}=catalog, {stages,augments,templates}=lab;
const key="tft-assist-lab-1";
let historyStack=[], custom=[],s=lab.start(),draft, message="";
try{
  const data=JSON.parse(localStorage.getItem(key));
  if(data){s=data.s;custom=data.custom;historyStack=data.historyStack;}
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
function gallery(tab="augments"){
  const isAug=tab==="augments";
  const all=isAug?catalog.augments:Object.entries(heroes).map(([name,h])=>({...h,name}));
  popup(`<header><h2>S19 图鉴</h2>${btn("关闭","close")}</header>
    <div class="wrap tabs">${btn("海克斯 · "+catalog.augments.length,"atlas","augments",isAug?"mint":"")}${btn("英雄 · "+Object.keys(heroes).length,"atlas","heroes",!isAug?"mint":"")}
    <input id="filterArt" placeholder="${isAug?"搜索强化名称或 ID":"搜索英雄或羁绊"}"></div>
    <div class="atlas-stat"></div><div class="atlas"></div>`);
  const input=editor.querySelector("#filterArt"), body=editor.querySelector(".atlas");
  function filter(){
    const term=input.value.trim().toLowerCase();
    const matched=all.filter(x=>[x.name,x.id,x.traits||""].join(" ").toLowerCase().includes(term));
    editor.querySelector(".atlas-stat").textContent=`共 ${matched.length} 条 · 点击查看大图`;
    body.innerHTML=matched.map(x=>btn((isAug?sigil(x):portrait(x.name))+`<span>${escapeText(x.name)}</span>`,"enlarge",x.id,"art")).join("");
    body.scrollTop=0;
  }
  input.oninput=filter;filter();
}
function enlarge(id){
  const a=catalog.augments.find(x=>x.id===id);
  const name=a?.name||Object.keys(heroes).find(n=>heroes[n].id===id);
  const pane=document.createElement("dialog");
  pane.className="zoom";
  pane.innerHTML=`<div>${a?sigil(a):portrait(name)}</div><h2>${escapeText(name)}</h2>
    <small>${a?escapeText(id):heroes[name].cost+" 费 · "+heroes[name].traits}</small><button>返回图鉴</button>`;
  pane.querySelector("button").onclick=()=>pane.close();
  pane.onclose=()=>pane.remove();
  document.body.append(pane);pane.showModal();
}

const pill=(n)=>`<span class="chip">${heroes[n]?portrait(n):byName.has(n)?sigil(byName.get(n)):""}${escapeText(n)}</span>`;
const cost=n=>`<i class="cost c${heroes[n].cost}">${heroes[n].cost}</i>`;
const teams=()=>[...custom,...templates];
function stats(t){
  const m=t.meta;
  if(!m)return '<small>自建队伍 · 无公开统计</small>';
  return `<div class="stats"><b>强度 ${m.score.toFixed(2)}</b><span>前四率 ${m.top.toFixed(1)}%</span><span>登顶率 ${m.win.toFixed(1)}%</span><span>国服出场率 ${m.pick.toFixed(1)}%</span></div>`;
}
function save(){
  try{localStorage.setItem(key,JSON.stringify({s,custom,historyStack}))}
  catch{message="本次浏览器不允许保存，关闭后进度会丢失。"}
}
function change(next){
  historyStack.push(s);
  s=next;save();render();
}
function section(title,hint,body){
  return `<section><header><h2>${title}</h2><small>${hint}</small></header>${body}</section>`;
}
function augCards(){
  const chosen=s.picks[s.index];
  if(chosen&&!s.beforePick)return `<div class="guide">旧版练习已选 · ${pill(chosen)}　可继续前往下一轮。</div>`;
  const state={...s,...s.beforePick,picks:{...s.picks}};
  delete state.picks[s.index];
  const names=lab.offers(state),g=catalog.guide;
  const cards=names.map(name=>{
    const a=augments[name],r=lab.advise(state,name);
    return btn(`<div class="spread"><span class="verdict">${r.label}</span><em>${chosen===name?"✓ 已选 · ":""}${a.tag} / ${a.rarity}</em></div>
      <div class="crest">${sigil(byName.get(name))}</div>
      <h3>${escapeText(name)}</h3>
      <div class="evidence">${stages[state.index][0]} · ${r.grade} 级 · ${r.note}</div>
      <p>${escapeText(a.desc)}</p><small>${a.why}</small>
      <div class="paths"><div>可玩阵容 <span>${a.links?"TFT Desk 追三适配":"按本局适配排序"}</span></div>
      ${r.routes.map(t=>`<div class="route">${portrait(t.units[0])}${portrait(t.units[1])}<strong>${escapeText(t.name)}</strong>${a.links?`<em>${a.links[t.id]} 分</em>`:state.focus===t.id?"<em>锁定</em>":""}</div>`).join("")||"<small>当前强势库没有适配阵容</small>"}</div>`,
      "pick",name,"aug advice"+r.tier+(chosen===name?" chosen":""),!!chosen);
  }).join("");
  return `<div class="spread guidebar"><strong>海克斯三选一</strong>
    <div class="tools">${btn("高质量池 · "+g.high,"shortlist","","link")}${chosen?"":btn("调整三选一","offers")}</div></div>
    <div class="augs">${cards}</div>
    <details class="method"><summary>19.2b 轮次评级与推荐规则 · ${g.high} 个高质量海克斯</summary>
    <p><a href="${g.roundSource}" target="_blank" rel="noopener noreferrer">TFT Desk 轮次评级 ↗</a> · ${g.date} · <a href="${g.source}" target="_blank" rel="noopener noreferrer">MetaBot 赛季对照 ↗</a></p>
    <small>三档建议按本轮评级与资源判断。S / A 优先，额外前提、锁定冲突或转阵损失至少 10 分时看条件。B 看条件，C 或缺少合适阵容时不推荐。</small>
    <small>DD街区与 DD街区+ 按各自轮次判断。锁定或持有高适配二费主 C 时优先拿。分值表示阵容适配度，不代表胜率。赛季评级仅供对照。</small>
    <small>阵容取自 Hexdata 国服榜。普通适配由插件按效果推算，自建队伍不参与。仅模拟部分固定散件，随机奖励、金币和经验不会自动结算。</small></details>`;
}
function shortlist(){
  const groups=["2-1","3-2","4-2"];
  popup(`<header><h2>高质量海克斯 · ${catalog.guide.high} 个</h2>${btn("关闭","close")}</header>
    <p>TFT Desk 19.2b 本轮 S / A 级 · 按可选轮次展示，同一海克斯可跨轮出现。</p>
    <div class="wrap">${groups.map(round=>btn(round,"poolStage",round)).join("")}</div>
    <div id="qualityPool"></div>`);
  showPool(stages[s.index][0]);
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
function editOffers(){
  let choices=lab.offers(s).slice(),slot=0;
  const available=lab.available(s),round=stages[s.index][0];
  popup(`<header><h2>${stages[s.index][0]} · 调整三选一</h2>${btn("取消","close")}</header>
    <p>先选要替换的位置，再选下方海克斯。切换稀有度会清空这三个临时选项。</p>
    <div class="slots"></div><div class="wrap">
    <select id="rarity" aria-label="稀有度">${["白银","黄金","棱彩"].map(v=>`<option ${v===augments[choices[0]].rarity?"selected":""}>${v}</option>`).join("")}</select>
    <input id="augSearch" placeholder="搜索名称、效果、方向">
    <label><input id="onlyHigh" type="checkbox"> 只看 S / A</label></div>
    <div class="choicegrid"></div><header><small id="found"></small><button id="applyPicks" class="mint">查看建议</button></header>`);
  const el=q=>editor.querySelector(q);
  function redraw(){
    el(".slots").innerHTML=choices.map((n,i)=>`<button class="${slot===i?"currentSlot":""}">${i+1} · ${escapeText(n||"待选择")}</button>`).join("");
    el(".slots").querySelectorAll("button").forEach((b,i)=>b.onclick=()=>{slot=i;redraw()});
    const q=el("#augSearch").value.trim().toLowerCase();
    const matched=available.filter(n=>{
      const a=augments[n];
      return a.rarity===el("#rarity").value&&(!el("#onlyHigh").checked||["S","A"].includes(a.stage[round]))&&
        (n+a.tag+a.desc).toLowerCase().includes(q);
    }).sort((a,b)=>"SABCD".indexOf(augments[a].stage[round])-"SABCD".indexOf(augments[b].stage[round]));
    el(".choicegrid").innerHTML=matched.map(n=>`<button title="${escapeText(augments[n].desc)}" ${choices.includes(n)?"disabled":""}>${sigil(byName.get(n))}<span>${escapeText(n)}<small>${augments[n].stage[round]} 级 · ${augments[n].tag}</small></span></button>`).join("");
    el(".choicegrid").querySelectorAll("button").forEach((b,i)=>b.onclick=()=>{
      choices[slot]=matched[i];slot=choices.includes("")?choices.indexOf(""):(slot+1)%3;
      el("#augSearch").value="";redraw();
    });
    el("#found").textContent=matched.length+" 个匹配 · 仅列有评级且本轮可选的强化";
    el("#applyPicks").disabled=choices.includes("");
  }
  el("#rarity").onchange=()=>{choices=["","",""];slot=0;el("#augSearch").value="";redraw()};
  el("#augSearch").oninput=el("#onlyHigh").onchange=redraw;
  el("#applyPicks").onclick=()=>{const next=lab.setOffers(s,choices);editor.close();change(next)};
  redraw();
}
function render(){
  if(s.focus&&!teams().some(t=>t.id===s.focus)){s.focus="";save()}
  const event=stages[s.index],done=!event, rows=lab.rank(s,templates);
  const team=rows.find(t=>t.id===s.focus)||lab.rank(s,custom.filter(t=>t.id===s.focus))[0]||rows[0];
  const last=historyStack.at(-1);
  const prior=last&&last.scenario===s.scenario?lab.rank(last,templates)[0]:null;
  const shift=prior&&prior.id!==rows[0].id?
    `<div class="guide">首位变化 · ${escapeText(prior.name)} → ${escapeText(rows[0].name)}<small>新首位的持牌 ${rows[0].core} 分、装备 ${rows[0].gear} 分、强化 ${rows[0].synergy} 分</small></div>`:"";
  const shown=[...rows.slice(0,3)];
  if(!shown.includes(team))shown.push(team);
  const selected=Object.values(s.picks);
  const stage=event?.[0]||"回顾", pick=event?.[2], locked=pick&&!s.picks[s.index];
  const suggestions=team.plan.filter(p=>!p.existing);
  const possible=Object.keys(recipes).filter(n=>lab.consume(s.bag,n));
  const lead=team.units[0], tank=team.units[1];
  const early=s.index<=4;
  const tip=heroes[lead].benchmark[team.level]===0?`当前找牌等级抽不到${lead}，请提高队伍的找牌等级。`:team.level<=7?`优先在 ${team.level} 级找${lead}，核心到位后再补人口。`:`先用低费前排过渡，存钱上 ${team.level} 级找${lead}。`;
  const bench=heroes[lead].benchmark;
  const ref=Object.keys(bench).map(l=>`<span class="${+l===team.level?"mark":""}">${l} 级<b>${bench[l]}%</b></span>`).join("");
  const main=done?`<p>本次练习已完成。你选择了 ${selected.join("、")}，合成了 ${s.made.length} 件装备。可撤销回到前一节点，尝试另一条路线。</p>`:
    pick?augCards():`<div class="drop"><strong>本轮掉落</strong>${s.loot.map(pill).join("")}<span>已放入散件栏</span>${s.newUnits?.length?"<small>模拟新增持牌 · "+s.newUnits.join("、")+"</small>":""}</div>`;
  root.innerHTML=`
    <nav><div class="brand"><b>◈</b> TFT Assist <em>S19</em></div>
    <div class="tools"><span>离线训练</span>${btn("图鉴","atlas","augments")}${btn("队伍库","library")}${btn("＋ 新建队伍","new","","mint")}</div></nav>
    <div class="spread intro"><div><small>模拟对局 / ${lab.starts[s.scenario][0]}</small><h1>${stage}　${done?"路线回顾":pick?"选择强化符文":"野怪掉装"}</h1></div>
    <div class="tools">${btn("换开局","restart")}${btn("↶ 撤销","undo","","",!historyStack.length)}
    ${btn(done?"再练一次":locked?"请先选择强化":s.index===stages.length-1?"查看回顾 →":"前往 "+stages[s.index+1][0]+" →","next","","mint",locked)}</div></div>
    <div class="rail">${stages.map(([rid,,options],i)=>`<div class="${i===s.index?"current":i<s.index?"past":""}">${rid}<small>${s.picks[i]||(options?"强化":"掉落")}</small></div>`).join("")}</div>
    <div class="notice">${message||"模拟题使用预设掉落与强化组合，不连接游戏。自动推荐只比较入选阵容，按本局适配分排序，同分时优先选版本强度高的阵容。"}</div>
    ${main}${shift}
    <div class="grid"><div>
    ${section("本局适配",btn(catalog.meta.patch+" 强势榜 · "+templates.length+" 套","library","","link"),`
      <div class="ranklist">${shown.map(t=>btn(`<div class="spread"><strong>${escapeText(t.name)}</strong><b>适配 ${t.total}</b></div>
      ${stats(t)}${lineup(t)}<div class="bar"><div style="width:${Math.min(t.total,100)}%"></div></div>
      <small>持牌 ${t.core}　装备 ${t.gear}　强化 ${t.synergy}　·　${t.level} 级</small>`,"focus",t.id,"row "+(t.id===team.id?"active":""))).join("")}</div>
      <div class="spread foot">${s.focus?btn("取消锁定，跟随首位","focus","","link"):"<small>随资源自动切换首位</small>"}${btn("调整队伍","edit",team.id,"link")}</div>`)}
    ${section("本局资源","已选强化 "+selected.length+"/3",`
      <p>持有棋子</p><div class="wrap">${s.held.map(pill).join("")}</div>
      <p>强化符文</p><div class="wrap">${selected.map(pill).join("")||"<small>暂未选择</small>"}</div>`)}
    </div><div>
    ${section(escapeText(team.name),s.focus?"已锁定路线":"当前首位",`
      <div class="board count${team.units.length}">${team.units.map((n,i)=>`<div class="unit ${team.held.includes(n)?"have":""}"><div class="frame">${portrait(n)}${cost(n)}</div><b>${n}</b><small>${i===0?"主 C":i===1?"前排":heroes[n].locked?"需解锁":"可选"} ${team.held.includes(n)?"✓":""}</small></div>`).join("")}</div>
      <p class="guide">${early?"前期思路":"运营思路"} · ${tip} ${heroes[lead].locked?"该主 C 需要先解锁。":""}
      ${early?"优先给"+tank+"留防装，输出散件可先等下一轮。":"先确认前排能否站住，再决定是否追星。"}</p>`)}
    ${section("装备合成",lab.type(lead)+"主 C · "+tank+"前排",`
      <div class="wrap">${s.bag.map(pill).join("")||"<small>没有闲置散件</small>"}</div>
      <p>建议组合 · 同一散件只分配一次</p>
      ${suggestions.map(o=>`<div class="recipe"><div><strong>${o.item} → ${o.hero}</strong><small>${recipes[o.item].join(" ＋ ")}</small></div>${btn("合成","craft",o.item,"",done)}</div>`).join("")||"<small>没有匹配当前核心的配方，可保留散件。</small>"}
      ${possible.length&&!done?`<details><summary>其他可合成装备（含建议） · ${possible.length}</summary><div class="wrap">${possible.map(n=>btn(n+" · "+recipes[n].join("+"),"craft",n)).join("")}</div></details>`:""}
      <p>已合成</p><div class="wrap">${s.made.map(n=>pill(n+" · "+(team.plan.find(o=>o.existing&&o.item===n)?.hero||"待分配"))).join("")||"<small>未合成，可带到下一节点</small>"}</div>`)}
    ${section("追二概率 · "+lead,"E3 固定样例",`
      <div class="odds">${ref}</div>
      <small>统一假设已有 1 张，30 金含买牌费用，无场外占用。目标已解锁，无额外解锁和保底。未扣升级费，独立于当前练习的持牌与强化。</small>`)}
    </div></div>
    <footer>国服核心阵容　·　不含完整站位　·　装备参考国服常见出装与角色定位，可自由改选　·　图源 CommunityDragon · Riot Games　·　非 Riot 官方产品</footer>`;
  const rail=root.querySelector(".rail"), marker=rail.querySelector(".current");
  if(marker)rail.scrollLeft=marker.offsetLeft-rail.offsetLeft-rail.clientWidth/2;
}
function popup(content){
  editor.innerHTML=content;
  if(!editor.open)editor.showModal();
}
function library(){
  const {patch,window:period,total,source,limits,volume}=catalog.meta;
  function entry(t,i){
    return `<div class="recipe listing"><div><strong>${t.meta?i+1+". ":""}${escapeText(t.name)}</strong>
      ${stats(t)}${lineup(t)}
      ${t.meta?`<small>主 C · ${t.units[0]}　${t.level} 级找牌　${t.meta.gear[0].join(" / ")}</small>`:""}
      <small>${t.units.join(" / ")}</small></div>
      <div class="tools">${t.meta?`<a href="${escapeText(t.meta.url)}" target="_blank" rel="noopener noreferrer">来源 ↗</a>`:""}
      ${btn(t.meta?"复制":"编辑","edit",t.id)}${btn("选择","focus",t.id)}</div></div>`;
  }
  popup(`<header><h2>${patch} 强势榜 · ${templates.length} / ${total} 套入选</h2>${btn("关闭","close")}</header>
    <p><a href="${source}" target="_blank" rel="noopener noreferrer">Hexdata 国服排位 ↗</a> · ${period} · ${volume}</p>
    <small>展示各阵容详情页列出的核心棋子。主 C 来自平台，前排和找牌等级为训练建议。</small>
    <details><summary>评分规则 · 出场率 ≥ ${limits.pick}%，强度 ≥ ${limits.index}</summary>
      <p>八人局平均强度为 100。强度 = 100 × (60% × 前四率 / 50% + 40% × 登顶率 / 12.5%)。</p>
      <small>还需前四率 ≥ ${limits.top}%，登顶率 ≥ ${limits.win}%。登顶也计入前四。成型阵容统计受成型难度影响，无法直接预测开局胜率。</small>
    </details>
    <p>按版本强度排序。选择后锁定路线，复制可另存为自建队伍。</p>
    <div class="qualified">${templates.map(entry).join("")}</div>
    ${custom.length?`<h3>自建队伍 · 仅手动选择</h3>${custom.map(entry).join("")}`:""}`);
}
function editTeam(){
  popup(`<header><h2>编辑队伍</h2>${btn("关闭","close")}</header>
    <div class="wrap"><input id="title" maxlength="24" placeholder="队伍名" value="${escapeText(draft.name)}"><select id="level">${[5,6,7,8,9,10].map(n=>`<option ${draft.level===n?"selected":""} value="${n}">${n} 级找牌</option>`).join("")}</select></div>
    <p>核心成员 · ${draft.units.length}/10　点击姓名移除，指定主 C 和前排决定装备方向。</p>
    <div class="wrap">${draft.units.map((n,i)=>`<div class="member">${portrait(n)}${btn((i===0?"主 C · ":i===1?"前排 · ":"")+n+" ×","remove",n)}${i!==0?btn("主 C","lead",n,"link"):""}${i!==1&&draft.units.length>1?btn("前排","tank",n,"link"):""}</div>`).join("")}</div>
    <header><input id="search" placeholder="搜索英雄或羁绊"><small>费用 / 英雄 / 羁绊</small></header>
    <div id="roster"></div><header>${draft.id?btn("删除队伍","delete",draft.id):"<small>至少选择两位英雄</small>"}${btn("保存并锁定","save","","mint",draft.units.length<2)}</header>`);
  const filter=()=>{
    const q=editor.querySelector("#search").value.trim();
    editor.querySelector("#roster").innerHTML=Object.keys(heroes).filter(n=>(n+heroes[n].traits).includes(q)).map(n=>btn(portrait(n)+"<span>"+cost(n)+n+"<small>"+heroes[n].traits+"</small></span>","add",n,"hero",draft.units.includes(n)||draft.units.length>=10)).join("");
  };
  filter(); editor.querySelector("#search").oninput=filter;
  editor.querySelector("#title").oninput=e=>draft.name=e.target.value;
  editor.querySelector("#level").onchange=e=>draft.level=Number(e.target.value);
}
function scenarios(){
  popup(`<header><h2>选择训练开局</h2>${btn("取消","close")}</header><p>从 1-2 开始，自己的队伍会保留。</p>
    ${lab.starts.map(([title,units],i)=>btn(title+"<small>"+units+"</small>","scenario",i,"row")).join("")}`);
}
document.addEventListener("click",ev=>{
  const b=ev.target.closest("button[data-act]");
  if(!b||b.disabled)return;
  const {act:a,val:v}=b.dataset;
  if(a==="atlas")return gallery(v);
  if(a==="enlarge")return enlarge(v);
  if(a==="library")return library();
  if(a==="close")return editor.close();
  if(a==="restart")return scenarios();
  if(a==="scenario"){editor.close();change(lab.start(+v,0));return}
  if(a==="offers")return editOffers();
  if(a==="shortlist")return shortlist();
  if(a==="poolStage")return showPool(v);
  if(a==="pick")return change(lab.choose(s,v));
  if(a==="craft")return change(lab.craft(s,v));
  if(a==="undo"){s=historyStack.pop();save();render();return}
  if(a==="next"){change(stages[s.index]?lab.advance(s):lab.start(s.scenario,0));window.scrollTo(0,0);return}
  if(a==="focus"){editor.close();change({...s,focus:v});return}
  if(a==="new"||a==="edit"){
    draft=a==="new"?{name:"",level:8,units:[]}:structuredClone(teams().find(t=>t.id===v));
    if(draft.id?.startsWith("t")){delete draft.id; delete draft.meta; draft.name+=" · 自建"}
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
render();
