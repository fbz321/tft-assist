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
      ${btn("评级库","hex-grades","quick","link")}${btn("↶ 撤销","hex-undo","","link",!stack.length)}${btn("关闭","close")}</div></header>`;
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
          <div class="hx-name">${icon(c.name)}<div><strong>${esc(c.name)}</strong><small>${a.rarity} · ${a.stage[round(b)]} 级${a.desk[round(b)]?"":"（推算）"} · ${a.tag}</small></div></div>
          <p>${esc(a.desc)}</p><div class="hx-reasons">${c.reasons.map(t=>`<small>${esc(t)}</small>`).join("")}</div>
          <details class="hg-reason"><summary>评级依据 · 基础 ${a.scores[round(b)]} 分</summary>${hexGrades.breakdown(a)}
            ${c.factors.map(f=>`<small>${f.delta>0?"+":""}${f.delta}　${esc(f.text)}</small>`).join("")}
            ${c.factors.length?`<small>合计 ${c.score} 分 · 范围 0 至 100</small>`:""}</details>
          ${picked?"":btn("选定"+label(i),"hex-pick",i,c.score===p.base&&i!==p.next?"mint":"")+controls(p,i,true)}</article>`;
      }).join("")}</div>
      <div class="hx-foot"><small>S19 · 19.2b　适配分用于比较，刷新概率为收录池内估算。</small>
        <div class="tools">${p.history.length||picked?"":btn("修改三项","hex-edit","","link")}${btn("换一组","hex-clear","","link")}${btn("新一局","hex-reset","","link")}</div></div>
      ${hexGrades.method()}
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
          clean(n+a.tag+a.desc+(a.traits||[]).join("")).includes(q);
      });
      const exact=q&&catalog.augments.find(x=>clean(x.name)===q);
      const known=exact&&lab.augments[exact.name];
      const unavailable=exact?.inactive||(known&&!known.stage[id]?"「"+exact.name+"」只在 "+known.rounds.join("、")+" 可选。":"");
      const priority=n=>clean(n)===q?-20:clean(n).startsWith(q)?-10:0;
      const rating=n=>"SABCD".indexOf(lab.augments[n].stage[id]);
      matches.sort((a,b)=>priority(a)-priority(b)||rating(a)-rating(b)||lab.augments[b].scores[id]-lab.augments[a].scores[id]);
      el(".choicegrid").innerHTML=matches.map(n=>`<button title="${esc(lab.augments[n].desc)}" data-name="${esc(n)}" ${choices.includes(n)||old.includes(n)?"disabled":""}>
          ${icon(n)}<span>${esc(n)}<small>${lab.augments[n].stage[id]} 级${lab.augments[n].desk[id]?"":"（推算）"} · ${tier(n)} · ${lab.augments[n].tag}</small></span></button>`).join("")||
        `<small class="hx-empty">${esc(unavailable||"没有匹配项。请核对轮次、稀有度和筛选条件。已选、互斥或本轮刷过的选项不可重复录入。")}</small>`;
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
      el("#found").textContent=matches.length+" 项匹配 · "+(single?"仅列本轮未出现的同级强化":id+" 可选 "+available.length+" 项，库内共 "+catalog.guide.total+" 项");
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
    if(a==="hex-grades")return hexGrades.open(v==="quick");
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

// Compare rounds without changing the active entry, its history or RNG.
const hexGrades=(()=>{
  const stages=["2-1","3-2","4-2"],{sources,pool}=catalog.guide;
  const esc=t=>escapeText(t);
  const link=(name,url)=>`<a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(name)}</a>`;
  function method(){
    return `<details class="hx-about"><summary>评分和数据来源 · 19.2b</summary>
      <small>轮次取自 ${link("Tactics.tools","https://tactics.tools/zh/info/augments")}，互斥参考 ${link("LoLCHESS","https://lolchess.gg/augments/set19?hl=en")} 与 ${link("TFTIQ","https://www.tftiq.com/en/tables/exclusive-augments")}。只列出普通模式可选项。</small>
      <small>${link("TFT Desk",catalog.guide.roundSource)} 本轮占 70%，综合榜中位分占 30%，修正最多 10 分。S / A / B / C / D 对应 88 / 75 / 59 / 35 / 22 分。合成后取最近档，同距取低档。缺少可靠轮次分时只用综合榜，标为「推算」。</small>
      <small>综合榜来源　${Object.values(sources).map(x=>link(...x)).join(" · ")}。AlphaSim 仅使用战斗和英雄模拟评级。各站口径不同，分数用于比较，不代表胜率。</small>
      <small>单项参考按本轮同阶其他选项等概率计算，未验证的专属条件先扣 6 分。若其他项平均分更高，标「优先刷」。录入三项后，以保留选项、剩余刷新、已选互斥及实际局面重算。</small></details>`;
  }
  function breakdown(a){
    const grades=Object.entries(sources).filter(([key])=>a.platforms[key]);
    const spread=grades.map(([key])=>"SABCD".indexOf(a.platforms[key]));
    return `<div class="hg-proof">
      <small>分轮基础分　${a.rounds.map(k=>k+" "+a.stage[k]+" · "+a.scores[k]+" 分"+(a.desk[k]?"（Desk "+a.desk[k]+"）":"（推算）")).join("　")}</small>
      <small>综合评级 · ${grades.length} 站${Math.max(...spread)-Math.min(...spread)>=2?" · 分歧较大":""}</small>
      <div>${grades.map(([k,[title]])=>`<span>${title} <b>${a.platforms[k]}</b></span>`).join("")}</div></div>`;
  }
  function detail(a){
    return `<p>${esc(a.desc)}</p><small>${esc(a.why)}</small>${breakdown(a)}
      ${a.rounds.map(k=>{
        const h=a.hints[k];
        return `<small>${k}　${h.action} · 同阶另有 ${h.total} 项，其中 ${h.better} 项分数更高</small>`;
      }).join("")}`;
  }
  function open(back){
    popup(`<div class="hx hg"><header><h2>海克斯评级库</h2>${btn(back?"返回助手":"关闭",back?"hex-open":"close")}</header>
      <div class="hg-filter"><input id="hgSearch" type="search" placeholder="搜名称、羁绊、英雄或效果" aria-label="搜索评级库">
        <select id="hgPhase" aria-label="可选回合"><option value="">全部回合</option>${stages.map(k=>`<option>${k}</option>`).join("")}</select>
        <select id="hgRarity" aria-label="选择品阶"><option value="">全部品阶</option><option>白银</option><option>黄金</option><option>棱彩</option></select>
        <select id="hgKind" aria-label="强化类型"><option value="">全部类型</option><option value="isHero">英雄强化</option><option value="isEmblem">指定纹章</option><option value="isTour">棱彩巡演</option><option value="estimate">含推算</option></select>
      </div><small id="hgCount" role="status"></small>
      <div class="hg-grid hg-top"><b>强化 / 品阶</b>${stages.map(k=>`<b>${k}</b>`).join("")}</div>
      <div id="hgList"></div><small>横线表示本轮不出现。单项刷新仅供初筛，三选一时优先看助手给出的逐格建议。</small>
      ${method()}</div>`);
    const el=q=>editor.querySelector(q);
    const clean=t=>t.normalize("NFKC").toLowerCase().replace(/[\s·，。、！!]/g,"");
    const list=el("#hgList");
    const cell=(a,k)=>{
      if(!a.stage[k])return '<span class="hg-empty">—</span>';
      return `<span><b class="hg-${a.stage[k]}">${a.stage[k]}${a.desk[k]?"":" · 推算"}</b><small>${a.hints[k].action}</small></span>`;
    };
    function draw(){
      const q=clean(el("#hgSearch").value),r=el("#hgPhase").value;
      const t=el("#hgRarity").value,type=el("#hgKind").value;
      const rows=Object.values(pool).filter(a=>(!r||a.stage[r])&&(!t||t===a.rarity)
        &&(!type||(type==="estimate"?a.rounds.some(k=>!a.desk[k]):a[type]))
        &&clean(a.name+a.tag+a.desc+a.id).includes(q));
      const score=a=>r?a.scores[r]:Math.max(...Object.values(a.scores));
      rows.sort((a,b)=>Number(clean(b.name)===q)-Number(clean(a.name)===q)||score(b)-score(a)||a.name.localeCompare(b.name,"zh"));
      el("#hgCount").textContent=rows.length+" / "+catalog.guide.total+" 项 · 按"+(r||"最高轮次")+"基础分排序，展开查看各站评级";
      list.innerHTML=rows.map(a=>`<details class="hg-row"><summary class="hg-grid">
        <span class="hg-name">${sigil(byName.get(a.name))}<span>${esc(a.name)}<small>${a.rarity} · ${esc(a.tag)}</small></span></span>
        ${stages.map(k=>cell(a,k)).join("")}</summary><div data-grade="${esc(a.name)}"></div></details>`).join("")||'<p>暂无匹配结果，请尝试其他回合或品阶。</p>';
      list.scrollTop=0;
    }
    list.addEventListener("toggle",e=>{
      if(!e.target.open)return;
      const target=e.target.querySelector("[data-grade]");
      if(target&&!target.childElementCount)target.innerHTML=detail(pool[target.dataset.grade]);
    },true);
    el("#hgSearch").oninput=draw;
    for(const field of editor.querySelectorAll(".hg-filter select"))field.onchange=draw;
    draw();
  }
  return {open,detail,breakdown,method};
})();
