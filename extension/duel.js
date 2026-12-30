// Offline attrition estimate. No target lineup, shop, future resource,
// client state or tier-list score enters combat.
const duel=(()=>{
  const H=catalog.heroes;
  const baseDamage=s=>rounds.stageDamage(opening.stage(s));
  const glove=n=>n.endsWith("窃贼手套");
  const effects=new Set(["飞升","部分飞升","玻璃大炮 II","源计划上行链路","源计划植入","甜点","浓缩咖啡",
    "成吨的属性","成吨的属性！","幸运手套+","救生员值班中","应急护盾","星界赐福","星界赐福 II","星界赐福 III"]);
  // One stream per side and round. Changing a purchase never rerolls the matchup.
  function variation(seed,index,side){
    let x=seed^Math.imul(index+1,0x9e3779b9)^Math.imul(side+1,0xa184be71);
    x=Math.imul(x^(x>>>16),0x7feb352d);
    x=Math.imul(x^(x>>>15),0x846ca68b);
    return ((x^(x>>>16))>>>0)%21-10;
  }
  function planning(s){
    if(s.mode!=="random"||rounds.stages[s.index]?.kind!=="pvp"||!s.hp)throw Error("仅随机对局的玩家战可推演");
    if(!rounds.planning(s))throw Error("请先选择强化");
  }
  function prepare(s,units=opening.board(s).units,holders){
    planning(s);
    if(!Array.isArray(units)||units.length>s.level||new Set(units).size!==units.length||
      units.some(n=>!s.held.includes(n)||!s.owned[n]))throw Error("请从持有的棋子中上场，每种至多一人");
    holders??=opening.equipment(s,{units}).assigned.map(a=>a.hero||"");
    if(!Array.isArray(holders)||holders.length!==s.made.length)throw Error("成装数量不匹配");
    const cards=units.map(n=>({n,star:opening.stars(s,n),gear:[]}));
    const spare=[],extra={};
    for(const [i,n] of holders.entries()){
      const item=s.made[i];
      if(!n){spare.push(item);continue}
      const unit=cards.find(u=>u.n===n);
      if(!unit)throw Error("请把装备交给已上场的棋子");
      if(unit.gear.length>=3||unit.gear.some(glove)||glove(item)&&unit.gear.length)
        throw Error(n+" 最多携带三件成装，窃贼手套独占装备栏");
      const tag=opening.emblem(item);
      if(tag){
        if(H[n].traits.split(" / ").includes(tag)||extra[n]?.includes(tag))throw Error(n+" 已拥有"+tag+"羁绊");
        (extra[n]??=[]).push(tag);
      }
      unit.gear.push(item);
    }
    const active=opening.traitList(s,units,extra);
    return {cards,holders,spare,active,traits:active.map(t=>t.step+" "+t.name)};
  }
  function side(s,field,jitter){
    const buffs=Object.values(s.picks).filter(n=>effects.has(n));
    const has=n=>buffs.includes(n);
    const gearCount=s.made.length-field.spare.length;
    const flat=has("成吨的属性！")?8:has("成吨的属性")?4:0;
    const vamp=has("星界赐福 III")?.25:has("星界赐福 II")?.18:has("星界赐福")?.12:0;
    const traits=field.active;
    const synergy=1+Math.min(.28,traits.reduce((v,t)=>v+(t.step>=2?.018*t.step:0),0));
    const formation=field.cards.map(({n,star,gear})=>{
      const h=H[n],a=h.stats,tank=opening.tank(s,n),front=tank||a.range<=2;
      const implant=gear.length>0&&has("源计划植入");
      const link=gear.length>0&&has("源计划上行链路");
      const glass=!front&&has("玻璃大炮 II");
      // Missing HP values are retained as null in the snapshot.
      const hp=a.hp??((front?700:450)+h.cost*80);
      let life=hp*[0,1,1.8,3.24][star]+flat*11+100*(Number(link)+Number(implant))+(has("甜点")?16*gearCount:0);
      const armor=(a.armor+a.magicResist)/2+flat+(has("应急护盾")?25:0);
      life*=(1+armor/100)*(glass?.8:1)*(tank?1.20:1)*(1+vamp*.60);
      // Blended output includes an allowance for abilities, without spell data.
      let rate=(a.damage*a.attackSpeed+30+8*h.cost)*(tank?.75:front?1:1.1)*[0,1,1.55,2.45][star];
      rate*=(1+flat/100)**2*(glass?1.25:1)*(link?1.09:1)*(implant?(h.role.startsWith("AD")?1.13:1.05):1);
      for(const item of gear){
        const scale=opening.accepts(n,item,s)?1:.58;
        const kind=catalog.items[item].kind;
        const value=kind==="纹章"?0:scale*(kind==="光明"?.48:.30);
        if(glove(item)){
          const v=kind==="光明"?1.40:has("幸运手套+")?1.34:1.22;
          life*=v;rate*=v;
        }else if(opening.tankItem(item))life*=1+value;
        else if(tank||["泰坦的坚决","饮血剑","正义之手","夜之锋刃"].includes(opening.baseItem(item))){
          life*=1+value*.55;rate*=1+value*.45;
        }else rate*=1+value;
      }
      return {n,front,life:life*synergy,rate:rate*synergy};
    });
    // Most durable front unit absorbs focused damage first. Use stable
    // ties so reordering a selection is inert.
    formation.sort((a,b)=>Number(b.front)-Number(a.front)||b.life-a.life||(a.n<b.n?-1:1));
    const total=k=>formation.reduce((v,u)=>v+u[k],0);
    const early=has("浓缩咖啡")?1.06:1;
    const late=(has("浓缩咖啡")?1.18:1)*(has("飞升")?1.35:has("部分飞升")?1.2:1);
    const report={cards:field.cards,traits:field.traits,spare:field.spare,buffs,level:s.level,
      front:formation.filter(u=>u.front).length,life:Math.round(total("life")),rate:Math.round(total("rate")*early),jitter};
    return {formation,report,output:t=>total("rate")*(t>=12?late:early)*(1+jitter/100)};
  }
  function fight(a,b){
    // Each step either crosses the 12 second boundary or removes a unit.
    let t=0;
    const trace=[];
    while(a.formation.length&&b.formation.length){
      const x=a.formation[0],y=b.formation[0],left=a.output(t),right=b.output(t);
      const tx=x.life/right,ty=y.life/left;
      if(t<12&&Math.min(tx,ty)>12-t){
        x.life-=right*(12-t);y.life-=left*(12-t);t=12;
        continue;
      }
      const dt=Math.min(tx,ty);
      t+=dt;
      // Resolve exact simultaneous final deaths in favour of the defender.
      const lost=tx<=ty?a:b;
      x.life=Math.max(0,x.life-right*dt);y.life=Math.max(0,y.life-left*dt);
      const unit=lost.formation.shift();
      trace.push([Math.round(t*10)/10,lost===a?0:1,unit.n]);
    }
    const win=a.formation.length>0;
    const alive=(win?a:b).formation.map(u=>u.n);
    return {win,alive,trace};
  }
  function match(s,state,seed,index,left,right,units,holders){
    const a=side(s,prepare(s,units,holders),variation(seed,index,left));
    const b=side(state,prepare(state,state.field),variation(seed,index,right));
    return {...fight(a,b),home:a.report,away:b.report};
  }
  function resolve(s,units,holders){
    if(s.lobby){
      planning(s);
      return lobby.advance(s,"auto",0,units,holders);
    }
    const field=prepare(s,units,holders);
    const {id,state}=rivals.get(s.initialSeed,s.index);
    const a=side(s,field,variation(s.initialSeed,s.index,0));
    const b=side(state,prepare(state),variation(s.initialSeed,s.index,1));
    const {win,alive,trace}=fight(a,b);
    const base=baseDamage(s);
    const next=rounds.advance(s,win?"win":"loss",win?0:base+alive.length);
    next.log.at(-1).battle={id,home:a.report,away:b.report,base,alive,trace};
    return next;
  }
  return {prepare,match,resolve,baseDamage,effects};
})();
