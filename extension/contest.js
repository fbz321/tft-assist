// Public board information guides decisions. Shop reservations only enter
// the mathematical roll-down, never the opponent's inferred game plan.
const contest=(()=>{
  const {heroes:H,rules}=catalog;
  const tier=n=>Math.min(H[n].cost,5);
  const pool=Array.from({length:6},(_,i)=>Object.keys(H).filter(n=>tier(n)===i));
  const goalFor=n=>tier(n)<=3?9:3;
  const dedicated={吉格斯:"刷新.exe",雷克顿:"救生员值班中",奇亚娜:"丶掷骰犭王人灬",妮蔻:"叫嚣着狂乱的极致"};
  const byLead=new Map();
  for(const team of lab.templates){
    const n=team.units[0];
    if(!byLead.has(n))byLead.set(n,[]);
    byLead.get(n).push(team);
  }

  // A pair held for transition still removes copies. It takes a deliberate
  // investment or a matching field and gear to classify it as competition.
  function info(s,n,team){
    const siblings=byLead.get(n)||[];
    const teams=team&&!siblings.includes(team)?[team,...siblings]:siblings;
    const goal=goalFor(n),own=s.owned[n]||0,total=rules.copies[tier(n)];
    const owners=[];
    let held=0;
    for(const bot of s.lobby?.bots||[]){
      const count=bot.owned?.[n]||0;
      if(!(bot.hp>0)||!count)continue;
      held+=count;
      const field=!!bot.field?.includes(n);
      const special=!!dedicated[n]&&Object.values(bot.picks||{}).includes(dedicated[n]);
      let overlap=0,items=0;
      let rival=count>=(goal===9?4:3)||field&&special;
      // All supporting clues must come from the same route, not a union
      // of mutually incompatible builds that happen to share this lead.
      if(field)for(const t of teams){
        const partners=t.units.slice(1).filter(h=>bot.field.includes(h)).length;
        const gear=t.meta?.gear?.[0]||t.preferred?.[0]||[];
        const matching=(bot.made||[]).filter(x=>gear.includes(opening.baseItem(x))).length;
        const supported=count>=3&&partners>=2||count>=2&&partners>=1&&matching>=1&&
          (count>=3||goal===3||partners>=2);
        if(supported||partners>overlap||partners===overlap&&matching>items){
          overlap=partners;items=matching;
        }
        if(supported){rival=true;break}
      }
      owners.push({seat:bot.seat,count,field,overlap,items,rival});
    }
    owners.sort((a,b)=>b.count-a.count||a.seat-b.seat);
    const peers=owners.filter(o=>o.rival),rivals=peers.map(o=>o.seat);
    const outside=held+(s.outside?.[n]||0);
    const remaining=Math.max(0,total-outside-own);
    const complete=own>=goal,impossible=!complete&&own+remaining<goal;
    const strongest=peers[0]?.count||0;
    // A large lead can justify continuing in a shared pool. Never waive
    // the hard copy-count bound, even if the other holders are benching.
    const leading=!!strongest&&(own>=strongest+2||own>=goal-1);
    const pressured=goal===9&&!leading&&(peers.length>=2||strongest>=3&&own<=strongest+1);
    const blocked=!complete&&(impossible||pressured);
    const penalty=complete?0:blocked?24:Math.min(16,
      Math.round((outside*12/total+peers.length*4)*(leading ? .5 : 1)));
    const which=peers.map(o=>o.seat+" 号 ×"+o.count).join("、");
    const stars=goal===9?"三星":"二星";
    const reason=!outside?"":complete?n+"已"+stars+"，无需继续搜牌":
      impossible?"场外占 "+outside+" 张，牌池已不够"+stars+"，等卖牌或淘汰回池":
      pressured?"同行 "+which+"，我方 "+own+" 张，先停追三":
      peers.length?"同行 "+which+(leading?"，我方接近成型或领先":"，留意对手继续买入"):
      "其他玩家持有 "+outside+" 张，暂未发现明确同行";
    return {held,owners,rivals,penalty,reason,blocked,goal,leading,impossible,remaining};
  }

  // The first support usually carries the defensive items. Competition
  // for that unit can favour a different board without blocking the carry.
  function support(s,team){
    const n=team.units[1];
    if(!n||(s.owned[n]||0)>=3)return null;
    const total=rounds.copies(n);
    let held=0;
    for(const bot of s.lobby.bots)if(bot.hp>0)held+=bot.owned[n]||0;
    if(held<Math.ceil(total*.3))return null;
    const scarce=total-held<3;
    return {name:n,held,penalty:scarce?8:Math.round(7*held/total),
      reason:n+"场外 "+held+" 张，"+(scarce?"暂时凑不出二星，可换前排或等回池":"前排竞争偏高，可比较变阵")};
  }

  // For each k, h[j] is the probability of j hits in k draws from the
  // target tier without replacement. Mix over k ~ Binomial(slots, p).
  // Exhausting that tier leaves subsequent slots empty, as in rounds.refresh.
  function distribution(stock,other,p,slots,forced){
    let h=[1],choose=1;
    const out=Array(6).fill(0);
    for(let k=0;k<=slots;k++){
      const mass=choose*p**k*(1-p)**(slots-k);
      const next=Array(k+2).fill(0);
      for(let j=0;j<h.length;j++){
        if(!h[j])continue;
        out[forced+j]+=mass*h[j];
        const hit=k<stock+other?(stock-j)/(stock+other-k):0;
        next[j+1]+=hit*h[j];
        next[j]+=(1-hit)*h[j];
      }
      choose=choose*(slots-k)/(k+1);
      h=next;
    }
    return out;
  }
  // Active reroll, at a fixed level. The old shop is released before the
  // draw. The target calculation first buys any matches in that old shop.
  // Other players' stock is frozen, with room assumed on the player's bench.
  function odds(s,n,level=s.level,budget=30){
    if(!H[n]||!rules.odds[level]||!Number.isSafeInteger(budget)||budget<0)throw Error("搜牌参数无效");
    const own=s.owned[n]||0,goal=goalFor(n),need=Math.max(0,goal-own);
    const free=s.free||0,cost=H[n].cost,price=need*cost;
    const visible=rounds.visibleShop(s).filter(x=>x===n).length;
    const locked=!rounds.isOpen(s,n);
    const paused=!!s.closed||rounds.pending(s)||!rounds.planning(s);
    const released={...s,shop:[],carriedShop:[]};
    const stock=Math.max(0,rounds.available(released,n));
    const rolls=need&&budget>=price?free+Math.floor((budget-price)/2):0;
    const result={one:0,target:need?0:1,goal,stock,visible,rolls,budget,own,free,locked,paused,price};
    // The fourth active refresh before 2-4 unlocks Seraphine *after*
    // drawing. She joins the pool on the next refresh, with her guarantee
    // appended behind any still outstanding guaranteed last slots.
    const auto="萨勒芬妮",spent=s.earlyRolls||0;
    const openAt=s.index<6&&spent<4&&!rounds.isOpen(s,auto)?4-spent:Infinity;
    const forceAt=Math.max(openAt,s.guarantees?.length||0);
    if(locked&&!(n===auto&&openAt<Infinity)||paused||!stock||own>=9)return result;
    const eligible=x=>rounds.isOpen(s,x)&&!(s.mode==="random"&&s.owned[x]>=9);
    let other=0;
    for(const x of pool[tier(n)])if(x!==n&&eligible(x))
      other+=Math.max(0,rounds.available(released,x));
    const added=n!==auto&&tier(n)===tier(auto)?Math.max(0,rounds.available(released,auto)):0;
    const p=rules.odds[level][tier(n)-1]/100;
    const cache=new Map();
    function draw(r,bought){
      const last=r===forceAt?auto:s.guarantees?.[r],unlocked=r>=openAt;
      if(locked&&!unlocked)return [1,0,0,0,0,0];
      const key=(last||"")+"|"+bought+"|"+unlocked;
      if(cache.has(key))return cache.get(key);
      const forced=Number(last===n&&stock>bought);
      const reserved=Number(!!last&&last!==n&&tier(last)===tier(n)&&
        (eligible(last)||unlocked&&last===auto)&&rounds.available(released,last)>0);
      const dist=distribution(stock-bought-forced,other+(unlocked?added:0)-reserved,p,last?4:5,forced);
      cache.set(key,dist);
      return dist;
    }
    result.one=Math.max(0,Math.min(1,1-draw(0,0)[0]));
    if(!need||stock<need||price>budget)return result;
    // Every successful path pays exactly price for the remaining copies,
    // so its remaining gold translates to a fixed maximum number of shops.
    let mass=Array(need+1).fill(0);
    mass[Math.min(need,visible)]=1;
    for(let r=0;r<rolls&&mass[need]<1;r++){
      const next=Array(need+1).fill(0);
      next[need]=mass[need];
      for(let i=0;i<need;i++)if(mass[i]){
        const dist=draw(r,i);
        for(let j=0;j<=5;j++)next[Math.min(need,i+j)]+=mass[i]*dist[j];
      }
      mass=next;
    }
    result.target=Math.max(0,Math.min(1,mass[need]));
    return result;
  }
  return {info,odds,support};
})();
