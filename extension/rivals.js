// Shared seats use the same legal actions and reservations as the player.
// get() below retains independent practice opponents for legacy saves.
const rivals=(()=>{
  const {heroes:H}=catalog;
  const fights=rounds.stages.flatMap((r,i)=>r.kind==="pvp"?[i]:[]);
  const tags=Object.fromEntries(Object.entries(H).map(([n,h])=>[n,h.traits.split(" / ")]));
  const cost=n=>H[n].cost;
  function mix(seed,k){
    let x=(seed+Math.imul(k,0x9e3779b9))>>>0;
    x=Math.imul(x^(x>>>16),0x21f0aaad);
    x=Math.imul(x^(x>>>15),0x735a2d97);
    return (x^(x>>>15))>>>0;
  }
  // Shuffle each block without facing anyone from the last four encounters.
  function opponent(seed,index){
    const recent=[];
    let pool=[];
    for(const i of fights){
      if(!pool.length)pool=[1,2,3,4,5,6,7];
      const options=pool.filter(id=>!recent.includes(id));
      const id=options[mix(seed,i+40)%options.length];
      if(i===index)return id;
      pool.splice(pool.indexOf(id),1);
      recent.push(id);
      if(recent.length>4)recent.shift();
    }
    throw Error("仅玩家对战可匹配陪练");
  }
  const best=(choices,value)=>choices.slice().sort((a,b)=>value(b)-value(a))[0];
  function augment(s,name){
    const a=lab.augments[name];
    const resources=rounds.effects[name]||rounds.gifts[name]||a.grants.length;
    return ({S:4,A:3,B:2,C:1}[a.stage[opening.stage(s)]]||0)+Number(!!resources)*2-Number(!!a.conditional);
  }
  const lines=lab.templates.filter(t=>cost(t.units[0])<=3);
  const lineById=Object.fromEntries(lines.map(t=>[t.id,t]));
  const fallback=Object.fromEntries(lines.filter(t=>t.units.includes("萨勒芬妮")).map(t=>
    [t.id,lab.variants.find(v=>v.parent===t.id&&!v.units.includes("萨勒芬妮"))]));
  // Speculative copies are allowed before a commitment, but paid rerolls
  // require all the usual stage, item, economy and partner conditions.
  function reassess(s){
    if(!s.seat)return s;
    const id=opening.stage(s),old=s.chase;
    let next=null,high=-Infinity;
    if(id>="2-1"&&id<"5-5")for(const t of lines){
      const n=t.units[0],own=s.owned[n]||0,c=cost(n);
      if(own<2||own>=9||s.level>t.level||s.hp<=30&&own<7)continue;
      if(id>="5-1"&&own<8||id>="4-1"&&own<(c===1?7:5))continue;
      const seen=s.observed?.[n];
      if(seen&&(seen.held>rounds.copies(n)-9||seen.max>=4&&own<=seen.max+1&&own<8))continue;
      // After missing the unlock window, recheck a genuine alternate board
      // with the same lead. Other gates, including partner stars, still apply.
      const route=id>="2-4"&&!rounds.isOpen(s,"萨勒芬妮")&&fallback[t.id]||t;
      const r=opening.assess(s,route),cfg=opening.rule[t.id];
      if(cfg?.augment&&!Object.values(s.picks).includes(cfg.augment))continue;
      if(c===3&&!r.funds.length)continue;
      const backing=Object.values(s.picks).some(a=>opening.supports(a,t.id));
      if(!r.ready&&(!r.items.length&&!r.partner||!backing&&own<3))continue;
      // Paying for copies can put cash below the entry threshold. Do not
      // abandon a confirmed line solely because it has already spent gold.
      const active=r.ready||old?.id===t.id&&old.active&&r.gaps.every(g=>
        g.text.startsWith("扣升级")||g.text.startsWith(n+" ")&&own>=r.min-1);
      const score=own+(active?20:0)+(old?.id===t.id?4:0)+Number(!!r.partner)+Math.min(r.items.length,2);
      if(score>high){next={id:t.id,route:route.id,lead:n,level:t.level,active:!!active};high=score}
    }
    s={...s,chase:next};
    // On a pivot keep the two-star holder, returning surplus base copies.
    if(old&&old.lead!==next?.lead){
      const n=old.lead;
      while(s.owned[n]>3&&s.owned[n]<9)s=lab.act(s,"sell",n);
    }
    return s;
  }
  // Only unlock conditions provable from the actual field, assigned items,
  // streak or inventory. No invented casts, kills, or cumulative damage.
  function unlockField(s){
    if(!s.seat||s.index<3)return s;
    const line=opening.board(s),gear={};
    for(const {hero} of opening.equipment(s,line).assigned)if(hero)gear[hero]=(gear[hero]||0)+1;
    const any=(names,num)=>line.units.some(n=>gear[n]>=num&&tags[n].some(t=>names.includes(t)));
    const count=(names,stars=false)=>line.units.reduce((v,n)=>v+
      (tags[n].some(t=>names.includes(t))?(stars?opening.stars(s,n):1):0),0);
    const gates={
      可酷伯:!!gear.吉格斯,提伯斯:!!gear.安妮,艾希:any(["海之歌"],2),
      莎弥拉:any(["古典乐","非主流","花式射手"],2),金克丝:any(["离子火花","音乐制作人"],3),
      伊芙琳:count(["K/DA","非主流"])>=3,凯尔:count(["五杀乐队","迅击鼓手"])>=4,
      拉露恩:count(["心之钢","天才"])>=4,扎克:count(["海之歌","主宰"])>=5,
      薇恩:count(["摇滚恶魔","花式射手"],true)>=5,亚索:count(["真实伤害","舞者"],true)>=6,
      莫德凯撒:count(["五杀乐队"],true)>=9,厄斐琉斯:true,洛:true
    };
    for(const [n,met] of Object.entries(gates))if(met&&!rounds.unlockBlock(s,n))s=lab.act(s,"unlock",n);
    return s;
  }
  // Cheap estimate for bench choices. The final field is chosen by opening.board.
  function priorities(s){
    const late=s.level>=7;
    const plan=s.seat&&lineById[s.chase?.id];
    const route=plan&&fallback[plan.id]?.id===s.chase.route?fallback[plan.id]:plan;
    const base=n=>cost(n)+(late?2.5:4)*Math.max(0,opening.stars(s,n)-1)+
      (!plan?0:n===s.chase.lead?12:opening.rule[plan.id].pair.includes(n)?3:route.units.includes(n)?1:0);
    const anchors=s.held.slice().sort((a,b)=>base(b)-base(a)).slice(0,s.level);
    const tanks=anchors.filter(n=>opening.tank(s,n));
    return n=>{
      const overlap=anchors.filter(m=>m!==n&&tags[m].some(t=>tags[n].includes(t))).length;
      const balance=opening.tank(s,n)?tanks.length<2:tanks.length===anchors.length;
      return base(n)+Math.min(3,overlap)*(late?0.55:0.8)+(balance?1.5:0);
    };
  }
  function trim(s){
    // Reserve space for drops. Sell low-value singles before pairs and upgrades.
    while(s.held.length>s.level+2||rounds.space(s)<2){
      const score=priorities(s);
      const sell=best(s.held,n=>-score(n)-(s.owned[n]%3===2?1.5:0));
      s=lab.act(s,"sell",sell);
    }
    return s;
  }
  function shop(s,stage){
    for(let pass=0;pass<5;pass++){
      const score=priorities(s);
      const cutoff=s.held.map(score).sort((a,b)=>b-a)[s.level-1];
      const value=n=>{
        const held=s.owned[n]||0;
        if(s.seat&&s.chase?.lead===n&&held<9){
          if(s.chase.active||held===8)return 60;
          if(held<5&&(held<3||s.gold>=10+cost(n)))return 35;
        }
        if(held===2||held===8)return 30+score(n);
        if(held>=3)return 0;
        if(cutoff===undefined)return held?1:20+score(n)-cost(n)*.5;
        const fit=score(n)-cutoff;
        const pair=held===1||s.shop.filter(x=>x===n).length>1;
        const interest=s.gold<=50&&Math.floor((s.gold-cost(n))/10)<Math.floor(s.gold/10);
        if(s.seat&&s.chase?.active&&interest&&fit<2)return 0;
        return fit+(pair?1.5:-.4)-(interest&&stage<5?1:0);
      };
      const buy=best(s.shop.filter(n=>n&&cost(n)<=s.gold&&rounds.canFit(s,n)),value);
      if(!buy||!(value(buy)>0))break;
      s=lab.act(s,"buy",s.shop.indexOf(buy));
    }
    return trim(s);
  }
  const pick=s=>best(lab.offers(s),name=>augment(s,name)+Number(!!s.seat&&lines.some(t=>
    s.owned[t.units[0]]>=2&&opening.supports(name,t.id)))*2);
  function gearValue(s,item){
    const team=s.seat&&lineById[s.chase?.id];
    if(!team)return 0;
    const gear=team.meta.gear[0];
    if(gear.includes(item))return 6;
    const parts=[...s.bag,item];
    return gear.some(n=>catalog.recipes[n]?.includes(item)&&lab.consume(parts,n))?4:0;
  }
  function draft(s,options){
    const score=priorities(s);
    return best(options,x=>score(x.unit)+gearValue(s,x.item)+(s.owned[x.unit]===2||s.owned[x.unit]===8?6:0));
  }
  function prepare(s){
    if(rounds.pending(s))s=lab.choose(s,pick(s));
    if(!rounds.planning(s)||s.closed)return s;
    const id=rounds.stages[s.index].id,stage=+id[0],tempo=s.initialSeed%2;
    s=reassess(s);
    const pace=id>="6-2"?10:id>=(tempo?"5-2":"5-5")?9:id>=(tempo?"4-2":"4-5")?8:
      id>=(tempo?"3-5":"4-1")?7:id>="3-2"?6:id>="2-5"?5:id>=(tempo?"2-1":"2-3")?4:3;
    const goal=s.seat&&s.chase?.active?Math.min(pace,s.chase.level):pace;
    const reserve=stage<3?3:stage===3?15:stage===4?10:5;
    let target=goal;
    while(s.level<target&&s.gold<opening.levelCost(s,target)+reserve)target--;
    if(stage>=2){
      while(s.level<target)s=lab.act(s,"xp");
    }
    s=reassess(shop(trim(s),stage));
    const chase=s.seat&&s.chase?.active&&s.level===s.chase.level?s.chase.lead:null;
    const floor=chase?(s.hp<=35||s.owned[chase]>=8?30:stage>=4?40:50):s.level<goal?60:stage>=6?5:stage>=5?30:50;
    for(let k=0;k<(chase?6:3);k++){
      if(chase&&s.owned[chase]>=9)break;
      if(!s.free&&!(chase?s.gold>=floor+2+cost(chase):s.level>=7&&s.gold>=floor+4))break;
      s=shop(lab.act(s,"roll"),stage);
    }
    for(const tool of s.tools.slice()){
      if(!["英雄复制器","次级英雄复制器"].includes(tool))continue;
      const n=best(s.held.filter(n=>(s.owned[n]===2||n===chase&&s.owned[n]===8)&&rounds.available(s,n)>0&&
        (tool==="次级英雄复制器"?cost(n)<=3:cost(n)>=4||n===chase)),n=>cost(n)+(n===chase?10:0));
      if(n)s=lab.act(s,"duplicate",[tool,n]);
    }
    while(s.anvils.length)s=rounds.forge(s,best(s.anvils[0],item=>gearValue(s,item)));
    if(stage>=2&&s.bag.length>=2){
      const line=opening.board(s);
      while(s.bag.length>=2){
        const team=s.seat&&lineById[s.chase?.id];
        const list=opening.equipment(s,line).list;
        const next=(team&&list.find(x=>x.hero&&team.meta.gear[0].includes(x.item)))||
          list.find(x=>x.hero&&(!x.hold||s.bag.length>=4||stage>=4));
        if(!next)break;
        s=lab.craft(s,next.item);
      }
    }
    return reassess(unlockField(s));
  }
  function settle(s){
    const r=rounds.stages[s.index];
    if(r.kind==="carousel"){
      const pick=draft(s,s.carousel);
      return lab.advance(s,s.carousel.indexOf(pick));
    }
    // Only the income/streak matters here. These are sparring partners,
    // so independent simulated results never eliminate or rank them.
    if(r.kind==="pvp")return lab.advance(s,mix(s.initialSeed,s.index+80)%2?"win":"loss",0);
    return lab.advance(s);
  }
  // Keep only the most recent prepared round per partner. Rebuild from
  // scratch on rewind. Never return the cache itself or draw the next shop.
  const cache=new Map();
  function get(initialSeed,index){
    if(!Number.isInteger(initialSeed)||initialSeed<0||initialSeed>4294967295)throw Error("种子无效");
    const id=opponent(initialSeed,index),seed=mix(initialSeed,id);
    const saved=cache.get(seed);
    const prior=saved&&saved.index<=index?saved:rounds.randomStart(seed);
    const log=prior.log.slice();
    let s={...prior,log:[]};
    while(s.index<index){
      s=settle(s);
      log.push(s.log.pop());
      s=prepare(s);
    }
    s.log=log;
    cache.set(seed,s);
    if(cache.size>7)cache.delete(cache.keys().next().value);
    return {id,state:structuredClone(s)};
  }
  return {get,prepare,pick,draft,mix};
})();
