// An independently entered position has no simulated opponents or new shop.
// Defaults only affect advice after the player explicitly applies the form.
const hexContext=(()=>{
  const defaults={
    "2-1":{level:3,gold:10,hp:100},
    "3-2":{level:6,gold:30,hp:75},
    "4-2":{level:7,gold:40,hp:55}
  };
  const indexOf=id=>rounds.stages.findIndex(r=>r.id===id);
  function create(round="2-1"){
    if(!Object.hasOwn(defaults,round))throw Error("请选择强化轮次");
    const {starter,...empty}=rounds.randomStart();
    return {...empty,index:indexOf(round),...defaults[round],openingGold:defaults[round].gold,
      held:[],owned:{},outside:{},ratingsOnly:true};
  }
  const before=s=>Object.keys(defaults).map(indexOf).filter(i=>i<s.index);
  function eligibleBefore(s,index){
    const picks=Object.fromEntries(Object.entries(s.picks).filter(([i])=>Number(i)<index));
    return rounds.eligible({index,picks});
  }
  function conflict(s){
    for(const i of before(s)){
      if(s.picks[i]&&!eligibleBefore(s,i).includes(s.picks[i]))
        return rounds.stages[i].id+" 的强化和更早的选择冲突，请重新选择。";
    }
    const legal=new Set(rounds.eligible(s));
    const seen=[...(s.offers[s.index]||[]),...Object.values(s.skipped||{}),
      ...rounds.refreshHistory(s).flatMap(r=>[r.from,r.to])];
    const bad=seen.find(n=>n&&!legal.has(n));
    return bad?"此前强化与本轮出现过的「"+bad+"」冲突，请核对已选强化。":"";
  }
  function edit(original,onApply,onCancel){
    const first=rounds.stages[original.index].id;
    const drafts=new Map([[first,structuredClone(original)]]);
    const el=q=>editor.querySelector(q);
    const esc=escapeText;
    const pressed=v=>`aria-pressed="${v}"`;
    const label=(text,n)=>text+" · "+(n||"选填");
    function draw(id){
      if(!drafts.has(id))drafts.set(id,create(id));
      const s=drafts.get(id);
      const prior=before(s);
      const field=(k,title,min,max)=>`<label>${title}<input name="${k}" type="number"
        inputmode="numeric" min="${min}" max="${max}" required value="${s[k]}"></label>`;
      popup(`<form class="hc" autocomplete="off" novalidate>
        <header><h2>录入选强化前的局面</h2><button type="button" class="hc-cancel">取消</button></header>
        <div class="hc-stages" aria-label="强化轮次">${Object.keys(defaults).map(r=>
          `<button type="button" data-round="${r}" ${pressed(r===id)}>${r}</button>`).join("")}</div>
        <small>${id!==first?"应用新轮次会重设候选和刷新记录。切回 "+first+" 可保留原题。":
          "只填已有资源，可略过不确定的持牌和装备。应用后按下列数值评估。"}</small>
        <div class="hc-stats">${field("level","等级",1,10)}${field("gold","金币",0,9999)}${field("hp","血量",1,100)}</div>
        ${prior.length?`<details class="hc-prior"><summary>此前已选强化</summary>
          <small>只记录已选效果。已到账的金币、棋子和装备请直接计入本页。</small>
          <div class="hc-picks">${prior.map(i=>`<div data-pick="${i}"><strong>${rounds.stages[i].id}</strong>
            <input type="search" aria-label="搜索 ${rounds.stages[i].id} 强化" placeholder="搜索名称或类型">
            <select aria-label="${rounds.stages[i].id} 已选强化"></select></div>`).join("")}</div></details>`:""}
        <details class="hc-hand"><summary>棋子与场外持牌</summary>
          <small>二星计 3 张，三星计 9 张。场外填其他玩家合计持有的张数。</small>
          <div class="hc-counts"></div>
          <input type="search" aria-label="搜索棋子" placeholder="搜索棋子或羁绊，点头像加一张">
          <div class="hc-grid"></div></details>
        <details class="hc-items"><summary>散件、成装与纹章</summary>
          <small>点下方装备添加，点已选装备移除一件。已合成的装备无需再填散件。</small>
          <div class="hc-equipped"></div>
          <input type="search" aria-label="搜索装备" placeholder="搜索装备名称">
          <div class="hc-grid"></div></details>
        <div class="hc-submit"><small role="alert"></small><button type="submit" class="mint">应用局面</button></div>
      </form>`);
      const form=el(".hc");
      const alert=el(".hc-submit small");
      el(".hc-cancel").onclick=()=>onCancel();
      for(const b of form.querySelectorAll("[data-round]")){
        b.onclick=()=>{if(b.dataset.round!==id)draw(b.dataset.round)};
      }
      for(const k of ["level","gold","hp"]){
        const input=form.elements[k];
        input.oninput=()=>{s[k]=input.valueAsNumber};
      }
      if(prior.length){
        const rows=[...form.querySelectorAll("[data-pick]")];
        function showPrevious(){
          el(".hc-prior summary").textContent=label("此前已选强化",Object.values(s.picks).join("、"));
          for(const row of rows){
            const i=Number(row.dataset.pick),q=row.querySelector("input").value.trim().toLowerCase();
            const names=eligibleBefore(s,i).filter(n=>n===s.picks[i]||(n+lab.augments[n].tag).toLowerCase().includes(q));
            const select=row.querySelector("select");
            if(s.picks[i]&&!names.includes(s.picks[i]))names.unshift(s.picks[i]);
            const options=names.map(n=>`<option value="${esc(n)}">${esc(n)} · ${lab.augments[n].rarity}</option>`).join("");
            select.innerHTML=`<option value="">${!q?"不确定":names.length?"选择匹配项 · "+names.length:"未找到匹配项"}</option>`+options;
            select.value=s.picks[i]||"";
          }
          alert.textContent=conflict(s);
        }
        for(const row of rows){
          const i=Number(row.dataset.pick);
          const search=row.querySelector("input");
          search.oninput=showPrevious;
          search.onkeydown=e=>{
            if(e.key!=="Enter"||e.isComposing)return;
            e.preventDefault();
            const select=row.querySelector("select");
            if(select.options.length===2){
              select.selectedIndex=1;
              select.onchange({target:select});
            }else select.focus();
          };
          row.querySelector("select").onchange=e=>{
            if(e.target.value)s.picks[i]=e.target.value;
            else delete s.picks[i];
            row.querySelector("input").value="";
            showPrevious();
          };
        }
        showPrevious();
      }
      // One row can represent both a unit on our bench and copies seen outside.
      const roster=el(".hc-counts");
      const hand=new Set([...s.held,...Object.keys(s.outside||{})]);
      function updateHand(){
        s.owned={};s.outside={};
        for(const row of roster.children){
          const n=row.dataset.name,own=row.querySelector("[name=own]"),other=row.querySelector("[name=other]");
          const a=own.valueAsNumber,b=other.valueAsNumber;
          if(a>0)s.owned[n]=a;
          if(b>0)s.outside[n]=b;
          other.setCustomValidity(a+b>rounds.copies(n)?n+"场内外最多共 "+rounds.copies(n)+" 张":"");
        }
        s.held=Object.keys(s.owned);
        const n=Object.values(s.owned).reduce((a,b)=>a+b,0),m=Object.values(s.outside).reduce((a,b)=>a+b,0);
        el(".hc-hand summary").textContent=label("棋子与场外持牌",n||m?`我方 ${n} 张，场外 ${m} 张`:"");
      }
      function showHand(){
        roster.innerHTML=[...hand].map(n=>`<div data-name="${esc(n)}">
          <span>${portrait(n)}${esc(n)}</span>
          <label>我方<input name="own" type="number" inputmode="numeric" min="0" max="9" required value="${s.owned[n]||0}"></label>
          <label>场外<input name="other" type="number" inputmode="numeric" min="0" max="${rounds.copies(n)}" required value="${s.outside?.[n]||0}"></label>
          <button type="button" aria-label="移除${esc(n)}">×</button></div>`).join("");
        for(const row of roster.children){
          row.querySelector("button").onclick=()=>{hand.delete(row.dataset.name);row.remove();updateHand()};
        }
        updateHand();
      }
      roster.oninput=updateHand;
      showHand();
      function picker(selector,names,terms,icon,add){
        const input=el(selector+" input[type=search]"),grid=el(selector+" .hc-grid");
        function filter(){
          const q=input.value.trim().toLowerCase();
          const found=names.filter(n=>(n+terms(n)).toLowerCase().includes(q));
          grid.innerHTML=found.map(n=>`<button type="button" data-add="${esc(n)}">${icon(n)}${esc(n)}</button>`).join("")||
            "<small>未找到匹配项</small>";
        }
        grid.onclick=e=>{
          const b=e.target.closest("[data-add]");
          if(b)add(b.dataset.add);
        };
        input.oninput=filter;
        input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();grid.querySelector("button")?.click()}};
        filter();
      }
      picker(".hc-hand",Object.keys(catalog.heroes),n=>catalog.heroes[n].traits,portrait,n=>{
        if((s.owned[n]||0)>=9){alert.textContent=n+"已达 9 张";return}
        alert.textContent="";
        hand.add(n);
        s.owned[n]=(s.owned[n]||0)+1;
        showHand();
        roster.scrollTop=roster.scrollHeight;
      });
      function showGear(){
        const all=[...s.bag,...s.made];
        const out=el(".hc-equipped");
        out.innerHTML=[...new Set(all)].map(n=>`<button type="button" data-remove="${esc(n)}" aria-label="移除一件${esc(n)}">
          ${itemIcon(n)} ×${all.filter(i=>i===n).length} −</button>`).join("");
        el(".hc-items summary").textContent=label("散件、成装与纹章",all.length?all.length+" 件":"");
      }
      function bagFor(n){return rounds.parts.includes(n)?s.bag:s.made}
      el(".hc-equipped").onclick=e=>{
        const n=e.target.closest("[data-remove]")?.dataset.remove;
        if(n){const list=bagFor(n);list.splice(list.indexOf(n),1);showGear()}
      };
      const gear=[...rounds.parts,...Object.keys(catalog.items).filter(n=>["成装","光明","纹章"].includes(catalog.items[n].kind))];
      picker(".hc-items",gear,n=>catalog.items[n].kind,itemIcon,n=>{bagFor(n).push(n);showGear()});
      showGear();
      form.onsubmit=e=>{
        e.preventDefault();
        const invalid=form.querySelector("input:invalid");
        if(invalid){
          const group=invalid.closest("details");
          if(group)group.open=true;
          invalid.reportValidity();return;
        }
        alert.textContent=conflict(s);
        if(alert.textContent)return;
        onApply({...s,ratingsOnly:false,openingGold:s.gold});
      };
    }
    draw(first);
  }
  return {create,edit};
})();
