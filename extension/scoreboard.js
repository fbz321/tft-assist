// Render only public boards and settled health. No draw, inference from a
// private shop, or write to any player's state is needed for scouting.
const scoreboard=(()=>{
  const name=i=>i===0?"我方":i+" 号";
  const compact=i=>i===0?"我":i+"号";
  const players=s=>[s,...s.lobby.bots];
  const history=s=>s.log.filter(r=>r.table?.length===8);
  const alive=group=>group.filter(p=>p.hp>0).length;
  const shade=hp=>!hp?"out":hp<=20?"low":hp<=50?"mid":"high";
  function seats(group,last,selected){
    return `<div class="sc-seats">${group.map(({hp},i)=>{
      const r=last?.table[i],lost=r?.damage||0;
      const status=hp?hp+" 血":r?.rank?"第 "+r.rank+" 名":"淘汰";
      const cost=lost?"，上轮掉 "+lost+" 血":"";
      return `<button class="sc-seat sc-${shade(hp)}" data-act="lobby" data-val="${i}"
        aria-label="查看${name(i)}，${status}${cost}" aria-pressed="${selected===i}">
        <span>${compact(i)}</span><b>${hp||"淘汰"}</b>${lost?`<i>−${lost}</i>`:""}
        <progress max="100" value="${hp}" aria-hidden="true"></progress></button>`;
    }).join("")}</div>`;
  }
  function strip(s){
    if(!s.lobby)return "";
    const group=players(s),last=s.log.at(-1);
    const suffix=last?.table?" · "+last.id+" 扣血":"";
    return `<section class="sc-strip" aria-label="八人血量">
      <div class="spread"><strong>同局侦察 <small>${alive(group)} / 8 存活${suffix}</small></strong>
      ${btn("逐轮血量 →","lobby",8,"link")}</div>
      ${seats(group,last)}</section>`;
  }

  // A fielded two-star accounts for three copies. Show any remaining copies
  // on the bench, including a second two-star held while chasing three stars.
  function pieces(n,count,items=[]){
    const stars=[Math.floor(count/9),Math.floor(count%9/3),count%3]
      .map((num,i)=>num?(num>1?num+"×":"")+(3-i)+"★":"").filter(Boolean);
    return `<div class="sc-piece">${portrait(n)}<div><b>${escapeText(n)}</b>
      <small>${stars.join(" + ")} · ${count} 张</small>
      ${items.length?`<div class="sc-items">${items.map(itemIcon).join("")}</div>`:""}</div></div>`;
  }
  function roster(p,seat,report){
    const units=report?report.cards.map(u=>u.n):seat&&p.field?.length?p.field:opening.board(p).units;
    const onBoard={},extras={},gear={},spare=[];
    for(const n of units)onBoard[n]=[0,1,3,9][opening.stars(p,n)];
    // A player may have manually picked different units or holders for
    // the last combat. Keep the actual knockout field if it was recorded.
    const assigned=report?report.cards.flatMap(u=>u.gear.map(item=>({item,hero:u.n}))):
      opening.equipment(p,{units}).assigned;
    if(report)spare.push(...report.spare);
    for(const {item,hero} of assigned){
      if(!hero){spare.push(item);continue}
      (gear[hero]??=[]).push(item);
      const trait=opening.emblem(item);
      if(trait)(extras[hero]??=[]).push(trait);
    }
    const bench=p.held.filter(n=>p.owned[n]>(onBoard[n]||0));
    const held=Object.values(p.owned).reduce((sum,n)=>sum+n,0);
    const augments=Object.values(p.picks).map(escapeText);
    const traits=opening.traitList(p,units,extras).map(t=>t.step+" "+t.name);
    const reserve=[...spare,...p.bag];
    return `<div class="sc-roster">
      <div class="spread"><strong>${report?"淘汰时上场":seat?"上场":"建议上场"} · ${units.length} / ${p.level}</strong>
        <small>共持 ${held} 张 · ${p.held.length} 种</small></div>
      <small>${traits.join(" · ")||"暂无组合羁绊"}</small>
      <div class="sc-pieces">${units.map(n=>pieces(n,onBoard[n],gear[n])).join("")||"<small>空场</small>"}</div>
      <strong>备战席</strong>
      <div class="sc-pieces">${bench.map(n=>pieces(n,p.owned[n]-(onBoard[n]||0))).join("")||"<small>暂无备战棋子</small>"}</div>
      ${reserve.length?`<div class="sc-items"><small>未分配</small>${reserve.map(itemIcon).join("")}</div>`:""}
      <small>已选强化 · ${augments.join("、")||"暂无"}</small>
      <small>二星折合 3 张，三星折合 9 张。${report?"装备沿用该轮战报。":"装备按当前阵容自动匹配。"}</small>
    </div>`;
  }

  function trend(log,seat){
    if(!log.length)return "";
    const hp=log.map(r=>r.table[seat]?.hp??0);
    const start=hp[0]+(log[0].table[seat]?.damage||0)-(log[0].table[seat]?.heal||0);
    const points=[start,...hp].map((v,j)=>`${j*600/log.length},${102-v}`).join(" ");
    return `<div class="sc-trend"><svg viewBox="0 0 600 104" preserveAspectRatio="none" role="img"
      aria-label="已结算的生命值趋势，从 ${start} 到 ${hp.at(-1)}">
      <polygon points="0,104 ${points} 600,104" fill="currentColor" opacity=".1"/>
      <path d="M0 52H600M0 82H600" stroke="currentColor" opacity=".3" stroke-dasharray="4 6" />
      <polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>
    </svg><small>${log[0].id} 至 ${log.at(-1).id} · 结算血量</small></div>`;
  }

  const healing=r=>r.heal?`<span class="sc-heal">+${r.heal}</span>`:"";
  function changes(r){
    if(!r.damage&&!r.heal)return "—";
    return (healing(r)+(r.damage?`<span class="sc-lost">−${r.damage}</span>`:""));
  }
  function historyTable(log){
    if(!log.length)return `<p>结算 1-2 后，这里会逐轮列出八人的血量和扣血。</p>`;
    return `<p>每格上方是战后血量，下方是当轮的回复与扣血。点击上方座位查看对手与伤害来源。</p>
      <div class="sc-scroll" tabindex="0"><table class="sc-history" aria-label="八人逐轮血量">
      <thead><tr><th scope="col">回合</th>${log[0].table.map((_,i)=>`<th scope="col">${compact(i)}</th>`).join("")}</tr></thead>
      <tbody>${log.slice().reverse().map(row=>`<tr><th scope="row">${row.id}</th>
        ${row.table.map(r=>!r||!r.hp&&!r.damage?"<td class='sc-dead'>—</td>":
          `<td class="sc-${shade(r.hp)}"><b>${r.hp}</b><small>${changes(r)}</small></td>`).join("")}</tr>`).join("")}</tbody>
      </table></div>`;
  }
  function exchange(row,r){
    if(r.bye)return "轮空";
    if(r.opponent==null)return row.kind==="carousel"?"选秀":row.kind==="pvp"?"未交手":"野怪";
    return name(r.opponent)+(r.ghost?"镜像":"")+" · "+(r.result==="win"?"胜":"负");
  }
  function cause(r){
    if(r.result!=="loss")return "—";
    const cap=r.raw>r.damage?"，扣至 0":"";
    if(r.manual&&!r.estimated)return "手填 "+r.raw+cap;
    return (r.estimated?"估算 ":"")+r.base+" + "+r.survivors+cap;
  }
  function record(p,log,seat){
    const rows=log.filter(r=>r.table[seat]&&(r.table[seat].hp||r.table[seat].damage));
    const fights=rows.map(r=>r.table[seat]).filter(r=>r.opponent!=null);
    const wins=fights.filter(r=>r.result==="win").length;
    const loss=fights.reduce((v,r)=>v+r.damage,0);
    const last=rows.at(-1);
    const rank=p.rank||last?.table[seat]?.rank;
    const final=last?.battle;
    const report=!p.hp&&final?(seat===0?final.home:seat===final.id&&!final.ghost?final.away:null):null;
    const place=rank?" · 第 "+rank+" 名":"";
    return `<div class="sc-summary sc-${shade(p.hp)}">
      <div><strong>${name(seat)} · ${p.hp} 血${place}</strong>
      <small>${p.level} 级 · ${wins} 胜 ${fights.length-wins} 负 · 累计掉 ${loss} 血</small></div>
      ${trend(rows,seat)}</div>
      ${!p.hp?`<p class="sc-lost">已淘汰，持牌已归还共享卡池。下方保留淘汰时的持牌。</p>`:""}
      ${roster(p,seat,report)}
      ${!rows.length?"<p>暂无已结算回合。</p>":`<p>逐轮记录 · 扣血按阶段基础伤害加对方幸存人数计算。</p>
      <div class="sc-scroll" tabindex="0"><table class="sc-fights" aria-label="${name(seat)}逐轮交手记录">
        <thead><tr><th>回合</th><th>交手</th><th>扣血来源</th><th>变化</th><th>余血</th></tr></thead>
        <tbody>${rows.slice().reverse().map(row=>{
          const r=row.table[seat];
          return `<tr><th scope="row">${row.id}</th><td>${exchange(row,r)}</td><td>${cause(r)}</td>
            <td>${changes(r)}</td><td>${r.hp}</td></tr>`;
        }).join("")}</tbody></table></div>`}`;
  }
  function show(s,i=0){
    if(!s.lobby)return;
    const group=players(s),log=history(s);
    const seat=Number.isInteger(i)&&i>=0&&i<=8?i:0;
    popup(`<div class="sc-panel"><header><h2>同局侦察 · ${alive(group)} / 8 存活</h2>${btn("关闭","close")}</header>
      ${seats(group,log.at(-1),seat)}
      <div class="spread sc-caption"><small>点击座位查看持牌与交手记录</small>
      ${btn("逐轮血量","lobby",8,seat===8?"link sc-chosen":"link")}</div>
      ${seat===8?historyTable(log):record(group[seat],log,seat)}</div>`);
  }
  return {strip,show};
})();
