// All stages refer to synthetic exercises. No connection to a game client.
const lab = (() => {
  const {heroes,recipes} = catalog;
  const parts = ["暴风大剑","反曲之弓","无用大棒","女神之泪","拳套","锁子甲","负极斗篷","巨人腰带","金铲铲","金锅锅"];
  const templates = [
    ["法师 · 玛尔扎哈","玛尔扎哈 阿木木 拉露恩 艾克 布隆 蕾欧娜",7],
    ["迅击 · 艾希","艾希 安妮 璐璐 扎克 塔里克 约里克",6],
    ["格斗 · 佛耶戈","佛耶戈 盖伦 阿木木 贝蕾亚 亚索 永恩",7],
    ["后排 · 霞","霞 孙悟空 李青 迦娜 厄运小姐 蒙多医生",8],
    ["编舞 · 阿狸","阿狸 盖伦 奈德丽 蒙多医生 芮尔 蕾欧娜",9],
    ["双核 · 德莱文","德莱文 布隆 卡莎 斯维因 崔斯特 薇恩",7],
    ["护卫 · 萨勒芬妮","萨勒芬妮 内瑟斯 贾克斯 蔚 蕾欧娜 奎桑提",6],
    ["K/DA · 奇亚娜","奇亚娜 古拉加斯 伊芙琳 阿萝拉 格雷福斯 艾克",6]
  ].map(([name,list,level],i)=>({id:"t"+i,name,units:list.split(" "),level}));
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
  const augments = {
    "耐心学习":["升级","赢得 2 经验，输得 3 经验。","适合需要尽快提升人口的路线。"],
    "DD街区":["追星","每轮一次免费刷新，获得 2 金。","适合在低等级持续寻找同名牌。"],
    "存心失利":["过渡","失败后获得 2 金和一次免费刷新。","只有输掉对战才有补偿，需留意血量。"],
    "投资策略 II":["升级","获得 6 金，利息上限增加 2。","适合有空间存钱、需要更高人口的队伍。"],
    "连败连胜才能连鸡":["过渡","连胜或连败计数翻倍，获得 2 金。","适合观察战斗节奏，切勿把连胜视作必然。"],
    "法杖溢流":["法系","获得 4 个无用大棒，另有攻速效果。","偏向能消化大棒的法系路线。"],
    "升级咯！":["升级","立刻获得 8 经验，买经验额外获得 2 点。","尚需多次买经验时更有用。"],
    "棱彩门票":["追星","每次刷新有 45% 概率获得免费刷新。","手里已有多张同名牌时可继续追星。"],
    "对冲基金":["储蓄","获得 22 金，利息上限提高到 10。","能保留高额存款时更容易发挥。"]
  };
  const stages=[
    ["1-2",[2]],["1-3",[3]],["1-4",[7]],
    ["2-1",null,["耐心学习","DD街区","存心失利"]],
    ["2-7",[0,4]],["3-2",null,["投资策略 II","连败连胜才能连鸡","法杖溢流"]],
    ["3-7",[5,6]],["4-2",null,["升级咯！","棱彩门票","对冲基金"]],
    ["4-7",[2,1]],["5-7",[0,3]],["6-7",[5,7]]
  ];
  const starts = [
    ["法系开局","阿木木 妮蔻 佐伊 璐璐", [2,3,7]],
    ["物理开局","韦鲁斯 布隆 卡莎 卢锡安",[0,4,1]],
    ["前排开局","阿木木 奥拉夫 瑟提 佛耶戈",[5,6,0]]
  ];
  // Scripted snapshots update the practice inventory between checkpoints.
  const additions = {
    4:["拉露恩 艾克","德莱文 斯维因","贝蕾亚 亚索"],
    6:["阿狸 盖伦","薇恩 霞","盖伦 永恩"],
    8:["玛尔扎哈 蕾欧娜","孙悟空 迦娜","洛克 奎桑提"],
    9:["蒙多医生 芮尔","厄运小姐 蒙多医生","扎克 约里克"]
  };
  function advance(state){
    const next=structuredClone(state);
    next.index++;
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
  function choose(s,name){
    if(!stages[s.index]?.[2]?.includes(name)||s.picks[s.index])throw Error("强化选择无效");
    const out=structuredClone(s);
    out.picks[s.index]=name;
    if(name==="法杖溢流")out.bag.push(...Array(4).fill(parts[2]));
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
      kits[k===0?type(t.units[0]):"坦克"].split(" ").forEach((item,i)=>{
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
  function fit(t,pick,s){
    const tag=augments[pick][0], high=t.level>=8;
    if(tag==="追星")return high?1:6;
    if(tag==="升级")return high?6:2;
    if(tag==="法系")return ["法系","法术","法战"].includes(type(t.units[0]))?6:1;
    if(tag==="储蓄")return high?5:3;
    if(pick==="存心失利")return s.index===3?3:1;
    return 3;
  }
  function rank(s,teams){
    return teams.map(t=>{
      const {score,plan}=gear(s,t), held=t.units.filter(n=>s.held.includes(n));
      const core=held.reduce((n,u)=>n+(u===t.units[0]?10:u===t.units[1]?6:2),0);
      const synergy=Object.values(s.picks).reduce((sum,p)=>sum+fit(t,p,s),0);
      return {...t,plan,held,gear:Math.round(score),core,synergy,total:Math.round(score)+core+synergy};
    }).sort((a,b)=>b.total-a.total);
  }
  return {parts,templates,augments,stages,starts,start,advance,choose,consume,craft,rank,fit,type,gear};
})();
