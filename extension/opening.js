// All advice is evaluated on a synthetic training state. Nothing reads the client.
const opening=(()=>{
  const {heroes:H,rules,opening:source,meta}=catalog;
  const stage=s=>rounds.stages[s.index]?.id||s.log.at(-1)?.id||"1-2";
  const count=(s,n)=>s.owned[n]||0;
  const stars=(s,n)=>count(s,n)>=9?3:count(s,n)>=3?2:count(s,n)?1:0;
  const traits=n=>H[n].traits.split(" / ");
  const has=(s,name)=>Object.values(s.picks).includes(name);
  const tank=(s,n)=>H[n].role.endsWith("Tank")&&!(n==="雷克顿"&&has(s,"救生员值班中"));
  const family=t=>t.parent||t.id;
  const rule={
    t9:{pair:["安妮","可酷伯"],needs:"可酷伯",pivot:"吉格斯先带法强装，安妮过渡。可酷伯没解锁时别为高能流行花钱刷新。"},
    tc03:{pair:["莉莉娅","古拉加斯"],pivot:"妮蔻拿法装，莉莉娅前排。没追到三星时留天才，等阿狸接装。"},
    t6:{pair:["内瑟斯","烈娜塔·戈拉斯克"],pivot:"先留两护卫。错过萨勒芬妮可走古典乐双核，贾克斯少时让烈娜塔接回蓝装。"},
    t7:{pair:["古拉加斯","伊芙琳"],pivot:"先用古拉加斯扛伤，找齐三名 K/DA 或非主流解锁伊芙琳。物理近战装可转舞者。"},
    tc10:{pair:["安妮","塔里克"],pivot:"海之歌先挂塔里克，安妮补主宰，射手装由芸阿娜或卡莎过渡。"},
    tc28:{pair:["雷克顿","俄洛伊"],pivot:"先凑双主唱，艾希没来就把攻速装留给卡莎或后续薇恩。"},
    tc20:{pair:["内瑟斯","贾克斯"],pivot:"用护卫搭法系后排。烈娜塔来得少时保留前排，把法装转给阿狸。"},
    tc12:{pair:["伊莉丝","俄洛伊"],augment:"救生员值班中",pivot:"没有专属强化时雷克顿只做前排，保留主唱或海之歌过渡。"},
    t5:{pair:["布隆","卡莎"],pivot:"布隆扛伤，德莱文二星打工。停止追三后把物理装留给霞或烬。"},
    tc37:{pair:["艾克","阿木木"],pivot:"天才配前排，玛尔扎哈拿法装打工。升八看阿狸，保留艾克。"},
    tc21:{pair:["贝蕾亚","永恩"],pivot:"先用双舞者。没有续航或夜之锋刃时保留经济，近战装可给永恩或格雷福斯。"}
  };
  const economic=new Set(["对冲基金","投资+","投资++","贪财","贪财+","摇钱树","获得21金币","高级贷款","高级贷款+","DD街区","DD街区+","贸易中心","D个痛快！","新纪元","新纪元+","存心失利","棱彩门票","英勇福袋","英勇福袋+","英勇福袋++","四分之四拍"]);
  const chasing=new Set(["克隆","团队建设","潘朵拉的备战席"]);
  function supports(name,id){
    return economic.has(name)||chasing.has(name)||rule[id]?.augment===name||
      (id==="t9"&&name==="刷新.exe")||(id==="t7"&&name==="丶掷骰犭王人灬")||
      (id==="tc03"&&name==="叫嚣着狂乱的极致");
  }
  // Never pool the two populations. Matching is only a cross-check on composition.
  function analogue(t){
    return source.comps.filter(x=>x.lead===t.units[0]).map(x=>({...x,
      common:x.units.filter(n=>t.units.includes(n)).length
    })).filter(x=>x.common>=3).sort((x,y)=>y.common-x.common||y.sample-x.sample)[0];
  }
  function recipients(item){
    const x=source.items[item],cn=new Set(Object.keys(x.cn)),desk=new Set(Object.keys(x.desk));
    for(const t of meta.teams)t.meta.gear.forEach((gear,i)=>{if(gear.includes(item))cn.add(t.units[i])});
    for(const t of source.comps)for(const [n,gear] of Object.entries(t.gear))if(gear.includes(item))desk.add(n);
    const common=[...cn].filter(n=>desk.has(n));
    const all=[...new Set([...cn,...desk])];
    // A popularity list is truncated. Filter to a role that can actually receive
    // the item, separate utility and duplicate anti-heal from raw holder counts.
    const leads=[...new Set(meta.teams.flatMap(t=>t.units.slice(0,2)))];
    const targets=leads.filter(n=>all.includes(n)&&accepts(n,item));
    const both=targets.filter(n=>common.includes(n));
    const teamEffect={"莫雷洛秘典":"群体减疗","红霸符":"减疗","虚空之杖":"魔抗削减","薄暮法袍":"护甲削减","离子火花":"魔抗削减","日炎斗篷":"减疗","最后的轻语":"护甲削减"}[item];
    const grade=both.length>=2&&targets.length>=4?"泛用":teamEffect?"功能装 · "+teamEffect:targets.length>=3?"有转向":"偏专用";
    return {cn:[...cn],desk:[...desk],common,both,targets,grade};
  }
  const utility={
    坦克:"狂徒铠甲 石像鬼石板甲 振奋盔甲 日炎斗篷 离子火花 薄暮法袍 棘刺背心 坚定之心 适应性头盔 圣盾使的誓约 巨龙之爪 冕卫",
    法系:"朔极之矛 大天使之杖 珠光护手 强袭者的链枷 蓝霸符 海克斯科技枪刃 灭世者的死亡之帽 红霸符 莫雷洛秘典 虚空之杖 纳什之牙",
    物理:"无尽之刃 最后的轻语 死亡之刃 朔极之矛 巨人杀手 红霸符 强袭者的链枷",
    攻速:"鬼索的狂暴之刃 海妖之怒 最后的轻语 无尽之刃 巨人杀手 红霸符 水银",
    近战:"饮血剑 泰坦的坚决 夜之锋刃 正义之手 无尽之刃 死亡之刃 斯特拉克的挑战护手 水银 强袭者的链枷",
    法战:"泰坦的坚决 饮血剑 正义之手 离子火花 冕卫 珠光护手 夜之锋刃"
  };
  function role(n,s){
    const r=H[n].role;
    if(s&&n==="雷克顿"&&has(s,"救生员值班中"))return "近战";
    if(r.endsWith("Tank"))return "坦克";
    if(/Fighter|Reaper/.test(r))return r.startsWith("AD")?"近战":"法战";
    if(r==="ADCarry")return "攻速";
    return r.startsWith("AD")||n==="纳尔"?"物理":"法系";
  }
  const baseItem=item=>item.startsWith("光明版")?item.slice(3):item;
  const defensive=new Set(utility.坦克.split(" "));
  const tankItem=item=>defensive.has(baseItem(item));
  const emblem=item=>catalog.items[item]?.kind==="纹章"?item.slice(0,-2):"";
  function accepts(n,item,s){
    item=baseItem(item);
    if(item==="窃贼手套")return true;
    if(utility[role(n,s)].split(" ").includes(item))return true;
    if(H[n].role==="APCarry"&&item==="鬼索的狂暴之刃")return true;
    if(n==="雷克顿"&&s&&!has(s,"救生员值班中"))return false;
    return meta.teams.some(t=>t.units[0]===n&&t.meta.gear[0].includes(item));
  }
  const evidence=Object.fromEntries(Object.keys(source.items).map(n=>[n,recipients(n)]));

  const boards=source.boards;
  function traitList(s,units,extra){
    const totals={};
    for(const n of units)for(const tag of extra?.[n]?traits(n).concat(extra[n]):traits(n)){
      totals[tag]=(totals[tag]||0)+(tag==="K/DA"?stars(s,n):1);
    }
    return Object.entries(totals).map(([name,num])=>({name,num,step:source.traits[name]?.filter(k=>k<=num).at(-1)}))
      .filter(x=>x.step).sort((a,b)=>b.step-a.step);
  }
  function reference(units){
    let best=null;
    for(const b of boards){
      const matched=b.units.filter(n=>units.includes(n)).length;
      if(matched<3)continue;
      const plus=b.extra.some(n=>units.includes(n));
      const score=matched+(plus ? .5 : 0);
      if(!best||score>best.score)best={...b,matched,score};
    }
    return best;
  }
  // Give a small edge to a board that can use what actually dropped. Compare
  // just the best next craft, so two recipes cannot reuse the same component.
  function gearFit(s){
    if(s.mode!=="random"||(!s.bag.length&&!s.made.length))return ()=>0;
    const possible=Object.keys(evidence).filter(item=>lab.consume(s.bag,item));
    const cache=new Map();
    return n=>{
      if(!cache.has(n)){
        const fit=item=>accepts(n,item,s);
        const affinity=utility[role(n,s)].split(" ").filter(item=>
          catalog.recipes[item]?.some(p=>s.bag.includes(p))).length;
        const score=s.made.some(fit)?2.5:possible.some(fit)?1.2:Math.min(.6,affinity*.1);
        cache.set(n,score);
      }
      return cache.get(n);
    };
  }
  function boardPower(s,units,fit){
    const tanks=units.filter(n=>tank(s,n)).length;
    const synergies=traitList(s,units);
    const quality=units.reduce((v,n)=>v+H[n].cost*1.25+(stars(s,n)-1)*6,0);
    const balance=(tanks?6:0)+(units.length>3&&tanks>=2?2:0)+(tanks<units.length?6:0);
    // In a random game the reference list is explanatory only.
    const ref=s.mode!=="random"&&units.length>=3&&s.level<=6?reference(units):null;
    return quality+balance+Math.max(0,...units.map(fit))+
      synergies.reduce((v,x)=>v+1.5+x.step*.6,0)+(ref?(ref.score-2)*1.4:0);
  }
  // Try every small opening board (at most 70), including swaps that only
  // improve the lineup together. Use bounded local search for larger benches.
  function board(s,fit=gearFit(s),memo){
    // Many purchase subsets lead to the same board. Cache only for this
    // particular hand, since gear and augments change between decisions.
    function power(units){
      if(!memo)return boardPower(s,units,fit);
      const key=units.map(n=>n+stars(s,n)).sort().join("|");
      if(!memo.has(key))memo.set(key,boardPower(s,units,fit));
      return memo.get(key);
    }
    const pool=s.held.filter(n=>count(s,n));
    let units=pool.slice().sort((a,b)=>stars(s,b)-stars(s,a)||H[b].cost-H[a].cost).slice(0,s.level);
    let score=power(units);
    if(s.mode==="random"&&pool.length<=8&&s.level<=4&&pool.length>s.level){
      function visit(i,trial){
        if(trial.length===s.level){
          const v=power(trial);
          if(v>score+.001){score=v;units=trial}
          return;
        }
        for(;i<=pool.length-s.level+trial.length;i++)visit(i+1,[...trial,pool[i]]);
      }
      visit(0,[]);
    }else for(let pass=0;pass<4;pass++){
      let swap;
      for(const n of pool)if(!units.includes(n))for(let i=0;i<units.length;i++){
        const trial=units.slice();trial[i]=n;
        const v=power(trial);
        if(v>score+.001){score=v;swap=[i,n]}
      }
      if(!swap)break;
      units[swap[0]]=swap[1];
    }
    units.sort((a,b)=>Number(tank(s,b))-Number(tank(s,a))||stars(s,b)-stars(s,a)||H[b].cost-H[a].cost);
    return {units,traits:traitList(s,units),ref:s.level<=6?reference(units):null,score};
  }
  // Use only recorded losses. An intentional stage-two loss streak by
  // itself is insufficient evidence to abandon interest or a reroll plan.
  function pressure(s){
    const now=stage(s);
    if(s.mode!=="random"||!rounds.planning(s)||now<"2-1")return "";
    const hit=rounds.stageDamage(now)+3;
    if(s.hp<=hit*2)return "还剩 "+s.hp+" 血。按本阶段每次对面剩 3 人估算，再输 "+Math.ceil(s.hp/hit)+" 场就会出局。";
    const recent=s.log.filter(r=>r.kind==="pvp").slice(-2);
    if(now>="3-1"&&recent.length===2&&recent.every(r=>r.result==="loss"&&r.damage>=rounds.stageDamage(r.id)+3))
      return "最近两场对战共掉 "+(recent[0].damage+recent[1].damage)+" 血。";
    return "";
  }
  // Compare whole baskets from the current shop only. Never use a projected
  // board as the current field, or price several alternatives against one purse.
  function early(s,line=board(s),choice){
    // The board alone cannot value copies 4-8 of a carry being rerolled.
    // A manual pin never bypasses the eligibility checks.
    if(choice===undefined&&s.mode==="random"&&stage(s)>="2-1"&&rounds.planning(s))
      choice=ordered(s,lab.candidates(s)).find(r=>r.ready);
    const chase=choice?.ready&&choice.cost<=3&&!choice.completed?choice.lead:null;
    const field=line.units,bench=s.held.filter(n=>count(s,n)&&!field.includes(n));
    const result=(title,detail,buy=[])=>({field,bench,buy,title,detail});
    if(rounds.pending(s))return result("先选强化","根据已有持牌与装备选择，确认后再看商店。");
    if(s.closed)return result("商店暂停","先保留现有资源，恢复营业后再补牌。");
    const slots=rounds.visibleShop(s);
    if(!slots.some(Boolean))return field.length?
      result("先用现有持牌过渡","先不花钱刷新，等下一次来牌再调整。"):
      result("等待来牌","目前没有持牌，先看本轮掉落和商店。");
    if(!slots.some(n=>n&&H[n].cost<=s.gold))return result("金币不足","本轮买不起店内的牌，先留钱。");
    const urgent=!!pressure(s);
    const fit=gearFit(s),memo=new Map(),cap=rounds.bonus(s,"cap")||rules.interest_cap;
    const interest=gold=>Math.min(cap,Math.floor(gold/10));
    let best={score:0,cost:0};
    for(let mask=1;mask<(1<<slots.length);mask++){
      const groups=new Map();
      let cost=0;
      for(const [slot,n] of slots.entries())if(mask&(1<<slot)){
        if(!n){cost=Infinity;break}
        if(!groups.has(n))groups.set(n,[]);
        groups.get(n).push(slot);
        cost+=H[n].cost;
      }
      if(cost>s.gold)continue;
      const order=rounds.purchaseOrder(s,[...groups.values()].flat());
      if(!order)continue;
      const after={...s,owned:{...s.owned},held:s.held.slice()};
      let bonus=0;
      for(const [n,indices] of groups){
        const own=count(s,n),total=own+indices.length;
        if(total>9){bonus=-Infinity;break}
        if(!own)after.held.push(n);
        after.owned[n]=total;
        if(n===chase)bonus+=indices.length*6;
        if(stars(after,n)>stars(s,n)&&total>=3)bonus+=4;
        else if(total===2)bonus+=own?3:1.5;
      }
      if(!Number.isFinite(bonus))continue;
      const next=board(after,fit,memo),loss=interest(s.gold)-interest(s.gold-cost);
      const improvement=next.score-line.score+2.5*(next.units.length-field.length);
      // Reduce the cost of breaking interest only for immediate board gains.
      // Buying a speculative pair or an off-board copy keeps its normal cost.
      const push=urgent&&improvement>.001;
      const score=improvement+bonus-cost*(push?.45:.65)-loss*(push?.5:3);
      if(score>best.score+.001||Math.abs(best.score-score)<.001&&cost<best.cost)
        best={score,groups,cost,next,loss,order};
    }
    if(!best.groups&&rounds.space(s)<=0)return result("备战席已满","先卖低优先级散牌或升人口，再考虑买牌。");
    if(!best.groups)return result("先留金币","当前商店没有明显补强，等自然刷新。");
    const {groups,cost,next,loss}=best;
    const gained=next.traits.filter(x=>!line.traits.some(t=>t.name===x.name&&t.step>=x.step));
    const buy=[];
    for(const [name,indices] of groups){
      const total=count(s,name)+indices.length;
      const trait=gained.find(t=>traits(name).includes(t.name));
      const reason=total===9?"合三星":total===3?"合二星":name===chase?"追三 · "+total+"/9":total===2?"留对子":
        trait?"开 "+trait.step+" "+trait.name:tank(s,name)?"补前排":"补输出";
      for(const slot of indices)buy.push({name,slot,cost:H[name].cost,reason});
    }
    buy.sort((a,b)=>best.order.indexOf(a.slot)-best.order.indexOf(b.slot));
    const enter=next.units.filter(n=>!field.includes(n));
    const exit=field.filter(n=>!next.units.includes(n));
    const change=enter.length?"买后上"+enter.join("、")+(exit.length?"，换下"+exit.join("、"):""):
      "买后保留当前上场组合";
    return result("建议买入 "+buy.length+" 张 · "+cost+" 金",
      change+"。余 "+(s.gold-cost)+" 金"+(loss?"，当前利息降 "+loss+" 档":"")+"。",buy);
  }
  function shop(s,line,advice){
    const buys=[],slots=rounds.visibleShop(s);
    if(s.mode==="random"){
      const plan=advice||early(s,line);
      const cap=rounds.bonus(s,"cap")||rules.interest_cap;
      let gold=s.gold;
      for(const {name:n,reason} of plan.buy){
        if(buys.some(x=>x.n===n))continue;
        const num=plan.buy.filter(b=>b.name===n).length,cost=num*H[n].cost;
        const loses=Math.min(cap,Math.floor(gold/10))>Math.min(cap,Math.floor((gold-cost)/10));
        buys.push({n,reason,seen:slots.filter(x=>x===n).length,num,cost,loses,score:plan.buy.length-buys.length});
        gold-=cost;
      }
      return buys;
    }
    for(const n of new Set(slots.filter(Boolean))){
      const own=count(s,n),price=H[n].cost,seen=slots.filter(x=>x===n).length;
      const num=Math.min(seen,Math.floor(s.gold/price),Math.max(0,9-own));
      if(!num)continue;
      const after={...s,owned:{...s.owned,[n]:own+num},held:own?s.held:[...s.held,n]};
      const upgrade=stars(after,n)>stars(s,n)&&own+num>=3;
      const next=board(after),diff=next.score-line.score;
      const pair=own+num===2;
      if(!upgrade&&!pair&&diff<1.5)continue;
      const reason=upgrade?(own+num>=9?"能凑三星":"能凑二星"):pair?"凑对子":
        next.traits.find(x=>!line.traits.some(t=>t.name===x.name&&t.step>=x.step))?.name||"补强过渡";
      const cost=num*price;
      const cap=rounds.bonus(s,"cap")||rules.interest_cap;
      const loses=Math.min(cap,Math.floor(s.gold/10))>Math.min(cap,Math.floor((s.gold-cost)/10));
      buys.push({n,reason,seen,num,cost,loses,score:diff+(upgrade?9:pair?4:0)-(loses?2:0)});
    }
    return buys.sort((a,b)=>b.score-a.score).slice(0,3);
  }
  function levelCost(s,level){
    if(s.level>=level)return 0;
    const needed=rules.thresholds.slice(s.level,level).reduce((a,b)=>a+b,0)-s.xp;
    return Math.ceil(needed/(rules.xp_amount+rounds.bonus(s,"buyBonus")))*rules.xp_price;
  }
  function assess(s,t){
    const id=family(t),cfg=rule[id],lead=t.units[0],cost=H[lead].cost;
    const now=stage(s),picks=Object.values(s.picks),own=count(s,lead);
    const visible=rounds.visibleShop(s).filter(n=>n===lead).length;
    let buy=Math.min(visible,Math.floor(s.gold/cost));
    if(s.mode==="random"){
      const copies=rounds.visibleShop(s).flatMap((n,i)=>n===lead?[i]:[]);
      while(buy&&!rounds.purchaseOrder(s,copies.slice(0,buy)))buy--;
    }
    const first=s.firstPick,early=first?.owned[lead]||0;
    const checks=[], add=(ok,text)=>checks.push({ok:!!ok,text});
    const requirements=t.meta?.gear[0]||t.preferred?.[0]||[];
    const items=requirements.filter(n=>s.made.includes(n)||lab.consume(s.bag,n));
    const partners=cfg?.pair||t.units.slice(1,4);
    const partner=partners.find(n=>count(s,n)>=2)||partners.find(n=>count(s,n));
    const outside=s.outside?.[lead]||0;
    const competition=s.lobby?contest.info(s,lead,t):null;
    const support=s.lobby?contest.support(s,t):null;
    const locked=t.units.filter(n=>!rounds.isOpen(s,n));
    const confidence=analogue(t);
    const completed=own>=9&&cost<=3;
    const critical=[lead,cfg?.needs].filter(n=>n&&t.units.includes(n));
    if(t.units.includes("萨勒芬妮")&&now>="2-4"&&cost<=2)critical.push("萨勒芬妮");
    if(t.units.includes("伊芙琳")&&now>="3-2"&&id==="t7")critical.push("伊芙琳");
    for(const n of critical)if(!rounds.isOpen(s,n)){
      const u=source.unlocks[n];
      add(false,n+"未解锁 · "+(n==="萨勒芬妮"?"错过刷新窗口，改看不带她的变阵":(u.level>1?u.level+" 级后，":"")+u.reason));
    }
    const funds=picks.filter(n=>economic.has(n));
    const help=picks.find(n=>supports(n,id));
    const pending=rounds.pending(s);
    const xp=levelCost(s,t.level),missing=Math.max(0,9-own)*cost,cash=s.gold-xp-missing;
    const reserve=30,rolls=Math.max(0,Math.floor((cash-reserve)/2))+s.free;
    const entry=now>="2-1"&&!s.closed;
    let action="",window="",min=1;
    if(id==="t6"&&t.parent&&!t.units.includes("萨勒芬妮"))add(count(s,"烈娜塔·戈拉斯克")>=3,"古典乐双核需要二星烈娜塔");
    if(cfg?.augment)add(has(s,cfg.augment),"专属强化「"+cfg.augment+"」");
    if(competition?.reason)add(!competition.blocked,competition.reason);
    if(cost<=3&&!completed){
      if(!competition&&outside>0)add(outside<=rules.copies[cost]-9&&(outside<3||own>=outside+2),
        outside>rules.copies[cost]-9?"场外占 "+outside+" 张，牌池已不够三星":"场外占 "+outside+" 张"+(outside>=3?"，至少领先 2 张再争":"，暂未构成阻碍"));
      if(cost<=2){
        window=cost===1?"2-1 看数量 · 5 级搜":"2-1 看对子 · 6 级搜";
        const pair=count(s,partner)>=2;
        const natural=own>=(cost===1?5:4)&&pair;
        min=cost===1?3:2;
        if(now>="3-1")min=cost===1?5:3;
        if(now>="4-1")min=cost===1?7:5;
        if(now>="5-1")min=8;
        add(own>=min,lead+" "+own+"/"+min+" 张"+(visible?"，店内 "+visible+" 张":""));
        add(!!partner,"搭档 "+partners.join(" / ")+(partner?" · 有"+partner+" ×"+count(s,partner):" 至少一张"));
        add(help||natural,help?"强化支持 · "+help:"需追三或经济强化，或主 C "+(cost===1?5:4)+" 张且搭档成对");
        if(now>"2-1"&&now<"2-5"&&s.endFirst&&!(s.endFirst[lead]>=2))
          add(own>=min+1||pair,"2-1 未留对子，需再来一张主 C 或搭档成对");
        if(now>="3-1"&&s.endTwo)add(s.endTwo[lead]>=2||own>=6,"二阶段末已留对子，或后来已来 6 张");
        if(now>="2-5"&&now<"3-1")add(own>=min+1||pair,"二阶段后半至少再来一张主 C 或搭档成对");
        if(s.level>t.level)add(own>=7,"已过搜牌等级，至少 7 张才继续追");
        action=s.level<t.level?"先留牌，在 "+t.level+" 级再搜":"先稳前排，用利息慢搜，三星后升人口";
      }else{
        window="3-5 至 4 阶段复核 · 7 级搜";
        min=now>="5-1"?8:now>="4-1"?5:4;
        add(now>="3-5"&&s.level===7,"到 3-5 且已升 7 级");
        add(own>=min,lead+" "+own+"/"+min+" 张");
        add(partners.some(n=>count(s,n)>=2),partners.join(" / ")+" 至少一对");
        add(funds.length,"经济或刷新强化"+(funds.length?" · "+funds.join("、"):"尚缺"));
        add(cash>=reserve&&rolls>=4,"扣升级 "+xp+"、补牌 "+missing+" 金，留 30 金后可刷 "+rolls+" 次，至少 4 次");
        action="七级慢搜，先稳二星前排。升八前复核主 C 数量";
      }
      add(items.length,"关键装 "+(items.length?items.join(" / ")+" 已有或可合":requirements.join(" / ")+" 至少一件"));
      if(id==="tc21")add(["正义之手","夜之锋刃","饮血剑"].some(n=>s.made.includes(n)||lab.consume(s.bag,n)),"舞者需续航或夜之锋刃");
      if(id==="tc37")add(s.held.some(n=>n!==lead&&traits(n).includes("天才")),"另有一名天才");
      if(id==="t5")add(s.held.some(n=>n!==lead&&traits(n).includes("花式射手")),"另有一名花式射手");
      if(s.hp<=30)add(own>=7,"血量不足 31，少于 7 张先稳场");
    }else if(completed){
      window="主 C 已三星"; action="停止追主 C，补前排和人口";
    }else{
      window="四阶段以后再定 · "+t.level+" 级找牌";
      add(now>="4-1"&&s.level>=t.level-1,"至少 4-1 且达到 "+(t.level-1)+" 级");
      add(own,lead+"已到手");
      add(t.units.slice(1).some(n=>count(s,n)&&tank(s,n)),"有阵容内前排");
      add(items.length,"已有或能合 "+requirements.join(" / "));
      action="先稳二星，等替换卡到手再转装备";
    }
    if(s.closed)add(false,"商店暂停，暂缓决定");
    const gaps=checks.filter(x=>!x.ok),ready=entry&&!pending&&!gaps.length&&!!rounds.stages[s.index];
    const earlySignal=early>=2||s.endFirst?.[lead]>=2||s.endTwo?.[lead]>=2;
    const interest=own>0||buy>0||!!earlySignal||!!cfg?.augment&&picks.includes(cfg.augment);
    const label=now<"2-1"?"先过渡":ready?(completed?"已追成":cost<=3?"可考虑追三":"可以转入"):
      competition?.blocked?(competition.impossible?"等回池":"同行争抢"):
      pending&&!gaps.length?"等选强化":cost===3&&now<"3-5"?"暂作打工":cost>=4?"后期方向":
      now>="3-1"&&interest?"暂缓追三":interest?"继续观察":"未到窗口";
    const pivot=cfg?.pivot||"先用现有前排和输出过渡，到牌后再换。";
    return {id:t.id,lead,cost,own,visible,buy,min,items,partner,early,earlySignal,funds,checks,gaps,ready,label,
      window,locked,completed,interest,confidence,xp,missing,cash,rolls,competition,support,
      action:ready?action:competition?.blocked?"先保留打工卡，暂停搜"+lead+"。"+pivot:pivot};
  }
  function ordered(s,teams){
    // Full-board fit is only a tiebreaker among candidates that passed all gates.
    const rows=teams.map(team=>({team,...preview(s,team)}));
    const approved=lab.rank(s,rows.filter(x=>x.ready).map(x=>x.team));
    const penalties=new Map(rows.map(r=>[r.id,(r.competition?.penalty||0)+(r.support?.penalty||0)]));
    // Only reorder eligible routes. A low-contest route must still satisfy
    // its own stage, item, augment and economy requirements.
    if(s.lobby)approved.sort((a,b)=>(b.total-penalties.get(b.id))-(a.total-penalties.get(a.id)));
    const interest=r=>Number(!!r.afterBuy)*50+Math.min(9,r.own)*5+r.buy*2+Number(r.earlySignal)*2+Number(!!r.partner)*2+
      Number(!!r.items.length)*2-Number(r.gaps.length)-penalties.get(r.id)*.5;
    if(s.lobby)for(const r of rows)if(r.competition.blocked&&!r.afterBuy){
      const next=approved.find(t=>t.units[0]!==r.lead);
      if(next)r.action="先停搜"+r.lead+"，可转向已满足条件的"+next.name+"。";
    }
    return rows.sort((a,b)=>Number(b.ready)-Number(a.ready)||(a.ready?
      approved.findIndex(t=>t.id===a.id)-approved.findIndex(t=>t.id===b.id):interest(b)-interest(a)));
  }
  // Compare one next craft at a time, not a shopping list that reuses parts.
  function equipment(s,line,preferred){
    const assigned=[],slots={},locked=new Set();
    const target=preferred?.ready?preferred.team:null;
    const extra={};
    function holder(item){
      const tag=emblem(item);
      if(tag){
        const valid=line.units.filter(n=>!locked.has(n)&&(slots[n]||0)<3&&
          !traits(n).includes(tag)&&!extra[n]?.includes(tag));
        const value=n=>(tag==="K/DA"?stars(s,n)*10:0)+stars(s,n)-(slots[n]||0);
        const hero=valid.sort((a,b)=>value(b)-value(a))[0];
        if(hero)(extra[hero]??=[]).push(tag);
        return hero;
      }
      item=baseItem(item);
      const ev=evidence[item];
      if(!ev)return;
      const byRole=line.units.filter(n=>accepts(n,item,s)&&!locked.has(n)&&
        (slots[n]||0)<(item==="窃贼手套"?1:3));
      const score=n=>stars(s,n)*3+H[n].cost*.5+Number(ev.cn.includes(n))+Number(ev.desk.includes(n))+
        (target&&target.units.slice(0,2).includes(n)?5:0)-(slots[n]||0);
      return byRole.sort((a,b)=>score(b)-score(a))[0];
    }
    for(const item of s.made){
      const hero=holder(item);
      assigned.push({item,hero});
      if(!hero)continue;
      slots[hero]=(slots[hero]||0)+1;
      if(baseItem(item)==="窃贼手套")locked.add(hero);
    }
    const list=[];
    for(const [item,ev] of Object.entries(evidence)){
      if(!lab.consume(s.bag,item))continue;
      const hero=holder(item);
      const gear=target?.meta?.gear||target?.preferred||[];
      const fitting=gear.some(g=>g.includes(item));
      const commonEffect=[["日炎斗篷","莫雷洛秘典","红霸符"],["最后的轻语","薄暮法袍"],["离子火花","虚空之杖"]]
        .some(group=>group.includes(item)&&group.some(n=>s.made.includes(n)));
      const options=ev.targets.filter(n=>n!==hero).sort((a,b)=>
        Number(rounds.isOpen(s,b))-Number(rounds.isOpen(s,a))||Number(ev.both.includes(b))-Number(ev.both.includes(a))||
        H[b].cost-H[a].cost);
      const breaksPlan=target&&!assess({...s,bag:lab.consume(s.bag,item),made:[...s.made,item]},target).ready;
      const hold=!hero||commonEffect||breaksPlan||(!fitting&&ev.grade==="偏专用");
      const roleMatch=hero&&(ev.cn.includes(hero)||ev.desk.includes(hero));
      const score=Math.min(8,ev.both.length*2)+Math.min(5,ev.targets.length*.5)+
        (hero?stars(s,hero)*6+H[hero].cost+(roleMatch?3:0):0)+
        (gear[0]?.includes(item)?24:fitting?10:0)-(hold?60:0)-(commonEffect?8:0);
      list.push({item,hero,options,score,hold,ev,reason:!hero?"暂无合适打工卡":commonEffect?"已有同类效果":
        breaksPlan?"会占用关键散件":fitting?"符合已满足条件的路线":ev.grade});
    }
    list.sort((a,b)=>b.score-a.score);
    return {assigned,list};
  }
  // Browse reference combinations without changing the practice hand or focus.
  function transitions(s){
    const slots=rounds.visibleShop(s);
    return boards.map(b=>{
      const held=b.units.filter(n=>count(s,n));
      const missing=b.units.filter(n=>!count(s,n));
      const visible=missing.filter(n=>slots.includes(n)).sort((a,b)=>H[a].cost-H[b].cost);
      let budget=s.gold,room=s.mode==="random"?rounds.space(s):Infinity;
      const affordable=visible.filter(n=>{
        if(H[n].cost>budget||room<=0)return false;
        room--;
        budget-=H[n].cost;return true;
      });
      const mock={...s,owned:{...s.owned,...Object.fromEntries(missing.map(n=>[n,1]))}};
      const tags=traitList(mock,b.units).map(x=>x.step+" "+x.name);
      const order=(a,b)=>stars(s,b)-stars(s,a)||H[b].cost-H[a].cost;
      const front=b.units.filter(n=>tank(s,n)).sort(order)[0];
      const damage=b.units.filter(n=>!tank(s,n)).sort(order)[0];
      const locked=missing.filter(n=>!rounds.isOpen(s,n));
      return {...b,held,missing,locked,affordable,price:s.gold-budget,tags,front,damage};
    }).sort((a,b)=>b.held.length-a.held.length||b.affordable.length-a.affordable.length||
      a.locked.length-b.locked.length||a.price-b.price);
  }
  function preview(s,t){
    const r=assess(s,t);
    const slots=rounds.visibleShop(s);
    if(r.ready||!slots.length)return r;
    // Up to five visible slots. Test affordable subsets in price order.
    const wanted=[r.lead,...(rule[family(t)]?.pair||t.units.slice(1,4))];
    const plans=[{slots:[],price:0}];
    for(const [i,n] of slots.entries())if(wanted.includes(n)){
      for(const p of plans.slice())if(p.price+H[n].cost<=s.gold)
        plans.push({slots:[...p.slots,i],price:p.price+H[n].cost});
    }
    for(const p of plans.slice(1).sort((a,b)=>a.price-b.price)){
      const order=rounds.purchaseOrder(s,p.slots);
      if(!order)continue;
      const next=order.reduce((state,i)=>rounds.act(state,"buy",i),s);
      if(assess(next,t).ready)return {...r,afterBuy:true,purchases:order.map(i=>slots[i]),price:p.price};
    }
    return r;
  }
  return {rule,stars,stage,tank,role,traitList,accepts,baseItem,tankItem,emblem,board,pressure,early,shop,levelCost,assess,ordered,equipment,evidence,preview,analogue,supports,transitions};
})();
