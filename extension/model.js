// All stages refer to synthetic exercises. No connection to a game client.
const lab = (() => {
  const {heroes,recipes} = catalog;
  const parts = ["暴风大剑","反曲之弓","无用大棒","女神之泪","拳套","锁子甲","负极斗篷","巨人腰带","金铲铲","金锅锅"];
  const templates = catalog.meta.teams;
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
  const stages=[
    ["1-2",[2]],["1-3",[3]],["1-4",[7]],
    ["2-1",null,["潘朵拉的装备 II","时间跳跃","DD街区"]],
    ["2-7",[0,4]],["3-2",null,["飞升","玻璃大炮 II","叫嚣着狂乱的极致"]],
    ["3-7",[5,6]],["4-2",null,["男爵幻域","法杖溢流","大剑溢流"]],
    ["4-7",[2,1]],["5-7",[0,3]],["6-7",[5,7]]
  ];
  const starts = [
    ["法系开局","阿木木 妮蔻 佐伊 璐璐", [2,3,7]],
    ["物理开局","韦鲁斯 布隆 卡莎 卢锡安",[0,4,1]],
    ["护卫追三","贾克斯 内瑟斯 莉莉娅 凯南",[5,6,0]]
  ];
  // Scripted snapshots update the practice inventory between checkpoints.
  const additions = {
    4:["拉露恩 艾克","德莱文 斯维因","萨勒芬妮 奎桑提"],
    6:["阿狸 盖伦","薇恩 霞","蕾欧娜 蔚"],
    8:["玛尔扎哈 蕾欧娜","孙悟空 迦娜","洛克 奎桑提"],
    9:["蒙多医生 芮尔","厄运小姐 蒙多医生","扎克 约里克"]
  };
  function advance(state){
    const next=structuredClone(state);
    next.index++;
    delete next.beforePick;
    const event=stages[next.index];
    if(!event)return next;
    next.newUnits=additions[next.index]?.[next.scenario].split(" ")||[];
    next.held=[...new Set([...next.held,...next.newUnits])];
    if(event[1]){
      const drop=next.index<3?[starts[next.scenario][2][next.index]]:event[1];
      next.loot=drop.map(i=>parts[i]);
      next.bag.push(...next.loot);
    }else next.loot=[];
    return next;
  }
  function start(scenario=0, index=3){
    let s={index:-1,scenario,bag:[],made:[],picks:{},held:starts[scenario][1].split(" "),focus:""};
    while(s.index<index)s=advance(s);
    return s;
  }
  function offers(s){
    if(s.offers?.[s.index])return s.offers[s.index];
    const defaults=stages[s.index]?.[2]||[];
    const pool=available(s);
    const used=new Set(defaults);
    return defaults.map(n=>{
      if(pool.includes(n))return n;
      const replacement=pool.find(k=>!used.has(k)&&augments[k].rarity===augments[n].rarity);
      used.add(replacement);
      return replacement;
    });
  }
  function available(s){
    const round=stages[s.index]?.[0];
    const used=Object.entries(s.picks).filter(([i])=>+i!==s.index).map(([,n])=>n);
    const incompatible=["DD街区","DD街区+","贸易中心"];
    return Object.keys(augments).filter(n=>augments[n].rounds.includes(round)&&!used.includes(n)&&
      !(incompatible.includes(n)&&used.some(p=>incompatible.includes(p))));
  }
  function setOffers(s,names){
    if(s.picks[s.index]||names.length!==3||new Set(names).size!==3||
       !names.every(n=>available(s).includes(n))||new Set(names.map(n=>augments[n].rarity)).size!==1)
      throw Error("请选择当前轮次三个不同的同级强化");
    return {...s,offers:{...s.offers,[s.index]:names.slice()}};
  }
  function choose(s,name){
    if(!offers(s).includes(name)||s.picks[s.index])throw Error("强化选择无效");
    const out=structuredClone(s);
    out.beforePick={bag:s.bag.slice(),made:s.made.slice(),focus:s.focus};
    out.picks[s.index]=name;
    out.bag.push(...augments[name].grants.map(i=>parts[i]));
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
    const left=consume(s.bag,item);
    if(!left)throw Error("散件不足");
    return {...s,bag:left,made:[...s.made,item]};
  }
  // Search jointly across two equipment holders. Every item and part is consumed at most once.
  function gear(s,t){
    const options=[];
    for(let k=0;k<2;k++){
      const preferred=t.meta?.gear[k]||[];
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
    if(a.links)return a.links[t.id]>=75?10:0;
    return a.routes.includes(t.id)?6:0;
  }
  function advise(s,name){
    const a=augments[name];
    const after=choose(s,name);
    const routes=rank(after,templates.filter(t=>fit(t,name)>0));
    const pinned=templates.find(t=>t.id===s.focus);
    const mismatch=pinned&&!fit(pinned,name);
    // Compare the opportunity cost before granting any components.
    const baseline=rank(s,templates);
    const viable=baseline.find(t=>fit(t,name)>0);
    const pivot=!pinned&&viable&&baseline[0].total-viable.total>=10;
    const round=stages[s.index][0],grade=a.stage[round];
    if(a.links){
      const supported=routes.filter(t=>a.links[t.id]>=75);
      const match=supported.find(t=>pinned?t.id===pinned.id:s.held.includes(t.units[0]));
      if(match)supported.sort((x,y)=>Number(y===match)-Number(x===match));
      else supported.sort((x,y)=>a.links[y.id]-a.links[x.id]);
      const tier=!supported.length?2:match?0:1;
      const note=match?"追三星 · "+match.name:mismatch?"锁定路线不靠低费追三":"二费追三优先";
      return {tier,label:["优先拿","看条件","不推荐"][tier],grade,note,routes:supported.slice(0,2)};
    }
    const low=grade==="C";
    const tier=!routes.length||low?2:grade==="B"||a.conditional||mismatch||pivot?1:0;
    const note=!routes.length?"强势库暂无匹配":mismatch?"偏离锁定阵容":pivot?"转阵成本高":
      low?"本轮评级偏低":a.conditional?"有额外前提":grade==="B"?"按阵容选择":"本轮评级靠前";
    return {tier,label:["优先拿","看条件","不推荐"][tier],grade,note,routes:routes.slice(0,2)};
  }
  function rank(s,teams){
    return teams.map(t=>{
      const {score,plan}=gear(s,t), held=t.units.filter(n=>s.held.includes(n));
      const core=held.reduce((n,u)=>n+(u===t.units[0]?10:u===t.units[1]?6:2),0);
      const synergy=Object.values(s.picks).reduce((sum,p)=>sum+fit(t,p,s),0);
      return {...t,plan,held,gear:Math.round(score),core,synergy,total:Math.round(score)+core+synergy};
    }).sort((a,b)=>b.total-a.total||(b.meta?.score||0)-(a.meta?.score||0));
  }
  return {parts,templates,augments,stages,starts,start,advance,offers,setOffers,available,advise,choose,consume,craft,rank,fit,type,gear};
})();
