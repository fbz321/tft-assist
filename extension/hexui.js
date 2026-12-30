// Independent, manually entered positions never mutate the simulated lobby.
const hexUI=(()=>{
  const key="tft-assist-hex-1",stages=["2-1","3-2","4-2"];
  const round=b=>rounds.stages[b.index].id;
  const esc=x=>escapeText(x);
  const icon=n=>sigil(byName.get(n));
  const label=i=>["左","中","右"][i]+"格";
  const tier=n=>lab.augments[n].rarity;
  const pct=p=>probability(p>1-1e-10?1:p<1e-10?0:p);
  const points=v=>Number(v.toFixed(2));
  let page,stack=[],protect=true,mainProtect=true;
  const blank=id=>({board:hexContext.create(id),picked:""});
  function load(){
    if(page)return;
    try{
      const saved=JSON.parse(localStorage.getItem(key));
      if(saved&&stages.includes(round(saved.page.board))){
        page=saved.page;stack=saved.stack;protect=saved.protect!==false;
      }
    }catch{}
    page??=blank("2-1");
  }
  function save(){
    try{localStorage.setItem(key,JSON.stringify({page,stack,protect}))}catch{}
  }
  function go(next){
    stack=[...stack.slice(-15),page];page=next;save();open();
  }
  const mode=(p,quick)=>`<div class="hx-mode" aria-label="刷新策略">${[true,false].map(v=>
    `<button data-act="hex-mode" data-val="${quick?"quick":"main"}" aria-pressed="${p.protect===v}" ${v===p.protect?"disabled":""}>${v?"保住首选":"按期望"}</button>`).join("")}</div>`;
  function history(trace){
    return trace.length?`<div class="hx-trace">${trace.map(e=>
      `<span>${label(e.slot)}　${e.from?esc(e.from):"原项未知"} → <b>${esc(e.to)}</b></span>`).join("")}</div>`:"";
  }
  function banner(p,quick=false){
    const best=p.cards[p.best],target=p.cards[p.next],opt=p.options[p.next];
    const risk=opt?.worse>0,replaceBest=p.next===p.best;
    const ties=p.cards.filter(c=>c.score===p.base);
    const direct=ties.length>1?"并列首选 · "+ties.map(c=>c.name).join(" / "):"直接选「"+best.name+"」";
    const title=!target?direct:replaceBest?(risk?"可冒险刷":"可刷新")+label(p.next)+"「"+target.name+"」":
      "先刷"+label(p.next)+"，留「"+best.name+"」";
    const alternative=p.options[p.best];
    const hint=!p.free.length?"没有可用刷新，按当前三项选择。":
      !target?(alternative&&p.pool.some(x=>x.score>p.base)?
        "只剩首选能刷，换掉后有 "+pct(alternative.worse)+" 的概率变差。":
        "继续刷新无法提高预期得分。"):
      replaceBest?"换掉首选，剩下两项最高 "+opt.backup+" 分。这次有 "+pct(opt.worse)+" 的概率变差。":
      "换掉「"+target.name+"」，另两项保留。下一刷有 "+pct(opt.better)+" 的概率超过当前首选。";
    const details=p.free.length?`<details class="hx-math"><summary>查看刷新收益及候选池 · ${p.pool.length} 项</summary>
      <div class="hx-table"><div><small>单独刷一格</small><small>变好</small><small>变差</small><small>预期最高分</small></div>
      ${p.options.map((o,i)=>o?`<div><span>${label(i)} · ${esc(p.cards[i].name)}</span><span>${pct(o.better)}</span><span>${pct(o.worse)}</span><span>${points(o.expected)}</span></div>`:"").join("")}</div>
      <small>单刷时保留另外两项，比较刷新后最高分与当前 ${p.base} 分。按建议逐格决定，最后的预期最高分为 ${points(p.expected)}，变好 ${pct(p.better)}，变差 ${pct(p.worse)}。</small>
      <small>保住首选会留下至少一项不低于当前最高分的选择。按期望允许冒险刷掉首选，并在预期分数不再提高时停止。</small>
      <div class="hx-pool">${p.pool.map(c=>`<span title="${esc(c.reasons.join(" · "))}">${icon(c.name)}${esc(c.name)} <b>${c.score}</b></span>`).join("")}</div>
      <small>只按已收录的同级可选项等概率、不放回估算。以刷新前的局面为准，实际出现权重未知。分数表示适配度，不能解读为胜率。</small></details>`:"";
    return `<div class="hx-advice${risk?" hx-warn":""}" aria-live="polite">
      <div class="hx-main"><div><small>本轮建议　·　剩余 ${p.free.length} 格可刷</small>
      <strong>${esc(title)}</strong><small>${hint}</small></div>${p.free.length?mode(p,quick):""}</div>
      ${history(p.history)}
      ${p.history.some(e=>!e.from)?'<small>未录入的原项无法从候选池扣除，刷新概率为近似值。</small>':""}${details}</div>`;
  }
  function controls(p,i,quick=false){
    const o=p.options[i],hot=p.next===i;
    if(!o)return `<div class="hx-used">${p.history.some(e=>e.slot===i)?"已刷新 · 仍可选取":"无候选可刷"}</div>`;
    const manual=btn("录入刷新结果",quick?"hex-record":"hex-enter",i,"hx-record"+(hot&&quick?" hx-hot":""));
    const random=btn("↻ 模拟刷新",quick?"hex-random":"reroll",i,"reroll"+(hot&&!quick?" hx-hot":""));
    return `<div class="hx-buttons">${quick?manual+random:random+manual}</div>`;
  }
  function header(title="海克斯助手"){
    return `<header><h2>${title}</h2><div class="tools">
      ${btn("↶ 撤销","hex-undo","","link",!stack.length)}${btn("关闭","close")}</div></header>`;
  }
  function context(b){
    const prior=Object.values(b.picks);
    const summary=b.ratingsOnly?"按轮次评级比较":b.level+" 级 · "+b.gold+" 金 · "+b.hp+" 血 · "+b.held.length+" 种棋子 · "+(b.bag.length+b.made.length)+" 件装备";
    return `<div class="hx-context"><div><b>${round(b)}</b>　${summary}
      ${prior.length?`<small>已选　${prior.map(esc).join("、")}</small>`:""}</div>
      ${btn(b.ratingsOnly?"补充局面":"编辑局面","hex-context","","link")}</div>`;
  }
  function open(){
    load();
    const {board:b,picked}=page;
    const names=lab.offers(b);
    if(!names.length)return enter();
    const p=hexPlan.analyze(b,protect);
    const next=stages[stages.indexOf(round(b))+1];
    const recorded=`<div class="hx-advice"><div class="hx-main"><div><small>${round(b)} · 本轮已记录</small>
      <strong>已选「${esc(picked)}」</strong><small>仅保留选择记录，后续局面由你填写。</small></div>
      ${next?btn("继续到 "+next,"hex-forward",next,"mint"):btn("重新开始","hex-reset","","mint")}</div>${history(p.history)}</div>`;
    popup(`<div class="hx">${header()}${picked?"":context(b)}
      ${picked?recorded:banner(p,true)}
      <div class="hx-cards">${p.cards.map((c,i)=>{
        const a=lab.augments[c.name],best=i===p.best;
        const tied=c.score===p.base&&p.cards.some((x,j)=>j!==i&&x.score===p.base);
        const tag=picked?(c.name===picked?"已选":""):p.next===i?"建议先刷":tied?"并列首选":best?"当前首选":"";
        return `<article class="hx-card ${(picked?c.name===picked:c.score===p.base)?"hx-best":""}">
          <div class="hx-rank"><span>${label(i)}　${tag}</span><b>${c.score} 分</b></div>
          <div class="hx-name">${icon(c.name)}<div><strong>${esc(c.name)}</strong><small>${a.rarity} · ${a.stage[round(b)]} 级 · ${a.tag}</small></div></div>
          <p>${esc(a.desc)}</p><div class="hx-reasons">${c.reasons.map(t=>`<small>${esc(t)}</small>`).join("")}</div>
          ${picked?"":btn("选定"+label(i),"hex-pick",i,c.score===p.base&&i!==p.next?"mint":"")+controls(p,i,true)}</article>`;
      }).join("")}</div>
      <div class="hx-foot"><small>S19 · 19.2b　适配分用于比较，刷新概率为收录池内估算。</small>
        <div class="tools">${p.history.length||picked?"":btn("修改三项","hex-edit","","link")}${btn("换一组","hex-clear","","link")}${btn("新一局","hex-reset","","link")}</div></div>
      <details class="hx-about"><summary>评分和数据来源</summary>
        <small>以 <a href="${catalog.guide.roundSource}" target="_blank" rel="noreferrer">TFT Desk</a> 的本轮评级为基础，参考 <a href="${catalog.guide.source}" target="_blank" rel="noreferrer">MetaBot</a> 赛季收录和国服阵容库。S / A / B / C 基础分依次为 88 / 75 / 59 / 35。已选强化会影响互斥和联动。补充局面后，再根据血量、预算、持牌、装备和场外占牌调整。</small>
        <small>仅支持分轮评级库内的 ${Object.keys(lab.augments).length} 项。每个位置每轮可刷新一次，录入或模拟都会用掉该格机会，不消耗商店刷新。关闭助手可回到模拟局。</small></details>
      </div>`);
  }
  function enter(){
    const b=page.board;
    picker({b,quick:true,apply:(names,old=[])=>{
      const board=lab.setOffers(b,names);
      // A position can be entered after a reroll. Record its outcome directly
      // without inventing a discarded name or sampling a replacement.
      const seen=old.flatMap((x,slot)=>x?[{slot,from:x==="?"?"":x,to:names[slot]}]:[]);
      if(seen.length)board.refreshes=seen;
      go({board,picked:""});
    }});
  }
  // All three input paths use the same picker. Recording a single refresh
  // must pass the same checks as a simulated random roll.
  function picker({b,quick=false,slot,apply}){
    const single=slot!==undefined;
    const names=lab.offers(b),id=round(b);
    const original=names.length>0,initial=quick&&!single&&!original;
    const available=single?rounds.refreshPool(b):lab.available(b);
    const valid=n=>available.includes(n)?n:"";
    const choices=original?names.slice():page?.draft?.choices.map(valid)||["","",""];
    const old=initial&&page.draft?page.draft.old.map(n=>n==="?"?n:valid(n)):["","",""];
    const first=choices.find(Boolean)||old.find(n=>n&&n!=="?");
    let active=slot??Math.max(0,choices.indexOf(""));
    function remember(){
      if(initial){page={...page,draft:{choices:choices.slice(),old:old.slice()}};save()}
    }
    const back=quick&&(single||original);
    const title=single?"录入"+label(slot)+"刷新结果":id+" · 调整三选一";
    popup(`<div class="hx hx-input">
      ${quick&&!single&&!original?header():`<header><h2>${title}</h2>${btn("取消",back?"hex-open":"close")}</header>`}
      ${quick&&!single&&!original?`<div class="hx-rounds">${stages.map(r=>btn(r,"hex-stage",r,id===r?"active":"",id===r)).join("")}</div>`:""}
      ${quick&&!single?context(b):""}
      ${single?`<p>将「${esc(names[slot])}」换为刷出的强化。其他两格保持不变。</p>`:
        `<small>按从左到右的顺序录入三项，可点格子修改。首项会锁定稀有度。</small>`}
      <div class="slots"></div>
      ${initial?`<details class="hx-prior"><summary>已刷过部分格子？</summary>
        <small>上方选当前看到的三项。下方可指定此前刷掉的强化，记不清时选「已刷，原项未知」。</small>
        <div>${old.map((_,i)=>`<label>${label(i)}<select aria-label="${label(i)}已刷状态"></select></label>`).join("")}</div>
        </details>`:""}
      <div class="hx-filter">${single?"":`<select id="rarity" aria-label="稀有度">
        ${["全部","白银","黄金","棱彩"].map(t=>`<option ${(first?tier(first):"全部")===t?"selected":""}>${t}</option>`).join("")}</select>`}
        <input type="search" id="augSearch" autocomplete="off" aria-label="搜索海克斯" placeholder="搜索名称、效果或方向">
        <label><input id="onlyHigh" type="checkbox"> 只看 S / A</label></div>
      <div class="choicegrid"></div>
      <div class="hx-foot"><small id="found" role="status"></small>
        ${single?"":`<div class="tools">${quick?btn("随机练习","hex-sample","","link"):""}<button id="applyPicks" class="mint">查看建议</button></div>`}</div></div>`);
    const el=q=>editor.querySelector(q);
    const rarity=el("#rarity"),search=el("#augSearch");
    const clean=t=>t.normalize("NFKC").toLowerCase().replace(/[\s·，。、！!]/g,"");

    function redraw(){
      el(".slots").innerHTML=choices.map((n,i)=>`<button class="${active===i?"currentSlot":""}" ${single?"disabled":""}>
        ${n?icon(n):""}<span>${label(i)} · ${esc(n||"待录入")}</span></button>`).join("");
      el(".slots").querySelectorAll("button").forEach((button,i)=>button.onclick=()=>{active=i;redraw();search.focus()});
      const q=clean(search.value),selected=rarity?.value;
      if(initial){
        const used=old.filter(Boolean).length;
        el(".hx-prior summary").textContent=used?"已标记 "+used+" 格刷过 · 修改记录":"已刷过部分格子？";
        el(".hx-prior").querySelectorAll("select").forEach((menu,i)=>{
          const previous=available.filter(n=>selected!=="全部"&&tier(n)===selected&&!choices.includes(n)&&
            (!old.includes(n)||old[i]===n));
          menu.innerHTML='<option value="">未刷新</option><option value="?">已刷，原项未知</option>'+
            previous.map(n=>`<option value="${esc(n)}">刷掉了 · ${esc(n)}</option>`).join("");
          menu.value=old[i];
          menu.onchange=()=>{old[i]=menu.value;remember();redraw()};
        });
      }
      const matches=available.filter(n=>{
        const a=lab.augments[n];
        return (!selected||selected==="全部"||tier(n)===selected)&&(!el("#onlyHigh").checked||"SA".includes(a.stage[id]))&&
          clean(n+a.tag+a.desc).includes(q);
      });
      const priority=n=>clean(n)===q?-20:clean(n).startsWith(q)?-10:0;
      const rating=n=>"SABCD".indexOf(lab.augments[n].stage[id]);
      matches.sort((a,b)=>priority(a)-priority(b)||rating(a)-rating(b));
      el(".choicegrid").innerHTML=matches.map(n=>`<button title="${esc(lab.augments[n].desc)}" data-name="${esc(n)}" ${choices.includes(n)||old.includes(n)?"disabled":""}>
          ${icon(n)}<span>${esc(n)}<small>${lab.augments[n].stage[id]} 级 · ${tier(n)} · ${lab.augments[n].tag}</small></span></button>`).join("")||
        '<small class="hx-empty">没有匹配项。请核对轮次、稀有度和筛选条件。已选、互斥或本轮刷过的选项不可重复录入。</small>';
      el(".choicegrid").scrollTop=0;
      for(const button of el(".choicegrid").querySelectorAll("button")){
        button.onclick=()=>{
          const n=button.dataset.name;
          if(single)return apply(n);
          choices[active]=n;rarity.value=tier(n);remember();
          active=choices.includes("")?choices.indexOf(""):(active+1)%3;
          search.value="";redraw();
          if(choices.includes(""))search.focus({preventScroll:true});
          else el("#applyPicks").focus({preventScroll:true});
        };
      }
      el("#found").textContent=matches.length+" 项匹配 · "+(single?"仅列本轮未出现的同级强化":"分轮评级库共 "+Object.keys(lab.augments).length+" 项");
      if(!single)el("#applyPicks").disabled=choices.includes("");
    }
    search.oninput=el("#onlyHigh").onchange=redraw;
    search.onkeydown=e=>{
      if(e.key==="Enter"&&!e.isComposing){e.preventDefault();el(".choicegrid button:not(:disabled)")?.click()}
    };
    if(!single){
      rarity.onchange=()=>{choices.fill("");old.fill("");remember();active=0;search.value="";redraw()};
      el("#applyPicks").onclick=()=>apply(choices,old);
      if(quick)el('[data-act="hex-sample"]').onclick=()=>{
        const t=rarity.value==="全部"?"黄金":rarity.value;
        const pool=available.filter(n=>tier(n)===t);
        apply([0,1,2].map(()=>pool.splice(Math.floor(Math.random()*pool.length),1)[0]));
      };
    }
    redraw();
  }
  function simulator(slot){
    const b=s;
    picker({b,slot,apply:value=>{
      const next=slot===undefined?lab.setOffers(b,value):rounds.reroll(b,slot,value);
      editor.close();change(next);
    }});
  }
  function handle(a,v){
    if(a==="hex-enter")return simulator(+v);
    if(a==="hex-mode"&&v==="main"){mainProtect=!mainProtect;render();return}
    load();
    const b=page.board;
    if(a==="hex-open")return open();
    if(a==="hex-stage"){
      const next=blank(v);
      next.board.picks=Object.fromEntries(Object.entries(b.picks).filter(([i])=>+i<next.board.index));
      return go(next);
    }
    if(a==="hex-reset")return go(blank("2-1"));
    if(a==="hex-clear"){
      const {refreshes,skipped,...base}=b;
      return go({board:{...base,offers:{},actions:[]},picked:""});
    }
    if(a==="hex-undo"&&stack.length){page=stack.pop();save();return open()}
    if(a==="hex-context"){
      // Recheck half-entered choices and known discards if the player changes
      // an earlier augment. Keep unfinished inputs out of the round state.
      const draft=page.draft;
      const check=draft?{...b,offers:{[b.index]:[...draft.choices,...draft.old.filter(n=>n!=="?")]}}:b;
      return hexContext.edit(check,board=>{
        if(draft&&board.index===b.index)board.offers={};
        go({board,picked:"",draft:board.index===b.index?draft:undefined});
      },open);
    }
    if(a==="hex-edit")return enter();
    if(a==="hex-random")return go({board:rounds.reroll(b,+v),picked:""});
    if(a==="hex-record")return picker({b,quick:true,slot:+v,
      apply:n=>go({board:rounds.reroll(b,+v,n),picked:""})});
    if(a==="hex-mode"){protect=!protect;save();return open()}
    if(a==="hex-pick")return go({...page,picked:lab.offers(b)[+v]});
    if(a==="hex-forward"){
      const next=blank(v);
      next.board.picks={...b.picks,[b.index]:page.picked};
      return go(next);
    }
  }
  return {open,handle,banner,history,controls,simulator,plan:b=>hexPlan.analyze(b,mainProtect)};
})();
