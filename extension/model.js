// All stages refer to synthetic exercises. No connection to a game client.
const lab = (() => {
  const {heroes,recipes} = catalog;
  const {parts,stages,starts,start,advance,act}=rounds;
  const templates = catalog.meta.teams;
  const variants = templates.flatMap(t=>t.variants.map((v,i)=>({
    ...v, id:t.id+"-v"+(i+1), parent:t.id, name:t.name+" · "+v.title,
    level:t.level, preferred:t.meta.gear
  })));
  const presets = [...templates,...variants];
  const parentId = t=>t.parent||t.id;
  function changes(from,to){
    return {
      keep:from.units.filter(u=>to.units.includes(u)),
      drop:from.units.filter(u=>!to.units.includes(u)),
      add:to.units.filter(u=>!from.units.includes(u))
    };
  }
  function traitChanges(from,to){
    const traits=t=>t.units.flatMap(n=>heroes[n].traits.split(" / "));
    const a=traits(from),b=traits(to);
    return [...new Set([...a,...b])].map(name=>({
      name,before:a.filter(n=>n===name).length,after:b.filter(n=>n===name).length
    })).filter(x=>x.before!==x.after);
  }
  // A pinned variant replaces its own core, so it cannot crowd out another family.
  function candidates(s){
    const pinned=variants.find(t=>t.id===s.focus);
    return pinned?templates.map(t=>t.id===pinned.parent?pinned:t):templates;
  }
  const kits = {
    法术:"朔极之矛 珠光护手 大天使之杖 蓝霸符 灭世者的死亡之帽 海克斯科技枪刃 虚空之杖",
    攻速:"鬼索的狂暴之刃 海妖之怒 最后的轻语 无尽之刃 巨人杀手 红霸符",
    物理:"无尽之刃 朔极之矛 最后的轻语 巨人杀手 死亡之刃 红霸符",
    近战:"饮血剑 泰坦的坚决 正义之手 斯特拉克的挑战护手 夜之锋刃 无尽之刃",
    法战:"正义之手 珠光护手 泰坦的坚决 离子火花 冕卫",
    坦克:"石像鬼石板甲 狂徒铠甲 日炎斗篷 巨龙之爪 棘刺背心 振奋盔甲 坚定之心"
  };
  function type(name){
    const role=heroes[name].role;
    if(role.endsWith("Tank"))return "坦克";
    if(/Fighter|Reaper/.test(role))return role.startsWith("AP")?"法战":"近战";
    if(role==="ADCarry")return "攻速";
    return role.startsWith("AD")?"物理":"法术";
  }
  const augments = catalog.guide.pool;
  const offers=rounds.currentOffers;
  const available=rounds.eligible;
  function setOffers(s,names){
    if(rounds.refreshHistory(s).length)throw Error("已有刷新记录，请先撤销刷新");
    if(s.picks[s.index]||names.length!==3||new Set(names).size!==3||
       !names.every(n=>available(s).includes(n))||new Set(names.map(n=>augments[n].rarity)).size!==1)
      throw Error("请选择当前轮次三个不同的同级强化");
    return {...s,offers:{...s.offers,[s.index]:names.slice()}};
  }
  // Only the stated, deterministic grants can affect an augment preview.
  // This function never rolls, even on a throwaway copy of the state.
  function applyAugment(s,name){
    if(!offers(s).includes(name)||!rounds.pending(s))throw Error("强化选择无效");
    const out=structuredClone({...s,shop:[]});
    out.picks[s.index]=name;
    rounds.grant(out,name);
    const components=augments[name].grants.map(i=>parts[i]);
    out.bag.push(...components);
    if(s.mode==="random"&&components.length)out.actions.push("获得"+components.join("、"));
    return out;
  }
  function choose(s,name){
    if(s.lobby)return lobby.choose(s,name,select);
    return select(s,name);
  }
  function select(s,name){
    const out=applyAugment(s,name);
    const {log,actions,beforePick,carriedShop,...snapshot}=s;
    out.beforePick=structuredClone({...snapshot,shop:[]});
    if(stages[s.index].id==="2-1")out.firstPick={owned:{...s.owned},name};
    rounds.claim(out,name);
    if(out.level>s.level)timed.levelUp(out,s.level,out.actions);
    if(s.mode==="random")out.pickReceipt=out.actions.slice(s.actions.length);
    rounds.revealShop(out);
    return out;
  }
  function consume(bag,item){
    const left=bag.slice();
    for(const part of recipes[item]){
      const i=left.indexOf(part);
      if(i<0)return null;
      left.splice(i,1);
    }
    return left;
  }
  function craft(s,item){
    if(!rounds.planning(s))throw Error("仅可在备战期合成");
    const left=consume(s.bag,item);
    if(!left)throw Error("散件不足");
    return {...s,bag:left,made:[...s.made,item],actions:[...s.actions,"合成"+item]};
  }
  // Search jointly across two equipment holders. Every item and part is consumed at most once.
  function gear(s,t){
    const options=[];
    for(let k=0;k<2;k++){
      const preferred=t.meta?.gear[k]||t.preferred?.[k]||[];
      const fallback=kits[k===0?type(t.units[0]):"坦克"].split(" ");
      Array.from(new Set([...preferred,...fallback])).filter(item=>recipes[item]).forEach((item,i)=>{
        if(s.made.includes(item)||consume(s.bag,item)){
          options.push({item,slot:k,hero:t.units[k],value:(k?8:12)-i*.6});
        }
      });
    }
    let best={score:0,plan:[]};
    function search(i,bag,made,plan,score,counts){
      if(score>best.score)best={score,plan};
      for(let j=i;j<options.length;j++){
        const o=options[j], k=o.slot;
        if(counts[k]>=3)continue;
        const index=made.indexOf(o.item), existing=index>=0;
        const left=existing?bag:consume(bag,o.item);
        if(!left)continue;
        const rest=made.slice();
        if(existing)rest.splice(index,1);
        const num=counts.slice();num[k]++;
        search(j+1,left,rest,[...plan,{...o,existing}],score+o.value,num);
      }
    }
    search(0,s.bag,s.made,[],0,[0,0]);
    return best;
  }
  function fit(t,pick){
    const a=augments[pick];
    if(!a)return 0; // old practice saves
    if(!a.routes)return 3;
    if(t.id.startsWith("u"))return 0;
    if(a.links)return a.links[parentId(t)]>=75?10:0;
    return a.routes.includes(parentId(t))?6:0;
  }
  function advise(s,name){
    const a=augments[name],after=applyAugment(s,name);
    const round=stages[s.index].id,grade=a.stage[round];
    const pool=candidates(s).filter(t=>fit(t,name)>0);
    const reroll=a.links||["追星","低费","三费"].includes(a.tag)||name==="救生员值班中";
    const rows=pool.map(t=>({...opening.assess(after,t),team:t}));
    const weight=r=>Number(r.ready)*100+Math.min(9,r.own)*3+
      Number(!!r.partner)+Number(!!r.items.length)+Number(r.id===s.focus)*.5+
      (a.links?.[parentId(r.team)]||0)/100;
    rows.sort((x,y)=>weight(y)-weight(x));
    const best=rows[0],linked=rows.filter(r=>r.ready);
    const low="CD".includes(grade);
    const useful=linked.find(r=>!r.completed&&r.cost<=3&&opening.supports(name,parentId(r.team)));
    const mismatch=s.focus&&pool.every(t=>t.id!==s.focus);
    const early=round==="2-1";
    let tier=!best||low?2:grade==="B"||a.conditional||(!early&&mismatch)?1:0;
    let note=!best?"暂无对应主阵":low?"本轮评级偏低":a.conditional?"需满足额外前提":
      a.tag==="经济"?"留升级或七级搜牌预算":grade==="B"?"结合来牌再选":"可保留转向空间";
    if(best&&!low&&reroll){
      tier=useful?(grade==="B"&&!a.links&&name!=="救生员值班中"?1:0):1;
      note=useful?useful.lead+"持牌、装备和搭档匹配":
        best.cost===3&&early?"三费先打工，3-5 再验经济":best.gaps[0]?.text||"暂不追加刷新投入";
    }
    if(a.links&&rows.every(r=>!r.own))note="尚无对应主 C，先保留选择";
    if(!low&&best&&a.tag==="跳级"&&early){
      tier=1;note="选择后停店三轮，先看现有阵容能否稳住";
    }
    if(!low&&best&&early&&a.routes&&!reroll&&!["经济","升级","跳级","延迟收益"].includes(a.tag)
      &&!linked.length&&!rows.some(r=>r.own&&r.items.length)){
      tier=1;note="暂无匹配核心，先看过渡棋子";
    }
    if(!low&&early&&best?.cost===3&&best.own>=2){
      if(a.tag==="经济")note="经济支持已具备，等七级核对张数";
      if(a.tag==="三费")note="提供战力，仍缺搜牌经济";
    }
    const show=early&&!reroll?linked:rows.filter(r=>r.interest||a.links||r.ready);
    const routes=show.slice(0,2).map(r=>({...r.team,status:r.label}));
    return {tier,label:["优先拿","看条件","不推荐"][tier],grade,note,routes,
      available:pool.length,context:best?.cost===3&&early?"即使三费成对，也先等七级窗口。":
        a.tag==="经济"?"保留七级追三和升八两种选择。":early?"先看已有持牌，选完再根据商店判断。":"未满足定阵条件，先稳场。"};
  }
  // Two branches of the same fixed training exercise. Replay every transaction
  // through the ordinary state machine so the visible ledger reconciles.
  const drills={
    德莱文:{scenario:6,seed:1,partner:"布隆"},
    玛尔扎哈:{scenario:7,seed:31,partner:"艾克"},
    佛耶戈:{scenario:8,seed:1,partner:"贝蕾亚"}
  };
  function replay(n,first){
    if(!Object.hasOwn(drills,n)||!["贪财","三幻神"].includes(first))throw Error("无效练习");
    const {scenario,seed,partner}=drills[n];
    const goals={[n]:4,[partner]:2};
    const fillers="凯南 莉莉娅 奥拉夫 卡尔萨斯 伊莉丝 俄洛伊 古拉加斯 安妮 卡蜜尔 卢锡安 内瑟斯 塔里克 拉克丝 伊泽瑞尔".split(" ");
    let s=start(scenario,3,seed);
    while(stages[s.index]){
      const {id,kind,options,items}=stages[s.index];
      if(options)s=choose(s,id==="2-1"?first:"飞升");
      if(kind==="carousel"){s=advance(s,items[0]);continue}
      while(s.level<({"2-5":5,"3-2":6,"3-5":7})[id])s=act(s,"xp");
      for(const [j,u] of s.shop.entries()){
        if((s.owned[u]||0)<goals[u]||(!s.owned[u]&&s.held.length<7&&fillers.includes(u)))s=act(s,"buy",j);
      }
      if(id==="3-5")return s;
      s=advance(s,kind==="pvp"?"win":undefined);
    }
    throw Error("未到达训练轮次");
  }
  function rank(s,teams){
    return teams.map(t=>{
      const {score,plan}=gear(s,t), held=t.units.filter(n=>s.held.includes(n));
      const core=held.reduce((n,u)=>n+(u===t.units[0]?10:u===t.units[1]?6:2),0);
      const synergy=Object.values(s.picks).reduce((sum,p)=>sum+fit(t,p,s),0);
      return {...t,plan,held,gear:Math.round(score),core,synergy,total:Math.round(score)+core+synergy};
    }).sort((a,b)=>b.total-a.total||(b.meta?.score||0)-(a.meta?.score||0));
  }
  const randomStart=seed=>lobby.start(seed);
  const begin=(scenario,index,seed)=>scenario===undefined?randomStart(seed):start(scenario,index,seed);
  return {randomStart,parts,templates,variants,presets,parentId,changes,traitChanges,candidates,augments,stages,starts,start:begin,advance,act,offers,setOffers,available,advise,choose,consume,craft,rank,fit,type,gear,drills,replay};
})();
